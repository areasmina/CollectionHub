import type { Card, DeckCard } from '../../lib/db';
import { BASICS } from '../../lib/compare';
import { groupOf, isLand, roleOf } from '../../lib/deckstats';
import { norm } from '../../lib/names';
import { toCad } from '../../lib/prices';
import { canLead } from '../../lib/commander';
import { inIdentity } from '../../brain/identity';
import { STEP_LABEL, type Step, type StepPick } from '../../brain/guided';

export const WIZARD_STEPS = [
  'commander',
  'lands',
  'ramp',
  'draw',
  'removal',
  'wipes',
  'plan',
  'rest',
  'review',
] as const;

export type WizardStep = (typeof WIZARD_STEPS)[number];

export const WIZARD_STEP_LABEL: Record<WizardStep, string> = {
  commander: 'Commander',
  lands: STEP_LABEL.lands,
  ramp: STEP_LABEL.ramp,
  draw: STEP_LABEL.draw,
  removal: STEP_LABEL.removal,
  wipes: STEP_LABEL.wipes,
  plan: STEP_LABEL.plan,
  rest: STEP_LABEL.rest,
  review: 'Review & Save',
};

export const WIZARD_STEP_HINTS: Record<WizardStep, string> = {
  commander: 'Pick your commander directly, or start with up to 12 seed cards you want to build around.',
  lands: 'Aim for 35–38 lands. Auto-fill adds basics evenly across your commander colours.',
  ramp: 'Rocks, dorks, and land ramp to cast threats ahead of curve.',
  draw: 'Engines and burst draw so the deck never stalls mid-game.',
  removal: 'Instant-speed spot answers for commanders, artifacts, and enchantments.',
  wipes: 'Board resets when one player runs away with the table.',
  plan: 'Synergy pieces, win conditions, and finishers.',
  rest: 'Utility slots and leftover binder fits to reach 100 cards.',
  review: 'Check land, curve, and role totals, then save straight to My Decks.',
};

export const BASIC_LAND_FOR: Record<'W' | 'U' | 'B' | 'R' | 'G', string> = {
  W: 'Plains',
  U: 'Island',
  B: 'Swamp',
  R: 'Mountain',
  G: 'Forest',
};

export const BASIC_NAMES = ['Plains', 'Island', 'Swamp', 'Mountain', 'Forest', 'Wastes'] as const;

export const MAX_SEED_CARDS = 12;

export type TabletopGroupBy = 'categories' | 'type' | 'mv';
export type TabletopPlacement = 'primary' | 'all';
export type TabletopStackStyle = 'compact' | 'art';

export interface CommanderMatch {
  card: Card;
  matchedSeeds: number;
  totalSeeds: number;
  fitsAllSeeds: boolean;
}

/** Wrap a card lookup so basic lands always resolve offline without an IndexedDB hit. */
export function withBasicFallback(
  lookup: (name: string) => Pick<Card, 'type' | 'text' | 'cmc' | 'mana' | 'ci' | 'usd' | 'img'> | undefined
) {
  return (name: string): Pick<Card, 'type' | 'text' | 'cmc' | 'mana' | 'ci' | 'usd' | 'img'> | undefined => {
    const found = lookup(name);
    if (found) return found;
    if (BASICS.has(norm(name))) {
      return { type: 'Basic Land', text: '', cmc: 0, mana: '', ci: [] };
    }
    return undefined;
  };
}

/**
 * Find commanders in `binder` whose colour identity fits `seedCards`, ranked by how many seed
 * cards match (exact 100% colour-fit first, then smallest tightest colour identity, then name).
 */
