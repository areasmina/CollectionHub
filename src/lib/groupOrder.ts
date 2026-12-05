/**
 * Your own order of a list's card groups (Guillermo, Dec 4: "we should be able to drag and move around the groups of
 * cards"). Creatures, Instants, Lands... normally come in the page's own order; once you drag a group somewhere else,
 * that order is kept on this device for that deck (or the commander page, or the Collection) and that grouping.
 *
 * Only the ORDER is kept, never which cards are in a group: groups come and go as filters, searches and the deck change.
 * A group that is not in your saved order (a new Battles group, say) keeps its usual place next to its usual neighbour.
 */

/** The groups to show, in your order: saved ones as you left them, any others next to their usual neighbour. */
export function applyOrder(headers: readonly string[], saved: readonly string[] | null | undefined): string[] {
  if (!saved?.length) return [...headers];
  const here = new Set(headers);
  const out = saved.filter((h, i) => here.has(h) && saved.indexOf(h) === i);
  const placed = new Set(out);
  headers.forEach((h, i) => {
    if (placed.has(h)) return;
    // after the closest group before it in the usual order that is already placed; first if there is none
    let at = 0;
    for (let j = i - 1; j >= 0; j--) {
      const k = out.indexOf(headers[j]);
      if (k >= 0) {
        at = k + 1;
        break;
      }
    }
    out.splice(at, 0, h);
    placed.add(h);
  });
  return out;
}

/** `order` with `from` moved just before (or after) `to`. Unknown names or a move onto itself change nothing. */
export function moveGroup(order: readonly string[], from: string, to: string, after: boolean): string[] {
  if (from === to || !order.includes(from) || !order.includes(to)) return [...order];
  const out = order.filter((h) => h !== from);
  out.splice(out.indexOf(to) + (after ? 1 : 0), 0, from);
  return out;
}

/** The order to save after a move: the groups on screen as they are now, and the saved groups that are hidden right
 *  now (filtered out, say) kept behind the same neighbour as before, so they come back where you put them. */
export function mergeSaved(saved: readonly string[] | null | undefined, shown: readonly string[]): string[] {
  const out = [...shown];
  const prev = saved ?? [];
  prev.forEach((h, i) => {
    if (out.includes(h)) return;
    const before = i > 0 ? out.indexOf(prev[i - 1]) : -1;
    out.splice(before + 1, 0, h);
  });
  return out;
}

/** The same order, as far as the groups on screen go (no need to save or redraw). */
export const sameOrder = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((h, i) => h === b[i]);

const PREFIX = 'ch:grouporder:';
export const ORDER_EVENT = 'ch:grouporder';

/** The saved order for a list, or null (also when storage is blocked or holds something else). */
export function readOrder(scope: string): string[] | null {
  try {
    const raw = localStorage.getItem(PREFIX + scope);
    const v: unknown = raw ? JSON.parse(raw) : null;
    return Array.isArray(v) && v.every((x) => typeof x === 'string') ? (v as string[]).slice(0, 200) : null;
  } catch {
    return null;
  }
}

/** Keep (or with null, forget) the order for a list, and tell every list on the page that shows the same scope. */
export function writeOrder(scope: string, order: readonly string[] | null) {
  try {
    if (order) localStorage.setItem(PREFIX + scope, JSON.stringify(order.slice(0, 200)));
    else localStorage.removeItem(PREFIX + scope);
  } catch {
    /* per-device convenience only */
  }
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent(ORDER_EVENT, { detail: scope }));
}
