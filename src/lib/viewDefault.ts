/** The card-list view saved on this device (deck page, commander page, Forge): stacks, grid, list or compact. */
export const VIEW_KEY = 'ch:cardview';

/** STACKS became the first view everywhere (Guillermo, Dec 4: "make stack view default everywhere"). Until then GRID
 *  was the default, so a saved GRID is moved to STACKS once, on this device; a saved TEXT or TABLE was a real choice
 *  and stays. After this one move, whatever you pick is kept as before. */
export const VIEW_MOVED = 'ch:cardview:stacks';
export function moveViewToStacks(store: Pick<Storage, 'getItem' | 'setItem'>) {
  if (store.getItem(VIEW_MOVED)) return;
  if (store.getItem(VIEW_KEY) === 'grid') store.setItem(VIEW_KEY, 'stacks');
  store.setItem(VIEW_MOVED, '1');
}
