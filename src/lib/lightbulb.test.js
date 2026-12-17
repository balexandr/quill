import { describe, expect, it, beforeEach } from 'vitest';
import { cameFromLightbulb, lightbulbReturnUrl, resetFromLightbulb } from './lightbulb';

const memoryStorage = () => {
  const data = new Map();
  return { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => data.set(k, v) };
};

describe('lightbulb hand-back', () => {
  beforeEach(() => resetFromLightbulb());

  it('knows when Lightbulb opened Quill, for the whole visit', () => {
    const storage = memoryStorage();
    expect(cameFromLightbulb('?from=lightbulb', storage)).toBe(true);
    resetFromLightbulb();
    expect(cameFromLightbulb('', storage)).toBe(true);
  });

  it('stays out of the way otherwise', () => {
    expect(cameFromLightbulb('?date=2026-12-16', memoryStorage())).toBe(false);
  });

  it('builds the link back with the result', () => {
    const url = lightbulbReturnUrl({ date: '2026-12-16', shareText: 'Quill #12\n🟩 0:48', streak: 5, best: 9 });
    expect(url.startsWith('lightbulb://quill?')).toBe(true);
    const params = new URLSearchParams(url.split('?')[1]);
    expect(Object.fromEntries(params)).toEqual({ d: '2026-12-16', t: 'Quill #12\n🟩 0:48', s: '5', b: '9' });
  });
});
