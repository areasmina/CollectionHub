import { describe, expect, it } from 'vitest';
import { applyOrder, mergeSaved, moveGroup, sameOrder } from './groupOrder';

const USUAL = ['Creatures', 'Instants', 'Sorceries', 'Artifacts', 'Lands'];

describe('group order (drag a group by its title)', () => {
  it('shows the usual order until you move something', () => {
    expect(applyOrder(USUAL, null)).toEqual(USUAL);
    expect(applyOrder(USUAL, [])).toEqual(USUAL);
  });
  it('keeps your order', () => {
    expect(applyOrder(USUAL, ['Lands', 'Creatures', 'Instants', 'Sorceries', 'Artifacts'])).toEqual(['Lands', 'Creatures', 'Instants', 'Sorceries', 'Artifacts']);
  });
  it('a group that is not in your order keeps its place beside its usual neighbour', () => {
    // you put Lands first; a new Planeswalkers group (usually right after Creatures) appears
    const saved = ['Lands', 'Creatures', 'Instants', 'Sorceries', 'Artifacts'];
    expect(applyOrder(['Creatures', 'Planeswalkers', ...USUAL.slice(1)], saved)).toEqual(['Lands', 'Creatures', 'Planeswalkers', 'Instants', 'Sorceries', 'Artifacts']);
    // a new first group goes first
    expect(applyOrder(['Commander', ...USUAL], saved)[0]).toBe('Commander');
  });
  it('saved groups that are not on screen are left out, never shown empty', () => {
    expect(applyOrder(['Creatures', 'Lands'], ['Lands', 'Instants', 'Creatures'])).toEqual(['Lands', 'Creatures']);
  });
  it('moves a group before or after another', () => {
    expect(moveGroup(USUAL, 'Lands', 'Creatures', false)).toEqual(['Lands', 'Creatures', 'Instants', 'Sorceries', 'Artifacts']);
    expect(moveGroup(USUAL, 'Creatures', 'Sorceries', true)).toEqual(['Instants', 'Sorceries', 'Creatures', 'Artifacts', 'Lands']);
    expect(moveGroup(USUAL, 'Creatures', 'Creatures', true)).toEqual(USUAL);
    expect(moveGroup(USUAL, 'Battles', 'Creatures', true)).toEqual(USUAL);
  });
  it('a group hidden by a filter comes back where you put it', () => {
    const saved = ['Lands', 'Instants', 'Creatures', 'Sorceries', 'Artifacts'];
    // Instants filtered out; you move Artifacts first
    const kept = mergeSaved(saved, ['Artifacts', 'Lands', 'Creatures', 'Sorceries']);
    expect(kept).toEqual(['Artifacts', 'Lands', 'Instants', 'Creatures', 'Sorceries']);
    expect(applyOrder(USUAL, kept)).toEqual(kept);
  });
  it('sameOrder', () => {
    expect(sameOrder(['a', 'b'], ['a', 'b'])).toBe(true);
    expect(sameOrder(['a', 'b'], ['b', 'a'])).toBe(false);
  });
});
