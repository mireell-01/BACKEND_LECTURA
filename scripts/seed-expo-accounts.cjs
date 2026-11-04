const { randomBytes, randomUUID } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const argon2 = require('argon2');
const mysql = require('mysql2/promise');

const database = 'bd_lectura_mod3_test_20261024';
const port = 3314;
const expectedDataDir = path.resolve(
  __dirname,
  '..',
  '..',
  '.diagnostico',
  'mariadb-fresco-expo-20261103',
);
const credentialPath = path.resolve(
  __dirname,
  '..',
  '..',
  '.diagnostico',
  'credenciales-demo-20261103.local.md',
);

function normalizedWindowsPath(value) {
  return path.win32
    .normalize(String(value).replace(/\\+/g, '\\').replace(/\//g, '\\'))
    .replace(/[\\]+$/, '')
    .toLowerCase();
}

async function main() {
  const connection = await mysql.createConnection({
    host: '127.0.0.1',
    port,
    user: 'root',
    password: '',
    database,
    connectTimeout: 5000,
    timezone: 'Z',
  });
  const studentUsername = 'expo_lector';
  const familyEmail = 'familia-expo@example.invalid';
  const teacherEmail = 'docente-expo@example.invalid';
  const institutionCode = 'EXPO-LECTURA-2026';
  const familyId = randomUUID();
  const teacherId = randomUUID();
  const studentId = randomUUID();
  const consentId = randomUUID();
  const institutionId = randomUUID();
  const studentPassword = 'Expo-' + randomBytes(15).toString('base64url') + '!';
  const familyPassword = 'Expo-' + randomBytes(15).toString('base64url') + '!';
  const teacherPassword = 'Expo-' + randomBytes(15).toString('base64url') + '!';

  try {
    const [[target]] = await connection.query(
      'SELECT DATABASE() AS name,@@port AS port,@@datadir AS dataDir',
    );
    if (
      target.name !== database ||
      Number(target.port) !== port ||
      normalizedWindowsPath(target.dataDir) !== normalizedWindowsPath(expectedDataDir)
    ) {
      throw new Error('Destino no aislado; no se creó ninguna cuenta.');
    }
    const [[existingStudent]] = await connection.execute(
      'SELECT id FROM iam_perfil_estudiante WHERE usuario=?',
      [studentUsername],
    );
    const [[existingAdults]] = await connection.execute(
      'SELECT COUNT(*) AS total FROM iam_cuenta_adulta WHERE email IN (?,?)',
      [familyEmail, teacherEmail],
    );
    const [[existingInstitution]] = await connection.execute(
      'SELECT id FROM escuela_institucion WHERE codigo_modular=?',
      [institutionCode],
    );
    if (existingStudent || Number(existingAdults.total) || existingInstitution) {
      throw new Error(
        'Las cuentas de exposición ya existen; no se modificaron ni se recuperan sus claves.',
      );
    }

    const studentHash = await argon2.hash(studentPassword, { type: argon2.argon2id });
    const familyHash = await argon2.hash(familyPassword, { type: argon2.argon2id });
    const teacherHash = await argon2.hash(teacherPassword, { type: argon2.argon2id });
    const credentialContent = [
      '# Accesos sintéticos de exposición — solo local',
      '',
      'Base: bd_lectura_mod3_test_20261024, datadir aislado del puerto 3314.',
      'Correos con dominio example.invalid; no reciben mensajes. Estas claves son de prueba.',
      '',
      '| Rol | Usuario/correo | Contraseña |',
      '| --- | --- | --- |',
      '| Estudiante | ' + studentUsername + ' | ' + studentPassword + ' |',
      '| Familiar | ' + familyEmail + ' | ' + familyPassword + ' |',
      '| Docente | ' + teacherEmail + ' | ' + teacherPassword + ' |',
      '',
      'No subir este archivo a Git ni usar sus credenciales en la base activa. Elimínalo al terminar la exposición.',
      '',
    ].join('\n');
    fs.mkdirSync(path.dirname(credentialPath), { recursive: true });
    fs.writeFileSync(credentialPath, credentialContent, { encoding: 'utf8', mode: 0o600 });
    try {
      await connection.beginTransaction();
      await connection.execute(
        "INSERT INTO iam_cuenta_adulta(id,nombre,email,password_hash,estado,email_verificado_en) VALUES (?,?,?,?,'ACTIVA',UTC_TIMESTAMP(6))",
        [familyId, 'Familiar ficticio de exposición', familyEmail, familyHash],
      );
      await connection.execute(
        "INSERT INTO iam_cuenta_rol(cuenta_id,rol_codigo) VALUES (?,'FAMILIAR')",
        [familyId],
      );
      await connection.execute(
        "INSERT INTO iam_consentimiento(id,otorgante_id,tipo,version_politica,medio,evidencia_uri) VALUES (?,?,'PARENTAL','TEST-EXPO-1','SIMULACIÓN LOCAL','test-fixture://exposicion')",
        [consentId, familyId],
      );
      await connection.execute(
        "INSERT INTO iam_perfil_estudiante (id,alias,anio_nacimiento,mes_nacimiento,avatar_codigo,responsable_principal_id,consentimiento_id,usuario,password_hash,edad_registro,estado) VALUES (?,?,2018,3,'BUHO',?,?,?,?,8,'ACTIVO')",
        [studentId, 'Lector de exposición', familyId, consentId, studentUsername, studentHash],
      );
      await connection.execute(
        "INSERT INTO iam_cuenta_adulta(id,nombre,email,password_hash,estado,email_verificado_en) VALUES (?,?,?,?,'ACTIVA',UTC_TIMESTAMP(6))",
        [teacherId, 'Docente ficticio de exposición', teacherEmail, teacherHash],
      );
      await connection.execute(
        "INSERT INTO iam_cuenta_rol(cuenta_id,rol_codigo) VALUES (?,'DOCENTE')",
        [teacherId],
      );
      await connection.execute(
        'INSERT INTO escuela_institucion(id,nombre,codigo_modular) VALUES (?,?,?)',
        [institutionId, 'Institución ficticia de exposición', institutionCode],
      );
      await connection.execute(
        'INSERT INTO escuela_institucion_docente(institucion_id,docente_id) VALUES (?,?)',
        [institutionId, teacherId],
      );
      await connection.commit();
    } catch (error) {
      try {
        await connection.rollback();
      } catch {}
      fs.rmSync(credentialPath, { force: true });
      throw error;
    }

    console.log('Cuentas sintéticas creadas solo en bd_lectura_mod3_test_20261024.');
    console.log(
      'Credenciales guardadas en .diagnostico/credenciales-demo-20261103.local.md; no se imprimieron.',
    );
    console.log('Institución ficticia vinculada al docente: ' + institutionId);
    console.log(
      'La cuenta docente debe otorgar el consentimiento institucional desde la app antes de crear un aula. Los correos .invalid no reciben mensajes.',
    );
  } finally {
    await connection.end();
  }
}

main().catch((error) => {
  console.error('No se crearon las cuentas de exposición: ' + error.message);
  process.exitCode = 1;
});
