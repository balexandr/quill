import { useEffect, useMemo, useCallback } from 'react';
import Keyboard from './Keyboard';
import { cellKey, cellsFor } from '../hooks/useGameState';
import styles from './CrosswordGrid.module.css';

export default function CrosswordGrid({
  puzzle,
  entries,
  solvedIds,
  solvedCellKeys,
  activeWordId,
  activeCell,
  onSetActive,
  gameStatus,
  onTypeLetter,
  onClearCell,
  interactionDisabled,
  aside,
}) {
  const won = gameStatus === 'won';
  const locked = won || interactionDisabled;
  const n = puzzle.size;

  const wordsById = useMemo(() => Object.fromEntries(puzzle.words.map((w) => [w.id, w])), [puzzle]);

  // cell -> { across, down } word ids
  const owners = useMemo(() => {
    const map = {};
    for (const w of puzzle.words) {
      for (const [r, c] of cellsFor(w)) {
        const k = cellKey(r, c);
        (map[k] ||= {})[w.direction] = w.id;
      }
    }
    return map;
  }, [puzzle]);

  const numbers = useMemo(() => {
    const map = {};
    for (const w of puzzle.words) map[cellKey(w.row, w.col)] = w.number;
    return map;
  }, [puzzle]);

  const themeCells = useMemo(() => {
    const set = new Set();
    for (const w of puzzle.words) if (w.theme) for (const [r, c] of cellsFor(w)) set.add(cellKey(r, c));
    return set;
  }, [puzzle]);

  // Across clues first, then down, in number order: Tab walks this.
  const wordOrder = useMemo(() => [...puzzle.words].sort((a, b) =>
    (a.direction === b.direction ? a.number - b.number : a.direction === 'across' ? -1 : 1)), [puzzle]);

  const activeWord = activeWordId ? wordsById[activeWordId] : null;
  const activeCells = useMemo(() => new Set(activeWord ? cellsFor(activeWord).map(([r, c]) => cellKey(r, c)) : []), [activeWord]);
  const isLocked = useCallback((r, c) => solvedCellKeys.has(cellKey(r, c)), [solvedCellKeys]);

  const select = useCallback((r, c, direction) => {
    const o = owners[cellKey(r, c)];
    if (!o) return false;
    const id = o[direction] || o.across || o.down;
    onSetActive(id, { r, c });
    return true;
  }, [owners, onSetActive]);

  // Next word in order that still has an empty cell; lands on its first empty.
  const goToNextOpenWord = useCallback((fromId, step = 1) => {
    const start = wordOrder.findIndex((w) => w.id === fromId);
    for (let i = 1; i <= wordOrder.length; i++) {
      const w = wordOrder[(start + i * step + wordOrder.length * 2) % wordOrder.length];
      const empty = cellsFor(w).find(([r, c]) => !entries[cellKey(r, c)]);
      if (empty) { onSetActive(w.id, { r: empty[0], c: empty[1] }); return; }
    }
  }, [wordOrder, entries, onSetActive]);

  const handleCellClick = useCallback((r, c) => {
    if (won) return;
    const o = owners[cellKey(r, c)];
    if (!o) return;
    const same = activeCell && activeCell.r === r && activeCell.c === c;
    const dir = activeWord?.direction || 'across';
    if (same && o.across && o.down) {
      onSetActive(dir === 'across' ? o.down : o.across, { r, c });
      return;
    }
    select(r, c, dir);
  }, [won, owners, activeCell, activeWord, onSetActive, select]);

  const idxInWord = activeWord && activeCell
    ? (activeWord.direction === 'across' ? activeCell.c - activeWord.col : activeCell.r - activeWord.row)
    : -1;

  const cellAt = (w, i) => (w.direction === 'across' ? [w.row, w.col + i] : [w.row + i, w.col]);

  const typeLetter = useCallback((raw) => {
    if (locked || !activeWord || !activeCell) return;
    const letter = String(raw).slice(-1).toUpperCase();
    if (!/[A-Z]/.test(letter)) return;
    const next = { ...entries };
    if (!isLocked(activeCell.r, activeCell.c)) {
      onTypeLetter(activeCell.r, activeCell.c, letter);
      next[cellKey(activeCell.r, activeCell.c)] = letter;
    }
    // advance to the next empty cell in this word, else next open word
    for (let i = idxInWord + 1; i < activeWord.length; i++) {
      const [r, c] = cellAt(activeWord, i);
      if (!next[cellKey(r, c)]) { onSetActive(activeWord.id, { r, c }); return; }
    }
    const firstEmpty = cellsFor(activeWord).find(([r, c]) => !next[cellKey(r, c)]);
    if (firstEmpty) { onSetActive(activeWord.id, { r: firstEmpty[0], c: firstEmpty[1] }); return; }
    goToNextOpenWord(activeWord.id);
  }, [locked, activeWord, activeCell, entries, isLocked, onTypeLetter, idxInWord, onSetActive, goToNextOpenWord]);

  const doBackspace = useCallback(() => {
    if (locked || !activeWord || !activeCell) return;
    const key = cellKey(activeCell.r, activeCell.c);
    if (entries[key] && !isLocked(activeCell.r, activeCell.c)) { onClearCell(activeCell.r, activeCell.c); return; }
    if (idxInWord > 0) {
      const [r, c] = cellAt(activeWord, idxInWord - 1);
      if (!isLocked(r, c)) onClearCell(r, c);
      onSetActive(activeWord.id, { r, c });
    }
  }, [locked, activeWord, activeCell, entries, isLocked, onClearCell, idxInWord, onSetActive]);

  useEffect(() => {
    if (locked || !activeWord || !activeCell) return;
    function onKeyDown(e) {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const tag = document.activeElement?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (e.key === 'Backspace') { e.preventDefault(); doBackspace(); return; }
      const d = { ArrowUp: [-1, 0, 'down'], ArrowDown: [1, 0, 'down'], ArrowLeft: [0, -1, 'across'], ArrowRight: [0, 1, 'across'] }[e.key];
      if (d) {
        e.preventDefault();
        // first arrow press along the other axis just flips direction
        if (activeWord.direction !== d[2] && owners[cellKey(activeCell.r, activeCell.c)]?.[d[2]]) {
          select(activeCell.r, activeCell.c, d[2]);
          return;
        }
        let r = activeCell.r + d[0], c = activeCell.c + d[1];
        while (r >= 0 && c >= 0 && r < n && c < n && !owners[cellKey(r, c)]) { r += d[0]; c += d[1]; }
        if (r >= 0 && c >= 0 && r < n && c < n) select(r, c, d[2]);
        return;
      }
      if (e.key === 'Tab') { e.preventDefault(); goToNextOpenWord(activeWord.id, e.shiftKey ? -1 : 1); return; }
      if (e.key === ' ') { e.preventDefault(); handleCellClick(activeCell.r, activeCell.c); return; }
      if (e.key.length === 1 && /[a-zA-Z]/.test(e.key)) { e.preventDefault(); typeLetter(e.key); }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [locked, activeWord, activeCell, owners, n, doBackspace, select, goToNextOpenWord, handleCellClick, typeLetter]);

  const cells = [];
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      const key = cellKey(r, c);
      if (!owners[key]) { cells.push(<span key={key} className={styles.block} />); continue; }
      const letter = entries[key] || '';
      const cls = [styles.cell];
      if (activeCells.has(key)) cls.push(styles.inWord);
      if (activeCell && activeCell.r === r && activeCell.c === c && !won) cls.push(styles.active);
      if (solvedCellKeys.has(key)) cls.push(styles.solved);
      if (won && themeCells.has(key)) cls.push(styles.theme);
      cells.push(
        <button key={key} type="button" className={cls.join(' ')} onClick={() => handleCellClick(r, c)}
          aria-label={`Row ${r + 1}, column ${c + 1}${letter ? `, ${letter}` : ''}`}>
          {numbers[key] && <span className={styles.num}>{numbers[key]}</span>}
          <span className={styles.letter}>{letter}</span>
        </button>,
      );
    }
  }

  return (
    <>
      <div className={styles.play} style={{ '--n': n }}>
        <div className={styles.board}>
          {cells}
        </div>
        {aside && <div className={styles.aside}>{aside}</div>}
        <div className={styles.kb}>
          <Keyboard onKey={typeLetter} onBackspace={doBackspace} disabled={locked} />
        </div>
      </div>
    </>
  );
}
