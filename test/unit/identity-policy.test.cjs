const { test } = require('node:test');
const assert = require('node:assert/strict');
const {
  normalizeEmail,
  validatePassword,
  validatePin,
  validateBirth,
} = require('../../dist/modules/iam/domain/services/identity-policy');

test('Normaliza correo y rechaza formatos inválidos', () => {
  assert.equal(normalizeEmail('  FAMILIA@Example.com '), 'familia@example.com');
  assert.throws(() => normalizeEmail('correo-invalido'));
});
test('Rechaza contraseñas débiles y acepta una frase larga', () => {
  for (const password of ['corta', '1234567890', 'password123'])
    assert.throws(() => validatePassword(password));
  assert.doesNotThrow(() => validatePassword('Una frase distinta 2026!'));
});
test('PIN bloquea secuencias, repetidos y nacimiento', () => {
  for (const pin of ['0000', '9999', '1234', '4321', '2018', '123'])
    assert.throws(() => validatePin(pin, 2018));
  assert.doesNotThrow(() => validatePin('5826', 2018));
});
test('Edad respeta límites por mes sin almacenar la fecha completa', () => {
  const now = new Date('2026-10-07T12:00:00Z');
  assert.doesNotThrow(() => validateBirth(2021, 10, now));
  assert.doesNotThrow(() => validateBirth(2012, 11, now));
  assert.throws(() => validateBirth(2021, 11, now));
  assert.throws(() => validateBirth(2012, 10, now));
  assert.throws(() => validateBirth(2018, 13, now));
});
