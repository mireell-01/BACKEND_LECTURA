export class ReadingInputError extends Error {}

export interface AnswerContent {
  opcionIds?: string[];
  oracionIds?: string[];
  texto?: string;
  justificacion?: string;
  justificacionOpcionId?: string;
}
export interface AnswerKey {
  parrafoPista?: number;
  correctas?: string[];
  orden?: string[];
  multiple?: boolean;
  justificaciones?: { id: string; texto: string }[];
  justificacionCorrecta?: string;
}

/** Barrera literal editorial; no reemplaza la revisión pedagógica de las pistas. */
export function hintsRevealAnswer(hints: string[], answers: string[]): boolean {
  const normalize = (s: string) =>
    s
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^\p{L}\p{N}]+/gu, ' ')
      .trim();
  return hints.some((hint) =>
    answers.some((answer) => {
      const text = normalize(answer);
      return text.length > 0 && ` ${normalize(hint)} `.includes(` ${text} `);
    }),
  );
}
export const isUuid = (value: unknown): value is string =>
  typeof value === 'string' && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value);

/** RF-041: filtro local básico, sin enviar texto infantil a servicios externos. */
export function childText(value: unknown): string {
  if (typeof value !== 'string' || !value.trim() || value.length > 500)
    throw new ReadingInputError('Escribe una respuesta de 1 a 500 caracteres.');
  const normalized = value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
  if (/\b(mierda|puta|puto|carajo|joder|imbecil)\b/.test(normalized))
    throw new ReadingInputError('Revisa tus palabras y expresa tu idea con respeto.');
  return value.trim();
}
function ids(value: unknown, allowed: string[], required = true): string[] {
  if (
    !Array.isArray(value) ||
    (required && !value.length) ||
    value.length > 400 ||
    value.some((x) => typeof x !== 'string' || !allowed.includes(x)) ||
    new Set(value).size !== value.length
  )
    throw new ReadingInputError('La selección no pertenece a esta actividad.');
  return value as string[];
}

/** RF-040..044. La clave permanece exclusivamente en el servidor. */
export function evaluateAnswer(
  modality: string,
  input: AnswerContent,
  key: AnswerKey,
  options: string[],
  sentences: string[],
  evidence: string[],
  defend: boolean,
  range: string,
): { content: AnswerContent; correct: boolean | null } {
  const content: AnswerContent = {};
  let correct: boolean | null;
  switch (modality) {
    case 'ESCRITURA':
      content.texto = childText(input.texto);
      correct = null;
      break;
    case 'SELECCION': {
      content.opcionIds = ids(input.opcionIds, options).sort();
      if (!key.multiple && content.opcionIds.length !== 1)
        throw new ReadingInputError('Elige una opción.');
      correct =
        content.opcionIds.length === key.correctas?.length &&
        content.opcionIds.every((x) => key.correctas!.includes(x));
      break;
    }
    case 'ORDENAMIENTO': {
      content.opcionIds = ids(input.opcionIds, options);
      if (content.opcionIds.length !== options.length)
        throw new ReadingInputError('Ordena todos los pasos.');
      correct =
        content.opcionIds.length === key.orden?.length &&
        content.opcionIds.every((x, i) => key.orden![i] === x);
      break;
    }
    case 'EVIDENCIA': {
      content.oracionIds = ids(input.oracionIds, sentences).sort();
      correct =
        content.oracionIds.some((x) => evidence.includes(x)) &&
        content.oracionIds.filter((x) => !evidence.includes(x)).length <= 1;
      break;
    }
    default:
      throw new ReadingInputError('Esta modalidad aún no está disponible.');
  }
  if (defend) {
    if (range === 'R1') {
      if (!key.justificaciones?.some((x) => x.id === input.justificacionOpcionId))
        throw new ReadingInputError('Elige también por qué piensas eso.');
      content.justificacionOpcionId = input.justificacionOpcionId;
      if (correct !== null)
        correct = correct && input.justificacionOpcionId === key.justificacionCorrecta;
    } else content.justificacion = childText(input.justificacion);
  }
  return { content, correct };
}
export function responseClosed(correct: boolean | null, attempts: number): boolean {
  return attempts > 0 && (correct === null || correct || attempts >= 4);
}
export function score(correct: boolean | null, hints: number): number | null {
  return correct === null ? null : correct ? Math.max(0.25, 1 - hints * 0.25) : 0;
}
