const fs = require('node:fs');
const path = require('node:path');
const { stories, revision, validateContent } = require('./fixtures/expo-reading-content.cjs');
const totals = validateContent();
const lines = [
  '# Preguntas de demostración y fundamento',
  '',
  `Revisión de coherencia textual: ${revision}. ${totals.diagnosticQuestions} preguntas en ${totals.stories} cuentos.`,
  '',
  'Material para la exposición de LectoAventura. No constituye una evaluación pedagógica validada. Las explicaciones permiten comprobar la relación de cada pregunta con el cuento; las claves se quedan en el servidor y en esta guía de revisión.',
  '',
  'R1 tiene dos preguntas por habilidad. Cada cuento R2 y R3 tiene tres por habilidad. El diagnóstico elige 10 preguntas R1 o 15 R2/R3. LIT: información explícita; INF: inferencias; VOC: vocabulario; CRI: valoración crítica; ARG: razones y evidencias.',
  '',
];
for (const story of stories) {
  lines.push(`## ${story.title} (${story.range})`, '', '### Texto', '');
  const paragraphs = new Map();
  for (const [paragraph, text] of story.lines)
    paragraphs.set(paragraph, [...(paragraphs.get(paragraph) || []), text]);
  for (const [paragraph, texts] of paragraphs)
    lines.push(`**Párrafo ${paragraph}.** ${texts.join(' ')}`, '');
  lines.push('### Preguntas', '');
  for (const [index, item] of story.questions.entries()) {
    const paragraphs = [...new Set(item.evidence.map((n) => story.lines[n - 1][0]))].join(', ');
    lines.push(
      `**${index + 1}. ${item.skill} — ${item.question}**`,
      '',
      `Respuesta: ${item.options[item.correct[0]]}.`,
      '',
      `Fundamento (párrafos ${paragraphs}): ${item.explanation}`,
      '',
    );
  }
}
fs.writeFileSync(path.join(__dirname, '../docs/BANCO_DEMO_PREGUNTAS.md'), lines.join('\n'));
console.log('Guía generada: docs/BANCO_DEMO_PREGUNTAS.md');
