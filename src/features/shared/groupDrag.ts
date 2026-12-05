import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { haptic } from '../../lib/haptics';
import { applyOrder, mergeSaved, moveGroup, ORDER_EVENT, readOrder, sameOrder, writeOrder } from '../../lib/groupOrder';
import { stackColumns, type StackZoom } from '../../lib/stackLayout';

/*
 * Drag a card group by its title to put it somewhere else (Guillermo, Dec 4). Works in every view: in STACKS the groups
 * are columns, in GRID and the lists they are blocks one under the other.
 *   mouse  · press a group's title and move: the group follows, a yellow line shows where it will land. A plain click
 *            still folds the group, as before.
 *   touch  · press and hold the title for a moment (the phone ticks), then move. A quick swipe on a title scrolls the
 *            page as it always did, so dragging never fights the scroll.
 *   keys   · on a focused title, Alt + arrow moves the group one place.
 * The order is kept per deck (and per grouping) on this device: see src/lib/groupOrder.ts.
 */

const HOLD_MS = 380; // touch: how long to hold before the group lifts
const SLOP = 8; // px a finger may wander while holding, or a mouse may move before it counts as a drag
const EDGE = 64; // px from the top or bottom of the screen where a drag scrolls the page

type Drag = {
  from: string;
  id: number;
  x0: number;
  y0: number;
  touch: boolean;
  live: boolean;
  timer?: number;
  root: HTMLElement | null;
  ghost?: HTMLElement;
  target?: { h: string; after: boolean };
};

const groupEl = (el: Element | null) => el?.closest<HTMLElement>('[data-group]') ?? null;

/** The group under (or nearest to) a point, and whether the point is past its middle. `x`: groups sit side by side. */
function dropAt(root: HTMLElement, x: number, y: number, sideways: boolean) {
  let best: { h: string; after: boolean; d: number } | null = null;
  for (const el of root.querySelectorAll<HTMLElement>(':scope > [data-group], :scope > * > [data-group]')) {
    const r = el.getBoundingClientRect();
    if (!r.width && !r.height) continue;
    const dx = x < r.left ? r.left - x : x > r.right ? x - r.right : 0;
    const dy = y < r.top ? r.top - y : y > r.bottom ? y - r.bottom : 0;
    const d = dx * dx + dy * dy;
    if (!best || d < best.d) best = { h: el.dataset.group!, after: sideways ? x > r.left + r.width / 2 : y > r.top + r.height / 2, d };
  }
  return best;
}

/**
 * Your order of a list's groups, and what makes each group's title draggable.
 * `scope`: whose order this is (a deck, the commander page, the Collection) and for which grouping.
 * Returns the groups in your order, `title(h)` to spread on that group's <summary>, `custom` when you moved something,
 * and `reset` to go back to the usual order.
 */
