export interface StreakState {
  days: number;
  best: number;
  lastDate: string | null;
  jokerWeek: string | null;
}

export interface StreakResult extends StreakState {
  changed: boolean;
  usedJoker: boolean;
}

function dayNumber(value: string): number {
  const [year, month, day] = value.split('-').map(Number);
  return Date.UTC(year!, month! - 1, day!);
}

export function weekStart(value: string): string {
  const date = new Date(dayNumber(value));
  const mondayOffset = (date.getUTCDay() + 6) % 7;
  date.setUTCDate(date.getUTCDate() - mondayOffset);
  return date.toISOString().slice(0, 10);
}

export function advanceStreak(state: StreakState, today: string): StreakResult {
  if (state.lastDate === today) return { ...state, changed: false, usedJoker: false };
  if (!state.lastDate) {
    return {
      days: 1,
      best: Math.max(1, state.best),
      lastDate: today,
      jokerWeek: state.jokerWeek,
      changed: true,
      usedJoker: false,
    };
  }

  const gap = Math.round((dayNumber(today) - dayNumber(state.lastDate)) / 86400000);
  if (gap < 1) return { ...state, changed: false, usedJoker: false };
  const currentWeek = weekStart(today);
  const useJoker = gap === 2 && state.jokerWeek !== currentWeek;
  const days = gap === 1 || useJoker ? state.days + 1 : 1;
  return {
    days,
    best: Math.max(state.best, days),
    lastDate: today,
    jokerWeek: useJoker ? currentWeek : state.jokerWeek,
    changed: true,
    usedJoker: useJoker,
  };
}

export function visibleStreak(state: StreakState, today: string): number {
  if (!state.lastDate) return 0;
  const gap = Math.round((dayNumber(today) - dayNumber(state.lastDate)) / 86400000);
  if (gap <= 1) return state.days;
  if (gap === 2 && state.jokerWeek !== weekStart(today)) return state.days;
  return 0;
}

export function readerLevel(points: number): number {
  let level = 0;
  while (points >= (100 * (level + 1) * (level + 2)) / 2) level++;
  return level;
}
