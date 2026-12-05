import { describe, expect, it } from 'vitest';
import { STACK_SIZES, stackColumns } from './stackLayout';

const used = (width: number, groups: number, zoom: 's' | 'm' | 'l', gap = 12) => {
  const { cols, w } = stackColumns(width, groups, zoom, gap);
  return { cols, w, span: cols * w + (cols - 1) * gap };
};

describe('STACKS columns use the whole width', () => {
  it('seven groups on a wide screen share the whole row (Guillermo’s screenshot: two thirds were used)', () => {
    const r = used(1808, 7, 'm');
    expect(r.cols).toBe(7);
    expect(r.span).toBeLessThanOrEqual(1808);
    expect(r.span).toBeGreaterThan(1808 - 8);
  });
  it('rows are even: 8 groups that fit 7 to a row become 4 + 4, not 7 + 1', () => {
    const fit7 = 7 * 150 + 6 * 12 + 50; // room for 7 at M, not 8
    expect(stackColumns(fit7, 8, 'm', 12).cols).toBe(4);
  });
  it('a tablet wraps into even rows that still fill the width', () => {
    const r = used(772, 8, 'm');
    expect(r.cols).toBe(4);
    expect(r.span).toBeGreaterThan(772 - 8);
    expect(r.w).toBeGreaterThanOrEqual(STACK_SIZES.m.min);
  });
  it('never wider than the size’s largest card (two groups do not make screen-sized cards)', () => {
    expect(stackColumns(1808, 2, 'm', 12).w).toBe(STACK_SIZES.m.max);
    expect(stackColumns(1808, 2, 'l', 12).w).toBe(STACK_SIZES.l.max);
  });
  it('never narrower than the size’s smallest card while there is room for it', () => {
    for (const z of ['s', 'm', 'l'] as const) for (const n of [1, 3, 7, 9, 12]) for (const W of [500, 780, 1000, 1380, 1808, 2280]) {
      const { cols, w } = stackColumns(W, n, z, 12);
      expect(w).toBeGreaterThanOrEqual(Math.min(STACK_SIZES[z].min, W));
      expect(cols * w + (cols - 1) * 12).toBeLessThanOrEqual(Math.max(W, STACK_SIZES[z].min));
    }
  });
  it('a bigger card size gives fewer, wider columns', () => {
    expect(stackColumns(1808, 7, 'l', 12).cols).toBeLessThan(stackColumns(1808, 7, 's', 12).cols + 1);
    expect(stackColumns(1380, 8, 'l', 12).w).toBeGreaterThan(stackColumns(1380, 8, 's', 12).w);
  });
});
