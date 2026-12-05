# Quill: Daily Mini Crossword

A daily mini crossword with a twist: two or three answers in every grid share a hidden category. Spot the link and those answers turn gold when you finish. 5x5 Sunday to Friday, a bigger 6x6 on Saturday.

Live at [quill.noodlegames.co](https://quill.noodlegames.co). Part of the [NoodleGames](https://noodlegames.co) family. Design notes: [GAME_DESIGN.md](GAME_DESIGN.md).

Formerly **Sprout**. Internal ids (`sprout-stats` and `sprout-game-state` localStorage keys) keep the old name so stats and streaks carry over. Don't rename them.

## How to play

- Tap a square and type. The clue for the highlighted word is lit up in the clue list beside the grid; ★ marks theme clues.
- Tap the same square again to switch between Across and Down. Arrows, Tab, Shift+Tab and Space work on a keyboard.
- Typing jumps to the next empty square; a finished word jumps to the next open clue.
- A correct word locks in. The timer stops the instant every square is right. No submit button.
- A new puzzle every day at **midnight ET**.

After a solve, share your time, grid size and the day's category (no spoilers) by text or clipboard. Once you've finished at least one NoodleGame today, a **Share all completed** button appears in the footer. Signed-in players also land on the all-time leaderboard; anyone can post initials to today's top 3.

## Development

```sh
npm install
npm run dev        # local dev server; add ?date=YYYY-MM-DD to preview any day
npm test           # Vitest: game logic, stats, and an integrity check of every puzzle
npm run validate   # full puzzle bank check (grids, clues, cooldowns, dates)
npm run build      # production build to dist/
npm run deploy     # build and publish dist/ to GitHub Pages
```

Leaderboard and accounts need `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in `.env` (see `.env.example`). Without them the game runs fine and the leaderboard stays empty.

Stack: React 19, Vite, CSS Modules, localStorage, Supabase (leaderboard), GitHub Pages.

## Puzzles

485 puzzles from **2026-12-03** (Quill #1) through **2028-03-31**, in `src/data/puzzles.json` keyed by date. Grids from 2026-12-05 on use real crossword layouts with black squares inside the grid (rules in GAME_DESIGN.md).

| File | Purpose |
| --- | --- |
| `scripts/fill-words.json` | Hand-vetted common words for fill (no abbreviations, names or crosswordese). |
| `scripts/themes/mini-*.txt`, `big-*.txt` | One category per block (`# Title`, then `ANSWER: clue`). Lint: `node scripts/check-themes.mjs [--fix]`. |
| `scripts/generate-puzzles.mjs` | Picks a block layout, gives 2-3 slots the day's theme answers, fills the rest by constraint propagation. Fill words rest 21 days, theme answers 60, categories never repeat. Append-only: `npm run generate-puzzles -- --to=YYYY-MM-DD`. |
| `scripts/fill-clues.txt`, `scripts/apply-clues.mjs` | One clue per fill word; `node scripts/apply-clues.mjs [--list]` writes them into the puzzle file. Run after generating. |
| `scripts/validate.mjs` | Checks every grid, clue, cooldown and date (`npm run validate`). |
| `scripts/generate-og-image.mjs` | Builds `public/og-image.png`. |

Never regenerate a date players have already seen: saved progress is tied to that day's answers.

## Project structure

```
src/
  App.jsx               header, footer, modals, win side effects
  hooks/useGameState.js today's puzzle, entries, timer, saved game
  hooks/useStats.js     streaks and times in localStorage
  lib/puzzle.js         pure logic: dates, numbering, grid, share text, save checks
  lib/stats.js          pure logic: win/streak updates
  lib/                  supabase client, auth, play history
  utils/                leaderboard and Share All (shared across NoodleGames)
  components/           grid, clues, keyboard, win/stats/how-to-play/leaderboard modals
  data/puzzles.json     the puzzle bank
scripts/                puzzle generation and validation
```
