export const CLASS_CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export function classCode(bytes: number[]): string {
  if (
    bytes.length !== 6 ||
    bytes.some((n) => !Number.isInteger(n) || n < 0 || n >= CLASS_CODE_ALPHABET.length)
  )
    throw new Error('Código inválido.');
  return bytes.map((n) => CLASS_CODE_ALPHABET[n]).join('');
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
