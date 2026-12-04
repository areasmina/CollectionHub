import { describe, expect, it } from 'vitest';
import { moveViewToStacks, VIEW_KEY, VIEW_MOVED } from './viewDefault';

const store = (init: Record<string, string>) => {
  const m = new Map(Object.entries(init));
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), m };
};

describe('STACKS becomes the default once', () => {
  it('a saved GRID (the old default) moves to STACKS, once', () => {
    const s = store({ [VIEW_KEY]: 'grid' });
    moveViewToStacks(s);
    expect(s.m.get(VIEW_KEY)).toBe('stacks');
    s.setItem(VIEW_KEY, 'grid'); // picked GRID again afterwards: kept
    moveViewToStacks(s);
    expect(s.m.get(VIEW_KEY)).toBe('grid');
  });
  it('TEXT and TABLE were real choices and stay', () => {
    for (const v of ['list', 'compact']) {
      const s = store({ [VIEW_KEY]: v });
      moveViewToStacks(s);
      expect(s.m.get(VIEW_KEY)).toBe(v);
      expect(s.m.get(VIEW_MOVED)).toBe('1');
    }
  });
  it('nothing saved: nothing written but the mark (the app default is STACKS)', () => {
    const s = store({});
    moveViewToStacks(s);
    expect(s.m.get(VIEW_KEY)).toBeUndefined();
  });
});
