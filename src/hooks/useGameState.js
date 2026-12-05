import { useState, useCallback, useEffect, useRef, useMemo } from 'react';
import puzzles from '../data/puzzles.json';
import {
  easternDateKey, getPuzzleNumber, cellKey, cellsFor,
  solvedWordIds, buildShareText, contentFingerprint, parseSavedState, freshGame,
} from '../lib/puzzle';

// Keeps the old "sprout" prefix on purpose so in-progress games carry over.
const STORAGE_KEY = 'sprout-game-state';
// How often an open tab checks whether the ET day has rolled over.
const DAY_CHECK_MS = 15000;

function getTodayKey() {
  // Dev only: ?date=YYYY-MM-DD previews any day's puzzle.
  if (import.meta.env.DEV) {
    const d = new URLSearchParams(window.location.search).get('date');
    if (d && /^\d{4}-\d{2}-\d{2}$/.test(d)) return d;
  }
  return easternDateKey();
}

function loadState(dateKey, fingerprint) {
  try { return parseSavedState(localStorage.getItem(STORAGE_KEY), dateKey, fingerprint); } catch { return null; }
}

function saveState(state) {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch {}
}

export function useGameState() {
  const [dateKey, setDateKey] = useState(getTodayKey);
  const puzzle = puzzles[dateKey] || null;
  const puzzleNumber = getPuzzleNumber(dateKey);
  const fingerprint = puzzle ? contentFingerprint(puzzle) : null;

  const [entries, setEntriesState] = useState({});
  const [gameStatus, setGameStatus] = useState('playing');
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [timerRunning, setTimerRunning] = useState(false);
  const [winRecorded, setWinRecorded] = useState(false);
  // The day whose game is in state. Differs from dateKey for the one render
  // after midnight, before the new day's game loads.
  const [loadedKey, setLoadedKey] = useState(null);
  const initialized = loadedKey !== null;
  const current = loadedKey === dateKey;

  const timerRef = useRef(null);
  const elapsedRef = useRef(0);

  // A tab left open past midnight ET moves on to the new day's puzzle.
  useEffect(() => {
    const check = () => setDateKey(getTodayKey());
    const id = setInterval(check, DAY_CHECK_MS);
    document.addEventListener('visibilitychange', check);
    window.addEventListener('focus', check);
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', check);
      window.removeEventListener('focus', check);
    };
  }, []);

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

  // Load the day's save, or start fresh. Runs on mount and on every new day.
  useEffect(() => {
    const game = (puzzle && loadState(dateKey, fingerprint)) || freshGame();
    setEntriesState(game.entries);
    setGameStatus(game.gameStatus);
    elapsedRef.current = game.elapsedSeconds;
    setElapsedSeconds(game.elapsedSeconds);
    setWinRecorded(game.winRecorded);
    setTimerRunning(!!puzzle && game.gameStatus === 'playing');
    setLoadedKey(dateKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dateKey]);

  useEffect(() => {
    if (!current || !puzzle) return;
    saveState({ dateKey, fingerprint, entries, gameStatus, elapsedSeconds, winRecorded });
  }, [entries, gameStatus, elapsedSeconds, winRecorded, current, dateKey, fingerprint, puzzle]);

  const solvedIds = useMemo(() => solvedWordIds(puzzle, entries), [puzzle, entries]);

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
    if (current && won && gameStatus === 'playing') {
      setGameStatus('won');
      setTimerRunning(false);
    }
  }, [current, won, gameStatus]);

  const markWinRecorded = useCallback(() => setWinRecorded(true), []);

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

  const generateShareText = useCallback(
    () => buildShareText(puzzle, puzzleNumber, elapsedSeconds),
    [puzzle, elapsedSeconds, puzzleNumber],
  );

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
    winRecorded,
    markWinRecorded,
  };
}
