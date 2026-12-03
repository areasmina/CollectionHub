import { describe, expect, it } from 'vitest';
import type { Card, Deck } from '../../lib/db';
import { computeArsenalStats } from './DeckArsenalStats';

const mkCard = (overrides: Partial<Card>): Card => ({
  id: overrides.name ?? 'x',
  name: overrides.name ?? 'Card',
  key: (overrides.name ?? 'card').toLowerCase(),
  type: overrides.type ?? 'Instant',
  text: overrides.text ?? '',
  ci: overrides.ci ?? [],
  legal: true,
  ...overrides,
});

describe('computeArsenalStats', () => {
  it('computes pod W-L, mana curve, pip demand vs land sources, brackets, and rarity value', () => {
    const cards = new Map<string, Card>([
      ['island', mkCard({ name: 'Island', key: 'island', type: 'Basic Land — Island', text: '{T}: Add {U}.', ci: ['U'], rarity: 'common', usd: '0.25' })],
      ['counterspell', mkCard({ name: 'Counterspell', key: 'counterspell', type: 'Instant', mana: '{U}{U}', cmc: 2, ci: ['U'], rarity: 'uncommon', usd: '1.50' })],
      ['sol ring', mkCard({ name: 'Sol Ring', key: 'sol ring', type: 'Artifact', mana: '{1}', cmc: 1, ci: [], rarity: 'uncommon', usd: '2.00' })],
      ['rhystic study', mkCard({ name: 'Rhystic Study', key: 'rhystic study', type: 'Enchantment', mana: '{2}{U}', cmc: 3, ci: ['U'], rarity: 'rare', usd: '40.00' })],
    ]);

    const decks: Deck[] = [
      {
        id: 1,
        profile: 1,
        name: 'Mono Blue Control',
        commander: 'Talrand',
        wins: 3,
        losses: 1,
        updated: 1,
        cards: [
          { name: 'Island', qty: 10 },
          { name: 'Counterspell', qty: 1 },
          { name: 'Sol Ring', qty: 1 },
          { name: 'Rhystic Study', qty: 1 },
        ],
      },
    ];

    const res = computeArsenalStats(decks, (n) => cards.get(n.toLowerCase()), () => 3);

    expect(res.pod.wins).toBe(3);
    expect(res.pod.losses).toBe(1);
    expect(res.pod.winRate).toBe(75);
    expect(res.curveAll[1]).toBe(1);
    expect(res.curveAll[2]).toBe(1);
    expect(res.curveAll[3]).toBe(1);
    expect(res.manaBalance).toHaveLength(1);
    expect(res.manaBalance[0].key).toBe('U');
    expect(res.manaBalance[0].pips).toBe(3);
    expect(res.manaBalance[0].sources).toBe(10);
    expect(res.brackets.b3).toBe(1);
    expect(res.totalUsd).toBeCloseTo(10 * 0.25 + 1.5 + 2 + 40, 2);
  });
});
