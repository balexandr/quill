import { useState, useCallback, useEffect, useRef, useMemo } from 'react';
import puzzles from '../data/puzzles.json';

// Storage keys keep the old "sprout" prefix on purpose: stats, streaks and
// the leaderboard id all carry over from before the Quill rename.
const STORAGE_KEY = 'sprout-game-state';
// Quill #1 is 2026-12-03, the first day of the mini crossword format.
const EPOCH = '2026-12-03';

function getTodayKey() {
  // Dev only: ?date=YYYY-MM-DD previews any day's puzzle.
  if (import.meta.env.DEV) {
    const d = new URLSearchParams(window.location.search).get('date');
    if (d && /^\d{4}-\d{2}-\d{2}$/.test(d)) return d;
  }
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(new Date());
}

export function cellKey(r, c) { return `${r},${c}`; }

export function cellsFor(word) {
  const out = [];
  for (let k = 0; k < word.length; k++) {
    const [r, c] = word.direction === 'across' ? [word.row, word.col + k] : [word.row + k, word.col];
    out.push([r, c, k]);
  }
  return out;
}

// Cheap content fingerprint so a stale save from a puzzle that got edited
// after someone may have already played it can never silently carry over.
function contentFingerprint(puzzle) {
  return puzzle.words.map((w) => w.answer).join('|');
}

function loadState(dateKey, fingerprint) {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const saved = JSON.parse(raw);
    if (saved.dateKey !== dateKey) return null;
    if (saved.fingerprint !== fingerprint) return null;
    return saved;
  } catch { return null; }
}

function saveState(state) {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch {}
}

export function useGameState() {
  const dateKey = getTodayKey();
  const puzzle = puzzles[dateKey] || null;
  const puzzleNumber = Math.floor((new Date(dateKey) - new Date(EPOCH)) / 86400000) + 1;
  const fingerprint = puzzle ? contentFingerprint(puzzle) : null;

  const [entries, setEntriesState] = useState({});
  const [gameStatus, setGameStatus] = useState('playing');
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [timerRunning, setTimerRunning] = useState(false);
  const [initialized, setInitialized] = useState(false);

  const timerRef = useRef(null);
  const elapsedRef = useRef(0);

  useEffect(() => {
    if (timerRunning) {
      timerRef.current = setInterval(() => {
        elapsedRef.current += 1;
        setElapsedSeconds(elapsedRef.current);
      }, 1000);
    } else {
      clearInterval(timerRef.current);
    }
    return () => clearInterval(timerRef.current);
  }, [timerRunning]);

  useEffect(() => {
    if (!puzzle) { setInitialized(true); return; }
    const saved = loadState(dateKey, fingerprint);
    if (saved && saved.entries) {
      setEntriesState(saved.entries);
      setGameStatus(saved.gameStatus || 'playing');
      elapsedRef.current = saved.elapsedSeconds || 0;
      setElapsedSeconds(elapsedRef.current);
      if ((saved.gameStatus || 'playing') === 'playing') setTimerRunning(true);
    } else {
      setTimerRunning(true);
    }
    setInitialized(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dateKey]);

  useEffect(() => {
    if (!initialized || !puzzle) return;
    saveState({ dateKey, fingerprint, entries, gameStatus, elapsedSeconds });
  }, [entries, gameStatus, elapsedSeconds, initialized, dateKey, fingerprint, puzzle]);

  const solvedIds = useMemo(() => {
    const set = new Set();
    if (!puzzle) return set;
    for (const w of puzzle.words) {
      let solved = true;
      for (const [r, c, k] of cellsFor(w)) {
        if (entries[cellKey(r, c)] !== w.answer[k]) { solved = false; break; }
      }
      if (solved) set.add(w.id);
    }
    return set;
  }, [puzzle, entries]);

  const won = useMemo(() => !!puzzle && puzzle.words.every((w) => solvedIds.has(w.id)), [puzzle, solvedIds]);

  // Cells of a solved word lock at the state layer, so a finished word
  // can't be torn apart from any input path.
  const solvedCellKeys = useMemo(() => {
    const set = new Set();
    if (!puzzle) return set;
    for (const w of puzzle.words) {
      if (!solvedIds.has(w.id)) continue;
      for (const [r, c] of cellsFor(w)) set.add(cellKey(r, c));
    }
    return set;
  }, [puzzle, solvedIds]);

  useEffect(() => {
    if (won && gameStatus === 'playing') {
      setGameStatus('won');
      setTimerRunning(false);
    }
  }, [won, gameStatus]);

  const setCellLetter = useCallback((r, c, letter) => {
    if (gameStatus !== 'playing') return;
    if (solvedCellKeys.has(cellKey(r, c))) return;
    setEntriesState((prev) => {
      const key = cellKey(r, c);
      if (letter === null) {
        if (!(key in prev)) return prev;
        const next = { ...prev };
        delete next[key];
        return next;
      }
      if (prev[key] === letter) return prev;
      return { ...prev, [key]: letter };
    });
  }, [gameStatus, solvedCellKeys]);

  const generateShareText = useCallback(() => {
    if (!puzzle) return '';
    const mm = String(Math.floor(elapsedSeconds / 60)).padStart(2, '0');
    const ss = String(elapsedSeconds % 60).padStart(2, '0');
    return `Quill #${puzzleNumber} ✒️\n⏱ ${mm}:${ss}  •  ${puzzle.size}x${puzzle.size} "${puzzle.category}"`;
  }, [puzzle, elapsedSeconds, puzzleNumber]);

  return {
    puzzle,
    dateKey,
    puzzleNumber,
    initialized,
    entries,
    setCellLetter,
    solvedIds,
    solvedCellKeys,
    gameStatus,
    elapsedSeconds,
    timerRunning,
    generateShareText,
  };
}
