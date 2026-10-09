const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { randomBytes } = require('node:crypto');
const { spawn, spawnSync } = require('node:child_process');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const mysql = require('mysql2/promise');
const { generateSync } = require('otplib');

const root = path.resolve(__dirname, '../..');
const databaseName = `bd_lectura_iam_test_${randomBytes(6).toString('hex')}`;
const port = 33101;
const baseUrl = `http://127.0.0.1:${port}/api/v1`;
let connection, server;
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
async function mailToken(type) {
  const [rows] = await connection.execute(
    'SELECT payload FROM admin_outbox_evento WHERE agregado_id=? AND evento_tipo=? ORDER BY creado_en DESC LIMIT 1',
    [accountId, type],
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
    port: 3306,
    user: 'root',
    timezone: 'Z',
  });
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
      '--port=3306',
      '--user=root',
      '--default-character-set=utf8mb4',
    ],
    { input: schema, encoding: 'utf8', windowsHide: true },
  );
  assert.equal(imported.status, 0, 'No se pudo preparar el esquema aislado');
  await connection.query(`USE ${databaseName}`);
  const env = {
    ...process.env,
    NODE_ENV: 'test',
    PORT: String(port),
    HOST: '127.0.0.1',
    DB_NAME: databaseName,
    DB_HOST: '127.0.0.1',
    DB_PORT: '3306',
    DB_USER: 'root',
    DB_PASSWORD: '',
    JWT_SECRET: randomBytes(32).toString('hex'),
    MFA_ENCRYPTION_KEY: randomBytes(32).toString('hex'),
  };
  const migration = spawnSync(process.execPath, ['scripts/migrate.cjs'], {
    cwd: root,
    env,
    encoding: 'utf8',
    windowsHide: true,
  });
  assert.equal(migration.status, 0, 'No se pudo migrar el esquema aislado');
  server = spawn(process.execPath, ['dist/main.js'], {
    cwd: root,
    env,
    stdio: 'ignore',
    windowsHide: true,
  });
  for (let attempt = 0; attempt < 60; attempt++) {
    if (server.exitCode !== null)
      throw new Error('El backend terminó durante el arranque de pruebas');
    try {
      if ((await request('GET', '/health')).status === 200) return;
    } catch {}
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error('El backend de pruebas no respondió');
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

test('Registro rechaza rol privilegiado y datos adicionales', async () => {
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
});
test('Una sesión adulta inactiva no permite acceso ni renovación', async () => {
  const claims = JSON.parse(Buffer.from(bearer.split('.')[1], 'base64url').toString());
  await connection.execute(
    'UPDATE iam_refresh_token SET ultima_actividad_en=DATE_SUB(UTC_TIMESTAMP(),INTERVAL 31 MINUTE) WHERE id=?',
    [claims.sid],
  );
  assert.equal((await request('GET', '/auth/me', undefined, bearer)).status, 401);
  const result = await request('POST', '/auth/login', { email, password: changedPassword });
  assert.equal(result.status, 200);
  bearer = result.body.accessToken;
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
});
