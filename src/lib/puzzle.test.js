import { describe, it, expect } from 'vitest';
import {
  EPOCH, easternDateKey, getPuzzleNumber, cellKey, cellsFor, solvedWordIds,
  formatTime, buildShareText, contentFingerprint, parseSavedState, freshGame,
  addDays, msUntilNextEtMidnight,
} from './puzzle';
import { toLeaderboardScore } from '../utils/leaderboardScore';

const PUZZLE = {
  size: 5,
  category: 'Things With Keys',
  words: [
    { id: '1A', answer: 'CAT', direction: 'across', row: 0, col: 0, length: 3, number: 1 },
    { id: '1D', answer: 'CAP', direction: 'down', row: 0, col: 0, length: 3, number: 1, theme: true },
  ],
};

describe('easternDateKey', () => {
  it('uses New York time, not UTC', () => {
    // 03:30 UTC on Dec 5 is still 22:30 on Dec 4 in New York (EST, UTC-5).
    expect(easternDateKey(new Date('2026-12-05T03:30:00Z'))).toBe('2026-12-04');
    expect(easternDateKey(new Date('2026-12-05T05:00:00Z'))).toBe('2026-12-05');
  });
  it('handles daylight time (UTC-4)', () => {
    expect(easternDateKey(new Date('2027-07-01T03:59:00Z'))).toBe('2027-06-30');
    expect(easternDateKey(new Date('2027-07-01T04:00:00Z'))).toBe('2027-07-01');
  });
});

describe('getPuzzleNumber', () => {
  it('starts at #1 on the epoch', () => {
    expect(EPOCH).toBe('2026-12-03');
    expect(getPuzzleNumber('2026-12-03')).toBe(1);
    expect(getPuzzleNumber('2026-12-04')).toBe(2);
  });
  it('counts across month, year and DST boundaries', () => {
    expect(getPuzzleNumber('2027-01-01')).toBe(30);
    expect(getPuzzleNumber('2027-03-15')).toBe(103);
    expect(getPuzzleNumber('2028-03-31')).toBe(485);
  });
});

describe('cellsFor', () => {
  it('walks across and down', () => {
    expect(cellsFor({ direction: 'across', row: 2, col: 1, length: 3 })).toEqual([[2, 1, 0], [2, 2, 1], [2, 3, 2]]);
    expect(cellsFor({ direction: 'down', row: 0, col: 4, length: 2 })).toEqual([[0, 4, 0], [1, 4, 1]]);
  });
  it('cellKey is row,col', () => {
    expect(cellKey(3, 4)).toBe('3,4');
  });
});

describe('solvedWordIds', () => {
  it('is empty with no puzzle or no entries', () => {
    expect(solvedWordIds(null, {}).size).toBe(0);
    expect(solvedWordIds(PUZZLE, {}).size).toBe(0);
  });
  it('marks only fully correct words', () => {
    const entries = { '0,0': 'C', '0,1': 'A', '0,2': 'T', '1,0': 'A', '2,0': 'X' };
    expect([...solvedWordIds(PUZZLE, entries)]).toEqual(['1A']);
    expect([...solvedWordIds(PUZZLE, { ...entries, '2,0': 'P' })]).toEqual(['1A', '1D']);
  });
});

describe('formatTime', () => {
  it('pads minutes and seconds', () => {
    expect(formatTime(0)).toBe('00:00');
    expect(formatTime(65)).toBe('01:05');
    expect(formatTime(3600)).toBe('60:00');
  });
  it('shows a placeholder for missing times', () => {
    expect(formatTime(null)).toBe('--:--');
    expect(formatTime(undefined)).toBe('--:--');
  });
  it('matches the leaderboard display', () => {
    expect(toLeaderboardScore(83)).toEqual({ score: 83, tiebreak: null, scoreDisplay: '01:23' });
  });
});

describe('buildShareText', () => {
  it('has number, time, grid size and category, no answers', () => {
    const text = buildShareText(PUZZLE, 2, 83);
    expect(text).toBe('Quill #2 ✒️\n⏱ 01:23  •  5x5 "Things With Keys"');
    expect(text).not.toMatch(/CAT|CAP/);
  });
  it('is empty without a puzzle', () => {
    expect(buildShareText(null, 1, 0)).toBe('');
  });
});

