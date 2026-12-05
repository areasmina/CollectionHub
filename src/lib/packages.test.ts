import { afterEach, describe, expect, it, vi } from 'vitest';
import type { CardPackage } from './db';
import { cleanPackages, LEGACY_KEY, mergePackages, packagesKey, packagesToMove, readLegacyPackages } from './packages';
import { fingerprint, parseBackupJson, type Snapshot } from './sync';
import { keysFor, newCode, seal, unseal } from './synccode';
import { mergeSync, type SyncData } from './syncmerge';

const pkg = (id: string, created: number, cards = ['Sol Ring', 'Arcane Signet'], name = `Pkg ${id}`): CardPackage => ({ id, name, cards, created });
const ids = (list?: CardPackage[]) => list?.map((p) => p.id);

describe('cleanPackages (what comes from sync, backup files or the old storage)', () => {
  it('keeps well-formed packages and drops broken ones', () => {
    const out = cleanPackages([pkg('a', 1), null, { id: 5, name: 'x', cards: [] }, { id: 'b', name: '  Ramp  ', cards: ['  Cultivate ', 7, ''], created: 2 }, { id: 'a', name: 'dup', cards: [] }, { id: 'c', name: 'no cards' }]);
    expect(out).toEqual([pkg('a', 1), { id: 'b', name: 'Ramp', cards: ['Cultivate'], created: 2 }]);
  });
  it('says "nothing" (undefined) for something that is not a list', () => {
    expect(cleanPackages(undefined)).toBeUndefined();
    expect(cleanPackages({ id: 'a' })).toBeUndefined();
    expect(cleanPackages([])).toEqual([]);
  });
  it('caps very long names and lists', () => {
    const [p] = cleanPackages([{ id: 'a', name: 'n'.repeat(1000), cards: Array.from({ length: 900 }, (_, i) => `c${i}`), created: 1 }])!;
    expect(p.name).toHaveLength(200);
    expect(p.cards).toHaveLength(500);
  });
});

describe('moving packages out of localStorage (migration)', () => {
  it('copies only the packages the database does not hold yet, so running it twice adds nothing', () => {
    const legacy = [pkg('a', 1), pkg('b', 2)];
    expect(ids(packagesToMove(legacy, new Set()))).toEqual(['a', 'b']);
    expect(ids(packagesToMove(legacy, new Set(['a'])))).toEqual(['b']);
    expect(packagesToMove(legacy, new Set(['a', 'b']))).toEqual([]);
  });
  it('reads the exact format the old version saved', () => {
    // as written by the localStorage version (JSON.stringify of the list, newest first)
    const old = JSON.stringify([{ id: '1733000000000-ab12', name: 'Ramp (9)', cards: ['Cultivate', "Kodama's Reach"], created: 1733000000000 }]);
    expect(cleanPackages(JSON.parse(old))).toEqual([{ id: '1733000000000-ab12', name: 'Ramp (9)', cards: ['Cultivate', "Kodama's Reach"], created: 1733000000000 }]);
  });
});

describe('mergePackages (two devices)', () => {
  const a = pkg('a', 1);
  const b = pkg('b', 2);
  const c = pkg('c', 3);
  it('without a shared copy keeps every package from both sides, newest first, each once', () => {
    expect(ids(mergePackages(undefined, [a, b], [b, c]))).toEqual(['c', 'b', 'a']);
  });
  it('takes a deletion made on either side', () => {
    expect(ids(mergePackages([a, b], [a], [a, b]))).toEqual(['a']); // deleted here
    expect(ids(mergePackages([a, b], [a, b], [b]))).toEqual(['b']); // deleted on the other device
  });
  it('keeps new packages from both sides next to a deletion', () => {
    expect(ids(mergePackages([a, b], [a, b, c], [b, pkg('d', 4)]))).toEqual(['d', 'c', 'b']);
  });
  it('a copy from an older app version (no packages list) never removes packages', () => {
    expect(ids(mergePackages([a, b], [a, b], undefined))).toEqual(['b', 'a']);
    expect(ids(mergePackages(undefined, undefined, [a]))).toEqual(['a']);
    expect(mergePackages(undefined, undefined, undefined)).toBeUndefined();
  });
  it('a package changed on one side wins over the unchanged one', () => {
    const a2 = pkg('a', 1, ['Sol Ring', 'Mind Stone']);
    expect(mergePackages([a], [a], [a2])![0].cards).toEqual(['Sol Ring', 'Mind Stone']);
    expect(mergePackages([a], [a2], [a])![0].cards).toEqual(['Sol Ring', 'Mind Stone']);
    // deleted on one side but changed on the other: the change is kept (nothing lost)
    expect(ids(mergePackages([a], [a2], []))).toEqual(['a']);
  });
});

