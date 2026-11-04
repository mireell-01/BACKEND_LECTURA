const test = require('node:test');
const assert = require('node:assert/strict');
const {
  classCode,
  CLASS_CODE_ALPHABET,
  rubricScore,
} = require('../../dist/modules/escuela/domain/school-policy');

test('código de aula usa seis caracteres del alfabeto sin símbolos ambiguos', () => {
  assert.equal(classCode([0, 1, 2, 3, 4, 5]), 'ABCDEF');
  assert.equal(classCode([CLASS_CODE_ALPHABET.length - 1, 0, 1, 2, 3, 4]).length, 6);
  for (const input of [[], [0, 1, 2, 3, 4], [0, 1, 2, 3, 4, 99], [0, 1, 2, 3, 4, 1.5]])
    assert.throws(() => classCode(input));
});

test('rúbrica docente traduce los tres niveles a puntajes normalizados', () => {
  assert.deepEqual([1, 2, 3].map(rubricScore), [0, 0.5, 1]);
  for (const level of [0, 4, 1.5, NaN]) assert.throws(() => rubricScore(level));
});
