import { IconTap, IconToggleDirection, IconFlag, IconQuill } from './Icons';
import styles from './HowToPlay.module.css';

// A 3x3 word square: CAT / ARE / PEN across, CAP / ARE / TEN down.
const EXAMPLE = [
  ['C', 'A', 'T'],
  ['A', 'R', 'E'],
  ['P', 'E', 'N'],
];

export default function HowToPlay({ onClose }) {
  return (
    <div className={styles.overlay} onClick={onClose}>
      <div className={styles.modal} onClick={(e) => e.stopPropagation()}>
        <h2 className={styles.title}>How to Play</h2>
        <p className={styles.intro}>A daily mini crossword. 5x5 most days, a bigger 6x6 on Saturdays.</p>

        <div className={styles.steps}>
          <div className={styles.step}>
            <span className={styles.stepIcon}><IconTap /></span>
            <div>
              <p className={styles.stepTitle}>Tap a square, type a letter</p>
              <p className={styles.stepDesc}>The clue for the highlighted word lights up beside the grid. Typing jumps to the next empty square.</p>
            </div>
          </div>
          <div className={styles.step}>
            <span className={styles.stepIcon}><IconToggleDirection /></span>
            <div>
              <p className={styles.stepTitle}>Tap again to switch direction</p>
              <p className={styles.stepDesc}>Flip between Across and Down. On a keyboard, arrows and Tab move you around.</p>
            </div>
          </div>
          <div className={styles.step}>
            <span className={styles.stepIcon}><IconQuill /></span>
            <div>
              <p className={styles.stepTitle}>Crack the theme</p>
              <p className={styles.stepDesc}>Clues marked ★ fit today's theme. The rest are regular crossword answers. Theme answers light up when you finish.</p>
            </div>
          </div>
          <div className={styles.step}>
            <span className={styles.stepIcon}><IconFlag /></span>
            <div>
              <p className={styles.stepTitle}>Beat the clock</p>
              <p className={styles.stepDesc}>The timer stops the instant every square is right. No submit button.</p>
            </div>
          </div>
        </div>

        <div className={styles.example}>
          <p className={styles.exampleLabel}>Example</p>
          <div className={styles.exampleGrid}>
            {EXAMPLE.map((row, r) => (
              <div key={r} className={styles.exRow}>
                {row.map((letter, c) => (
                  <span key={c} className={`${styles.exCell} ${r === 0 ? styles.exCellHighlight : ''}`}>{letter}</span>
                ))}
              </div>
            ))}
          </div>
          <p className={styles.exampleCaption}>Across and Down answers share letters, so solving one helps with the other. Here: CAT, ARE, PEN across and CAP, ARE, TEN down.</p>
        </div>

        <button className={styles.playButton} onClick={onClose}>
          Start playing
        </button>
      </div>
    </div>
  );
}
