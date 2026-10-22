// Consumidor explícito del outbox: ejecutar una vez por minuto desde el servicio de despliegue.
const mysql = require('mysql2/promise');
const nodemailer = require('nodemailer');
const { createHash } = require('node:crypto');
require('dotenv').config({ quiet: true });

function messageFor(event, baseUrl, from) {
  const payload = typeof event.payload === 'string' ? JSON.parse(event.payload) : event.payload;
  if (!/^[a-f0-9]{64}$/.test(payload.token) || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(payload.email))
    throw new Error('Evento de correo inválido');
  const url = new URL(baseUrl);
  if (
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    (url.protocol !== 'https:' &&
      !(['localhost', '127.0.0.1'].includes(url.hostname) && url.protocol === 'http:'))
  )
    throw new Error('PUBLIC_API_URL debe usar HTTPS, salvo localhost');
  const verify = event.evento_tipo === 'IAM_VERIFICAR_EMAIL';
  const studentRecovery = event.evento_tipo === 'IAM_RECUPERAR_PASSWORD_ESTUDIANTE';
  if (!verify && !studentRecovery && event.evento_tipo !== 'IAM_RECUPERAR_PASSWORD')
    throw new Error('Evento no admitido');
  const action = verify ? 'verificar' : studentRecovery ? 'restablecer-estudiante' : 'restablecer';
  const link = `${url.href.replace(/\/$/, '')}/auth/enlace#${action}/${payload.token}`;
  return {
    from,
    to: { address: payload.email, name: '' },
    subject: verify
      ? 'Verifica tu correo de LectoAventura'
      : studentRecovery
        ? 'Ayuda para recuperar LectoAventura'
        : 'Recupera tu acceso a LectoAventura',
    text: `LectoAventura\n\n${verify ? 'Confirma tu correo' : 'Establece una nueva contraseña'}: ${link}\n\nTambién puedes copiar este código en la aplicación:\n${payload.token}\n\nVigencia: ${verify ? '24 horas' : '30 minutos'}. Solo se puede usar una vez. Si no solicitaste esta acción, ignora este mensaje.`,
    messageId: `<${event.id}@lectoaventura.local>`,
    disableFileAccess: true,
    disableUrlAccess: true,
  };
}

async function deliverPending(connection, transport, config) {
  const [[lock]] = await connection.query("SELECT GET_LOCK('lectura_iam_correo', 0) AS adquirido");
  if (Number(lock.adquirido) !== 1) return { enviados: 0, fallidos: 0 };
  let enviados = 0,
    fallidos = 0;
  try {
    const [events] = await connection.query(
      "SELECT id,evento_tipo,payload,intentos FROM admin_outbox_evento WHERE publicado_en IS NULL AND evento_tipo IN ('IAM_VERIFICAR_EMAIL','IAM_RECUPERAR_PASSWORD','IAM_RECUPERAR_PASSWORD_ESTUDIANTE') AND (proximo_intento_en IS NULL OR proximo_intento_en<=UTC_TIMESTAMP(6)) ORDER BY creado_en LIMIT 20",
    );
    for (const event of events) {
      try {
        const message = messageFor(event, config.baseUrl, config.from);
        const payload =
          typeof event.payload === 'string' ? JSON.parse(event.payload) : event.payload;
        const [valid] = await connection.execute(
          event.evento_tipo === 'IAM_RECUPERAR_PASSWORD_ESTUDIANTE'
            ? 'SELECT id FROM iam_token_recuperacion_estudiante WHERE token_hash=? AND usado_en IS NULL AND vence_en>UTC_TIMESTAMP(6)'
            : 'SELECT id FROM iam_token_accion WHERE token_hash=? AND usado_en IS NULL AND vence_en>UTC_TIMESTAMP(6)',
          [createHash('sha256').update(payload.token).digest('hex')],
        );
        if (valid.length) {
          const receipt = await transport.sendMail(message);
          if (!receipt.accepted?.length || receipt.rejected?.length)
            throw new Error('Entrega no aceptada');
          enviados++;
        }
        // También se eliminan secretos de eventos vencidos; no se envían enlaces ya inválidos.
        await connection.execute(
          "UPDATE admin_outbox_evento SET publicado_en=UTC_TIMESTAMP(6),payload=JSON_REMOVE(payload,'$.token'),intentos=intentos+1,proximo_intento_en=NULL WHERE id=?",
          [event.id],
        );
      } catch {
        fallidos++;
        const delay = Math.min(3600, 30 * 2 ** Math.min(event.intentos, 7));
        await connection.execute(
          'UPDATE admin_outbox_evento SET intentos=intentos+1,proximo_intento_en=DATE_ADD(UTC_TIMESTAMP(6),INTERVAL ? SECOND) WHERE id=?',
          [delay, event.id],
        );
      }
    }
    return { enviados, fallidos };
  } finally {
    await connection.query("SELECT RELEASE_LOCK('lectura_iam_correo')");
  }
}

async function main() {
  for (const name of ['SMTP_HOST', 'SMTP_FROM', 'PUBLIC_API_URL'])
    if (!process.env[name]) throw new Error(`Falta configurar ${name}; no se envió ningún correo`);
  const port = Number(process.env.SMTP_PORT || 587);
  const localMailpit =
    port === 1025 &&
    ['localhost', '127.0.0.1', '::1'].includes(process.env.SMTP_HOST) &&
    ['development', 'test'].includes(process.env.NODE_ENV || '');
  if (![465, 587].includes(port) && !localMailpit)
    throw new Error(
      'SMTP_PORT debe ser 465 o 587; 1025 solo se admite con Mailpit local en desarrollo o pruebas',
    );
  if (!localMailpit && (!process.env.SMTP_USER || !process.env.SMTP_PASSWORD))
    throw new Error('Faltan credenciales SMTP');
  const transport = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port,
    secure: port === 465,
    requireTLS: !localMailpit,
    ...(localMailpit
      ? {}
      : { auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASSWORD } }),
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 15000,
    logger: false,
    debug: false,
    disableFileAccess: true,
    disableUrlAccess: true,
  });
  const connection = await mysql.createConnection({
    host: process.env.DB_HOST || '127.0.0.1',
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'bd_lectura',
    timezone: 'Z',
  });
  try {
    await connection.query("SET time_zone = '+00:00'");
    console.info(
      await deliverPending(connection, transport, {
        baseUrl: process.env.PUBLIC_API_URL,
        from: process.env.SMTP_FROM,
      }),
    );
  } finally {
    transport.close();
    await connection.end();
  }
}
if (require.main === module)
  main().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
module.exports = { messageFor, deliverPending };
