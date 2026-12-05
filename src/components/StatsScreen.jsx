import { IconClose } from './Icons';
import { formatTime } from '../lib/puzzle';
import styles from './StatsScreen.module.css';

// Every finished game is a win (there's no way to lose), so a win rate would
// always read 100%. Average time takes that tile instead.
export default function StatsScreen({ stats, onClose }) {
  const avgTime = stats.gamesPlayed > 0 ? Math.round(stats.totalTime / stats.gamesPlayed) : null;

  return (
    <div className={styles.overlay} onClick={onClose}>
      <div className={styles.modal} onClick={(e) => e.stopPropagation()}>
        <div className={styles.header}>
          <h2 className={styles.title}>Statistics</h2>
          <button className={styles.closeBtn} onClick={onClose} aria-label="Close"><IconClose /></button>
        </div>

        <div className={styles.statsGrid}>
          <div className={styles.statItem}>
            <span className={styles.statValue}>{stats.gamesPlayed}</span>
            <span className={styles.statLabel}>Played</span>
          </div>
          <div className={styles.statItem}>
            <span className={styles.statValue}>{formatTime(avgTime)}</span>
            <span className={styles.statLabel}>Avg time</span>
          </div>
          <div className={styles.statItem}>
            <span className={styles.statValue}>{stats.currentStreak}</span>
            <span className={styles.statLabel}>Streak</span>
          </div>
          <div className={styles.statItem}>
            <span className={styles.statValue}>{stats.maxStreak}</span>
            <span className={styles.statLabel}>Best streak</span>
          </div>
        </div>

        <div className={styles.timeStats}>
          <div className={styles.timeItem}>
            <span className={styles.timeLabel}>Best time</span>
            <span className={styles.timeValue}>{formatTime(stats.bestTime)}</span>
          </div>
        </div>

        <button className={styles.doneButton} onClick={onClose}>Done</button>
      </div>
    </div>
  );
}
