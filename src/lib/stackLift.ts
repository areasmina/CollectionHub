/**
 * STACKS view, touch (Guillermo, Dec 4: "like Archidekt or Moxfield"). In a stack only the name bar of each card shows.
 * With a mouse, pointing at a card already slides the cards below it out of the way (CSS :hover). A finger has no
 * hover, so the first tap on a covered card lifts it (the stack parts below it) instead of acting on it; a tap on a card
 * that is already whole (lifted, or the last of its column) does what a tap always does (swap, preview).
 */
export type StackTap = 'lift' | 'pass';

/** What a click on a stacked card should do. `touch`: the click came from a finger or pen, or the device has no hover. */
export function stackTap({ touch, last, lifted }: { touch: boolean; last: boolean; lifted: boolean }): StackTap {
  if (!touch || last || lifted) return 'pass';
  return 'lift';
}

const LIFT = 'data-lift';

/** onClickCapture for a STACKS card list: lifts a covered card on the first tap (see stackTap). */
export function onStackClickCapture(e: React.MouseEvent<HTMLElement>) {
  const target = e.target as Element | null;
  const li = target?.closest?.('ul.zstacks > li');
  if (!li || !e.currentTarget.contains(li)) return;
  const kind = (e.nativeEvent as PointerEvent).pointerType;
  const noHover = typeof matchMedia === 'function' && matchMedia('(hover: none)').matches;
  const touch = kind === 'touch' || kind === 'pen' || (!kind && noHover && e.detail > 0);
  const verdict = stackTap({ touch, last: li === li.parentElement?.lastElementChild, lifted: li.hasAttribute(LIFT) });
  if (verdict === 'pass') return;
  e.preventDefault();
  e.stopPropagation();
  // one lifted card at a time on the page
  document.querySelectorAll(`ul.zstacks > li[${LIFT}]`).forEach((x) => x.removeAttribute(LIFT));
  li.setAttribute(LIFT, '');
}
