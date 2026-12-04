import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';

/**
 * Big binders draw only the cards near the screen (Dec 2, speed test in docs/SPEED.md): with thousands of cards on the
 * page, every SHOW MORE and every search rebuilt and restyled all of them. A grid this long now keeps the rows around
 * the screen and stands in for the rest with two empty spacers of exactly their height, so the page is just as tall,
 * the scroll bar is the same and every card is where it was.
 */

/** Lists up to this long are drawn whole, exactly as before. */
export const WINDOW_FROM = 400;
/** Cards drawn before the grid has been measured: enough for two rows at every size. */
export const FIRST_CHUNK = 120;
/** Extra rows drawn above and below the screen, so a fast scroll never shows a gap. */
export const OVERSCAN_ROWS = 8;

export interface Geometry {
  cols: number; // cards per row
  rowH: number; // one row plus the gap under it, px
  gap: number; // the gap between rows, px
  top: number; // where row 0 starts, px from the top of the viewport (negative once scrolled past)
}
export interface Window {
  from: number; // first card drawn
  to: number; // one past the last card drawn
  before: number; // spacer height above the drawn cards, px
  after: number; // spacer height below them, px
}

/** Which cards to draw for a list of `n` cards in this grid, with a viewport `viewH` px tall. Pure. */
export function windowFor(n: number, g: Geometry, viewH: number, overscan = OVERSCAN_ROWS): Window {
  const rows = Math.ceil(n / g.cols);
  const first = Math.max(0, Math.floor(-g.top / g.rowH) - overscan);
  const last = Math.min(rows, Math.ceil((viewH - g.top) / g.rowH) + overscan);
  const start = Math.min(first, Math.max(0, last - 1));
  const end = Math.max(last, start + 1);
  // a spacer is a grid row of its own, so it already gets one gap below it: take that off its height
  const space = (r: number) => (r > 0 ? r * g.rowH - g.gap : 0);
  return { from: start * g.cols, to: Math.min(n, end * g.cols), before: space(start), after: space(rows - end) };
}

/** Where the grid's rows are, measured from the cards it has drawn (`from` = index of the first one). */
export interface Measured {
  cols: number;
  rowH: number;
  gap: number;
  offset: number; // row 0's top, px below the top of the grid element
}

/** Measures the grid from the cards it has drawn. Null until at least two rows are drawn. */
export function measure(ul: HTMLElement, from: number): Measured | null {
  const tiles = [...ul.children].filter((c) => !c.hasAttribute('data-spacer')) as HTMLElement[];
  if (tiles.length < 2) return null;
  const tops = tiles.map((t) => t.getBoundingClientRect().top); // exact, where offsetTop rounds to whole pixels
  let cols = 1;
  while (cols < tiles.length && Math.abs(tops[cols] - tops[0]) < 1) cols++;
  if (cols >= tiles.length) return null; // one row only: nothing to measure the row height from
  const lastRowStart = Math.floor((tiles.length - 1) / cols) * cols;
  const rowH = (tops[lastRowStart] - tops[0]) / (lastRowStart / cols); // the average row, if some are taller
  if (!(rowH > 0)) return null;
  const gap = parseFloat(getComputedStyle(ul).rowGap) || 0;
  const offset = tops[0] - ul.getBoundingClientRect().top - Math.floor(from / cols) * rowH;
  return { cols, rowH, gap, offset };
}

const same = (a: Window, b: Window) => a.from === b.from && a.to === b.to && Math.abs(a.before - b.before) < 0.5 && Math.abs(a.after - b.after) < 0.5;

/**
 * The window to draw for a list of `n` cards in the grid `ul`, or null when the list is short enough to draw whole.
 * It follows the scroll, the screen size and the card size; a longer or shorter list (SHOW MORE, search) is worked
 * out again before the screen is painted, so the page never jumps.
 */
export function useRowWindow(n: number, ul: RefObject<HTMLElement | null>): Window | null {
  const on = n > WINDOW_FROM;
  // null until the grid has been measured: then the first cards are drawn, to measure them
  const [measured, setWin] = useState<Window | null>(null);
  const w = measured ?? { from: 0, to: Math.min(n, FIRST_CHUNK), before: 0, after: 0 };
  // the list got shorter than the window (a search): draw what exists until the window is worked out again
  const win = w.to <= n ? w : { from: Math.min(w.from, n), to: n, before: w.from < n ? w.before : 0, after: 0 };
  const winRef = useRef(win);
  const geo = useRef<Measured | null>(null);
  const recompute = useRef(() => {});
  const spins = useRef(0); // window moves in a row without the screen being painted (a safety stop, see below)

  // after every draw (and before the screen is painted): measure, and move the window if it should
  useLayoutEffect(() => {
    winRef.current = win;
    recompute.current = () => {
      const el = ul.current;
      if (!el) return;
      const m = measure(el, winRef.current.from);
      // a new measure that differs by a fraction of a pixel is the same grid: keeping the old one stops the window from
      // flickering between two sizes
      const old = geo.current;
      if (m && !(old && old.cols === m.cols && Math.abs(old.rowH - m.rowH) < 0.5 && Math.abs(old.offset - m.offset) < 2)) geo.current = m;
      const g = geo.current;
      if (!g) return; // not measured yet: the first cards stay
      const next = windowFor(n, { ...g, top: el.getBoundingClientRect().top + g.offset }, innerHeight);
      if (measured && same(next, winRef.current)) return;
      // safety stop: should the measures ever disagree with each other forever, settle where we are instead of looping
      // (React would give up and blank the screen); the next scroll or resize carries on
      if (++spins.current > 6) return;
      if (spins.current === 1) requestAnimationFrame(() => (spins.current = 0));
      setWin(next);
    };
    if (on) recompute.current();
  });

  useEffect(() => {
    const el = ul.current;
    if (!on || !el) return;
    let frame = 0;
    const soon = () => (frame ||= requestAnimationFrame(() => ((frame = 0), recompute.current())));
    addEventListener('scroll', soon, { passive: true });
    addEventListener('resize', soon);
    const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(soon) : null;
    ro?.observe(el);
    return () => {
      cancelAnimationFrame(frame);
      removeEventListener('scroll', soon);
      removeEventListener('resize', soon);
      ro?.disconnect();
    };
  }, [on, ul]);

  return on ? win : null;
}

