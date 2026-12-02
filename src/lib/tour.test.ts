import { afterEach, describe, expect, it } from 'vitest';
import { setTourState, TOUR_KEY, TOUR_STEPS, tourOnOpen, tourState } from './tour';

const store = new Map<string, string>();
(globalThis as any).localStorage ??= { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) };

describe('tour', () => {
  afterEach(() => localStorage.removeItem(TOUR_KEY));
  it('has six steps, each with a kicker, title and body', () => {
    expect(TOUR_STEPS).toHaveLength(6);
    TOUR_STEPS.forEach((s, i) => {
      expect(s.kick.startsWith(`0${i + 1} // `)).toBe(true);
      expect(s.title.length).toBeGreaterThan(3);
      expect(s.body.length).toBeGreaterThan(20);
    });
  });
  it('starts on its own for a brand-new user, asks a returning one, and never comes back by itself', () => {
    expect(tourOnOpen('new', false)).toBe('start');
    expect(tourOnOpen('new', true)).toBe('ask');
    expect(tourOnOpen('done', false)).toBeNull();
    expect(tourOnOpen('off', true)).toBeNull();
  });
  it('remembers done and off; switching it back on makes it new again', () => {
    expect(tourState()).toBe('new');
    setTourState('done');
    expect(tourState()).toBe('done');
    setTourState('off');
    expect(tourState()).toBe('off');
    setTourState('new');
    expect(tourState()).toBe('new');
  });
});
