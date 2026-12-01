import { describe, expect, it } from 'vitest';
import { copyKey, copyOf, finishOf, sameCopy } from './copykey';
import type { Entry } from './db';
import { planDeleteFolder, planMoveFolder } from './folders';
import { fingerprint } from './sync';
import { mergeSync, type SyncData } from './syncmerge';

/** The one "same copy?" rule (lib/copykey): sync, binder moves, list moves, binder delete and folders all use it, so
 *  a card's condition, language and etched finish are never merged away. */
const SOL = 'aaaaaaaa-0000-0000-0000-000000000001';
const row = (over: Partial<Entry> = {}): Entry => ({ id: 1, profile: 1, cardId: SOL, name: 'Sol Ring', qty: 1, set: 'cmm', cn: '1', ...over });
const nmEn = row({ id: 1, condition: 'near_mint', lang: 'en' });
const lpJa = row({ id: 2, condition: 'lightly_played', lang: 'ja' });
const data = (entries: Entry[]): SyncData => ({ profiles: [{ id: 1, name: 'My Cards' }], entries, decks: [] });
const total = (es: Entry[]) => es.reduce((n, e) => n + e.qty, 0);
const kinds = (es: Entry[]) => es.map((e) => `${e.condition ?? '-'}/${e.lang ?? '-'}/${finishOf(e)}:${e.qty}`).sort();

describe('copyKey', () => {
  it('tells copies apart by condition, language, finish and list', () => {
    expect(sameCopy(nmEn, lpJa)).toBe(false);
    expect(sameCopy(row({ condition: 'near_mint' }), row({ condition: 'near_mint', lang: 'ja' }))).toBe(false);
    expect(sameCopy(row({ foil: true }), row({ foil: true, finish: 'etched' }))).toBe(false);
    expect(sameCopy(row(), row({ list: 'Trade' }))).toBe(false);
    expect(sameCopy(row(), row({ cardId: 'other' }))).toBe(false);
  });
  it('treats an old foil row (no finish saved) and a foil row with finish "foil" as the same copy', () => {
    expect(copyKey(row({ foil: true }))).toBe(copyKey(row({ foil: true, finish: 'foil' })));
    expect(copyKey(row())).toBe(copyKey(row({ finish: 'normal' })));
  });
  it('ignores the row id, count, binder and date: those are not what makes a copy', () => {
    expect(sameCopy(row({ id: 1, qty: 1, profile: 1, added: 1 }), row({ id: 9, qty: 4, profile: 2, added: 2 }))).toBe(true);
  });
  it('copyOf carries every detail to the new row, without the old id', () => {
    const etched = row({ id: 7, finish: 'etched', foil: true, condition: 'played', lang: 'de', list: 'Trade' });
    const c = copyOf(etched, { profile: 0, qty: 1 });
    expect(c).toEqual({ profile: 0, cardId: SOL, name: 'Sol Ring', qty: 1, set: 'cmm', cn: '1', finish: 'etched', foil: true, condition: 'played', lang: 'de', list: 'Trade' });
    expect('id' in c).toBe(false);
  });
});

describe('Sync keeps different copies of one printing apart', () => {
  it('first link (no shared copy): a Near Mint English and a Lightly Played Japanese Sol Ring stay two rows', () => {
    const { data: out } = mergeSync(null, data([nmEn, lpJa]), data([nmEn, lpJa]));
    expect(kinds(out.entries)).toEqual(['lightly_played/ja/normal:1', 'near_mint/en/normal:1']);
  });
  it('card-by-card merge: each side adds a copy in a different condition, both arrive, nothing doubles', () => {
    const base = data([nmEn]);
    const mine = data([{ ...nmEn, qty: 2 }]);
    const theirs = data([nmEn, lpJa]);
    const { data: out } = mergeSync(base, mine, theirs);
    expect(kinds(out.entries)).toEqual(['lightly_played/ja/normal:1', 'near_mint/en/normal:2']);
    expect(total(out.entries)).toBe(3);
  });
  it('an etched copy and a plain foil copy of the same printing stay apart', () => {
    const foil = row({ id: 1, foil: true });
    const etched = row({ id: 2, foil: true, finish: 'etched' });
    const { data: out } = mergeSync(null, data([foil, etched]), data([foil]));
    expect(kinds(out.entries)).toEqual(['-/-/etched:1', '-/-/foil:1']);
  });
  it('a change of condition alone counts as a difference between this device and the cloud', () => {
    expect(fingerprint({ entries: [nmEn], decks: [] })).not.toBe(fingerprint({ entries: [{ ...nmEn, condition: 'played' }], decks: [] }));
    expect(fingerprint({ entries: [nmEn], decks: [] })).toBe(fingerprint({ entries: [{ ...nmEn, id: 99 }], decks: [] }));
  });
});

describe('Folders keep different copies of one printing apart', () => {
  it('deleting a folder moves its cards up without merging a Japanese copy into an English one', () => {
    const lists = ['Trade'];
    const entries = [row({ id: 1, lang: 'en' }), row({ id: 2, lang: 'ja', list: 'Trade' })];
    const plan = planDeleteFolder(lists, entries, 'Trade');
    if (!plan.ok) throw new Error(plan.why);
    expect(plan.del).toEqual([]);
    expect(plan.put).toEqual([{ ...entries[1], list: undefined }]);
  });
  it('the same kind of copy still joins the row already there (counts add up)', () => {
    const entries = [row({ id: 1, qty: 2, lang: 'en' }), row({ id: 2, qty: 3, lang: 'en', list: 'Trade/Old' })];
    const plan = planMoveFolder(['Trade', 'Trade/Old'], entries, 'Trade/Old', null);
    if (!plan.ok) throw new Error(plan.why);
    expect(plan.put).toEqual([{ ...entries[1], list: 'Old' }]);
    const del = planDeleteFolder(['Trade'], [row({ id: 1, qty: 2, lang: 'en' }), row({ id: 2, qty: 3, lang: 'en', list: 'Trade' })], 'Trade');
    if (!del.ok) throw new Error(del.why);
    expect(del.del).toEqual([2]);
    expect(del.put.map((e) => [e.id, e.qty])).toEqual([[1, 5]]);
  });
});
