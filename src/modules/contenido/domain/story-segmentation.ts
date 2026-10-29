export interface StorySentence {
  orden: number;
  parrafo: number;
  texto: string;
}

/** Solo se usa al crear borradores; jamás resegmenta versiones existentes. */
export function segmentStory(paragraphs: string[]): StorySentence[] {
  const segmenter = new Intl.Segmenter('es', { granularity: 'sentence' });
  const sentences: StorySentence[] = [];
  for (const [index, paragraph] of paragraphs.entries()) {
    let pending = '';
    for (const part of segmenter.segment(paragraph.trim())) {
      pending += part.segment;
      // ICU separa algunos tratamientos abreviados antes de un nombre propio.
      if (/\b(?:Sr|Sra|Srta|Dr|Dra|Prof|Profa|Ud|Uds)\.\s*$/iu.test(pending)) continue;
      sentences.push({ orden: sentences.length + 1, parrafo: index + 1, texto: pending.trim() });
      pending = '';
    }
    if (pending.trim())
      sentences.push({ orden: sentences.length + 1, parrafo: index + 1, texto: pending.trim() });
  }
  if (!sentences.length || sentences.length > 400)
    throw new RangeError('El cuento debe tener entre 1 y 400 oraciones.');
  return sentences;
}
