const test = require('node:test');
const assert = require('node:assert/strict');
const {
  initialWorld,
  worldRequirementsMet,
  worldComplete,
} = require('../../dist/modules/aventura/domain/adventure-policy');

test('RF-033: solo inicia en el segundo mundo con LIT y VOC en 65 o más', () => {
  assert.equal(initialWorld({ LIT: 65, VOC: 65 }), 2);
  assert.equal(initialWorld({ LIT: 65, VOC: 64.99 }), 1);
  assert.equal(initialWorld({ LIT: 100 }), 1);
});

test('RF-031: un mundo requiere maestría foco y tres misiones completadas', () => {
  const focus = ['LIT', 'VOC'];
  const mastery = { LIT: 65, VOC: 80 };
  assert.equal(worldRequirementsMet(focus, mastery, 2), false);
  assert.equal(worldRequirementsMet(focus, mastery, 3), true);
  assert.equal(worldRequirementsMet(focus, { LIT: 65, VOC: 64.99 }, 3), false);
});

test('un mundo se completa solo al terminar todas sus misiones', () => {
  assert.equal(worldComplete(4, 5), false);
  assert.equal(worldComplete(5, 5), true);
  assert.equal(worldComplete(0, 0), false);
});
