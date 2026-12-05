// @vitest-environment jsdom
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import puzzles from '../data/puzzles.json';
import { useGameState } from './useGameState';
import { useStats } from './useStats';
import { cellsFor, contentFingerprint } from '../lib/puzzle';

const GAME_KEY = 'sprout-game-state';
const STATS_KEY = 'sprout-stats';
const DEC4 = puzzles['2026-12-04'];
const solvedEntries = (p) => Object.fromEntries(p.words.flatMap((w) => cellsFor(w).map(([r, c, k]) => [`${r},${c}`, w.answer[k]])));
const saved = () => JSON.parse(localStorage.getItem(GAME_KEY));

beforeEach(() => {
  localStorage.clear();
  vi.useFakeTimers();
  // 23:58 ET on 2026-12-04 (EST, UTC-5).
  vi.setSystemTime(new Date('2026-12-05T04:58:00Z'));
});
afterEach(() => vi.useRealTimers());

describe('useGameState', () => {
  it('starts a fresh game for today', () => {
    const { result } = renderHook(() => useGameState());
    expect(result.current.dateKey).toBe('2026-12-04');
    expect(result.current.puzzle).toBe(DEC4);
    expect(result.current.entries).toEqual({});
    expect(result.current.timerRunning).toBe(true);
  });

  it('moves an open tab to the new day at midnight ET, fresh board and timer', () => {
    const { result } = renderHook(() => useGameState());
    const [r, c] = cellsFor(DEC4.words[0])[0];
    act(() => result.current.setCellLetter(r, c, 'Q'));
    act(() => { vi.advanceTimersByTime(60000); });
    expect(result.current.dateKey).toBe('2026-12-04');
    expect(result.current.elapsedSeconds).toBe(60);

    act(() => { vi.advanceTimersByTime(90000); }); // now 00:00:30 ET Dec 5
    expect(result.current.dateKey).toBe('2026-12-05');
    expect(result.current.puzzle).toBe(puzzles['2026-12-05']);
    expect(result.current.entries).toEqual({});
    expect(result.current.gameStatus).toBe('playing');
    expect(result.current.elapsedSeconds).toBeLessThan(30);
    expect(saved()).toMatchObject({ dateKey: '2026-12-05', entries: {} });
  });

  it('leaves a won day behind at midnight', () => {
    localStorage.setItem(GAME_KEY, JSON.stringify({
      dateKey: '2026-12-04', fingerprint: contentFingerprint(DEC4), entries: solvedEntries(DEC4),
      gameStatus: 'won', elapsedSeconds: 75, winRecorded: true,
    }));
    const { result } = renderHook(() => useGameState());
    expect(result.current.gameStatus).toBe('won');
    expect(result.current.timerRunning).toBe(false);

    act(() => { vi.advanceTimersByTime(150000); });
    expect(result.current.dateKey).toBe('2026-12-05');
    expect(result.current.gameStatus).toBe('playing');
    expect(result.current.entries).toEqual({});
    expect(result.current.elapsedSeconds).toBe(0);
    expect(result.current.timerRunning).toBe(true);
    expect(result.current.winRecorded).toBe(false);
  });

  it('survives a corrupt save with a fresh game', () => {
    localStorage.setItem(GAME_KEY, JSON.stringify({ dateKey: '2026-12-04', fingerprint: contentFingerprint(DEC4), entries: 'garbage', elapsedSeconds: {} }));
    const { result } = renderHook(() => useGameState());
    expect(result.current.entries).toEqual({});
    expect(result.current.gameStatus).toBe('playing');
    localStorage.setItem(GAME_KEY, '{{{');
    const second = renderHook(() => useGameState());
    expect(second.result.current.entries).toEqual({});
  });

  it('records the win once: winRecorded persists across a reload', () => {
    const { result, unmount } = renderHook(() => useGameState());
    for (const [key, letter] of Object.entries(solvedEntries(DEC4))) {
      const [r, c] = key.split(',').map(Number);
      act(() => result.current.setCellLetter(r, c, letter));
    }
    expect(result.current.gameStatus).toBe('won');
    expect(result.current.winRecorded).toBe(false);
    act(() => result.current.markWinRecorded());
    expect(saved()).toMatchObject({ gameStatus: 'won', winRecorded: true });
    unmount();

    const reload = renderHook(() => useGameState());
    expect(reload.result.current.gameStatus).toBe('won');
    expect(reload.result.current.winRecorded).toBe(true);
  });
});

describe('useStats', () => {
  it('expires a stale streak on load and saves it, keeping the max', () => {
    localStorage.setItem(STATS_KEY, JSON.stringify({ gamesPlayed: 5, gamesWon: 5, currentStreak: 3, maxStreak: 4, lastCompletedDate: '2026-12-01', totalTime: 500, bestTime: 60 }));
    const { result } = renderHook(() => useStats('2026-12-04'));
    expect(result.current.stats.currentStreak).toBe(0);
    expect(result.current.stats.maxStreak).toBe(4);
    expect(JSON.parse(localStorage.getItem(STATS_KEY)).currentStreak).toBe(0);
  });

  it('keeps a live streak and expires it when the day rolls over unplayed', () => {
    localStorage.setItem(STATS_KEY, JSON.stringify({ gamesPlayed: 2, gamesWon: 2, currentStreak: 2, maxStreak: 2, lastCompletedDate: '2026-12-03' }));
    const { result, rerender } = renderHook(({ day }) => useStats(day), { initialProps: { day: '2026-12-04' } });
    expect(result.current.stats.currentStreak).toBe(2);
    rerender({ day: '2026-12-05' });
    expect(result.current.stats.currentStreak).toBe(0);
  });

  it('records a win once per day', () => {
    const { result } = renderHook(() => useStats('2026-12-04'));
    act(() => result.current.recordGame('2026-12-04', 80));
    act(() => result.current.recordGame('2026-12-04', 80));
    expect(result.current.stats).toMatchObject({ gamesPlayed: 1, currentStreak: 1, bestTime: 80 });
    expect(JSON.parse(localStorage.getItem(STATS_KEY)).gamesPlayed).toBe(1);
  });
});
