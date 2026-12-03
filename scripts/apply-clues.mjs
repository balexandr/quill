// Writes fill clues from fill-clues.txt into src/data/puzzles.json and lists
// fill words still missing a clue. Only answers count toward a save's
// fingerprint, so clue edits never reset anyone's progress.
import { readFileSync, writeFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const here = dirname(fileURLToPath(import.meta.url));
const OUT = join(here, '../src/data/puzzles.json');
const clues = new Map();
for (const line of readFileSync(join(here, 'fill-clues.txt'), 'utf8').split('\n')) {
  const m = line.match(/^([A-Z]+):\s*(.+)$/);
  if (m) clues.set(m[1], m[2].trim());
}
const P = JSON.parse(readFileSync(OUT, 'utf8'));
const missing = new Map();
let set = 0;
for (const [d, p] of Object.entries(P)) {
  for (const w of p.words) {
    if (w.theme) continue;
    const c = clues.get(w.answer);
    if (c) { if (w.clue !== c) { w.clue = c; set++; } }
    else missing.set(w.answer, (missing.get(w.answer) || 0) + 1);
  }
}
writeFileSync(OUT, JSON.stringify(P, null, 1) + '\n');
console.log(`clues set: ${set}; fill words missing a clue: ${missing.size}`);
if (process.argv.includes('--list')) console.log([...missing.keys()].sort().join(' '));
