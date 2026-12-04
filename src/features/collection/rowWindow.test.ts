import { describe, expect, it } from 'vitest';
import { listWindowFor, OVERSCAN_ROWS, windowFor } from './rowWindow';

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

describe('listWindowFor: which rows a big LIST draws (rows of different heights)', () => {
  // 1,000 rows, every tenth one taller (a long name on two lines)
  const heights = Array.from({ length: 1000 }, (_, i) => (i % 10 === 0 ? 100 : 80));
  const sum = (a: number, b: number) => a + b;
  const whole = heights.reduce(sum, 0);

  it('at the top: the rows covering the asked part, nothing above, the rest stood in for below', () => {
    const w = listWindowFor(heights, -500, 1500);
    expect(w.from).toBe(0);
    expect(w.before).toBe(0);
    expect(heights.slice(0, w.to).reduce(sum, 0)).toBeGreaterThanOrEqual(1500);
    expect(heights.slice(0, w.to - 1).reduce(sum, 0)).toBeLessThan(1500);
  });

  it('page height never changes: spacer above + drawn rows + spacer below is the whole list, wherever you are', () => {
    for (const top of [0, 333, 5000, 40000, whole - 900, whole + 5000]) {
      const w = listWindowFor(heights, top, top + 2000);
      expect(w.before + heights.slice(w.from, w.to).reduce(sum, 0) + w.after).toBe(whole);
      expect(w.before).toBe(heights.slice(0, w.from).reduce(sum, 0));
      expect(w.to).toBeGreaterThan(w.from); // never an empty window
    }
  });

  it('in the middle: the first drawn row reaches into the asked part and the drawn rows cover all of it', () => {
    const w = listWindowFor(heights, 40000, 42000);
    expect(w.before).toBeLessThanOrEqual(40000);
    expect(w.before + heights[w.from]).toBeGreaterThan(40000);
    expect(w.before + heights.slice(w.from, w.to).reduce(sum, 0)).toBeGreaterThanOrEqual(42000);
  });

  it('at the end, or past it after a search shortened the list: the last row is drawn and nothing is left below', () => {
    expect(listWindowFor(heights, whole - 500, whole + 500)).toMatchObject({ to: 1000, after: 0 });
    const past = listWindowFor(heights.slice(0, 10), 50000, 52000);
    expect(past).toMatchObject({ from: 9, to: 10, after: 0 });
  });
});
