import { useState, useCallback, useEffect } from 'react';
import { syncStats, mergeStats } from '../lib/statsSync';
import { parseStats, applyWin, expireStreak } from '../lib/stats';

// Keeps the old "sprout" prefix on purpose so stats and streaks carry over.
const STATS_KEY = 'sprout-stats';

function loadStats(todayKey) {
  let raw = null;
  try { raw = localStorage.getItem(STATS_KEY); } catch {}
  const stats = parseStats(raw);
  const live = expireStreak(stats, todayKey);
  if (live !== stats) saveStats(live);
  return live;
}

function saveStats(stats) {
  try { localStorage.setItem(STATS_KEY, JSON.stringify(stats)); } catch {}
}

// todayKey is the puzzle day (ET), so a streak broken by a missed day shows 0.
export function useStats(todayKey) {
  const [stats, setStats] = useState(() => loadStats(todayKey));

  // The tab can stay open past midnight: re-check the streak on a new day.
  useEffect(() => {
    setStats((prev) => {
      const next = expireStreak(prev, todayKey);
      if (next !== prev) saveStats(next);
      return next;
    });
  }, [todayKey]);

  // Signed in: fold in this game's account history so streaks follow the
  // player across devices (hub STATS_SYNC_DESIGN.md).
  useEffect(() => {
    let live = true;
    syncStats('quill').then((server) => {
      if (!live || !server) return;
      setStats((prev) => {
        const next = mergeStats(prev, server);
        if (next !== prev) saveStats(next);
        return next;
      });
    });
    return () => { live = false; };
  }, []);

  const recordGame = useCallback((dateKey, elapsedSeconds) => {
    setStats((prev) => {
      const next = applyWin(prev, dateKey, elapsedSeconds);
      if (next !== prev) saveStats(next);
      return next;
    });
  }, []);

  return { stats, recordGame };
}
