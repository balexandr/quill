import { useState, useEffect, useRef } from 'react';
import { useGameState } from './hooks/useGameState';
import { useStats } from './hooks/useStats';
import CrosswordGrid from './components/CrosswordGrid';
import ClueList from './components/ClueList';
import WinScreen from './components/WinScreen';
import HowToPlay from './components/HowToPlay';
import StatsScreen from './components/StatsScreen';
import LeaderboardPanel from './components/LeaderboardPanel';
import styles from './App.module.css';
import { GameLogo } from './components/GameLogo';
import { NoodleLogoIcon } from './components/NoodleLogo';
import { recordTodayShare, getCompletedTodayCount, shareAllCompleted, TOTAL_GAMES } from './utils/shareAll';
import { toLeaderboardScore } from './utils/leaderboardScore';
import { fetchTodayBoard, findMyRow, wouldQualify, submitAllTimeScore } from './utils/leaderboard';
import { getCurrentUser } from './lib/auth';
import { IconCheckmark, IconShare, IconQuill, IconLeaderboard, IconTrophy } from './components/Icons';
import { recordHistory } from './lib/history';
import { formatTime } from './lib/puzzle';
import Presence from './components/Presence';
import { haptic } from './utils/haptics';
import BugReport from './components/BugReport';
import { useShareAllCard } from './utils/useShareAllCard';

// Win sheet waits so the board's solve celebration plays first.
const WIN_SHEET_DELAY = 900;

// New key for the Quill relaunch (rules changed), so everyone sees How to Play once more.
const HOW_TO_PLAY_KEY = 'quill-how-to-play-seen';

