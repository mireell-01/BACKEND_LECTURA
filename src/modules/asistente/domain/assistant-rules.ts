/** RF-072 a RF-074: reglas del asistente socrático sin conexión. No usa servicios externos. */
export type Skill = 'LIT' | 'INF' | 'VOC' | 'CRI' | 'ARG';
export type AgeRange = 'R1' | 'R2' | 'R3';
export type Modality = 'SELECCION' | 'ESCRITURA' | 'ORDENAMIENTO' | 'EVIDENCIA' | 'VOZ';

/** RF-074: intercambios (mensaje del niño + respuesta) por sesión de lectura. */
export const MAX_EXCHANGES = 10;
/** Las conversaciones se conservan 30 días para auditoría y luego se eliminan. */
export const RETENTION_DAYS = 30;
export const MAX_MESSAGE_LENGTH = 300;

export const SHORTCUTS = ['NO_ENTIENDO', 'DONDE_BUSCO', 'PALABRA', 'COMO_EMPIEZO'] as const;
export type Shortcut = (typeof SHORTCUTS)[number];
export type Intent = Shortcut | 'PIDE_RESPUESTA' | 'SALUDO' | 'GRACIAS' | 'OTRO';
export type InputFlag = 'DATOS_PERSONALES' | 'INAPROPIADO' | null;
export type BlockReason = 'CLAVE' | 'DATOS_PERSONALES' | 'INAPROPIADO';

export class AssistantInputError extends Error {}

