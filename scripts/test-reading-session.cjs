const assert = require('node:assert/strict');
const { randomUUID: uuid } = require('node:crypto');
const jwt = require('jsonwebtoken');
const { connect, verifyApi, base } = require('./interactive-test-config.cjs');
(async () => {
  await verifyApi();
  const c = await connect();
  await c.end();
  const username = 'ses_' + uuid().replaceAll('-', '').slice(0, 16);
  const password = 'Lectura-' + uuid();
  async function req(path, body, token, cookie, expected = 200) {
    const r = await fetch(base + path, {
      method: body === undefined ? 'GET' : 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: 'Bearer ' + token } : {}),
        ...(cookie ? { Cookie: cookie } : {}),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    assert.equal(r.status, expected, path + ' HTTP ' + r.status);
    return {
      body: r.status === 204 ? null : await r.json(),
      cookie: r.headers.get('set-cookie')?.split(';')[0],
    };
  }
  await req('/auth/estudiante/registro', { usuario: username, password, edad: 8 }, null, null, 201);
  const login = await req('/auth/estudiante/acceso', { usuario: username, password });
  assert.ok(login.cookie);
  const original = jwt.decode(login.body.accessToken);
  const stories = (await req('/biblioteca')).body.cuentos;
  const session = (
    await req(
      '/sesiones-lectura',
      { versionId: stories[0].versionId, idempotencyKey: uuid() },
      login.body.accessToken,
      null,
      201,
    )
  ).body;
  const expired = jwt.sign(
    { sub: original.sub, sid: original.sid, tipo: 'ESTUDIANTE' },
    process.env.JWT_SECRET,
    { algorithm: 'HS256', expiresIn: -1, issuer: 'lectoaventura', audience: 'lectoaventura-app' },
  );
  await req('/sesiones-lectura/' + session.id, undefined, expired, null, 401);
  const refresh = await req('/auth/refresh', {}, null, login.cookie);
  assert.notEqual(refresh.cookie, login.cookie);
  const reopened = (
    await req(
      '/sesiones-lectura',
      { versionId: stories[0].versionId, idempotencyKey: uuid() },
      refresh.body.accessToken,
      null,
      201,
    )
  ).body;
  assert.equal(reopened.id, session.id);
  assert.equal(reopened.actividadActual?.id, session.actividadActual?.id);
  await req('/auth/logout', {}, refresh.body.accessToken, null, 204);
  await req('/sesiones-lectura/' + session.id, undefined, refresh.body.accessToken, null, 401);
  console.log(
    'PASS módulos 1/3: usuario/contraseña, token vencido, refresh rotativo, reanudación de la misma lectura y revocación al salir. No se eliminan los datos de prueba.',
  );
})().catch((e) => {
  console.error(e.code || e.message);
  process.exitCode = 1;
});