export function matchCommandersForCards(
  seedCards: Pick<Card, 'name' | 'ci'>[],
  binder: Card[]
): CommanderMatch[] {
  const leads = binder.filter((c) => c.legal !== false && canLead(c));
  const totalSeeds = seedCards.length;
  return leads
    .map((card) => {
      const matchedSeeds =
        totalSeeds === 0 ? 0 : seedCards.filter((s) => inIdentity(s.ci ?? [], card.ci ?? [])).length;
      return {
        card,
        matchedSeeds,
        totalSeeds,
        fitsAllSeeds: totalSeeds === 0 || matchedSeeds === totalSeeds,
      };
    })
    .filter((m) => totalSeeds === 0 || m.matchedSeeds > 0)
    .sort(
      (a, b) =>
        b.matchedSeeds - a.matchedSeeds ||
        Number(b.fitsAllSeeds) - Number(a.fitsAllSeeds) ||
        (a.card.ci?.length ?? 0) - (b.card.ci?.length ?? 0) ||
        a.card.name.localeCompare(b.card.name)
    );
}

/** Compute total card count in a deck list (respecting quantities). */
export function totalCardsIn(cards: readonly DeckCard[]): number {
  return cards.reduce((sum, c) => sum + c.qty, 0);
}

/** Adjust a single card's quantity by `delta` (removing the entry when qty hits 0). */
export function adjustDeckCard(cards: readonly DeckCard[], name: string, delta: number): DeckCard[] {
  const key = norm(name);
  const idx = cards.findIndex((c) => norm(c.name) === key);
  if (idx === -1) {
    return delta > 0 ? [...cards, { name, qty: delta }] : [...cards];
  }
  const nextQty = cards[idx].qty + delta;
  if (nextQty <= 0) {
    return cards.filter((_, i) => i !== idx);
  }
  return cards.map((c, i) => (i === idx ? { ...c, qty: nextQty } : c));
}

/**
 * Add basic lands evenly across `identity` colours (or Wastes when colourless) until the deck
 * reaches `targetLands` lands or `maxDeckSize` total cards (including commander count if already inside `cards`).
 */
export function autoFillBasics(
  cards: readonly DeckCard[],
  cardOf: (name: string) => Pick<Card, 'type'> | undefined,
  identity: readonly string[],
  targetLands = 37,
  maxDeckSize = 100
): DeckCard[] {
  const resolve = withBasicFallback(cardOf as (name: string) => Card | undefined);
  let next = cards.map((c) => ({ ...c }));
  let currentLands = next.reduce((n, c) => n + (isLand(resolve(c.name)?.type) ? c.qty : 0), 0);
  let total = totalCardsIn(next);

  const basics: string[] = identity
    .filter((c): c is 'W' | 'U' | 'B' | 'R' | 'G' => c in BASIC_LAND_FOR)
    .map((c) => BASIC_LAND_FOR[c]);
  const pool = basics.length > 0 ? basics : ['Wastes'];

  const need = Math.max(0, Math.min(targetLands - currentLands, maxDeckSize - total));
  if (need === 0) return next;

  for (let i = 0; i < need; i++) {
    const landName = pool[i % pool.length];
    next = adjustDeckCard(next, landName, 1);
  }
  return next;
}

export interface TabletopPile {
  id: string;
  label: string;
  cards: DeckCard[];
  count: number;
  target?: [number, number];
  /** Cards you moved into this pile (Tabletop drag), by normalized name, with the pile they came from. */
  movedFrom?: Record<string, string>;
}

/** Piles a card can be dragged between (plan phase 2). Commander and Lands are facts, not choices. */
export const MOVABLE_PILES = ['Ramp', 'Card Advantage', 'Removal', 'Board Wipes', 'Plan / Synergy'] as const;
const isMovablePile = (id: string) => (MOVABLE_PILES as readonly string[]).includes(id);

/** Your Tabletop moves: normalized card name -> the pile you put it in. A view choice only: the brain's role
 *  reading, the step counts and the saved deck never change. */
export type PileMoves = Record<string, string>;

export function readMoves(x: unknown): PileMoves {
  const out: PileMoves = {};
  if (!x || typeof x !== 'object' || Array.isArray(x)) return out;
  for (const [k, v] of Object.entries(x as Record<string, unknown>)) if (typeof v === 'string' && isMovablePile(v)) out[norm(k)] = v;
  return out;
}

