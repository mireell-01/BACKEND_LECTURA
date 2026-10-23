const { randomUUID, randomBytes } = require('node:crypto');
const argon2 = require('argon2');
const mysql = require('mysql2/promise');
require('dotenv').config({ quiet: true });
const testDb = 'bd_lectura_mod2_test_20261022';
if ((process.env.DB_NAME || 'bd_lectura') === testDb)
  throw Error('No use la conexión predeterminada para crear la cuenta de prueba.');
async function main() {
  const c = await mysql.createConnection({
    host: process.env.DB_HOST || '127.0.0.1',
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: testDb,
    timezone: 'Z',
  });
  try {
    const username = 'biblioteca_demo';
    const [exists] = await c.execute('SELECT id FROM iam_perfil_estudiante WHERE usuario=?', [
      username,
    ]);
    if (exists.length)
      throw Error('La cuenta demo ya existe; no se cambió ni se recuperó su contraseña.');
    const adult = randomUUID(),
      consent = randomUUID(),
      student = randomUUID(),
      password = `Lecto-${randomBytes(12).toString('base64url')}!`;
    const passwordHash = await argon2.hash(password, {
      type: argon2.argon2id,
      memoryCost: 65536,
      timeCost: 3,
      parallelism: 1,
    });
    await c.beginTransaction();
    try {
      await c.execute(
        "INSERT INTO iam_cuenta_adulta(id,nombre,email,password_hash,estado,email_verificado_en) VALUES (?,'Adulto ficticio de prueba',?,'!no-login-fixture','ACTIVA',UTC_TIMESTAMP(6))",
        [adult, `${adult}@example.invalid`],
      );
      await c.execute("INSERT INTO iam_cuenta_rol(cuenta_id,rol_codigo) VALUES (?,'FAMILIAR')", [
        adult,
      ]);
      await c.execute(
        "INSERT INTO iam_consentimiento(id,otorgante_id,tipo,institucion_id,version_politica,medio,evidencia_uri) VALUES (?,?,'PARENTAL',NULL,'TEST-FIXTURE','SIMULACIÓN LOCAL','test-fixture://bd_lectura_mod2_test_20261022')",
        [consent, adult],
      );
      await c.execute(
        "INSERT INTO iam_perfil_estudiante(id,alias,anio_nacimiento,mes_nacimiento,avatar_codigo,pin_hash,responsable_principal_id,consentimiento_id,usuario,password_hash,edad_registro,estado) VALUES (?,'Lector de prueba',NULL,NULL,'BUHO',NULL,?,?,?, ?,8,'ACTIVO')",
        [student, adult, consent, username, passwordHash],
      );
      await c.commit();
      console.log(
        'Cuenta creada únicamente en la base aislada, vinculada a un adulto ficticio con consentimiento de prueba.',
      );
      console.log(`Usuario de prueba: ${username}`);
      console.log(`Contraseña temporal: ${password}`);
      console.log(
        'Edad: 8 · no se guardó fecha de nacimiento. No uses estas credenciales con la base activa.',
      );
    } catch (e) {
      await c.rollback();
      throw e;
    }
  } finally {
    await c.end();
  }
}
main().catch((e) => {
  console.error(`No se creó la cuenta de prueba: ${e.message}`);
  process.exitCode = 1;
});
