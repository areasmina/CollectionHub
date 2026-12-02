import { describe, expect, it } from 'vitest';
import { NAV_FONTS, NAV_PAPERS, navTiles } from './navRansomGlyphs';

describe('navTiles (active nav tab ransom letters)', () => {
  it('gives one tile per letter, in order', () => {
    expect(navTiles('DECKS', 3).map((t) => t.ch).join('')).toBe('DECKS');
  });
  it('is stable for the same word and seed', () => {
    expect(navTiles('COLLECTION', 29)).toEqual(navTiles('COLLECTION', 29));
  });
  it('never puts the same paper on two letters in a row, and keeps tilts small', () => {
    for (const [w, s] of [['DISCOVER', 11], ['COLLECTION', 29], ['DECKS', 47]] as const) {
      const t = navTiles(w, s);
      t.forEach((x, i) => {
        expect(x.paper).toBeGreaterThanOrEqual(0);
        expect(x.paper).toBeLessThan(NAV_PAPERS.length);
        expect(x.font).toBeLessThan(NAV_FONTS.length);
        expect(Math.abs(x.rot)).toBeLessThanOrEqual(3.5);
        if (i) expect(x.paper).not.toBe(t[i - 1].paper);
      });
    }
  });
});
