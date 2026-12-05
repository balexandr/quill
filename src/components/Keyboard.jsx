import styles from './Keyboard.module.css';

// On-screen QWERTY keyboard, the only touch input surface (no native mobile
// keyboard, which yanked the viewport around). Physical keyboards are handled
// by a window-level keydown listener in CrosswordGrid.
const ROWS = [
  ['Q', 'W', 'E', 'R', 'T', 'Y', 'U', 'I', 'O', 'P'],
  ['A', 'S', 'D', 'F', 'G', 'H', 'J', 'K', 'L'],
  ['Z', 'X', 'C', 'V', 'B', 'N', 'M'],
];

export default function Keyboard({ onKey, onBackspace, disabled }) {
  return (
    <div className={styles.keyboard} role="group" aria-label="On-screen keyboard">
      {ROWS.map((row, i) => (
        <div key={i} className={styles.row}>
          {row.map((letter) => (
            <button
              key={letter}
              type="button"
              className={styles.key}
              disabled={disabled}
              onClick={() => onKey(letter)}
            >
              {letter}
            </button>
          ))}
          {i === 2 && (
            <button
              type="button"
              className={`${styles.key} ${styles.backspace}`}
              disabled={disabled}
              aria-label="Backspace"
              onClick={onBackspace}
            >
              ⌫
            </button>
          )}
        </div>
      ))}
    </div>
  );
}
