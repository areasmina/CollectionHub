/**
 * First-run tour (Override OS step 10, agreed with Guillermo Dec 2): six short steps. A brand-new user (no cards yet)
 * sees it once on its own; someone who already has cards is asked once instead; either way it never comes back by
 * itself. An off switch and a replay button sit in the binder menu (Options) and the island's sync menu.
 *
 * Stored per device in localStorage 'ch:tutorial': unset = not shown yet, 'done' = seen or answered, 'off' = switched
 * off. Storage can be blocked (private windows); then nothing is shown automatically, so the tour never nags.
 */
export type TourState = 'new' | 'done' | 'off';
export const TOUR_KEY = 'ch:tutorial';
export const TOUR_EVENT = 'ch:tour-start';

export function tourState(): TourState {
  try {
    const v = localStorage.getItem(TOUR_KEY);
    return v === 'done' || v === 'off' ? v : v === null ? 'new' : 'done';
  } catch {
    return 'done';
  }
}

export function setTourState(v: TourState) {
  try {
    if (v === 'new') localStorage.removeItem(TOUR_KEY);
    else localStorage.setItem(TOUR_KEY, v);
  } catch {
    /* per-device convenience only */
  }
}

/** What to do when the app opens: start the tour, ask first (returning user), or nothing. */
export function tourOnOpen(state: TourState, hasCards: boolean): 'start' | 'ask' | null {
  if (state !== 'new') return null;
  return hasCards ? 'ask' : 'start';
}

/** Ask the open app to start the tour now (the replay buttons). */
export const startTour = () => dispatchEvent(new Event(TOUR_EVENT));

export type TourStep = { kick: string; title: string; body: string; tab?: 'discover' | 'collection' | 'decks' };
export const TOUR_STEPS: readonly TourStep[] = [
  { kick: '01 // WELCOME', title: 'Your cards run this', body: 'CollectionHub starts from the cards you own. Every number you see is measured against your binder.' },
  { kick: '02 // DISCOVER', title: 'Commanders you can build', body: 'Each row shows how much of the average EDHREC deck you already own. TOP FIT is your best match right now.', tab: 'discover' },
  { kick: '03 // DOSSIER', title: 'Open one, then forge', body: "A commander's page checks its deck against your binder. FORGE builds it live, with role meters and suggestions from your own cards first." },
  { kick: '04 // ARCHIVE', title: 'Your collection', body: 'Import from ManaBox, Moxfield or a plain list. FLT narrows the cards, DSP changes the view, and BY SET groups them like ManaBox.', tab: 'collection' },
  { kick: '05 // GARAGE', title: 'Decks as 3D stacks', body: 'Each deck keeps its own colour. An active deck lights up its cards in your collection; put it away and they are free again.', tab: 'decks' },
  { kick: '06 // ISLAND', title: 'The island goes where you want', body: 'Drag the island to any edge. Its sync button keeps your devices in step, and the search button jumps anywhere. Replay or switch off this tour from the binder menu or the sync menu.' },
];
