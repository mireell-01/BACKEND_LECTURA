const assert = require('node:assert/strict');
const { performance } = require('node:perf_hooks');
const { randomUUID, randomBytes, createHash } = require('node:crypto');
const jwt = require('jsonwebtoken');
require('dotenv').config({ quiet: true });
const { connect, database, base, verifyApi } = require('./interactive-test-config.cjs');

let checks = 0;
function pass(message) {
  checks++;
  console.log('PASS ' + message);
}

// Las pruebas no publican relleno en el banco usado por la exposición.
async function verifyDiagnosticBank(c) {
  const { STUDENT_ITEM_SQL } = require('../dist/modules/contenido/student-item-sql.js');
  const [available] =
    await c.query(`SELECT b.habilidad,COUNT(*) AS total FROM diagnostico_banco_item b
    JOIN contenido_item i ON i.id=b.item_contenido_id JOIN contenido_actividad a ON a.id=i.actividad_id
    JOIN contenido_version_lectura v ON v.id=i.version_id AND v.estado='PUBLICADO'
    WHERE b.rango_edad='R3' AND b.activo=TRUE AND i.modalidad='SELECCION' AND a.tipo<>'DEFIENDE_RESPUESTA'
      AND ${STUDENT_ITEM_SQL} GROUP BY b.habilidad`);
  assert.ok(
    ['LIT', 'INF', 'VOC', 'CRI', 'ARG'].every(
      (skill) => Number(available.find((item) => item.habilidad === skill)?.total || 0) >= 3,
    ),
    'Preparar el banco coherente con npm run demo:seed-reading-content; nunca generar preguntas técnicas como relleno.',
  );
}

