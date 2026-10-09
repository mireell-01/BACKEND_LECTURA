// Vista local explícita para probar verificación sin enviar mensajes a terceros.
const mysql = require('mysql2/promise');
require('dotenv').config({ quiet: true });
async function main() {
  if ((process.env.NODE_ENV || 'development') !== 'development')
    throw new Error('Solo disponible en development');
  const email = process.argv[2]?.trim().toLowerCase();
  if (!email) throw new Error('Uso: npm run iam:preview -- correo@example.com');
  const connection = await mysql.createConnection({
    host: process.env.DB_HOST || '127.0.0.1',
    port: Number(process.env.DB_PORT || 3306),
    database: process.env.DB_NAME || 'bd_lectura',
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
  });
  try {
    const [events] = await connection.execute(
      "SELECT o.evento_tipo,o.payload FROM admin_outbox_evento o JOIN iam_cuenta_adulta a ON a.id=o.agregado_id WHERE a.email=? AND o.evento_tipo IN ('IAM_VERIFICAR_EMAIL','IAM_RECUPERAR_PASSWORD') AND o.publicado_en IS NULL ORDER BY o.creado_en DESC LIMIT 1",
      [email],
    );
    if (!events.length) throw new Error('No hay un correo de prueba pendiente');
    const payload =
      typeof events[0].payload === 'string' ? JSON.parse(events[0].payload) : events[0].payload;
    console.log(JSON.stringify({ tipo: events[0].evento_tipo, token: payload.token }, null, 2));
  } finally {
    await connection.end();
  }
}
main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
