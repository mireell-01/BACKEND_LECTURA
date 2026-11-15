/**
 * Preguntas según el nivel del niño. Los cuentos largos traen hasta 20 preguntas: para un niño son demasiadas.
 * Se eligen como máximo `limit`, sin perder ningún momento de la lectura (antes, durante y después) y dando
 * prioridad a las habilidades donde el niño está más bajo según su prueba inicial y su avance.
 * El orden original del cuento se conserva.
 */
export interface AdaptiveItem {
  id: string;
  habilidad: string;
  momento: string;
  /** ESCRITURA = respuesta abierta que revisa la docente: siempre se conserva una. */
  modalidad?: string;
}

export const MAX_ITEMS_PER_SESSION = 8;

export function chooseAdaptiveItems(
  items: AdaptiveItem[],
  mastery: Record<string, number>,
  limit = MAX_ITEMS_PER_SESSION,
): string[] {
  if (items.length <= limit) return items.map((item) => item.id);
  const value = (skill: string) => mastery[skill] ?? 50;
  const chosen = new Set<string>();
  // 0. Una respuesta escrita (la que revisa la docente), de preferencia al final de la lectura.
  const writing =
    items.find((item) => item.modalidad === 'ESCRITURA' && item.momento === 'DESPUES') ??
    items.find((item) => item.modalidad === 'ESCRITURA');
  if (writing) chosen.add(writing.id);
  // 1. Al menos una pregunta de cada momento: la de la habilidad más baja del niño.
  for (const moment of ['ANTES', 'DURANTE', 'DESPUES']) {
    if (items.some((item) => item.momento === moment && chosen.has(item.id))) continue;
    const candidate = items
      .filter((item) => item.momento === moment)
      .sort((a, b) => value(a.habilidad) - value(b.habilidad))[0];
    if (candidate && chosen.size < limit) chosen.add(candidate.id);
  }
  // 1b. La habilidad más baja del niño recibe hasta 3 preguntas: es la que más necesita practicar.
  const weakest = [...new Set(items.map((item) => item.habilidad))].sort(
    (a, b) => value(a) - value(b) || a.localeCompare(b),
  )[0];
  for (const item of items) {
    if (chosen.size >= limit) break;
    const count = items.filter((x) => x.habilidad === weakest && chosen.has(x.id)).length;
    if (count >= Math.min(3, Math.ceil(limit / 2))) break;
    if (item.habilidad === weakest) chosen.add(item.id);
  }
  // 2. El resto por turnos entre las demás habilidades (de la más baja a la más alta), una por vuelta,
  //    para que el niño practique de todo. Solo si ya no quedan, se usa otra de la habilidad más baja.
  const others = [...new Set(items.map((item) => item.habilidad))]
    .filter((skill) => skill !== weakest)
    .sort((a, b) => value(a) - value(b) || a.localeCompare(b));
  let added = true;
  while (chosen.size < limit && added) {
    added = false;
    for (const skill of others) {
      if (chosen.size >= limit) break;
      const next = items.find((item) => item.habilidad === skill && !chosen.has(item.id));
      if (next) {
        chosen.add(next.id);
        added = true;
      }
    }
  }
  for (const item of items) {
    if (chosen.size >= limit) break;
    chosen.add(item.id);
  }
  return items.filter((item) => chosen.has(item.id)).map((item) => item.id);
}
