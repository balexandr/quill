# Quill: Daily Mini Crossword (formerly Sprout)

Decided 2026-12-02. Replaces Sprout's "grows as you solve" mechanic with a
standard mini crossword. Repo and folder renamed to `quill`.

## Game

- Classic mini crossword: square grid with black squares, Across and Down clues.
- **Size:** 5x5 every day, **6x6 on Saturday**. (7x7 was tried: with only common,
  clean words most 7x7 grids provably have no fill, so Saturday is 6x6.)
- Whole grid visible from the start. No seed word, no reveal, no growing.
- **Grid shapes (from 2026-12-05):** real crossword layouts, not a solid block
  with shaved corners. Every grid has at least one black square floating inside
  (its black clump never touches the border). Rules: every word is 3+ letters,
  no 2-letter runs, a white square may sit in only one word (the black square
  beside it shows that), every word crosses at least half its letters, every
  white square is in a word, no fully black row/column, no 2x2 black clump off
  the edge, white area connected. Min 8 words on 5x5, 10 on 6x6. ~70% of days
  use a symmetric layout; a shape can't repeat within 28 days.
  (Math note: under the old "every square in both directions" rule, interior
  black squares are impossible below 7x7, which is why the old grids were blobs.)
  2026-12-03 and 2026-12-04 keep the old fully-checked layout (already played).
- Timer runs from first load and stops when every cell is correct. No submit button.
- A correct word locks in, same as before.
- Input: tap a cell, tap again to flip direction. Typing advances, skipping
  filled cells. Backspace goes back. Arrows and Tab move around. The on-screen keyboard stays.
- Clue bar above the grid shows the active clue. Full Across/Down lists sit below it.

## Daily category

- Every day has a **category title** shown above the grid, e.g. "Things With Keys".
- **2-3 answers are theme answers** that fit the title. The rest is normal fill.
- The "aha" is spotting how the theme answers connect. Titles should be
  playful, use wordplay, and make people think, not just "Animals".
- After a solve, theme answers glow in the grid and are marked in the win screen.
- **No category repeats, ever.** Theme answers don't repeat within 60 days.
- Fill words don't repeat within 21 days.

## Content rules

- Fill words must be common English words: no abbreviations, no proper nouns,
  no crosswordese (ESNE, ALEE, OREO...), no slurs or crude words, no partial phrases.
- Theme answers can be proper-ish only if widely known (e.g. MARS as a planet).
- Clues are short, fair, fact-checked, with no answer word inside the clue.
- One clue per answer per puzzle, written fresh for theme answers to fit the category.

## Look

- **Name:** Quill. **Accent:** ink indigo `#6366f1` (freed when Mirror was removed),
  lighter `#a5b4fc`. Dark ink-blue background, warm paper-white cells.
- **Logo:** feather quill with nib, unique among NoodleGames icons.
- Same NoodleGames footer, logo font, share via text, and Share All.

## Identity and plumbing

- Live at **quill.noodlegames.co**. Needs a DNS CNAME `quill` pointing to
  `balexandr.github.io` (user action). sprout.noodlegames.co stops serving.
- Internal ids stay `sprout`: localStorage keys, leaderboard game id, share-all
  cookie id. No Supabase changes, and stats carry over.
- Labels say "Quill" everywhere a player sees them: hub card, share-all rosters
  in every repo, share text, title/meta.
- **Numbering restarts:** EPOCH `2026-12-03` = Quill #1.

## Puzzle data

`src/data/puzzles.json`, keyed by date (America/New_York):

```json
{
  "2026-12-03": {
    "size": 5,
    "category": "Things With Keys",
    "words": [
      { "id": "a1", "answer": "PIANO", "clue": "...", "direction": "across",
        "row": 0, "col": 0, "length": 5, "number": 1, "theme": true }
    ]
  }
}
```

Black squares = cells no word covers. Puzzles before 2026-12-03 are dropped
(the game only ever shows today).

## Pipeline

1. `scripts/fill-words.json`: curated common-word fill list (3-7 letters).
2. `scripts/themes.json`: `mini` (5x5, answers 3-5 letters) and `big` (6x6,
   answers 3-6 letters) lists. Each: title plus 8-14 candidate theme answers
   with category clues. The solver picks which answers fit. All titles unique.
3. `scripts/generate-puzzles.mjs`: per day, picks a block pattern (rules above;
   fill limited to words that already have a clue in fill-clues.txt;
   `--from=DATE` drops DATE and later and rebuilds them), marks 2-3
   slots as theme slots (domain = that theme's answers of the right length),
   then fills everything by constraint propagation + backtracking with cooldowns.
   No word repeats in a grid, and no word inside another (OWL/OWLS). Append-only
   (`--to=`), never rewrites an existing date.
4. `scripts/fill-clues.json`: clues for every fill word actually used.
5. `scripts/validate.mjs`: grid checked and connected, all words real and in
   the lists, every word has a clue that doesn't contain its answer, categories
   unique, cooldowns held, dates continuous through 2028-03-31.

Range: 2026-12-03 through 2028-03-31 (485 days, 69 of them Saturdays at 6x6).
