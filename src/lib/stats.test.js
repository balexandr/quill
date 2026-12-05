import { describe, it, expect } from 'vitest';
import { defaultStats, parseStats, isConsecutiveDay, applyWin, expireStreak } from './stats';

describe('parseStats', () => {
  it('falls back to defaults on missing or bad data', () => {
    expect(parseStats(null)).toEqual(defaultStats());
    expect(parseStats('{oops')).toEqual(defaultStats());
    expect(parseStats('null')).toEqual(defaultStats());
  });
  it('drops fields with the wrong shape', () => {
    expect(parseStats('[1,2]')).toEqual(defaultStats());
    expect(parseStats('"abc"')).toEqual(defaultStats());
    expect(parseStats(JSON.stringify({ gamesPlayed: 'x', currentStreak: -1, bestTime: 'fast', lastCompletedDate: 'yesterday', maxStreak: 5 })))
      .toEqual({ ...defaultStats(), maxStreak: 5 });
  });
  it('fills in fields an older save lacks', () => {
    expect(parseStats('{"gamesPlayed":4,"currentStreak":2}')).toEqual({ ...defaultStats(), gamesPlayed: 4, currentStreak: 2 });
  });
});

describe('isConsecutiveDay', () => {
  it('is true only for adjacent days', () => {
    expect(isConsecutiveDay('2026-12-31', '2027-01-01')).toBe(true);
    expect(isConsecutiveDay('2026-12-03', '2026-12-03')).toBe(false);
    expect(isConsecutiveDay('2026-12-03', '2026-12-05')).toBe(false);
    expect(isConsecutiveDay(null, '2026-12-05')).toBe(false);
  });
  it('is unaffected by DST changes (keys are UTC dates)', () => {
    expect(isConsecutiveDay('2027-03-13', '2027-03-14')).toBe(true);
    expect(isConsecutiveDay('2027-11-06', '2027-11-07')).toBe(true);
  });
});

describe('applyWin', () => {
  it('records a first win', () => {
    expect(applyWin(defaultStats(), '2026-12-03', 90)).toEqual({
      gamesPlayed: 1, gamesWon: 1, currentStreak: 1, maxStreak: 1,
      bestTime: 90, totalTime: 90, lastCompletedDate: '2026-12-03',
    });
  });
  it('grows the streak on consecutive days and keeps the best time', () => {
    let s = applyWin(defaultStats(), '2026-12-03', 90);
    s = applyWin(s, '2026-12-04', 120);
    s = applyWin(s, '2026-12-05', 45);
    expect(s).toMatchObject({ gamesPlayed: 3, currentStreak: 3, maxStreak: 3, bestTime: 45, totalTime: 255 });
  });
  it('resets the streak after a missed day but keeps the max', () => {
    let s = applyWin(defaultStats(), '2026-12-03', 90);
    s = applyWin(s, '2026-12-04', 90);
    s = applyWin(s, '2026-12-07', 90);
    expect(s).toMatchObject({ currentStreak: 1, maxStreak: 2 });
  });
  it('counts a day only once and returns the same object', () => {
    const s = applyWin(defaultStats(), '2026-12-03', 90);
    expect(applyWin(s, '2026-12-03', 10)).toBe(s);
  });
  it('does not mutate its input', () => {
    const prev = defaultStats();
    applyWin(prev, '2026-12-03', 90);
    expect(prev).toEqual(defaultStats());
  });
});

describe('expireStreak', () => {
  const s = { ...defaultStats(), gamesPlayed: 9, currentStreak: 4, maxStreak: 6, lastCompletedDate: '2026-12-03' };
  it('keeps a streak won today or yesterday', () => {
    expect(expireStreak(s, '2026-12-03')).toBe(s);
    expect(expireStreak(s, '2026-12-04')).toBe(s);
    expect(expireStreak({ ...s, lastCompletedDate: '2026-12-31' }, '2027-01-01').currentStreak).toBe(4);
  });
  it('shows 0 after a missed day and never touches maxStreak', () => {
    expect(expireStreak(s, '2026-12-05')).toEqual({ ...s, currentStreak: 0 });
  });
  it('leaves an already-zero streak alone', () => {
    const zero = { ...s, currentStreak: 0 };
    expect(expireStreak(zero, '2027-01-01')).toBe(zero);
  });
  it('restarts at 1 on the next win', () => {
    expect(applyWin(expireStreak(s, '2026-12-08'), '2026-12-08', 60)).toMatchObject({ currentStreak: 1, maxStreak: 6 });
  });
});
