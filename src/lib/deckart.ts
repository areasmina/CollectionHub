import type { Deck } from './db';
import { norm } from './names';

/**
 * The commander art picked for one deck (right-click the deck → CHANGE ART). Only pictures change: the price, set
 * and every other detail of the card still come from the card data, so ownership and price maths stay the same.
 * `name` is the commander it was picked for: after a commander change the old pick is simply ignored.
 */
export type DeckArt = { name: string; id: string; set: string; cn: string; img: string; back?: string };

const safe = (u?: string) => (u && /^https:\/\//.test(u) ? u : undefined);

/** The deck's own commander art, or undefined when it has none (or it belongs to an earlier commander). */
export function deckArtOf(deck: Pick<Deck, 'commander' | 'cmdrArt'>): DeckArt | undefined {
  const a = deck.cmdrArt;
  if (!a || !deck.commander || norm(a.name) !== norm(deck.commander) || !safe(a.img)) return undefined;
  return a;
}

/** The card with this deck's chosen commander pictures, when the card is that commander; otherwise unchanged. */
export function withDeckArt<T extends { key: string; img?: string; back?: string }>(card: T | undefined, deck: Pick<Deck, 'commander' | 'cmdrArt'>): T | undefined {
  const a = deckArtOf(deck);
  if (!card || !a || card.key !== norm(a.name)) return card;
  return { ...card, img: a.img, back: safe(a.back) };
}
