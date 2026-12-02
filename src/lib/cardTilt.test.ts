import { describe, expect, it } from 'vitest';
import { CARD_TILT_SHARE, cardTilt, DECK_TILT } from './cardTilt';

describe('cardTilt', () => {
  it('is flat with the pointer in the middle', () => {
    expect(cardTilt(0, 0)).toEqual({ rx: 0, ry: 0 });
  });
  it('leans at most a quarter of the deck stack', () => {
    expect(CARD_TILT_SHARE).toBeLessThanOrEqual(0.25);
    const edge = cardTilt(0.5, -0.5);
    expect(edge.rx).toBeCloseTo(DECK_TILT.x * 0.25);
    expect(edge.ry).toBeCloseTo(DECK_TILT.y * 0.25);
    expect(Math.abs(cardTilt(-3, 3).rx)).toBeLessThanOrEqual(4); // clamped even past the edge
    expect(Math.abs(cardTilt(-3, 3).ry)).toBeLessThanOrEqual(5);
  });
  it('leans toward the pointer: right edge turns the card right, top edge tips it back', () => {
    expect(cardTilt(0.4, 0).ry).toBeGreaterThan(0);
    expect(cardTilt(0, -0.4).rx).toBeGreaterThan(0);
  });
});
