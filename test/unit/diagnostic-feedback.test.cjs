const test = require('node:test');
const assert = require('node:assert/strict');
const { diagnosticFeedback } = require('../../dist/modules/diagnostico/domain/diagnostic-feedback');

test('diagnóstico confirma un acierto y muestra la explicación modelada después de responder', () => {
  assert.equal(
    diagnosticFeedback(true, 'Elena puso cuatro semillas en cada vaso.'),
    '¡Muy bien! Respuesta correcta.\n\nElena puso cuatro semillas en cada vaso.',
  );
});

test('diagnóstico orienta tras un error sin avergonzar y conserva la explicación en reintentos', () => {
  assert.equal(
    diagnosticFeedback(false, 'Revisa la primera parte del texto.'),
    'Buen intento. Revisa la explicación y continúa aprendiendo.\n\nRevisa la primera parte del texto.',
  );
  assert.equal(
    diagnosticFeedback(false, ''),
    'Buen intento. Revisa la explicación y continúa aprendiendo.',
  );
});
