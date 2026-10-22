const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { randomBytes, randomUUID } = require('node:crypto');
const { spawn, spawnSync } = require('node:child_process');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const mysql = require('mysql2/promise');
const { generateSync } = require('otplib');

const root = path.resolve(__dirname, '../..');
const databaseName = `bd_lectura_iam_test_${randomBytes(6).toString('hex')}`;
const databasePort = Number(process.env.TEST_DB_PORT || 3306);
const port = 33101;
const baseUrl = `http://127.0.0.1:${port}/api/v1`;
let connection, server;
let serverEnv;
let classroomId;
let bearer,
  refresh,
  accountId,
  studentId,
  consentId,
  deviceToken,
  studentBearer,
  additionalStudentId;
const password = 'Prueba segura para familia 2026!';
const changedPassword = 'Otra frase segura 2026 diferente!';
const email = 'familia-e2e@example.invalid';

async function request(method, route, body, token, cookie) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (cookie) headers.Cookie = cookie;
  const response = await fetch(baseUrl + route, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await response.text();
  return {
    status: response.status,
    body: text ? JSON.parse(text) : null,
    cookie: response.headers.get('set-cookie')?.split(';')[0],
  };
}
async function mailToken(type, ownerId = accountId) {
  const [rows] = await connection.execute(
    'SELECT payload FROM admin_outbox_evento WHERE agregado_id=? AND evento_tipo=? ORDER BY creado_en DESC LIMIT 1',
    [ownerId, type],
  );
  assert.equal(rows.length, 1);
  const payload =
    typeof rows[0].payload === 'string' ? JSON.parse(rows[0].payload) : rows[0].payload;
  return payload.token;
}

