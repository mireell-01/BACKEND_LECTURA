const { test } = require('node:test');
const assert = require('node:assert/strict');
const {
  evaluateAnswer,
  childText,
  responseClosed,
  score,
} = require('../../dist/modules/lectura/domain/reading-rules');
const evaluate = (mode, input, key = {}, defend = false, range = 'R2') =>
  evaluateAnswer(
    mode,
    input,
    key,
    ['a', 'b', 'c'],
    ['s1', 's2', 's3', 's4'],
    ['s1'],
    defend,
    range,
  );
test('RF-040 selección múltiple exige todas las correctas y ninguna extra', () => {
  const key = { multiple: true, correctas: ['a', 'b'] };
  assert.equal(evaluate('SELECCION', { opcionIds: ['b', 'a'] }, key).correct, true);
  assert.equal(evaluate('SELECCION', { opcionIds: ['a'] }, key).correct, false);
  assert.equal(evaluate('SELECCION', { opcionIds: ['a', 'b', 'c'] }, key).correct, false);
});
test('RF-040 rechaza opciones ajenas, duplicadas y selección múltiple no permitida', () => {
  for (const opcionIds of [['other'], ['a', 'a'], ['a', 'b']])
    assert.throws(() => evaluate('SELECCION', { opcionIds }, { correctas: ['a'] }));
});
test('RF-041 escritura abierta queda sin calificación automática', () =>
  assert.equal(
    evaluate('ESCRITURA', { texto: 'Pienso que ayudaron porque trabajaron juntos.' }).correct,
    null,
  ));
test('RF-041 límites y filtro local respetuoso', () => {
  assert.equal(childText(' x '), 'x');
  assert.equal(childText('a'.repeat(500)).length, 500);
  for (const text of ['', ' ', 'a'.repeat(501), 'IMBÉCIL']) assert.throws(() => childText(text));
});
test('RF-042 ordenamiento exige todas las opciones y orden exacto', () => {
  assert.equal(
    evaluate('ORDENAMIENTO', { opcionIds: ['b', 'a', 'c'] }, { orden: ['b', 'a', 'c'] }).correct,
    true,
  );
  assert.equal(
    evaluate('ORDENAMIENTO', { opcionIds: ['a', 'b', 'c'] }, { orden: ['b', 'a', 'c'] }).correct,
    false,
  );
  assert.throws(() => evaluate('ORDENAMIENTO', { opcionIds: ['a'] }, { orden: ['a'] }));
});
test('RF-043 evidencia admite una pertinente y a lo sumo una ajena', () => {
  assert.equal(evaluate('EVIDENCIA', { oracionIds: ['s1', 's2'] }).correct, true);
  assert.equal(evaluate('EVIDENCIA', { oracionIds: ['s1', 's2', 's3'] }).correct, false);
  assert.equal(evaluate('EVIDENCIA', { oracionIds: ['s2'] }).correct, false);
  assert.throws(() => evaluate('EVIDENCIA', { oracionIds: ['other'] }));
});
test('RF-044 justificación no se puede omitir en R2/R3', () => {
  assert.throws(() => evaluate('SELECCION', { opcionIds: ['a'] }, { correctas: ['a'] }, true));
  assert.equal(
    evaluate(
      'SELECCION',
      { opcionIds: ['a'], justificacion: 'Porque el cuento lo muestra.' },
      { correctas: ['a'] },
      true,
    ).content.justificacion,
    'Porque el cuento lo muestra.',
  );
});
test('RF-044 R1 valida justificación seleccionada en el servidor', () => {
  const key = {
    correctas: ['a'],
    justificaciones: [
      { id: 'j1', texto: 'Según el texto' },
      { id: 'j2', texto: 'Porque sí' },
    ],
    justificacionCorrecta: 'j1',
  };
  assert.throws(() => evaluate('SELECCION', { opcionIds: ['a'] }, key, true, 'R1'));
  assert.equal(
    evaluate('SELECCION', { opcionIds: ['a'], justificacionOpcionId: 'j2' }, key, true, 'R1')
      .correct,
    false,
  );
  assert.equal(
    evaluate('SELECCION', { opcionIds: ['a'], justificacionOpcionId: 'j1' }, key, true, 'R1')
      .correct,
    true,
  );
});
test('RF-045 tres pistas y explicación tras el cuarto error', () => {
  for (const n of [1, 2, 3]) assert.equal(responseClosed(false, n), false);
  assert.equal(responseClosed(false, 4), true);
  assert.equal(responseClosed(true, 1), true);
  assert.equal(responseClosed(null, 1), true);
  assert.equal(score(true, 1), 0.75);
  assert.equal(score(true, 3), 0.25);
  assert.equal(score(null, 0), null);
});
