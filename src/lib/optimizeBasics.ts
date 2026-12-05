import type { Card, DeckCard } from './db';
import { norm } from './names';

const BASICS_BY_COLOR: Record<string, string> = {
  W: 'Plains',
  U: 'Island',
  B: 'Swamp',
  R: 'Mountain',
  G: 'Forest',
};

const BASIC_SET = new Set(Object.values(BASICS_BY_COLOR).map(norm));

export interface ColorSplit {
  color: 'W' | 'U' | 'B' | 'R' | 'G';
  pips: number;
  pipPct: number;
  sources: number;
  sourcePct: number;
}

/** Counts colored mana pips in spells vs. colored mana production across lands & rocks. */
export function colorCostVsProduction(
  cards: DeckCard[],
  cardOf: (name: string) => Card | undefined,
): ColorSplit[] {
  const pips: Record<string, number> = { W: 0, U: 0, B: 0, R: 0, G: 0 };
  const sources: Record<string, number> = { W: 0, U: 0, B: 0, R: 0, G: 0 };

  for (const dc of cards) {
    const c = cardOf(dc.name);
    if (!c) continue;
    const qty = dc.qty || 1;
    const cost = c.mana ?? '';
    for (const m of cost.matchAll(/\{([WUBRG])\}/g)) {
      pips[m[1]] += qty;
    }
    const text = c.text ?? '';
    const isManaSource = /land/i.test(c.type ?? '') || /add\s+\{[WUBRGC]\}|add one mana of any color/i.test(text);
    if (isManaSource) {
      if (/any color/i.test(text)) {
        for (const col of ['W', 'U', 'B', 'R', 'G']) sources[col] += qty;
      } else {
        for (const col of ['W', 'U', 'B', 'R', 'G']) {
          if (text.includes(`{${col}}`) || norm(dc.name) === norm(BASICS_BY_COLOR[col])) {
            sources[col] += qty;
          }
        }
      }
    }
  }

  const totalPips = Object.values(pips).reduce((a, b) => a + b, 0) || 1;
  const totalSources = Object.values(sources).reduce((a, b) => a + b, 0) || 1;

  return (['W', 'U', 'B', 'R', 'G'] as const)
    .filter((col) => pips[col] > 0 || sources[col] > 0)
    .map((col) => ({
      color: col,
      pips: pips[col],
      pipPct: Math.round((pips[col] / totalPips) * 100),
      sources: sources[col],
      sourcePct: Math.round((sources[col] / totalSources) * 100),
    }));
}

/**
 * Archidekt-inspired Optimize Basics solver:
 * Keeps total basic land count identical, redistributing Plains/Island/Swamp/Mountain/Forest
 * proportionally to the deck's colored mana pip ratios.
 */
export function optimizeBasicLands(
  cards: DeckCard[],
  cardOf: (name: string) => Card | undefined,
  identity: string[],
): { next: DeckCard[]; summary: string; changed: boolean } {
  const basicTotal = cards.filter((c) => BASIC_SET.has(norm(c.name))).reduce((n, c) => n + (c.qty || 1), 0);
  if (basicTotal === 0) return { next: cards, summary: 'No basic lands in this deck to optimize.', changed: false };

  const colors = identity.filter((c) => c in BASICS_BY_COLOR);
  if (colors.length === 0) return { next: cards, summary: 'Colorless deck — basics unchanged.', changed: false };

  const splits = colorCostVsProduction(cards, cardOf);
  const pipMap = new Map(splits.map((s) => [s.color as string, s.pips]));
  const totalPips = colors.reduce((n, col) => n + (pipMap.get(col) ?? 0), 0);

  const alloc = new Map<string, number>();
  let assigned = 0;
  for (const col of colors) {
    const share = totalPips > 0 ? (pipMap.get(col) ?? 0) / totalPips : 1 / colors.length;
    const count = Math.floor(share * basicTotal);
    alloc.set(col, count);
    assigned += count;
  }
  // Distribute remainder to colors with highest pip counts
  const sortedCols = [...colors].sort((a, b) => (pipMap.get(b) ?? 0) - (pipMap.get(a) ?? 0));
  let idx = 0;
  while (assigned < basicTotal) {
    const col = sortedCols[idx % sortedCols.length];
    alloc.set(col, (alloc.get(col) ?? 0) + 1);
    assigned++;
    idx++;
  }

  const nonBasics = cards.filter((c) => !BASIC_SET.has(norm(c.name)));
  const newBasics: DeckCard[] = [];
  for (const col of colors) {
    const qty = alloc.get(col) ?? 0;
    // a basic already in the deck keeps its own details (foil, category, colour tag); only its count changes
    const was = cards.find((c) => norm(c.name) === norm(BASICS_BY_COLOR[col]));
    if (qty > 0) newBasics.push({ ...was, name: BASICS_BY_COLOR[col], qty });
  }

  const summary = newBasics.map((b) => `${b.qty}× ${b.name}`).join(' · ');
  return { next: [...nonBasics, ...newBasics], summary, changed: true };
}

/** Extracts unique token types created by cards in the deck from their oracle text. */
export function extractDeckTokens(cards: DeckCard[], cardOf: (name: string) => Card | undefined): { label: string; sources: string[] }[] {
  const map = new Map<string, string[]>();
  const re = /create[s]?\s+(?:a|an|two|three|four|five|X|\d+|that many)\s+(?:tapped\s+)?(?:and\s+attacking\s+)?([^.,;]+?)\s+token/gi;
  for (const dc of cards) {
    const text = cardOf(dc.name)?.text;
    if (!text) continue;
    for (const m of text.matchAll(re)) {
      const raw = m[1].trim().replace(/\s+/g, ' ');
      if (raw.length < 3 || raw.length > 48) continue;
      const label = raw.charAt(0).toUpperCase() + raw.slice(1);
      const list = map.get(label) ?? [];
      if (!list.includes(dc.name)) list.push(dc.name);
      map.set(label, list);
    }
  }
  return [...map.entries()]
    .map(([label, sources]) => ({ label, sources }))
    .sort((a, b) => b.sources.length - a.sources.length || a.label.localeCompare(b.label));
}
