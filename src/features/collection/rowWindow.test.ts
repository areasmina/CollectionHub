import { describe, expect, it } from 'vitest';
import { OVERSCAN_ROWS, windowFor } from './rowWindow';

// 4 cards a row, each row 300 px tall including a 20 px gap; the screen is 900 px tall (3 rows)
const g = { cols: 4, rowH: 300, gap: 20, top: 0 };

describe('windowFor: which cards a big binder draws', () => {
  it('at the top: the rows on screen plus the extra rows below, and one spacer standing in for the rest', () => {
    const w = windowFor(1000, g, 900);
    expect(w.from).toBe(0);
    expect(w.to).toBe((3 + OVERSCAN_ROWS) * 4);
    expect(w.before).toBe(0);
    // 250 rows in all; the spacer is one grid row of its own, so it gets the gap below it from the grid
    expect(w.after).toBe((250 - 11) * 300 - 20);
  });

  it('page height never changes: drawn rows plus both spacers add up to the whole grid wherever you scroll', () => {
    const whole = 250 * 300 - 20;
    for (const scrolled of [0, 450, 9000, 30000, 74000, 80000]) {
      const w = windowFor(1000, { ...g, top: -scrolled }, 900);
      const drawnRows = Math.ceil((w.to - w.from) / 4);
      // each spacer that exists adds a gap after it, just like a row of cards
      const gaps = (w.before > 0 ? 20 : 0) + (w.after > 0 ? 20 : 0);
      expect(w.before + gaps + drawnRows * 300 - 20 + w.after).toBe(whole);
    }
  });

  it('in the middle: the drawn cards cover the screen with extra rows on both sides, starting on a row edge', () => {
    const w = windowFor(1000, { ...g, top: -30000 }, 900); // row 100 at the top of the screen
    expect(w.from).toBe((100 - OVERSCAN_ROWS) * 4);
    expect(w.to).toBe((103 + OVERSCAN_ROWS) * 4);
    expect(w.from % 4).toBe(0);
    expect(w.before).toBe((100 - OVERSCAN_ROWS) * 300 - 20);
  });

  it('at the end: the last card is drawn and nothing is left below', () => {
    const w = windowFor(1000, { ...g, top: -(250 * 300 - 900) }, 900);
    expect(w.to).toBe(1000);
    expect(w.after).toBe(0);
  });

  it('a last row that is not full is drawn whole, never past the end of the list', () => {
    const w = windowFor(1001, { ...g, top: -(251 * 300) }, 900);
    expect(w.to).toBe(1001);
    expect(w.from).toBeLessThan(1001);
  });

  it('scrolled far past the grid (the list got shorter): still draws at least the last row', () => {
    const w = windowFor(500, { ...g, top: -1e6 }, 900);
    expect(w.to).toBe(500);
    expect(w.to - w.from).toBeGreaterThan(0);
  });

  it('grid still far below the screen: draws the first rows only', () => {
    const w = windowFor(1000, { ...g, top: 5000 }, 900);
    expect(w.from).toBe(0);
    expect(w.to).toBeGreaterThan(0);
    expect(w.before).toBe(0);
  });
});