/** Move a card to `pile`; moving it back to the pile it would sit in anyway (`home`) forgets the move. */
export function withMove(moves: PileMoves, name: string, pile: string, home: string): PileMoves {
  const next = { ...moves };
  const key = norm(name);
  if (pile === home || !isMovablePile(pile)) delete next[key];
  else next[key] = pile;
  return next;
}

const ROLE_ORDER: Array<{ key: 'ramp' | 'draw' | 'removal' | 'wipes'; label: string; target: [number, number] }> = [
  { key: 'ramp', label: 'Ramp', target: [9, 12] },
  { key: 'draw', label: 'Card Advantage', target: [9, 12] },
  { key: 'removal', label: 'Removal', target: [7, 10] },
  { key: 'wipes', label: 'Board Wipes', target: [2, 4] },
];

const MV_BUCKETS = ['Commander', 'Lands', '0–1 MV', '2 MV', '3 MV', '4 MV', '5 MV', '6+ MV'] as const;

const TYPE_ORDER = [
  'Commander',
  'Lands',
  'Creatures',
  'Instants',
  'Sorceries',
  'Artifacts',
  'Enchantments',
  'Planeswalkers',
  'Battles',
  'Other',
] as const;

/** Group deck cards into Tabletop piles by Category, Card Type, or Mana Value. */
export function groupForTabletop(
  cards: readonly DeckCard[],
  cardOf: (name: string) => Pick<Card, 'type' | 'text' | 'cmc'> | undefined,
  mode: TabletopGroupBy,
  commander?: string,
  partner?: string,
  placement: TabletopPlacement = 'primary',
  /** Your own counts by pile id (plan phase 3): shown in place of the usual range. */
  pileTargets?: Readonly<Record<string, [number, number] | undefined>>,
  /** Your Tabletop moves (plan phase 2): a moved card sits only in the pile you put it in. */
  moves?: Readonly<PileMoves>
): TabletopPile[] {
  const resolve = withBasicFallback(cardOf as (name: string) => Card | undefined);
  const leadSet = new Set([commander, partner].filter(Boolean).map((n) => norm(n!)));
  const buckets = new Map<string, DeckCard[]>();
  const targetById = new Map<string, [number, number] | undefined>();
  const movedById = new Map<string, Record<string, string>>();

  const push = (id: string, card: DeckCard) => {
    const list = buckets.get(id);
    if (list) list.push(card);
    else buckets.set(id, [card]);
  };

  if (mode === 'categories') {
    targetById.set('Commander', [1, 2]);
    targetById.set('Lands', [35, 38]);
    for (const r of ROLE_ORDER) targetById.set(r.label, r.target);
    targetById.set('Plan / Synergy', [20, 32]);
    for (const [id, t] of Object.entries(pileTargets ?? {})) if (t) targetById.set(id, t);

    for (const entry of cards) {
      if (leadSet.has(norm(entry.name))) {
        push('Commander', entry);
        continue;
      }
      const meta = resolve(entry.name);
      if (isLand(meta?.type)) {
        push('Lands', entry);
        continue;
      }
      const roles = meta ? roleOf({ name: entry.name, type: meta.type, text: meta.text ?? '' }) : [];
      const home = ROLE_ORDER.find((r) => roles.includes(r.key))?.label ?? 'Plan / Synergy';
      const moved = moves?.[norm(entry.name)];
      if (moved && moved !== home && isMovablePile(moved)) {
        push(moved, entry);
        movedById.set(moved, { ...(movedById.get(moved) ?? {}), [norm(entry.name)]: home });
        continue;
      }
      if (placement === 'all') {
        const matched = ROLE_ORDER.filter((r) => roles.includes(r.key));
        if (matched.length > 0) {
          for (const m of matched) push(m.label, entry);
        } else {
          push('Plan / Synergy', entry);
        }
      } else {
        const primary = ROLE_ORDER.find((r) => roles.includes(r.key));
        push(primary ? primary.label : 'Plan / Synergy', entry);
      }
    }

    const order = ['Commander', 'Lands', ...ROLE_ORDER.map((r) => r.label), 'Plan / Synergy'];
    return order.map((id) => {
      const list = buckets.get(id) ?? [];
      return {
        id,
        label: id,
        cards: list,
        count: totalCardsIn(list),
        target: targetById.get(id),
        ...(movedById.has(id) ? { movedFrom: movedById.get(id) } : {}),
      };
    });
  }

  if (mode === 'type') {
    for (const entry of cards) {
      if (leadSet.has(norm(entry.name))) {
        push('Commander', entry);
        continue;
      }
      const meta = resolve(entry.name);
      push(groupOf(meta?.type), entry);
    }
    return TYPE_ORDER.map((id) => {
      const list = buckets.get(id) ?? [];
      return { id, label: id, cards: list, count: totalCardsIn(list) };
    }).filter((p) => p.cards.length > 0 || p.id === 'Commander' || p.id === 'Lands');
  }

  // mode === 'mv'
  for (const entry of cards) {
    if (leadSet.has(norm(entry.name))) {
      push('Commander', entry);
      continue;
    }
    const meta = resolve(entry.name);
    if (isLand(meta?.type)) {
      push('Lands', entry);
      continue;
    }
    const mv = Math.max(0, Math.round(meta?.cmc ?? 0));
    const bucket = mv <= 1 ? '0–1 MV' : mv >= 6 ? '6+ MV' : `${mv} MV`;
    push(bucket, entry);
  }
  return MV_BUCKETS.map((id) => {
    const list = buckets.get(id) ?? [];
    return { id, label: id, cards: list, count: totalCardsIn(list) };
  }).filter((p) => p.cards.length > 0 || p.id === 'Commander' || p.id === 'Lands');
}