before(async () => {
  assert.match(databaseName, /^bd_lectura_iam_test_[a-f0-9]{12}$/);
  connection = await mysql.createConnection({
    host: '127.0.0.1',
    port: databasePort,
    user: 'root',
    timezone: 'Z',
  });
  // timezone de mysql2 solo convierte valores; la sesión SQL también debe usar UTC.
  await connection.query("SET time_zone = '+00:00'");
  const scripts = [
    '01_crear_base_y_tablas.sql',
    '02_catalogos.sql',
    '03_reglas_y_vistas.sql',
    '04_integridad.sql',
  ];
  const schema = scripts
    .map((name) => readFileSync(path.join(root, '../BD_LECTURA', name), 'utf8'))
    .join('\n')
    .replaceAll('bd_lectura', databaseName);
  const imported = spawnSync(
    'C:/xampp/mysql/bin/mysql.exe',
    [
      '--no-defaults',
      '--host=127.0.0.1',
      `--port=${databasePort}`,
      '--user=root',
      '--default-character-set=utf8mb4',
    ],
    { input: schema, encoding: 'utf8', windowsHide: true },
  );
  assert.equal(imported.status, 0, 'No se pudo preparar el esquema aislado');
  console.info(`Base temporal IAM: ${databaseName}`);
  await connection.query(`USE ${databaseName}`);
  const env = {
    ...process.env,
    NODE_ENV: 'test',
    IAM_REQUIRE_EMAIL_VERIFICATION: 'true',
    PORT: String(port),
    HOST: '127.0.0.1',
    DB_NAME: databaseName,
    DB_HOST: '127.0.0.1',
    DB_PORT: String(databasePort),
    DB_USER: 'root',
    DB_PASSWORD: '',
    JWT_SECRET: randomBytes(32).toString('hex'),
    MFA_ENCRYPTION_KEY: randomBytes(32).toString('hex'),
  };
  serverEnv = env;
  const migration = spawnSync(process.execPath, ['scripts/migrate.cjs'], {
    cwd: root,
    env,
    encoding: 'utf8',
    windowsHide: true,
  });
  assert.equal(migration.status, 0, 'No se pudo migrar el esquema aislado');
  let startupLog = '';
  server = spawn(process.execPath, ['dist/main.js'], {
    cwd: root,
    env,
    stdio: ['ignore', 'pipe', 'pipe'],
    windowsHide: true,
  });
  for (const stream of [server.stdout, server.stderr])
    stream.on('data', (chunk) => {
      startupLog = (startupLog + chunk.toString()).slice(-8000);
    });
  const startupDeadline = Date.now() + 120000;
  for (; Date.now() < startupDeadline;) {
    if (server.exitCode !== null)
      throw new Error(`El backend terminó durante el arranque de pruebas: ${startupLog}`);
    try {
      if ((await request('GET', '/health')).status === 200) return;
    } catch {}
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error(`El backend de pruebas no respondió: ${startupLog}`);
});
after(async () => {
  if (server && server.exitCode === null) {
    const closed = new Promise((resolve) => server.once('exit', resolve));
    server.kill();
    await closed;
  }
  if (connection) {
    assert.match(databaseName, /^bd_lectura_iam_test_[a-f0-9]{12}$/);
    await connection.query(`DROP DATABASE IF EXISTS ${databaseName}`);
    await connection.end();
  }
});

test('Registro directo crea cuentas activas sin tokens ni correos y permite login', async () => {
  const direct = spawn(process.execPath, ['dist/main.js'], {
    cwd: root,
    env: { ...serverEnv, PORT: '33102', IAM_REQUIRE_EMAIL_VERIFICATION: 'false' },
    stdio: 'ignore',
    windowsHide: true,
  });
  async function call(route, body, token) {
    const response = await fetch(`http://127.0.0.1:33102/api/v1${route}`, {
      method: body ? 'POST' : 'GET',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    return { status: response.status, body: await response.json() };
  }
  try {
    let ready = false;
    for (let i = 0; i < 240; i++) {
      if (direct.exitCode !== null) throw new Error('No inició el servidor de registro directo');
      try {
        ready = (await call('/health')).status === 200;
      } catch {}
      if (ready) break;
      await new Promise((resolve) => setTimeout(resolve, 250));
    }
    assert.ok(ready);
    for (const rol of ['FAMILIAR', 'DOCENTE']) {
      const input = {
        nombre: 'Registro directo',
        email: `directo-${rol.toLowerCase()}@example.invalid`,
        password,
        rol,
      };
      const registered = await call('/auth/registro', input);
      assert.equal(registered.status, 201);
      assert.equal(registered.body.estado, 'ACTIVA');
      assert.equal('passwordHash' in registered.body, false);
      const id = registered.body.id;
      const [rows] = await connection.execute(
        'SELECT estado, email_verificado_en, password_hash FROM iam_cuenta_adulta WHERE id=?',
        [id],
      );
      assert.equal(rows[0].estado, 'ACTIVA');
      assert.equal(rows[0].email_verificado_en, null);
      assert.match(rows[0].password_hash, /^\$argon2id\$/);
      for (const query of [
        'SELECT COUNT(*) AS total FROM iam_token_accion WHERE cuenta_id=?',
        'SELECT COUNT(*) AS total FROM admin_outbox_evento WHERE agregado_id=?',
      ]) {
        const [counts] = await connection.execute(query, [id]);
        assert.equal(Number(counts[0].total), 0);
      }
      assert.equal((await call('/auth/registro', input)).status, 409);
      assert.equal(
        (await call('/auth/login', { email: input.email, password: 'incorrecta' })).status,
        401,
      );
      const login = await call('/auth/login', { email: input.email, password });
      assert.equal(login.status, 200);
      assert.equal((await call('/auth/me', undefined, login.body.accessToken)).body.id, id);
    }
    assert.equal(
      (
        await call('/auth/registro', {
          nombre: 'No permitido',
          email: 'directo-admin@example.invalid',
          password,
          rol: 'ADMIN_PLATAFORMA',
        })
      ).status,
      400,
    );
  } finally {
    if (direct.exitCode === null) {
      const closed = new Promise((resolve) => direct.once('exit', resolve));
      direct.kill();
      await closed;
    }
  }
});

test('Registro rechaza rol privilegiado y datos adicionales', async () => {
  assert.equal(
    (
      await request('POST', '/auth/registro', {
        nombre: 'Prueba',
        email: 'debil@example.invalid',
        password: 'penetration',
        rol: 'FAMILIAR',
      })
    ).status,
    400,
  );
  assert.equal(
    (
      await request('POST', '/auth/registro', {
        nombre: 'Familia',
        email,
        password,
        rol: 'ADMIN_PLATAFORMA',
      })
    ).status,
    400,
  );
  assert.equal(
    (
      await request('POST', '/auth/registro', {
        nombre: 'Familia',
        email,
        password,
        rol: 'FAMILIAR',
        estado: 'ACTIVA',
      })
    ).status,
    400,
  );
});
test('Registro guarda hash, espera verificación y no expone secretos', async () => {
  const result = await request('POST', '/auth/registro', {
    nombre: 'Familia Prueba',
    email,
    password,
    rol: 'FAMILIAR',
  });
  assert.equal(result.status, 201);
  accountId = result.body.id;
  assert.equal(result.body.estado, 'PENDIENTE_VERIFICACION');
  assert.equal('passwordHash' in result.body, false);
  assert.equal('token' in result.body, false);
  const [rows] = await connection.execute(
    'SELECT password_hash FROM iam_cuenta_adulta WHERE id=?',
    [accountId],
  );
  assert.ok(rows[0].password_hash.startsWith('$argon2id$'));
  assert.equal((await request('POST', '/auth/login', { email, password })).status, 403);
  assert.equal(
    (
      await request('POST', '/auth/registro', {
        nombre: 'Duplicado',
        email,
        password,
        rol: 'FAMILIAR',
      })
    ).status,
    409,
  );
});
test('Verificación es de un solo uso y login genera sesión', async () => {
  const original = await mailToken('IAM_VERIFICAR_EMAIL');
  const unknown = await request('POST', '/auth/reenviar-verificacion', {
    email: 'ausente@example.invalid',
  });
  const resend = await request('POST', '/auth/reenviar-verificacion', { email });
  assert.equal(resend.status, 202);
  assert.deepEqual(resend.body, unknown.body);
  assert.equal((await request('POST', '/auth/verificar-correo', { token: original })).status, 400);
  const token = await mailToken('IAM_VERIFICAR_EMAIL');
  assert.equal((await request('POST', '/auth/verificar-correo', { token })).status, 200);
  assert.equal((await request('POST', '/auth/verificar-correo', { token })).status, 400);
  assert.equal(
    (await request('POST', '/auth/login', { email, password: 'incorrecta' })).status,
    401,
  );
  const login = await request('POST', '/auth/login', { email, password });
  assert.equal(login.status, 200);
  bearer = login.body.accessToken;
  refresh = login.cookie;
  assert.equal(login.body.expiresIn, 900);
  assert.ok(refresh);
  assert.equal((await request('GET', '/auth/me', undefined, bearer)).body.experiencia, 'FAMILIA');
  assert.equal((await request('GET', '/auth/me')).status, 401);
});
test('Refresh concurrente permite un uso; logout invalida el access token', async () => {
  const attempts = await Promise.all([
    request('POST', '/auth/refresh', undefined, undefined, refresh),
    request('POST', '/auth/refresh', undefined, undefined, refresh),
  ]);
  assert.deepEqual(attempts.map((value) => value.status).sort(), [200, 401]);
  const rotated = attempts.find((value) => value.status === 200);
  assert.equal(rotated.status, 200);
  assert.equal((await request('POST', '/auth/refresh', undefined, undefined, refresh)).status, 401);
  assert.equal((await request('GET', '/auth/me', undefined, bearer)).status, 401);
  bearer = rotated.body.accessToken;
  assert.equal((await request('POST', '/auth/logout', undefined, bearer)).status, 204);
  assert.equal((await request('GET', '/auth/me', undefined, bearer)).status, 401);
  const login = await request('POST', '/auth/login', { email, password });
  bearer = login.body.accessToken;
});
test('Enlaces vencidos de verificación y recuperación no cambian la cuenta', async () => {
  const isolatedEmail = 'caducidad-e2e@example.invalid';
  const registered = await request('POST', '/auth/registro', {
    nombre: 'Prueba de caducidad',
    email: isolatedEmail,
    password,
    rol: 'FAMILIAR',
  });
  assert.equal(registered.status, 201);
  const owner = registered.body.id;
  const expiredVerification = await mailToken('IAM_VERIFICAR_EMAIL', owner);
  await connection.execute(
    'UPDATE iam_token_accion SET vence_en=DATE_SUB(UTC_TIMESTAMP(6),INTERVAL 1 SECOND) WHERE cuenta_id=?',
    [owner],
  );
  assert.equal(
    (await request('POST', '/auth/verificar-correo', { token: expiredVerification })).status,
    400,
  );
  assert.equal(
    (await request('POST', '/auth/login', { email: isolatedEmail, password })).status,
    403,
  );
  assert.equal(
    (await request('POST', '/auth/reenviar-verificacion', { email: isolatedEmail })).status,
    202,
  );
  const verification = await mailToken('IAM_VERIFICAR_EMAIL', owner);
  assert.notEqual(verification, expiredVerification);
  assert.equal(
    (await request('POST', '/auth/verificar-correo', { token: verification })).status,
    200,
  );
  assert.equal((await request('POST', '/auth/recuperar', { email: isolatedEmail })).status, 202);
  const expiredRecovery = await mailToken('IAM_RECUPERAR_PASSWORD', owner);
  await connection.execute(
    'UPDATE iam_token_accion SET vence_en=DATE_SUB(UTC_TIMESTAMP(6),INTERVAL 1 SECOND) WHERE cuenta_id=? AND usado_en IS NULL',
    [owner],
  );
  assert.equal(
    (
      await request('POST', '/auth/restablecer', {
        token: expiredRecovery,
        password: changedPassword,
      })
    ).status,
    400,
  );
  assert.equal(
    (await request('POST', '/auth/login', { email: isolatedEmail, password })).status,
    200,
  );
  assert.equal(
    (await request('POST', '/auth/login', { email: isolatedEmail, password: changedPassword }))
      .status,
    401,
  );
  assert.equal((await request('POST', '/auth/recuperar', { email: isolatedEmail })).status, 202);
  const recovery = await mailToken('IAM_RECUPERAR_PASSWORD', owner);
  assert.notEqual(recovery, expiredRecovery);
  assert.equal(
    (await request('POST', '/auth/restablecer', { token: recovery, password: changedPassword }))
      .status,
    200,
  );
  assert.equal(
    (await request('POST', '/auth/login', { email: isolatedEmail, password: changedPassword }))
      .status,
    200,
  );
});

test('Consentimiento y perfil mínimo; PIN débil y PII rechazados', async () => {
  const consent = await request(
    'POST',
    '/consentimientos',
    {
      tipo: 'PARENTAL',
      versionPolitica: '1.0',
      medio: 'WEB',
      evidenciaUri: 'consent://e2e',
      aceptado: true,
    },
    bearer,
  );
  assert.equal(consent.status, 201);
  consentId = consent.body.id;
  const input = {
    alias: 'Explorador',
    anioNacimiento: new Date().getUTCFullYear() - 8,
    mesNacimiento: 1,
    avatarCodigo: 'EXPLORADOR',
    pin: '5826',
    consentimientoId: consentId,
  };
  assert.equal(
    (await request('POST', '/estudiantes', { ...input, pin: '1234' }, bearer)).status,
    400,
  );
  assert.equal(
    (await request('POST', '/estudiantes', { ...input, dni: '12345678' }, bearer)).status,
    400,
  );
  const profile = await request('POST', '/estudiantes', input, bearer);
  assert.equal(profile.status, 201);
  studentId = profile.body.id;
  assert.equal('pinHash' in profile.body, false);
  const device = await request('POST', '/dispositivos-familiares', {}, bearer);
  assert.equal(device.status, 201);
  deviceToken = device.body.dispositivoToken;
});
test('Consentimientos propios y contexto familiar exponen solo datos mínimos', async () => {
  assert.equal((await request('GET', '/consentimientos')).status, 401);
  const consents = await request('GET', '/consentimientos', undefined, bearer);
  assert.equal(consents.status, 200);
  assert.deepEqual(
    consents.body.map((c) => c.id),
    [consentId],
  );
  assert.deepEqual(Object.keys(consents.body[0]).sort(), [
    'id',
    'revocado',
    'tipo',
    'versionPolitica',
  ]);
  assert.equal(consents.body[0].revocado, false);
  const family = await request('POST', '/auth/estudiante/familia', {
    dispositivoToken: deviceToken,
  });
  assert.equal(family.status, 200);
  assert.deepEqual(
    family.body.perfiles.map((p) => p.id),
    [studentId],
  );
  assert.deepEqual(Object.keys(family.body.perfiles[0]).sort(), ['alias', 'avatarCodigo', 'id']);
  assert.equal(
    (await request('POST', '/auth/estudiante/familia', { dispositivoToken: 'a'.repeat(64) }))
      .status,
    401,
  );
  await connection.execute(
    'UPDATE iam_dispositivo_familiar SET vence_en=DATE_SUB(UTC_TIMESTAMP(), INTERVAL 1 SECOND) WHERE cuenta_id=?',
    [accountId],
  );
  assert.equal(
    (await request('POST', '/auth/estudiante/familia', { dispositivoToken: deviceToken })).status,
    401,
  );
  await connection.execute(
    'UPDATE iam_dispositivo_familiar SET vence_en=DATE_ADD(UTC_TIMESTAMP(), INTERVAL 30 DAY) WHERE cuenta_id=?',
    [accountId],
  );
});

test('PIN requiere contexto; cinco fallos persisten y bloquean', async () => {
  assert.equal(
    (await request('POST', '/auth/estudiante/login', { estudianteId: studentId, pin: '5826' }))
      .status,
    400,
  );
  for (let i = 0; i < 5; i++)
    assert.equal(
      (
        await request('POST', '/auth/estudiante/login', {
          estudianteId: studentId,
          pin: '8531',
          dispositivoToken: deviceToken,
        })
      ).status,
      401,
    );
  assert.equal(
    (
      await request('POST', '/auth/estudiante/login', {
        estudianteId: studentId,
        pin: '5826',
        dispositivoToken: deviceToken,
      })
    ).status,
    423,
  );
  const [rows] = await connection.execute(
    'SELECT intentos_pin,bloqueado_hasta FROM iam_perfil_estudiante WHERE id=?',
    [studentId],
  );
  assert.equal(rows[0].intentos_pin, 5);
  assert.ok(rows[0].bloqueado_hasta);
});
test('Responsable restablece PIN; estudiante no administra perfiles', async () => {
  assert.equal(
    (await request('POST', `/estudiantes/${studentId}/restablecer-pin`, { pin: '5826' }, bearer))
      .status,
    204,
  );
  const result = await request('POST', '/auth/estudiante/login', {
    estudianteId: studentId,
    pin: '5826',
    dispositivoToken: deviceToken,
  });
  assert.equal(result.status, 200);
  studentBearer = result.body.accessToken;
  assert.equal(
    (await request('GET', '/auth/me', undefined, studentBearer)).body.experiencia,
    'AVENTURA',
  );
  assert.equal((await request('GET', '/estudiantes', undefined, studentBearer)).status, 403);
});
test('El dispositivo familiar vencido invalida la sesión del estudiante', async () => {
  await connection.execute(
    'UPDATE iam_dispositivo_familiar SET vence_en=DATE_SUB(UTC_TIMESTAMP(),INTERVAL 1 MINUTE) WHERE cuenta_id=?',
    [accountId],
  );
  assert.equal((await request('GET', '/auth/me', undefined, studentBearer)).status, 401);
  await connection.execute(
    'UPDATE iam_dispositivo_familiar SET vence_en=DATE_ADD(UTC_TIMESTAMP(),INTERVAL 30 DAY) WHERE cuenta_id=?',
    [accountId],
  );
});
test('El límite familiar permite seis perfiles y rechaza el séptimo', async () => {
  for (let i = 0; i < 5; i++) {
    const result = await request(
      'POST',
      '/estudiantes',
      {
        alias: `Perfil ${i}`,
        anioNacimiento: new Date().getUTCFullYear() - 8,
        mesNacimiento: 1,
        avatarCodigo: 'EXPLORADOR',
        pin: '5826',
        consentimientoId: consentId,
      },
      bearer,
    );
    assert.equal(result.status, 201);
    additionalStudentId = result.body.id;
  }
  const denied = await request(
    'POST',
    '/estudiantes',
    {
      alias: 'Séptimo',
      anioNacimiento: new Date().getUTCFullYear() - 8,
      mesNacimiento: 1,
      avatarCodigo: 'EXPLORADOR',
      pin: '5826',
      consentimientoId: consentId,
    },
    bearer,
  );
  assert.equal(denied.status, 409);
});
test('Aula devuelve solo alias y avatar de matrícula activa; login y cierre reales', async () => {
  const teacher = await request('POST', '/auth/registro', {
    nombre: 'Docente prueba',
    email: 'docente-e2e@example.invalid',
    password,
    rol: 'DOCENTE',
  });
  assert.equal(teacher.status, 201);
  const institution = randomUUID();
  const schoolConsent = randomUUID();
  classroomId = randomUUID();
  await connection.execute(
    "INSERT INTO escuela_institucion (id,nombre) VALUES (?, 'Escuela prueba')",
    [institution],
  );
  await connection.execute(
    "INSERT INTO iam_consentimiento (id,otorgante_id,tipo,institucion_id,version_politica,medio,evidencia_uri) VALUES (?,?,'INSTITUCIONAL',?,'1','TEST','test://consent')",
    [schoolConsent, teacher.body.id, institution],
  );
  await connection.execute(
    "INSERT INTO escuela_aula (id,institucion_id,docente_id,consentimiento_id,nombre,grado,anio_lectivo,codigo) VALUES (?,?,?,?,'Aula de prueba',3,2026,'ABC234')",
    [classroomId, institution, teacher.body.id, schoolConsent],
  );
  assert.equal((await request('POST', '/auth/estudiante/aula', { codigoAula: 'BAD' })).status, 400);
  assert.equal(
    (await request('POST', '/auth/estudiante/aula', { codigoAula: 'ZZZ999' })).status,
    404,
  );
  const empty = await request('POST', '/auth/estudiante/aula', { codigoAula: 'ABC234' });
  assert.deepEqual(empty.body, { nombre: 'Aula de prueba', perfiles: [] });
  await connection.execute(
    'INSERT INTO escuela_matricula (id,aula_id,estudiante_id,anio_lectivo) VALUES (?,?,?,2026)',
    [randomUUID(), classroomId, studentId],
  );
  const roster = await request('POST', '/auth/estudiante/aula', { codigoAula: ' abc234 ' });
  assert.equal(roster.status, 200);
  assert.deepEqual(roster.body.perfiles, [
    { id: studentId, alias: 'Explorador', avatarCodigo: 'EXPLORADOR' },
  ]);
  assert.equal(
    (
      await request('POST', '/auth/estudiante/login', {
        codigoAula: 'ABC234',
        estudianteId: additionalStudentId,
        pin: '5826',
      })
    ).status,
    401,
  );
  const login = await request('POST', '/auth/estudiante/login', {
    codigoAula: 'ABC234',
    estudianteId: studentId,
    pin: '5826',
  });
  assert.equal(login.status, 200);
  assert.equal(
    (await request('GET', '/auth/me', undefined, login.body.accessToken)).body.alias,
    'Explorador',
  );
  assert.equal(
    (await request('POST', '/auth/logout', undefined, login.body.accessToken)).status,
    204,
  );
  assert.equal((await request('GET', '/auth/me', undefined, login.body.accessToken)).status, 401);
});
test('Aula archivada, matrícula retirada y perfil suspendido no permiten acceso', async () => {
  const active = await request('POST', '/auth/estudiante/login', {
    codigoAula: 'ABC234',
    estudianteId: studentId,
    pin: '5826',
  });
  assert.equal(active.status, 200);
  await connection.execute("UPDATE escuela_matricula SET estado='RETIRADA' WHERE aula_id=?", [
    classroomId,
  ]);
  assert.equal((await request('GET', '/auth/me', undefined, active.body.accessToken)).status, 401);
  assert.equal(
    (await request('POST', '/auth/refresh', undefined, undefined, active.cookie)).status,
    401,
  );
  assert.deepEqual(
    (await request('POST', '/auth/estudiante/aula', { codigoAula: 'ABC234' })).body.perfiles,
    [],
  );
  assert.equal(
    (
      await request('POST', '/auth/estudiante/login', {
        codigoAula: 'ABC234',
        estudianteId: studentId,
        pin: '5826',
      })
    ).status,
    401,
  );
  await connection.execute("UPDATE escuela_matricula SET estado='ACTIVA' WHERE aula_id=?", [
    classroomId,
  ]);
  await connection.execute("UPDATE iam_perfil_estudiante SET estado='SUSPENDIDO' WHERE id=?", [
    studentId,
  ]);
  assert.deepEqual(
    (await request('POST', '/auth/estudiante/aula', { codigoAula: 'ABC234' })).body.perfiles,
    [],
  );
  assert.equal(
    (
      await request('POST', '/auth/estudiante/login', {
        codigoAula: 'ABC234',
        estudianteId: studentId,
        pin: '5826',
      })
    ).status,
    401,
  );
  await connection.execute("UPDATE iam_perfil_estudiante SET estado='ACTIVO' WHERE id=?", [
    studentId,
  ]);
  await connection.execute("UPDATE escuela_aula SET estado='ARCHIVADA' WHERE id=?", [classroomId]);
  assert.equal(
    (await request('POST', '/auth/estudiante/aula', { codigoAula: 'ABC234' })).status,
    404,
  );
  assert.equal(
    (
      await request('POST', '/auth/estudiante/login', {
        codigoAula: 'ABC234',
        estudianteId: studentId,
        pin: '5826',
      })
    ).status,
    401,
  );
  await connection.execute("UPDATE escuela_aula SET estado='ACTIVA' WHERE id=?", [classroomId]);
});
test('Otro familiar no lista ni modifica perfiles ajenos', async () => {
  const foreign = await request('POST', '/auth/registro', {
    nombre: 'Otro Familiar',
    email: 'otro-e2e@example.invalid',
    password,
    rol: 'FAMILIAR',
  });
  const [events] = await connection.execute(
    "SELECT payload FROM admin_outbox_evento WHERE agregado_id=? AND evento_tipo='IAM_VERIFICAR_EMAIL'",
    [foreign.body.id],
  );
  const event =
    typeof events[0].payload === 'string' ? JSON.parse(events[0].payload) : events[0].payload;
  await request('POST', '/auth/verificar-correo', { token: event.token });
  const foreignLogin = await request('POST', '/auth/login', {
    email: 'otro-e2e@example.invalid',
    password,
  });
  const foreignToken = foreignLogin.body.accessToken;
  assert.deepEqual((await request('GET', '/estudiantes', undefined, foreignToken)).body, []);
  assert.deepEqual((await request('GET', '/consentimientos', undefined, foreignToken)).body, []);
  assert.equal(
    (await request('DELETE', `/consentimientos/${consentId}`, undefined, foreignToken)).status,
    403,
  );
  assert.equal(
    (
      await request(
        'POST',
        `/estudiantes/${studentId}/restablecer-pin`,
        { pin: '8253' },
        foreignToken,
      )
    ).status,
    403,
  );
  assert.equal(
    (await request('DELETE', `/estudiantes/${studentId}`, undefined, foreignToken)).status,
    403,
  );
});
test('Recuperación no enumera correos; cambio invalida sesiones y enlace', async () => {
  const unknown = await request('POST', '/auth/recuperar', { email: 'ausente@example.invalid' });
  const known = await request('POST', '/auth/recuperar', { email });
  assert.equal(known.status, 202);
  assert.deepEqual(known.body, unknown.body);
  const token = await mailToken('IAM_RECUPERAR_PASSWORD');
  assert.equal(
    (await request('POST', '/auth/restablecer', { token, password: changedPassword })).status,
    200,
  );
  assert.equal(
    (await request('POST', '/auth/restablecer', { token, password: changedPassword })).status,
    400,
  );
  assert.equal((await request('GET', '/auth/me', undefined, bearer)).status, 401);
  const result = await request('POST', '/auth/login', { email, password: changedPassword });
  assert.equal(result.status, 200);
  bearer = result.body.accessToken;
  refresh = result.cookie;
});
test('Una sesión adulta inactiva no permite acceso ni renovación', async () => {
  const claims = JSON.parse(Buffer.from(bearer.split('.')[1], 'base64url').toString());
  await connection.execute(
    'UPDATE iam_refresh_token SET ultima_actividad_en=DATE_SUB(UTC_TIMESTAMP(),INTERVAL 31 MINUTE) WHERE id=?',
    [claims.sid],
  );
  assert.equal((await request('GET', '/auth/me', undefined, bearer)).status, 401);
  assert.equal((await request('POST', '/auth/refresh', undefined, undefined, refresh)).status, 401);
  const result = await request('POST', '/auth/login', { email, password: changedPassword });
  assert.equal(result.status, 200);
  bearer = result.body.accessToken;
});
test('Cada rol administrativo exige MFA incluso sobre una sesión existente', async () => {
  for (const role of ['EDITOR', 'REVISOR', 'ADMIN_PLATAFORMA']) {
    await connection.execute('INSERT INTO iam_cuenta_rol (cuenta_id,rol_codigo) VALUES (?,?)', [
      accountId,
      role,
    ]);
    try {
      const denied = await request('POST', '/auth/login', { email, password: changedPassword });
      assert.equal(denied.status, 403, role);
      assert.equal(denied.body.title, 'MFA_REQUERIDO', role);
      assert.equal((await request('GET', '/auth/me', undefined, bearer)).status, 401, role);
    } finally {
      await connection.execute('DELETE FROM iam_cuenta_rol WHERE cuenta_id=? AND rol_codigo=?', [
        accountId,
        role,
      ]);
    }
  }
  assert.equal((await request('GET', '/auth/me', undefined, bearer)).status, 200);
});

test('MFA cifra el secreto, exige código y consume recuperación una vez', async () => {
  const configured = await request(
    'POST',
    '/auth/mfa/configurar',
    { password: changedPassword },
    bearer,
  );
  assert.equal(configured.status, 200);
  const code = generateSync({ secret: configured.body.secreto });
  const enabled = await request('POST', '/auth/mfa/verificar', { codigo: code }, bearer);
  assert.equal(enabled.status, 200);
  assert.equal(enabled.body.codigosRecuperacion.length, 8);
  assert.equal((await request('GET', '/auth/me', undefined, bearer)).status, 401);
  assert.equal(
    (await request('POST', '/auth/login', { email, password: changedPassword })).status,
    401,
  );
  const login = await request('POST', '/auth/login', {
    email,
    password: changedPassword,
    codigoMfa: generateSync({ secret: configured.body.secreto }),
  });
  assert.equal(login.status, 200);
  bearer = login.body.accessToken;
  const recovery = enabled.body.codigosRecuperacion[0];
  assert.equal(
    (
      await request('POST', '/auth/login', {
        email,
        password: changedPassword,
        codigoRecuperacion: recovery,
      })
    ).status,
    200,
  );
  assert.equal(
    (
      await request('POST', '/auth/login', {
        email,
        password: changedPassword,
        codigoRecuperacion: recovery,
      })
    ).status,
    401,
  );
});
test('Solicitudes de datos quedan pendientes y eliminación suspende el acceso', async () => {
  const deletion = await request(
    'DELETE',
    `/estudiantes/${additionalStudentId}`,
    undefined,
    bearer,
  );
  assert.equal(deletion.status, 202);
  assert.equal(deletion.body.estado, 'PENDIENTE');
  const [rows] = await connection.execute('SELECT estado FROM iam_perfil_estudiante WHERE id=?', [
    additionalStudentId,
  ]);
  assert.equal(rows[0].estado, 'PENDIENTE_ELIMINACION');
});
test('Exportación queda pendiente y revocar consentimiento bloquea sesión infantil', async () => {
  const result = await request('POST', `/estudiantes/${studentId}/exportar`, {}, bearer);
  assert.equal(result.status, 202);
  assert.equal(result.body.estado, 'PENDIENTE');
  assert.equal(
    (await request('DELETE', `/consentimientos/${consentId}`, undefined, bearer)).status,
    204,
  );
  assert.equal((await request('GET', '/auth/me', undefined, studentBearer)).status, 401);
  const [rows] = await connection.execute('SELECT estado FROM iam_perfil_estudiante WHERE id=?', [
    studentId,
  ]);
  assert.equal(rows[0].estado, 'SUSPENDIDO');
  assert.deepEqual(
    (await request('POST', '/auth/estudiante/aula', { codigoAula: 'ABC234' })).body.perfiles,
    [],
  );
});
test('Exportación genera JSON y PDF, firma por formato y caducidad real', async () => {
  const { processExports } = require('../../scripts/iam-export-worker.cjs');
  await connection.execute(
    "INSERT INTO progreso_maestria_habilidad (estudiante_id,habilidad,valor,items_contados) VALUES (?,'LIT',72,6)",
    [studentId],
  );
  const result = await processExports(connection);
  assert.equal(result.fallidas, 0);
  assert.equal(result.completadas, 1);
  const listed = await request('GET', '/datos-personales', undefined, bearer);
  assert.equal(listed.status, 200);
  const item = listed.body.find((row) => row.tipo === 'EXPORTACION');
  assert.equal(item.estado, 'COMPLETADA');
  assert.ok(item.descargas);
  const jsonResponse = await fetch(baseUrl + '/' + item.descargas.json);
  assert.equal(jsonResponse.status, 200);
  assert.equal(jsonResponse.headers.get('cache-control'), 'no-store');
  const data = await jsonResponse.json();
  assert.equal(data.perfil.id, studentId);
  assert.equal(Number(data.registros.progreso_maestria_habilidad[0].valor), 72);
  assert.equal(JSON.stringify(data).includes('pin_hash'), false);
  assert.equal(JSON.stringify(data).includes('password'), false);
  const pdf = await fetch(baseUrl + '/' + item.descargas.pdf);
  assert.equal(pdf.status, 200);
  assert.equal(
    Buffer.from(await pdf.arrayBuffer())
      .subarray(0, 5)
      .toString(),
    '%PDF-',
  );
  assert.equal(
    (await fetch(baseUrl + '/' + item.descargas.json.replace('/json?', '/pdf?'))).status,
    404,
  );
  assert.equal((await request('GET', '/datos-personales')).status, 401);
  assert.equal((await processExports(connection)).completadas, 0);
  await connection.execute(
    'UPDATE iam_exportacion SET vence_en=DATE_SUB(UTC_TIMESTAMP(),INTERVAL 1 SECOND) WHERE solicitud_id=?',
    [item.id],
  );
  assert.equal((await fetch(baseUrl + '/' + item.descargas.json)).status, 404);
  await processExports(connection);
  const [remaining] = await connection.execute(
    'SELECT solicitud_id FROM iam_exportacion WHERE solicitud_id=?',
    [item.id],
  );
  assert.equal(remaining.length, 0);
});

test('Correo reintenta sin filtrar secretos y limpia tokens tras entrega simulada', async () => {
  const { deliverPending } = require('../../scripts/iam-mail-worker.cjs');
  const emailMail = 'entrega@example.invalid';
  const registered = await request('POST', '/auth/registro', {
    nombre: 'Entrega',
    email: emailMail,
    password,
    rol: 'FAMILIAR',
  });
  assert.equal(registered.status, 201);
  const [events] = await connection.execute(
    "SELECT id,payload FROM admin_outbox_evento WHERE agregado_id=? AND evento_tipo='IAM_VERIFICAR_EMAIL'",
    [registered.body.id],
  );
  const token = (
    typeof events[0].payload === 'string' ? JSON.parse(events[0].payload) : events[0].payload
  ).token;
  const config = {
    baseUrl: 'https://lectura.example.invalid/api/v1',
    from: 'noreply@example.invalid',
  };
  const failure = await deliverPending(
    connection,
    {
      sendMail: async () => {
        throw new Error('SMTP de prueba no disponible');
      },
    },
    config,
  );
  assert.ok(failure.fallidos >= 1);
  await connection.execute('UPDATE admin_outbox_evento SET proximo_intento_en=NULL WHERE id=?', [
    events[0].id,
  ]);
  const delivered = [];
  const success = await deliverPending(
    connection,
    {
      sendMail: async (message) => {
        delivered.push(message);
        return { accepted: [message.to.address], rejected: [] };
      },
    },
    config,
  );
  assert.equal(success.enviados, 1);
  assert.equal(delivered[0].to.address, emailMail);
  const [[saved]] = await connection.execute(
    'SELECT payload,publicado_en FROM admin_outbox_evento WHERE id=?',
    [events[0].id],
  );
  assert.ok(saved.publicado_en);
  assert.equal(JSON.stringify(saved.payload).includes(token), false);
  assert.equal((await request('POST', '/auth/verificar-correo', { token })).status, 200);
  assert.equal((await request('POST', '/auth/verificar-correo', { token })).status, 400);
});

test('Eliminación autorizada borra perfil y progreso sin afectar a otros estudiantes', async () => {
  const { processErasures } = require('../../scripts/iam-erasure-worker.cjs');
  await connection.execute(
    "INSERT INTO progreso_maestria_habilidad (estudiante_id,habilidad,valor,items_contados) VALUES (?,'INF',65,8)",
    [additionalStudentId],
  );
  await connection.execute(
    "INSERT INTO gamificacion_asiento_puntos (estudiante_id,puntos,motivo,evento_origen,fecha_lima) VALUES (?,10,'PRUEBA',?,DATE(DATE_SUB(UTC_TIMESTAMP(),INTERVAL 5 HOUR)))",
    [additionalStudentId, randomUUID()],
  );
  await connection.execute(
    "INSERT INTO gamificacion_asiento_puntos (estudiante_id,puntos,motivo,evento_origen,fecha_lima) VALUES (?,10,'PRUEBA',?,DATE(DATE_SUB(UTC_TIMESTAMP(),INTERVAL 5 HOUR)))",
    [studentId, randomUUID()],
  );
  await assert.rejects(
    connection.execute('DELETE FROM gamificacion_asiento_puntos WHERE estudiante_id=?', [
      studentId,
    ]),
  );
  const result = await processErasures(connection);
  assert.equal(result.completadas, 1);
  assert.equal(result.fallidas, 0);
  for (const table of [
    'iam_perfil_estudiante',
    'gamificacion_asiento_puntos',
    'progreso_maestria_habilidad',
  ]) {
    const [rows] = await connection.execute(
      `SELECT * FROM ${table} WHERE ${table === 'iam_perfil_estudiante' ? 'id' : 'estudiante_id'}=?`,
      [additionalStudentId],
    );
    assert.equal(rows.length, 0);
  }
  const [[other]] = await connection.execute(
    'SELECT COUNT(*) AS total FROM gamificacion_asiento_puntos WHERE estudiante_id=?',
    [studentId],
  );
  assert.equal(other.total, 1);
  const [[aggregate]] = await connection.query(
    "SELECT perfiles,suma_valores FROM iam_estadistica_anonima WHERE habilidad='INF'",
  );
  assert.equal(aggregate.perfiles, 1);
  assert.equal(Number(aggregate.suma_valores), 65);
  const [audit] = await connection.execute(
    'SELECT id FROM admin_auditoria WHERE actor_id=? OR entidad_id=?',
    [additionalStudentId, additionalStudentId],
  );
  assert.equal(audit.length, 0);
  const listed = await request('GET', '/datos-personales', undefined, bearer);
  assert.equal(listed.body.find((row) => row.tipo === 'ELIMINACION').estado, 'COMPLETADA');
  assert.equal((await processErasures(connection)).completadas, 0);
  await assert.rejects(
    connection.execute('DELETE FROM gamificacion_asiento_puntos WHERE estudiante_id=?', [
      studentId,
    ]),
  );
});

test('La consulta pública de aula limita intentos por IP', async () => {
  let limited = false;
  for (let i = 0; i < 21; i++) {
    const result = await request('POST', '/auth/estudiante/aula', { codigoAula: 'ZZZ999' });
    if (result.status === 429) {
      limited = true;
      break;
    }
  }
  assert.equal(limited, true);
});
