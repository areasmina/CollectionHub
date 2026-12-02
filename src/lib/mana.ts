// The app-wide colour identity rule (Override OS step 3, Dec 2): colours and costs are always drawn with the real mana
// symbols (Scryfall's, in public/mana/), in WUBRG order, each with a spoken name, never with decorative colours.
import { MANA_SYMBOLS } from './manaSymbols';

export const WUBRG = ['W', 'U', 'B', 'R', 'G'] as const;
export const COLOUR_NAMES: Record<string, string> = { W: 'White', U: 'Blue', B: 'Black', R: 'Red', G: 'Green', C: 'Colourless' };

/** "{2}{G}{U}" -> ['{2}', '{G}', '{U}']. Anything outside braces is ignored. */
export const costSymbols = (mana?: string): string[] => [...(mana ?? '').matchAll(/\{[^}]+\}/g)].map((m) => m[0].toUpperCase());

/** The saved picture for one symbol ('{W/U}' or 'W/U' or 'w'), or null when Scryfall has none (the caller shows text). */
export function symbolInfo(sym: string): { src: string; en: string } | null {
  const key = sym.startsWith('{') ? sym.toUpperCase() : `{${sym.toUpperCase()}}`;
  const hit = MANA_SYMBOLS[key];
  return hit ? { src: `/mana/${hit.file}`, en: hit.en } : null;
}

/** A colour identity in WUBRG order with duplicates and unknown letters dropped; empty means colourless. */
export const identityOrder = (ci: readonly string[]): string[] => WUBRG.filter((c) => ci.map((x) => x.toUpperCase()).includes(c));

/** The words a screen reader says for an identity: "White, Blue" or "Colourless". */
export const identityLabel = (ci: readonly string[]): string => {
  const o = identityOrder(ci);
  return o.length ? o.map((c) => COLOUR_NAMES[c]).join(', ') : COLOUR_NAMES.C;
};
