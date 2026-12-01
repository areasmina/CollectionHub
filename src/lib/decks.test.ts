import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Deck, Entry, Profile } from './db';

/**
 * The screens' saved-deck and binder writes (cleanup Phase C) now go through lib/decks.ts and lib/binders.ts. A small
 * in-memory stand-in for the database checks each helper makes the same write the screen used to make itself.
 */
type Row = { id?: number; profile?: number } & Record<string, unknown>;
function table<T extends Row>(key = 'id') {
  let rows: T[] = [];
  let next = 1;
  const t = {
    rows: () => rows,
    reset: (r: T[] = []) => ((rows = r.map((x) => ({ ...x }))), (next = 100)),
    add: async (r: T) => {
      const id = (r as Row)[key] ?? next++;
      rows.push({ ...r, [key]: id });
      return id;
    },
    put: async (r: T) => {
      rows = rows.filter((x) => (x as Row)[key] !== (r as Row)[key]);
      rows.push({ ...r });
    },
    get: async (id: number) => rows.find((x) => (x as Row)[key] === id),
    update: async (id: number, ch: Partial<T>) => {
      const r = rows.find((x) => (x as Row)[key] === id);
      if (r) Object.assign(r, ch);
    },
    delete: async (id: number) => void (rows = rows.filter((x) => (x as Row)[key] !== id)),
    where: (f: string) => ({
      equals: (v: unknown) => ({
        toArray: async () => rows.filter((x) => x[f] === v).map((x) => ({ ...x })),
        delete: async () => void (rows = rows.filter((x) => x[f] !== v)),
      }),
    }),
  };
  return t;
}
const fake = vi.hoisted(() => ({ db: null as unknown as Record<string, ReturnType<typeof table>> & { transaction: unknown } }));
vi.mock('./db', () => {
  fake.db = { decks: table<Deck & Row>(), entries: table<Entry & Row>(), profiles: table<Profile & Row>(), transaction: async (...a: unknown[]) => (a.at(-1) as () => Promise<unknown>)() } as never;
  return { db: fake.db };
});
vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {}, removeItem: () => {} });

const { addDeck, addDeckTag, duplicateDeck, removeDeckTag, replaceDeckList, setDeckActive } = await import('./decks');
const { clearSwaps, deleteBinder, saveSwaps, swapsFor, toggleBought } = await import('./binders');
const db = () => fake.db;

const deck = (over: Partial<Deck> = {}): Deck => ({ id: 1, profile: 1, name: 'Tatyova Lands', commander: 'Tatyova', cards: [{ name: 'Sol Ring', qty: 1 }], tags: ['lands'], updated: 1, ...over });
beforeEach(() => {
  db().decks.reset([deck() as never]);
  db().entries.reset();
  db().profiles.reset([{ id: 1, name: 'My Cards' } as never]);
});

describe('lib/decks', () => {
  it('addDeck stamps the save time', async () => {
    const id = await addDeck({ profile: 1, name: 'New Brew', cards: [] });
    expect(db().decks.rows().find((d) => d.id === id)).toMatchObject({ name: 'New Brew', profile: 1 });
    expect(Number(db().decks.rows().find((d) => d.id === id)!.updated)).toBeGreaterThan(1);
  });
  it('duplicateDeck makes an independent copy with a new id and name', async () => {
    const id = await duplicateDeck(deck(), 'Tatyova Lands (copy)');
    const copy = db().decks.rows().find((d) => d.id === id) as unknown as Deck;
    expect(id).not.toBe(1);
    expect(copy).toMatchObject({ name: 'Tatyova Lands (copy)', commander: 'Tatyova', cards: [{ name: 'Sol Ring', qty: 1 }], tags: ['lands'] });
    copy.cards[0].qty = 5;
    copy.tags!.push('x');
    expect(deck().cards[0].qty).toBe(1);
  });
  it('tags: a tag the deck has already is not added twice; removing leaves the rest', async () => {
    expect(await addDeckTag(deck(), 'lands')).toBe(false);
    expect(await addDeckTag(deck(), 'casual')).toBe(true);
    expect(db().decks.rows()[0].tags).toEqual(['lands', 'casual']);
    await removeDeckTag(deck({ tags: ['lands', 'casual'] }), 'lands');
    expect(db().decks.rows()[0].tags).toEqual(['casual']);
  });
  it('setDeckActive: off saves inactive, on clears it', async () => {
    await setDeckActive(1, false);
    expect(db().decks.rows()[0].inactive).toBe(true);
    await setDeckActive(1, true);
    expect(db().decks.rows()[0].inactive).toBeUndefined();
  });
  it('replaceDeckList saves the new name and list in place', async () => {
    await replaceDeckList(deck(), 'Renamed', [{ name: 'Forest', qty: 30 }], 'Before Guided edit');
    expect(db().decks.rows()).toHaveLength(1);
    expect(db().decks.rows()[0]).toMatchObject({ id: 1, name: 'Renamed', cards: [{ name: 'Forest', qty: 30 }] });
  });
});

describe('lib/binders', () => {
  it('deleteBinder releases every card to Unassigned Cards with its details, removes its decks and itself', async () => {
    db().profiles.reset([{ id: 0, name: 'Unassigned Cards' }, { id: 1, name: 'My Cards' }] as never);
    db().entries.reset([
      { id: 1, profile: 1, cardId: 'a', name: 'Sol Ring', qty: 2, condition: 'near_mint', lang: 'en' },
      { id: 2, profile: 1, cardId: 'a', name: 'Sol Ring', qty: 1, condition: 'played', lang: 'ja' },
      { id: 3, profile: 0, cardId: 'a', name: 'Sol Ring', qty: 1, condition: 'near_mint', lang: 'en' },
    ] as never);
    await deleteBinder(1);
    const rows = db().entries.rows().map((e) => `${e.profile} ${e.condition} ${e.lang} x${e.qty}`).sort();
    expect(rows).toEqual(['0 near_mint en x3', '0 played ja x1']);
    expect(db().decks.rows()).toHaveLength(0);
    expect(db().profiles.rows().map((p) => p.id)).toEqual([0]);
  });
  it('swaps and TO BUY ticks are saved per commander page on the binder', async () => {
    expect(await swapsFor(1, 'My Cards', 'tatyova')).toEqual({});
    await saveSwaps(1, 'My Cards', 'tatyova', { 'Mana Crypt': 'Sol Ring' });
    await saveSwaps(1, 'My Cards', 'other', { A: 'B' });
    expect(await swapsFor(1, 'My Cards', 'tatyova')).toEqual({ 'Mana Crypt': 'Sol Ring' });
    await clearSwaps(1, 'tatyova');
    expect(db().profiles.rows()[0].swaps).toEqual({ other: { A: 'B' } });
    await toggleBought(1, 'My Cards', 'Sol Ring');
    expect(db().profiles.rows()[0].bought).toEqual(['sol ring']);
    await toggleBought(1, 'My Cards', 'Sol Ring');
    expect(db().profiles.rows()[0].bought).toEqual([]);
  });
  it('a binder with no settings row yet gets one (with the fallback name) before its first swap', async () => {
    db().profiles.reset();
    await swapsFor(2, 'Binder 2', 'x');
    expect(db().profiles.rows()).toEqual([{ id: 2, name: 'Binder 2' }]);
  });
});