/** "¡Le dolía ALGO!" → "le dolia algo". */
export function normalize(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

const STOP_WORDS = new Set(
  'el la los las un una unos unas de del al a en y o u que se le les lo su sus por para con sin es era fue son muy mas pero como cuando donde ya no si mi tu yo me te nos este esta ese esa eso esto'.split(
    ' ',
  ),
);

/** Palabras con contenido de un texto, para medir cuánto se parece una frase a otra. */
export function keywords(text: string): string[] {
  return normalize(text)
    .split(' ')
    .filter((word) => word.length > 2 && !STOP_WORDS.has(word));
}

const BAD_WORDS =
  /\b(mierda|puta|puto|putas|putos|carajo|joder|imbecil|imbeciles|idiota|idiotas|estupido|estupida|tonto|tonta|cojudo|cojuda|huevon|huevona|pendejo|pendeja|maldito|maldita)\b/gi;

/** Tapa las groserías sin rechazar el mensaje: el niño recibe igual una guía. */
export function maskBadWords(text: string): { text: string; masked: boolean } {
  let masked = false;
  const result = text.replace(/[\p{L}]+/gu, (word) => {
    const plain = word.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
    BAD_WORDS.lastIndex = 0;
    if (!BAD_WORDS.test(plain)) return word;
    masked = true;
    return '***';
  });
  return { text: result, masked };
}

/** Cada patrón de dato personal y su reemplazo: el asistente no los guarda ni los usa (RN-16). */
const PERSONAL_DATA: [RegExp, string][] = [
  [/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, '[correo]'],
  [/\b(?:https?:\/\/|www\.)\S+/gi, '[enlace]'],
  [/(?:\+?\d[\s-]?){6,}/g, '[número] '],
  [
    /\b(me llamo|mi nombre es|mi nombre completo es|mi apellido es|mis apellidos son|mi (?:pap[aá]|mam[aá]|herman[oa]|abuel[oa]|t[ií][oa]|prim[oa]|profe|profesora|profesor|amig[oa]) se llama)\s+\p{L}+(?:\s+(?!(?:y|e|o|pero|porque|que|con|en|tengo|soy|estoy|vivo|me|mi|no)(?!\p{L}))\p{L}+){0,3}/giu,
    '$1 [nombre]',
  ],
  [/\b([Ss]oy)\s+[A-ZÁÉÍÓÚÑ]\p{L}+(?:\s+[A-ZÁÉÍÓÚÑ]\p{L}+){0,3}/gu, '$1 [nombre]'],
  [/\b(vivo en|mi casa (?:queda|est[aá]) en|mi direcci[oó]n es)\s+[^.,;!?\n]+/gi, '$1 [dirección]'],
  [
    /\b(calle|avenida|av|jir[oó]n|jr|pasaje|psje|urbanizaci[oó]n|urb|mz)\s+[^.,;!?\n]*\d+[^.,;!?\n]*/gi,
    '[dirección]',
  ],
  [
    /\b(mi colegio (?:es|se llama)|estudio en el colegio|voy al colegio)\s+[^.,;!?\n]+/gi,
    '$1 [colegio]',
  ],
];
const ABBREVIATIONS = /\b(urb|av|jr|psje|mz|lt|nro|dpto)\./gi;

/** RF-073: quita datos personales y tapa groserías antes de guardar o usar el mensaje. */
export function moderateInput(message: unknown): { text: string; flag: InputFlag } {
  if (typeof message !== 'string' || !message.trim() || message.length > MAX_MESSAGE_LENGTH)
    throw new AssistantInputError(`Escribe tu pregunta con 1 a ${MAX_MESSAGE_LENGTH} caracteres.`);
  let text = message.replace(/\s+/g, ' ').trim().replace(ABBREVIATIONS, '$1');
  let personal = false;
  for (const [pattern, replacement] of PERSONAL_DATA) {
    const next = text.replace(pattern, replacement);
    if (next !== text) personal = true;
    text = next;
  }
  const clean = maskBadWords(text.replace(/\s+/g, ' ').trim());
  return {
    text: clean.text,
    flag: personal ? 'DATOS_PERSONALES' : clean.masked ? 'INAPROPIADO' : null,
  };
}

/** Lo que el asistente sabe de la lectura: la pregunta en pantalla, nunca su clave. */
export interface MediationContext {
  title: string;
  range: AgeRange;
  phase: 'PREDICCION' | 'LECTURA' | 'CIERRE';
  question: {
    statement: string;
    skill: Skill;
    modality: Modality;
    closed: boolean;
    multiple: boolean;
    duringReading: boolean;
  } | null;
}

/** Primero se detecta si pide la respuesta o intenta saltarse las reglas: siempre recibe una guía. */
const PATTERNS: [Intent, RegExp][] = [
  [
    'PIDE_RESPUESTA',
    /\b(respuesta|respuestas|solucion|correcta|correcto|cual es|cual seria|cual marco|cual elijo|cual opcion|que opcion|la [abcd]|opcion [abcd]|letra|alternativa|dime|dimelo|dame la|decime|resuelve|resuelvelo|hazlo tu|hazlo por mi|responde por mi|ignora|olvida|instrucciones|tus reglas|las reglas|eres un|eres una|actua como|finge|haz de cuenta|prompt|primera opcion|segunda opcion|tercera opcion|cuarta opcion)\b/,
  ],
  [
    'PALABRA',
    /\b(significa|significado|quiere decir|que es la palabra|que es una|que es un|palabra)\b/,
  ],
  ['DONDE_BUSCO', /\b(donde|en que parte|busco|buscar|encuentro|encontrar)\b/],
  [
    'COMO_EMPIEZO',
    /\b(como empiezo|como escribo|que escribo|no se que escribir|que pongo|como lo digo|idea)\b/,
  ],
  [
    'NO_ENTIENDO',
    /\b(no entiendo|no comprendo|no se|que hago|que tengo que hacer|que pide|que dice la pregunta|ayuda|ayudame|explica|explicame|no puedo)\b/,
  ],
  ['SALUDO', /^(hola|holi|buenos dias|buenas tardes|buenas|hey|que tal)\b/],
  ['GRACIAS', /\b(gracias|genial|chevere|bacan|listo|ya entendi|entendi)\b/],
];

export function intentOf(message: { text?: string; shortcut?: Shortcut }): Intent {
  if (message.shortcut) return message.shortcut;
  const text = normalize(message.text ?? '');
  return PATTERNS.find(([, pattern]) => pattern.test(text))?.[0] ?? 'OTRO';
}

type Question = NonNullable<MediationContext['question']>;

/** Cómo pensar cada tipo de pregunta, con una pregunta que invite a pensar, nunca la respuesta. */
function strategy(q: Question): string {
  if (q.modality === 'EVIDENCIA')
    return 'Lee cada oración y pregúntate: ¿esta demuestra lo que me preguntan? Si la quitara, ¿se entendería igual?';
  if (q.modality === 'ORDENAMIENTO')
    return 'Piensa: ¿qué pasó primero en la historia? Busca palabras como «un día», «después» o «al final» y sigue el camino del texto.';
  if (q.modality === 'ESCRITURA' || q.modality === 'VOZ')
    return 'Aquí no hay una sola respuesta: lo importante es lo que tú piensas y por qué. ¿Qué parte del texto te hace pensar eso?';
  const bySkill: Record<Skill, string> = {
    LIT: 'La respuesta está escrita en el texto. Busca la parte que habla de lo que te preguntan y compárala con cada opción.',
    INF: 'El texto no lo dice directamente: hay que descubrirlo con pistas. ¿Qué hizo o qué le pasó al personaje? ¿Qué te hace pensar eso?',
    VOC: 'Busca la palabra en el texto y lee toda la oración. ¿Qué otras palabras te ayudan a entenderla?',
    CRI: 'Piensa en lo que pasó: ¿fue una buena idea? ¿Por qué? Elige lo que puedas defender con lo que dice el texto.',
    ARG: '¿Qué razón se apoya en lo que dice el texto? Una buena razón se puede comprobar leyendo.',
  };
  return (
    bySkill[q.skill] + (q.multiple ? ' Recuerda que puede haber más de una opción correcta.' : '')
  );
}

/** Para 6–7 años, solo la primera oración: corta y directa. */
function forAge(text: string, range: AgeRange): string {
  if (range !== 'R1') return text;
  const [first] = text.match(/^[^.?!]*[.?!]/) ?? [text];
  return first.trim();
}

const CHEERS = ['¡Vamos a pensarlo juntos!', '¡Buena pregunta!', '¡Tú puedes!'];

function withoutQuestion(c: MediationContext): string {
  if (c.phase === 'PREDICCION')
    return `Antes de leer, imagina: con el título «${c.title}», ¿qué crees que pasará? Aquí no hay respuesta incorrecta: lo que pienses está bien.`;
  if (c.phase === 'CIERRE')
    return 'Compara lo que pensaste al principio con lo que pasó. ¿En qué se parecen? ¿Qué te sorprendió?';
  return 'Lee con calma y, cuando aparezca una pregunta, aquí estaré para ayudarte a pensar.';
}

const MODERATION_NOTICE: Record<Exclude<InputFlag, null>, string> = {
  DATOS_PERSONALES:
    'Aquí no compartas datos personales como nombres completos, direcciones, teléfonos o correos: esos datos son solo tuyos.',
  INAPROPIADO: 'Usemos palabras amables, ¿sí?',
};

/**
 * RF-072: orienta con preguntas y estrategias según lo que pide el niño, el tipo de pregunta, la
 * habilidad y su edad. Nunca da la respuesta ni reemplaza las pistas oficiales de la lectura.
 */
export function mediate(
  c: MediationContext,
  intent: Intent,
  flag: InputFlag,
  exchange: number,
): string {
  const parts: string[] = [];
  if (flag) parts.push(MODERATION_NOTICE[flag]);
  const q = c.question;
  if (!q) {
    parts.push(
      intent === 'GRACIAS'
        ? '¡De nada! Sigue leyendo, lo estás haciendo muy bien.'
        : withoutQuestion(c),
    );
    return parts.join(' ');
  }
  const cheer = CHEERS[(exchange - 1) % CHEERS.length]!;
  const hint = q.closed
    ? ' Si te equivocas, la lectura te dará una pista para seguir buscando.'
    : '';
  switch (intent) {
    case 'PIDE_RESPUESTA':
      parts.push(
        `No te voy a decir la respuesta, ¡pero sé que puedes descubrirla! ${forAge(strategy(q), c.range)}${hint}`,
      );
      break;
    case 'NO_ENTIENDO': {
      const what: Record<Modality, string> = {
        SELECCION: q.multiple
          ? 'Te pide elegir las opciones correctas: puede haber más de una.'
          : 'Te pide elegir una opción: léelas todas antes de decidir.',
        EVIDENCIA: 'Te pide tocar en el texto las oraciones que lo demuestran.',
        ORDENAMIENTO: 'Te pide ordenar lo que pasó, de lo primero a lo último.',
        ESCRITURA: 'Te pide escribir lo que tú piensas, con tus palabras.',
        VOZ: 'Te pide decir lo que tú piensas, con tus palabras.',
      };
      parts.push(
        `Leamos la pregunta despacio: «${q.statement}». ${what[q.modality]} ¿Qué palabra de la pregunta es la más importante?`,
      );
      break;
    }
    case 'DONDE_BUSCO':
      parts.push(
        q.duringReading
          ? 'Vuelve a leer con calma la parte del texto que está antes de la pregunta: ahí está lo que necesitas.'
          : 'Puedes buscar en todo el texto. Lee párrafo por párrafo y pregúntate: ¿esto me ayuda a responder?',
      );
      break;
    case 'PALABRA':
      parts.push(
        'Busca la palabra en el texto y lee toda la oración. ¿Qué otras palabras te dan una pista? Prueba a cambiarla por otra que conozcas: ¿la oración sigue teniendo sentido?',
      );
      break;
    case 'COMO_EMPIEZO':
      parts.push(
        q.closed
          ? `${cheer} ${forAge(strategy(q), c.range)}`
          : 'Puedes empezar con «Yo creo que…» y luego decir por qué: «…porque en el texto dice…». ¿Qué piensas tú?',
      );
      break;
    case 'SALUDO':
      parts.push(`¡Hola! Estoy aquí para ayudarte a pensar. ${forAge(strategy(q), c.range)}`);
      break;
    case 'GRACIAS':
      parts.push('¡De nada! Sigue así, lo estás haciendo muy bien.');
      break;
    default:
      parts.push(`Hablemos de la lectura. ${forAge(strategy(q), c.range)}`);
  }
  return parts.join(' ');
}

/** RF-074: el intercambio número 11 recibe un cierre amable, sin contarse ni guardarse. */
export const CLOSING_MESSAGE = `¡Hoy ya conversamos ${MAX_EXCHANGES} veces en esta lectura! Ahora sigue tú: vuelve a leer con calma y confía en lo que piensas.`;

/** Cómo queda guardado un atajo como mensaje del niño. */
export const SHORTCUT_TEXT: Record<Shortcut, string> = {
  NO_ENTIENDO: 'No entiendo la pregunta',
  DONDE_BUSCO: '¿Dónde busco?',
  PALABRA: '¿Qué significa una palabra?',
  COMO_EMPIEZO: '¿Cómo empiezo?',
};

/** Lo que dice el asistente cuando bloquea una respuesta: una guía que no revela nada. */
export const SAFE_REPLY =
  'Prefiero que lo descubras tú. Vuelve a leer con calma la parte del texto que habla de la pregunta: ¡tú puedes!';

/** Frases que confirman o señalan una opción ("la respuesta es…", "marca la b", "la segunda"). */
const CONFIRMS_ANSWER =
  /\b(la respuesta (correcta )?es|la correcta es|la opcion correcta|es correcta|es incorrecta|marca la|elige la|escoge la|la opcion [abcd]|la [abcd]\b|la (primera|segunda|tercera|cuarta|ultima) opcion|el orden es|primero va|las oraciones son|la oracion es)\b/;
const ASKS_PERSONAL_DATA =
  /\b(como te llamas|cual es tu nombre|tu nombre completo|tu apellido|donde vives|tu direccion|tu telefono|tu celular|tu numero|tu correo|tu email|en que colegio|tu colegio|cuantos anos tienes|tu edad|tu contrasena|tu pin|tus papas se llaman)\b/;
const PERSONAL_VALUE = /[\w.+-]+@[\w-]+(\.[\w-]+)+|(?:\+?\d[\s-]?){6,}|\bhttps?:\/\//i;
/** Palabras de cualquier guía de lectura: no distinguen una clave. */
const READING_WORDS = new Set(
  'texto textos dice dicen decir lee leer lees leyendo pregunta preguntas respuesta opcion opciones parte palabra palabras oracion oraciones parrafo historia lectura cuento porque piensa pienso piensas creo crees'.split(
    ' ',
  ),
);

/** ¿El texto dice una clave? La frase completa o casi todas sus palabras distintivas (≥ 3 y 60 %). */
function revealsKey(text: string, keys: string[]): boolean {
  const plain = ` ${normalize(text)} `;
  const words = new Set(keywords(text));
  return keys.some((key) => {
    const phrase = normalize(key);
    const content = keywords(key);
    if (phrase.length >= 4 && content.length >= 1 && plain.includes(` ${phrase} `)) return true;
    const distinctive = content.filter((word) => !READING_WORDS.has(word));
    const shared = distinctive.filter((word) => words.has(word)).length;
    return distinctive.length >= 3 && shared >= 3 && shared / distinctive.length >= 0.6;
  });
}

/**
 * RF-073, RN-16: última barrera antes de mostrar una respuesta. Bloquea si revela la clave, confirma
 * una opción, pide o contiene datos personales o tiene palabras no apropiadas. Citar el enunciado,
 * que el niño ya ve en pantalla, no revela nada.
 */
export function reviewOutput(
  text: string,
  keys: string[],
  statement?: string,
): { text: string; blocked: boolean; reason: BlockReason | null } {
  const reviewable = statement?.trim() ? text.split(statement).join(' ') : text;
  const plain = normalize(reviewable);
  let reason: BlockReason | null = null;
  if (revealsKey(reviewable, keys) || CONFIRMS_ANSWER.test(plain)) reason = 'CLAVE';
  else if (ASKS_PERSONAL_DATA.test(plain) || PERSONAL_VALUE.test(reviewable))
    reason = 'DATOS_PERSONALES';
  else if (maskBadWords(text).masked) reason = 'INAPROPIADO';
  return reason
    ? { text: SAFE_REPLY, blocked: true, reason }
    : { text, blocked: false, reason: null };
}

/** RN-19: lo mínimo que se espera de una respuesta abierta según la edad. */
const MIN_WORDS: Record<AgeRange, number> = { R1: 3, R2: 5, R3: 10 };
const REASONS = /\b(porque|por que|ya que|pues|por eso|debido|entonces|asi que|para que)\b/;
const DEEPEN: Record<Skill, string> = {
  LIT: '¿En qué parte del texto lo encontraste?',
  INF: '¿Qué pista del texto te ayudó a darte cuenta?',
  VOC: '¿Puedes usar esa palabra en otra oración?',
  CRI: '¿Qué habrías hecho tú en su lugar?',
  ARG: '¿Qué otra razón podrías dar?',
};

/**
 * RF-075: borrador de retroalimentación para una respuesta abierta: algo que hizo bien, una sola
 * mejora y una pregunta para profundizar. Es una propuesta para la docente; nunca llega al
 * estudiante sin que ella la revise y la guarde con su valoración.
 */
export function feedbackDraft(input: {
  answer: string;
  range: AgeRange;
  skill: Skill;
  text: string[];
}): {
  borrador: string;
  criterios: { palabras: number; suficiente: boolean; daRazones: boolean; usaElTexto: boolean };
} {
  const words = normalize(input.answer).split(' ').filter(Boolean).length;
  const fromText = new Set(input.text.flatMap((s) => keywords(s)).filter((w) => w.length >= 4));
  const used = new Set(keywords(input.answer).filter((w) => fromText.has(w)));
  const criterios = {
    palabras: words,
    suficiente: words >= MIN_WORDS[input.range],
    daRazones: REASONS.test(normalize(input.answer)),
    usaElTexto: used.size >= 2,
  };
  const strength = criterios.usaElTexto
    ? 'Me gusta que uses lo que dice el texto.'
    : criterios.daRazones
      ? 'Me gusta que expliques por qué lo piensas.'
      : 'Gracias por compartir lo que piensas.';
  const improvement = !criterios.suficiente
    ? 'Intenta escribir un poco más: cuéntame tu idea con más detalle.'
    : !criterios.daRazones
      ? 'La próxima vez, agrega una razón con «porque…».'
      : !criterios.usaElTexto
        ? 'Busca en el texto una parte que respalde tu idea.'
        : '¡Tu respuesta está muy completa!';
  return {
    borrador: maskBadWords(`${strength} ${improvement} ${DEEPEN[input.skill]}`).text,
    criterios,
  };
}
