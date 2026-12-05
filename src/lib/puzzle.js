// Pure puzzle logic: dates, grid geometry, solve checks, share text and
// saved-game validation. No React, no storage, so it is unit tested directly.

// Quill #1 is 2026-12-03, the first day of the mini crossword format.
export const EPOCH = '2026-12-03';
const DAY_MS = 86400000;

// Puzzles flip at midnight America/New_York. en-CA formats as YYYY-MM-DD.
export function easternDateKey(date = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(date);
}

// The day after a YYYY-MM-DD key, and the one before.
export function addDays(dateKey, n) {
  const d = new Date(`${dateKey}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

// Hour (0-23) on New York clocks at this instant.
function easternHour(date) {
  return Number(new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hour: '2-digit', hourCycle: 'h23' }).format(date));
}

// Milliseconds until the next puzzle: midnight America/New_York, wherever
// the player is. Midnight ET is 04:00 UTC in daylight time and 05:00 UTC
// in standard time (DST switches happen at 2am, so midnight is never ambiguous).
export function msUntilNextEtMidnight(now = new Date()) {
  const [y, m, d] = addDays(easternDateKey(now), 1).split('-').map(Number);
  const edt = new Date(Date.UTC(y, m - 1, d, 4));
  const midnight = easternHour(edt) === 0 ? edt : new Date(Date.UTC(y, m - 1, d, 5));
  return midnight - now;
}

// Both keys parse as UTC midnight, so the difference is a whole number of days.
export function getPuzzleNumber(dateKey) {
  return Math.floor((new Date(dateKey) - new Date(EPOCH)) / DAY_MS) + 1;
}

export function cellKey(r, c) { return `${r},${c}`; }

// [row, col, indexInWord] for each square of a word.
export function cellsFor(word) {
  const out = [];
  for (let k = 0; k < word.length; k++) {
    const [r, c] = word.direction === 'across' ? [word.row, word.col + k] : [word.row + k, word.col];
    out.push([r, c, k]);
  }
  return out;
}

export function solvedWordIds(puzzle, entries) {
  const set = new Set();
  if (!puzzle) return set;
  for (const w of puzzle.words) {
    if (cellsFor(w).every(([r, c, k]) => entries[cellKey(r, c)] === w.answer[k])) set.add(w.id);
  }
  return set;
}

export function formatTime(seconds) {
  if (seconds == null) return '--:--';
  const pad = (n) => String(n).padStart(2, '0');
  return `${pad(Math.floor(seconds / 60))}:${pad(seconds % 60)}`;
}

export function buildShareText(puzzle, number, elapsedSeconds) {
  if (!puzzle) return '';
  return `Quill #${number} ✒️\n⏱ ${formatTime(elapsedSeconds)}  •  ${puzzle.size}x${puzzle.size} "${puzzle.category}"`;
}

// Cheap content fingerprint so a stale save from a puzzle that got edited
// after someone may have already played it can never silently carry over.
// Answers only: clue edits never reset anyone's progress.
export function contentFingerprint(puzzle) {
  return puzzle.words.map((w) => w.answer).join('|');
}

export function freshGame() {
  return { entries: {}, gameStatus: 'playing', elapsedSeconds: 0, winRecorded: false };
}

const isCount = (v) => Number.isInteger(v) && v >= 0;

function validEntries(entries) {
  if (!entries || typeof entries !== 'object' || Array.isArray(entries)) return false;
  return Object.entries(entries).every(([k, v]) => /^\d+,\d+$/.test(k) && typeof v === 'string' && /^[A-Z]$/.test(v));
}

// The saved game, only if it belongs to this exact day and puzzle and every
// field has the right shape. Anything else returns null (start fresh).
// winRecorded: the win's one-time side effects already ran. Saves from before
// that flag existed only reached 'won' after those effects ran, so a won save
// without the flag counts as recorded.
export function parseSavedState(raw, dateKey, fingerprint) {
  if (!raw) return null;
  let saved;
  try { saved = JSON.parse(raw); } catch { return null; }
  if (!saved || typeof saved !== 'object') return null;
  if (saved.dateKey !== dateKey || saved.fingerprint !== fingerprint) return null;
  if (!validEntries(saved.entries)) return null;
  const gameStatus = saved.gameStatus ?? 'playing';
  if (gameStatus !== 'playing' && gameStatus !== 'won') return null;
  const elapsedSeconds = saved.elapsedSeconds ?? 0;
  if (!isCount(elapsedSeconds)) return null;
  const winRecorded = typeof saved.winRecorded === 'boolean' ? saved.winRecorded : gameStatus === 'won';
  return { entries: saved.entries, gameStatus, elapsedSeconds, winRecorded };
}
