import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createPackage, deletePackage, loadPackages, savePackages } from './packages';

// CARD PACKAGES (Dec 3, `lib/packages.ts`): a named set of card names kept in this browser only (not synced, not in
// backups), dropped into any deck from the deck's TOOLS.
const store = new Map<string, string>();
beforeEach(() => {
  store.clear();
  vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) });
});
afterEach(() => vi.unstubAllGlobals());

describe('card packages', () => {
  it('starts empty, and a new package goes first with trimmed, de-duplicated names', () => {
    expect(loadPackages()).toEqual([]);
    createPackage('Ramp', ['Sol Ring']);
    const list = createPackage('  Dimir Draw ', [' Rhystic Study', 'Rhystic Study', '', 'Counterspell ']);
    expect(list.map((p) => p.name)).toEqual(['Dimir Draw', 'Ramp']);
    expect(list[0].cards).toEqual(['Rhystic Study', 'Counterspell']);
    expect(list[0].id).not.toBe(list[1].id);
    expect(loadPackages()).toEqual(list); // kept under one key in this browser
    expect([...store.keys()]).toEqual(['ch:card_packages:v1']);
  });
  it('a blank name becomes "Untitled Package"', () => {
    expect(createPackage('   ', ['Sol Ring'])[0].name).toBe('Untitled Package');
  });
  it('deletes one package by id and keeps the rest', () => {
    createPackage('A', ['Sol Ring']);
    const [b, a] = createPackage('B', ['Counterspell']);
    expect(deletePackage(b.id)).toEqual([a]);
    expect(loadPackages()).toEqual([a]);
    expect(deletePackage('no such id')).toEqual([a]);
  });
  it('broken or foreign data in storage reads as no packages instead of crashing', () => {
    store.set('ch:card_packages:v1', '{not json');
    expect(loadPackages()).toEqual([]);
    store.set('ch:card_packages:v1', '{"a":1}');
    expect(loadPackages()).toEqual([]);
  });
  it('storage that refuses to save (private mode, full) does not throw', () => {
    vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => { throw new Error('QuotaExceededError'); } });
    expect(() => savePackages([])).not.toThrow();
    expect(createPackage('Ramp', ['Sol Ring'])).toHaveLength(1);
  });
});
