require('dotenv').config({ quiet: true });

const { randomBytes, randomUUID } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const argon2 = require('argon2');
const mysql = require('mysql2/promise');
const { generateSync } = require('otplib');

const database = 'bd_lectura_mod3_test_20261024';
const port = 3314;
const base = 'http://127.0.0.1:3000/api/v1';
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
  'credenciales-admin-expo-20261103.local.json',
);

function normalizedWindowsPath(value) {
  return path.win32
    .normalize(String(value).replace(/\\+/g, '\\').replace(/\//g, '\\'))
    .replace(/[\\]+$/, '')
    .toLowerCase();
}

async function request(method, route, body, token, expected = 200) {
  const response = await fetch(base + '/' + route, {
    method,
    headers: {
      ...(body ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: 'Bearer ' + token } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const text = await response.text();
  const value = text ? JSON.parse(text) : null;
  if (response.status !== expected) {
    throw new Error(`${method} ${route} devolvió HTTP ${response.status}.`);
  }
  return value;
}

async function cleanCreatedAccounts(connection, ids) {
  const [adminId, teacherId] = ids;
  await connection.beginTransaction();
  try {
    await connection.execute(
      'DELETE FROM iam_codigo_recuperacion_mfa WHERE factor_id IN (SELECT id FROM iam_factor_mfa WHERE cuenta_id=?)',
      [adminId],
    );
    await connection.execute('DELETE FROM iam_factor_mfa WHERE cuenta_id=?', [adminId]);
    await connection.execute('DELETE FROM admin_auditoria WHERE actor_id=?', [adminId]);
    await connection.execute('DELETE FROM iam_refresh_token WHERE cuenta_id IN (?,?)', [
      adminId,
      teacherId,
    ]);
    await connection.execute('DELETE FROM iam_cuenta_rol WHERE cuenta_id IN (?,?)', [
      adminId,
      teacherId,
    ]);
    await connection.execute('DELETE FROM iam_cuenta_adulta WHERE id IN (?,?)', [
      adminId,
      teacherId,
    ]);
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  }
}

async function main() {
  const key = String(process.env.MFA_ENCRYPTION_KEY ?? '');
  if (!/^[a-f0-9]{64}$/.test(key)) {
    throw new Error('Falta la clave MFA configurada para el backend local.');
  }
  if (fs.existsSync(credentialPath)) {
    throw new Error('Ya existe el archivo local del administrador; no se cambió ninguna cuenta.');
  }

  const connection = await mysql.createConnection({
    host: '127.0.0.1',
    port,
    user: 'root',
    password: '',
    database,
    connectTimeout: 5000,
    timezone: 'Z',
  });
  const adminId = randomUUID();
  const teacherId = randomUUID();
  const adminEmail = 'admin-expo@example.invalid';
  const teacherEmail = 'docente-admin-expo@example.invalid';
  const adminPassword = 'Expo-' + randomBytes(18).toString('base64url') + '!';
  const teacherPassword = 'Expo-' + randomBytes(18).toString('base64url') + '!';
  let accountsCreated = false;
  let credentialWritten = false;

  try {
    const [[target]] = await connection.query(
      'SELECT DATABASE() AS name,@@port AS port,@@datadir AS dataDir',
    );
    if (
      target.name !== database ||
      Number(target.port) !== port ||
      normalizedWindowsPath(target.dataDir) !== normalizedWindowsPath(expectedDataDir)
    ) {
      throw new Error('Destino no aislado; no se crearon cuentas.');
    }
    const health = await request('GET', 'health/reading-test-target');
    if (health.database !== database) throw new Error('La API no apunta a la base sintética.');

    const [[existing]] = await connection.execute(
      'SELECT COUNT(*) AS total FROM iam_cuenta_adulta WHERE email IN (?,?)',
      [adminEmail, teacherEmail],
    );
    if (Number(existing.total) !== 0) {
      throw new Error('Las cuentas de administración demo ya existen; no se modificaron.');
    }
    const adminHash = await argon2.hash(adminPassword, { type: argon2.argon2id });
    const teacherHash = await argon2.hash(teacherPassword, { type: argon2.argon2id });
    await connection.beginTransaction();
    try {
      await connection.execute(
        "INSERT INTO iam_cuenta_adulta(id,nombre,email,password_hash,estado,email_verificado_en) VALUES (?,?,?,?,'ACTIVA',UTC_TIMESTAMP(6))",
        [adminId, 'Administración ficticia de exposición', adminEmail, adminHash],
      );
      await connection.execute(
        "INSERT INTO iam_cuenta_adulta(id,nombre,email,password_hash,estado,email_verificado_en) VALUES (?,?,?,?,'ACTIVA',UTC_TIMESTAMP(6))",
        [teacherId, 'Docente disponible de exposición', teacherEmail, teacherHash],
      );
      await connection.execute(
        "INSERT INTO iam_cuenta_rol(cuenta_id,rol_codigo) VALUES (?,'DOCENTE')",
        [teacherId],
      );
      await connection.commit();
      accountsCreated = true;
    } catch (error) {
      await connection.rollback();
      throw error;
    }

    const initialLogin = await request('POST', 'auth/login', {
      email: adminEmail,
      password: adminPassword,
    });
    const mfa = await request(
      'POST',
      'auth/mfa/configurar',
      { password: adminPassword },
      initialLogin.accessToken,
    );
    const code = generateSync({ secret: mfa.secreto });
    const enabled = await request(
      'POST',
      'auth/mfa/verificar',
      { codigo: code },
      initialLogin.accessToken,
    );
    if (!Array.isArray(enabled.codigosRecuperacion) || enabled.codigosRecuperacion.length !== 8) {
      throw new Error('El backend no emitió los códigos de recuperación esperados.');
    }

    await connection.beginTransaction();
    try {
      const [[factor]] = await connection.execute(
        'SELECT id,habilitado_en AS enabledAt FROM iam_factor_mfa WHERE cuenta_id=? FOR UPDATE',
        [adminId],
      );
      if (!factor?.enabledAt) throw new Error('El MFA no quedó habilitado en la base aislada.');
      await connection.execute(
        "INSERT INTO iam_cuenta_rol(cuenta_id,rol_codigo) VALUES (?,'ADMIN_PLATAFORMA')",
        [adminId],
      );
      await connection.commit();
    } catch (error) {
      await connection.rollback();
      throw error;
    }

    const credentials = {
      admin: { email: adminEmail, password: adminPassword, secret: mfa.secreto },
      teacher: { email: teacherEmail, password: teacherPassword },
      note: 'Solo base sintética local; no subir a Git ni usar en bd_lectura.',
    };
    fs.mkdirSync(path.dirname(credentialPath), { recursive: true });
    fs.writeFileSync(credentialPath, JSON.stringify(credentials, null, 2) + '\n', {
      encoding: 'utf8',
      flag: 'wx',
      mode: 0o600,
    });
    credentialWritten = true;
    console.log('Cuentas ficticias de administración y docente creadas en la base aislada.');
    console.log(
      'MFA se configuró y verificó mediante la API real. Las claves quedaron solo en .diagnostico.',
    );
  } catch (error) {
    if (credentialWritten || fs.existsSync(credentialPath))
      fs.rmSync(credentialPath, { force: true });
    if (accountsCreated) {
      try {
        await cleanCreatedAccounts(connection, [adminId, teacherId]);
      } catch {
        throw new Error('Falló la preparación y no se pudo limpiar la cuenta sintética.');
      }
    }
    throw error;
  } finally {
    await connection.end();
  }
}

main().catch((error) => {
  console.error('No se preparó la cuenta administrativa de exposición: ' + error.message);
  process.exitCode = 1;
});
