# Quill: Daily Mini Crossword

A daily mini crossword with a twist: two or three answers in every grid share a hidden category. Spot the link and those answers turn gold when you finish. 5x5 Sunday to Friday, a bigger 6x6 on Saturday.

Formerly **Sprout** (a crossword that grew as you solved it). The repo is now [balexandr/quill](https://github.com/balexandr/quill). Internal ids (`sprout` localStorage keys, leaderboard id, share-all id) keep the old name so stats and history carry over. Design notes: [GAME_DESIGN.md](GAME_DESIGN.md).

Part of the [NoodleGames](https://noodlegames.co) family.

---

## How to play

- Tap a square and type. The clue for the highlighted word shows above the grid.
- Tap the same square again to switch between Across and Down. Arrows, Tab and Space work on a keyboard.
- Typing jumps to the next empty square; a finished word jumps to the next open clue.
- A correct word locks in. The timer stops the instant every square is right.
- Resets daily at **midnight ET**.

## Sharing

After a solve, share your time, grid size and the day's category, no spoilers. Once you've finished at least one NoodleGame today, a **Share all completed** button appears in the footer.

## Stack

React + Vite · CSS Modules · localStorage · GitHub Pages · live at quill.noodlegames.co

## Puzzles

485 puzzles from **December 3, 2026** (Quill #1) through **March 31, 2028**, in `src/data/puzzles.json` keyed by date.

- `scripts/fill-words.json`: hand-vetted common words for fill (no abbreviations, names or crosswordese).
- `scripts/themes/mini-*.txt`, `big-*.txt`: one category per day with 5-14 candidate theme answers and clues. Lint with `node scripts/check-themes.mjs`.
- `scripts/generate-puzzles.mjs`: picks a block layout, gives 2-3 slots the day's theme answers as options, fills the rest by constraint propagation. Fill words rest 21 days, theme answers 60, categories never repeat. Append-only: `node scripts/generate-puzzles.mjs --to=YYYY-MM-DD`.
- `scripts/fill-clues.json` + `scripts/apply-clues.mjs`: clues for every fill word.
- `scripts/validate.mjs`: checks every grid, clue, cooldown and date.
