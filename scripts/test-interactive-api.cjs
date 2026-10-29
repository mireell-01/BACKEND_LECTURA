const assert = require('node:assert/strict');
const { randomUUID: uuid, randomBytes, createHash } = require('node:crypto');
const jwt = require('jsonwebtoken');
const mysql = require('mysql2/promise');
const { connect, database, base, source, verifyApi } = require('./interactive-test-config.cjs');
let validations = 0;
const answerTimes = [],
  measuredKeys = new Set();
function pass(message) {
  validations++;
  console.log('PASS ' + message);
}
async function activeFingerprint() {
  const c = await mysql.createConnection({
    host: process.env.DB_HOST || '127.0.0.1',
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: 'bd_lectura',
  });
  try {
    const [tables] = await c.query(
      "SELECT TABLE_NAME name FROM information_schema.TABLES WHERE TABLE_SCHEMA='bd_lectura' AND TABLE_TYPE='BASE TABLE' ORDER BY TABLE_NAME",
    );
    const checks = [];
    for (const t of tables) {
      assert.match(t.name, /^[a-z0-9_]+$/);
      const [r] = await c.query('CHECKSUM TABLE `' + t.name + '`');
      checks.push(r[0]);
    }
    const [columns] = await c.query(
      "SELECT TABLE_NAME,COLUMN_NAME,COLUMN_TYPE FROM information_schema.COLUMNS WHERE TABLE_SCHEMA='bd_lectura' ORDER BY TABLE_NAME,ORDINAL_POSITION",
    );
    return createHash('sha256').update(JSON.stringify({ checks, columns })).digest('hex');
  } finally {
    await c.end();
  }
}
async function main() {
  await verifyApi();
  const original = await activeFingerprint(),
    c = await connect();
  const tokens = [];
  try {
    const [[db]] = await c.query('SELECT DATABASE() name');
    assert.equal(db.name, database);
    assert.equal(new URL(base).port, '3018');
    const adult = uuid(),
      consent = uuid();
    await c.query(
      "INSERT INTO iam_cuenta_adulta(id,nombre,email,password_hash,estado,email_verificado_en) VALUES (?,'Adulto ficticio de integración',?,'!no-login-test','ACTIVA',UTC_TIMESTAMP(6))",
      [adult, adult + '@example.invalid'],
    );
    await c.query(
      "INSERT INTO iam_consentimiento(id,otorgante_id,tipo,version_politica,medio,evidencia_uri) VALUES (?,?,'PARENTAL','TEST-M3','PRUEBA AISLADA','test-fixture://modulo3')",
      [consent, adult],
    );
    for (let i = 0; i < 2; i++) {
      const student = uuid(),
        sid = uuid();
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
    async function req(method, path, body, expected = 200, who = 0) {
      const started = performance.now();
      const measure =
        path.endsWith('/respuestas') && expected === 201 && !measuredKeys.has(body.idempotencyKey);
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
        method + ' ' + path + ' HTTP ' + r.status + ' esperado ' + expected,
      );
      return value;
    }
    const all = await req('GET', '/biblioteca');
    assert.equal(all.cuentos.length, 4);
    for (const story of all.cuentos) {
      const detail = await req('GET', '/biblioteca/' + story.versionId);
      assert.ok(detail.parrafos.length >= 3);
      for (const image of detail.imagenes) {
        const r = await fetch(base + image.url);
        assert.equal(r.status, 200);
        assert.match(r.headers.get('content-type'), /image\/webp/);
      }
    }
    assert.ok(
      (
        await req(
          'GET',
          '/biblioteca/' + all.cuentos.find((x) => x.titulo.includes('colina')).versionId,
        )
      ).imagenes.some((x) => x.uso === 'ILUSTRACION'),
    );
    pass('Módulo 2: cuatro cuentos, textos y todas las imágenes, incluida ilustración interior');
    assert.equal((await req('GET', '/contenido/aventura')).mundos.length, 5);
    assert.equal((await req('GET', '/biblioteca?edad=6')).cuentos.length, 1);
    pass('Módulos anteriores: cinco mundos y filtro de edad');
    await req(
      'POST',
      '/sesiones-lectura',
      { versionId: all.cuentos[0].versionId, idempotencyKey: uuid() },
      401,
      null,
    );
    pass('Sin autenticación no se crean sesiones');
    for (const [storyIndex, story] of all.cuentos.entries()) {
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
            "SELECT i.id FROM contenido_item i JOIN contenido_actividad a ON a.id=i.actividad_id WHERE i.version_id=? AND a.momento='DESPUES' AND i.modalidad='ESCRITURA' LIMIT 1",
            [s.versionId],
          );
          await req(
            'POST',
            '/sesiones-lectura/' + s.id + '/respuestas',
            { itemId: future.id, idempotencyKey: uuid(), contenido: { texto: 'Intento saltar.' } },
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
      assert.equal(count, 8);
      assert.equal(s.avance.respondidas, 8);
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
      assert.equal(answers.n, 8);
      pass(
        'Recorrido completo ' +
          story.rangoEdad +
          ': antes, anclajes, selección múltiple, orden, evidencia, justificación, opinión y reflexión persistidas',
      );
    }
    const src = await connect(source);
    try {
      const [[x]] = await src.query(
        "SELECT COUNT(*) n FROM contenido_version_lectura WHERE estado='PUBLICADO'",
      );
      assert.equal(x.n, 4);
    } finally {
      await src.end();
    }
    assert.equal(await activeFingerprint(), original);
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
      'Huella de tablas y contenido de bd_lectura idéntica antes y después; copia del módulo 2 conservada',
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
