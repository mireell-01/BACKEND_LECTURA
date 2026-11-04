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
      `SELECT m.codigo,COUNT(DISTINCT mi.id) AS missionCount
       FROM aventura_mundo m LEFT JOIN aventura_mision mi ON mi.mundo_id=m.id
       WHERE m.codigo IN ('M1','M2','M3','M4','M5')
       GROUP BY m.codigo ORDER BY m.codigo`,
    );
    assert.equal(worlds.length, 5);
    for (const world of worlds)
      assert.ok(Number(world.missionCount) >= 3, `${world.codigo} no tiene tres misiones.`);

    const [missions] = await c.query(
      `SELECT mi.id,mi.titulo,m.codigo AS worldCode,
       COUNT(DISTINCT ml.lectura_id) AS readingCount,
       COUNT(DISTINCT CASE WHEN v.estado='PUBLICADO' THEN v.id END) AS publishedVersions,
       COUNT(DISTINCT i.id) AS questionCount,
       MAX(v.licencia) AS license,
       GROUP_CONCAT(DISTINCT i.habilidad ORDER BY i.habilidad) AS skills
       FROM aventura_mision mi
       JOIN aventura_mundo m ON m.id=mi.mundo_id
       LEFT JOIN aventura_mision_lectura ml ON ml.mision_id=mi.id
       LEFT JOIN contenido_lectura l ON l.id=ml.lectura_id
       LEFT JOIN contenido_version_lectura v ON v.lectura_id=l.id
       LEFT JOIN contenido_item i ON i.version_id=v.id
       WHERE mi.titulo LIKE 'DEMO · %'
       GROUP BY mi.id,mi.titulo,m.codigo ORDER BY m.orden,mi.orden`,
    );
    assert.equal(
      missions.length,
      14,
      'Se esperaban dos misiones demo M1 y tres por cada mundo restante.',
    );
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
      const [[compatible]] = await c.execute(
        `SELECT COUNT(*) AS total FROM aventura_mundo_habilidad
         WHERE mundo_id=(SELECT id FROM aventura_mundo WHERE codigo=?) AND habilidad=?`,
        [mission.worldCode, String(mission.skills).split(',')[0]],
      );
      assert.equal(
        Number(compatible.total),
        1,
        `${mission.titulo} evalúa una habilidad ajena al mundo.`,
      );
    }
    const [[uniqueReadings]] = await c.query(
      `SELECT COUNT(DISTINCT ml.lectura_id) AS total
       FROM aventura_mision mi JOIN aventura_mision_lectura ml ON ml.mision_id=mi.id
       WHERE mi.titulo LIKE 'DEMO · %'`,
    );
    assert.equal(
      Number(uniqueReadings.total),
      14,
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
      'PASS: cinco mundos con tres o más misiones; 14 misiones demo con cuentos distintos y preguntas compatibles; cinco insignias idempotentes configuradas.',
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
