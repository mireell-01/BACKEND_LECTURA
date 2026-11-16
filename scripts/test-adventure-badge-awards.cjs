const assert = require('node:assert/strict');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const mysql = require('mysql2/promise');

const database = 'bd_lectura_mod3_test_20261024';
const port = 3314;
const expectedDataDir = path.win32
  .normalize(
    path
      .resolve(__dirname, '..', '..', '.diagnostico', 'mariadb-fresco-expo-20261103')
      .replace(/\//g, '\\')
      .toLowerCase(),
  )
  .replace(/[\\]+$/, '');

async function main() {
  const c = await mysql.createConnection({
    host: '127.0.0.1',
    port,
    user: 'root',
    password: '',
    database,
    connectTimeout: 5000,
    timezone: 'Z',
  });
  let transaction = false;
  try {
    const [[target]] = await c.query(
      'SELECT DATABASE() AS databaseName,@@port AS port,@@datadir AS dataDir',
    );
    assert.equal(target.databaseName, database);
    assert.equal(Number(target.port), port);
    assert.equal(
      path.win32
        .normalize(String(target.dataDir).replace(/\//g, '\\').toLowerCase())
        .replace(/[\\]+$/, ''),
      expectedDataDir,
      'La prueba solo puede usar el datadir aislado de exposición.',
    );

    const [[student]] = await c.execute(
      "SELECT id FROM iam_perfil_estudiante WHERE usuario='expo_lector' AND estado='ACTIVO'",
    );
    assert.ok(student, 'Falta el perfil estudiantil sintético de exposición.');
    const [[world]] = await c.execute("SELECT id,codigo FROM aventura_mundo WHERE codigo='M1'");
    assert.ok(world, 'Falta el mundo M1.');
    const [[mission]] = await c.execute(
      `SELECT id FROM aventura_mision WHERE mundo_id=? AND titulo='Cuentos para explorar'`,
      [world.id],
    );
    assert.ok(mission, 'Falta la misión base de la demo.');
    const [readings] = await c.execute(
      `SELECT ml.lectura_id AS lecturaId,MIN(v.id) AS versionId
       FROM aventura_mision_lectura ml
       JOIN contenido_version_lectura v ON v.lectura_id=ml.lectura_id AND v.estado='PUBLICADO'
       WHERE ml.mision_id=?
       GROUP BY ml.lectura_id ORDER BY MIN(ml.orden)`,
      [mission.id],
    );
    assert.ok(readings.length >= 3, 'La misión base debe tener tres cuentos publicados.');

    await c.beginTransaction();
    transaction = true;
    const badgeRule = { tipo: 'MUNDO_COMPLETADO', mundo: 'M1' };
    const [[existingBadge]] = await c.execute(
      "SELECT id,regla FROM gamificacion_insignia WHERE codigo='MUNDO_EXPLORADOR'",
    );
    if (existingBadge) {
      const rule =
        typeof existingBadge.regla === 'string'
          ? JSON.parse(existingBadge.regla)
          : existingBadge.regla;
      assert.equal(rule.tipo, badgeRule.tipo);
      assert.equal(rule.mundo, badgeRule.mundo);
    } else {
      await c.execute(
        'INSERT INTO gamificacion_insignia(id,codigo,nombre,descripcion,regla) VALUES (?,?,?,?,?)',
        [
          randomUUID(),
          'MUNDO_EXPLORADOR',
          'Insignia de prueba',
          'Definición temporal para verificar el otorgamiento técnico.',
          JSON.stringify(badgeRule),
        ],
      );
    }

    const [[nextOrder]] = await c.execute(
      'SELECT COALESCE(MAX(orden),0)+1 AS orden FROM aventura_mision WHERE mundo_id=?',
      [world.id],
    );
    const extraMissions = [
      { id: randomUUID(), title: 'Insignia fixture: lectura 1', story: readings[0] },
      { id: randomUUID(), title: 'Insignia fixture: lectura 2', story: readings[1] },
    ];
    for (const [index, item] of extraMissions.entries()) {
      await c.execute('INSERT INTO aventura_mision(id,mundo_id,titulo,orden) VALUES (?,?,?,?)', [
        item.id,
        world.id,
        item.title,
        Number(nextOrder.orden) + index,
      ]);
      await c.execute(
        'INSERT INTO aventura_mision_lectura(mision_id,lectura_id,orden) VALUES (?,?,1)',
        [item.id, item.story.lecturaId],
      );
    }

    for (const skill of ['LIT', 'VOC'])
      await c.execute(
        `INSERT INTO progreso_maestria_habilidad(estudiante_id,habilidad,valor,items_contados)
         VALUES (?,?,65,1) ON DUPLICATE KEY UPDATE valor=65,items_contados=GREATEST(items_contados,1)`,
        [student.id, skill],
      );

    const { AventuraService } = require('../dist/modules/aventura/aventura.service');
    const adventure = new AventuraService({});
    await adventure.synchronize(c, student.id);
    let [[awards]] = await c.execute(
      `SELECT COUNT(*) AS total FROM gamificacion_insignia_otorgada o
       JOIN gamificacion_insignia i ON i.id=o.insignia_id
       WHERE o.estudiante_id=? AND i.codigo='MUNDO_EXPLORADOR'`,
      [student.id],
    );
    assert.equal(Number(awards.total), 0, 'La ubicación inicial no debe otorgar la insignia.');

    // Un mundo se completa al terminar todas sus misiones: se leen todos los cuentos de sus misiones.
    const [worldStories] = await c.execute(
      `SELECT DISTINCT v.id AS versionId FROM aventura_mision mi
       JOIN aventura_mision_lectura ml ON ml.mision_id=mi.id
       JOIN contenido_version_lectura v ON v.lectura_id=ml.lectura_id AND v.estado='PUBLICADO'
       WHERE mi.mundo_id=?`,
      [world.id],
    );
    const sessions = new Set([
      ...readings.map((reading) => String(reading.versionId)),
      ...worldStories.map((story) => String(story.versionId)),
    ]);
    for (const versionId of sessions)
      await c.execute(
        `INSERT INTO lectura_sesion_lectura
         (id,estudiante_id,version_lectura_id,estado,idempotency_key,finalizada_en)
         VALUES (?,?,?,'FINALIZADA',?,UTC_TIMESTAMP(6))`,
        [randomUUID(), student.id, versionId, randomUUID()],
      );

    await adventure.synchronize(c, student.id);
    [[awards]] = await c.execute(
      `SELECT COUNT(*) AS total FROM gamificacion_insignia_otorgada o
       JOIN gamificacion_insignia i ON i.id=o.insignia_id
       WHERE o.estudiante_id=? AND i.codigo='MUNDO_EXPLORADOR'`,
      [student.id],
    );
    assert.equal(Number(awards.total), 1, 'Terminar todas las misiones del mundo debe otorgarla.');

    await adventure.synchronize(c, student.id);
    [[awards]] = await c.execute(
      `SELECT COUNT(*) AS total FROM gamificacion_insignia_otorgada o
       JOIN gamificacion_insignia i ON i.id=o.insignia_id
       WHERE o.estudiante_id=? AND i.codigo='MUNDO_EXPLORADOR'`,
      [student.id],
    );
    assert.equal(Number(awards.total), 1, 'La sincronización repetida no debe duplicarla.');
    console.log(
      'PASS: insignia de mundo: no por el diagnóstico; sí al terminar todas sus misiones, sin duplicarse.',
    );
  } finally {
    if (transaction) await c.rollback();
    await c.end();
  }
}

main().catch((error) => {
  console.error(`FAIL prueba de insignias de aventura: ${error.message}`);
  process.exitCode = 1;
});
