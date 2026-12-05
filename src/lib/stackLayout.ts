/**
 * How wide the STACKS columns are (Guillermo, Dec 4: "make sure we utilize all the available space"). Before, the
 * columns had one fixed width and filled the row from the left, so seven groups on a wide screen used two thirds of it
 * and left the rest empty. Now:
 *   - when every group fits in one row, the columns share the whole width;
 *   - when they don't, they wrap into rows that are as even as they can be (8 groups that fit 7 to a row become 4 + 4,
 *     never 7 + 1), and the columns still share the whole width;
 *   - a column never gets narrower than the card size's smallest card, nor wider than its largest (a deck with only
 *     two groups would otherwise show cards as big as the screen); past that, the leftover space goes between them.
 * Cards keep their 63:88 shape at every width (card art is sacred): only the column width changes.
 */

export type StackZoom = 's' | 'm' | 'l';

/** Smallest and largest card width per card size, in CSS pixels. */
export const STACK_SIZES: Record<StackZoom, { min: number; max: number }> = {
  s: { min: 110, max: 200 },
  m: { min: 150, max: 300 },
  l: { min: 260, max: 420 },
};

/** Columns per row and the width of each, for `groups` groups in a box `width` px wide with `gap` px between columns. */
export function stackColumns(width: number, groups: number, zoom: StackZoom, gap: number): { cols: number; w: number } {
  const { min, max } = STACK_SIZES[zoom] ?? STACK_SIZES.m;
  const n = Math.max(1, Math.floor(groups) || 1);
  const room = Math.max(0, width);
  const fit = Math.max(1, Math.floor((room + gap) / (min + gap)));
  const rows = Math.ceil(n / fit);
  const cols = Math.ceil(n / rows);
  // half a pixel short, so rounding never pushes the last column onto a new row
  const share = (room - (cols - 1) * gap) / cols - 0.5;
  return { cols, w: Math.max(Math.min(min, room), Math.min(max, Math.floor(share * 10) / 10)) };
}
