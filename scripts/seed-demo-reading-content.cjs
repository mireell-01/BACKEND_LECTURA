const assert = require('node:assert/strict');
const { randomUUID: uuid } = require('node:crypto');
const { connect } = require('./interactive-test-config.cjs');
const {
  revision,
  skills,
  stories,
  activities,
  validateContent,
} = require('./fixtures/expo-reading-content.cjs');
const { copyFileSync, mkdirSync, statSync } = require('node:fs');
const { join, resolve } = require('node:path');

const assets = resolve(__dirname, '..', 'assets', 'cuentos-originales');
const storage = resolve(__dirname, '..', 'storage', 'library');
const illustrations = {
  'La semilla que quería conocer el bosque': { PORTADA: 'semilla-portada.webp' },
  'El faro de las luciérnagas': { PORTADA: 'faro-portada.webp' },
  'El faro de las luciérnagas: la colina iluminada': {
    PORTADA: 'colina-portada.webp',
    ILUSTRACION: 'colina-ilustracion.webp',
  },
  'El mapa del río brillante': { PORTADA: 'rio-portada.webp' },
};

async function createVersion(c, old, story) {
  const version = uuid();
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
      old.rango_edad,
      old.dificultad,
      old.tematica,
      old.tipo_texto,
      `Contenido original para exposición; revisión de coherencia textual ${revision}. Sin validación pedagógica externa.`,
    ],
  );
  for (const skill of skills)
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
  const [images] = await c.query('SELECT * FROM contenido_recurso WHERE version_id=?', [old.id]);
  for (const image of images) {
    // Ilustraciones con el mismo estilo que los cuentos de los mundos; si no hay una nueva, se conserva la anterior.
    const replacement = illustrations[old.titulo]?.[image.uso];
    let { uri, bytes } = image;
    if (replacement) {
      const source = join(assets, replacement);
      bytes = statSync(source).size;
      assert.ok(bytes > 0 && bytes <= 200000, `Imagen fuera de límite: ${replacement}`);
      const file = `${uuid()}.webp`;
      mkdirSync(storage, { recursive: true });
      copyFileSync(source, join(storage, file));
      uri = `/biblioteca/imagenes/${file}`;
    }
    await c.query(
      `INSERT INTO contenido_recurso(id,version_id,tipo,uso,uri,texto_alternativo,bytes,mime)
    VALUES (?,?,?,?,?,?,?,?)`,
      [uuid(), version, image.tipo, image.uso, uri, image.texto_alternativo, bytes, image.mime],
    );
  }

  const bank = [];
  for (const [index, a] of activities(story).entries()) {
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
        a.type || modality,
        index + 1,
        a.anchor ? sentenceIds[a.anchor - 1] : null,
        modality === 'EVIDENCIA'
          ? 'Marca la parte del texto que apoya tu respuesta.'
          : modality === 'ORDENAMIENTO'
            ? 'Coloca los sucesos en el orden en que ocurrieron.'
            : modality === 'ESCRITURA'
              ? 'Explica tu idea con tus propias palabras.'
              : 'Lee con calma y marca una respuesta. Puedes volver al texto.',
      ],
    );
    await c.query(
      `INSERT INTO contenido_item(id,actividad_id,version_id,habilidad,modalidad,dificultad,enunciado,explicacion_modelada,orden)
      VALUES (?,?,?,?,?,?,?,?,1)`,
      [item, activity, version, a.skill, modality, old.dificultad, a.question, a.explanation],
    );
    const optionIds = [];
    for (const [n, text] of (a.options || []).entries()) {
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
    if (a.justification) {
      key.justificaciones = a.justification.map((texto) => ({ id: uuid(), texto }));
      key.justificacionCorrecta = key.justificaciones[0].id;
    }
    if (optionIds.length)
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
    if (a.diagnostic) bank.push({ id: uuid(), item, skill: a.skill });
  }
  await c.query("UPDATE contenido_version_lectura SET estado='ARCHIVADO' WHERE id=?", [old.id]);
  await c.query("UPDATE contenido_version_lectura SET estado='EN_REVISION' WHERE id=?", [version]);
  // Los actores existentes son cuentas de DEMO: esta transición no declara aprobación pedagógica real.
  await c.query("UPDATE contenido_version_lectura SET estado='PUBLICADO',revisor_id=? WHERE id=?", [
    old.revisor_id,
    version,
  ]);
  await c.query(
    `UPDATE diagnostico_banco_item b JOIN contenido_item i ON i.id=b.item_contenido_id
    JOIN contenido_version_lectura v ON v.id=i.version_id SET b.activo=FALSE WHERE v.lectura_id=?`,
    [old.lectura_id],
  );
  for (const b of bank)
    await c.query(
      'INSERT INTO diagnostico_banco_item(id,item_contenido_id,rango_edad,habilidad,activo) VALUES (?,?,?,?,TRUE)',
      [b.id, b.item, story.range, b.skill],
    );
  return version;
}

