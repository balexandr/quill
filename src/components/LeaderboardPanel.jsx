import { useState, useEffect, useCallback, useRef } from 'react';
import {
  fetchTodayBoard, submitScore, wouldQualify, findMyRow, LEADERBOARD_SIZE,
  getSavedInitials, saveInitials,
  fetchAllTimeBoard, findMyAllTimeRow, ALLTIME_LEADERBOARD_SIZE,
} from '../utils/leaderboard';
import { getCurrentUser, onAuthStateChange, signInUrl } from '../lib/auth';
import { Avatar } from './Avatar';
import { IconClose, IconTrophy } from './Icons';
import styles from './LeaderboardPanel.module.css';

const GAME_ID = 'quill';

// pendingScore is null when opened just to browse ("View leaderboard" in
// the header); it's { score, tiebreak, scoreDisplay } when opened right
// after a win, in which case this also offers the initials prompt if the
// score currently qualifies for today's top LEADERBOARD_SIZE (Today tab).
// The All-Time tab never asks for action: a signed-in player's score is
// already submitted in the background by App.jsx's win effect (the RPC
// is safe to call unconditionally - see LEADERBOARD_DESIGN.md), this
// panel just displays the board and refetches shortly after mount so a
// just-earned spot shows up without the player doing anything.
export default function LeaderboardPanel({ dateKey, pendingScore, onClose }) {
  const [activeTab, setActiveTab] = useState('today'); // 'today' | 'alltime'

  const [board, setBoard] = useState(null);
  const [initials, setInitials] = useState(() => getSavedInitials());
  const [savedInitials, setSavedInitials] = useState(() => getSavedInitials());
  const [editing, setEditing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [outcome, setOutcome] = useState(null); // null | 'accepted' | 'missed'

  const [user, setUser] = useState(undefined); // undefined = still checking, null = signed out
  const [allTimeBoard, setAllTimeBoard] = useState(null);

  const reload = useCallback(() => {
    fetchTodayBoard(GAME_ID, dateKey).then(setBoard);
  }, [dateKey]);

  const reloadAllTime = useCallback(() => {
    fetchAllTimeBoard(GAME_ID).then(setAllTimeBoard);
  }, []);

  useEffect(() => { reload(); }, [reload]);
  useEffect(() => { reloadAllTime(); }, [reloadAllTime]);

  useEffect(() => {
    getCurrentUser().then(setUser);
    return onAuthStateChange(setUser);
  }, []);

  // The background submit from the just-finished game may not have
  // landed yet when this panel first mounts - give it a beat, then
  // refetch once so a new top-10 spot appears without a click.
  useEffect(() => {
    if (!pendingScore) return;
    const t = setTimeout(reloadAllTime, 1200);
    return () => clearTimeout(t);
  }, [pendingScore, reloadAllTime]);

  const myRow = board && findMyRow(GAME_ID, board.rows);

  // Already on today's board? Never re-prompt for initials, even if
  // the board still has fewer than LEADERBOARD_SIZE entries (that alone doesn't
  // mean YOU haven't already claimed your spot).
  const qualifies = board && pendingScore && !outcome && !myRow
    && wouldQualify(pendingScore.score, board.rows, board.config);

  const myAllTimeRow = user && allTimeBoard && findMyAllTimeRow(user.id, allTimeBoard.rows);

  // One submit path for both the typed-in form and the auto-submit below.
  // Initials are remembered on any non-error submit (not only accepted
  // ones), so a player who typed them once is never asked again.
  const submitWith = useCallback(async (ini) => {
    setSubmitting(true);
    const result = await submitScore(GAME_ID, { ...pendingScore, initials: ini });
    setSubmitting(false);
    if (result.error) {
      console.error('submitScore failed:', result.error);
      setOutcome('error');
    } else {
      setOutcome(result.accepted ? 'accepted' : 'missed');
      saveInitials(ini);
      setSavedInitials(ini);
    }
    if (result.accepted) reload();
  }, [pendingScore, reload]);

  const handleSubmit = (e) => {
    e.preventDefault();
    if (initials.length < 2 || submitting) return;
    submitWith(initials);
  };

  // Saved initials (shared noodle_initials cookie) skip the prompt: the
  // qualifying score posts straight away and the player can still hit
  // "edit". Ref guard so it fires once per panel, StrictMode included.
  const autoSubmitted = useRef(false);
  useEffect(() => {
    if (!qualifies || !savedInitials || autoSubmitted.current) return;
    autoSubmitted.current = true;
    submitWith(savedInitials);
  }, [qualifies, savedInitials, submitWith]);

  // Not tied to a score submission — just changes what prefills next
  // time, so a player who's already on the board (or never qualifies
  // again) still has a way to fix a mistyped set of initials.
  // Changes the saved initials used for the next win.
  const handleEditSave = (e) => {
    e.preventDefault();
    if (initials.length < 2) return;
    saveInitials(initials);
    setSavedInitials(initials);
    setEditing(false);
  };

  return (
    <div className={styles.overlay} onClick={onClose}>
      <div className={styles.modal} onClick={(e) => e.stopPropagation()}>
        <div className={styles.header}>
          <span className={styles.titleIcon}><IconTrophy size={24} /></span>
          <h2 className={styles.title}>Quill Leaderboard</h2>
          <button className={styles.closeBtn} onClick={onClose} aria-label="Close"><IconClose /></button>
        </div>

        <div className={styles.tabs}>
          <button
            className={`${styles.tab} ${activeTab === 'today' ? styles.tabActive : ''}`}
            onClick={() => setActiveTab('today')}
          >
            Today
          </button>
          <button
            className={`${styles.tab} ${activeTab === 'alltime' ? styles.tabActive : ''}`}
            onClick={() => setActiveTab('alltime')}
          >
            All-Time
          </button>
        </div>

        {activeTab === 'today' && (
          <div className={styles.tabBody}>
            {editing && (
              <form className={styles.initialsForm} onSubmit={handleEditSave}>
                <p className={styles.prompt}>Change your initials (2-3 letters):</p>
                <input
                  className={styles.initialsInput}
                  value={initials}
                  onChange={(e) => setInitials(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 3))}
                  maxLength={3}
                  autoFocus
                  aria-label="Your initials"
                />
                <div className={styles.editActions}>
                  <button type="submit" className={styles.submitBtn} disabled={initials.length < 2}>Save</button>
                  <button type="button" className={styles.cancelBtn} onClick={() => { setInitials(savedInitials); setEditing(false); }}>Cancel</button>
                </div>
              </form>
            )}

            {!editing && qualifies && !savedInitials && (
              <form className={styles.initialsForm} onSubmit={handleSubmit}>
                <p className={styles.prompt}>Top {LEADERBOARD_SIZE}! Enter your initials (2-3 letters):</p>
                <input
                  className={styles.initialsInput}
                  value={initials}
                  onChange={(e) => setInitials(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 3))}
                  maxLength={3}
                  autoFocus
                  aria-label="Your initials"
                />
                <button type="submit" className={styles.submitBtn} disabled={initials.length < 2 || submitting}>
                  {submitting ? 'Saving…' : 'Submit'}
                </button>
              </form>
            )}

            {!editing && qualifies && savedInitials && (
              <p className={styles.prompt}>Top {LEADERBOARD_SIZE}! Posting as <strong>{savedInitials}</strong>…</p>
            )}

            {!editing && !qualifies && savedInitials && (
              <div className={styles.playingAs}>
                <span>{outcome === 'accepted' ? `Top ${LEADERBOARD_SIZE}! Posted as ` : 'Playing as '}<strong>{savedInitials}</strong></span>
                <button type="button" className={styles.editLink} onClick={() => setEditing(true)}>edit</button>
              </div>
            )}

            {outcome === 'missed' && (
              <p className={styles.outcomeMissed}>Someone beat you to that spot just now, so close.</p>
            )}

            {outcome === 'error' && (
              <p className={styles.outcomeMissed}>Couldn't save your score — try again in a bit.</p>
            )}

            {!board && <p className={styles.loading}>Loading…</p>}

            {board && (
              <ol className={styles.list}>
                {board.rows.length === 0 && <li className={styles.empty}>No scores yet today. Be the first.</li>}
                {board.rows.map((row, i) => (
                  <li key={`${row.initials}-${i}`} className={`${styles.row} ${row === myRow ? styles.rowMine : ''}`}>
                    <span className={styles.rank}>{i + 1}</span>
                    <span className={styles.initials}>{row.initials}</span>
                    <span className={styles.score}>{row.score_display}</span>
                  </li>
                ))}
              </ol>
            )}
          </div>
        )}

        {activeTab === 'alltime' && (
          <div className={styles.tabBody}>
            {user === undefined && <p className={styles.loading}>Loading…</p>}

            {user === null && (
              <div className={styles.signinBox}>
                <p className={styles.prompt}>Sign in to get on the all-time board</p>
                <p className={styles.signinSub}>Shows your own chosen name, never resets, top {ALLTIME_LEADERBOARD_SIZE} only. Once you're signed in, a qualifying score is added automatically - nothing to submit.</p>
                <a className={styles.submitBtn} href={signInUrl(location.href)}>Sign in</a>
              </div>
            )}

            {user && pendingScore && !myAllTimeRow && (
              <p className={styles.signinSub}>Your score was submitted automatically. It'll show up here if it made the top {ALLTIME_LEADERBOARD_SIZE}.</p>
            )}

            {!allTimeBoard && <p className={styles.loading}>Loading…</p>}

            {allTimeBoard?.error && (
              <p className={styles.outcomeMissed}>
                Couldn't load the all-time board — try again in a bit.
                <br /><span className={styles.errorDetail}>{allTimeBoard.error}</span>
              </p>
            )}

            {allTimeBoard && !allTimeBoard.error && (
              <ol className={styles.list}>
                {allTimeBoard.rows.length === 0 && <li className={styles.empty}>No all-time scores yet. Be the first.</li>}
                {allTimeBoard.rows.map((row, i) => (
                  <li key={`${row.user_id}-${i}`} className={`${styles.row} ${row === myAllTimeRow ? styles.rowMine : ''}`}>
                    <span className={styles.rank}>{i + 1}</span>
                    <Avatar id={row.avatar_id} size={22} />
                    <span className={styles.initials}>{row.display_name}</span>
                    <span className={styles.score}>{row.score_display}</span>
                  </li>
                ))}
              </ol>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
