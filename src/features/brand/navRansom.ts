// OVERRIDE // OS nav letters (Dec 2): only the active tab is cut out of ransom paper; the others stay crisp Space Mono.
// Pure and seeded, so a tab always gets the same tiles (no reshuffle on every render).

export type NavTile = { ch: string; paper: number; font: number; rot: number; delay: number };

/** Paper stocks for the tiles: [background, ink]. Matches the hero titles' papers (zine.tsx), minus the noisiest ones. */
export const NAV_PAPERS: [string, string][] = [
  ['#f4ecd8', '#111113'], // newsprint
  ['#ffffff', '#0a0a0c'], // white
  ['#fff09e', '#161517'], // yellow
  ['#101012', '#f8f6ee'], // black
  ['#d6b48d', '#1c150e'], // kraft
];
export const NAV_FONTS = ["'Alfa Slab One', serif", "'Anton', sans-serif", "'Archivo Black', sans-serif", "'Black Ops One', sans-serif", "'Space Mono', monospace"];

const frac = (x: number) => x - Math.floor(x);

/** One tile per letter: a paper (never the same twice in a row), a font, a small tilt (±3.5°) and a jitter offset. */
export function navTiles(word: string, seed: number): NavTile[] {
  const rnd = (n: number) => frac(Math.sin(n * 19.3 + seed * 31.7) * 19453.21);
  let last = -1;
  return [...word].map((ch, i) => {
    const k = i + 1;
    let paper = Math.floor(rnd(k) * NAV_PAPERS.length);
    if (paper === last) paper = (paper + 2) % NAV_PAPERS.length;
    last = paper;
    return {
      ch,
      paper,
      font: Math.floor(rnd(k + 80) * NAV_FONTS.length),
      rot: Math.round((rnd(k + 12) * 7 - 3.5) * 10) / 10,
      delay: -Math.round(rnd(k + 9) * 220) / 100,
    };
  });
}