describe('addDays', () => {
  it('crosses month and year ends', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2027-03-01', -1)).toBe('2027-02-28');
  });
});

describe('msUntilNextEtMidnight', () => {
  const hours = (iso) => msUntilNextEtMidnight(new Date(iso)) / 3600000;

  it('counts to midnight New York time in winter (UTC-5)', () => {
    expect(hours('2026-12-05T03:30:00Z')).toBe(1.5); // 22:30 ET
    expect(hours('2026-12-05T05:00:00Z')).toBe(24); // exactly midnight ET
  });
  it('counts to midnight New York time in summer (UTC-4)', () => {
    expect(hours('2027-07-01T03:59:00Z')).toBeCloseTo(1 / 60);
  });
  it('handles the spring-forward day (23 hours long)', () => {
    expect(hours('2027-03-14T03:00:00Z')).toBe(2); // Mar 13 22:00 EST
    expect(hours('2027-03-14T05:00:00Z')).toBe(23); // Mar 14 00:00 EST
  });
  it('handles the fall-back day (25 hours long)', () => {
    expect(hours('2027-11-07T03:30:00Z')).toBe(0.5); // Nov 6 23:30 EDT
    expect(hours('2027-11-07T04:00:00Z')).toBe(25); // Nov 7 00:00 EDT
  });
  it('is the same instant for a viewer in any time zone', () => {
    // 09:00 in Tokyo on Dec 5 is 19:00 ET on Dec 4: 5 hours to go, not 15.
    expect(hours('2026-12-05T00:00:00Z')).toBe(5);
  });
});

describe('parseSavedState', () => {
  const fp = contentFingerprint(PUZZLE);
  const save = (over = {}) => JSON.stringify({ dateKey: '2026-12-04', fingerprint: fp, entries: { '0,0': 'C' }, gameStatus: 'playing', elapsedSeconds: 12, ...over });
  const load = (raw) => parseSavedState(raw, '2026-12-04', fp);

  it('fingerprints by answers only', () => {
    expect(fp).toBe('CAT|CAP');
  });
  it('restores a save for the same day and puzzle', () => {
    expect(load(save())).toEqual({ entries: { '0,0': 'C' }, gameStatus: 'playing', elapsedSeconds: 12, winRecorded: false });
  });
  it('rejects another day, an edited puzzle, junk and nothing', () => {
    expect(parseSavedState(save(), '2026-12-05', fp)).toBeNull();
    expect(load(save({ fingerprint: 'OLD|GRID' }))).toBeNull();
    expect(load('{not json')).toBeNull();
    expect(load('null')).toBeNull();
    expect(load('42')).toBeNull();
    expect(load(null)).toBeNull();
  });
  it('rejects corrupt fields', () => {
    expect(load(save({ entries: null }))).toBeNull();
    expect(load(save({ entries: ['C'] }))).toBeNull();
    expect(load(save({ entries: { '0,0': 'cat' } }))).toBeNull();
    expect(load(save({ entries: { '0,0': 7 } }))).toBeNull();
    expect(load(save({ entries: { nope: 'C' } }))).toBeNull();
    expect(load(save({ gameStatus: 'lost' }))).toBeNull();
    expect(load(save({ elapsedSeconds: -3 }))).toBeNull();
    expect(load(save({ elapsedSeconds: 'soon' }))).toBeNull();
  });
  it('defaults missing status and time like older saves', () => {
    expect(load(save({ gameStatus: undefined, elapsedSeconds: undefined }))).toMatchObject({ gameStatus: 'playing', elapsedSeconds: 0 });
  });
  it('treats a won save from before the winRecorded flag as recorded', () => {
    expect(load(save({ gameStatus: 'won' })).winRecorded).toBe(true);
    expect(load(save({ gameStatus: 'won', winRecorded: false })).winRecorded).toBe(false);
  });
  it('freshGame is an empty, unrecorded game', () => {
    expect(freshGame()).toEqual({ entries: {}, gameStatus: 'playing', elapsedSeconds: 0, winRecorded: false });
  });
});