/*
 * LIST view (Dec 4): the same idea for the list of rows, which was still drawn whole. Rows are not all the same height
 * (a long name wraps, "in N decks" adds a line), so each drawn row's height is measured and remembered, and rows not
 * drawn yet count as the average of the measured ones. When a row turns out taller or shorter than guessed while it
 * sits above the screen, the browser's scroll anchoring keeps what you are looking at in place.
 */

/** Which rows to draw: `heights[i]` is row i's height (measured or guessed), `top` and `bottom` the part of the list
 *  that must be covered, in px from the list's own top (the screen plus the extra rows on both sides). Pure. */
export function listWindowFor(heights: ArrayLike<number>, top: number, bottom: number): Window {
  const n = heights.length;
  let y = 0;
  let from = n;
  for (let i = 0; i < n; i++) {
    if (y + heights[i] > top) {
      from = i;
      break;
    }
    y += heights[i];
  }
  if (from === n) {
    // scrolled past the end (the list got shorter): draw the last row
    from = Math.max(0, n - 1);
    y = 0;
    for (let i = 0; i < from; i++) y += heights[i];
  }
  const before = y;
  let to = from;
  while (to < n && (to === from || y < bottom)) y += heights[to++];
  let after = 0;
  for (let i = to; i < n; i++) after += heights[i];
  return { from, to, before, after };
}

/** The window to draw for a list of rows (keys in list order) in the list `ul`, or null when the list is short enough
 *  to draw whole. Like useRowWindow: follows scroll, screen size and the list itself, and works out a new window before
 *  the screen is painted. */
export function useListWindow(keys: readonly (string | number | undefined)[], ul: RefObject<HTMLElement | null>): Window | null {
  const n = keys.length;
  const on = n > WINDOW_FROM;
  const [measured, setWin] = useState<Window | null>(null);
  const w = measured ?? { from: 0, to: Math.min(n, FIRST_CHUNK), before: 0, after: 0 };
  const win = w.to <= n ? w : { from: Math.min(w.from, n), to: n, before: w.from < n ? w.before : 0, after: 0 };
  const winRef = useRef(win);
  const keysRef = useRef(keys);
  const sizes = useRef(new Map<string | number, number>()); // measured row heights, by the row's key
  const recompute = useRef(() => {});
  const spins = useRef(0);

  useLayoutEffect(() => {
    winRef.current = win;
    keysRef.current = keys;
    recompute.current = () => {
      const el = ul.current;
      if (!el) return;
      const ks = keysRef.current;
      const rows = [...el.children].filter((c) => !c.hasAttribute('data-spacer')) as HTMLElement[];
      if (!rows.length) return;
      // remember each drawn row's height: the distance to the next row's top, the last one by its own box
      const tops = rows.map((r) => r.getBoundingClientRect());
      for (let i = 0; i < rows.length; i++) {
        const k = ks[winRef.current.from + i];
        if (k === undefined) continue;
        const h = i + 1 < rows.length ? tops[i + 1].top - tops[i].top : tops[i].height;
        if (h > 0) sizes.current.set(k, h);
      }
      let sum = 0;
      let count = 0;
      for (const h of sizes.current.values()) {
        sum += h;
        count++;
      }
      const guess = count ? sum / count : 0;
      if (!guess) return;
      const heights = new Float64Array(ks.length);
      for (let i = 0; i < ks.length; i++) heights[i] = sizes.current.get(ks[i] as string | number) ?? guess;
      // where the list's first row starts, on screen
      const first = tops[0].top - (winRef.current.before > 0 ? winRef.current.before : 0);
      const extra = OVERSCAN_ROWS * guess;
      const next = listWindowFor(heights, -first - extra, innerHeight - first + extra);
      if (measured && same(next, winRef.current)) return;
      if (++spins.current > 6) return;
      if (spins.current === 1) requestAnimationFrame(() => (spins.current = 0));
      setWin(next);
    };
    if (on) recompute.current();
  });

  useEffect(() => {
    const el = ul.current;
    if (!on || !el) return;
    let frame = 0;
    const soon = () => (frame ||= requestAnimationFrame(() => ((frame = 0), recompute.current())));
    addEventListener('scroll', soon, { passive: true });
    addEventListener('resize', soon);
    const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(soon) : null;
    ro?.observe(el);
    return () => {
      cancelAnimationFrame(frame);
      removeEventListener('scroll', soon);
      removeEventListener('resize', soon);
      ro?.disconnect();
    };
  }, [on, ul]);

  return on ? win : null;
}
