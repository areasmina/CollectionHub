import { describe, expect, it } from 'vitest';
import type { Card, DeckCard } from '../../lib/db';
import type { StepPick } from '../../brain/guided';
import { norm } from '../../lib/names';
import {
  WIZARD_STEPS,
  adjustDeckCard,
  autoFillBasics,
  deckCardsFromDraft,
  draftFromDeck,
  effectiveTarget,
  filterByMaxPrice,
  firstOpenStep,
  groupForTabletop,
  matchCommandersForCards,
  presetOf,
  readMoves,
  readTargets,
  targetSlots,
  TARGET_PRESETS,
  totalCardsIn,
  withMove,
  withTarget,
} from './guidedState';

function mkCard(name: string, partial: Partial<Card> = {}): Card {
  return {
    id: `id-${name}`,
    name,
    key: name.toLowerCase(),
    type: 'Creature',
    text: '',
    ci: [],
    legal: true,
    cmc: 2,
    ...partial,
  };
}

describe('guidedState', () => {
  it('defines the 9-step Guided Deckbuilder order', () => {
    expect(WIZARD_STEPS).toEqual([
      'commander',
      'lands',
      'ramp',
      'draw',
      'removal',
      'wipes',
      'plan',
      'rest',
      'review',
    ]);
  });

  it('matches commanders in binder that fit selected seed cards first', () => {
    const binder: Card[] = [
      mkCard('Atraxa, Praetors Voice', { type: 'Legendary Creature — Phyrexian Angel', ci: ['W', 'U', 'B', 'G'] }),
      mkCard('Krenko, Mob Boss', { type: 'Legendary Creature — Goblin Warrior', ci: ['R'] }),
      mkCard('Teysa Karlov', { type: 'Legendary Creature — Human Advisor', ci: ['W', 'B'] }),
      mkCard('Llanowar Elves', { type: 'Creature — Elf Druid', ci: ['G'] }),
    ];
    const seeds = [
      mkCard('Swords to Plowshares', { type: 'Instant', ci: ['W'] }),
      mkCard('Demonic Tutor', { type: 'Sorcery', ci: ['B'] }),
    ];

    const matches = matchCommandersForCards(seeds, binder);
    // Krenko fits 0 seeds so is omitted; Llanowar Elves is not legendary; Teysa fits all 2 in 2 colours so beats Atraxa (4 colours).
    expect(matches.map((m) => m.card.name)).toEqual(['Teysa Karlov', 'Atraxa, Praetors Voice']);
    expect(matches[0].fitsAllSeeds).toBe(true);
    expect(matches[0].matchedSeeds).toBe(2);
  });

  it('auto-fills basic lands evenly up to targetLands without exceeding maxDeckSize', () => {
    const deck: DeckCard[] = [
      { name: 'Teysa Karlov', qty: 1 },
      { name: 'Command Tower', qty: 1 },
      { name: 'Sol Ring', qty: 1 },
    ];
    const cardOf = (name: string) =>
      name === 'Command Tower'
        ? { type: 'Land' }
        : name === 'Teysa Karlov'
          ? { type: 'Legendary Creature' }
          : { type: 'Artifact' };

    const filled = autoFillBasics(deck, cardOf, ['W', 'B'], 5, 100);
    expect(totalCardsIn(filled)).toBe(7); // 1 Command Tower + 4 basics = 5 lands + 2 nonlands
    const plains = filled.find((c) => c.name === 'Plains')?.qty ?? 0;
    const swamps = filled.find((c) => c.name === 'Swamp')?.qty ?? 0;
    expect(plains).toBe(2);
    expect(swamps).toBe(2);

    // Colourless identity uses Wastes and respects maxDeckSize cap
    const capped = autoFillBasics([{ name: 'Karn', qty: 1 }], () => ({ type: 'Artifact' }), [], 37, 4);
    expect(totalCardsIn(capped)).toBe(4);
    expect(capped.find((c) => c.name === 'Wastes')?.qty).toBe(3);
  });

  it('groups deck cards into Tabletop piles by categories, card type, and mana value', () => {
    const cards: DeckCard[] = [
      { name: 'Teysa Karlov', qty: 1 },
      { name: 'Plains', qty: 4 },
      { name: 'Arcane Signet', qty: 1 },
      { name: 'Swords to Plowshares', qty: 1 },
      { name: 'Blood Artist', qty: 1 },
    ];
    const lookup: Record<string, Pick<Card, 'type' | 'text' | 'cmc'>> = {
      'Teysa Karlov': { type: 'Legendary Creature — Human Advisor', text: '', cmc: 4 },
      'Arcane Signet': { type: 'Artifact', text: '{T}: Add one mana of any color in your commander\'s color identity.', cmc: 2 },
      'Swords to Plowshares': { type: 'Instant', text: 'Exile target creature. Its controller gains life equal to its power.', cmc: 1 },
      'Blood Artist': { type: 'Creature — Vampire', text: 'Whenever Blood Artist or another creature dies, target player loses 1 life.', cmc: 2 },
    };
    const cardOf = (name: string) => lookup[name];

    const byCat = groupForTabletop(cards, cardOf, 'categories', 'Teysa Karlov');
    expect(byCat.find((p) => p.label === 'Commander')?.count).toBe(1);
    expect(byCat.find((p) => p.label === 'Lands')?.count).toBe(4);
    expect(byCat.find((p) => p.label === 'Ramp')?.cards.map((c) => c.name)).toEqual(['Arcane Signet']);
    expect(byCat.find((p) => p.label === 'Removal')?.cards.map((c) => c.name)).toEqual(['Swords to Plowshares']);
    expect(byCat.find((p) => p.label === 'Plan / Synergy')?.cards.map((c) => c.name)).toEqual(['Blood Artist']);

    const byType = groupForTabletop(cards, cardOf, 'type', 'Teysa Karlov');
    expect(byType.find((p) => p.label === 'Artifacts')?.count).toBe(1);
    expect(byType.find((p) => p.label === 'Instants')?.count).toBe(1);
    expect(byType.find((p) => p.label === 'Creatures')?.cards.map((c) => c.name)).toEqual(['Blood Artist']);

    const byMv = groupForTabletop(cards, cardOf, 'mv', 'Teysa Karlov');
    expect(byMv.find((p) => p.label === '0–1 MV')?.cards.map((c) => c.name)).toEqual(['Swords to Plowshares']);
    expect(byMv.find((p) => p.label === '2 MV')?.cards.map((c) => c.name)).toEqual(['Arcane Signet', 'Blood Artist']);
  });

  it('supports primary vs all-roles placement in Tabletop categories mode', () => {
    const cards: DeckCard[] = [{ name: 'Prismari Command', qty: 1 }];
    const cardOf = () => ({
      type: 'Instant',
      text: 'Choose two — Add {U}{R}; or Target player draws two cards; or Destroy target artifact.',
      cmc: 3,
    });

    const primary = groupForTabletop(cards, cardOf, 'categories', undefined, undefined, 'primary');
    expect(primary.filter((p) => p.cards.length > 0).map((p) => p.label)).toEqual(['Ramp']);

    const allRoles = groupForTabletop(cards, cardOf, 'categories', undefined, undefined, 'all');
    expect(allRoles.filter((p) => p.cards.length > 0).map((p) => p.label)).toEqual([
      'Ramp',
      'Card Advantage',
      'Removal',
    ]);
  });

  it('filters picks by per-card CAD cap while retaining unpriced offline cards', () => {
    const mkPick = (name: string): StepPick => ({
      name,
      total: 0.5,
      parts: [],
    });
    const picks = [mkPick('Sol Ring'), mkPick('Mana Crypt'), mkPick('Offline Brew')];
    const prices: Record<string, { usd?: string }> = {
      'Sol Ring': { usd: '1.50' },
      'Mana Crypt': { usd: '150.00' },
      'Offline Brew': {},
    };

    const filtered = filterByMaxPrice(picks, (n) => prices[n], 5);
    expect(filtered.map((p) => p.name)).toEqual(['Sol Ring', 'Offline Brew']);
    expect(filterByMaxPrice(picks, (n) => prices[n], null)).toHaveLength(3);
  });

  it('adjustDeckCard increments, decrements, and removes at zero', () => {
    const start: DeckCard[] = [{ name: 'Plains', qty: 2 }];
    expect(adjustDeckCard(start, 'Plains', 1)).toEqual([{ name: 'Plains', qty: 3 }]);
    expect(adjustDeckCard(start, 'Plains', -2)).toEqual([]);
    expect(adjustDeckCard(start, 'Island', 1)).toEqual([
      { name: 'Plains', qty: 2 },
      { name: 'Island', qty: 1 },
    ]);
  });
});