async function repairPendingAssignments(c) {
  const [pending] =
    await c.query(`SELECT da.diagnostico_id AS diagnosticId,da.banco_item_id AS bankId,da.orden,b.habilidad,d.rango_edad
    FROM diagnostico_item_asignado da JOIN diagnostico_diagnostico d ON d.id=da.diagnostico_id
    JOIN diagnostico_banco_item b ON b.id=da.banco_item_id JOIN contenido_item i ON i.id=b.item_contenido_id
    JOIN contenido_version_lectura v ON v.id=i.version_id
    WHERE d.estado<>'FINALIZADO' AND (b.activo=FALSE OR v.estado<>'PUBLICADO')
      AND NOT EXISTS(SELECT 1 FROM diagnostico_respuesta r WHERE r.diagnostico_id=da.diagnostico_id AND r.banco_item_id=da.banco_item_id)
    ORDER BY da.diagnostico_id,da.orden FOR UPDATE`);
  for (const p of pending) {
    const [[replacement]] = await c.query(
      `SELECT b.id FROM diagnostico_banco_item b
      JOIN contenido_item i ON i.id=b.item_contenido_id JOIN contenido_version_lectura v ON v.id=i.version_id
      WHERE b.activo=TRUE AND b.rango_edad=? AND b.habilidad=? AND v.estado='PUBLICADO' AND v.licencia LIKE ?
        AND NOT EXISTS(SELECT 1 FROM diagnostico_item_asignado da WHERE da.diagnostico_id=? AND da.banco_item_id=b.id)
      ORDER BY b.id LIMIT 1`,
      [p.rango_edad, p.habilidad, `%${revision}%`, p.diagnosticId],
    );
    assert.ok(
      replacement,
      'Falta reemplazo para una pregunta pendiente; se revierte toda la carga.',
    );
    await c.query(
      'UPDATE diagnostico_item_asignado SET banco_item_id=? WHERE diagnostico_id=? AND banco_item_id=?',
      [replacement.id, p.diagnosticId, p.bankId],
    );
  }
  return pending.length;
}

