import { describe, expect, it } from 'vitest';
import { onlyOk, shows, sortBy, type Facts } from './arrange';

const cards: Facts[] = [
  { name: 'Sol Ring', usd: 1.5, mv: 1, owned: true },
  { name: 'Rhystic Study', usd: 38, mv: 3, owned: false },
  { name: 'Arcane Signet', mv: 2, owned: true }, // no price
  { name: 'Cultivate', usd: 0.4, mv: 3, owned: false },
];
const names = (key: Parameters<typeof sortBy>[1]) => sortBy(cards, key, (c) => c).map((c) => c.name);

describe('sortBy', () => {
  it('sorts by name, mana value and price (unknown prices last)', () => {
    expect(names('name')).toEqual(['Arcane Signet', 'Cultivate', 'Rhystic Study', 'Sol Ring']);
    expect(names('mv')).toEqual(['Sol Ring', 'Arcane Signet', 'Cultivate', 'Rhystic Study']);
    expect(names('price-desc')).toEqual(['Rhystic Study', 'Sol Ring', 'Cultivate', 'Arcane Signet']);
    expect(names('price-asc')).toEqual(['Cultivate', 'Sol Ring', 'Rhystic Study', 'Arcane Signet']);
  });
  it('puts owned or missing cards first, then by mana value', () => {
    expect(names('owned')).toEqual(['Sol Ring', 'Arcane Signet', 'Cultivate', 'Rhystic Study']);
    expect(names('missing')).toEqual(['Cultivate', 'Rhystic Study', 'Sol Ring', 'Arcane Signet']);
    expect(names('list')).toEqual(cards.map((c) => c.name));
  });
  it('the Dec 3 sorts: name Z→A, mana value high first, card type, rarity and colour', () => {
    const more: Facts[] = [
      { name: 'Sol Ring', mv: 1, owned: true, type: 'Artifact', rarity: 'uncommon', color: 'Z' },
      { name: 'Rhystic Study', mv: 3, owned: true, type: 'Enchantment', rarity: 'rare', color: 'U' },
      { name: 'Lotus Cobra', mv: 2, owned: true, type: 'Creature — Snake', rarity: 'mythic', color: 'G' },
      { name: 'Cultivate', mv: 3, owned: true, type: 'Sorcery', rarity: 'common', color: 'G' },
      { name: 'Tatyova', mv: 5, owned: true, type: 'Legendary Creature', rarity: 'Rare', color: 'GU' },
      { name: 'Forest', owned: true, type: 'Basic Land', color: 'Z' }, // no mana value, no rarity
    ];
    const by = (key: Parameters<typeof sortBy>[1]) => sortBy(more, key, (c) => c).map((c) => c.name);
    expect(by('name-desc')).toEqual(['Tatyova', 'Sol Ring', 'Rhystic Study', 'Lotus Cobra', 'Forest', 'Cultivate']);
    // unknown mana value goes last; ties by name
    expect(by('mv-desc')).toEqual(['Tatyova', 'Cultivate', 'Rhystic Study', 'Lotus Cobra', 'Sol Ring', 'Forest']);
    // type line A→Z (so "Legendary Creature" sorts under L), then mana value
    expect(by('type')).toEqual(['Sol Ring', 'Forest', 'Lotus Cobra', 'Rhystic Study', 'Tatyova', 'Cultivate']);
    // mythic, rare, uncommon, common, then no rarity; any letter case
    expect(by('rarity')).toEqual(['Lotus Cobra', 'Rhystic Study', 'Tatyova', 'Sol Ring', 'Cultivate', 'Forest']);
    // colour identity letters A→Z (B, G, GU, R, U, W), colourless ('Z') last, then mana value
    expect(by('color')).toEqual(['Lotus Cobra', 'Cultivate', 'Tatyova', 'Rhystic Study', 'Sol Ring', 'Forest']);
  });
  it('filters owned / missing', () => {
    expect(cards.filter((c) => shows('owned', c.owned)).length).toBe(2);
    expect(cards.filter((c) => shows('missing', c.owned)).length).toBe(2);
    expect(cards.filter((c) => shows('all', c.owned)).length).toBe(4);
  });
});

describe('ONLY: Game Changers and price filters', () => {
  it('keeps Game Changers, or cards in a CAD price band; unknown prices never pass a price filter', () => {
    expect(onlyOk('all', { gc: false })).toBe(true);
    expect(onlyOk('gc', { gc: true })).toBe(true);
    expect(onlyOk('gc', { gc: false, cad: 1 })).toBe(false);
    expect(onlyOk('under5', { gc: false, cad: 4.99 })).toBe(true);
    expect(onlyOk('under5', { gc: false, cad: 5 })).toBe(false);
    expect(onlyOk('under20', { gc: false, cad: 19 })).toBe(true);
    expect(onlyOk('over20', { gc: false, cad: 20 })).toBe(true);
    expect(onlyOk('over20', { gc: false })).toBe(false);
  });
});
