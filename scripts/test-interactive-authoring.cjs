const assert = require('node:assert/strict');
const { randomUUID: uuid, randomBytes, createHash } = require('node:crypto');
const { readFileSync } = require('node:fs');
const jwt = require('jsonwebtoken');
const { connect, base, database, verifyApi } = require('./interactive-test-config.cjs');

async function main() {
  await verifyApi();
  const c = await connect();
  let testVersionId;
  try {
    assert.equal((await c.query('SELECT DATABASE() name'))[0][0].name, database);
    const actors = [];
    for (const [role, mfa] of [
      ['EDITOR', true],
      ['EDITOR', true],
      ['REVISOR', true],
      ['EDITOR', false],
    ]) {
      const id = uuid(),
        sid = uuid();
      await c.query(
        "INSERT INTO iam_cuenta_adulta(id,nombre,email,password_hash,estado,email_verificado_en) VALUES (?,'Adulto ficticio editorial',?,'!no-login-test','ACTIVA',UTC_TIMESTAMP(6))",
        [id, id + '@example.invalid'],
      );
      await c.query('INSERT INTO iam_cuenta_rol(cuenta_id,rol_codigo) VALUES (?,?)', [id, role]);
      await c.query(
        "INSERT INTO iam_refresh_token(id,cuenta_id,token_hash,vence_en,ultima_actividad_en,contexto,mfa_verificada) VALUES (?,?,?,DATE_ADD(UTC_TIMESTAMP(6),INTERVAL 30 MINUTE),UTC_TIMESTAMP(6),'ADULTO',?)",
        [sid, id, createHash('sha256').update(randomBytes(32)).digest('hex'), mfa],
      );
      actors.push(
        jwt.sign({ sub: id, sid, tipo: 'ADULTO' }, process.env.JWT_SECRET, {
          algorithm: 'HS256',
          expiresIn: '15m',
          issuer: 'lectoaventura',
          audience: 'lectoaventura-app',
        }),
      );
    }
    async function req(method, path, body, expected = 200, who = 0) {
      const r = await fetch(base + path, {
        method,
        headers: {
          'Content-Type': 'application/json',
          ...(who === null ? {} : { Authorization: 'Bearer ' + actors[who] }),
        },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      });
      assert.equal(r.status, expected, method + ' ' + path + ' HTTP ' + r.status);
      return r.json();
    }
    const initial = await req('GET', '/biblioteca');
    const missions = await req('GET', '/biblioteca/admin/misiones');
    const cover = readFileSync(
      require('node:path').join(__dirname, '../assets/library-demo/1.webp'),
    ).toString('base64');
    const draft = await req(
      'POST',
      '/biblioteca/admin/borradores',
      {
        titulo: 'Prueba aislada de actividades',
        autor: 'Equipo de pruebas',
        rangoEdad: 'R1',
        dificultad: 1,
        tematica: 'Pruebas',
        tipoTexto: 'CUENTO',
        habilidad: 'LIT',
        misionId: missions.misiones[0].id,
        licencia: 'Contenido original de prueba',
        parrafos: [
          'Luna guardó una semilla. Su abuelo preparó una maceta.',
          'Luego la plantó en el jardín.',
          'La semilla se convirtió en una flor.',
        ],
        imagen: {
          base64: 'data:image/webp;base64,' + cover,
          textoAlternativo: 'Ilustración original de prueba.',
        },
      },
      201,
    );
    testVersionId = draft.versionId;
    const path = '/biblioteca/admin/' + draft.versionId + '/actividades';
    const layout = await req('GET', path);
    assert.equal(layout.oraciones.length, 4);
    assert.deepEqual(
      layout.oraciones.map((s) => Number(s.parrafo)),
      [1, 1, 2, 3],
    );
    assert.equal(layout.oraciones[0].texto, 'Luna guardó una semilla.');
    await req('GET', path, undefined, 401, null);
    await req('GET', path, undefined, 404, 1);
    await req('GET', path, undefined, 403, 2);
    await req('GET', path, undefined, 401, 3);
    console.log('PASS creación editorial: autenticación, MFA, rol y propiedad del borrador');
    const definition = {
      momento: 'DURANTE',
      modalidad: 'SELECCION',
      habilidad: 'LIT',
      enunciado: '¿Qué guardó Luna?',
      instrucciones: 'Elige una respuesta.',
      explicacion: 'Luna guardó una semilla al inicio del cuento.',
      anclajeOrden: 1,
      opciones: ['Una semilla', 'Un libro'],
      correctas: [0],
      pistas: ['Vuelve al inicio.', 'Busca lo que Luna guardó.', 'Puede crecer en el jardín.'],
    };
    for (const invalid of [
      { correctas: [2] },
      { pistas: ['Una sola pista'] },
      { pistas: ['La respuesta es UNA SEMILLA.', 'Busca en el texto.', 'Revisa tu idea.'] },
      { parrafoPista: 3 },
      { anclajeOrden: 999 },
      { modalidad: 'EVIDENCIA', evidencias: [999] },
      { modalidad: 'ORDENAMIENTO', ordenCorrecto: [0] },
      { defender: true, justificaciones: ['Porque sí'], justificacionCorrecta: 5 },
    ]) {
      await req('POST', path, { ...definition, ...invalid }, 400);
    }
    assert.equal((await req('GET', path)).actividades.length, 0);
    console.log('PASS definiciones inválidas se rechazan sin dejar actividades parciales');
    await req('POST', path, definition, 201);
    await req(
      'POST',
      path,
      { ...definition, modalidad: 'EVIDENCIA', anclajeOrden: 2, evidencias: [3] },
      400,
    );
    await req(
      'POST',
      path,
      {
        ...definition,
        modalidad: 'EVIDENCIA',
        anclajeOrden: 2,
        evidencias: [1],
        enunciado: '¿Qué oración cuenta lo que guardó Luna?',
      },
      201,
    );
    await req(
      'POST',
      path,
      {
        ...definition,
        momento: 'DESPUES',
        modalidad: 'ESCRITURA',
        habilidad: 'CRI',
        enunciado: '¿Cómo cuidarías una planta?',
      },
      201,
    );
    const saved = await req('GET', path);
    assert.equal(saved.actividades.length, 3);
    const [[counts]] = await c.query(
      'SELECT COUNT(*) n FROM contenido_clave_item k JOIN contenido_item i ON i.id=k.item_id WHERE i.version_id=?',
      [draft.versionId],
    );
    assert.equal(counts.n, 2);
    await req('POST', '/biblioteca/admin/' + draft.versionId + '/revision', {}, 201);
    await req('POST', path, definition, 404);
    await req('POST', '/biblioteca/admin/' + draft.versionId + '/publicar', {}, 201, 2);
    const detail = await req('GET', '/biblioteca/' + draft.versionId);
    assert.ok(detail.parrafos.length > 0);
    const raw = JSON.stringify(detail);
    for (const secret of ['correctas', 'explicacion_modelada', 'justificacionCorrecta'])
      assert.ok(!raw.includes(secret));
    await req('POST', path, definition, 404);
    console.log(
      'PASS actividades guardadas, revisión independiente y versión publicada inmutable sin claves públicas',
    );
    // Recorrido con un anclaje en medio de un párrafo; solo datos nuevos en la copia aislada.
    const student = uuid(),
      sid = uuid();
    await c.query(
      "INSERT INTO iam_perfil_estudiante(id,alias,avatar_codigo,usuario,password_hash,edad_registro,estado) VALUES (?,'Lector de anclajes','BUHO',?,'!no-login-test',8,'ACTIVO')",
      [student, 'seg_' + student.replaceAll('-', '').slice(0, 16)],
    );
    await c.query(
      "INSERT INTO iam_refresh_token(id,estudiante_id,token_hash,vence_en,ultima_actividad_en,contexto,mfa_verificada) VALUES (?,?,?,DATE_ADD(UTC_TIMESTAMP(6),INTERVAL 30 MINUTE),UTC_TIMESTAMP(6),'ESTUDIANTE',FALSE)",
      [sid, student, createHash('sha256').update(randomBytes(32)).digest('hex')],
    );
    const reader =
      actors.push(
        jwt.sign({ sub: student, sid, tipo: 'ESTUDIANTE' }, process.env.JWT_SECRET, {
          algorithm: 'HS256',
          expiresIn: '15m',
          issuer: 'lectoaventura',
          audience: 'lectoaventura-app',
        }),
      ) - 1;
    // Un lector nuevo debe completar el diagnóstico antes de entrar al cuento editorial.
    await req(
      'POST',
      '/sesiones-lectura',
      { versionId: draft.versionId, idempotencyKey: uuid() },
      409,
      reader,
    );
    const diagnostic = await req('POST', '/diagnosticos', undefined, 201, reader);
    for (let index = 0; index < diagnostic.total; index++) {
      const next = await req(
        'GET',
        `/diagnosticos/${diagnostic.id}/siguiente-item`,
        undefined,
        200,
        reader,
      );
      const [[row]] = await c.query(
        'SELECT k.clave FROM contenido_clave_item k JOIN diagnostico_banco_item b ON b.item_contenido_id=k.item_id WHERE b.id=?',
        [next.item.itemId],
      );
      const key = typeof row.clave === 'string' ? JSON.parse(row.clave) : row.clave;
      await req(
        'POST',
        `/diagnosticos/${diagnostic.id}/respuestas`,
        {
          itemId: next.item.itemId,
          contenido: { opcionIds: key.correctas },
          idempotencyKey: uuid(),
        },
        201,
        reader,
      );
    }
    await req('POST', `/diagnosticos/${diagnostic.id}/finalizar`, undefined, 201, reader);
    console.log('PASS lector editorial completa el diagnóstico antes de abrir el cuento');
    let s = await req(
      'POST',
      '/sesiones-lectura',
      { versionId: draft.versionId, idempotencyKey: uuid() },
      201,
      reader,
    );
    assert.deepEqual(s.oraciones, []);
    s = await req(
      'PUT',
      '/sesiones-lectura/' + s.id + '/prediccion',
      { texto: 'Creo que cuidarán una planta.' },
      200,
      reader,
    );
    assert.equal(s.oraciones.length, 1);
    assert.equal(s.oraciones[0].texto, 'Luna guardó una semilla.');
    const firstId = s.actividadActual.id;
    const wrong = s.actividadActual.opciones.find((o) => o.texto === 'Un libro').id;
    for (let n = 1; n <= 4; n++) {
      const body = { itemId: firstId, idempotencyKey: uuid(), contenido: { opcionIds: [wrong] } };
      const r = await req('POST', '/sesiones-lectura/' + s.id + '/respuestas', body, 201, reader);
      assert.equal(r.resultado.intentos, n);
      assert.equal(r.resultado.explicacionModelada, n === 4);
      assert.equal(r.resultado.parrafosApoyo.length, n === 1 ? 0 : 1);
      if (n >= 2)
        assert.deepEqual(r.resultado.parrafosApoyo, [
          { parrafo: 1, texto: 'Luna guardó una semilla.' },
        ]);
      if (n < 4) assert.ok(!r.resultado.retroalimentacion.toLowerCase().includes('una semilla'));
      const reopened = await req(
        'POST',
        '/sesiones-lectura',
        { versionId: draft.versionId, idempotencyKey: uuid() },
        201,
        reader,
      );
      assert.equal(reopened.id, s.id);
      if (n < 4) {
        assert.equal(reopened.ultimoResultado.intentos, n);
        assert.deepEqual(reopened.ultimoResultado.parrafosApoyo, r.resultado.parrafosApoyo);
      }
      s = r.sesion;
    }
    assert.equal(s.oraciones.length, 2);
    const evidenceId = s.actividadActual.id;
    const [[futureSentence]] = await c.query(
      'SELECT id FROM contenido_oracion WHERE version_id=? AND orden=3',
      [draft.versionId],
    );
    await req(
      'POST',
      '/sesiones-lectura/' + s.id + '/respuestas',
      {
        itemId: evidenceId,
        idempotencyKey: uuid(),
        contenido: { oracionIds: [futureSentence.id] },
      },
      400,
      reader,
    );
    s = (
      await req(
        'POST',
        '/sesiones-lectura/' + s.id + '/respuestas',
        {
          itemId: evidenceId,
          idempotencyKey: uuid(),
          contenido: { oracionIds: [s.oraciones[0].id] },
        },
        201,
        reader,
      )
    ).sesion;
    assert.equal(s.oraciones.length, 4);
    s = (
      await req(
        'POST',
        '/sesiones-lectura/' + s.id + '/respuestas',
        {
          itemId: s.actividadActual.id,
          idempotencyKey: uuid(),
          contenido: { texto: 'La regaría con cuidado.' },
        },
        201,
        reader,
      )
    ).sesion;
    s = await req(
      'POST',
      '/sesiones-lectura/' + s.id + '/finalizar',
      { texto: 'Aprendí cómo cuidar la planta.' },
      201,
      reader,
    );
    assert.equal(s.estado, 'FINALIZADA');
    console.log(
      'PASS RF-038/039/043/045/046/047: segmentación, anclaje dentro del párrafo, evidencia visible, P1/P2/P3, resaltado recortado y reanudación',
    );
    await c.query(
      "UPDATE contenido_version_lectura SET estado='ARCHIVADO' WHERE id=? AND estado='PUBLICADO'",
      [draft.versionId],
    );
    assert.equal((await req('GET', '/biblioteca')).cuentos.length, initial.cuentos.length);
    console.log(
      'PASS prueba editorial archivada únicamente en la copia aislada; catálogo conservado',
    );
  } finally {
    try {
      if (testVersionId) {
        await c.query(
          "UPDATE contenido_version_lectura SET estado='ARCHIVADO' WHERE id=? AND estado='PUBLICADO'",
          [testVersionId],
        );
        await c.query(
          'DELETE FROM aventura_mision_lectura WHERE lectura_id=(SELECT lectura_id FROM contenido_version_lectura WHERE id=?)',
          [testVersionId],
        );
      }
    } finally {
      await c.end();
    }
  }
}
main().catch((e) => {
  console.error('FAIL actividades editoriales: ' + e.message);
  process.exitCode = 1;
});
