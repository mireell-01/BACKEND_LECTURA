/** Avatares que el estudiante puede elegir; la app muestra cada código con su propio dibujo. */
export const STUDENT_AVATARS = [
  'BUHO',
  'ZORRO',
  'CONEJO',
  'OSO',
  'GATO',
  'COLIBRI',
  'DRAGON',
  'ROBOT',
  'UNICORNIO',
  'LEON',
  'PANDA',
  'TORTUGA',
] as const;
export type StudentAvatar = (typeof STUDENT_AVATARS)[number];
