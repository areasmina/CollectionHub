import { beforeEach, describe, expect, it, vi } from 'vitest';
import { draftKeyFor, isTargetStep, loadGuidedDraft, loadTargets, readEditing, targetsKeyFor } from './guidedDraft';

const store = new Map<string, string>();
beforeEach(() => {
  store.clear();
  vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) });
});

describe('Guided draft kept between visits', () => {
  it('has no draft when nothing was saved, or the saved text is broken', () => {
    expect(loadGuidedDraft(1)).toBeNull();
    store.set(draftKeyFor(1), '{not json');
    expect(loadGuidedDraft(1)).toBeNull();
    store.set(draftKeyFor(1), JSON.stringify({ deckName: 'no cards list' }));
    expect(loadGuidedDraft(1)).toBeNull();
  });

  it('reads a saved draft back as it was', () => {
    const draft = {
      commanderKey: 'atraxa',
      draftCards: [{ name: 'Atraxa', qty: 1 }],
      deckName: 'Atraxa (Guided)',
      step: 'ramp',
      bracket: 4,
      aggression: 'lethal',
      editing: { id: 7, name: 'My Atraxa', listHasCommander: true },
      moves: {},
    };
    store.set(draftKeyFor(2), JSON.stringify(draft));
    expect(loadGuidedDraft(2)).toEqual({ ...draft, editing: { ...draft.editing, partner: undefined } });
    expect(loadGuidedDraft(1)).toBeNull(); // each binder keeps its own draft
  });

  it('fills safe defaults for missing or unknown values', () => {
    store.set(draftKeyFor(1), JSON.stringify({ draftCards: [], step: 'nope', aggression: 'wild', bracket: 'x' }));
    expect(loadGuidedDraft(1)).toMatchObject({ commanderKey: null, deckName: '', step: 'commander', bracket: 3, aggression: 'hungry', editing: null });
  });

  it('only accepts a saved deck with an id and a name', () => {
    expect(readEditing(null)).toBeNull();
    expect(readEditing({ id: '7', name: 'x' })).toBeNull();
    expect(readEditing({ id: 7, name: 'x', listHasCommander: false, partner: 'Tymna' })).toEqual({ id: 7, name: 'x', listHasCommander: false, partner: 'Tymna' });
    expect(readEditing({ id: 7, name: 'x', partner: 3 })).toEqual({ id: 7, name: 'x', listHasCommander: true, partner: undefined });
  });

  it('your own targets belong to the binder; broken ones fall back to none', () => {
    expect(loadTargets(1)).toEqual({});
    store.set(targetsKeyFor(1), '{broken');
    expect(loadTargets(1)).toEqual({});
  });

  it('knows which steps take a target', () => {
    expect(isTargetStep('lands')).toBe(true);
    expect(isTargetStep('commander')).toBe(false);
    expect(isTargetStep('review')).toBe(false);
  });
});
