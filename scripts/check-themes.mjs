// Lints scripts/themes/*.txt. With --fix, drops ": Skip" lines and themes
// with too few usable answers.
import { readFileSync, writeFileSync, readdirSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const DIR = join(dirname(fileURLToPath(import.meta.url)), 'themes');
const fix = process.argv.includes('--fix');
const MIN = { mini: 5, big: 6 };
const LEN = { mini: [3, 5], big: [3, 6] };
const titles = new Map();
const problems = [];
let total = { mini: 0, big: 0 };

for (const f of readdirSync(DIR).filter((x) => x.endsWith('.txt')).sort()) {
  const kind = f.startsWith('big') ? 'big' : 'mini';
  const text = readFileSync(join(DIR, f), 'utf8');
  const blocks = text.split(/\n\s*\n/).map((b) => b.trim()).filter(Boolean);
  const kept = [];
  for (const b of blocks) {
    const lines = b.split('\n').filter((l) => !/:\s*Skip$/.test(l));
    const title = lines[0].replace(/^#\s*/, '');
    if (!lines[0].startsWith('# ')) { problems.push(`${f}: block without title: ${lines[0]}`); continue; }
    const answers = [];
    const seen = new Set();
    for (const l of lines.slice(1)) {
      const m = l.match(/^([A-Z]+):\s*(.+)$/);
      if (!m) { problems.push(`${f} "${title}": bad line ${l}`); continue; }
      const [, a, clue] = m;
      if (seen.has(a)) problems.push(`${f} "${title}": duplicate ${a}`);
      seen.add(a);
      if (clue.toUpperCase().replace(/[^A-Z]/g, ' ').split(' ').includes(a)) problems.push(`${f} "${title}": clue contains answer ${a}: ${clue}`);
      const hid = title.match(/^Hidden ([A-Za-z]+)/);
      if (hid && !a.includes(hid[1].toUpperCase())) problems.push(`${f} "${title}": ${a} lacks ${hid[1]}`);
      const ana = title.match(/^All Anagrams of ([A-Z]+)/);
      if (ana && [...a].sort().join('') !== [...ana[1]].sort().join('')) problems.push(`${f} "${title}": ${a} not an anagram`);
      if (a.length >= LEN[kind][0] && a.length <= LEN[kind][1]) answers.push(a);
    }
    if (titles.has(title)) problems.push(`duplicate title "${title}" in ${f} and ${titles.get(title)}`);
    titles.set(title, f);
    const min = title.startsWith('All Anagrams') ? 3 : MIN[kind];
    if (answers.length < min) {
      problems.push(`${f} "${title}": only ${answers.length} usable answers${fix ? ' (dropped)' : ''}`);
      if (fix) continue;
    }
    total[kind]++;
    kept.push(lines.join('\n'));
  }
  if (fix) writeFileSync(join(DIR, f), kept.join('\n\n') + '\n');
}
console.log(problems.join('\n'));
console.log(`themes: mini=${total.mini} big=${total.big}`);
