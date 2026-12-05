// Integrity checks over the shipped puzzle bank. scripts/validate.mjs also
// checks cooldowns and word lists; this covers what the app relies on.
import { describe, it, expect } from 'vitest';
import puzzles from './puzzles.json';
import { EPOCH, cellKey, cellsFor } from '../lib/puzzle';

const NEW_RULES_FROM = '2026-12-05';
const dates = Object.keys(puzzles).sort();

// "r,c" -> letter, failing on any clash or off-grid square.
function letterGrid(p) {
  const grid = new Map();
  for (const w of p.words) {
    for (const [r, c, k] of cellsFor(w)) {
      if (r < 0 || c < 0 || r >= p.size || c >= p.size) throw new Error(`${w.id} off grid`);
      const key = cellKey(r, c);
      if (grid.has(key) && grid.get(key) !== w.answer[k]) throw new Error(`${w.id} clashes at ${key}`);
      grid.set(key, w.answer[k]);
    }
  }
  return grid;
}

// Each maximal white run of 3+ letters, in either direction.
function runs(p, grid) {
  const out = [];
  for (const dir of ['across', 'down']) {
    for (let a = 0; a < p.size; a++) {
      let b = 0;
      while (b < p.size) {
        const at = (x) => (dir === 'across' ? cellKey(a, x) : cellKey(x, a));
        if (!grid.has(at(b))) { b++; continue; }
        let len = 0;
        while (b + len < p.size && grid.has(at(b + len))) len++;
        const [row, col] = dir === 'across' ? [a, b] : [b, a];
        out.push({ dir, row, col, len });
        b += len;
      }
    }
  }
  return out;
}

// True if some clump of black squares never touches the border.
function hasInteriorBlock(p, grid) {
  const n = p.size;
  const black = new Set();
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (!grid.has(cellKey(r, c))) black.add(cellKey(r, c));
  const seen = new Set();
  for (const start of black) {
    if (seen.has(start)) continue;
    let touchesEdge = false;
    const stack = [start];
    seen.add(start);
    while (stack.length) {
      const [r, c] = stack.pop().split(',').map(Number);
      if (r === 0 || c === 0 || r === n - 1 || c === n - 1) touchesEdge = true;
      for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const k = cellKey(r + dr, c + dc);
        if (black.has(k) && !seen.has(k)) { seen.add(k); stack.push(k); }
      }
    }
    if (!touchesEdge) return true;
  }
  return false;
}

describe('puzzle bank', () => {
  it('runs on consecutive days from the epoch', () => {
    expect(dates[0]).toBe(EPOCH);
    for (let i = 1; i < dates.length; i++) {
      const gap = (new Date(dates[i]) - new Date(dates[i - 1])) / 86400000;
      expect(gap, dates[i]).toBe(1);
    }
  });

  it('never repeats a category', () => {
    const cats = dates.map((d) => puzzles[d].category);
    expect(new Set(cats).size).toBe(cats.length);
  });
});

describe.each(dates)('%s', (date) => {
  const p = puzzles[date];

  it('is 6x6 on Saturday, 5x5 otherwise', () => {
    const saturday = new Date(`${date}T00:00:00Z`).getUTCDay() === 6;
    expect(p.size).toBe(saturday ? 6 : 5);
  });

  it('has consistent answers, clues and themes', () => {
    expect(p.category).toBeTruthy();
    const ids = new Set();
    for (const w of p.words) {
      expect(w.answer, w.id).toMatch(/^[A-Z]{3,}$/);
      expect(w.answer.length, w.id).toBe(w.length);
      expect(w.clue?.trim(), w.id).toBeTruthy();
      expect(w.id, w.id).toBe(`${w.number}${w.direction === 'across' ? 'A' : 'D'}`);
      ids.add(w.id);
    }
    expect(ids.size).toBe(p.words.length);
    const themes = p.words.filter((w) => w.theme).length;
    expect(themes).toBeGreaterThanOrEqual(2);
    expect(themes).toBeLessThanOrEqual(3);
  });

  it('has crossing letters that agree and every run as exactly one word', () => {
    const grid = letterGrid(p);
    for (const run of runs(p, grid)) {
      if (run.len === 1) continue;
      expect(run.len, `${run.dir} run at ${run.row},${run.col}`).toBeGreaterThanOrEqual(3);
      const match = p.words.filter((w) => w.direction === run.dir && w.row === run.row && w.col === run.col && w.length === run.len);
      expect(match.length, `${run.dir} run at ${run.row},${run.col}`).toBe(1);
    }
    // every word is a full run (no word that stops short of a white square)
    expect(p.words.length).toBe(runs(p, grid).filter((r) => r.len >= 3).length);
  });

  it('numbers word starts in reading order', () => {
    const starts = [...new Set(p.words.map((w) => cellKey(w.row, w.col)))]
      .map((k) => k.split(',').map(Number))
      .sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const expected = new Map(starts.map(([r, c], i) => [cellKey(r, c), i + 1]));
    for (const w of p.words) expect(w.number, w.id).toBe(expected.get(cellKey(w.row, w.col)));
  });

  if (date >= NEW_RULES_FROM) {
    it('follows the real-crossword grid rules', () => {
      const grid = letterGrid(p);
      expect(p.words.length).toBeGreaterThanOrEqual(p.size === 6 ? 10 : 8);
      expect(hasInteriorBlock(p, grid)).toBe(true);
    });
  }
});
