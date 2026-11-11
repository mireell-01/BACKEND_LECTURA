const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { randomUUID, randomBytes, createHash } = require('node:crypto');
const jwt = require('jsonwebtoken');
const mysql = require('mysql2/promise');
require('dotenv').config({ quiet: true });
const testTargets = new Map([
  ['bd_lectura_mod2_test_20261022', '3017'],
  ['bd_lectura_mod3_test_20261024', '3018'],
]);
const dbName = process.env.LIBRARY_TEST_DB_NAME || 'bd_lectura_mod2_test_20261022';
const expectedPort = testTargets.get(dbName);
if (!expectedPort) throw new Error('La prueba solo admite las bases aisladas de módulos 2 y 3.');
const base = (
  process.env.LIBRARY_API_BASE_URL || `http://127.0.0.1:${expectedPort}/api/v1`
).replace(/\/$/, '');
if ((process.env.DB_NAME || 'bd_lectura') === dbName)
  throw new Error('DB_NAME de la aplicación no puede apuntar a la base de prueba.');
async function main() {
  assert.ok(
    process.env.JWT_SECRET && process.env.JWT_SECRET.length >= 64,
    'Falta la clave JWT de desarrollo.',
  );
  const u = new URL(base);
  assert.equal(u.hostname, '127.0.0.1');
  assert.equal(
    u.port,
    expectedPort,
    `La prueba editorial se limita al backend aislado del puerto ${expectedPort}.`,
  );
  const c = await mysql.createConnection({
    host: process.env.DB_HOST || '127.0.0.1',
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: dbName,
    timezone: 'Z',
  });
  let version;
  const temporaryMissionIds = [];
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
    const missionCatalogResponse = await fetch(base + '/biblioteca/admin/catalogo-misiones', {
      headers: { Authorization: `Bearer ${token(author)}` },
    });
    assert.equal(missionCatalogResponse.status, 200);
    const missionCatalog = await missionCatalogResponse.json();
    assert.equal(missionCatalog.mundos.length, 5);
    const [worldSkills] = await c.execute(
      'SELECT mundo_id AS mundoId, habilidad FROM aventura_mundo_habilidad ORDER BY mundo_id,habilidad',
    );
    const compatible = worldSkills
      .map((worldSkill) => ({
        worldSkill,
        reading: missionCatalog.lecturas.find((item) =>
          String(item.habilidades || '')
            .split(',')
            .map((skill) => skill.trim())
            .includes(worldSkill.habilidad),
        ),
      }))
      .find((item) => item.reading);
    if (!compatible) {
      assert.equal(
        dbName,
        'bd_lectura_mod2_test_20261022',
        'La base mod3 de pruebas debe tener cuentos publicados con actividades.',
      );
      console.log(
        'SKIP administración de misiones: mod2_test no tiene cuentos publicados con actividades; este caso se ejecuta en mod3_test',
      );
    } else {
      const createMissionResponse = await post('/biblioteca/admin/misiones', author, {
        mundoId: compatible.worldSkill.mundoId,
        titulo: 'Misión temporal de integración con lectura',
        lecturaIds: [compatible.reading.lecturaId],
      });
      assert.equal(createMissionResponse.status, 201, await createMissionResponse.clone().text());
      const createdMission = await createMissionResponse.json();
      temporaryMissionIds.push(createdMission.id);
      assert.equal(createdMission.mundoId, compatible.worldSkill.mundoId);
      const emptyMissionResponse = await post('/biblioteca/admin/misiones', author, {
        mundoId: compatible.worldSkill.mundoId,
        titulo: 'Misión temporal de asociación',
      });
      assert.equal(emptyMissionResponse.status, 201, await emptyMissionResponse.clone().text());
      const emptyMission = await emptyMissionResponse.json();
      temporaryMissionIds.push(emptyMission.id);
      const unavailableLink = await post(
        `/biblioteca/admin/misiones/${emptyMission.id}/lecturas`,
        author,
        { lecturaId: randomUUID() },
      );
      assert.equal(unavailableLink.status, 400, await unavailableLink.clone().text());
      const linked = await post(`/biblioteca/admin/misiones/${emptyMission.id}/lecturas`, author, {
        lecturaId: compatible.reading.lecturaId,
      });
      assert.equal(linked.status, 201, await linked.clone().text());
      assert.equal((await linked.json()).agregado, true);
      const duplicateLink = await post(
        `/biblioteca/admin/misiones/${emptyMission.id}/lecturas`,
        author,
        { lecturaId: compatible.reading.lecturaId },
      );
      assert.equal(duplicateLink.status, 201, await duplicateLink.clone().text());
      assert.equal((await duplicateLink.json()).agregado, false);
      const beforeInvalidCreateResponse = await fetch(
        base + '/biblioteca/admin/catalogo-misiones',
        { headers: { Authorization: `Bearer ${token(author)}` } },
      );
      const beforeInvalidCreate = await beforeInvalidCreateResponse.json();
      const missionCountBeforeInvalid = Number(
        beforeInvalidCreate.mundos.find((item) => item.id === compatible.worldSkill.mundoId)
          .totalMisiones,
      );
      const invalidCreate = await post('/biblioteca/admin/misiones', author, {
        mundoId: compatible.worldSkill.mundoId,
        titulo: 'Misión temporal sin cuento publicado',
        lecturaIds: [randomUUID()],
      });
      assert.equal(invalidCreate.status, 400, await invalidCreate.clone().text());
      const afterInvalidCreateResponse = await fetch(base + '/biblioteca/admin/catalogo-misiones', {
        headers: { Authorization: `Bearer ${token(author)}` },
      });
      const afterInvalidCreate = await afterInvalidCreateResponse.json();
      assert.equal(
        Number(
          afterInvalidCreate.mundos.find((item) => item.id === compatible.worldSkill.mundoId)
            .totalMisiones,
        ),
        missionCountBeforeInvalid,
        'La transacción debe revertir una misión con cuento no publicado.',
      );
      const compatibleSkills = new Set(
        String(compatible.reading.habilidades || '')
          .split(',')
          .map((skill) => skill.trim()),
      );
      const incompatibleWorld = missionCatalog.mundos.find((world) => {
        const focus = worldSkills
          .filter((worldSkill) => worldSkill.mundoId === world.id)
          .map((worldSkill) => worldSkill.habilidad);
        return focus.length > 0 && !focus.some((skill) => compatibleSkills.has(skill));
      });
      if (incompatibleWorld) {
        const currentCatalogResponse = await fetch(base + '/biblioteca/admin/catalogo-misiones', {
          headers: { Authorization: `Bearer ${token(author)}` },
        });
        const currentCatalog = await currentCatalogResponse.json();
        const beforeInvalidCreate = Number(
          currentCatalog.mundos.find((item) => item.id === incompatibleWorld.id).totalMisiones,
        );
        const invalidMissionResponse = await post('/biblioteca/admin/misiones', author, {
          mundoId: incompatibleWorld.id,
          titulo: 'Misión temporal incompatible',
          lecturaIds: [compatible.reading.lecturaId],
        });
        assert.equal(
          invalidMissionResponse.status,
          400,
          await invalidMissionResponse.clone().text(),
        );
        const afterInvalidCatalogResponse = await fetch(
          base + '/biblioteca/admin/catalogo-misiones',
          {
            headers: { Authorization: `Bearer ${token(author)}` },
          },
        );
        const afterInvalidCatalog = await afterInvalidCatalogResponse.json();
        assert.equal(
          Number(
            afterInvalidCatalog.mundos.find((item) => item.id === incompatibleWorld.id)
              .totalMisiones,
          ),
          beforeInvalidCreate,
          'La transacción debe revertir una misión con cuento incompatible.',
        );
        console.log('PASS misión rechaza cuento sin habilidad del mundo y revierte la transacción');
      }
      console.log(
        'PASS catálogo y administración de misiones con cuento compatible e idempotencia',
      );
    }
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
    if (version) {
      const [[temporaryReading]] = await c.execute(
        'SELECT lectura_id FROM contenido_version_lectura WHERE id=?',
        [version],
      );
      if (temporaryReading?.lectura_id) {
        await c.execute('DELETE FROM aventura_mision_lectura WHERE lectura_id=?', [
          temporaryReading.lectura_id,
        ]);
      }
    }
    for (const missionId of temporaryMissionIds) {
      await c.execute('DELETE FROM aventura_mision_lectura WHERE mision_id=?', [missionId]);
      await c.execute('DELETE FROM aventura_mision WHERE id=?', [missionId]);
    }
    await c.end();
  }
}
main().catch((e) => {
  console.error(`FAIL flujo editorial Biblioteca: ${e.message}`);
  process.exitCode = 1;
});
