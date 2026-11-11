export function initialWorld(masteries: Record<string, number>, threshold = 65): number {
  return (masteries.LIT ?? 0) >= threshold && (masteries.VOC ?? 0) >= threshold ? 2 : 1;
}

export function worldRequirementsMet(
  focusSkills: string[],
  masteries: Record<string, number>,
  completedMissions: number,
  threshold = 65,
  minimumMissions = 3,
): boolean {
  return (
    focusSkills.length > 0 &&
    focusSkills.every((skill) => (masteries[skill] ?? 0) >= threshold) &&
    completedMissions >= minimumMissions
  );
}