describe('reopen Guided from a saved deck (plan phase 4)', () => {
  it('puts the commander first and remembers it was in the list', () => {
    const d = draftFromDeck({ commander: 'Atraxa, Praetors\' Voice', cards: [{ name: 'Sol Ring', qty: 1 }, { name: 'Atraxa, Praetors\' Voice', qty: 1 }, { name: 'Forest', qty: 9 }] })!;
    expect(d.commanderKey).toBe(norm('Atraxa, Praetors\' Voice'));
    expect(d.draftCards.map((c) => c.name)).toEqual(['Atraxa, Praetors\' Voice', 'Sol Ring', 'Forest']);
    expect(d.listHasCommander).toBe(true);
  });

  it('adds the commander when the saved list leaves it out, and saving gives the list back without it', () => {
    const cards = [{ name: 'Sol Ring', qty: 1 }, { name: 'Island', qty: 30, foil: true }];
    const d = draftFromDeck({ commander: 'Talrand, Sky Summoner', cards })!;
    expect(d.listHasCommander).toBe(false);
    expect(d.draftCards[0]).toEqual({ name: 'Talrand, Sky Summoner', qty: 1 });
    expect(deckCardsFromDraft(d.draftCards, 'Talrand, Sky Summoner', d.listHasCommander)).toEqual(cards);
  });

  it('keeps the commander in the saved list when it was there, and keeps foil flags', () => {
    const d = draftFromDeck({ commander: 'Talrand, Sky Summoner', cards: [{ name: 'Talrand, Sky Summoner', qty: 1, foil: true }, { name: 'Ponder', qty: 1 }] })!;
    expect(deckCardsFromDraft(d.draftCards, 'Talrand, Sky Summoner', true)).toEqual([{ name: 'Talrand, Sky Summoner', qty: 1, foil: true }, { name: 'Ponder', qty: 1 }]);
  });

  it('copies the list: changing the draft never touches the saved deck', () => {
    const cards = [{ name: 'Sol Ring', qty: 1 }];
    const d = draftFromDeck({ commander: 'Talrand, Sky Summoner', cards })!;
    d.draftCards[1].qty = 4;
    expect(cards[0].qty).toBe(1);
  });

  it('needs a commander', () => {
    expect(draftFromDeck({ cards: [{ name: 'Sol Ring', qty: 1 }] })).toBeNull();
    expect(draftFromDeck({ commander: '  ', cards: [] })).toBeNull();
  });

  it('picks up at the first step under its target, else Review & Save', () => {
    expect(firstOpenStep([
      { step: 'lands', have: 37, target: [36, 38] },
      { step: 'ramp', have: 4, target: [10, 12] },
      { step: 'draw', have: 2, target: [10, 12] },
    ])).toBe('ramp');
    expect(firstOpenStep([
      { step: 'lands', have: 37, target: [36, 38] },
      { step: 'rest', have: 100, target: [100, 100] },
    ])).toBe('review');
    expect(firstOpenStep([{ step: 'plan', have: 0 }])).toBe('review');
  });
});

