/**
 * Commander bracket rules that several parts of the brain share, kept in one place so they can't drift apart.
 * (Official Commander brackets: no Game Changers at I–II, up to three at III, any number at IV–V.)
 */

/** Bracket numbers as Roman numerals, by index: ROMAN[3] = 'III'. Index 0 is empty (no bracket yet). */
export const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V'];

/** The most Game Changers bracket III allows. */
export const GC_MAX_B3 = 3;

/** How many Game Changers a deck aimed at `bracket` may hold (999 = no limit). */
export const gameChangerCap = (bracket: number) => (bracket <= 2 ? 0 : bracket === 3 ? GC_MAX_B3 : 999);

/** The basic land of each colour. */
export const BASIC_LAND_FOR: Record<'W' | 'U' | 'B' | 'R' | 'G', string> = {
  W: 'Plains',
  U: 'Island',
  B: 'Swamp',
  R: 'Mountain',
  G: 'Forest',
};