describe('packages in the synced snapshot', () => {
  const profiles = [{ id: 1, name: 'Binder 1' }];
  const entries = [{ id: 1, profile: 1, cardId: 'x', name: 'Sol Ring', qty: 1 }];
  const decks = [{ id: 1, profile: 1, name: 'Deck', cards: [{ name: 'Sol Ring', qty: 1 }], updated: 1 }];

  it('round-trips through the encrypted sync copy and a backup file unchanged', async () => {
    const snap: Snapshot = { app: 'collectionhub', fmt: 1, at: 1, profiles, entries, decks, packages: [pkg('b', 2), pkg('a', 1)] };
    const k = await keysFor(newCode());
    const back = await unseal<Snapshot>(await seal(snap, k), k);
    expect(back).toEqual(snap);
    expect(parseBackupJson(JSON.stringify(back))!.packages).toEqual(snap.packages);
  });
  it('a copy saved by an older app version (no packages) still reads, and says nothing about packages', () => {
    const old = parseBackupJson(JSON.stringify({ app: 'collectionhub', fmt: 1, at: 1, profiles, entries, decks }))!;
    expect(old).not.toBeNull();
    expect('packages' in old).toBe(false);
    // merged with a device that has packages: they stay
    const mine: SyncData = { profiles, entries, decks, packages: [pkg('a', 1)] };
    expect(ids(mergeSync(mine, mine, old).data.packages)).toEqual(['a']);
  });
  it('the format older versions read is unchanged: same app, same fmt, the old fields as before', () => {
    const snap: Snapshot = { app: 'collectionhub', fmt: 1, at: 1, profiles, entries, decks, packages: [pkg('a', 1)] };
    // what an older version checks before using a cloud copy (lib/sync download)
    expect(snap.app === 'collectionhub' && Array.isArray(snap.entries)).toBe(true);
    expect(parseBackupJson(JSON.stringify(snap))!.entries).toEqual(entries);
  });
  it('mergeSync merges packages three ways with the binders and decks', () => {
    const base: SyncData = { profiles, entries, decks, packages: [pkg('a', 1), pkg('b', 2)] };
    const mine: SyncData = { ...base, packages: [pkg('a', 1), pkg('b', 2), pkg('c', 3)] };
    const theirs: SyncData = { ...base, packages: [pkg('b', 2)] };
    expect(ids(mergeSync(base, mine, theirs).data.packages)).toEqual(['c', 'b']);
  });
  it('fingerprint: packages count as a difference; no packages compares exactly as before', () => {
    const s = { entries, decks };
    expect(fingerprint({ ...s, packages: [] })).toBe(fingerprint(s));
    expect(fingerprint({ ...s, packages: [pkg('a', 1)] })).not.toBe(fingerprint(s));
    expect(fingerprint({ ...s, packages: [pkg('a', 1), pkg('b', 2)] })).toBe(fingerprint({ ...s, packages: [pkg('b', 2), pkg('a', 1)] }));
    expect(packagesKey(undefined)).toBe('');
  });
});

// Ported from the Dec 3 localStorage tests (#193): saving and deleting now go to the database and are checked in the
// browser (e2e/forge-tools.spec.ts, e2e/packages-sync.spec.ts); reading the old storage safely is checked here.
describe('reading packages saved the old way (localStorage)', () => {
  afterEach(() => vi.unstubAllGlobals());
  const withStorage = (v: string | null) => vi.stubGlobal('localStorage', { getItem: (k: string) => (k === LEGACY_KEY ? v : null), setItem: () => {} });
  it('reads them newest first as saved, trimmed and de-duplicated by id', () => {
    withStorage(JSON.stringify([pkg('b', 2), pkg('a', 1), pkg('b', 2)]));
    expect(ids(readLegacyPackages())).toEqual(['b', 'a']);
  });
  it('nothing saved, broken or foreign data reads as no packages instead of crashing', () => {
    withStorage(null);
    expect(readLegacyPackages()).toEqual([]);
    withStorage('{not json');
    expect(readLegacyPackages()).toEqual([]);
    withStorage('{"a":1}');
    expect(readLegacyPackages()).toEqual([]);
  });
  it('storage that refuses to be read (blocked, private mode) does not throw', () => {
    vi.stubGlobal('localStorage', { getItem: () => { throw new Error('SecurityError'); }, setItem: () => {} });
    expect(readLegacyPackages()).toEqual([]);
  });
});
