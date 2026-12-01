import { useLiveQuery } from 'dexie-react-hooks';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { binderCandidates } from '../../brain/candidates';
import { stepPicks } from '../../brain/guided';
import { inIdentity } from '../../brain/identity';
import { AGGRESSION, type Aggression } from '../../brain/win';
import { BASICS, summarize } from '../../lib/compare';
import { pairIdentity } from '../../lib/commander';
import { db, type Card, type Deck, type DeckCard } from '../../lib/db';
import { bracketOf, deckStats, isLand } from '../../lib/deckstats';
import { deckText } from '../../lib/export';
import { haptic } from '../../lib/haptics';
import { freeDeckName, onGuidedCommander, onGuidedDeck, onPendingSeeds, openDeck, openDiscoverSub, takeGuidedCommander, takeGuidedDeck, takePendingSeeds } from '../../lib/nav';
import { saveDeckSnapshot } from '../../lib/deckhistory';
import { exploreColours, sendToExplore } from '../../lib/journey';
import { JourneyBar } from '../journey/JourneyBar';
import { norm } from '../../lib/names';
import { cad, toCad } from '../../lib/prices';
import { useBinder } from '../../views/shared';
import s from './GuidedBuilder.module.css';
import { TabletopView } from './TabletopView';
import {
  MAX_SEED_CARDS,
  PILE_FOR_STEP,
  TARGET_LIMITS,
  TARGET_PRESETS,
  TARGET_STEPS,
  WIZARD_STEPS,
  WIZARD_STEP_HINTS,
  type DeckInGuided,
  WIZARD_STEP_LABEL,
  adjustDeckCard,
  autoFillBasics,
  deckCardsFromDraft,
  draftFromDeck,
  effectiveTarget,
  filterByMaxPrice,
  firstOpenStep,
  groupForTabletop,
  isEngineStep,
  matchCommandersForCards,
  presetOf,
  readMoves,
  readTargets,
  targetSlots,
  totalCardsIn,
  withMove,
  withTarget,
  type PileMoves,
  type StepTargets,
  type TargetStep,
  withBasicFallback,
  type TabletopGroupBy,
  type WizardStep,
} from './guidedState';

interface GuidedBuilderProps {
  profile: number;
  binderName: string;
  mine: Map<string, number>;
  onToast?: (t: { text: string; undo?: () => void }) => void;
}

const PRICE_CAPS: Array<{ label: string; value: number | null }> = [
  { label: 'ANY', value: null },
  { label: '≤CA$5', value: 5 },
  { label: '≤CA$15', value: 15 },
  { label: '≤CA$30', value: 30 },
];

const BRACKET_OPTIONS = [2, 3, 4, 5] as const;

interface GuidedDraft {
  commanderKey: string | null;
  draftCards: DeckCard[];
  deckName: string;
  step: WizardStep;
  bracket: number;
  aggression: Aggression;
  /** Set while Guided is building a saved deck (reopened from its page): saving writes back to it. */
  editing?: EditingDeck | null;
  /** Tabletop moves (plan phase 2): which pile you put a card in. Part of this draft only. */
  moves?: PileMoves;
}

/** The saved deck Guided is working on (plan phase 4). Its list in Guided is a copy until you save. */
interface EditingDeck extends Pick<DeckInGuided, 'listHasCommander'> {
  id: number;
  name: string;
  partner?: string;
}

const readEditing = (e: unknown): EditingDeck | null => {
  const x = e as Partial<EditingDeck> | null | undefined;
  return x && typeof x.id === 'number' && typeof x.name === 'string'
    ? { id: x.id, name: x.name, listHasCommander: x.listHasCommander !== false, partner: typeof x.partner === 'string' ? x.partner : undefined }
    : null;
};

const draftKeyFor = (profile: number) => `ch:guided_draft_${profile}`;
/** Your own targets (plan phase 3) are a preference of this binder, kept across builds, not part of one draft. */
const targetsKeyFor = (profile: number) => `ch:guided_targets_${profile}`;
function loadTargets(profile: number): StepTargets {
  try {
    return readTargets(JSON.parse(localStorage.getItem(targetsKeyFor(profile)) ?? 'null'));
  } catch {
    return {};
  }
}
const isTargetStep = (st: string): st is TargetStep => (TARGET_STEPS as readonly string[]).includes(st);

function loadGuidedDraft(profile: number): GuidedDraft | null {
  try {
    const raw = localStorage.getItem(draftKeyFor(profile));
    if (!raw) return null;
    const p = JSON.parse(raw) as Partial<GuidedDraft>;
    if (!p || !Array.isArray(p.draftCards)) return null;
    return {
      commanderKey: typeof p.commanderKey === 'string' ? p.commanderKey : null,
      draftCards: p.draftCards,
      deckName: typeof p.deckName === 'string' ? p.deckName : '',
      step: WIZARD_STEPS.includes(p.step as WizardStep) ? (p.step as WizardStep) : 'commander',
      bracket: typeof p.bracket === 'number' ? p.bracket : 3,
      aggression: p.aggression === 'patient' || p.aggression === 'hungry' || p.aggression === 'lethal' ? p.aggression : 'hungry',
      editing: readEditing(p.editing),
      moves: readMoves(p.moves),
    };
  } catch {
    return null;
  }
}

