const test = require('node:test');
const assert = require('node:assert/strict');
const {
  advanceStreak,
  readerLevel,
  visibleStreak,
} = require('../../dist/modules/gamificacion/domain/gamification-policy');

test('RF-057: el nivel usa el umbral triangular de puntos', () => {
  assert.equal(readerLevel(0), 0);
  assert.equal(readerLevel(99), 0);
  assert.equal(readerLevel(100), 1);
  assert.equal(readerLevel(299), 1);
  assert.equal(readerLevel(300), 2);
});

test('RF-061: un día consecutivo extiende la racha y el mismo día no la duplica', () => {
  const initial = { days: 2, best: 4, lastDate: '2026-11-01', jokerWeek: null };
  assert.deepEqual(advanceStreak(initial, '2026-11-02'), {
    days: 3,
    best: 4,
    lastDate: '2026-11-02',
    jokerWeek: null,
    changed: true,
    usedJoker: false,
  });
  assert.equal(advanceStreak(initial, '2026-11-01').days, 2);
  assert.equal(advanceStreak(initial, '2026-11-01').changed, false);
});

test('RF-061: el comodín cubre un día omitido una vez por semana', () => {
  const available = { days: 4, best: 4, lastDate: '2026-10-30', jokerWeek: null };
  const used = advanceStreak(available, '2026-11-01');
  assert.equal(used.days, 5);
  assert.equal(used.usedJoker, true);
  assert.equal(used.jokerWeek, '2026-10-26');

  const spent = { ...available, jokerWeek: '2026-10-26' };
  assert.equal(advanceStreak(spent, '2026-11-01').days, 1);
  assert.equal(visibleStreak(available, '2026-11-01'), 4);
  assert.equal(visibleStreak(spent, '2026-11-01'), 0);
});
