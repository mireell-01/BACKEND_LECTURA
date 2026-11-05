const assert = require('node:assert/strict');
const path = require('node:path');
const mysql = require('mysql2/promise');
require('dotenv').config({ quiet: true });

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
const apiBase = 'http://127.0.0.1:3000/api/v1';
const badgeWorlds = [
  ['DEMO_MUNDO_EXPLORADOR', 'M1'],
  ['DEMO_MUNDO_DETECTIVE', 'M2'],
  ['DEMO_MUNDO_INVESTIGADOR', 'M3'],
  ['DEMO_MUNDO_CRITICO', 'M4'],
  ['DEMO_MUNDO_MAESTRO', 'M5'],
];

function normalizeWindowsPath(value) {
  return path.win32
    .normalize(String(value).replace(/\//g, '\\').toLowerCase())
    .replace(/[\\]+$/, '');
}

async function main() {
  const c = await mysql.createConnection({
    host: '127.0.0.1',
    port,
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database,
    connectTimeout: 5000,
    timezone: 'Z',
  });
  try {
    const [[target]] = await c.query(
      'SELECT DATABASE() AS databaseName,@@port AS port,@@datadir AS dataDir',
    );
    assert.equal(target.databaseName, database);
    assert.equal(Number(target.port), port);
    assert.equal(normalizeWindowsPath(target.dataDir), expectedDataDir);

    const health = await fetch(`${apiBase}/health/reading-test-target`);
    assert.equal(health.status, 200, 'La API debe confirmar el destino aislado.');
    const apiTarget = await health.json();
    assert.equal(apiTarget.database, database);
    assert.equal(Number(apiTarget.port), port);
    assert.equal(normalizeWindowsPath(apiTarget.dataDir), expectedDataDir);

    const [worlds] = await c.query(
      `SELECT m.codigo,COUNT(DISTINCT CASE WHEN mi.titulo LIKE 'DEMO%' THEN mi.id END) AS missionCount
       FROM aventura_mundo m LEFT JOIN aventura_mision mi ON mi.mundo_id=m.id
       WHERE m.codigo IN ('M1','M2','M3','M4','M5')
       GROUP BY m.codigo ORDER BY m.codigo`,
    );
    assert.equal(worlds.length, 5);
    for (const world of worlds)
      assert.equal(Number(world.missionCount), 3, `${world.codigo} no tiene tres misiones DEMO.`);

    const [missions] = await c.query(
      `SELECT mi.id,mi.titulo,
       COUNT(DISTINCT ml.lectura_id) AS readingCount,
       COUNT(DISTINCT CASE WHEN v.estado='PUBLICADO' THEN v.id END) AS publishedVersions,
       COUNT(DISTINCT i.id) AS questionCount,
       COUNT(DISTINCT CASE WHEN mh.habilidad IS NOT NULL THEN i.id END) AS compatibleQuestionCount,
       MAX(v.licencia) AS license
       FROM aventura_mision mi
       JOIN aventura_mundo m ON m.id=mi.mundo_id
       LEFT JOIN aventura_mision_lectura ml ON ml.mision_id=mi.id
       LEFT JOIN contenido_lectura l ON l.id=ml.lectura_id
       LEFT JOIN contenido_version_lectura v ON v.lectura_id=l.id
       LEFT JOIN contenido_item i ON i.version_id=v.id
       LEFT JOIN aventura_mundo_habilidad mh ON mh.mundo_id=m.id AND mh.habilidad=i.habilidad
       WHERE mi.titulo LIKE 'DEMO%'
       GROUP BY mi.id,mi.titulo,m.orden,mi.orden ORDER BY m.orden,mi.orden`,
    );
    assert.equal(missions.length, 15, 'Se esperaban tres misiones demo por cada mundo.');
    for (const mission of missions) {
      assert.equal(
        Number(mission.readingCount),
        1,
        `${mission.titulo} debe tener un cuento propio.`,
      );
      assert.equal(
        Number(mission.publishedVersions),
        1,
        `${mission.titulo} debe tener un cuento publicado.`,
      );
      assert.ok(Number(mission.questionCount) >= 1, `${mission.titulo} debe tener una pregunta.`);
      assert.match(mission.license ?? '', /sin validación pedagógica/i);
      assert.equal(
        Number(mission.compatibleQuestionCount),
        Number(mission.questionCount),
        `${mission.titulo} contiene preguntas con habilidades ajenas al mundo.`,
      );
    }
    const [[uniqueReadings]] = await c.query(
      `SELECT COUNT(DISTINCT ml.lectura_id) AS total
       FROM aventura_mision mi JOIN aventura_mision_lectura ml ON ml.mision_id=mi.id
       WHERE mi.titulo LIKE 'DEMO%'`,
    );
    assert.equal(
      Number(uniqueReadings.total),
      15,
      'Las misiones demo no deben reutilizar cuentos entre sí.',
    );

    for (const [code, world] of badgeWorlds) {
      const [[badge]] = await c.execute('SELECT regla FROM gamificacion_insignia WHERE codigo=?', [
        code,
      ]);
      assert.ok(badge, `Falta la insignia ${code}.`);
      const rule = typeof badge.regla === 'string' ? JSON.parse(badge.regla) : badge.regla;
      assert.deepEqual(rule, { tipo: 'MUNDO_COMPLETADO', mundo: world });
    }

    console.log(
      'PASS: cinco mundos con tres misiones DEMO cada uno; 15 misiones con cuentos distintos y todas las preguntas compatibles; cinco insignias idempotentes configuradas.',
    );
    console.log(
      'Alcance de verificación: base aislada de exposición. Contenido sintético no validado pedagógicamente.',
    );
  } finally {
    await c.end();
  }
}

main().catch((error) => {
  console.error(`FAIL verificación de aventura demo: ${error.message}`);
  process.exitCode = 1;
});