/**
 * Filter guided picks by a maximum per-card CAD cap. Cards without a cached USD price are kept
 * so offline/uncached binders still populate suggestions.
 */
export function filterByMaxPrice(
  picks: readonly StepPick[],
  cardOf: (name: string) => Pick<Card, 'usd'> | undefined,
  maxCad: number | null
): StepPick[] {
  if (maxCad == null) return [...picks];
  return picks.filter((p) => {
    const card = cardOf(p.name);
    const cadPrice = toCad(card?.usd);
    return cadPrice == null || cadPrice <= maxCad;
  });
}

export function isEngineStep(step: WizardStep): step is Step {
  return step !== 'commander' && step !== 'review';
}

/** Reopen Guided from a saved deck (plan phase 4, Nov 30): what Guided needs to keep building that deck. */
export interface DeckInGuided {
  commanderKey: string;
  /** The deck's list as Guided holds it: the commander is always the first entry (Guided protects it). */
  draftCards: DeckCard[];
  /** Whether the saved list itself had the commander in it, so saving gives the deck back in the same shape. */
  listHasCommander: boolean;
}

/** A saved deck as a Guided draft. Null when the deck has no commander (Guided starts from one). Copies, never moves. */
export function draftFromDeck(deck: { commander?: string; cards: readonly DeckCard[] }): DeckInGuided | null {
  const commander = deck.commander?.trim();
  if (!commander) return null;
  const key = norm(commander);
  const cards = deck.cards.map((c) => ({ ...c }));
  const at = cards.findIndex((c) => norm(c.name) === key);
  if (at === -1) return { commanderKey: key, draftCards: [{ name: commander, qty: 1 }, ...cards], listHasCommander: false };
  const [lead] = cards.splice(at, 1);
  return { commanderKey: key, draftCards: [lead, ...cards], listHasCommander: true };
}

/** The Guided list back as the deck's card list: the commander only stays in it when the saved list had it. */
export function deckCardsFromDraft(draft: readonly DeckCard[], commander: string, listHasCommander: boolean): DeckCard[] {
  const key = norm(commander);
  return draft.filter((c) => listHasCommander || norm(c.name) !== key).map((c) => ({ ...c }));
}

/** Where a reopened deck picks up: the first step still under its target's low end, else Review & Save. */
export function firstOpenStep(reads: ReadonlyArray<{ step: WizardStep; have: number; target?: readonly [number, number] }>): WizardStep {
  return reads.find((r) => r.target && r.have < r.target[0])?.step ?? 'review';
}

