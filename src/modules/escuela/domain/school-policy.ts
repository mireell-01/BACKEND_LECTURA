export const CLASS_CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export function classCode(bytes: number[]): string {
  if (
    bytes.length !== 6 ||
    bytes.some((n) => !Number.isInteger(n) || n < 0 || n >= CLASS_CODE_ALPHABET.length)
  )
    throw new Error('Código inválido.');
  return bytes.map((n) => CLASS_CODE_ALPHABET[n]).join('');
}

export function parseCsvRecords(input: string): string[][] {
  if (input.length > 100000) throw new Error('El archivo supera el tamaño permitido.');
  const value = input.replace(/^\uFEFF/, '');
  const records: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  let quoteClosed = false;
  const finishField = () => {
    row.push(field);
    field = '';
    quoteClosed = false;
  };
  const finishRecord = () => {
    finishField();
    if (row.some((cell) => cell.trim() !== '')) records.push(row);
    row = [];
  };

  for (let index = 0; index < value.length; index++) {
    const char = value[index]!;
    if (quoted) {
      if (char === '"' && value[index + 1] === '"') {
        field += '"';
        index++;
      } else if (char === '"') {
        quoted = false;
        quoteClosed = true;
      } else {
        field += char;
      }
      continue;
    }
    if (char === ',') {
      finishField();
    } else if (char === '\r' || char === '\n') {
      if (char === '\r' && value[index + 1] === '\n') index++;
      finishRecord();
    } else if (char === '"') {
      if (field.length !== 0 || quoteClosed)
        throw new Error('Hay comillas en una posición no válida.');
      quoted = true;
    } else if (quoteClosed && char !== ' ' && char !== '\t') {
      throw new Error('Hay texto después de cerrar una celda entre comillas.');
    } else if (!quoteClosed) {
      field += char;
    }
  }
  if (quoted) throw new Error('Hay una comilla sin cerrar.');
  if (field.length > 0 || row.length > 0 || quoteClosed) finishRecord();
  return records;
}

export function rubricScore(level: number): number {
  if (!Number.isInteger(level) || level < 1 || level > 3)
    throw new Error('Nivel de rúbrica inválido.');
  return (level - 1) / 2;
}
export const RUBRIC = [
  {
    nivel: 1,
    nombre: 'Necesita apoyo',
    descripcion: 'La idea necesita relacionarse con la pregunta y con el texto.',
  },
  {
    nivel: 2,
    nombre: 'En proceso',
    descripcion: 'La idea responde a la pregunta, pero necesita razones o evidencias más claras.',
  },
  {
    nivel: 3,
    nombre: 'Logrado',
    descripcion: 'La idea responde a la pregunta y se sostiene con razones o evidencias del texto.',
  },
];
