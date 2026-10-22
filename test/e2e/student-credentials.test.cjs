const { test } = require('node:test');
const assert = require('node:assert/strict');
const { randomBytes } = require('node:crypto');
const isolatedIam = require('../support/isolated-iam.cjs');
const environment = isolatedIam(33103);

test('Registro, usuario único, login, renovación y logout del estudiante', async () => {
  const usuario = 'qa_' + randomBytes(8).toString('hex');
  const password = randomBytes(18).toString('hex');
  const db = environment.connection;
  const request = async (path, body, headers = {}) => {
    const response = await fetch(environment.baseUrl + '/auth/' + path, {
      method: body === undefined ? 'GET' : 'POST',
      headers: { 'Content-Type': 'application/json', ...headers },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const json = response.status === 204 ? null : await response.json();
    return {
      status: response.status,
      json,
      cookie: response.headers.get('set-cookie')?.split(';')[0],
    };
  };
  let id;
  try {
    assert.equal(
      (await request('estudiante/registro', { usuario, password, edad: 0 })).status,
      400,
    );
    assert.equal(
      (
        await request('estudiante/registro', {
          usuario,
          password,
          edad: 10,
          nombre: 'No permitido',
        })
      ).status,
      400,
    );
    assert.equal(
      (await request('estudiante/registro', { usuario, password, edad: 10 })).status,
      201,
    );
    const [rows] = await db.execute(
      'SELECT id,usuario,password_hash,edad_registro,anio_nacimiento,responsable_principal_id FROM iam_perfil_estudiante WHERE usuario=?',
      [usuario],
    );
    assert.equal(rows.length, 1);
    id = rows[0].id;
    assert.match(rows[0].password_hash, /^\$argon2/);
    assert.notEqual(rows[0].password_hash, password);
    assert.equal(rows[0].edad_registro, 10);
    assert.equal(rows[0].anio_nacimiento, null);
    assert.equal(rows[0].responsable_principal_id, null);
    assert.equal(
      (await request('estudiante/registro', { usuario: usuario.toUpperCase(), password, edad: 10 }))
        .status,
      409,
    );
    assert.equal(
      (await request('estudiante/acceso', { usuario, password: 'incorrecta' })).status,
      401,
    );
    const login = await request('estudiante/acceso', { usuario: usuario.toUpperCase(), password });
    assert.equal(login.status, 200);
    assert.deepEqual(login.json.usuario.roles, ['ESTUDIANTE']);
    const headers = { Authorization: 'Bearer ' + login.json.accessToken };
    const me = await request('me', undefined, headers);
    assert.equal(me.status, 200);
    assert.equal(me.json.alias, usuario);
    assert.equal(me.json.passwordHash, undefined);
    const adultOnly = await fetch(environment.baseUrl + '/estudiantes', { headers });
    assert.equal(adultOnly.status, 403);
    const refreshed = await request('refresh', {}, { Cookie: login.cookie });
    assert.equal(refreshed.status, 200);
    assert.equal((await request('me', undefined, headers)).status, 401);
    const current = { Authorization: 'Bearer ' + refreshed.json.accessToken };
    assert.equal((await request('logout', {}, current)).status, 204);
    assert.equal((await request('me', undefined, current)).status, 401);
    assert.equal((await request('refresh', {}, { Cookie: refreshed.cookie })).status, 401);

    // Los fallos se acumulan incluso cuando llegan en paralelo.
    const failures = await Promise.all(
      Array.from({ length: 5 }, () =>
        request('estudiante/acceso', { usuario, password: 'incorrecta' }),
      ),
    );
    assert.ok(failures.every((response) => response.status === 401));
    const [locked] = await db.execute(
      'SELECT intentos_pin,bloqueado_hasta FROM iam_perfil_estudiante WHERE id=?',
      [id],
    );
    assert.equal(locked[0].intentos_pin, 5);
    assert.ok(locked[0].bloqueado_hasta > new Date());
    assert.equal((await request('estudiante/acceso', { usuario, password })).status, 401);
    // Simular el transcurso del bloqueo solo en la base temporal.
    await db.execute(
      'UPDATE iam_perfil_estudiante SET bloqueado_hasta=DATE_SUB(UTC_TIMESTAMP(6), INTERVAL 1 SECOND) WHERE id=?',
      [id],
    );
    const unlocked = await request('estudiante/acceso', { usuario, password });
    assert.equal(unlocked.status, 200);
    const [reset] = await db.execute(
      'SELECT intentos_pin,bloqueado_hasta FROM iam_perfil_estudiante WHERE id=?',
      [id],
    );
    assert.equal(reset[0].intentos_pin, 0);
    assert.equal(reset[0].bloqueado_hasta, null);
    assert.equal(
      (
        await request(
          'logout',
          {},
          {
            Authorization: 'Bearer ' + unlocked.json.accessToken,
          },
        )
      ).status,
      204,
    );
  } finally {
    if (!id) {
      const [rows] = await db.execute('SELECT id FROM iam_perfil_estudiante WHERE usuario=?', [
        usuario,
      ]);
      id = rows[0]?.id;
    }
    if (id) {
      await db.execute(
        'UPDATE iam_refresh_token SET reemplazado_por_id=NULL WHERE estudiante_id=?',
        [id],
      );
      await db.execute('DELETE FROM iam_refresh_token WHERE estudiante_id=?', [id]);
      await db.execute('DELETE FROM iam_perfil_estudiante WHERE id=? AND usuario=?', [id, usuario]);
    }
  }
});