export function useGroupOrder(scope: string, headers: readonly string[], sideways: boolean) {
  // read from storage again when the scope changes or any list with the same scope saves (writeOrder's event)
  const [ver, setVer] = useState(0);
  useEffect(() => {
    const on = (e: Event) => (e as CustomEvent<string>).detail === scope && setVer((n) => n + 1);
    window.addEventListener(ORDER_EVENT, on);
    return () => window.removeEventListener(ORDER_EVENT, on);
  }, [scope]);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- `ver` is the signal that storage changed
  const saved = useMemo(() => readOrder(scope), [scope, ver]);
  const key = headers.join('\u0001');
  // eslint-disable-next-line react-hooks/exhaustive-deps -- `key` stands for `headers` (a new array on every draw)
  const order = useMemo(() => applyOrder(headers, saved), [key, saved]);
  const live = useRef({ order, saved, sideways, scope });
  useLayoutEffect(() => {
    live.current = { order, saved, sideways, scope };
  });

  const commit = useCallback((next: string[]) => {
    const { order: now, saved: was, scope: sc } = live.current;
    if (sameOrder(next, now)) return;
    writeOrder(sc, mergeSaved(was, next)); // its event redraws every list with this scope, this one included
    haptic('success');
  }, []);

  const drag = useRef<Drag | null>(null);
  const [state, setState] = useState<{ from: string; to?: string; after?: boolean } | null>(null);
  const swallowClick = useRef(false);

  const finish = useCallback(
    (drop: boolean) => {
      const d = drag.current;
      drag.current = null;
      if (!d) return;
      if (d.timer) window.clearTimeout(d.timer);
      d.ghost?.remove();
      document.documentElement.classList.remove('ch-groupdrag');
      setState(null);
      if (!d.live) return;
      swallowClick.current = true; // the click that ends a drag must not fold the group
      window.setTimeout(() => (swallowClick.current = false), 0);
      if (drop && d.target) commit(moveGroup(live.current.order, d.from, d.target.h, d.target.after));
    },
    [commit],
  );

  const lift = useCallback((d: Drag) => {
    d.live = true;
    if (d.timer) window.clearTimeout(d.timer);
    document.documentElement.classList.add('ch-groupdrag');
    const ghost = document.createElement('div');
    ghost.className = 'groupghost';
    ghost.setAttribute('aria-hidden', 'true');
    ghost.textContent = d.from;
    ghost.style.transform = `translate(${d.x0 + 12}px, ${d.y0 + 12}px)`;
    document.body.append(ghost);
    d.ghost = ghost;
    haptic('select');
    setState({ from: d.from });
  }, []);

  // pointer moves and ends, on the window while a press on a title is alive
  useEffect(() => {
    const move = (e: PointerEvent) => {
      const d = drag.current;
      if (!d || e.pointerId !== d.id) return;
      const far = Math.hypot(e.clientX - d.x0, e.clientY - d.y0) > SLOP;
      if (!d.live) {
        if (!far) return;
        if (d.touch) return finish(false); // moved before the hold: it is a scroll, not a drag
        lift(d);
      }
      e.preventDefault();
      if (d.ghost) d.ghost.style.transform = `translate(${e.clientX + 12}px, ${e.clientY + 12}px)`;
      if (e.clientY < EDGE) window.scrollBy(0, -12);
      else if (e.clientY > window.innerHeight - EDGE) window.scrollBy(0, 12);
      const at = d.root && dropAt(d.root, e.clientX, e.clientY, live.current.sideways);
      d.target = at && at.h !== d.from ? { h: at.h, after: at.after } : undefined;
      setState((s) => (s && (s.to !== d.target?.h || s.after !== d.target?.after) ? { from: d.from, to: d.target?.h, after: d.target?.after } : s));
    };
    const up = (e: PointerEvent) => drag.current && e.pointerId === drag.current.id && finish(true);
    const cancel = (e: PointerEvent) => drag.current && e.pointerId === drag.current.id && finish(false);
    // once a touch drag is live, the finger moves the group, not the page
    const touchmove = (e: TouchEvent) => drag.current?.live && e.cancelable && e.preventDefault();
    const key = (e: KeyboardEvent) => e.key === 'Escape' && drag.current && finish(false);
    window.addEventListener('pointermove', move, { passive: false });
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', cancel);
    window.addEventListener('touchmove', touchmove, { passive: false });
    window.addEventListener('keydown', key);
    return () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', cancel);
      window.removeEventListener('touchmove', touchmove);
      window.removeEventListener('keydown', key);
      finish(false);
    };
  }, [finish, lift]);

  const title = useCallback(
    (h: string) => ({
      'data-grip': '',
      title: 'Drag to move this group (Alt + arrows with the keyboard)',
      'aria-keyshortcuts': 'Alt+ArrowLeft Alt+ArrowRight Alt+ArrowUp Alt+ArrowDown',
      onPointerDown: (e: React.PointerEvent<HTMLElement>) => {
        if (e.button !== 0 || drag.current || live.current.order.length < 2) return;
        if ((e.target as Element).closest('button, a, input, select, textarea, [role="button"]')) return;
        const touch = e.pointerType === 'touch' || e.pointerType === 'pen';
        const root = groupEl(e.currentTarget)?.parentElement ?? null;
        const d: Drag = { from: h, id: e.pointerId, x0: e.clientX, y0: e.clientY, touch, live: false, root };
        if (touch) d.timer = window.setTimeout(() => drag.current === d && lift(d), HOLD_MS);
        drag.current = d;
      },
      onClickCapture: (e: React.MouseEvent) => {
        if (!swallowClick.current) return;
        e.preventDefault();
        e.stopPropagation();
      },
      // a long press on a phone would open the browser's own menu over the drag
      onContextMenu: (e: React.MouseEvent) => drag.current?.touch && e.preventDefault(),
      onKeyDown: (e: React.KeyboardEvent) => {
        if (!e.altKey || !/^Arrow(Left|Right|Up|Down)$/.test(e.key)) return;
        const now = live.current.order;
        const i = now.indexOf(h);
        const back = e.key === 'ArrowLeft' || e.key === 'ArrowUp';
        const j = back ? i - 1 : i + 1;
        if (i < 0 || j < 0 || j >= now.length) return;
        e.preventDefault();
        commit(moveGroup(now, h, now[j], !back));
        const el = e.currentTarget as HTMLElement;
        requestAnimationFrame(() => el.focus());
      },
    }),
    [commit, lift],
  );

  /** Data attributes for a group's box: the group's name, and the drag marks (lifted, drop before / after). */
  const box = useCallback(
    (h: string) => ({
      'data-group': h,
      'data-drag': state?.from === h ? 'from' : undefined,
      'data-drop': state?.to === h ? (state.after ? 'after' : 'before') : undefined,
    }),
    [state],
  );

  const reset = useCallback(() => {
    writeOrder(live.current.scope, null);
    haptic('undo');
  }, []);

  return { order, title, box, custom: !!saved?.length && !sameOrder(order, [...headers]), reset };
}

/**
 * STACKS columns that use the whole width (src/lib/stackLayout.ts): measures the list box and returns the CSS
 * variables for its grid. Phones keep their fixed 3 / 2 / 1 columns (CSS), so this only matters above 700px.
 */
export function useStackLayout(groups: number, zoom: StackZoom, on: boolean) {
  const [el, setEl] = useState<HTMLElement | null>(null);
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    if (!on || !el || typeof ResizeObserver === 'undefined') return;
    // a ResizeObserver reports once as soon as it starts watching, then on every size change
    const ro = new ResizeObserver(() => setWidth(el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, [el, on]);
  if (!on || !width) return { ref: setEl, style: undefined };
  const cs = el ? getComputedStyle(el) : null;
  const gap = (cs && parseFloat(cs.columnGap)) || 12;
  const inner = width - (cs ? parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight) || 0 : 0);
  const { cols, w } = stackColumns(inner, groups, zoom, gap);
  return { ref: setEl, style: { '--stack-cols': cols, '--stack-w': `${w}px` } as React.CSSProperties };
}
