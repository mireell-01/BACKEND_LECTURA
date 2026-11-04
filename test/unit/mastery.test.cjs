const test = require('node:test');
const assert = require('node:assert/strict');
const {
  nextMastery,
  skillProfile,
  SKILLS,
  practiceDifficulty,
} = require('../../dist/modules/progreso/domain/mastery');

test('RN-07: actualiza EMA con dificultad y descuento de pistas', () => {
  assert.equal(nextMastery(70, 0.75, 2), 71.5);
  assert.equal(nextMastery(0, 1, 2), 30);
  assert.equal(nextMastery(80, 0, 5), 56);
  assert.equal(nextMastery(100, 1, 5), 100);
});
test('maestría permanece entre cero y cien para todos los puntajes y dificultades permitidos', () => {
  for (let previous = 0; previous <= 100; previous++)
    for (const score of [0, 0.25, 0.5, 0.75, 1])
      for (let difficulty = 1; difficulty <= 5; difficulty++) {
        const value = nextMastery(previous, score, difficulty);
        assert.ok(value >= 0 && value <= 100);
      }
});
test('rechaza evidencias corruptas antes de persistir maestría', () => {
  for (const input of [
    [NaN, 1, 2],
    [101, 1, 2],
    [-1, 1, 2],
    [0, null, 2],
    [0, 1.1, 2],
    [0, 1, 0],
    [0, 1, 6],
    [0, 1, 1.5],
  ]) {
    assert.throws(() => nextMastery(...input));
  }
});
test('RN-08 y RN-54: cinco habilidades y umbral mínimo de cinco ítems', () => {
  assert.equal(SKILLS.length, 5);
  assert.equal(skillProfile('LIT', 100, 4).etiqueta, 'Aún descubriendo');
  assert.equal(skillProfile('LIT', 0, 4).aReforzar, false);
  assert.equal(skillProfile('LIT', 39.99, 5).aReforzar, true);
  for (const [value, level] of [
    [0, 'C'],
    [40, 'B'],
    [65, 'A'],
    [85, 'AD'],
  ]) {
    assert.equal(skillProfile('LIT', value, 5).nivel, level);
  }
  assert.equal(skillProfile('LIT', 40, 5).aReforzar, false);
  assert.deepEqual([0, 40, 65, 85].map(practiceDifficulty), [1, 2, 3, 4]);
});
