export function diagnosticFeedback(correct: boolean, explanation: string): string {
  const introduction = correct
    ? '¡Muy bien! Respuesta correcta.'
    : 'Buen intento. Revisa la explicación y continúa aprendiendo.';
  const detail = explanation.trim();
  return detail ? `${introduction}\n\n${detail}` : introduction;
}
