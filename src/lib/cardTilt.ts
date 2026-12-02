/**
 * Single-card tilt (Override OS step 10, Guillermo Dec 2): the same feel as the 3D deck stacks, at a quarter of their
 * strength, so a card leans toward the pointer without ever looking rotated in a grid. Flat at rest; mouse only; off
 * with reduced motion (the caller checks both).
 *
 * The deck stack leans up to 16° (X) and 20° (Y) for a pointer at the edge of the pile (DeckStack3D: -ny·32, nx·40).
 * A card uses 25% of that: up to 4° and 5°.
 */
export const DECK_TILT = { x: 16, y: 20 } as const;
export const CARD_TILT_SHARE = 0.25;

const clamp = (v: number, lim: number) => Math.max(-lim, Math.min(lim, v));

/** nx, ny: pointer position across the card from -0.5 (left/top) to 0.5 (right/bottom). Returns degrees. */
export function cardTilt(nx: number, ny: number): { rx: number; ry: number } {
  const limX = DECK_TILT.x * CARD_TILT_SHARE;
  const limY = DECK_TILT.y * CARD_TILT_SHARE;
  const rx = clamp(-ny * 2 * limX, limX);
  const ry = clamp(nx * 2 * limY, limY);
  return { rx: Object.is(rx, -0) ? 0 : rx, ry: Object.is(ry, -0) ? 0 : ry };
}