/** Your own targets per step (plan phase 3, Nov 30). The brain's picks and scores never change: a target only moves
 *  the "Target" a step shows, what Auto-fill stops at, and where a reopened deck picks up. */
export type TargetStep = 'lands' | 'ramp' | 'draw' | 'removal' | 'wipes' | 'plan';
export const TARGET_STEPS: readonly TargetStep[] = ['lands', 'ramp', 'draw', 'removal', 'wipes', 'plan'];
export type StepTargets = Partial<Record<TargetStep, number>>;

/** The range a count may take, so a mistyped tap can't ask for 0 lands or 60 wipes. */
export const TARGET_LIMITS: Record<TargetStep, readonly [number, number]> = {
  lands: [28, 45],
  ramp: [0, 20],
  draw: [0, 20],
  removal: [0, 20],
  wipes: [0, 10],
  plan: [0, 15],
};

/** Starting points, not rules: each sets a few counts and leaves the rest on the bracket + dial default. */
export const TARGET_PRESETS: ReadonlyArray<{ id: string; label: string; note: string; targets: StepTargets }> = [
  { id: 'dial', label: 'Dial', note: 'The counts your bracket and dial suggest', targets: {} },
  { id: 'landfall', label: 'Landfall', note: '38 lands, 12 ramp: for decks that want land drops every turn', targets: { lands: 38, ramp: 12 } },
  { id: 'control', label: 'Control', note: '12 draw, 10 removal, 4 wipes: answer first, win late', targets: { draw: 12, removal: 10, wipes: 4 } },
  { id: 'fast', label: 'Fast', note: '33 lands, 1 wipe, 7 win cards: a low curve that ends games', targets: { lands: 33, wipes: 1, plan: 7 } },
];

export function clampTarget(step: TargetStep, n: number): number {
  const [lo, hi] = TARGET_LIMITS[step];
  return Math.min(hi, Math.max(lo, Math.round(n)));
}

/** Targets read back from storage: anything that is not a step with a whole number in range is dropped. */
export function readTargets(x: unknown): StepTargets {
  const out: StepTargets = {};
  if (!x || typeof x !== 'object') return out;
  for (const st of TARGET_STEPS) {
    const v = (x as Record<string, unknown>)[st];
    if (typeof v === 'number' && Number.isFinite(v)) out[st] = clampTarget(st, v);
  }
  return out;
}

/** One step's count changed (undefined = back to the default). Returns a new object. */
export function withTarget(t: StepTargets, step: TargetStep, n: number | undefined): StepTargets {
  const next = { ...t };
  if (n === undefined) delete next[step];
  else next[step] = clampTarget(step, n);
  return next;
}

/** The target a step shows: yours as an exact count, else the brain's range. */
export function effectiveTarget(step: string, brain: readonly [number, number] | undefined, t: StepTargets): [number, number] | undefined {
  const mine = (TARGET_STEPS as readonly string[]).includes(step) ? t[step as TargetStep] : undefined;
  return mine !== undefined ? [mine, mine] : brain ? [brain[0], brain[1]] : undefined;
}

/** Which preset these targets are, or 'custom' once a count was changed by hand. */
export function presetOf(t: StepTargets): string {
  const keys = (o: StepTargets) => TARGET_STEPS.filter((s) => o[s] !== undefined);
  const hit = TARGET_PRESETS.find((p) => keys(p.targets).length === keys(t).length && keys(t).every((s) => p.targets[s] === t[s]));
  return hit?.id ?? 'custom';
}

/** Slots the targets ask for (commander included): more than 100 means they can't all be met. */
export function targetSlots(lows: readonly number[]): number {
  return 1 + lows.reduce((n, x) => n + x, 0);
}

/** Tabletop pile ids for the steps that have a pile of their own. */
export const PILE_FOR_STEP: Partial<Record<TargetStep, string>> = {
  lands: 'Lands',
  ramp: 'Ramp',
  draw: 'Card Advantage',
  removal: 'Removal',
  wipes: 'Board Wipes',
};
