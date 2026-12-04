// Validates src/data/puzzles.json. Exit code 1 on any problem.
//   node scripts/validate.mjs [--to=2028-03-31]
import { readFileSync, readdirSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const here = dirname(fileURLToPath(import.meta.url));
const P = JSON.parse(readFileSync(join(here, '../src/data/puzzles.json'), 'utf8'));
const FILL = new Set(JSON.parse(readFileSync(join(here, 'fill-words.json'), 'utf8')));
const TO = (process.argv.find((a) => a.startsWith('--to=')) || '--to=2028-03-31').slice(5);
const FIRST = '2026-12-03';
const FILL_REST = 21;
const THEME_REST = 60;

// theme answers by title
const themeAnswers = new Map();
for (const f of readdirSync(join(here, 'themes')).filter((x) => x.endsWith('.txt'))) {
  let cur = null;
  for (const line of readFileSync(join(here, 'themes', f), 'utf8').split('\n')) {
    if (line.startsWith('# ')) { cur = new Set(); themeAnswers.set(line.slice(2).trim(), cur); continue; }
    const m = line.match(/^([A-Z]+):/);
    if (m && cur) cur.add(m[1]);
  }
}

const errs = [];
const err = (d, m) => errs.push(`${d}: ${m}`);
const day = (k) => Math.round(new Date(`${k}T00:00:00Z`) / 86400000);
const keys = Object.keys(P).sort();

// dates continuous
if (keys[0] !== FIRST) err('range', `starts ${keys[0]}, expected ${FIRST}`);
for (let i = 1; i < keys.length; i++) if (day(keys[i]) - day(keys[i - 1]) !== 1) err(keys[i], 'gap before this date');
if (keys[keys.length - 1] < TO) err('range', `ends ${keys[keys.length - 1]}, expected ${TO}`);

const titles = new Map();
const lastFill = new Map();
const lastTheme = new Map();
let sizes = { 5: 0, 6: 0 };
let themeCounts = {};

for (const k of keys) {
  const p = P[k];
  const sat = new Date(`${k}T00:00:00Z`).getUTCDay() === 6;
  if (p.size !== (sat ? 6 : 5)) err(k, `size ${p.size} on ${sat ? 'Saturday' : 'weekday'}`);
  sizes[p.size] = (sizes[p.size] || 0) + 1;
  if (titles.has(p.category)) err(k, `category "${p.category}" repeats ${titles.get(p.category)}`);
  titles.set(p.category, k);
  const allowed = themeAnswers.get(p.category);
  if (!allowed) err(k, `category "${p.category}" not in themes/`);

  // grid letters: every word must agree with the grid
  const grid = new Map();
  const cover = new Map();
  for (const w of p.words) {
    if (w.answer.length !== w.length || w.length < 3) err(k, `${w.id} bad length`);
    for (let i = 0; i < w.length; i++) {
      const [r, c] = w.direction === 'across' ? [w.row, w.col + i] : [w.row + i, w.col];
      if (r < 0 || c < 0 || r >= p.size || c >= p.size) err(k, `${w.id} off grid`);
      const key = `${r},${c}`;
      if (grid.has(key) && grid.get(key) !== w.answer[i]) err(k, `${w.id} letter clash at ${key}`);
      grid.set(key, w.answer[i]);
      (cover.get(key) || cover.set(key, new Set()).get(key)).add(w.direction);
    }
    if (!w.clue || !w.clue.trim()) err(k, `${w.id} ${w.answer} has no clue`);
    else if (w.clue.toUpperCase().replace(/[^A-Z]/g, ' ').split(' ').includes(w.answer)) err(k, `${w.id} clue contains answer: ${w.clue}`);
    if (w.theme) {
      if (allowed && !allowed.has(w.answer)) err(k, `${w.answer} not in theme "${p.category}"`);
      const prev = lastTheme.get(w.answer);
      if (prev !== undefined && day(k) - prev < THEME_REST) err(k, `theme ${w.answer} reused after ${day(k) - prev} days`);
      lastTheme.set(w.answer, day(k));
    } else {
      if (!FILL.has(w.answer)) err(k, `fill ${w.answer} not in fill-words.json`);
      const prev = lastFill.get(w.answer);
      if (prev !== undefined && day(k) - prev < FILL_REST) err(k, `fill ${w.answer} reused after ${day(k) - prev} days`);
      lastFill.set(w.answer, day(k));
    }
  }
  // every word crosses at least half its letters (single-word squares are
  // allowed, shown by the black square beside them)
  for (const w of p.words) {
    let crossed = 0;
    for (let i = 0; i < w.length; i++) {
      const key = w.direction === 'across' ? `${w.row},${w.col + i}` : `${w.row + i},${w.col}`;
      if (cover.get(key).size === 2) crossed++;
    }
    if (crossed < Math.ceil(w.length / 2)) err(k, `${w.id} only ${crossed} crossings`);
  }
  // maximal runs: each white run in the grid must be exactly one word
  for (const dir of ['across', 'down']) {
    for (let a = 0; a < p.size; a++) {
      let b = 0;
      while (b < p.size) {
        const at = (x) => (dir === 'across' ? `${a},${x}` : `${x},${a}`);
        if (!grid.has(at(b))) { b++; continue; }
        let len = 0;
        while (b + len < p.size && grid.has(at(b + len))) len++;
        const [r, c] = dir === 'across' ? [a, b] : [b, a];
        if (len === 2) err(k, `${dir} 2-letter run at ${r},${c}`);
        if (len >= 3 && !p.words.some((w) => w.direction === dir && w.row === r && w.col === c && w.length === len)) err(k, `${dir} run at ${r},${c} len ${len} has no word`);
        b += len;
      }
    }
  }
  // connectivity
  const cells = [...grid.keys()];
  const seen = new Set([cells[0]]);
  const q = [cells[0]];
  while (q.length) {
    const [r, c] = q.pop().split(',').map(Number);
    for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const n = `${r + dr},${c + dc}`;
      if (grid.has(n) && !seen.has(n)) { seen.add(n); q.push(n); }
    }
  }
  if (seen.size !== cells.length) err(k, 'grid not connected');
  // numbering: row-major order of word starts
  const starts = [...new Set(p.words.map((w) => `${w.row},${w.col}`))]
    .map((s) => s.split(',').map(Number)).sort((x, y) => x[0] - y[0] || x[1] - y[1]);
  starts.forEach(([r, c], i) => {
    for (const w of p.words) if (w.row === r && w.col === c && w.number !== i + 1) err(k, `${w.id} numbered ${w.number}, expected ${i + 1}`);
  });
  // no duplicates or words inside words
  const ans = p.words.map((w) => w.answer);
  if (new Set(ans).size !== ans.length) err(k, 'duplicate answer in grid');
  for (const a of ans) for (const b of ans) if (a !== b && b.includes(a)) err(k, `${a} inside ${b}`);
  const t = p.words.filter((w) => w.theme).length;
  themeCounts[t] = (themeCounts[t] || 0) + 1;
  if (t < 2 || t > 3) err(k, `${t} theme answers`);
}

console.log(`${keys.length} puzzles ${keys[0]}..${keys[keys.length - 1]}; sizes ${JSON.stringify(sizes)}; theme answers per day ${JSON.stringify(themeCounts)}; unique categories ${titles.size}`);
if (errs.length) {
  console.log(`${errs.length} problems:\n` + errs.slice(0, Number(process.env.MAXERR || 60)).join('\n') + (errs.length > 60 ? `\n...and ${errs.length - 60} more` : ''));
  process.exit(1);
}
console.log('OK');
