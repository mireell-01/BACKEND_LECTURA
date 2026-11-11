const test = require('node:test');
const assert = require('node:assert/strict');
const {
  classCode,
  CLASS_CODE_ALPHABET,
  parseCsvRecords,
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

test('CSV handles BOM, CRLF, quoted commas, escaped quotes, and a blank avatar', () => {
  assert.deepEqual(
    parseCsvRecords(
      '\uFEFFalias,anioNacimiento,mesNacimiento,avatarCodigo\r\n"Luna, Sol",2018,4,BUHO\r\n"Mateo ""M""",2017,9,\r\n',
    ),
    [
      ['alias', 'anioNacimiento', 'mesNacimiento', 'avatarCodigo'],
      ['Luna, Sol', '2018', '4', 'BUHO'],
      ['Mateo "M"', '2017', '9', ''],
    ],
  );
});

test('CSV rejects unclosed quotes, misplaced quotes, and text after a quoted cell', () => {
  for (const input of ['alias\n"unclosed', 'alias\nLuna"Sol', 'alias\n"Luna"x'])
    assert.throws(() => parseCsvRecords(input));
});

test('CSV enforces the input size limit', () => {
  assert.throws(() => parseCsvRecords('x'.repeat(100001)));
});
