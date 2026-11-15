const assert = require('node:assert/strict');
const { randomUUID: uuid, randomBytes, createHash } = require('node:crypto');
const jwt = require('jsonwebtoken');
const { connect, database, base, source, verifyApi } = require('./interactive-test-config.cjs');
let validations = 0;
const answerTimes = [],
  measuredKeys = new Set();
function pass(message) {
  validations++;
  console.log('PASS ' + message);
}
async function sourceFingerprint() {
  const c = await connect(source);
  try {
    const [tables] = await c.query(
      "SELECT TABLE_NAME name FROM information_schema.TABLES WHERE TABLE_SCHEMA=? AND TABLE_TYPE='BASE TABLE' ORDER BY TABLE_NAME",
      [source],
    );
    const checks = [];
    for (const t of tables) {
      assert.match(t.name, /^[a-z0-9_]+$/);
      const [r] = await c.query('CHECKSUM TABLE `' + t.name + '`');
      checks.push(r[0]);
    }
    const [columns] = await c.query(
      'SELECT TABLE_NAME,COLUMN_NAME,COLUMN_TYPE FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=? ORDER BY TABLE_NAME,ORDINAL_POSITION',
      [source],
    );
    const [[published]] = await c.query(
      "SELECT COUNT(*) total FROM contenido_version_lectura WHERE estado='PUBLICADO'",
    );
    return {
      fingerprint: createHash('sha256').update(JSON.stringify({ checks, columns })).digest('hex'),
      published: Number(published.total),
    };
  } finally {
    await c.end();
  }
}
/** Respuesta con la forma correcta para la modalidad (no necesariamente acertada), para probar el salto de preguntas. */
async function contenidoValidoCon(c, item) {
  if (item.modalidad === 'ESCRITURA') return { texto: 'Intento saltar.' };
  const [opciones] = await c.query(
    'SELECT id FROM contenido_opcion_item WHERE item_id=? ORDER BY orden',
    [item.id],
  );
  if (item.modalidad === 'ORDENAMIENTO') return { opcionIds: opciones.map((x) => x.id) };
  if (item.modalidad === 'EVIDENCIA') {
    const [[o]] = await c.query(
      'SELECT o.id FROM contenido_oracion o JOIN contenido_item i ON i.version_id=o.version_id WHERE i.id=? ORDER BY o.orden LIMIT 1',
      [item.id],
    );
    return { oracionIds: [o.id] };
  }
  return { opcionIds: [opciones[0].id] };
}

