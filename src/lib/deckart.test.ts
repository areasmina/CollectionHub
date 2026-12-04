import { describe, expect, it } from 'vitest';
import { deckArtOf, withDeckArt } from './deckart';

const art = { name: 'Krenko, Mob Boss', id: 'p2', set: 'm13', cn: '139', img: 'https://cards.scryfall.io/small/front/m13.jpg' };
const card: { key: string; name: string; img: string; usd: string; back?: string } = { key: 'krenko, mob boss', name: 'Krenko, Mob Boss', img: 'https://cards.scryfall.io/small/front/fdn.jpg', usd: '1.00' };

describe('deck commander art', () => {
  it('shows the picked printing on the commander only, keeping price and everything else', () => {
    const deck = { commander: 'Krenko, Mob Boss', cmdrArt: art };
    expect(withDeckArt(card, deck)).toEqual({ ...card, img: art.img, back: undefined });
    const other = { key: 'goblin bushwhacker', img: 'https://x/y.jpg' };
    expect(withDeckArt(other, deck)).toBe(other);
  });
  it('leaves the card alone when the deck has no pick', () => {
    expect(withDeckArt(card, { commander: 'Krenko, Mob Boss' })).toBe(card);
    expect(withDeckArt(undefined, { commander: 'Krenko, Mob Boss', cmdrArt: art })).toBeUndefined();
  });
  it('ignores a pick made for an earlier commander', () => {
    const deck = { commander: 'Krenko, Tin Street Kingpin', cmdrArt: art };
    expect(deckArtOf(deck)).toBeUndefined();
    expect(withDeckArt({ ...card, key: 'krenko, tin street kingpin' }, deck)?.img).toBe(card.img);
  });
  it('only takes https pictures (synced data is not trusted blindly)', () => {
    expect(deckArtOf({ commander: 'Krenko, Mob Boss', cmdrArt: { ...art, img: 'javascript:alert(1)' } })).toBeUndefined();
    expect(withDeckArt(card, { commander: 'Krenko, Mob Boss', cmdrArt: { ...art, back: 'http://x' } })?.back).toBeUndefined();
  });
});
