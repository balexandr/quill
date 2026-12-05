// Pure stats logic for useStats. Dates are YYYY-MM-DD puzzle keys.
import { addDays } from './puzzle';

export function defaultStats() {
  return {
    gamesPlayed: 0,
    gamesWon: 0,
    currentStreak: 0,
    maxStreak: 0,
    bestTime: null,
    totalTime: 0,
    lastCompletedDate: null,
  };
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const isCount = (v) => Number.isInteger(v) && v >= 0;

// Saved stats over defaults. Any field with the wrong shape falls back to its
// default, so a corrupt save can never break the stats screens.
export function parseStats(raw) {
  const stats = defaultStats();
  let saved;
  try { saved = JSON.parse(raw); } catch { return stats; }
  if (!saved || typeof saved !== 'object' || Array.isArray(saved)) return stats;
  for (const k of ['gamesPlayed', 'gamesWon', 'currentStreak', 'maxStreak', 'totalTime']) {
    if (isCount(saved[k])) stats[k] = saved[k];
  }
  if (isCount(saved.bestTime)) stats.bestTime = saved.bestTime;
  if (typeof saved.lastCompletedDate === 'string' && DATE_RE.test(saved.lastCompletedDate)) {
    stats.lastCompletedDate = saved.lastCompletedDate;
  }
  return stats;
}

// A streak only survives if the last win was today or yesterday (ET).
// Otherwise it shows 0 until the next win. maxStreak is never touched.
export function expireStreak(stats, todayKey) {
  if (stats.currentStreak === 0) return stats;
  const last = stats.lastCompletedDate;
  if (last === todayKey || last === addDays(todayKey, -1)) return stats;
  return { ...stats, currentStreak: 0 };
}

export function isConsecutiveDay(dateA, dateB) {
  if (!dateA || !dateB) return false;
  const diff = Math.abs(new Date(dateB) - new Date(dateA));
  return diff >= 86400000 && diff < 172800000;
}

// Stats after a win on dateKey. Returns prev unchanged if that day already counted.
export function applyWin(prev, dateKey, elapsedSeconds) {
  if (prev.lastCompletedDate === dateKey) return prev;
  const currentStreak = isConsecutiveDay(prev.lastCompletedDate, dateKey) || prev.gamesPlayed === 0
    ? prev.currentStreak + 1
    : 1;
  return {
    ...prev,
    gamesPlayed: prev.gamesPlayed + 1,
    gamesWon: prev.gamesWon + 1,
    totalTime: prev.totalTime + elapsedSeconds,
    lastCompletedDate: dateKey,
    bestTime: prev.bestTime === null || elapsedSeconds < prev.bestTime ? elapsedSeconds : prev.bestTime,
    currentStreak,
    maxStreak: Math.max(prev.maxStreak, currentStreak),
  };
}
