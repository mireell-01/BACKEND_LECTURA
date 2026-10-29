const { test } = require('node:test');
const assert = require('node:assert/strict');
const { segmentStory } = require('../../dist/modules/contenido/domain/story-segmentation');
const { hintsRevealAnswer } = require('../../dist/modules/lectura/domain/reading-rules');

test('RF-039/043 separa oraciones españolas y conserva párrafo, puntuación y orden global', () => {
  assert.deepEqual(
    segmentStory(['Luna miró el río. ¿Dónde estaba el puente? ¡Allí!', 'Tomó aire. Avanzó.']),
    [
      { orden: 1, parrafo: 1, texto: 'Luna miró el río.' },
      { orden: 2, parrafo: 1, texto: '¿Dónde estaba el puente?' },
      { orden: 3, parrafo: 1, texto: '¡Allí!' },
      { orden: 4, parrafo: 2, texto: 'Tomó aire.' },
      { orden: 5, parrafo: 2, texto: 'Avanzó.' },
    ],
  );
});
test('segmentación conserva tratamientos, decimales y párrafo sin punto final', () => {
  assert.deepEqual(
    segmentStory(['La Dra. Ana midió 1.5 metros. Luego sonrió.', 'Fin']).map((s) => s.texto),
    ['La Dra. Ana midió 1.5 metros.', 'Luego sonrió.', 'Fin'],
  );
});
test('rechaza más de 400 oraciones antes de escribir el borrador', () => {
  assert.throws(() => segmentStory(['Hola. '.repeat(401)]), RangeError);
});
test('RF-045 detecta respuestas literales aun con tildes o puntuación y admite orientación', () => {
  assert.equal(hintsRevealAnswer(['La respuesta es: UNA SEMILLA.'], ['Una semilla']), true);
  assert.equal(hintsRevealAnswer(['Era el RIO.'], ['río']), true);
  assert.equal(hintsRevealAnswer(['Busca lo que guardó Luna.'], ['Una semilla']), false);
  assert.equal(hintsRevealAnswer(['Piensa en la pala.'], ['ala']), false);
});
