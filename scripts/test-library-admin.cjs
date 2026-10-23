const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { randomUUID, randomBytes, createHash } = require('node:crypto');
const jwt = require('jsonwebtoken');
const mysql = require('mysql2/promise');
require('dotenv').config({ quiet: true });
const dbName = 'bd_lectura_mod2_test_20261022';
const base = (process.env.LIBRARY_API_BASE_URL || 'http://127.0.0.1:3017/api/v1').replace(
  /\/$/,
  '',
);
if ((process.env.DB_NAME || 'bd_lectura') === dbName)
  throw new Error('DB_NAME de la aplicación no puede apuntar a la base de prueba.');
async function main() {
  assert.ok(
    process.env.JWT_SECRET && process.env.JWT_SECRET.length >= 64,
    'Falta la clave JWT de desarrollo.',
  );
  let u = new URL(base);
  assert.equal(u.port, '3017', 'La prueba editorial se limita al backend aislado del puerto 3017.');
  const c = await mysql.createConnection({
    host: process.env.DB_HOST || '127.0.0.1',
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: dbName,
    timezone: 'Z',
  });
  let version;
  try {
    const before = await (await fetch(base + '/biblioteca')).json();
    const initialCount = before.cuentos.length;
    const [existing] = await c.execute(
      "SELECT COUNT(*) n FROM information_schema.columns WHERE table_schema=? AND table_name='contenido_recurso' AND column_name='uso'",
      [dbName],
    );
    assert.equal(existing[0].n, 1);
    const author = randomUUID(),
      reviewer = randomUUID(),
      authorSid = randomUUID(),
      reviewerSid = randomUUID();
    for (const [id, name, email, role, sid] of [
      [author, 'Editor de integración', `${author}@example.invalid`, 'EDITOR', authorSid],
      [reviewer, 'Revisor de integración', `${reviewer}@example.invalid`, 'REVISOR', reviewerSid],
    ]) {
      await c.execute(
        "INSERT INTO iam_cuenta_adulta(id,nombre,email,password_hash,estado,email_verificado_en) VALUES (?,?,?,'!integration-test-only','ACTIVA',UTC_TIMESTAMP(6))",
        [id, name, email],
      );
      await c.execute('INSERT INTO iam_cuenta_rol(cuenta_id,rol_codigo) VALUES (?,?)', [id, role]);
      await c.execute(
        "INSERT INTO iam_refresh_token(id,cuenta_id,estudiante_id,dispositivo_id,token_hash,vence_en,revocado_en,reemplazado_por_id,ultima_actividad_en,contexto,mfa_verificada,codigo_aula) VALUES (?, ?,NULL,NULL,?,DATE_ADD(UTC_TIMESTAMP(6),INTERVAL 15 MINUTE),NULL,NULL,UTC_TIMESTAMP(6),'ADULTO',TRUE,NULL)",
        [sid, id, createHash('sha256').update(randomBytes(32)).digest('hex')],
      );
    }
    const token = (id) =>
      jwt.sign(
        { sub: id, sid: id === author ? authorSid : reviewerSid, tipo: 'ADULTO' },
        process.env.JWT_SECRET,
        {
          algorithm: 'HS256',
          expiresIn: '15m',
          issuer: 'lectoaventura',
          audience: 'lectoaventura-app',
        },
      );
    const claims = jwt.verify(token(author), process.env.JWT_SECRET, {
      algorithms: ['HS256'],
      issuer: 'lectoaventura',
      audience: 'lectoaventura-app',
    });
    assert.equal(claims.sid, authorSid);
    const [sessionCheck] = await c.execute(
      'SELECT r.id,r.cuenta_id,r.contexto,r.mfa_verificada,(r.vence_en>UTC_TIMESTAMP(6)) vigente,(r.ultima_actividad_en>UTC_TIMESTAMP(6)-INTERVAL 30 MINUTE) activa,a.estado FROM iam_refresh_token r JOIN iam_cuenta_adulta a ON a.id=r.cuenta_id WHERE r.id=?',
      [authorSid],
    );
    if (!sessionCheck.length || !sessionCheck[0].activa)
      throw Error('La sesión sintética no quedó vigente en la base aislada.');
    const me = await fetch(base + '/auth/me', {
      headers: { Authorization: `Bearer ${token(author)}` },
    });
    if (!me.ok)
      throw Error(`La sesión sintética no pasó IAM: HTTP ${me.status} ${await me.text()}`);
    async function post(route, who, body) {
      return fetch(base + route, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token(who)}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
    }
    const cover = fs
      .readFileSync(path.resolve(__dirname, '../assets/library-demo/1.webp'))
      .toString('base64');
    const missionsResponse = await fetch(base + '/biblioteca/admin/misiones', {
      headers: { Authorization: `Bearer ${token(author)}` },
    });
    assert.equal(missionsResponse.status, 200);
    const mission = (await missionsResponse.json()).misiones[0];
    assert.ok(mission);
    const draft = await post('/biblioteca/admin/borradores', author, {
      titulo: 'Prueba editorial temporal de integración',
      autor: 'Equipo de pruebas',
      rangoEdad: 'R1',
      dificultad: 1,
      tematica: 'Pruebas',
      tipoTexto: 'CUENTO',
      habilidad: 'LIT',
      misionId: mission.id,
      licencia: 'Material sintético para prueba aislada',
      parrafos: ['La estrella encontró su camino.', 'La estrella volvió a casa.'],
      imagen: {
        base64: `data:image/webp;base64,${cover}`,
        textoAlternativo: 'Ilustración de una estrella en el bosque.',
      },
    });
    assert.equal(draft.status, 201, await draft.clone().text());
    const created = await draft.json();
    version = created.versionId;
    console.log('PASS editor MFA crea borrador con portada y mision vinculada');
    const sent = await post(`/biblioteca/admin/${version}/revision`, author, {});
    assert.equal(sent.status, 201);
    console.log('PASS editor envía versión a revisión');
    const blocked = await post(`/biblioteca/admin/${version}/publicar`, author, {});
    assert.equal(blocked.status, 401);
    console.log('PASS autor no puede revisar ni publicar; operación exige rol REVISOR');
    const published = await post(`/biblioteca/admin/${version}/publicar`, reviewer, {});
    assert.equal(published.status, 201);
    assert.equal((await published.json()).estado, 'PUBLICADO');
    console.log('PASS revisor distinto publica mediante las reglas MariaDB');
    const visible = await (await fetch(base + '/biblioteca')).json();
    assert.ok(visible.cuentos.some((x) => x.versionId === version));
    await c.execute(
      "UPDATE contenido_version_lectura SET estado='ARCHIVADO' WHERE id=? AND estado='PUBLICADO'",
      [version],
    );
    const after = await (await fetch(base + '/biblioteca')).json();
    assert.equal(after.cuentos.length, initialCount);
    console.log(
      'PASS contenido de integración archivado en la base aislada y catálogo de prueba vuelve a su cantidad inicial',
    );
  } finally {
    await c.end();
  }
}
main().catch((e) => {
  console.error(`FAIL flujo editorial Biblioteca: ${e.message}`);
  process.exitCode = 1;
});
