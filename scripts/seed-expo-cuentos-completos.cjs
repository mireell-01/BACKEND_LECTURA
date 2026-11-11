const assert = require('node:assert/strict');
const { randomUUID: uuid } = require('node:crypto');
const { copyFileSync, mkdirSync, statSync } = require('node:fs');
const { join, resolve } = require('node:path');
const { connect } = require('./interactive-test-config.cjs');
const {
  revision,
  worldLevel,
  stories,
  activities,
  validateStories,
} = require('./fixtures/expo-cuentos-completos.cjs');

const images = resolve(__dirname, '..', 'assets', 'cuentos-completos');
const storage = resolve(__dirname, '..', 'storage', 'library');
const license = `Contenido sintético para demostración; versión completa ${revision}. Sin validación pedagógica externa: no usar con estudiantes reales sin revisión docente.`;

// Publica una versión nueva del cuento: la anterior se archiva y conserva sesiones y respuestas.
async function createVersion(c, old, story) {
  const version = uuid();
  const level = worldLevel[story.world];
  const [[number]] = await c.query(
    'SELECT MAX(numero)+1 AS n FROM contenido_version_lectura WHERE lectura_id=?',
    [old.lectura_id],
  );
  await c.query(
    `INSERT INTO contenido_version_lectura(id,lectura_id,numero,autor_id,titulo,autor_credito,rango_edad,dificultad,tematica,tipo_texto,licencia,estado)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,'BORRADOR')`,
    [
      version,
      old.lectura_id,
      number.n,
      old.autor_id,
      old.titulo,
      old.autor_credito,
      level.range,
      level.difficulty,
      old.tematica,
      old.tipo_texto,
      license,
    ],
  );
  const plan = activities(story);
  for (const skill of new Set(plan.map((a) => a.skill)))
    await c.query('INSERT INTO contenido_version_habilidad(version_id,habilidad) VALUES (?,?)', [
      version,
      skill,
    ]);
  const sentenceIds = [];
  for (const [index, [paragraph, text]] of story.lines.entries()) {
    const id = uuid();
    sentenceIds.push(id);
    await c.query(
      'INSERT INTO contenido_oracion(id,version_id,orden,parrafo,texto) VALUES (?,?,?,?,?)',
      [id, version, index + 1, paragraph, text],
    );
  }
  const source = join(images, `escena_${story.scene}.webp`);
  const bytes = statSync(source).size;
  assert.ok(bytes > 0 && bytes <= 200000, `Imagen fuera de límite: ${story.scene}`);
  const file = `${uuid()}.webp`;
  copyFileSync(source, join(storage, file));
  await c.query(
    `INSERT INTO contenido_recurso(id,version_id,tipo,uso,uri,texto_alternativo,bytes,mime)
    VALUES (?,?,'IMAGEN','PORTADA',?,?,?,'image/webp')`,
    [uuid(), version, `/biblioteca/imagenes/${file}`, story.alt, bytes],
  );

  for (const [index, a] of plan.entries()) {
    const activity = uuid(),
      item = uuid(),
      modality = a.modality || 'SELECCION';
    await c.query(
      `INSERT INTO contenido_actividad(id,version_id,momento,tipo,orden,oracion_anclaje_id,instrucciones)
      VALUES (?,?,?,?,?,?,?)`,
      [
        activity,
        version,
        a.moment,
        modality,
        index + 1,
        a.anchor ? sentenceIds[a.anchor - 1] : null,
        modality === 'ORDENAMIENTO'
          ? 'Coloca los sucesos en el orden en que ocurrieron.'
          : 'Lee con calma y marca una respuesta. Puedes volver al texto.',
      ],
    );
    await c.query(
      `INSERT INTO contenido_item(id,actividad_id,version_id,habilidad,modalidad,dificultad,enunciado,explicacion_modelada,orden)
      VALUES (?,?,?,?,?,?,?,?,1)`,
      [item, activity, version, a.skill, modality, level.difficulty, a.question, a.explanation],
    );
    const optionIds = [];
    for (const [n, text] of a.options.entries()) {
      const id = uuid();
      optionIds.push(id);
      await c.query('INSERT INTO contenido_opcion_item(id,item_id,orden,texto) VALUES (?,?,?,?)', [
        id,
        item,
        n + 1,
        text,
      ]);
    }
    const key = { multiple: false };
    if (a.correct) key.correctas = a.correct.map((n) => optionIds[n]);
    if (a.order) key.orden = a.order.map((n) => optionIds[n]);
    if (a.evidence.length) key.parrafoPista = story.lines[a.evidence[0] - 1][0];
    await c.query('INSERT INTO contenido_clave_item(item_id,clave) VALUES (?,?)', [
      item,
      JSON.stringify(key),
    ]);
    for (const n of a.evidence)
      await c.query(
        'INSERT INTO contenido_clave_evidencia(item_id,oracion_id,version_id) VALUES (?,?,?)',
        [item, sentenceIds[n - 1], version],
      );
    const hints =
      a.moment === 'ANTES'
        ? [
            'Observa las palabras del título.',
            'Busca qué persona, objeto o lugar nombra el título.',
            'Compara cada opción con el título.',
          ]
        : [
            'Vuelve a la parte del cuento relacionada con la pregunta.',
            `Relee el párrafo ${story.lines[a.evidence[0] - 1][0]} y piensa qué sucede allí.`,
            'Compara las opciones con lo que dice el texto y descarta lo que no se cuenta.',
          ];
    for (const [n, text] of hints.entries())
      await c.query('INSERT INTO contenido_pista(id,item_id,nivel,texto) VALUES (?,?,?,?)', [
        uuid(),
        item,
        n + 1,
        text,
      ]);
  }
  await c.query("UPDATE contenido_version_lectura SET estado='ARCHIVADO' WHERE id=?", [old.id]);
  await c.query("UPDATE contenido_version_lectura SET estado='EN_REVISION' WHERE id=?", [version]);
  // Actores DEMO separados: esta transición no declara una aprobación pedagógica real.
  await c.query("UPDATE contenido_version_lectura SET estado='PUBLICADO',revisor_id=? WHERE id=?", [
    old.revisor_id,
    version,
  ]);
  return version;
}