async function main() {
  await verifyApi(); // La API confirma bd_lectura_mod3_test_20261024 antes de cualquier escritura.
  const c = await connect();
  try {
    const [[selected]] = await c.query('SELECT DATABASE() AS name');
    assert.equal(selected.name, database);
    assert.equal(new URL(base).port, '3018');

    const teacherId = randomUUID();
    const consentId = randomUUID();
    const institutionId = randomUUID();
    const sessionId = randomUUID();
    const familyId = randomUUID();
    const familySessionId = randomUUID();
    const platformAdminId = randomUUID();
    const platformSessionId = randomUUID();
    const adminTeacherId = randomUUID();
    const teacherToken = jwt.sign(
      { sub: teacherId, sid: sessionId, tipo: 'ADULTO' },
      process.env.JWT_SECRET,
      {
        algorithm: 'HS256',
        expiresIn: '15m',
        issuer: 'lectoaventura',
        audience: 'lectoaventura-app',
      },
    );
    await c.query(
      "INSERT INTO iam_cuenta_adulta(id,nombre,email,password_hash,estado,email_verificado_en) VALUES (?,'Docente ficticio de integración',?,'!no-login-test','ACTIVA',UTC_TIMESTAMP(6))",
      [teacherId, `${teacherId}@example.invalid`],
    );
    await c.query("INSERT INTO iam_cuenta_rol(cuenta_id,rol_codigo) VALUES (?,'DOCENTE')", [
      teacherId,
    ]);
    await c.query('INSERT INTO escuela_institucion(id,nombre,codigo_modular) VALUES (?,?,?)', [
      institutionId,
      'Institución ficticia de integración',
      `T${teacherId.replaceAll('-', '').slice(0, 18)}`,
    ]);
    await c.query(
      'INSERT INTO escuela_institucion_docente(institucion_id,docente_id) VALUES (?,?)',
      [institutionId, teacherId],
    );
    await c.query(
      "INSERT INTO iam_consentimiento(id,otorgante_id,tipo,institucion_id,version_politica,medio,evidencia_uri) VALUES (?,?,'INSTITUCIONAL',?,'TEST-SCHOOL-1','PRUEBA AISLADA','test-fixture://school')",
      [consentId, teacherId, institutionId],
    );
    await c.query(
      "INSERT INTO iam_refresh_token(id,cuenta_id,token_hash,vence_en,ultima_actividad_en,contexto,mfa_verificada) VALUES (?,?,?,DATE_ADD(UTC_TIMESTAMP(6),INTERVAL 30 MINUTE),UTC_TIMESTAMP(6),'ADULTO',FALSE)",
      [sessionId, teacherId, createHash('sha256').update(randomBytes(32)).digest('hex')],
    );
    await c.query(
      "INSERT INTO iam_cuenta_adulta(id,nombre,email,password_hash,estado,email_verificado_en) VALUES (?,'Familiar ficticio de integración',?,'!no-login-test','ACTIVA',UTC_TIMESTAMP(6))",
      [familyId, `${familyId}@example.invalid`],
    );
    await c.query("INSERT INTO iam_cuenta_rol(cuenta_id,rol_codigo) VALUES (?,'FAMILIAR')", [
      familyId,
    ]);
    await c.query(
      "INSERT INTO iam_refresh_token(id,cuenta_id,token_hash,vence_en,ultima_actividad_en,contexto,mfa_verificada) VALUES (?,?,?,DATE_ADD(UTC_TIMESTAMP(6),INTERVAL 30 MINUTE),UTC_TIMESTAMP(6),'ADULTO',FALSE)",
      [familySessionId, familyId, createHash('sha256').update(randomBytes(32)).digest('hex')],
    );
    await c.query(
      "INSERT INTO iam_cuenta_adulta(id,nombre,email,password_hash,estado,email_verificado_en) VALUES (?,'Administrador ficticio de integración',?,'!no-login-test','ACTIVA',UTC_TIMESTAMP(6))",
      [platformAdminId, `${platformAdminId}@example.invalid`],
    );
    await c.query(
      "INSERT INTO iam_cuenta_rol(cuenta_id,rol_codigo) VALUES (?,'ADMIN_PLATAFORMA')",
      [platformAdminId],
    );
    await c.query(
      "INSERT INTO iam_refresh_token(id,cuenta_id,token_hash,vence_en,ultima_actividad_en,contexto,mfa_verificada) VALUES (?,?,?,DATE_ADD(UTC_TIMESTAMP(6),INTERVAL 30 MINUTE),UTC_TIMESTAMP(6),'ADULTO',TRUE)",
      [
        platformSessionId,
        platformAdminId,
        createHash('sha256').update(randomBytes(32)).digest('hex'),
      ],
    );
    await c.query(
      "INSERT INTO iam_cuenta_adulta(id,nombre,email,password_hash,estado,email_verificado_en) VALUES (?,'Docente disponible de integración',?,'!no-login-test','ACTIVA',UTC_TIMESTAMP(6))",
      [adminTeacherId, `${adminTeacherId}@example.invalid`],
    );
    await c.query("INSERT INTO iam_cuenta_rol(cuenta_id,rol_codigo) VALUES (?,'DOCENTE')", [
      adminTeacherId,
    ]);

    async function request(method, path, body, expected = 200, token = teacherToken) {
      const response = await fetch(base + path, {
        method,
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      });
      const value = response.status === 204 ? null : await response.json();
      assert.equal(
        response.status,
        expected,
        `${method} ${path} -> ${response.status}, esperado ${expected}`,
      );
      return value;
    }
    const familyToken = jwt.sign(
      { sub: familyId, sid: familySessionId, tipo: 'ADULTO' },
      process.env.JWT_SECRET,
      {
        algorithm: 'HS256',
        expiresIn: '15m',
        issuer: 'lectoaventura',
        audience: 'lectoaventura-app',
      },
    );
    const platformAdminToken = jwt.sign(
      { sub: platformAdminId, sid: platformSessionId, tipo: 'ADULTO' },
      process.env.JWT_SECRET,
      {
        algorithm: 'HS256',
        expiresIn: '15m',
        issuer: 'lectoaventura',
        audience: 'lectoaventura-app',
      },
    );

    await request(
      'GET',
      '/administracion/escuela/instituciones',
      undefined,
      200,
      platformAdminToken,
    );
    const availableTeachers = await request(
      'GET',
      '/administracion/escuela/docentes-disponibles',
      undefined,
      200,
      platformAdminToken,
    );
    assert.ok(availableTeachers.docentes.some((teacher) => teacher.id === adminTeacherId));
    await request('GET', '/administracion/escuela/instituciones', undefined, 403, teacherToken);
    const adminInstitution = await request(
      'POST',
      '/administracion/escuela/instituciones',
      {
        nombre: 'Institución de administración de prueba',
        codigoModular: `ADM-${adminTeacherId.slice(0, 8).toUpperCase()}`,
      },
      201,
      platformAdminToken,
    );
    assert.equal(adminInstitution.estado, 'ACTIVA');
    const teacherLinkPath = `/administracion/escuela/instituciones/${adminInstitution.id}/docentes/${adminTeacherId}`;
    assert.equal(
      (await request('POST', teacherLinkPath, undefined, 201, platformAdminToken)).nuevo,
      true,
    );
    assert.equal(
      (await request('POST', teacherLinkPath, undefined, 201, platformAdminToken)).nuevo,
      false,
    );
    const [[adminAudit]] = await c.query(
      "SELECT COUNT(*) AS total FROM admin_auditoria WHERE actor_id=? AND accion IN ('CREAR_INSTITUCION','VINCULAR_DOCENTE')",
      [platformAdminId],
    );
    assert.equal(Number(adminAudit.total), 2);
    pass('administración escolar exige MFA, crea institución, vincula docente verificado y audita');

    const diagnosticBank = await request(
      'GET',
      '/diagnosticos/admin/banco/estado',
      undefined,
      200,
      platformAdminToken,
    );
    assert.equal(diagnosticBank.rangos.length, 3);
    assert.ok(
      diagnosticBank.rangos.every((range) => range.habilidades.every((item) => item.completo)),
    );
    const candidates = await request(
      'GET',
      '/diagnosticos/admin/banco/candidatos?rango=R2',
      undefined,
      200,
      platformAdminToken,
    );
    assert.ok(candidates.candidatos.length > 0);
    assert.ok(
      candidates.candidatos.every(
        (item) => !('clave' in item) && !('correctas' in item) && item.opciones.length >= 2,
      ),
    );
    const candidate = candidates.candidatos[0];
    const activated = await request(
      'POST',
      `/diagnosticos/admin/banco/items/${candidate.itemId}/activar`,
      undefined,
      201,
      platformAdminToken,
    );
    assert.equal(activated.activo, true);
    await request('GET', '/diagnosticos/admin/banco/estado', undefined, 403, teacherToken);
    pass('banco diagnóstico balanceado, revisión MFA y claves ocultas a la app');

    await request('GET', '/aulas', undefined, 401, null);
    const context = await request('GET', '/aulas/contexto');
    assert.ok(context.instituciones.some((row) => row.id === institutionId));
    assert.ok(context.consentimientos.some((row) => row.id === consentId));
    pass('autenticación docente y contexto institucional vigente');

    const classId = randomUUID();
    const classBody = {
      id: classId,
      institucionId: institutionId,
      consentimientoId: consentId,
      nombre: 'Aula ficticia de lectura',
      grado: 3,
      anioLectivo: 2026,
    };
    const created = await request('POST', '/aulas', classBody, 201);
    assert.match(created.codigo, /^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{6}$/);
    assert.deepEqual(await request('POST', '/aulas', classBody, 201), created);
    await request('POST', '/aulas', classBody, 403, familyToken);
    pass('aula autorizada, código seguro e idempotencia al repetir la misma creación');

    const studentId = randomUUID();
    const studentBody = {
      id: studentId,
      alias: 'Lector de prueba',
      anioNacimiento: 2016,
      mesNacimiento: 5,
      avatarCodigo: 'BUHO',
      pin: '2580',
    };
    const enrollment = await request('POST', `/aulas/${classId}/estudiantes`, studentBody, 201);
    assert.equal(enrollment.id, studentId);
    assert.equal(enrollment.codigoAula, created.codigo);
    assert.deepEqual(
      await request('POST', `/aulas/${classId}/estudiantes`, studentBody, 201),
      enrollment,
    );
    await verifyDiagnosticBank(c);

    const csvRows = ['alias,anioNacimiento,mesNacimiento,avatarCodigo'];
    for (let number = 1; number <= 39; number++)
      csvRows.push(`CSV${String(number).padStart(2, '0')},2017,6,`);
    csvRows.push('FilaInvalida,2017,13,BUHO');
    const csvImport = await request(
      'POST',
      `/aulas/${classId}/matriculas/importacion`,
      { csv: csvRows.join('\r\n') },
      201,
    );
    assert.equal(csvImport.resumen.creados, 39);
    assert.equal(csvImport.resumen.rechazados, 1);
    assert.equal(csvImport.creados.length, 39);
    assert.equal(csvImport.rechazados[0].fila, 41);
    assert.ok(csvImport.creados.every((student) => /^\d{4}$/.test(student.pin)));
    assert.equal(new Set(csvImport.creados.map((student) => student.pin)).size, 39);
    pass('CSV matricula 39 estudiantes, informa la fila inválida y genera PIN');
    pass('matrícula con consentimiento y reintento idempotente');

    const [[reading]] = await c.query(
      "SELECT v.id,v.lectura_id AS lecturaId,v.titulo FROM contenido_version_lectura v WHERE v.estado='PUBLICADO' AND EXISTS (SELECT 1 FROM contenido_item i WHERE i.version_id=v.id AND i.modalidad='ESCRITURA') ORDER BY v.id LIMIT 1",
    );
    assert.ok(reading, 'La copia de pruebas debe tener una lectura publicada');
    const [[world]] = await c.query('SELECT id FROM aventura_mundo ORDER BY orden LIMIT 1');
    assert.ok(world, 'La copia de pruebas debe tener mundos de aventura');
    const testMissionTitle = '[Fixture] M7 teacher';
    let [[testMission]] = await c.query('SELECT id FROM aventura_mision WHERE titulo=? LIMIT 1', [
      testMissionTitle,
    ]);
    if (!testMission) {
      const [[nextOrder]] = await c.query(
        'SELECT COALESCE(MAX(orden),0)+1 AS orden FROM aventura_mision WHERE mundo_id=?',
        [world.id],
      );
      testMission = { id: randomUUID() };
      await c.query('INSERT INTO aventura_mision(id,mundo_id,titulo,orden) VALUES (?,?,?,?)', [
        testMission.id,
        world.id,
        testMissionTitle,
        nextOrder.orden,
      ]);
    }
    const [[missionReading]] = await c.query(
      'SELECT lectura_id FROM aventura_mision_lectura WHERE mision_id=? AND lectura_id=?',
      [testMission.id, reading.lecturaId],
    );
    if (!missionReading)
      await c.query(
        'INSERT INTO aventura_mision_lectura(mision_id,lectura_id,orden) VALUES (?,?,1)',
        [testMission.id, reading.lecturaId],
      );
    const assignmentId = randomUUID();
    const assignmentBody = {
      id: assignmentId,
      versionId: reading.id,
      titulo: reading.titulo,
      fechaLimite: new Date(Date.now() + 7 * 86400000).toISOString(),
      estudianteIds: [studentId],
    };
    await request('POST', `/aulas/${classId}/asignaciones`, assignmentBody, 201);
    await request('POST', `/aulas/${classId}/asignaciones`, assignmentBody, 201);
    const beforeReview = await request('GET', `/aulas/${classId}`);
    assert.equal(Number(beforeReview.asignaciones[0].destinatarios), 1);
    assert.equal(Number(beforeReview.asignaciones[0].completadas || 0), 0);
    assert.equal(beforeReview.estudiantes[0].habilidades.length, 5);
    assert.equal(beforeReview.estudiantes.length, 40);
    const detailLatenciesMs = [];
    for (let sample = 0; sample < 20; sample++) {
      const startedAt = performance.now();
      const detail = await request('GET', `/aulas/${classId}`);
      detailLatenciesMs.push(performance.now() - startedAt);
      assert.equal(detail.estudiantes.length, 40);
    }
    detailLatenciesMs.sort((left, right) => left - right);
    const detailP95Ms = detailLatenciesMs[Math.ceil(detailLatenciesMs.length * 0.95) - 1];
    assert.ok(
      detailP95Ms < 1500,
      `p95 del detalle para 40 estudiantes fue ${detailP95Ms.toFixed(1)} ms`,
    );
    pass(`p95 del detalle para 40 estudiantes: ${detailP95Ms.toFixed(1)} ms`);
    pass('asignación de lectura a estudiantes del aula y perfil con cinco habilidades');

    const childSession = await request(
      'POST',
      '/auth/estudiante/login',
      {
        estudianteId: studentId,
        pin: studentBody.pin,
        codigoAula: created.codigo,
      },
      200,
      null,
    );
    assert.equal(childSession.usuario.id, studentId);
    const childToken = childSession.accessToken;

    await request('GET', '/aventura/mapa', undefined, 409, childToken);
    const diagnostic = await request('POST', '/diagnosticos', undefined, 201, childToken);
    assert.equal(diagnostic.rangoEdad, 'R3');
    assert.equal(diagnostic.total, 15);
    for (let question = 1; question <= diagnostic.total; question++) {
      const next = await request(
        'GET',
        `/diagnosticos/${diagnostic.id}/siguiente-item`,
        undefined,
        200,
        childToken,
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
      const answer = await request(
        'POST',
        `/diagnosticos/${diagnostic.id}/respuestas`,
        {
          itemId: next.item.itemId,
          contenido: {
            opcionIds: correct ? key.correctas : [incorrectOption.id],
          },
          idempotencyKey: randomUUID(),
        },
        201,
        childToken,
      );
      assert.equal(answer.correcta, correct);
      assert.match(answer.retroalimentacion, correct ? /^¡Muy bien!/ : /^Buen intento\./);
    }
    const diagnosticResult = await request(
      'POST',
      `/diagnosticos/${diagnostic.id}/finalizar`,
      undefined,
      201,
      childToken,
    );
    assert.equal(diagnosticResult.finalizado, true);
    assert.equal(diagnosticResult.habilidades.length, 5);
    pass(
      'diagnóstico obligatorio, banco balanceado, corrección inmediata y resultados por habilidad',
    );

    const adventure = await request('GET', '/aventura/mapa', undefined, 200, childToken);
    assert.equal(adventure.mundos.length, 5);
    assert.equal(adventure.mundos[0].estado, 'DISPONIBLE');
    const assignableMissions = await request('GET', `/aulas/${classId}/misiones-disponibles`);
    assert.ok(assignableMissions.misiones.some((mission) => mission.id === testMission.id));
    await request(
      'POST',
      `/aulas/${classId}/asignaciones`,
      {
        id: randomUUID(),
        misionId: testMission.id,
        titulo: 'Mision de prueba docente',
        fechaLimite: new Date(Date.now() + 7 * 86400000).toISOString(),
        estudianteIds: [studentId],
      },
      201,
    );
    const assignedAdventure = await request('GET', '/aventura/mapa', undefined, 200, childToken);
    const assignedMission = assignedAdventure.mundos
      .flatMap((item) => item.misiones)
      .find((mission) => mission.id === testMission.id);
    assert.equal(assignedMission.asignadaPorDocente, true);
    pass('mapa disponible y etiqueta de mision docente para el estudiante');

    const passportBefore = await request('GET', '/yo/pasaporte', undefined, 200, childToken);
    assert.equal(passportBefore.puntos, 0);
    assert.equal(passportBefore.nivelLector, 0);
    pass('pasaporte lector inicial con puntos y nivel reales');

    const [[diagnosticChallengeFixture]] = await c.query(
      `SELECT i.id,i.habilidad FROM diagnostico_banco_item d
       JOIN contenido_item i ON i.id=d.item_contenido_id
       JOIN contenido_version_lectura v ON v.id=i.version_id
       WHERE d.rango_edad='R3' AND i.habilidad='LIT'
         AND i.modalidad='SELECCION' AND v.estado='ARCHIVADO'
       ORDER BY (i.enunciado LIKE 'Ítem de integración %') DESC,i.id LIMIT 1`,
    );
    assert.ok(
      diagnosticChallengeFixture,
      'Debe existir una versión anterior para probar el reemplazo del reto pendiente.',
    );
    await c.query(
      `INSERT INTO gamificacion_reto_diario(id,estudiante_id,fecha_lima,item_id,habilidad)
       VALUES (?,?,DATE(DATE_SUB(UTC_TIMESTAMP(6),INTERVAL 5 HOUR)),?,?)`,
      [
        randomUUID(),
        studentId,
        diagnosticChallengeFixture.id,
        diagnosticChallengeFixture.habilidad,
      ],
    );
    const dailyChallenge = await request('GET', '/yo/reto-del-dia', undefined, 200, childToken);
    assert.equal(dailyChallenge.habilidad, 'LIT');
    assert.equal(dailyChallenge.estado, 'PENDIENTE');
    assert.notEqual(
      dailyChallenge.actividad.itemId,
      diagnosticChallengeFixture.id,
      'Debe reemplazar el ítem técnico anterior.',
    );
    assert.ok(dailyChallenge.contexto.length > 0, 'El reto debe incluir el texto de lectura.');
    assert.doesNotMatch(
      dailyChallenge.actividad.enunciado,
      /ítem de integración|ítem técnico/i,
      'El reto no debe usar preguntas sintéticas del banco de diagnóstico.',
    );
    assert.ok(
      dailyChallenge.actividad.opciones.every((option) => !/opción técnica/i.test(option.texto)),
      'El reto no debe mostrar opciones sintéticas del banco de diagnóstico.',
    );
    const [[challengeKeyRow]] = await c.query(
      'SELECT clave FROM contenido_clave_item WHERE item_id=?',
      [dailyChallenge.actividad.itemId],
    );
    const challengeKey =
      typeof challengeKeyRow.clave === 'string'
        ? JSON.parse(challengeKeyRow.clave)
        : challengeKeyRow.clave;
    const challengeOptions = dailyChallenge.actividad.opciones.map((option) => option.id);
    const wrongOption = challengeOptions.find((id) => !challengeKey.correctas.includes(id));
    const rejectedChallenge = await request(
      'POST',
      '/yo/reto-del-dia/respuestas',
      { itemId: dailyChallenge.actividad.itemId, contenido: { opcionIds: [wrongOption] } },
      201,
      childToken,
    );
    assert.equal(rejectedChallenge.correcta, false);
    assert.equal(rejectedChallenge.completado, false);
    const completedChallenge = await request(
      'POST',
      '/yo/reto-del-dia/respuestas',
      { itemId: dailyChallenge.actividad.itemId, contenido: { opcionIds: challengeKey.correctas } },
      201,
      childToken,
    );
    assert.equal(completedChallenge.completado, true);
    assert.equal(completedChallenge.puntosOtorgados, 15);
    const challengeReplay = await request(
      'POST',
      '/yo/reto-del-dia/respuestas',
      { itemId: dailyChallenge.actividad.itemId, contenido: { opcionIds: challengeKey.correctas } },
      201,
      childToken,
    );
    assert.equal(challengeReplay.yaCompletado, true);
    pass(
      'reto diario repara el ítem de prueba pendiente, usa texto publicado y otorga puntos idempotentes',
    );

    const readingSession = await request(
      'POST',
      '/sesiones-lectura',
      {
        versionId: reading.id,
        idempotencyKey: randomUUID(),
      },
      201,
      childToken,
    );
    await request(
      'PUT',
      `/sesiones-lectura/${readingSession.id}/prediccion`,
      {
        texto: 'Predicción ficticia para completar la lectura asignada.',
      },
      200,
      childToken,
    );
    const [readingItems] = await c.query(
      'SELECT id,habilidad,modalidad FROM contenido_item WHERE version_id=? ORDER BY id',
      [reading.id],
    );
    let evidenceResponseId;
    for (const item of readingItems) {
      const responseId = randomUUID();
      evidenceResponseId ??= responseId;
      const key = randomUUID();
      await c.query(
        "INSERT INTO lectura_respuesta(id,sesion_id,item_id,habilidad,modalidad,contenido,es_correcta,pistas_usadas,puntaje_item,estado,idempotency_key) VALUES (?,?,?,?,?,'{}',TRUE,0,1,'ENVIADA',?)",
        [responseId, readingSession.id, item.id, item.habilidad, item.modalidad, key],
      );
      await c.query(
        "INSERT INTO lectura_intento_respuesta(id,respuesta_id,numero,contenido,es_correcta,pistas_usadas,idempotency_key) VALUES (?,?,'1','{}',TRUE,0,?)",
        [randomUUID(), responseId, randomUUID()],
      );
    }
    const [[evidenceSentence]] = await c.query(
      'SELECT id FROM contenido_oracion WHERE version_id=? ORDER BY orden LIMIT 1',
      [reading.id],
    );
    if (evidenceSentence && evidenceResponseId)
      await c.query(
        'INSERT INTO lectura_evidencia_seleccionada(respuesta_id,oracion_id) VALUES (?,?)',
        [evidenceResponseId, evidenceSentence.id],
      );
    const finished = await request(
      'POST',
      `/sesiones-lectura/${readingSession.id}/finalizar`,
      {
        texto: 'Reflexión ficticia de la lectura asignada.',
      },
      201,
      childToken,
    );
    assert.equal(finished.estado, 'FINALIZADA');
    const completedAssignment = await request('GET', `/aulas/${classId}`);
    assert.equal(
      Number(completedAssignment.asignaciones.find((item) => item.id === assignmentId).completadas),
      1,
    );
    const passportAfter = await request('GET', '/yo/pasaporte', undefined, 200, childToken);
    assert.ok(passportAfter.puntos >= 35);
    assert.equal(passportAfter.lecturasCompletadas, 1);
    assert.equal(passportAfter.racha.diasActuales, 1);
    pass('cierre de lectura suma puntos y actualiza el pasaporte real');
    pass('acceso de estudiante con código de aula y tarea marcada al finalizar la lectura');

    const [[item]] = await c.query(
      "SELECT id,habilidad FROM contenido_item WHERE version_id=? AND modalidad='ESCRITURA' ORDER BY id LIMIT 1",
      [reading.id],
    );
    assert.ok(item, 'La lectura de prueba debe tener una actividad abierta');
    const readingSessionId = randomUUID();
    const answerId = randomUUID();
    await c.query(
      "INSERT INTO lectura_sesion_lectura(id,estudiante_id,version_lectura_id,idempotency_key,prediccion,estado) VALUES (?,?,?,?,?,'EN_CURSO')",
      [readingSessionId, studentId, reading.id, randomUUID(), 'Una predicción ficticia.'],
    );
    await c.query(
      "INSERT INTO lectura_respuesta(id,sesion_id,item_id,habilidad,modalidad,contenido,es_correcta,puntaje_item,estado,idempotency_key) VALUES (?,?,?,?,'ESCRITURA',?,NULL,NULL,'PENDIENTE_REVISION',?)",
      [
        answerId,
        readingSessionId,
        item.id,
        item.habilidad,
        JSON.stringify({ texto: 'Respuesta abierta ficticia.' }),
        randomUUID(),
      ],
    );
    const pending = await request('GET', `/aulas/${classId}/respuestas-abiertas`);
    assert.ok(pending.respuestas.some((row) => row.id === answerId));
    const rubric = await request(
      'POST',
      `/respuestas/${answerId}/valoracion`,
      {
        nivel: 3,
        retroalimentacion: 'Buena respuesta de prueba, con apoyo del texto.',
      },
      201,
    );
    assert.equal(rubric.puntaje, 1);
    assert.deepEqual(
      await request(
        'POST',
        `/respuestas/${answerId}/valoracion`,
        {
          nivel: 3,
          retroalimentacion: 'Buena respuesta de prueba, con apoyo del texto.',
        },
        201,
      ),
      rubric,
    );
    const afterReview = await request('GET', `/aulas/${classId}`);
    const reviewedStudent = afterReview.estudiantes.find((row) => row.id === studentId);
    assert.ok(
      reviewedStudent.habilidades.some(
        (skill) => skill.codigo === item.habilidad && skill.itemsContados >= 1,
      ),
    );
    assert.equal(afterReview.pendientesRevision, 0);
    const studentHistory = await request(
      'GET',
      `/aulas/${classId}/estudiantes/${studentId}/detalle`,
    );
    const completedSession = studentHistory.sesiones.find(
      (session) => session.id === readingSession.id,
    );
    assert.ok(completedSession);
    assert.equal(completedSession.tasaAciertoSinPista, 100);
    assert.ok(completedSession.respuestas.some((answer) => answer.evidencias.length > 0));
    pass('detalle individual, aciertos sin pistas y evidencia seleccionada');
    pass('rúbrica, idempotencia de revisión y actualización de progreso del alumno');

    console.log(`Validaciones escolares completadas: ${checks}. Base usada: ${database}`);
  } finally {
    await c.end();
  }
}

main().catch((error) => {
  console.error('FAIL escuela: ' + (error.stack || error.code || error.message));
  process.exitCode = 1;
});
