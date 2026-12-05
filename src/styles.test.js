// CSS Modules rename animation names per file, so an animation in a
// .module.css only plays if its @keyframes is defined in that same file.
import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const SRC = dirname(fileURLToPath(import.meta.url));
const walk = (d) => readdirSync(d, { withFileTypes: true })
  .flatMap((e) => (e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)]));
const modules = walk(SRC).filter((f) => f.endsWith('.module.css'));
const KEYWORDS = new Set(['ease', 'ease-in', 'ease-out', 'ease-in-out', 'linear', 'infinite', 'both', 'forwards', 'backwards', 'alternate', 'reverse', 'normal', 'none', 'paused', 'running']);

describe.each(modules.map((f) => [f.slice(SRC.length + 1), f]))('%s', (_, file) => {
  it('defines every animation it uses', () => {
    const css = readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    const defined = new Set([...css.matchAll(/@keyframes\s+([\w-]+)/g)].map((m) => m[1]));
    const used = new Set();
    for (const [, value] of css.matchAll(/animation(?:-name)?\s*:\s*([^;}]+)/g)) {
      for (const part of value.split(',')) {
        for (const token of part.trim().split(/\s+/)) {
          if (/^[a-zA-Z][\w-]*$/.test(token) && !KEYWORDS.has(token) && !token.startsWith('cubic-bezier')) used.add(token);
        }
      }
    }
    for (const name of used) expect(defined.has(name), name).toBe(true);
  });
});
