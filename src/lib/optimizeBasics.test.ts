import { describe, expect, it } from 'vitest';
import type { Card, DeckCard } from './db';
import { colorCostVsProduction, extractDeckTokens, optimizeBasicLands } from './optimizeBasics';

// OPTIMIZE BASICS, colour cost vs production and the tokens list (Dec 3, `lib/optimizeBasics.ts`): what they do today.
const card = (name: string, type: string, mana = '', text = ''): Card => ({ id: name, name, key: name.toLowerCase(), type, text, ci: [], mana, legal: true });
const pool = new Map(
  [
    card('Tatyova, Benthic Druid', 'Legendary Creature — Merfolk Druid', '{3}{G}{U}', 'Landfall — you gain 1 life and draw a card.'),
    card('Cultivate', 'Sorcery', '{2}{G}', 'Search your library for up to two basic land cards.'),
    card('Counterspell', 'Instant', '{U}{U}', 'Counter target spell.'),
    card('Rhystic Study', 'Enchantment', '{2}{U}'),
    card('Lotus Cobra', 'Creature — Snake', '{1}{G}', 'Landfall — add one mana of any color.'),
    card('Sol Ring', 'Artifact', '{1}', '{T}: Add {C}{C}.'),
    card('Breeding Pool', 'Land — Forest Island', '', '({T}: Add {G} or {U}.)'),
    card('Forest', 'Basic Land — Forest', '', '({T}: Add {G}.)'),
    card('Island', 'Basic Land — Island', '', '({T}: Add {U}.)'),
    card('Plains', 'Basic Land — Plains', '', '({T}: Add {W}.)'),
    card('Beast Within', 'Instant', '{2}{G}', 'Destroy target permanent. Its controller creates a 3/3 green Beast creature token.'),
    card('Avenger of Zendikar', 'Creature — Elemental', '{5}{G}{G}', 'When this enters, create a 0/1 green Plant creature token for each land you control.'),
    card('Tireless Provisioner', 'Creature — Elf Scout', '{2}{G}', 'Landfall — Whenever a land you control enters, create a Food token or a Treasure token.'),
  ].map((c) => [c.name, c]),
);
const cardOf = (n: string) => pool.get(n);
const dc = (name: string, qty = 1, more: Partial<DeckCard> = {}): DeckCard => ({ name, qty, ...more });
const spells = [dc('Tatyova, Benthic Druid'), dc('Cultivate'), dc('Counterspell'), dc('Rhystic Study'), dc('Lotus Cobra')];
const basics = (cs: DeckCard[]) => Object.fromEntries(cs.filter((c) => ['Forest', 'Island', 'Plains'].includes(c.name)).map((c) => [c.name, c.qty]));

describe('colorCostVsProduction', () => {
  it('counts coloured pips in costs (times copies) and the lands and rocks that make each colour', () => {
    const split = colorCostVsProduction([...spells, dc('Sol Ring'), dc('Breeding Pool'), dc('Forest', 10), dc('Island', 8)], cardOf);
    // pips: G = Tatyova 1 + Cultivate 1 + Cobra 1 = 3; U = Tatyova 1 + Counterspell 2 + Rhystic 1 = 4
    // sources: Forest 10, Island 8, Breeding Pool both, Lotus Cobra "any color" counts for all five; Sol Ring makes {C} only
    expect(split).toEqual([
      { color: 'W', pips: 0, pipPct: 0, sources: 1, sourcePct: 4 },
      { color: 'U', pips: 4, pipPct: 57, sources: 10, sourcePct: 40 },
      { color: 'B', pips: 0, pipPct: 0, sources: 1, sourcePct: 4 },
      { color: 'R', pips: 0, pipPct: 0, sources: 1, sourcePct: 4 },
      { color: 'G', pips: 3, pipPct: 43, sources: 12, sourcePct: 48 },
    ]);
  });
  it('leaves out colours with no pips and no sources, and cards it has no data for', () => {
    expect(colorCostVsProduction([dc('Counterspell', 2), dc('Island', 5), dc('Unknown Card')], cardOf)).toEqual([{ color: 'U', pips: 4, pipPct: 100, sources: 5, sourcePct: 100 }]);
    expect(colorCostVsProduction([], cardOf)).toEqual([]);
  });
});