async function verify(c) {
  let items = 0;
  for (const story of stories) {
    const [versions] = await c.query(
      "SELECT id,rango_edad,dificultad FROM contenido_version_lectura WHERE titulo=? AND estado='PUBLICADO' AND licencia LIKE ?",
      [story.title, `%${revision}%`],
    );
    assert.equal(versions.length, 1, 'Falta la versión completa: ' + story.title);
    assert.equal(versions[0].rango_edad, worldLevel[story.world].range, 'Edad: ' + story.title);
    assert.equal(
      Number(versions[0].dificultad),
      worldLevel[story.world].difficulty,
      'Dificultad: ' + story.title,
    );
    const [sentences] = await c.query(
      'SELECT parrafo,texto FROM contenido_oracion WHERE version_id=? ORDER BY orden',
      [versions[0].id],
    );
    assert.deepEqual(
      sentences.map((s) => [s.parrafo, s.texto]),
      story.lines,
    );
    const [[counts]] = await c.query(
      `SELECT (SELECT COUNT(*) FROM contenido_item WHERE version_id=?) AS items,
       (SELECT COUNT(*) FROM contenido_recurso WHERE version_id=? AND tipo='IMAGEN') AS imagenes`,
      [versions[0].id, versions[0].id],
    );
    assert.equal(Number(counts.items), activities(story).length);
    assert.equal(Number(counts.imagenes), 1);
    items += Number(counts.items);
  }
  return items;
}

async function main() {
  const validation = validateStories();
  if (process.argv.includes('--content-only')) return console.log(JSON.stringify(validation));
  const c = await connect(); // Valida base, puerto y datadir aislados; nunca bd_lectura.
  try {
    if (process.argv.includes('--verify'))
      return console.log(
        `PASS: 15 cuentos completos con ilustración y ${await verify(c)} actividades.`,
      );
    mkdirSync(storage, { recursive: true });
    const [[before]] = await c.query(
      'SELECT (SELECT COUNT(*) FROM lectura_respuesta) AS respuestas,(SELECT COUNT(*) FROM lectura_sesion_lectura) AS sesiones',
    );
    await c.beginTransaction();
    let created = 0;
    for (const story of stories) {
      const [versions] = await c.query(
        "SELECT * FROM contenido_version_lectura WHERE titulo=? AND estado='PUBLICADO' FOR UPDATE",
        [story.title],
      );
      assert.equal(versions.length, 1, 'No hay una única versión publicada: ' + story.title);
      const old = versions[0];
      if (old.licencia.includes(revision)) continue;
      assert.ok(
        old.revisor_id && old.revisor_id !== old.autor_id,
        'Faltan actores de demostración separados.',
      );
      await createVersion(c, old, story);
      created++;
    }
    const count = await verify(c);
    const [[after]] = await c.query(
      'SELECT (SELECT COUNT(*) FROM lectura_respuesta) AS respuestas,(SELECT COUNT(*) FROM lectura_sesion_lectura) AS sesiones',
    );
    assert.deepEqual(after, before, 'Las respuestas y sesiones guardadas no deben cambiar.');
    await c.commit();
    console.log(
      `PASS: ${created} versiones completas publicadas; ${count} actividades con ilustración. Respuestas (${after.respuestas}) y sesiones (${after.sesiones}) intactas.`,
    );
  } catch (e) {
    await c.rollback();
    throw e;
  } finally {
    await c.end();
  }
}
main().catch((e) => {
  console.error(e.code || e.message);
  process.exitCode = 1;
});
