// Recibe credenciales por stdin, nunca por argumentos ni registros.
const fs = require('node:fs');
const path = require('node:path');
const nodemailer = require('nodemailer');
const dotenv = require('dotenv');

async function main() {
  let input = '';
  for await (const chunk of process.stdin) {
    input += chunk;
    if (input.length > 4096) throw new Error('Entrada demasiado larga');
  }
  const config = JSON.parse(input);
  const email = String(config.email || '').trim();
  const password = String(config.password || '').replace(/\s/g, '');
  if (!/^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@gmail\.com$/i.test(email))
    throw new Error('Introduce una direccion personal @gmail.com');
  if (!/^[a-zA-Z0-9]{16}$/.test(password))
    throw new Error('Introduce la contrasena de aplicacion de 16 caracteres');
  const transport = nodemailer.createTransport({
    host: 'smtp.gmail.com',
    port: 587,
    secure: false,
    requireTLS: true,
    auth: { user: email, pass: password },
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 15000,
    logger: false,
    debug: false,
    disableFileAccess: true,
    disableUrlAccess: true,
  });
  try {
    await transport.verify();
    const file = path.resolve(__dirname, '../.env');
    let contents = fs.readFileSync(file, 'utf8');
    const previous = dotenv.parse(contents);
    const values = {
      SMTP_HOST: 'smtp.gmail.com',
      SMTP_PORT: '587',
      SMTP_USER: email,
      SMTP_PASSWORD: password,
      SMTP_FROM: email,
      PUBLIC_API_URL: previous.PUBLIC_API_URL || 'http://127.0.0.1:3000/api/v1',
      IAM_MAIL_ENABLED: 'true',
    };
    for (const [key, value] of Object.entries(values)) {
      const line = `${key}=${JSON.stringify(value)}`;
      const pattern = new RegExp(`^${key}=.*$`, 'gm');
      contents = pattern.test(contents)
        ? contents.replace(pattern, () => line)
        : `${contents.trimEnd()}\n${line}\n`;
    }
    fs.writeFileSync(file, contents, { mode: 0o600 });
    console.info(
      'Gmail autentico correctamente mediante STARTTLS. Configuracion guardada en .env.',
    );
    const receipt = await transport.sendMail({
      from: email,
      to: email,
      subject: 'Prueba SMTP de LectoAventura',
      text: 'Gmail acepto la conexion SMTP de LectoAventura. Confirma la recepcion de este mensaje. Despues prueba registro, verificacion y recuperacion desde la aplicacion.',
    });
    if (!receipt.accepted?.length || receipt.rejected?.length)
      throw new Error('Gmail no acepto el mensaje de prueba');
    console.info(
      'Gmail acepto el correo de prueba dirigido a tu misma cuenta. Revisa Recibidos y Spam.',
    );
  } finally {
    transport.close();
  }
}
main().catch((error) => {
  // Las respuestas SMTP pueden incluir direcciones y detalles de autenticacion.
  const code = ['EAUTH', 'ECONNECTION', 'ETIMEDOUT', 'ESOCKET'].includes(error.code)
    ? error.code
    : 'CONFIGURACION_O_ENVIO';
  console.error(
    `No se completo la configuracion/prueba (${code}). Revisa la cuenta, contrasena de aplicacion y conexion. No compartas el secreto.`,
  );
  process.exitCode = 1;
});
