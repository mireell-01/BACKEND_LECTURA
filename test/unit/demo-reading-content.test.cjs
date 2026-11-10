const { test } = require('node:test');
const assert = require('node:assert/strict');
const {
  stories,
  activities,
  validateContent,
} = require('../../scripts/fixtures/expo-reading-content.cjs');
const { evaluateAnswer } = require('../../dist/modules/lectura/domain/reading-rules.js');

test('el banco de exposición tiene cobertura por edad y evidencia dentro del mismo cuento', () => {
  assert.deepEqual(validateContent(), { stories: 4, diagnosticQuestions: 55 });
  // La versión abreviada no hereda detalles (ventana, aceite, frasco) que no están en su texto.
  const shortStory = stories.find((s) => s.title.endsWith('la colina iluminada'));
  assert.ok(shortStory.questions.find((q) => q.question.includes('no se puede asegurar')));
  assert.ok(
    activities(shortStory)
      .find((a) => a.modality === 'EVIDENCIA')
      .evidence.includes(6),
  );
});

test('todas las claves del banco corrigen la respuesta y rechazan cada distractor', () => {
  const positions = new Set();
  for (const story of stories)
    for (const item of activities(story).filter((a) => a.diagnostic)) {
      const ids = item.options.map((_, i) => `opcion-${i}`);
      const key = { correctas: item.correct.map((i) => ids[i]), multiple: false };
      positions.add(item.correct[0]);
      assert.equal(
        evaluateAnswer(
          'SELECCION',
          { opcionIds: key.correctas },
          key,
          ids,
          [],
          [],
          false,
          story.range,
        ).correct,
        true,
      );
      for (const id of ids.filter((id) => !key.correctas.includes(id)))
        assert.equal(
          evaluateAnswer('SELECCION', { opcionIds: [id] }, key, ids, [], [], false, story.range)
            .correct,
          false,
        );
    }
  assert.equal(
    positions.size,
    3,
    'La respuesta correcta no debe ocupar siempre la misma posición.',
  );
});