describe('optimizeBasicLands', () => {
  it('keeps the number of basics and splits them by the deck’s pips, the remainder going to the colour with most pips', () => {
    const deck = [...spells, dc('Breeding Pool'), dc('Forest', 20), dc('Island', 20)];
    const res = optimizeBasicLands(deck, cardOf, ['G', 'U']);
    expect(res.changed).toBe(true);
    // 40 basics, G 3 : U 4 → floor(17.1) = 17 Forests, floor(22.9) = 22 Islands, the 1 left over goes to blue
    expect(basics(res.next)).toEqual({ Forest: 17, Island: 23 });
    expect(res.next.filter((c) => /^(Forest|Island)$/.test(c.name)).reduce((n, c) => n + c.qty, 0)).toBe(40);
    expect(res.summary).toBe('17× Forest · 23× Island');
    // every other card is kept, in its order
    expect(res.next.slice(0, 6).map((c) => c.name)).toEqual([...spells.map((c) => c.name), 'Breeding Pool']);
    // the input is not changed (UNDO puts the old list back)
    expect(basics(deck)).toEqual({ Forest: 20, Island: 20 });
  });
  it('only makes basics of the commander’s colours: an off-colour basic is turned into on-colour ones', () => {
    const res = optimizeBasicLands([dc('Counterspell'), dc('Cultivate'), dc('Plains', 2), dc('Forest', 4)], cardOf, ['G', 'U']);
    // pips G 1 : U 2 over 6 basics → 2 Forests, 4 Islands; the Plains are gone
    expect(basics(res.next)).toEqual({ Forest: 2, Island: 4 });
  });
  it('a colour with no pips gets no basics; with no pips at all the basics are shared evenly', () => {
    expect(basics(optimizeBasicLands([dc('Counterspell'), dc('Forest', 5), dc('Island', 5)], cardOf, ['G', 'U']).next)).toEqual({ Island: 10 });
    expect(basics(optimizeBasicLands([dc('Sol Ring'), dc('Forest', 7)], cardOf, ['G', 'U']).next)).toEqual({ Forest: 4, Island: 3 });
  });
  it('changes nothing in a deck without basics or a colourless deck, and says why', () => {
    expect(optimizeBasicLands(spells, cardOf, ['G', 'U'])).toEqual({ next: spells, summary: 'No basic lands in this deck to optimize.', changed: false });
    const colourless = [dc('Sol Ring'), dc('Forest', 3)];
    expect(optimizeBasicLands(colourless, cardOf, [])).toEqual({ next: colourless, summary: 'Colorless deck — basics unchanged.', changed: false });
  });
  it('a basic keeps its own details (foil, category) when only its count changes', () => {
    const res = optimizeBasicLands([dc('Counterspell'), dc('Cultivate'), dc('Forest', 6, { foil: true, category: 'Lands' }), dc('Island', 2)], cardOf, ['G', 'U']);
    expect(res.next.find((c) => c.name === 'Forest')).toEqual({ name: 'Forest', qty: 2, foil: true, category: 'Lands' });
    expect(res.next.find((c) => c.name === 'Island')).toEqual({ name: 'Island', qty: 6 });
  });
});

describe('extractDeckTokens', () => {
  it('lists each token type once with the cards that make it, most makers first', () => {
    const deck = [dc('Beast Within'), dc('Avenger of Zendikar'), dc('Tireless Provisioner'), dc('Counterspell'), dc('Unknown Card')];
    expect(extractDeckTokens(deck, cardOf)).toEqual([
      { label: '0/1 green Plant creature', sources: ['Avenger of Zendikar'] },
      { label: '3/3 green Beast creature', sources: ['Beast Within'] },
      { label: 'Food', sources: ['Tireless Provisioner'] },
    ]);
  });
  it('a deck that makes no tokens has an empty list', () => {
    expect(extractDeckTokens(spells, cardOf)).toEqual([]);
  });
});
