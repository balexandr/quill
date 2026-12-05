// Quill's own definition of what counts as winning: solve time, lower is
// better (matches the 'asc' sort_direction seeded for 'quill' in
// leaderboard_games). Every game writes its own version of this; the shared
// leaderboard.js never needs to know what elapsedSeconds means.
import { formatTime } from '../lib/puzzle'

export function toLeaderboardScore(elapsedSeconds) {
  return { score: elapsedSeconds, tiebreak: null, scoreDisplay: formatTime(elapsedSeconds) }
}
