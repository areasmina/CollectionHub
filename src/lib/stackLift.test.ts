import { describe, expect, it } from 'vitest';
import { stackTap } from './stackLift';

describe('stackTap (STACKS view, Dec 4)', () => {
  it('a finger on a covered card lifts it instead of acting on it', () => {
    expect(stackTap({ touch: true, last: false, lifted: false })).toBe('lift');
  });
  it('a finger on a card already lifted does the usual tap (swap, preview)', () => {
    expect(stackTap({ touch: true, last: false, lifted: true })).toBe('pass');
  });
  it('the last card of a column is whole already, so a tap acts on it straight away', () => {
    expect(stackTap({ touch: true, last: true, lifted: false })).toBe('pass');
  });
  it('a mouse never needs the extra tap: pointing at the card already parted the stack', () => {
    expect(stackTap({ touch: false, last: false, lifted: false })).toBe('pass');
  });
});
