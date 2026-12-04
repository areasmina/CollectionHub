import { db, type Deck } from './db';
import { saveDeckSnapshot } from './deckhistory';

/**
 * Saved-deck writes the screens use (cleanup Phase C: screens ask, this file writes). Each one is the exact write the
 * screen used to make itself; deck-list edits with history and undo stay in lib/deckedit.ts.
 */

/** Saves a new deck (stamped with the time) and returns its id. */
export const addDeck = (deck: Omit<Deck, 'id' | 'updated'>) => db.decks.add({ ...deck, updated: Date.now() });

/** A copy of a deck under a new name (its own card list and tags, so editing one leaves the other alone); returns its id. */
export function duplicateDeck(deck: Deck, name: string) {
  const { id: _, updated: _u, ...copy } = deck;
  return addDeck({ ...copy, name, cards: deck.cards.map((c) => ({ ...c })), tags: deck.tags && [...deck.tags] });
}

export const deleteDeck = (id: number) => db.decks.delete(id);
export const renameDeck = (id: number, name: string) => db.decks.update(id, { name });
export const setDeckColour = (id: number, color: string) => db.decks.update(id, { color });
/** This deck's commander art (a printing from Scryfall), or undefined to go back to the usual art. */
export const setDeckCmdrArt = (id: number, art: import('./deckart').DeckArt | undefined) => db.decks.update(id, { cmdrArt: art });
export const setDeckNote = (id: number, note: string) => db.decks.update(id, { note });

/** Deck light: on = active (its cards count as in use in the binder), off = put away. */
export const setDeckActive = (id: number, on: boolean) => db.decks.update(id, { inactive: on ? undefined : true });

/** Adds a tag the deck doesn't have yet; false when it already had it. */
export async function addDeckTag(deck: Deck, tag: string) {
  const tags = deck.tags ?? [];
  if (!tag || tags.includes(tag)) return false;
  await db.decks.update(deck.id!, { tags: [...tags, tag] });
  return true;
}
export const removeDeckTag = (deck: Deck, tag: string) => db.decks.update(deck.id!, { tags: (deck.tags ?? []).filter((x) => x !== tag) });

/** Puts back fields saved before an edit (an undo). */
export const restoreDeckFields = (id: number, before: Partial<Deck>) => db.decks.update(id, before);

/** Replaces a saved deck's name and list in place, after a HISTORY checkpoint so the version before can be put back. */
export function replaceDeckList(deck: Deck, name: string, cards: Deck['cards'], label: string) {
  saveDeckSnapshot(deck, label);
  return db.decks.update(deck.id!, { name, cards, updated: Date.now() });
}
