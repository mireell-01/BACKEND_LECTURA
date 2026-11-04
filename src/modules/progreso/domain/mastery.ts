export const SKILLS = ['LIT', 'INF', 'VOC', 'CRI', 'ARG'] as const;
export type Skill = (typeof SKILLS)[number];
export const SKILL_NAMES: Record<Skill, string> = {
  LIT: 'Encuentro información',
  INF: 'Descubro pistas e ideas',
  VOC: 'Comprendo palabras',
  CRI: 'Pienso y doy mi opinión',
  ARG: 'Explico mis razones',
};

/** RN-07: EMA desde cero; la dificultad pondera el puntaje antes de acotar el resultado. */
export function nextMastery(previous: number, score: number, difficulty: number): number {
  if (
    !Number.isFinite(previous) ||
    previous < 0 ||
    previous > 100 ||
    !Number.isFinite(score) ||
    score < 0 ||
    score > 1 ||
    !Number.isInteger(difficulty) ||
    difficulty < 1 ||
    difficulty > 5
  ) {
    throw new Error('Evidencia de aprendizaje inválida.');
  }
  return (
    Math.round(
      Math.max(0, Math.min(100, 0.7 * previous + 0.3 * score * (0.8 + 0.1 * difficulty) * 100)) *
        100,
    ) / 100
  );
}

export function skillProfile(skill: Skill, value: number, count: number, diagnosed = false) {
  const level =
    count < 5 && !diagnosed ? null : value < 40 ? 'C' : value < 65 ? 'B' : value < 85 ? 'A' : 'AD';
  const labels = { C: 'En inicio', B: 'En proceso', A: 'Logrado', AD: 'Destacado' };
  return {
    codigo: skill,
    nombre: SKILL_NAMES[skill],
    valor: value,
    itemsContados: count,
    nivel: level,
    etiqueta: level === null ? 'Aún descubriendo' : labels[level],
    aReforzar: count >= 5 && value < 40,
  };
}

/** Correspondencia inicial de dificultad con los cuatro niveles definidos en RN-08. */
export function practiceDifficulty(value: number): number {
  return value < 40 ? 1 : value < 65 ? 2 : value < 85 ? 3 : 4;
}
