// Offline puzzle generator for Quill (daily mini crossword).
//
// Per day: take the next unused category from themes/ (mini-*.txt for
// Sun-Fri 5x5, big-*.txt for Saturday 6x6), pick a black-square pattern, mark
// 2-3 slots as theme slots (their options = that theme's answers), then fill
// the whole grid from fill-words.json by constraint propagation with
// cross-day cooldowns. Append-only: existing dates in
// src/data/puzzles.json are never touched (unless --from or --redo).
// Fill clues are left null; run apply-clues.mjs afterwards.
//
//   node scripts/generate-puzzles.mjs --to=2028-03-31 [--dry] [--progress]
//   --from=DATE  rebuild DATE and later   --redo=DATE,DATE  rebuild those days
import { readFileSync, writeFileSync, existsSync, readdirSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __dirname = dirname(fileURLToPath(import.meta.url));
const OUT = join(__dirname, '../src/data/puzzles.json');
const FIRST_DAY = '2026-12-03';

const FILL_REST = 21;   // days before a fill word may reappear
const THEME_REST = 60;  // days before a theme answer may reappear

const args = Object.fromEntries(process.argv.slice(2).map((a) => {
  const [k, v] = a.replace(/^--/, '').split('=');
  return [k, v ?? true];
}));
const TO = args.to || '2028-03-31';
const THEMES_DIR = join(__dirname, 'themes');

// ---------- utils ----------
function hashSeed(str) {
  let h = 5381;
  for (let i = 0; i < str.length; i++) h = ((h << 5) + h + str.charCodeAt(i)) >>> 0;
  return h >>> 0;
}
function mulberry32(seed) {
  let a = seed;
  return () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function shuffle(arr, rng) {
  const out = arr.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}
const addDays = (key, n) => {
  const d = new Date(`${key}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
const dayNum = (key) => Math.round(new Date(`${key}T00:00:00Z`) / 86400000);
const isSaturday = (key) => new Date(`${key}T00:00:00Z`).getUTCDay() === 6;

// ---------- patterns ----------
// Real-crossword layouts with black squares inside the grid, not just a
// solid block with shaved corners. Rules for a block set:
//   - white runs of 3+ are words; runs of 2 are banned; runs of 1 are fine
//     (that square sits in only one word, which is what the black square
//     next to it shows)
//   - every white square belongs to at least one word
//   - every word crosses at least half its letters
//   - no fully black row/column, no 2x2 black clump off the edge
//   - white area connected
// Returns the slot list, or null if the layout breaks a rule.
function slotsFor(n, blocks) {
  const white = (r, c) => r >= 0 && c >= 0 && r < n && c < n && !blocks.has(`${r},${c}`);
  const slots = [];
  const cover = new Map();
  for (const dir of ['across', 'down']) {
    for (let a = 0; a < n; a++) {
      let b = 0;
      while (b < n) {
        const [r, c] = dir === 'across' ? [a, b] : [b, a];
        if (!white(r, c)) { b++; continue; }
        let len = 0;
        while (b + len < n && (dir === 'across' ? white(a, b + len) : white(b + len, a))) len++;
        if (len === 2) return null;
        if (len >= 3) {
          slots.push({ direction: dir, row: r, col: c, length: len });
          for (let k = 0; k < len; k++) {
            const key = dir === 'across' ? `${a},${b + k}` : `${b + k},${a}`;
            cover.set(key, (cover.get(key) || 0) + 1);
          }
        }
        b += len;
      }
    }
  }
  const cells = [];
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (white(r, c)) cells.push(`${r},${c}`);
  if (!cells.length || cells.some((k) => !cover.has(k))) return null;
  for (const s of slots) {
    const crossed = cellsOf(s).filter((k) => cover.get(k) === 2).length;
    if (crossed < Math.ceil(s.length / 2)) return null;
  }
  for (let a = 0; a < n; a++) {
    let row = true, col = true;
    for (let b = 0; b < n; b++) { if (white(a, b)) row = false; if (white(b, a)) col = false; }
    if (row || col) return null;
  }
  for (let r = 0; r < n - 1; r++) for (let c = 0; c < n - 1; c++) {
    if (!white(r, c) && !white(r + 1, c) && !white(r, c + 1) && !white(r + 1, c + 1)
      && r > 0 && c > 0 && r + 1 < n - 1 && c + 1 < n - 1) return null;
  }
  const seen = new Set([cells[0]]);
  const q = [cells[0]];
  while (q.length) {
    const [r, c] = q.pop().split(',').map(Number);
    for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const k = `${r + dr},${c + dc}`;
      if (white(r + dr, c + dc) && !seen.has(k)) { seen.add(k); q.push(k); }
    }
  }
  if (seen.size !== cells.length) return null;
  return slots;
}

// At least one black square floating inside the grid: its clump of black
// squares never reaches the border. Corner bites alone still read as a blob.
function hasInteriorBlock(n, blocks) {
  const set = new Set(blocks);
  const seen = new Set();
  for (const start of blocks) {
    if (seen.has(start)) continue;
    let edge = false;
    const q = [start];
    seen.add(start);
    while (q.length) {
      const [r, c] = q.pop().split(',').map(Number);
      if (r === 0 || c === 0 || r === n - 1 || c === n - 1) edge = true;
      for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const k = `${r + dr},${c + dc}`;
        if (set.has(k) && !seen.has(k)) { seen.add(k); q.push(k); }
      }
    }
    if (!edge) return true;
  }
  return false;
}

// Rotational, mirror or diagonal symmetry: reads like a newspaper grid.
function isSymmetric(n, blocks) {
  const set = new Set(blocks);
  const maps = [(r, c) => [n - 1 - r, n - 1 - c], (r, c) => [r, n - 1 - c], (r, c) => [n - 1 - r, c], (r, c) => [c, r], (r, c) => [n - 1 - c, n - 1 - r]];
  return maps.some((f) => blocks.every((k) => { const [r, c] = k.split(',').map(Number); return set.has(f(r, c).join(',')); }));
}

function finishPattern(n, blocks) {
  if (!hasInteriorBlock(n, blocks)) return null;
  const slots = slotsFor(n, new Set(blocks));
  if (!slots || slots.length < (n === 5 ? 8 : 10)) return null;
  return { n, blocks, slots, key: [...blocks].sort().join(' '), sym: isSymmetric(n, blocks) };
}

// 5x5: every subset of minBlocks..maxBlocks cells.
function buildFreePatterns(n, minBlocks, maxBlocks) {
  const cells = [];
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) cells.push(`${r},${c}`);
  const out = [];
  const rec = (start, chosen) => {
    if (chosen.length >= minBlocks) { const p = finishPattern(n, chosen.slice()); if (p) out.push(p); }
    if (chosen.length === maxBlocks) return;
    for (let i = start; i < cells.length; i++) { chosen.push(cells[i]); rec(i + 1, chosen); chosen.pop(); }
  };
  rec(0, []);
  return out;
}

// 6x6: full enumeration is too big, so every 180-degree-symmetric layout
// plus a random sample of free ones.
function buildSymPatterns(n, minBlocks, maxBlocks) {
  const orbits = [];
  const done = new Set();
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
    const k = `${r},${c}`;
    if (done.has(k)) continue;
    const m = `${n - 1 - r},${n - 1 - c}`;
    done.add(k); done.add(m);
    orbits.push(k === m ? [k] : [k, m]);
  }
  const out = [];
  const rec = (i, chosen) => {
    if (i === orbits.length) {
      if (chosen.length >= minBlocks) { const p = finishPattern(n, chosen.slice()); if (p) out.push(p); }
      return;
    }
    rec(i + 1, chosen);
    if (chosen.length + orbits[i].length <= maxBlocks) rec(i + 1, [...chosen, ...orbits[i]]);
  };
  rec(0, []);
  return out;
}
function sampleFreePatterns(n, minBlocks, maxBlocks, want, seed) {
  const rng = mulberry32(seed);
  const out = [];
  const seen = new Set();
  const cells = [];
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) cells.push(`${r},${c}`);
  for (let tries = 0; tries < want * 2000 && out.length < want; tries++) {
    const k = minBlocks + Math.floor(rng() * (maxBlocks - minBlocks + 1));
    const blocks = shuffle(cells, rng).slice(0, k);
    const p = finishPattern(n, blocks);
    if (!p || seen.has(p.key)) continue;
    seen.add(p.key);
    out.push(p);
  }
  return out;
}

// ---------- fill ----------
// Only words with a written clue in fill-clues.txt, so every new grid ships
// fully clued.
const CLUED = new Set(readFileSync(join(__dirname, 'fill-clues.txt'), 'utf8').split('\n')
  .map((l) => l.match(/^([A-Z]+):/)?.[1]).filter(Boolean));
const FILL = JSON.parse(readFileSync(join(__dirname, 'fill-words.json'), 'utf8')).filter((w) => CLUED.has(w));
const RANK = new Map(FILL.map((w, i) => [w, i]));
const byLen = {};
for (const w of FILL) (byLen[w.length] ||= []).push(w);
// index[len][pos][letter] -> Set of words
const index = {};
for (const [len, ws] of Object.entries(byLen)) {
  index[len] = [];
  for (let p = 0; p < len; p++) {
    const m = {};
    for (const w of ws) (m[w[p]] ||= new Set()).add(w);
    index[len][p] = m;
  }
}

function cellsOf(s) {
  const out = [];
  for (let k = 0; k < s.length; k++) out.push(s.direction === 'across' ? `${s.row},${s.col + k}` : `${s.row + k},${s.col}`);
  return out;
}

function candidates(slot, grid, banned) {
  const cells = cellsOf(slot);
  let pool = null;
  for (let p = 0; p < cells.length; p++) {
    const ch = grid.get(cells[p]);
    if (!ch) continue;
    const set = index[slot.length]?.[p]?.[ch];
    if (!set) return [];
    if (!pool) pool = [...set];
    else pool = pool.filter((w) => set.has(w));
    if (!pool.length) return [];
  }
  if (!pool) pool = byLen[slot.length] || [];
  return pool.filter((w) => !banned.has(w));
}

// Constraint-propagation fill. Each slot keeps a domain of still-possible
// words; each cell keeps a 26-bit mask of still-possible letters. Narrowing
// one side narrows the other until nothing changes, so dead ends surface
// long before the search walks into them.
const A = 65;
function maskOfWord(w, p) { return 1 << (w.charCodeAt(p) - A); }

function slotCellIdx(slots, n) {
  return slots.map((s) => cellsOf(s).map((k) => { const [r, c] = k.split(',').map(Number); return r * n + c; }));
}

function propagate(st, slotsCells, cellSlots, queue) {
  const inQ = new Set(queue);
  while (queue.length) {
    const i = queue.shift(); inQ.delete(i);
    const cells = slotsCells[i];
    // filter domain by cell masks
    let dom = st.dom[i];
    dom = dom.filter((w) => {
      for (let p = 0; p < cells.length; p++) if (!(st.mask[cells[p]] & maskOfWord(w, p))) return false;
      return true;
    });
    if (st.used.size) dom = dom.filter((w) => !st.used.has(w) || st.word[i] === w);
    if (!dom.length) return false;
    st.dom[i] = dom;
    if (dom.length === 1 && !st.word[i]) {
      st.word[i] = dom[0];
      if (st.used.has(dom[0])) return false;
      st.used.add(dom[0]);
      // other slots must drop this word
      for (let j = 0; j < st.dom.length; j++) if (j !== i && !st.word[j] && !inQ.has(j)) { queue.push(j); inQ.add(j); }
    }
    // tighten cell masks from domain
    for (let p = 0; p < cells.length; p++) {
      let m = 0;
      for (const w of dom) m |= maskOfWord(w, p);
      const k = cells[p];
      const nm = st.mask[k] & m;
      if (nm !== st.mask[k]) {
        if (!nm) return false;
        st.mask[k] = nm;
        for (const j of cellSlots[k]) if (j !== i && !inQ.has(j)) { queue.push(j); inQ.add(j); }
      }
    }
  }
  return true;
}

function cloneState(st) {
  return { dom: st.dom.slice(), mask: st.mask.slice(), word: st.word.slice(), used: new Set(st.used) };
}

function solve(st, slotsCells, cellSlots, rng, budget) {
  let best = -1;
  for (let i = 0; i < st.dom.length; i++) {
    if (st.word[i]) continue;
    if (best < 0 || st.dom[i].length < st.dom[best].length) best = i;
  }
  if (best < 0) return st;
  if (--budget.n <= 0) return null;
  const order = st.dom[best]
    .map((w) => [w, (RANK.get(w) ?? 500) * (0.4 + rng())])
    .sort((x, y) => x[1] - y[1])
    .slice(0, Number(args.branch || 30))
    .map(([w]) => w);
  for (const w of order) {
    const nx = cloneState(st);
    nx.dom[best] = [w];
    nx.word[best] = w;
    nx.used.add(w);
    const cells = slotsCells[best];
    let ok = true;
    for (let p = 0; p < cells.length; p++) {
      const m = nx.mask[cells[p]] & maskOfWord(w, p);
      if (!m) { ok = false; break; }
      nx.mask[cells[p]] = m;
    }
    if (!ok) continue;
    const q = [];
    for (let j = 0; j < nx.dom.length; j++) if (j !== best && !nx.word[j]) q.push(j);
    if (!propagate(nx, slotsCells, cellSlots, q)) continue;
    const res = solve(nx, slotsCells, cellSlots, rng, budget);
    if (res) return res;
  }
  return null;
}

// Fill every unassigned slot. grid: Map "r,c"->letter (theme letters),
// assigned: per-slot fixed words. Writes results into assigned/grid.
function fillGrid(slots, grid, assigned, banned, rng, budget, n, override = {}) {
  const size = n || Math.max(...slots.map((s) => (s.direction === 'across' ? s.col : s.row) + s.length));
  const slotsCells = slotCellIdx(slots, size);
  const cellSlots = Array.from({ length: size * size }, () => []);
  slotsCells.forEach((cs, i) => cs.forEach((k) => cellSlots[k].push(i)));
  const st = {
    dom: slots.map((s, i) => (assigned[i] ? [assigned[i]] : override[i] ? override[i].slice() : (byLen[s.length] || []).filter((w) => !banned.has(w)))),
    mask: new Array(size * size).fill((1 << 26) - 1),
    word: assigned.slice(),
    used: new Set(assigned.filter(Boolean)),
  };
  for (const [k, ch] of grid) { const [r, c] = k.split(',').map(Number); st.mask[r * size + c] = 1 << (ch.charCodeAt(0) - A); }
  if (!propagate(st, slotsCells, cellSlots, slots.map((_, i) => i))) { if (args.debug2) console.error("root dead", slots.map((s, i) => `${s.length}:${override[i] ? "T" + override[i].length : ""}`).join(" ")); return false; }
  const res = solve(st, slotsCells, cellSlots, rng, budget);
  if (!res) return false;
  res.word.forEach((w, i) => { assigned[i] = w; cellsOf(slots[i]).forEach((k, p) => grid.set(k, w[p])); });
  return true;
}

// ---------- puzzle ----------
function numberSlots(n, slots) {
  const starts = new Map();
  for (const s of slots) starts.set(`${s.row},${s.col}`, true);
  const nums = new Map();
  let k = 1;
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (starts.has(`${r},${c}`)) nums.set(`${r},${c}`, k++);
  return nums;
}

function tryBuild(theme, patterns, rng, recentFill, recentTheme, recentShapes = new Set()) {
  const usable = theme.answers.filter((a) => !recentTheme.has(a.answer));
  const byLenT = {};
  for (const t of usable) (byLenT[t.answer.length] ||= []).push(t.answer);
  const allTheme = new Set(theme.answers.map((a) => a.answer));
  const tries = Number(args.attempts || (patterns[0].n === 6 ? 1500 : 1000));
  for (let attempt = 0; attempt < tries; attempt++) {
    // Mostly symmetric (newspaper look), sometimes free-form; never a shape
    // used in the last few weeks.
    const fresh = patterns.filter((p) => !recentShapes.has(p.key));
    const symPool = fresh.filter((p) => p.sym);
    const pool = symPool.length && rng() < 0.7 ? symPool : fresh;
    const pat = pool[Math.floor(rng() * pool.length)];
    const want = attempt % 3 === 2 ? 2 : Math.min(3, usable.length); // mostly aim for 3
    const slots = pat.slots;
    // theme slots: distinct slots whose length has theme answers; across first
    const open = shuffle(slots.map((_, i) => i).filter((i) => byLenT[slots[i].length]), rng)
      .map((i) => [i, byLenT[slots[i].length].length + (slots[i].direction === 'across' ? 1 : 0) + rng() * 3])
      .sort((x, y) => y[1] - x[1])
      .map(([i]) => i);
    if (open.length < want) continue;
    // don't let 3 theme slots need more distinct answers of a length than exist
    const pick = [];
    const need = {};
    for (const i of open) {
      const L = slots[i].length;
      if ((need[L] || 0) >= byLenT[L].length) continue;
      need[L] = (need[L] || 0) + 1;
      pick.push(i);
      if (pick.length === want) break;
    }
    if (pick.length < want) continue;
    const override = {};
    for (const i of pick) override[i] = shuffle(byLenT[slots[i].length], rng);
    const assigned = slots.map(() => null);
    const grid = new Map();
    const banned = new Set([...recentFill, ...allTheme]);
    const budget = { n: Number(args.budget || 3000) };
    if (!fillGrid(slots, grid, assigned, banned, rng, budget, pat.n, override)) { if (args.debug) console.error('fill fail', want, budget.n); continue; }
    if (new Set(assigned).size !== assigned.length) continue;
    // no shared stems inside one grid (OWL + OWLS, ATE + SLATE)
    if (assigned.some((a, i) => assigned.some((b, j) => i !== j && b.includes(a)))) { if (args.debug) console.error('stem fail'); continue; }
    const themeBy = new Map(usable.map((t) => [t.answer, t]));
    const nums = numberSlots(pat.n, slots);
    const pickSet = new Set(pick);
    const words = slots.map((s, i) => {
      const num = nums.get(`${s.row},${s.col}`);
      const t = pickSet.has(i) ? themeBy.get(assigned[i]) : null;
      return {
        id: `${num}${s.direction === 'across' ? 'A' : 'D'}`,
        answer: assigned[i],
        clue: t ? t.clue : null,
        direction: s.direction,
        row: s.row,
        col: s.col,
        length: s.length,
        number: num,
        ...(t ? { theme: true } : {}),
      };
    }).sort((a, b) => (a.direction === b.direction ? a.number - b.number : a.direction === 'across' ? -1 : 1));
    return { size: pat.n, category: theme.title, words };
  }
  return null;
}

function loadThemes() {
  const out = { mini: [], big: [] };
  const maxLen = { mini: 5, big: 6 };
  const files = readdirSync(THEMES_DIR).filter((f) => /^(mini|big)-.*\.txt$/.test(f)).sort();
  for (const f of files) {
    const kind = f.startsWith('mini') ? 'mini' : 'big';
    let cur = null;
    for (const raw of readFileSync(join(THEMES_DIR, f), 'utf8').split('\n')) {
      const line = raw.trim();
      if (!line) continue;
      if (line.startsWith('# ')) { cur = { title: line.slice(2).trim(), answers: [], file: f }; out[kind].push(cur); continue; }
      const m = line.match(/^([A-Z]+):\s*(.+)$/);
      if (!m || !cur) throw new Error(`${f}: bad line "${line}"`);
      if (m[1].length >= 3 && m[1].length <= maxLen[kind]) cur.answers.push({ answer: m[1], clue: m[2] });
    }
  }
  return out;
}

// ---------- main ----------
// themes/mini-*.txt and themes/big-*.txt, in file order:
//   # Title
//   ANSWER: clue
const themes = loadThemes();
const existing = existsSync(OUT) && !args.fresh ? JSON.parse(readFileSync(OUT, 'utf8')) : {};
const puzzles = {};
// --from=DATE throws away DATE and later so they get rebuilt. Never pass a
// date players have already seen.
for (const [k, v] of Object.entries(existing)) if (k >= FIRST_DAY && (!args.from || k < args.from)) puzzles[k] = v;

const usedTitles = new Set(Object.values(puzzles).map((p) => p.category));
const queue = {
  mini: themes.mini.filter((t) => !usedTitles.has(t.title)),
  big: themes.big.filter((t) => !usedTitles.has(t.title)),
};

const P5 = buildFreePatterns(5, 4, Number(args.max5 || 9));
// Saturday: 6x6. Sampled layouts with at most 11 blocks.
const P6sym = buildSymPatterns(6, 6, 12);
const P6 = [...P6sym, ...sampleFreePatterns(6, 6, 12, 3000, 7).filter((p) => !P6sym.some((q) => q.key === p.key))];
if (args.progress) console.error(`patterns: 5x5=${P5.length} (${P5.filter((p) => p.sym).length} sym) 6x6=${P6.length} (${P6.filter((p) => p.sym).length} sym)`);

const SHAPE_REST = 28; // days before a block layout may reappear
function shapeKey(p) {
  const white = new Set();
  for (const w of p.words) for (let i = 0; i < w.length; i++) white.add(w.direction === 'across' ? `${w.row},${w.col + i}` : `${w.row + i},${w.col}`);
  const blocks = [];
  for (let r = 0; r < p.size; r++) for (let c = 0; c < p.size; c++) if (!white.has(`${r},${c}`)) blocks.push(`${r},${c}`);
  return blocks.sort().join(' ');
}
const shapeLast = new Map();
const fillLast = new Map();
const themeLast = new Map();
const keys = Object.keys(puzzles).sort();
for (const k of keys) {
  for (const w of puzzles[k].words) (w.theme ? themeLast : fillLast).set(w.answer, dayNum(k));
  shapeLast.set(shapeKey(puzzles[k]), dayNum(k));
}

// --redo=DATE,DATE: rebuild those days in place (same category), honoring
// rest periods against every other day, before and after.
if (args.redo) {
  for (const d of String(args.redo).split(',')) {
    const old = puzzles[d];
    if (!old) { console.error(`no puzzle on ${d}`); process.exit(1); }
    const theme = [...themes.mini, ...themes.big].find((t) => t.title === old.category);
    const dn = dayNum(d);
    const rf = new Set(), rt = new Set();
    for (const [k, p] of Object.entries(puzzles)) {
      if (k === d) continue;
      for (const w of p.words) if (Math.abs(dn - dayNum(k)) < (w.theme ? THEME_REST : FILL_REST)) (w.theme ? rt : rf).add(w.answer);
    }
    let built = null;
    for (let s = 0; s < 20 && !built; s++) built = tryBuild(theme, isSaturday(d) ? P6 : P5, mulberry32(hashSeed(`${d}:redo:${s}`)), rf, rt);
    // fall back to a category no day has used yet
    const used = new Set(Object.values(puzzles).map((p) => p.category));
    const spare = (isSaturday(d) ? themes.big : themes.mini).filter((t) => !used.has(t.title));
    for (let i = 0; i < spare.length && !built; i++) built = tryBuild(spare[i], isSaturday(d) ? P6 : P5, mulberry32(hashSeed(`${d}:spare:${i}`)), rf, rt);
    if (!built) { console.error(`redo failed ${d}`); process.exit(1); }
    puzzles[d] = built;
    console.error(`redid ${d}: ${old.words.map((w) => w.answer).join(' ')} -> ${built.words.map((w) => w.answer).join(' ')}`);
  }
  if (!args.dry) writeFileSync(OUT, JSON.stringify(puzzles, null, 1) + '\n');
  process.exit(0);
}

let day = keys.length ? addDays(keys[keys.length - 1], 1) : FIRST_DAY;
const failures = [];
const backoff = new Map();
const save = () => { if (!args.dry) writeFileSync(OUT, JSON.stringify(puzzles, null, 1) + '\n'); };
let made = 0;
while (day <= TO) {
  const big = isSaturday(day);
  const q = big ? queue.big : queue.mini;
  const dn = dayNum(day);
  const recentFill = new Set([...fillLast].filter(([, d]) => dn - d < FILL_REST).map(([w]) => w));
  const recentTheme = new Set([...themeLast].filter(([, d]) => dn - d < THEME_REST).map(([w]) => w));
  const recentShapes = new Set([...shapeLast].filter(([, d]) => dn - d < SHAPE_REST).map(([w]) => w));
  let built = null;
  // Themes that just failed sit out a while (doubling) instead of eating
  // 1000 attempts every single day.
  const eligible = q.filter((t) => (backoff.get(t.title)?.until ?? 0) <= dn);
  const order = [...eligible, ...q.filter((t) => !eligible.includes(t))];
  for (let ti = 0; ti < order.length && !built; ti++) {
    const t = order[ti];
    const rng = mulberry32(hashSeed(`${day}:${ti}:${args.salt || ''}`));
    built = tryBuild(t, big ? P6 : P5, rng, recentFill, recentTheme, recentShapes);
    if (built) { q.splice(q.indexOf(t), 1); backoff.delete(t.title); }
    else {
      const b = backoff.get(t.title) || { wait: 4 };
      b.wait = Math.min(b.wait * 2, 60);
      b.until = dn + b.wait;
      backoff.set(t.title, b);
      failures.push(`${day} skip "${t.title}"`);
    }
  }
  if (!built) { save(); console.error(`FAILED ${day}: no theme fit (queue ${q.length})`); process.exit(1); }
  puzzles[day] = built;
  for (const w of built.words) (w.theme ? themeLast : fillLast).set(w.answer, dn);
  shapeLast.set(shapeKey(built), dn);
  made++;
  if (made % 15 === 0) save(); // checkpoint: a rerun without --fresh resumes here
  if (args.progress) process.stderr.write(`\r${day} ${made}`);
  day = addDays(day, 1);
}
if (args.progress) console.error('');
if (failures.length) console.error(failures.join('\n'));
console.error(`made ${made}; themes left mini=${queue.mini.length} big=${queue.big.length}`);
save();
