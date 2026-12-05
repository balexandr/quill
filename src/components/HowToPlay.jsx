import Tutorial from './Tutorial';
import styles from './HowToPlay.module.css';

// 3x3 mini: CAT / ARE / PEN across, CAP / ARE / TEN down.
const ROWS = ['CAT', 'ARE', 'PEN'];

function Grid({ cellClass = () => '', letterClass = () => '', show = () => true, num = true }) {
  return (
    <div className={styles.grid}>
      {ROWS.flatMap((row, r) => row.split('').map((ch, c) => (
        <span key={`${r}${c}`} className={`${styles.cell} ${cellClass(r, c)}`}>
          {num && r === 0 && <small className={styles.num}>{c + 1}</small>}
          {num && c === 0 && r > 0 && <small className={styles.num}>{r + 3}</small>}
          {show(r, c) && <span className={`${styles.letter} ${letterClass(r, c)}`}>{ch}</span>}
        </span>
      )))}
    </div>
  );
}

function Clue({ children, className = '' }) {
  return <div className={`${styles.clue} ${className}`}>{children}</div>;
}

function TapType() {
  const cur = [styles.cur0, styles.cur1, styles.cur2];
  const let_ = [styles.let0, styles.let1, styles.let2];
  return (
    <div className={styles.demo}>
      <Clue><b>1A</b> Pet that purrs</Clue>
      <Grid
        cellClass={(r, c) => (r === 0 ? `${styles.hl} ${cur[c]}` : '')}
        letterClass={(r, c) => let_[c]}
        show={(r) => r === 0}
      />
    </div>
  );
}

function Turn() {
  return (
    <div className={styles.demo}>
      <div className={styles.clueStack}>
        <Clue className={styles.clueA}><b>1A</b> Pet that purrs</Clue>
        <Clue className={styles.clueD}><b>1D</b> Baseball ___</Clue>
      </div>
      <Grid
        cellClass={(r, c) => {
          if (r === 0 && c === 0) return styles.cursor;
          if (r === 0) return styles.rowHl;
          if (c === 0) return styles.colHl;
          return '';
        }}
      />
    </div>
  );
}

function Theme() {
  return (
    <div className={styles.themeDemo}>
      <Grid cellClass={(r) => (r === 0 ? styles.gild : '')} />
      <div className={styles.side}>
        <span className={styles.star}>★ 1A</span>
        <span className={styles.timer}>
          0:4<span className={styles.reelBox}><span className={styles.reel}>0 1 2</span></span>
        </span>
      </div>
    </div>
  );
}

export default function HowToPlay({ onClose }) {
  const cards = [
    { demo: <TapType />, title: 'Tap and type', text: 'The clue for your word lights up.' },
    { demo: <Turn />, title: 'Tap again to turn', text: 'Switch between Across and Down.' },
    { demo: <Theme />, title: '★ is the theme', text: "Starred answers share today's theme. The clock stops when it's right." },
  ];
  return <Tutorial cards={cards} onClose={onClose} />;
}