async function verify(c) {
  let count = 0;
  for (const story of stories) {
    const [versions] = await c.query(
      "SELECT id,rango_edad FROM contenido_version_lectura WHERE titulo=? AND estado='PUBLICADO' AND licencia LIKE ?",
      [story.title, `%${revision}%`],
    );
    assert.equal(versions.length, 1, 'Debe existir una versión corregida: ' + story.title);
    const version = versions[0];
    const [sentences] = await c.query(
      'SELECT parrafo,texto FROM contenido_oracion WHERE version_id=? ORDER BY orden',
      [version.id],
    );
    assert.deepEqual(
      sentences.map((s) => [s.parrafo, s.texto]),
      story.lines,
    );
    const [bank] = await c.query(
      `SELECT b.habilidad,COUNT(*) AS n FROM diagnostico_banco_item b
      JOIN contenido_item i ON i.id=b.item_contenido_id WHERE i.version_id=? AND b.activo=TRUE GROUP BY b.habilidad`,
      [version.id],
    );
    for (const skill of skills)
      assert.equal(
        Number(bank.find((b) => b.habilidad === skill)?.n),
        story.range === 'R1' ? 2 : 3,
      );
    const [items] = await c.query(
      `SELECT i.id,i.enunciado,i.explicacion_modelada,a.momento,a.orden FROM contenido_item i
      JOIN contenido_actividad a ON a.id=i.actividad_id WHERE i.version_id=? ORDER BY a.orden`,
      [version.id],
    );
    assert.deepEqual(
      items.map((i) => [i.enunciado, i.explicacion_modelada]),
      activities(story).map((a) => [a.question, a.explanation]),
    );
    count += story.questions.length;
  }
  const [[technical]] =
    await c.query(`SELECT COUNT(*) AS n FROM diagnostico_banco_item b JOIN contenido_item i ON i.id=b.item_contenido_id
    WHERE b.activo=TRUE AND (i.enunciado LIKE 'Ítem de integración %' OR i.enunciado LIKE 'Ítem técnico %')`);
  assert.equal(
    Number(technical.n),
    0,
    'No debe quedar ninguna pregunta técnica activa en el banco.',
  );
  return count;
}

async function main() {
  const validation = validateContent();
  if (process.argv.includes('--content-only')) {
    console.log(JSON.stringify(validation));
    return;
  }
  const c = await connect(); // Valida esquema, puerto Y datadir; nunca permite bd_lectura.
  try {
    if (process.argv.includes('--verify')) {
      console.log(
        `PASS: ${await verify(c)} preguntas diagnósticas contextualizadas; banco técnico inactivo.`,
      );
      return;
    }
    await c.beginTransaction();
    // Bloquea diagnósticos activos antes de cambiar asignaciones: responder usa el mismo bloqueo.
    await c.query(
      "SELECT id FROM diagnostico_diagnostico WHERE estado<>'FINALIZADO' ORDER BY id FOR UPDATE",
    );
    let created = 0;
    for (const story of stories) {
      const [versions] = await c.query(
        "SELECT * FROM contenido_version_lectura WHERE titulo=? AND estado='PUBLICADO' FOR UPDATE",
        [story.title],
      );
      assert.equal(versions.length, 1, 'No hay una única versión original: ' + story.title);
      const old = versions[0];
      const [sentences] = await c.query(
        'SELECT parrafo,texto FROM contenido_oracion WHERE version_id=? ORDER BY orden',
        [old.id],
      );
      assert.deepEqual(
        sentences.map((s) => [s.parrafo, s.texto]),
        story.lines,
        'El texto cambió: revisar antes de aplicar preguntas.',
      );
      assert.equal(old.rango_edad, story.range);
      assert.ok(
        old.revisor_id && old.revisor_id !== old.autor_id,
        'Faltan actores de demostración separados.',
      );
      if (old.licencia.includes(revision)) continue;
      await createVersion(c, old, story);
      created++;
    }
    await c.query(`UPDATE diagnostico_banco_item b JOIN contenido_item i ON i.id=b.item_contenido_id SET b.activo=FALSE
      WHERE i.enunciado LIKE 'Ítem de integración %' OR i.enunciado LIKE 'Ítem técnico %'`);
    const reassigned = await repairPendingAssignments(c);
    const count = await verify(c);
    await c.commit();
    console.log(
      `PASS: ${created} versiones nuevas, ${count} preguntas coherentes, ${reassigned} pendientes reemplazadas. Respuestas guardadas e historial conservados.`,
    );
  } catch (e) {
    await c.rollback();
    throw e;
  } finally {
    await c.end();
  }
}
if (require.main === module)
  main().catch((e) => {
    console.error(e.code || e.message);
    process.exitCode = 1;
  });
module.exports = { main, verify };