describe('your own targets per step (plan phase 3)', () => {
  it('shows your count as an exact target, else the brain range', () => {
    expect(effectiveTarget('ramp', [9, 12], { ramp: 14 })).toEqual([14, 14]);
    expect(effectiveTarget('ramp', [9, 12], { draw: 14 })).toEqual([9, 12]);
    expect(effectiveTarget('rest', [100, 100], { ramp: 14 })).toEqual([100, 100]);
    expect(effectiveTarget('plan', undefined, {})).toBeUndefined();
  });

  it('keeps counts in range and drops anything odd read back from storage', () => {
    expect(withTarget({}, 'lands', 99)).toEqual({ lands: 45 });
    expect(withTarget({}, 'wipes', -3)).toEqual({ wipes: 0 });
    expect(withTarget({ ramp: 10, draw: 9 }, 'ramp', undefined)).toEqual({ draw: 9 });
    expect(readTargets({ lands: 36.6, ramp: 'x', hack: 5, wipes: Infinity })).toEqual({ lands: 37 });
    expect(readTargets(null)).toEqual({});
    expect(readTargets('[1,2]')).toEqual({});
  });

  it('names the preset, or custom once a count is changed by hand', () => {
    expect(presetOf({})).toBe('dial');
    for (const p of TARGET_PRESETS) expect(presetOf({ ...p.targets })).toBe(p.id);
    expect(presetOf(withTarget(TARGET_PRESETS[1].targets, 'ramp', 13))).toBe('custom');
  });

  it('counts the slots targets ask for, commander included', () => {
    expect(targetSlots([37, 10, 10, 8, 3, 4])).toBe(73);
    expect(targetSlots([45, 20, 20, 20])).toBe(106);
  });

  it('puts your count on its Tabletop pile and leaves the others alone', () => {
    const piles = groupForTabletop([], () => undefined, 'categories', undefined, undefined, 'primary', { Ramp: [14, 14] });
    expect(piles.find((p) => p.id === 'Ramp')?.target).toEqual([14, 14]);
    expect(piles.find((p) => p.id === 'Removal')?.target).toEqual([7, 10]);
  });
});