async function main() {
  await verifyApi();
  const original = await sourceFingerprint(),
    c = await connect();
  const tokens = [],
    students = [];
  try {
    const [[db]] = await c.query('SELECT DATABASE() name');
    assert.equal(db.name, database);
    assert.equal(new URL(base).port, '3018');
    const missionId = '71000000-0000-7000-8000-000000000001';
    const demoTitles = [
      'La semilla que quería conocer el bosque',
      'El faro de las luciérnagas',
      'El mapa del río brillante',
    ];
    const [demoStories] = await c.execute(
      `SELECT DISTINCT lectura_id AS lecturaId,titulo
       FROM contenido_version_lectura
       WHERE estado='PUBLICADO' AND titulo IN (?,?,?)
       ORDER BY FIELD(titulo,?,?,?)`,
      [...demoTitles, ...demoTitles],
    );
    assert.equal(demoStories.length, 3, 'La misión de integración requiere sus tres cuentos demo.');
    const [[demoMission]] = await c.execute(
      `SELECT mi.id FROM aventura_mision mi
       JOIN aventura_mundo mo ON mo.id=mi.mundo_id
       WHERE mi.id=? AND mi.titulo='Cuentos para explorar' AND mo.codigo='M1'`,
      [missionId],
    );
    assert.ok(demoMission, 'Falta la misión de integración del mundo M1.');
    await c.beginTransaction();
    try {
      await c.execute('DELETE FROM aventura_mision_lectura WHERE mision_id=?', [missionId]);
      for (const [index, story] of demoStories.entries()) {
        await c.execute(
          'INSERT INTO aventura_mision_lectura(mision_id,lectura_id,orden) VALUES (?,?,?)',
          [missionId, story.lecturaId, index + 1],
        );
      }
      await c.commit();
    } catch (error) {
      await c.rollback();
      throw error;
    }
    const adult = uuid(),
      consent = uuid(),
      familySessionId = uuid();
    await c.query(
      "INSERT INTO iam_cuenta_adulta(id,nombre,email,password_hash,estado,email_verificado_en) VALUES (?,'Adulto ficticio de integración',?,'!no-login-test','ACTIVA',UTC_TIMESTAMP(6))",
      [adult, adult + '@example.invalid'],
    );
    await c.query("INSERT INTO iam_cuenta_rol(cuenta_id,rol_codigo) VALUES (?,'FAMILIAR')", [
      adult,
    ]);
    await c.query(
      "INSERT INTO iam_consentimiento(id,otorgante_id,tipo,version_politica,medio,evidencia_uri) VALUES (?,?,'PARENTAL','TEST-M3','PRUEBA AISLADA','test-fixture://modulo3')",
      [consent, adult],
    );
    await c.query(
      "INSERT INTO iam_refresh_token(id,cuenta_id,token_hash,vence_en,ultima_actividad_en,contexto,mfa_verificada) VALUES (?,?,?,DATE_ADD(UTC_TIMESTAMP(6),INTERVAL 30 MINUTE),UTC_TIMESTAMP(6),'ADULTO',FALSE)",
      [familySessionId, adult, createHash('sha256').update(randomBytes(32)).digest('hex')],
    );
    for (let i = 0; i < 2; i++) {
      const student = uuid(),
        sid = uuid();
      students.push(student);
      await c.query(
        "INSERT INTO iam_perfil_estudiante(id,alias,avatar_codigo,responsable_principal_id,consentimiento_id,usuario,password_hash,edad_registro,estado) VALUES (?,'Lector ficticio','BUHO',?,?,?,'!no-login-test',8,'ACTIVO')",
        [student, adult, consent, 'm3_' + student.replaceAll('-', '').slice(0, 16)],
      );
      await c.query(
        "INSERT INTO iam_refresh_token(id,estudiante_id,token_hash,vence_en,ultima_actividad_en,contexto,mfa_verificada) VALUES (?,?,?,DATE_ADD(UTC_TIMESTAMP(6),INTERVAL 30 MINUTE),UTC_TIMESTAMP(6),'ESTUDIANTE',FALSE)",
        [sid, student, createHash('sha256').update(randomBytes(32)).digest('hex')],
      );
      tokens.push(
        jwt.sign({ sub: student, sid, tipo: 'ESTUDIANTE' }, process.env.JWT_SECRET, {
          algorithm: 'HS256',
          expiresIn: '15m',
          issuer: 'lectoaventura',
          audience: 'lectoaventura-app',
        }),
      );
    }
    tokens.push(
      jwt.sign({ sub: adult, sid: familySessionId, tipo: 'ADULTO' }, process.env.JWT_SECRET, {
        algorithm: 'HS256',
        expiresIn: '15m',
        issuer: 'lectoaventura',
        audience: 'lectoaventura-app',
      }),
    );
    async function req(method, path, body, expected = 200, who = 0) {
      const started = performance.now();
      const measure =
        path.startsWith('/sesiones-lectura/') &&
        path.endsWith('/respuestas') &&
        expected === 201 &&
        !measuredKeys.has(body.idempotencyKey);
      if (measure) measuredKeys.add(body.idempotencyKey);
      const r = await fetch(base + path, {
        method,
        headers: {
          'Content-Type': 'application/json',
          ...(who === null ? {} : { Authorization: 'Bearer ' + tokens[who] }),
        },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      });
      const value = await r.json();
      if (measure) answerTimes.push(performance.now() - started);
      assert.equal(
        r.status,
        expected,
        method +
          ' ' +
          path +
          ' HTTP ' +
          r.status +
          ' esperado ' +
          expected +
          '; respuesta=' +
          JSON.stringify(value),
      );
      return value;
    }
    await req('GET', '/yo/perfil-lector', undefined, 401, null);
    const emptyProfile = await req('GET', '/yo/perfil-lector');
    assert.equal(emptyProfile.habilidades.length, 5);
    assert.equal(emptyProfile.resumen.actividadesValoradas, 0);
    assert.ok(
      emptyProfile.habilidades.every((x) => x.nivel === null && x.etiqueta === 'Aún descubriendo'),
    );
    assert.ok(emptyProfile.recomendaciones.length >= 1 && emptyProfile.recomendaciones.length <= 3);
    pass('Perfil nuevo: cinco habilidades, sin niveles inventados y recomendaciones publicadas');
    await req('GET', '/yo/familia/perfiles-progreso', undefined, 403, 0);
    const familyProgress = await req('GET', '/yo/familia/perfiles-progreso', undefined, 200, 2);
    assert.deepEqual(
      familyProgress.perfiles.map((profile) => profile.id).sort(),
      students.slice().sort(),
    );
    assert.ok(
      familyProgress.perfiles.every((profile) => {
        assert.equal(profile.habilidades.length, 5);
        assert.equal(profile.resumen.lecturasCompletadas, 0);
        assert.equal(profile.resumen.tiempoLectura7DiasSegundos, 0);
        assert.deepEqual(profile.recomendacionesAcompanamiento, []);
        assert.deepEqual(Object.keys(profile).sort(), [
          'alias',
          'avatarCodigo',
          'habilidades',
          'id',
          'recomendacionesAcompanamiento',
          'resumen',
        ]);
        return true;
      }),
    );
    await c.query('UPDATE iam_consentimiento SET revocado_en=UTC_TIMESTAMP(6) WHERE id=?', [
      consent,
    ]);
    assert.deepEqual(
      (await req('GET', '/yo/familia/perfiles-progreso', undefined, 200, 2)).perfiles,
      [],
    );
    await c.query('UPDATE iam_consentimiento SET revocado_en=NULL WHERE id=?', [consent]);
    await c.query("UPDATE iam_perfil_estudiante SET estado='ACTIVO' WHERE id IN (?,?)", students);
    pass(
      'Progreso familiar: perfiles vinculados, cinco habilidades y exclusión tras revocar consentimiento',
    );
    const all = await req('GET', '/biblioteca');
    assert.ok(all.cuentos.length >= 4, 'El catálogo debe conservar los cuentos de prueba.');
    const colinaStory = all.cuentos.find((story) => story.titulo.includes('colina'));
    assert.ok(colinaStory, 'Falta el cuento de prueba con ilustración interior.');
    const fixtureTitles = new Set([...demoTitles, colinaStory.titulo]);
    const storyFixtures = all.cuentos.filter((story) => fixtureTitles.has(story.titulo));
    assert.equal(storyFixtures.length, 4, 'Faltan cuentos del catálogo de prueba.');
    for (const story of storyFixtures) {
      const detail = await req('GET', '/biblioteca/' + story.versionId);
      assert.ok(detail.parrafos.length >= 3);
      for (const image of detail.imagenes) {
        const r = await fetch(base + image.url);
        assert.equal(r.status, 200);
        assert.match(r.headers.get('content-type'), /image\/webp/);
      }
    }
    assert.ok(
      (await req('GET', '/biblioteca/' + colinaStory.versionId)).imagenes.some(
        (x) => x.uso === 'ILUSTRACION',
      ),
    );
    pass('Módulo 2: cuentos de prueba, textos e imágenes, incluida ilustración interior');
    assert.equal((await req('GET', '/contenido/aventura')).mundos.length, 5);
    const ageSix = await req('GET', '/biblioteca?edad=6');
    assert.ok(ageSix.cuentos.length >= 1);
    assert.ok(ageSix.cuentos.every((story) => story.rangoEdad === 'R1'));
    pass('Módulos anteriores: cinco mundos y filtro de edad');
    assert.equal((await req('GET', '/yo/perfil-lector')).resumen.actividadesValoradas, 0);
    const diagnostic = await req('POST', '/diagnosticos', undefined, 201);
    assert.equal(diagnostic.rangoEdad, 'R2');
    assert.equal(diagnostic.total, 15);
    for (let question = 1; question <= diagnostic.total; question++) {
      const next = await req(
        'GET',
        `/diagnosticos/${diagnostic.id}/siguiente-item`,
        undefined,
        200,
        0,
      );
      assert.equal(next.item.numero, question);
      assert.ok(next.item.opciones.length >= 2);
      assert.ok(next.item.contexto.length > 0);
      assert.doesNotMatch(next.item.enunciado, /ítem de integración|ítem técnico/i);
      assert.ok(next.item.opciones.every((option) => !/opción técnica/i.test(option.texto)));
      assert.ok(!('clave' in next.item));
      const [[keyRow]] = await c.query(
        'SELECT k.clave FROM contenido_clave_item k JOIN diagnostico_banco_item b ON b.item_contenido_id=k.item_id WHERE b.id=?',
        [next.item.itemId],
      );
      const key = typeof keyRow.clave === 'string' ? JSON.parse(keyRow.clave) : keyRow.clave;
      const incorrectOption = next.item.opciones.find(
        (option) => !key.correctas.includes(option.id),
      );
      assert.ok(incorrectOption);
      const correct = question % 3 === 1;
      const answer = await req(
        'POST',
        `/diagnosticos/${diagnostic.id}/respuestas`,
        {
          itemId: next.item.itemId,
          contenido: {
            opcionIds: correct ? key.correctas : [incorrectOption.id],
          },
          idempotencyKey: uuid(),
        },
        201,
        0,
      );
      assert.equal(answer.correcta, correct);
      assert.match(answer.retroalimentacion, correct ? /^¡Muy bien!/ : /^Buen intento\./);
    }
    const diagnosticResult = await req(
      'POST',
      `/diagnosticos/${diagnostic.id}/finalizar`,
      undefined,
      201,
      0,
    );
    assert.equal(diagnosticResult.finalizado, true);
    assert.equal(diagnosticResult.habilidades.length, 5);
    const diagnosticBaseline = await req('GET', '/yo/perfil-lector');
    assert.equal(diagnosticBaseline.resumen.actividadesValoradas, 15);
    pass('Diagnóstico R2 balanceado, corrección inmediata y resultados de las cinco habilidades');
    await req(
      'POST',
      '/sesiones-lectura',
      { versionId: all.cuentos[0].versionId, idempotencyKey: uuid() },
      401,
      null,
    );
    pass('Sin autenticación no se crean sesiones');
    let readingItemsValued = 0;
    for (const [storyIndex, story] of storyFixtures.entries()) {
      const key = uuid();
      const starts = await Promise.all(
        [1, 2].map(() =>
          req(
            'POST',
            '/sesiones-lectura',
            { versionId: story.versionId, idempotencyKey: key },
            201,
          ),
        ),
      );
      let s = starts[0];
      assert.equal(s.id, starts[1].id);
      assert.deepEqual(s.oraciones, []);
      assert.equal(s.prediccion, null);
      assert.ok(!JSON.stringify(s).includes('explicacion_modelada'));
      await req('GET', '/sesiones-lectura/' + s.id, undefined, 404, 1);
      await req(
        'POST',
        '/sesiones-lectura/' + s.id + '/finalizar',
        { texto: 'Todavía no terminé.' },
        409,
      );
      s = await req('PUT', '/sesiones-lectura/' + s.id + '/prediccion', {
        texto: 'Creo que los personajes encontrarán una solución.',
      });
      assert.equal(s.actividadActual.momento, 'ANTES');
      assert.deepEqual(s.oraciones, []);
      const again = await req(
        'POST',
        '/sesiones-lectura',
        { versionId: story.versionId, idempotencyKey: uuid() },
        201,
      );
      assert.equal(again.id, s.id);
      let count = 0;
      while (s.actividadActual) {
        const a = s.actividadActual;
        count++;
        assert.ok(!('clave' in a) && !('correctas' in a) && !('explicacionModelada' in a));
        const [keys] = await c.query('SELECT clave FROM contenido_clave_item WHERE item_id=?', [
          a.id,
        ]);
        const k = keys.length ? JSON.parse(keys[0].clave) : {};
        let content = {};
        if (a.modalidad === 'SELECCION') content.opcionIds = k.correctas;
        if (a.modalidad === 'ORDENAMIENTO') content.opcionIds = k.orden;
        if (a.modalidad === 'EVIDENCIA') {
          const [e] = await c.query(
            'SELECT oracion_id FROM contenido_clave_evidencia WHERE item_id=?',
            [a.id],
          );
          content.oracionIds = [e[0].oracion_id];
        }
        if (a.modalidad === 'ESCRITURA')
          content.texto = 'Pienso que pedir ayuda es bueno porque podemos cuidarnos.';
        if (a.requiereJustificacion) {
          await req(
            'POST',
            '/sesiones-lectura/' + s.id + '/respuestas',
            { itemId: a.id, idempotencyKey: uuid(), contenido: content },
            400,
          );
          if (s.rangoEdad === 'R1') content.justificacionOpcionId = k.justificacionCorrecta;
          else content.justificacion = 'Porque los personajes colaboran para resolver el problema.';
        }
        if (storyIndex === 0 && count === 1) {
          await req(
            'POST',
            '/sesiones-lectura/' + s.id + '/respuestas',
            { itemId: uuid(), idempotencyKey: uuid(), contenido: { opcionIds: [uuid()] } },
            404,
          );
          const [[future]] = await c.query(
            // Una pregunta posterior de esta sesión (en cuentos largos, de las elegidas para el nivel del niño).
            `SELECT i.id,i.modalidad FROM contenido_item i JOIN contenido_actividad a ON a.id=i.actividad_id WHERE i.version_id=? AND a.momento='DESPUES'
             AND (NOT EXISTS (SELECT 1 FROM lectura_sesion_item x WHERE x.sesion_id=?) OR EXISTS (SELECT 1 FROM lectura_sesion_item x WHERE x.sesion_id=? AND x.item_id=i.id))
             ORDER BY i.modalidad='ESCRITURA' DESC LIMIT 1`,
            [s.versionId, s.id, s.id],
          );
          await req(
            'POST',
            '/sesiones-lectura/' + s.id + '/respuestas',
            {
              itemId: future.id,
              idempotencyKey: uuid(),
              contenido: await contenidoValidoCon(c, future),
            },
            409,
          );
          const wrong = { opcionIds: [a.opciones.find((x) => !k.correctas.includes(x.id)).id] };
          for (let n = 1; n <= 4; n++) {
            const body = { itemId: a.id, idempotencyKey: uuid(), contenido: wrong };
            const results = await Promise.all(
              [1, 2].map(() => req('POST', '/sesiones-lectura/' + s.id + '/respuestas', body, 201)),
            );
            for (const result of results) {
              assert.equal(result.resultado.intentos, n);
              assert.equal(result.resultado.pistasUsadas, Math.min(n, 3));
              assert.equal(result.resultado.explicacionModelada, n === 4);
            }
            const replay = await req(
              'POST',
              '/sesiones-lectura/' + s.id + '/items/' + a.id + '/pistas',
              {},
              201,
            );
            assert.equal(replay.intentos, n);
            s = results[0].sesion;
            const profile = await req('GET', '/yo/perfil-lector');
            assert.equal(profile.resumen.actividadesValoradas, 15 + (n === 4 ? 1 : 0));
          }
          pass(
            'P1/P2/P3 y explicación; doble envío concurrente no duplica intentos; no se saltan actividades',
          );
          continue;
        }
        const body = { itemId: a.id, idempotencyKey: uuid(), contenido: content };
        const r = await req('POST', '/sesiones-lectura/' + s.id + '/respuestas', body, 201);
        assert.equal(r.resultado.correcta, a.modalidad === 'ESCRITURA' ? null : true);
        const duplicate = await req('POST', '/sesiones-lectura/' + s.id + '/respuestas', body, 201);
        assert.equal(duplicate.resultado.intentos, 1);
        s = r.sesion;
        const restored = await req('GET', '/sesiones-lectura/' + s.id);
        assert.equal(restored.actividadActual?.id, s.actividadActual?.id);
        assert.equal(restored.avance.respondidas, s.avance.respondidas);
      }
      const [[expectedActivities]] = await c.query(
        // En cuentos largos la sesión trae como máximo 8 preguntas, elegidas según el nivel del niño.
        `SELECT COUNT(*) AS total,SUM(modalidad<>'ESCRITURA') AS valorables FROM contenido_item i WHERE version_id=?
         AND (NOT EXISTS (SELECT 1 FROM lectura_sesion_item x WHERE x.sesion_id=?) OR EXISTS (SELECT 1 FROM lectura_sesion_item x WHERE x.sesion_id=? AND x.item_id=i.id))`,
        [s.versionId, s.id, s.id],
      );
      assert.equal(count, Number(expectedActivities.total));
      assert.equal(s.avance.respondidas, Number(expectedActivities.total));
      s = await req(
        'POST',
        '/sesiones-lectura/' + s.id + '/finalizar',
        { texto: 'Mi idea cambió: entendí mejor cómo se ayudan.' },
        201,
      );
      assert.equal(s.estado, 'FINALIZADA');
      assert.equal(s.resumen.pendientesRevision, 1);
      assert.ok(s.prediccion);
      assert.equal(
        (
          await req(
            'POST',
            '/sesiones-lectura/' + s.id + '/finalizar',
            { texto: 'Mi idea cambió: entendí mejor cómo se ayudan.' },
            201,
          )
        ).id,
        s.id,
      );
      const [[persisted]] = await c.query(
        'SELECT estado,reflexion FROM lectura_sesion_lectura WHERE id=?',
        [s.id],
      );
      assert.equal(persisted.estado, 'FINALIZADA');
      assert.ok(persisted.reflexion);
      const [[answers]] = await c.query(
        'SELECT COUNT(*) n FROM lectura_respuesta WHERE sesion_id=?',
        [s.id],
      );
      assert.equal(answers.n, Number(expectedActivities.total));
      readingItemsValued += Number(expectedActivities.valorables);
      const profile = await req('GET', '/yo/perfil-lector');
      assert.equal(profile.resumen.lecturasCompletadas, storyIndex + 1);
      assert.equal(profile.resumen.pendientesRevision, storyIndex + 1);
      assert.equal(profile.resumen.actividadesValoradas, 15 + readingItemsValued);
      const [expected] = await c.query(
        `SELECT r.habilidad,r.puntaje_item,i.dificultad FROM lectura_respuesta r
         JOIN lectura_sesion_lectura s ON s.id=r.sesion_id JOIN contenido_item i ON i.id=r.item_id
         WHERE s.estudiante_id=? AND r.puntaje_item IS NOT NULL ORDER BY r.respondida_en,r.id`,
        [students[0]],
      );
      const scores = new Map(
          diagnosticBaseline.habilidades.map((item) => [item.codigo, item.valor]),
        ),
        counts = new Map(
          diagnosticBaseline.habilidades.map((item) => [item.codigo, item.itemsContados]),
        );
      for (const r of expected) {
        const value =
          Math.round(
            Math.max(
              0,
              Math.min(
                100,
                (scores.get(r.habilidad) ?? 0) * 0.7 +
                  0.3 * Number(r.puntaje_item) * (0.8 + 0.1 * Number(r.dificultad)) * 100,
              ),
            ) * 100,
          ) / 100;
        scores.set(r.habilidad, value);
        counts.set(r.habilidad, (counts.get(r.habilidad) ?? 0) + 1);
      }
      for (const h of profile.habilidades) {
        assert.equal(h.valor, scores.get(h.codigo) ?? 0);
        assert.equal(h.itemsContados, counts.get(h.codigo) ?? 0);
        assert.equal(h.aReforzar, h.valor < 40 && h.itemsContados >= 5);
      }
      const repeated = await Promise.all([
        req('GET', '/yo/perfil-lector'),
        req('GET', '/yo/perfil-lector'),
      ]);
      for (const p of repeated) assert.deepEqual(p, profile);
      assert.equal(
        (await req('GET', '/yo/perfil-lector', undefined, 200, 1)).resumen.actividadesValoradas,
        0,
      );
      pass(
        'Recorrido completo ' +
          story.rangoEdad +
          ': antes, anclajes, selección múltiple, orden, evidencia, justificación, opinión y reflexión persistidas',
      );
    }
    const adventure = await req('GET', '/aventura/mapa');
    const completedMission = adventure.mundos[0].misiones.find(
      (mission) => mission.titulo === 'Cuentos para explorar',
    );
    assert.ok(completedMission);
    assert.equal(completedMission.totalLecturas, 3);
    assert.equal(completedMission.lecturasCompletadas, 3);
    assert.equal(completedMission.estado, 'COMPLETADA');
    const passport = await req('GET', '/yo/pasaporte');
    assert.equal(passport.lecturasCompletadas, storyFixtures.length);
    assert.ok(passport.puntos > 0);
    pass('Aventura completa las tres lecturas de la misión y actualiza el pasaporte');
    pass(
      'Progreso: EMA persistida, errores intermedios excluidos, abiertas pendientes y aislamiento entre cuentas',
    );
    const beforeRollback = await req('GET', '/yo/perfil-lector');
    const { MysqlProgress } = require('../dist/modules/progreso/infrastructure/mysql-progress');
    await c.beginTransaction();
    try {
      await new MysqlProgress().synchronize(c, students[0]);
      await new MysqlProgress().record(c, students[0], uuid(), 'VOC', 1, 2);
    } finally {
      await c.rollback();
    }
    assert.deepEqual(await req('GET', '/yo/perfil-lector'), beforeRollback);
    pass('La actualización de maestría se revierte junto con la transacción');
    const historySession = uuid(),
      historyAnswer = uuid();
    await c.query(
      'INSERT INTO lectura_sesion_lectura(id,estudiante_id,version_lectura_id,idempotency_key) VALUES (?,?,?,?)',
      [historySession, students[1], storyFixtures[0].versionId, uuid()],
    );
    const [[historicalItem]] = await c.query(
      "SELECT id,habilidad,dificultad FROM contenido_item WHERE version_id=? AND modalidad='SELECCION' ORDER BY id LIMIT 1",
      [storyFixtures[0].versionId],
    );
    await c.query(
      `INSERT INTO lectura_respuesta(id,sesion_id,item_id,habilidad,modalidad,contenido,es_correcta,pistas_usadas,puntaje_item,idempotency_key)
       VALUES (?,?,?,?,'SELECCION','{}',TRUE,1,0.75,?)`,
      [historyAnswer, historySession, historicalItem.id, historicalItem.habilidad, uuid()],
    );
    await c.query(
      "INSERT INTO lectura_intento_respuesta(id,respuesta_id,numero,contenido,es_correcta,pistas_usadas,idempotency_key) VALUES (?,?,2,'{}',TRUE,1,?)",
      [uuid(), historyAnswer, uuid()],
    );
    const imported = await req('GET', '/yo/perfil-lector', undefined, 200, 1);
    assert.equal(imported.resumen.actividadesValoradas, 1);
    assert.equal(
      imported.habilidades.find((x) => x.codigo === historicalItem.habilidad).valor,
      Math.round(0.3 * 0.75 * (0.8 + 0.1 * historicalItem.dificultad) * 10000) / 100,
    );
    assert.deepEqual(await req('GET', '/yo/perfil-lector', undefined, 200, 1), imported);
    pass('Respuestas anteriores recuperadas exactamente una vez sin modificarlas');
    const currentRiver = storyFixtures.find(
      (story) => story.titulo === 'El mapa del río brillante',
    );
    const [[previousRiver]] = await c.query(
      `SELECT old.id FROM contenido_version_lectura old
      JOIN contenido_version_lectura current ON current.lectura_id=old.lectura_id
      WHERE current.id=? AND old.estado='ARCHIVADO' ORDER BY old.numero DESC LIMIT 1`,
      [currentRiver.versionId],
    );
    assert.ok(previousRiver);
    const completedBeforeUpdate = uuid();
    await c.query(
      `INSERT INTO lectura_sesion_lectura(id,estudiante_id,version_lectura_id,idempotency_key,estado,prediccion,reflexion,finalizada_en)
      VALUES (?,?,?,?,'FINALIZADA','Creo que cuidarán el río.','Aprendí que la comunidad colabora.',UTC_TIMESTAMP(6))`,
      [completedBeforeUpdate, students[1], previousRiver.id, uuid()],
    );
    const reopened = await req(
      'POST',
      '/sesiones-lectura',
      { versionId: currentRiver.versionId, idempotencyKey: uuid() },
      201,
      1,
    );
    assert.equal(
      reopened.id,
      completedBeforeUpdate,
      'Publicar una corrección no debe pedir terminar otra vez el cuento.',
    );
    assert.equal(reopened.estado, 'FINALIZADA');
    assert.ok(reopened.avance.respondidas <= reopened.avance.total);
    const repeatRequest = { versionId: previousRiver.id, repetir: true, idempotencyKey: uuid() };
    const repeated = await req('POST', '/sesiones-lectura', repeatRequest, 201, 1);
    assert.equal(
      repeated.versionId,
      currentRiver.versionId,
      'La repetición voluntaria abre el contenido corregido.',
    );
    assert.notEqual(repeated.id, completedBeforeUpdate);
    assert.equal((await req('POST', '/sesiones-lectura', repeatRequest, 201, 1)).id, repeated.id);
    await c.query(
      "UPDATE lectura_sesion_lectura SET estado='FINALIZADA',reflexion='Releí el cuento corregido.',finalizada_en=UTC_TIMESTAMP(6) WHERE id=?",
      [repeated.id],
    );
    assert.equal(
      (await req('GET', '/yo/perfil-lector', undefined, 200, 1)).resumen.lecturasCompletadas,
      1,
      'Dos versiones terminadas del mismo cuento cuentan como un cuento, sin duplicar el logro.',
    );
    pass(
      'Una nueva versión conserva el cuento terminado; repetir abre la versión vigente sin duplicar sesiones',
    );
    assert.deepEqual(await sourceFingerprint(), original);
    answerTimes.sort((a, b) => a - b);
    const p95 = answerTimes[Math.ceil(answerTimes.length * 0.95) - 1];
    console.log(
      'RF-040 HTTP local: ' +
        answerTimes.length +
        ' respuestas nuevas; p95=' +
        p95.toFixed(2) +
        ' ms (incluye corrección, persistencia y respuesta HTTP).',
    );
    assert.ok(p95 < 300, 'RF-040 requiere p95 < 300 ms en este escenario local');
    pass(
      'Huella de bd_lectura_mod2_test_20261022 idéntica antes y después; bd_lectura no fue accedida',
    );
    console.log(
      'Validaciones integradas completadas: ' + validations + '. Base usada: ' + database,
    );
  } finally {
    await c.end();
  }
}
main().catch((e) => {
  console.error('FAIL integración M3: ' + e.message);
  process.exitCode = 1;
});
