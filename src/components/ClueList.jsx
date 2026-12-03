import { IconCheckmark } from './Icons';
import styles from './ClueList.module.css';

function ClueGroup({ title, words, activeWordId, crossWordId, solvedIds, onSelect, won }) {
  if (words.length === 0) return null;
  return (
    <div className={styles.group}>
      <p className={styles.groupTitle}>{title}</p>
      <ul className={styles.list}>
        {words.map((w) => {
          const isActive = w.id === activeWordId;
          const isSolved = solvedIds.has(w.id);
          return (
            <ClueItem
              key={w.id}
              word={w}
              isActive={isActive}
              isCross={w.id === crossWordId}
              isSolved={isSolved}
              isTheme={won && !!w.theme}
              isStar={!won && !!w.theme}
              onSelect={onSelect}
            />
          );
        })}
      </ul>
    </div>
  );
}

function ClueItem({ word, isActive, isCross, isSolved, isTheme, isStar, onSelect }) {

  const classes = [styles.item];
  if (isActive) classes.push(styles.active);
  if (isCross) classes.push(styles.cross);
  if (isSolved) classes.push(styles.solved);
  if (isTheme) classes.push(styles.theme);

  return (
    <li>
      <button
        type="button"
        className={classes.join(' ')}
        onClick={() => onSelect(word.id)}
      >
        <span className={styles.itemLength}>{word.number}</span>
        <span className={styles.itemClue}>
          {isStar && <span className={styles.star} aria-label="theme answer">★ </span>}
          {word.clue || <em>clue not written yet</em>}
        </span>
        {isTheme && <span className={styles.itemTheme}>{word.answer}</span>}
        {isSolved && !isTheme && <span className={styles.itemCheck}><IconCheckmark size={13} /></span>}
      </button>
    </li>
  );
}

export default function ClueList({ puzzle, solvedIds, activeWordId, activeCell, onSelectWord, won }) {
  const active = puzzle.words.find((w) => w.id === activeWordId);
  const cross = active && activeCell && puzzle.words.find((w) => w.direction !== active.direction &&
    (w.direction === 'across' ? w.row === activeCell.r && activeCell.c >= w.col && activeCell.c < w.col + w.length
      : w.col === activeCell.c && activeCell.r >= w.row && activeCell.r < w.row + w.length));
  const crossWordId = won ? null : cross?.id;
  const across = puzzle.words.filter((w) => w.direction === 'across').sort((a, b) => a.number - b.number);
  const down = puzzle.words.filter((w) => w.direction === 'down').sort((a, b) => a.number - b.number);

  return (
    <div className={styles.container}>
      <ClueGroup title="Across" words={across} activeWordId={won ? null : activeWordId} crossWordId={crossWordId} solvedIds={solvedIds} onSelect={onSelectWord} won={won} />
      <ClueGroup title="Down" words={down} activeWordId={won ? null : activeWordId} crossWordId={crossWordId} solvedIds={solvedIds} onSelect={onSelectWord} won={won} />
    </div>
  );
}