export default function App() {
  const {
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
  } = useGameState();

  const { stats, recordGame } = useStats(dateKey);

  const [showHowToPlay, setShowHowToPlay] = useState(false);
  const [showStats, setShowStats] = useState(false);
  const [showLeaderboard, setShowLeaderboard] = useState(false);
  const [winDismissed, setWinDismissed] = useState(false);
  const [activeWordId, setActiveWordId] = useState(null);
  const [activeCell, setActiveCell] = useState(null);
  const [shareAllCount, setShareAllCount] = useState(0);
  const [shareAllCopied, setShareAllCopied] = useState(false);
  const currentYear = new Date().getFullYear();

  useEffect(() => {
    try {
      if (!localStorage.getItem(HOW_TO_PLAY_KEY)) setShowHowToPlay(true);
    } catch {}
  }, []);

  // Brief heads-up when the background all-time submit lands a spot.
  const [allTimeRank, setAllTimeRank] = useState(null);
  useEffect(() => {
    if (allTimeRank == null) return;
    const t = setTimeout(() => setAllTimeRank(null), 4500);
    return () => clearTimeout(t);
  }, [allTimeRank]);

  const dismissHowToPlay = () => {
    setShowHowToPlay(false);
    try { localStorage.setItem(HOW_TO_PLAY_KEY, '1'); } catch {}
  };

  // One-time win side effects. winRecorded is saved with the game, so a
  // reload of an already-won day doesn't record, submit or pop the board again.
  // The ref also covers StrictMode's double effect run in dev.
  const [checkLeaderboard, setCheckLeaderboard] = useState(false);
  const winHandledFor = useRef(null);
  useEffect(() => {
    if (gameStatus !== 'won' || winRecorded || winHandledFor.current === dateKey) return;
    winHandledFor.current = dateKey;
    markWinRecorded();
    recordGame(dateKey, elapsedSeconds);
    recordTodayShare('quill', dateKey, generateShareText());
    recordHistory('quill', 'won', `${toLeaderboardScore(elapsedSeconds).scoreDisplay} · ${puzzle.size}x${puzzle.size}`);
    haptic('success');
    // Fire-and-forget all-time submission for signed-in players, same as
    // Tandem. The RPC no-ops if it isn't a personal best or top 10.
    getCurrentUser().then((user) => {
      if (!user) return;
      // All-time mixes 5x5 and 6x6 days, so the row shows which grid it was.
      const s = toLeaderboardScore(elapsedSeconds);
      submitAllTimeScore('quill', { ...s, scoreDisplay: `${s.scoreDisplay} · ${puzzle.size}x${puzzle.size}` })
        .then((result) => {
          if (result.error) { console.error('submitAllTimeScore failed:', result.error); return; }
          if (result.accepted) setAllTimeRank(result.rank);
        })
        .catch((err) => console.error('submitAllTimeScore failed:', err));
    });
    setCheckLeaderboard(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gameStatus, winRecorded, dateKey]);

  // Auto-opens the leaderboard (initials prompt included) a beat after
  // a qualifying win, instead of making the player click "today's
  // leaderboard" to find out they made the cut.
  useEffect(() => {
    if (!checkLeaderboard) return;
    const t = setTimeout(() => {
      setCheckLeaderboard(false);
      const pending = toLeaderboardScore(elapsedSeconds);
      fetchTodayBoard('quill', dateKey).then((board) => {
        if (!board.config) return;
        if (findMyRow('quill', board.rows)) return;
        if (wouldQualify(pending.score, board.rows, board.config)) {
          setShowLeaderboard(true);
        }
      });
    }, 2000);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [checkLeaderboard]);

  useEffect(() => {
    setShareAllCount(getCompletedTodayCount(dateKey));
  }, [gameStatus, dateKey]);

  const shareAllCard = useShareAllCard(dateKey, shareAllCount);
  const handleShareAll = async () => {
    if (await shareAllCard.share()) return;
    const outcome = await shareAllCompleted(dateKey);
    if (outcome !== 'copied') return;
    setShareAllCopied(true);
    setTimeout(() => setShareAllCopied(false), 2500);
  };

  // Start on 1-Across, and again when a new day's puzzle loads.
  useEffect(() => {
    setWinDismissed(false);
    if (!puzzle) return;
    const first = puzzle.words.find((w) => w.direction === 'across') || puzzle.words[0];
    setActiveWordId(first.id);
    setActiveCell({ r: first.row, c: first.col });
  }, [puzzle]);

  const handleSetActive = (wordId, cell) => {
    setActiveWordId(wordId);
    setActiveCell(cell);
  };

  const handleSelectClue = (wordId) => {
    const word = puzzle.words.find((w) => w.id === wordId);
    if (!word) return;
    setActiveWordId(wordId);
    setActiveCell({ r: word.row, c: word.col });
  };

  const footer = (
    <footer className={styles.footer}>
      <a href="https://noodlegames.co" target="_blank" rel="noopener noreferrer" className={styles.footerLogo}>
        <NoodleLogoIcon size={18} /> NoodleGames
      </a>
      {shareAllCount > 0 && (
        <button
          className={`${styles.footerShareAll} ${shareAllCopied ? styles.copied : ''}`}
          onClick={handleShareAll}
        >
          {shareAllCopied
            ? <><IconCheckmark size={13} /> Copied</>
            : <><IconShare size={13} /> Share all completed ({shareAllCount}/{TOTAL_GAMES})</>}
        </button>
      )}
      <BugReport game="Quill" />
      <a href="https://noodlegames.co/privacy" target="_blank" rel="noopener noreferrer" className={styles.footerPrivacy}>Privacy Policy</a>
      <span className={styles.footerCopy}>© {currentYear} NoodleGames.co</span>
    </footer>
  );

  const Logo = () => (
    <h1 className={styles.logo}>
      <GameLogo />
      <span className={styles.logoText}>Quill</span>
    </h1>
  );

  if (!initialized) return null;

  if (!puzzle) {
    return (
      <div className={styles.container}>
        <header className={styles.header}>
          <div className={styles.headerLeft}><Logo /></div>
        </header>
        <div className={styles.noPuzzle}>
          <span className={styles.noPuzzleEmoji}><IconQuill size={44} /></span>
          <p>No puzzle for today yet.</p>
          <p className={styles.muted}>Check back tomorrow!</p>
        </div>
        {footer}
      </div>
    );
  }

  return (
    <div className={styles.container}>
      <header className={styles.header}>
        <div className={styles.headerLeft}>
          <Logo />
          {puzzleNumber > 0 && <span className={styles.puzzleNumber}>#{puzzleNumber}</span>}
        </div>
        <div className={styles.headerRight}>
          <button className={styles.iconButton} onClick={() => setShowLeaderboard(true)} aria-label="Leaderboard">
            <IconLeaderboard size={20} />
          </button>
          <button className={styles.iconButton} onClick={() => setShowStats(true)} aria-label="Statistics">
            <svg className={styles.statsIcon} viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
              <path d="M4 20H20" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
              <rect x="6" y="11" width="2.8" height="7" rx="1" fill="currentColor" />
              <rect x="10.6" y="7" width="2.8" height="11" rx="1" fill="currentColor" opacity="0.9" />
              <rect x="15.2" y="4" width="2.8" height="14" rx="1" fill="currentColor" opacity="0.8" />
            </svg>
          </button>
          <button className={styles.iconButton} onClick={() => setShowHowToPlay(true)} aria-label="How to play">?</button>
        </div>
      </header>

      <main className={styles.main}>
        {puzzle.category && (
          <div className={styles.categoryBadge}>
            <span className={styles.categoryLabel}>Today's theme</span>
            <span className={styles.categoryName}>{puzzle.category}</span>
            <span className={styles.categoryHint}><span className={styles.categoryStar}>★</span> clues fit the theme</span>
          </div>
        )}

        <div className={styles.statusBar}>
          <div className={styles.timerBlock}>
            <span className={styles.timerLabel}>Time</span>
            <span className={`${styles.timerValue} ${!timerRunning && gameStatus === 'playing' ? styles.timerPaused : ''}`}>
              {formatTime(elapsedSeconds)}
            </span>
          </div>
        </div>

        <CrosswordGrid
          puzzle={puzzle}
          entries={entries}
          solvedIds={solvedIds}
          solvedCellKeys={solvedCellKeys}
          activeWordId={activeWordId}
          activeCell={activeCell}
          onSetActive={handleSetActive}
          gameStatus={gameStatus}
          onTypeLetter={(r, c, letter) => setCellLetter(r, c, letter)}
          onClearCell={(r, c) => setCellLetter(r, c, null)}
          interactionDisabled={showHowToPlay || showStats || showLeaderboard}
          aside={
            <ClueList
              puzzle={puzzle}
              solvedIds={solvedIds}
              activeWordId={activeWordId}
              activeCell={activeCell}
              onSelectWord={handleSelectClue}
              won={gameStatus === 'won'}
            />
          }
        />
      </main>

      <Presence show={gameStatus === 'won' && !winDismissed} delay={WIN_SHEET_DELAY}>{() => (
        <WinScreen
          puzzle={puzzle}
          puzzleNumber={puzzleNumber}
          elapsedSeconds={elapsedSeconds}
          generateShareText={generateShareText}
          stats={stats}
          onDismiss={() => setWinDismissed(true)}
          onViewLeaderboard={() => setShowLeaderboard(true)}
        />
      )}</Presence>

      {allTimeRank != null && (
        <div className={styles.allTimeToast} role="status">
          <IconTrophy size={18} />
          <span>You're #{allTimeRank} on the All-Time board!</span>
        </div>
      )}

      <Presence show={showHowToPlay}>{() => <HowToPlay onClose={dismissHowToPlay} />}</Presence>
      <Presence show={showStats}>{() => <StatsScreen stats={stats} onClose={() => setShowStats(false)} />}</Presence>
      <Presence show={showLeaderboard}>{() => (
        <LeaderboardPanel
          dateKey={dateKey}
          pendingScore={gameStatus === 'won' ? toLeaderboardScore(elapsedSeconds) : null}
          onClose={() => setShowLeaderboard(false)}
        />
      )}</Presence>

      {footer}
    </div>
  );
}