describe('dragging cards between Tabletop piles (plan phase 2)', () => {
  const meta: Record<string, Partial<Card>> = {
    'Sol Ring': { type: 'Artifact', text: '{T}: Add {C}{C}.', cmc: 1 },
    'Ponder': { type: 'Sorcery', text: 'Look at the top three cards of your library. Draw a card.', cmc: 1 },
    'Forest': { type: 'Basic Land — Forest', text: '', cmc: 0 },
  };
  const cardOf = (n: string) => meta[n] as Card | undefined;
  const deck = [{ name: 'Sol Ring', qty: 1 }, { name: 'Ponder', qty: 1 }, { name: 'Forest', qty: 10 }];
  const pile = (piles: ReturnType<typeof groupForTabletop>, id: string) => piles.find((p) => p.id === id)!;

  it('a moved card sits only in the pile you put it in, marked with where it came from', () => {
    const before = groupForTabletop(deck, cardOf, 'categories');
    const home = before.find((p) => p.cards.some((c) => c.name === 'Sol Ring'))!.id;
    const moves = withMove({}, 'Sol Ring', 'Plan / Synergy', home);
    const after = groupForTabletop(deck, cardOf, 'categories', undefined, undefined, 'primary', undefined, moves);
    expect(pile(after, home).cards.map((c) => c.name)).not.toContain('Sol Ring');
    expect(pile(after, 'Plan / Synergy').cards.map((c) => c.name)).toContain('Sol Ring');
    expect(pile(after, 'Plan / Synergy').movedFrom).toEqual({ [norm('Sol Ring')]: home });
    // the total is the same: moving never adds or removes a card
    expect(after.reduce((n, p) => n + p.count, 0)).toBe(before.reduce((n, p) => n + p.count, 0));
  });

  it('moving a card back home forgets the move; Lands and Commander are not drop targets', () => {
    expect(withMove({ [norm('Ponder')]: 'Removal' }, 'Ponder', 'Card Advantage', 'Card Advantage')).toEqual({});
    expect(withMove({}, 'Ponder', 'Lands', 'Card Advantage')).toEqual({});
    expect(withMove({}, 'Ponder', 'Commander', 'Card Advantage')).toEqual({});
  });

  it('lands stay in Lands even if a stored move says otherwise, and other groupings ignore moves', () => {
    const moves = { [norm('Forest')]: 'Ramp' };
    expect(pile(groupForTabletop(deck, cardOf, 'categories', undefined, undefined, 'primary', undefined, moves), 'Lands').count).toBe(10);
    const byType = groupForTabletop(deck, cardOf, 'type', undefined, undefined, 'primary', undefined, { [norm('Sol Ring')]: 'Removal' });
    expect(byType.find((p) => p.cards.some((c) => c.name === 'Sol Ring'))!.id).toBe('Artifacts');
  });

  it('reads stored moves safely', () => {
    expect(readMoves({ 'Sol Ring': 'Removal', Ponder: 'Lands', X: 3 })).toEqual({ [norm('Sol Ring')]: 'Removal' });
    expect(readMoves(['Removal'])).toEqual({});
    expect(readMoves(null)).toEqual({});
  });
});