export function GuidedBuilder({ profile, binderName, mine, onToast }: GuidedBuilderProps) {
  const binderCards = useBinder(profile);
  const initialDraft = useMemo(() => loadGuidedDraft(profile), [profile]);

  const [step, setStep] = useState<WizardStep>(() => initialDraft?.step ?? 'commander');
  const [startMode, setStartMode] = useState<'commander' | 'cards'>('commander');
  const [viewMode, setViewMode] = useState<'tabletop' | 'classic'>('tabletop');
  const [groupBy, setGroupBy] = useState<TabletopGroupBy>('categories');
  const [bracket, setBracket] = useState<number>(() => initialDraft?.bracket ?? 3);
  const [aggression, setAggression] = useState<Aggression>(() => initialDraft?.aggression ?? 'hungry');
  const [maxPriceCad, setMaxPriceCad] = useState<number | null>(null);

  const [query, setQuery] = useState('');
  const [seedCards, setSeedCards] = useState<Card[]>([]);
  const [savedCommanderKey, setSavedCommanderKey] = useState<string | null>(() => initialDraft?.commanderKey ?? null);
  const [commander, setCommander] = useState<Card | null>(null);
  const [draftCards, setDraftCards] = useState<DeckCard[]>(() => initialDraft?.draftCards ?? []);
  const [deckName, setDeckName] = useState(() => initialDraft?.deckName ?? '');
  const [saving, setSaving] = useState(false);
  const [editing, setEditing] = useState<EditingDeck | null>(() => initialDraft?.editing ?? null);
  const [targets, setTargets] = useState<StepTargets>(() => loadTargets(profile));
  const [moves, setMoves] = useState<PileMoves>(() => initialDraft?.moves ?? {});
  const moveCard = useCallback((name: string, pile: string, home: string) => setMoves((m) => withMove(m, name, pile, home)), []);
  useEffect(() => {
    try {
      if (Object.keys(targets).length) localStorage.setItem(targetsKeyFor(profile), JSON.stringify(targets));
      else localStorage.removeItem(targetsKeyFor(profile));
    } catch {
      /* ignore storage errors */
    }
  }, [profile, targets]);

  // Memory-lean: only query draft card keys (plus an 80-card fallback when binder is empty), never full db.cards.toArray()
  const draftKeys = useMemo(() => {
    const keys = draftCards.map((c) => norm(c.name));
    if (savedCommanderKey && !keys.includes(savedCommanderKey)) keys.push(savedCommanderKey);
    if (editing?.partner && !keys.includes(norm(editing.partner))) keys.push(norm(editing.partner));
    return keys;
  }, [draftCards, editing?.partner, savedCommanderKey]);

  const extraDbCards =
    useLiveQuery(async () => {
      const hits = draftKeys.length ? await db.cards.where('key').anyOf(draftKeys).toArray() : [];
      if (binderCards.length === 0) {
        const sample = await db.cards.filter((c) => c.legal !== false).limit(80).toArray();
        return [...hits, ...sample];
      }
      return hits;
    }, [draftKeys.join('|'), binderCards.length]) ?? [];

  // Index binder + draft cards by normalized name (prefer owned binder copy).
  const cardByKey = useMemo(() => {
    const map = new Map<string, Card>();
    for (const c of extraDbCards) if (!map.has(c.key)) map.set(c.key, c);
    for (const c of binderCards) map.set(c.key, c);
    return map;
  }, [extraDbCards, binderCards]);

  // Resolve persisted commander once card data arrives
  useEffect(() => {
    if (!commander && savedCommanderKey) {
      const found = cardByKey.get(savedCommanderKey);
      if (found) setCommander(found);
    }
  }, [cardByKey, commander, savedCommanderKey]);

  // Journey step 4: a commander's page (Discover) opens START with that commander already picked. A draft built for
  // another commander is only replaced after you say so.
  const draftRef = useRef({ commanderKey: savedCommanderKey, cards: draftCards.length });
  draftRef.current = { commanderKey: commander?.key ?? savedCommanderKey, cards: draftCards.length };
  const selectRef = useRef<(c: Card, asked?: boolean) => void>(() => {});
  useEffect(() => {
    const apply = async (name: string) => {
      const key = norm(name);
      const card = cardByKey.get(key) ?? (await db.cards.where('key').equals(key).first());
      if (!card) return;
      const d = draftRef.current;
      if (d.commanderKey === key) return;
      if (d.commanderKey && d.cards > 1 && !confirm(`Start a new Guided build with ${card.name}? Your current draft (${d.cards} cards) will be replaced.`)) return;
      setStartMode('commander');
      setSeedCards([]);
      setDeckName('');
      setEditing(null);
      selectRef.current(card, true);
    };
    const first = takeGuidedCommander();
    if (first) void apply(first);
    return onGuidedCommander((n) => void apply(n));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Plan phase 4 (Nov 30): a saved deck's START (or TOOLS · GUIDED BUILD) opens Guided on a copy of that deck's list,
  // at the first step still under its target. Nothing is written until you save; a different draft is only replaced
  // after you say so.
  const live = useRef({ cardByKey, draftCards, editing, bracket, aggression, targets });
  live.current = { cardByKey, draftCards, editing, bracket, aggression, targets };
  useEffect(() => {
    const listSig = (l: readonly DeckCard[]) => l.map((c) => `${norm(c.name)}×${c.qty}${c.foil ? 'f' : ''}`).sort().join('|');
    const apply = async (id: number) => {
      const deck = await db.decks.get(id);
      const loaded = deck && deck.profile === profile ? draftFromDeck(deck) : null;
      if (!deck || !loaded) {
        onToast?.({ text: 'Guided needs a saved deck with a commander.' });
        return;
      }
      const now = live.current;
      const lead = now.cardByKey.get(loaded.commanderKey) ?? (await db.cards.where('key').equals(loaded.commanderKey).first());
      if (!lead) {
        onToast?.({ text: `${deck.commander} has no card data yet: try again once your cards have loaded.` });
        return;
      }
      if (now.draftCards.length > 1 && listSig(now.draftCards) !== listSig(loaded.draftCards)) {
        const ask =
          now.editing?.id === id
            ? `Reload "${deck.name}" as it is saved? Your unsaved Guided changes to it will be dropped.`
            : `Open "${deck.name}" in Guided? Your current draft (${totalCardsIn(now.draftCards)} cards) will be replaced.`;
        if (!confirm(ask)) return;
      }
      // Where to pick up: the same counts the steps show (brain/guided.ts stepPicks), read once from the deck as saved.
      const keys = [...new Set([...loaded.draftCards.map((c) => norm(c.name)), ...(deck.partner ? [norm(deck.partner)] : [])])];
      const byKey = new Map((await db.cards.where('key').anyOf(keys).toArray()).map((c) => [c.key, c] as const));
      const lookup = withBasicFallback((n) => byKey.get(norm(n)));
      const ctx = { deck: loaded.draftCards, cardOf: lookup, commander: lead.name, partner: deck.partner, bracket: now.bracket, aggression: now.aggression };
      const reads = WIZARD_STEPS.filter(isEngineStep).map((st) => {
        const r = stepPicks(st, [], ctx, { n: 0 });
        return { step: st as WizardStep, have: r.have, target: effectiveTarget(st, r.target, now.targets) };
      });
      haptic('success');
      setStartMode('commander');
      setSeedCards([]);
      setQuery('');
      setCommander(lead);
      setSavedCommanderKey(lead.key);
      setDraftCards(loaded.draftCards);
      setDeckName(deck.name);
      setEditing({ id, name: deck.name, partner: deck.partner, listHasCommander: loaded.listHasCommander });
      // Reopening the same deck, unchanged, keeps your Tabletop moves; anything else starts a clean table.
      if (!(now.editing?.id === id && listSig(now.draftCards) === listSig(loaded.draftCards))) setMoves({});
      setStep(firstOpenStep(reads));
    };
    const first = takeGuidedDeck();
    if (first != null) void apply(first);
    return onGuidedDeck(() => {
      const id = takeGuidedDeck();
      if (id != null) void apply(id);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile]);

  // Receive seed cards handed off from Tag Builder ("BUILD WITH THESE TAGS →")
  useEffect(() => {
    const applySeeds = async (names: string[]) => {
      if (!names.length) return;
      const keys = names.slice(0, MAX_SEED_CARDS).map(norm);
      const fromBinder = keys.map((k) => binderCards.find((b) => b.key === k) ?? cardByKey.get(k)).filter(Boolean) as Card[];
      const missingKeys = keys.filter((k) => !fromBinder.some((c) => c.key === k));
      const fromDb = missingKeys.length ? await db.cards.where('key').anyOf(missingKeys).toArray() : [];
      const resolved = [...fromBinder, ...fromDb].slice(0, MAX_SEED_CARDS);
      if (resolved.length) {
        setStartMode('cards');
        setStep('commander');
        setSeedCards(resolved);
      }
    };
    const initial = takePendingSeeds();
    if (initial) void applySeeds(initial);
    return onPendingSeeds((names) => void applySeeds(names));
  }, [binderCards, cardByKey]);

  // Persist draft across reloads/tab switches
  useEffect(() => {
    try {
      const cmdKey = commander?.key ?? savedCommanderKey;
      if (!cmdKey && draftCards.length === 0) {
        localStorage.removeItem(draftKeyFor(profile));
        return;
      }
      const payload: GuidedDraft = {
        commanderKey: cmdKey,
        draftCards,
        deckName,
        step,
        bracket,
        aggression,
        editing,
        moves,
      };
      localStorage.setItem(draftKeyFor(profile), JSON.stringify(payload));
    } catch {
      /* ignore storage errors */
    }
  }, [aggression, bracket, commander, deckName, draftCards, editing, moves, profile, savedCommanderKey, step]);

  const resetDraft = () => {
    haptic('tap');
    setCommander(null);
    setSavedCommanderKey(null);
    setDraftCards([]);
    setSeedCards([]);
    setDeckName('');
    setEditing(null);
    setMoves({});
    setStep('commander');
    try {
      localStorage.removeItem(draftKeyFor(profile));
    } catch {}
  };

  const cardOf = useCallback(
    (name: string) => withBasicFallback((n) => cardByKey.get(norm(n)))(name),
    [cardByKey]
  );

  const cardPool = useMemo(() => {
    return binderCards.length > 0 ? binderCards : extraDbCards.filter((c) => c.legal !== false);
  }, [binderCards, extraDbCards]);

  // A reopened deck with a second commander (Partner, Background…) builds in both colours; the second stays in the list.
  const partnerCard = editing?.partner ? cardByKey.get(norm(editing.partner)) : undefined;
  const identity = useMemo(() => {
    return commander ? pairIdentity(commander.ci, partnerCard?.ci) : [];
  }, [commander, partnerCard]);

  const commanderMatches = useMemo(() => {
    const base = matchCommandersForCards(startMode === 'cards' ? seedCards : [], cardPool);
    const q = norm(query);
    return q ? base.filter((m) => norm(m.card.name).includes(q)) : base;
  }, [cardPool, query, seedCards, startMode]);

  const seedSuggestions = useMemo(() => {
    if (startMode !== 'cards') return [];
    const q = norm(query);
    const selected = new Set(seedCards.map((c) => c.key));
    return cardPool
      .filter((c) => !selected.has(c.key) && (!q || norm(c.name).includes(q)))
      .slice(0, 24);
  }, [cardPool, query, seedCards, startMode]);

  const selectCommander = (cmd: Card, asked = false) => {
    if (editing) {
      // Picking another commander starts a new deck; the saved one is left exactly as it is.
      if (!asked && !confirm(`Start a new deck with ${cmd.name}? "${editing.name}" stays as it is saved.`)) return;
      setEditing(null);
      setDeckName('');
    }
    haptic('success');
    setCommander(cmd);
    setSavedCommanderKey(cmd.key);
    if (editing || !deckName.trim()) {
      setDeckName(`${cmd.name.split(',')[0]} (Guided)`);
    }
    const nextCards: DeckCard[] = [{ name: cmd.name, qty: 1 }];
    for (const seed of seedCards) {
      if (seed.key !== cmd.key && inIdentity(seed.ci ?? [], cmd.ci ?? [])) {
        nextCards.push({ name: seed.name, qty: 1 });
      }
    }
    setDraftCards(nextCards);
    setMoves({});
    setStep('lands');
  };
  selectRef.current = selectCommander;

  const toggleSeedCard = (card: Card) => {
    setSeedCards((prev) => {
      if (prev.some((c) => c.key === card.key)) {
        return prev.filter((c) => c.key !== card.key);
      }
      if (prev.length >= MAX_SEED_CARDS) {
        onToast?.({ text: `Up to ${MAX_SEED_CARDS} seed cards supported.` });
        return prev;
      }
      return [...prev, card];
    });
  };

  const adjustCard = useCallback(
    (name: string, delta: number) => {
      if (delta < 0 && ((commander && norm(name) === commander.key) || (editing?.partner && norm(name) === norm(editing.partner)))) return;
      haptic('tap');
      setDraftCards((prev) => {
        if (delta > 0 && !BASICS.has(norm(name)) && prev.some((c) => norm(c.name) === norm(name))) {
          return prev;
        }
        return adjustDeckCard(prev, name, delta);
      });
    },
    [commander, editing?.partner]
  );

  // Candidates in commander colour identity from binder/cached cards.
  const candidates = useMemo(() => {
    if (!commander) return [];
    return binderCandidates([], cardPool, identity);
  }, [cardPool, commander, identity]);

  const stepRead = useMemo(() => {
    if (!commander || !isEngineStep(step)) return null;
    const raw = stepPicks(
      step,
      candidates,
      {
        deck: draftCards,
        cardOf,
        commander: commander.name,
        partner: editing?.partner,
        bracket,
        aggression,
      },
      { n: 40, identity }
    );
    return {
      ...raw,
      brainTarget: raw.target,
      target: effectiveTarget(step, raw.target, targets),
      picks: filterByMaxPrice(raw.picks, (n) => cardByKey.get(norm(n)), maxPriceCad),
    };
  }, [aggression, bracket, candidates, cardByKey, cardOf, commander, draftCards, editing?.partner, identity, maxPriceCad, step, targets]);

  // How many slots all the targets ask for, so it's said plainly when they can't all fit in 100 cards.
  const slotsAsked = useMemo(() => {
    if (!commander) return 0;
    const ctx = { deck: draftCards, cardOf, commander: commander.name, partner: editing?.partner, bracket, aggression };
    return targetSlots(TARGET_STEPS.map((st) => effectiveTarget(st, stepPicks(st, [], ctx, { n: 0 }).target, targets)?.[0] ?? 0));
  }, [aggression, bracket, cardOf, commander, draftCards, editing?.partner, targets]);

  const pileTargets = useMemo(
    () => Object.fromEntries(TARGET_STEPS.flatMap((st) => (PILE_FOR_STEP[st] && targets[st] !== undefined ? [[PILE_FOR_STEP[st]!, [targets[st]!, targets[st]!] as [number, number]]] : []))),
    [targets],
  );
  const activePreset = presetOf(targets);

  const totalCount = totalCardsIn(draftCards);

  const handleAutoFill = () => {
    if (!commander || !isEngineStep(step)) return;
    haptic('success');
    if (step === 'lands') {
      const targetLands = stepRead?.target?.[0] ?? 37;
      setDraftCards((prev) => {
        let next = prev;
        let currentLands = next.reduce((n, c) => n + (isLand(cardOf(c.name)?.type) ? c.qty : 0), 0);
        // Pick top owned nonbasic lands first, then top up remaining slots evenly with basics
        if (stepRead) {
          const ownedNonbasics = stepRead.picks.filter(
            (p) => !p.blocked && !BASICS.has(norm(p.name)) && !next.some((d) => norm(d.name) === norm(p.name))
          );
          for (const land of ownedNonbasics) {
            if (currentLands >= targetLands || totalCardsIn(next) >= 100) break;
            next = adjustDeckCard(next, land.name, 1);
            currentLands++;
          }
        }
        return autoFillBasics(next, cardOf, identity, targetLands, 100);
      });
      return;
    }
    const targetMin = stepRead?.target?.[0] ?? (step === 'rest' ? 99 : 8);
    const need =
      step === 'rest'
        ? Math.max(0, 100 - totalCount)
        : Math.max(0, Math.min(targetMin - (stepRead?.have ?? 0), 100 - totalCount));
    if (need <= 0 || !stepRead) return;

    const toAdd = stepRead.picks
      .filter((p) => !p.blocked && !draftCards.some((d) => norm(d.name) === norm(p.name)))
      .slice(0, need);

    if (toAdd.length === 0) return;
    setDraftCards((prev) => {
      let next = prev;
      for (const p of toAdd) {
        if (totalCardsIn(next) >= 100) break;
        next = adjustDeckCard(next, p.name, 1);
      }
      return next;
    });
  };

  const handleAutoBuild100 = () => {
    if (!commander) return;
    haptic('success');
    let next = [...draftCards];
    const order = ['lands', 'ramp', 'draw', 'removal', 'wipes', 'plan', 'rest'] as const;
    for (const st of order) {
      if (totalCardsIn(next) >= 100) break;
      const raw = stepPicks(
        st,
        candidates,
        { deck: next, cardOf, commander: commander.name, partner: editing?.partner, bracket, aggression },
        { n: st === 'rest' ? 80 : 40, identity }
      );
      const picks = filterByMaxPrice(raw.picks, (n) => cardByKey.get(norm(n)), maxPriceCad);
      const target = effectiveTarget(st, raw.target, targets);
      if (st === 'lands') {
        const targetLands = target?.[0] ?? 37;
        let currentLands = next.reduce((n, c) => n + (isLand(cardOf(c.name)?.type) ? c.qty : 0), 0);
        for (const p of picks) {
          if (currentLands >= targetLands || totalCardsIn(next) >= 100) break;
          if (p.blocked || BASICS.has(norm(p.name)) || next.some((d) => norm(d.name) === norm(p.name))) continue;
          next = adjustDeckCard(next, p.name, 1);
          currentLands++;
        }
        next = autoFillBasics(next, cardOf, identity, targetLands, 100);
        continue;
      }
      const targetMin = target?.[0] ?? (st === 'rest' ? 99 : 8);
      const need =
        st === 'rest'
          ? Math.max(0, 100 - totalCardsIn(next))
          : Math.max(0, Math.min(targetMin - raw.have, 100 - totalCardsIn(next)));
      if (need <= 0) continue;
      const toAdd = picks.filter((p) => !p.blocked && !next.some((d) => norm(d.name) === norm(p.name))).slice(0, need);
      for (const p of toAdd) {
        if (totalCardsIn(next) >= 100) break;
        next = adjustDeckCard(next, p.name, 1);
      }
    }
    setDraftCards(next);
    setStep('review');
    onToast?.({ text: `Auto-built ${totalCardsIn(next)}/100 cards from your binder.` });
  };

  const stats = useMemo(() => {
    if (!commander) return null;
    return deckStats(draftCards, cardOf, commander.name);
  }, [cardOf, commander, draftCards]);

  const bracketInfo = useMemo(() => {
    return bracketOf(
      draftCards.map((c) => ({ name: c.name, card: cardOf(c.name) })),
      null
    );
  }, [cardOf, draftCards]);

  const ownedSummary = useMemo(() => {
    return summarize(
      draftCards.map((c) => c.name),
      mine
    );
  }, [draftCards, mine]);

  const clearDraft = () => {
    try {
      localStorage.removeItem(draftKeyFor(profile));
    } catch {}
  };

  /** Saves the build. A reopened deck gets its list back in place (after a HISTORY checkpoint, so the version before
   *  Guided can be put back); `asNew` (or a deck deleted meanwhile) saves a new deck instead, leaving the old one alone. */
  const saveDeck = async (asNew = false) => {
    if (!commander || saving) return;
    setSaving(true);
    try {
      const saved = editing && !asNew ? await db.decks.get(editing.id) : undefined;
      if (saved?.id !== undefined && saved.profile === profile) {
        const wantedName = deckName.trim() || saved.name;
        const name = wantedName === saved.name ? saved.name : await freeDeckName(profile, wantedName, saved.id);
        saveDeckSnapshot(saved, 'Before Guided edit');
        await db.decks.update(saved.id, {
          name,
          cards: deckCardsFromDraft(draftCards, commander.name, editing!.listHasCommander),
          updated: Date.now(),
        });
        clearDraft();
        setEditing(null);
        haptic('success');
        onToast?.({ text: `Saved changes to "${name}" (${totalCount} cards). The version before is in HISTORY.` });
        openDeck(name);
        return;
      }
      if (editing && !asNew) onToast?.({ text: `"${editing.name}" is no longer in My Decks: saving this build as a new deck.` });
      const wanted = deckName.trim() || `${commander.name} (Guided)`;
      const name = await freeDeckName(profile, wanted);
      const deck: Deck = {
        profile,
        name,
        commander: commander.name,
        cards: draftCards,
        updated: Date.now(),
        source: 'guided',
        ...(editing?.partner ? { partner: editing.partner } : {}),
      };
      await db.decks.add(deck);
      clearDraft();
      setEditing(null);
      haptic('success');
      onToast?.({ text: `Saved "${name}" (${totalCount} cards).` });
      openDeck(name);
    } finally {
      setSaving(false);
    }
  };

  const copyList = async () => {
    if (!commander) return;
    const text = deckText({
      profile,
      name: deckName.trim() || commander.name,
      commander: commander.name,
      cards: draftCards,
      updated: Date.now(),
    });
    try {
      await navigator.clipboard.writeText(text);
      haptic('select');
      onToast?.({ text: 'Copied decklist to clipboard.' });
    } catch {
      onToast?.({ text: 'Clipboard unavailable in this browser context.' });
    }
  };

  const classicPiles = useMemo(() => {
    return groupForTabletop(draftCards, cardOf, groupBy, commander?.name, editing?.partner, 'primary', pileTargets, moves);
  }, [cardOf, commander, draftCards, editing?.partner, groupBy, moves, pileTargets]);

  return (
    <section className={s.shell} aria-label="Guided deckbuilder">
      {/* Top Bar */}
      <header className={s.topBar}>
        <div className={s.topTitleGroup}>
          <span className={s.eyebrow}>Guided Deckbuilder · {binderName}</span>
          <div className={s.deckHeadline}>
            <span>{commander ? commander.name : 'Choose a Commander'}</span>
            <span className={`${s.counterBadge} ${totalCount === 100 ? s.counterOk : ''}`}>
              {totalCount} / 100 CARDS
            </span>
            {commander && (
              <span className={s.counterBadge}>
                {ownedSummary.owned}/{ownedSummary.total} OWNED ({ownedSummary.pct}%)
              </span>
            )}
          </div>
        </div>

        <div className={s.topControls}>
          {commander && totalCount < 100 && (
            <button type="button" className={`${s.btn} ${s.btnHazard}`} onClick={handleAutoBuild100} title="Auto-fill all remaining steps from your binder up to 100 cards">
              Auto-build 100
            </button>
          )}
          {(commander || draftCards.length > 0) && (
            <button type="button" className={s.btn} onClick={resetDraft} title="Clear current guided draft">
              Reset Draft
            </button>
          )}
          <div className={s.seg} role="group" aria-label="Deck workspace view">
            <button
              type="button"
              className={s.segBtn}
              aria-pressed={viewMode === 'tabletop'}
              onClick={() => setViewMode('tabletop')}
            >
              Tabletop
            </button>
            <button
              type="button"
              className={s.segBtn}
              aria-pressed={viewMode === 'classic'}
              onClick={() => setViewMode('classic')}
            >
              Classic
            </button>
          </div>
        </div>
      </header>

      {/* Plan phase 4: say plainly which saved deck this is and what saving does to it. */}
      {editing && (
        <p className={s.editingStrip} role="status" data-testid="guided-editing">
          <span className={s.editingTag}>Building a saved deck</span>
          <strong className={s.editingName}>{editing.name}</strong>
          <span className={s.editingNote}>Changes stay here until you save. Saving updates this deck; the version before goes to HISTORY.</span>
        </p>
      )}

      {/* The journey (Nov 27): EXPLORE takes the commander's colours to the tag graph; TUNE saves this build as a deck
          and opens it in the Forge (the same save as REVIEW & SAVE). */}
      <JourneyBar
        current="start"
        blocked={commander ? {} : { tune: 'Pick a commander first: TUNE opens your saved deck in the Forge' }}
        onPick={(step) => {
          if (step === 'explore') {
            sendToExplore({ colours: exploreColours(commander?.ci) });
            openDiscoverSub('tags');
          } else if (step === 'tune') void saveDeck();
        }}
      />

      {/* 9-Step Stepper */}
      <nav className={s.stepper} aria-label="Guided build steps">
        {WIZARD_STEPS.map((st, idx) => {
          const disabled = st !== 'commander' && !commander;
          return (
            <button
              key={st}
              type="button"
              disabled={disabled}
              className={`${s.stepBtn} ${step === st ? s.stepBtnActive : ''}`}
              aria-current={step === st ? 'step' : undefined}
              onClick={() => setStep(st)}
            >
              <span className={s.stepNum}>{idx + 1}</span>
              <span>{WIZARD_STEP_LABEL[st]}</span>
            </button>
          );
        })}
      </nav>

      {/* Split-Pane Workspace */}
      <div className={s.workspace}>
        {/* Left: Tabletop / Classic Deck Canvas */}
        <div className={s.pane}>
          {!commander ? (
            <div>
              <h3 style={{ margin: '0 0 8px' }}>Workspace Canvas</h3>
              <p className={s.mutedNote}>
                Pick a commander on the right (or start from up to {MAX_SEED_CARDS} owned cards) to
                populate the tabletop piles, category targets, and land steppers.
              </p>
            </div>
          ) : viewMode === 'tabletop' ? (
            <TabletopView
              cards={draftCards}
              commander={commander.name}
              partner={editing?.partner}
              identity={identity}
              groupBy={groupBy}
              onGroupBy={setGroupBy}
              cardOf={cardOf}
              onAdjustCard={adjustCard}
              pileTargets={pileTargets}
              moves={moves}
              onMoveCard={moveCard}
            />
          ) : (
            <div className={s.classicGroups}>
              {classicPiles.map((pile) => (
                <div key={pile.id} className={s.pile}>
                  <header className={s.pileHead}>
                    <span>{pile.label}</span>
                    <span>
                      {pile.count}
                      {pile.target ? ` / ${pile.target[0] === pile.target[1] ? pile.target[0] : `${pile.target[0]}–${pile.target[1]}`}` : ''}
                    </span>
                  </header>
                  {pile.cards.length === 0 ? (
                    <p className={s.mutedNote}>None yet</p>
                  ) : (
                    pile.cards.map((entry) => {
                      const isLead = (commander && norm(entry.name) === commander.key) || (editing?.partner && norm(entry.name) === norm(editing.partner));
                      return (
                        <div key={entry.name} className={s.pickRow}>
                          <span className={s.pickName}>
                            {entry.qty}x {entry.name}
                          </span>
                          {!isLead && (
                            <button
                              type="button"
                              className={s.miniBtn}
                              aria-label={`Remove one ${entry.name}`}
                              onClick={() => adjustCard(entry.name, -1)}
                            >
                              -
                            </button>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Right: Sticky Guided Stepper Pane */}
        <aside className={`${s.pane} ${s.stickyRail}`} aria-label="Current step suggestions">
          <div>
            <span className={s.eyebrow}>
              Step {WIZARD_STEPS.indexOf(step) + 1} of {WIZARD_STEPS.length} · {WIZARD_STEP_LABEL[step]}
            </span>
            <p className={s.mutedNote}>{WIZARD_STEP_HINTS[step]}</p>
          </div>

          {step === 'commander' && (
            <>
              <div className={s.seg} role="group" aria-label="Commander start mode">
                <button
                  type="button"
                  className={s.segBtn}
                  aria-pressed={startMode === 'commander'}
                  onClick={() => setStartMode('commander')}
                >
                  Start with Commander
                </button>
                <button
                  type="button"
                  className={s.segBtn}
                  aria-pressed={startMode === 'cards'}
                  onClick={() => setStartMode('cards')}
                >
                  Start with Cards ({seedCards.length}/{MAX_SEED_CARDS})
                </button>
              </div>

              <input
                type="search"
                className={s.input}
                aria-label={startMode === 'cards' ? 'Filter seed cards or commanders' : 'Search commanders'}
                placeholder={
                  startMode === 'cards'
                    ? 'Search cards in binder to seed...'
                    : 'Search legal commanders...'
                }
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />

              {startMode === 'cards' && (
                <>
                  {seedCards.length > 0 && (
                    <div className={s.seedChips} aria-label="Selected seed cards">
                      {seedCards.map((c) => (
                        <span key={c.key} className={s.chip}>
                          {c.name}
                          <button
                            type="button"
                            className={s.chipRemove}
                            aria-label={`Remove seed ${c.name}`}
                            onClick={() => toggleSeedCard(c)}
                          >
                            ×
                          </button>
                        </span>
                      ))}
                    </div>
                  )}

                  <div>
                    <span className={s.dialLabel}>Pick seed cards (optional)</span>
                    <div className={s.pickList} style={{ maxHeight: 190, marginTop: 6 }}>
                      {seedSuggestions.length === 0 ? (
                        <p className={s.mutedNote}>
                          No cards loaded in this binder yet. Import cards in Collection first.
                        </p>
                      ) : (
                        seedSuggestions.map((card) => (
                          <div key={card.key} className={s.pickRow}>
                            <div className={s.pickMain}>
                              <span className={s.pickName}>{card.name}</span>
                              <span className={s.pickMeta}>
                                <span>{card.type}</span>
                                <span>{card.ci?.length ? card.ci.join('') : 'C'}</span>
                              </span>
                            </div>
                            <button type="button" className={s.btn} onClick={() => toggleSeedCard(card)}>
                              Seed
                            </button>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                </>
              )}

              <div>
                <span className={s.dialLabel}>
                  Matching Commanders ({commanderMatches.length})
                </span>
                <div className={s.pickList} style={{ marginTop: 6 }}>
                  {commanderMatches.length === 0 ? (
                    <p className={s.mutedNote}>
                      No matching commanders found in {binderName}. Adjust seed cards or import a commander.
                    </p>
                  ) : (
                    commanderMatches.slice(0, 40).map((m) => (
                      <div key={m.card.key} className={s.pickRow}>
                        {m.card.img && <img src={m.card.img} alt={m.card.name} className={s.pickArt} loading="lazy" />}
                        <div className={s.pickMain}>
                          <span className={s.pickName}>{m.card.name}</span>
                          <span className={s.pickMeta}>
                            <span>{m.card.ci?.length ? m.card.ci.join('') : 'Colorless'}</span>
                            {startMode === 'cards' && m.totalSeeds > 0 && (
                              <span>
                                Fits {m.matchedSeeds}/{m.totalSeeds} seeds
                              </span>
                            )}
                          </span>
                        </div>
                        <button
                          type="button"
                          className={`${s.btn} ${s.btnPrimary}`}
                          onClick={() => selectCommander(m.card)}
                        >
                          Choose
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </>
          )}

          {isEngineStep(step) && commander && stepRead && (
            <>
              {/* Bracket, Dial, and CAD Cap Controls */}
              <div className={s.dialBar}>
                <div className={s.dialGroup}>
                  <span className={s.dialLabel}>Bracket</span>
                  <div className={s.seg} role="group" aria-label="Target bracket">
                    {BRACKET_OPTIONS.map((b) => (
                      <button
                        key={b}
                        type="button"
                        className={s.segBtn}
                        aria-pressed={bracket === b}
                        onClick={() => setBracket(b)}
                      >
                        B{b}
                      </button>
                    ))}
                  </div>
                </div>

                <div className={s.dialGroup}>
                  <span className={s.dialLabel}>Dial</span>
                  <div className={s.seg} role="group" aria-label="Aggression dial">
                    {(['patient', 'hungry', 'lethal'] as const).map((a) => (
                      <button
                        key={a}
                        type="button"
                        className={s.segBtn}
                        aria-pressed={aggression === a}
                        onClick={() => setAggression(a)}
                      >
                        {AGGRESSION[a].label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className={s.dialGroup}>
                  <span className={s.dialLabel}>Max Card</span>
                  <div className={s.seg} role="group" aria-label="Maximum per-card CAD price">
                    {PRICE_CAPS.map((cap) => (
                      <button
                        key={cap.label}
                        type="button"
                        className={s.segBtn}
                        aria-pressed={maxPriceCad === cap.value}
                        onClick={() => setMaxPriceCad(cap.value)}
                      >
                        {cap.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Plan phase 3: your own counts. A preset fills a few; the rest stay on the bracket + dial. */}
                <div className={s.dialGroup}>
                  <span className={s.dialLabel}>Targets</span>
                  <div className={s.seg} role="group" aria-label="Target presets">
                    {TARGET_PRESETS.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        className={s.segBtn}
                        aria-pressed={activePreset === p.id}
                        title={p.note}
                        onClick={() => (haptic('select'), setTargets({ ...p.targets }))}
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
              <p className={s.mutedNote} data-testid="target-note">
                {activePreset === 'custom'
                  ? 'Targets: your own counts. Steps you did not change follow your bracket and dial.'
                  : `Targets: ${TARGET_PRESETS.find((p) => p.id === activePreset)!.note}.`}{' '}
                Your targets change the counts and where Auto-fill stops, never which cards are suggested.
              </p>
              {slotsAsked > 100 && (
                <p className={s.targetWarn} role="status">
                  Your targets ask for {slotsAsked} slots and a deck has 100. Lower one, or Auto-fill stops at 100.
                </p>
              )}

              <div className={s.actionsRow} style={{ justifyContent: 'space-between' }}>
                {isTargetStep(step) ? (
                  <div className={s.targetRow} role="group" aria-label={`${WIZARD_STEP_LABEL[step]} target`}>
                    <span className={s.counterBadge}>Have: {stepRead.have}</span>
                    <span className={s.dialLabel}>Target</span>
                    <button
                      type="button"
                      className={s.targetBtn}
                      aria-label={`Lower ${WIZARD_STEP_LABEL[step]} target`}
                      disabled={(stepRead.target?.[0] ?? 0) <= TARGET_LIMITS[step][0]}
                      onClick={() => (haptic('tap'), setTargets((t) => withTarget(t, step, (stepRead.target?.[0] ?? 0) - 1)))}
                    >
                      −
                    </button>
                    <output className={s.targetValue} aria-live="polite" data-testid="step-target">
                      {targets[step] ?? (stepRead.target ? `${stepRead.target[0]}–${stepRead.target[1]}` : '–')}
                    </output>
                    <button
                      type="button"
                      className={s.targetBtn}
                      aria-label={`Raise ${WIZARD_STEP_LABEL[step]} target`}
                      disabled={(stepRead.target?.[0] ?? 0) >= TARGET_LIMITS[step][1]}
                      onClick={() => (haptic('tap'), setTargets((t) => withTarget(t, step, (stepRead.target?.[0] ?? 0) + 1)))}
                    >
                      +
                    </button>
                    <span className={s.targetSource}>
                      {targets[step] !== undefined ? 'Yours' : 'Bracket + dial'}
                    </span>
                    {targets[step] !== undefined && stepRead.brainTarget && (
                      <button type="button" className={s.targetReset} onClick={() => (haptic('tap'), setTargets((t) => withTarget(t, step, undefined)))}>
                        Back to {stepRead.brainTarget[0]}–{stepRead.brainTarget[1]}
                      </button>
                    )}
                  </div>
                ) : (
                  <span className={s.counterBadge}>
                    Have: {stepRead.have}
                    {stepRead.target ? ` · Target: ${stepRead.target[0]}–${stepRead.target[1]}` : ''}
                  </span>
                )}
                <button
                  type="button"
                  className={`${s.btn} ${s.btnHazard}`}
                  onClick={handleAutoFill}
                >
                  Auto-fill to Target
                </button>
              </div>

              <div className={s.pickList} data-testid="pick-list">
                {stepRead.picks.length === 0 ? (
                  <p className={s.mutedNote}>
                    No unpicked {WIZARD_STEP_LABEL[step].toLowerCase()} suggestions left in this
                    price cap / identity. Use Auto-fill or advance to the next step.
                  </p>
                ) : (
                  stepRead.picks.map((pick) => {
                    const meta = cardByKey.get(norm(pick.name));
                    const priceCad = toCad(meta?.usd);
                    const why = pick.parts[0]?.label;
                    const inDeck = draftCards.some((d) => norm(d.name) === norm(pick.name));
                    return (
                      <div key={pick.name} className={s.pickRow}>
                        {meta?.img && <img src={meta.img} alt={pick.name} className={s.pickArt} loading="lazy" />}
                        <div className={s.pickMain}>
                          <span className={s.pickName}>{pick.name}</span>
                          <span className={s.pickMeta}>
                            <span>{meta?.type ?? ''}</span>
                            {priceCad != null && <span>≈{cad(priceCad)}</span>}
                            {pick.blocked && (
                              <span className={s.blockedTag}>{pick.blocked}</span>
                            )}
                          </span>
                          {why && <span className={s.pickWhy}>{why}</span>}
                        </div>
                        <button
                          type="button"
                          className={`${s.btn} ${inDeck ? '' : s.btnPrimary}`}
                          disabled={inDeck || totalCount >= 100 || !!pick.blocked}
                          onClick={() => adjustCard(pick.name, 1)}
                        >
                          {inDeck ? 'Added' : 'Add'}
                        </button>
                      </div>
                    );
                  })
                )}
              </div>

              <div className={s.actionsRow} style={{ justifyContent: 'space-between' }}>
                <button
                  type="button"
                  className={s.btn}
                  onClick={() => {
                    const i = WIZARD_STEPS.indexOf(step);
                    if (i > 0) setStep(WIZARD_STEPS[i - 1]);
                  }}
                >
                  Back
                </button>
                <button
                  type="button"
                  className={`${s.btn} ${s.btnPrimary}`}
                  onClick={() => {
                    const i = WIZARD_STEPS.indexOf(step);
                    if (i < WIZARD_STEPS.length - 1) setStep(WIZARD_STEPS[i + 1]);
                  }}
                >
                  Next Step
                </button>
              </div>
            </>
          )}

          {step === 'review' && commander && stats && (
            <>
              <div className={s.reviewStats}>
                <div className={s.statTile}>
                  <div className={s.statValue}>{totalCount}/100</div>
                  <div className={s.statLabel}>Total Cards</div>
                </div>
                <div className={s.statTile}>
                  <div className={s.statValue}>{stats.lands}</div>
                  <div className={s.statLabel}>Lands</div>
                </div>
                <div className={s.statTile}>
                  <div className={s.statValue}>{stats.avgMv.toFixed(2)}</div>
                  <div className={s.statLabel}>Avg MV</div>
                </div>
                <div className={s.statTile}>
                  <div className={s.statValue}>B{bracketInfo.bracket || bracket}</div>
                  <div className={s.statLabel}>Detected Bracket</div>
                </div>
              </div>

              <label className={s.dialLabel} htmlFor="guided-deck-name">
                Deck Name
              </label>
              <input
                id="guided-deck-name"
                type="text"
                className={s.input}
                value={deckName}
                onChange={(e) => setDeckName(e.target.value)}
                placeholder={`${commander.name} (Guided)`}
              />

              <div className={s.actionsRow}>
                <button
                  type="button"
                  className={`${s.btn} ${s.btnPrimary}`}
                  disabled={saving}
                  onClick={() => void saveDeck()}
                >
                  {saving ? 'Saving...' : editing ? 'Save changes to deck' : 'Save to My Decks'}
                </button>
                {editing && (
                  <button type="button" className={s.btn} disabled={saving} onClick={() => void saveDeck(true)}>
                    Save as new deck
                  </button>
                )}
                <button type="button" className={s.btn} onClick={() => void copyList()}>
                  Copy Decklist
                </button>
              </div>
            </>
          )}
        </aside>
      </div>
    </section>
  );
}
