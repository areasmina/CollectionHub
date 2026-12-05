import { useLiveQuery } from 'dexie-react-hooks';
import { onStackClickCapture } from '../../lib/stackLift';
import { useGroupOrder, useStackLayout } from '../shared/groupDrag';
import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { binderCandidates } from '../../brain/candidates';
import { inUseChip } from '../../brain/chips';
import { offIdentity } from '../../brain/identity';
import { pinCard, recordTaste } from '../../brain/store';
import { commanderThemes } from '../../brain/themes';
import { bracketFit, deckRules, readiness } from '../../brain/validate';
import { AGGRESSION, killCheck } from '../../brain/win';
import { allocate } from '../../lib/allocation';
import { onlyOk, ONLYS, shows, sortBy, SHOWS, SORTS, type Only, type Show, type SortKey } from '../../lib/arrange';
import { canPair, commanderSlug, pairIdentity } from '../../lib/commander';
import { BASICS, statusOf, summarize } from '../../lib/compare';
import { notOffered } from '../../lib/collsearch';
import { takenBy, type shortfalls } from '../../lib/copies';
import { db, type Card, type Cheap, type Deck, type DeckCard } from '../../lib/db';
import { deckColour } from '../../lib/deckcolor';
import { addToDeck, formatRecord, recordDeckResult, removeFromDeck, replaceInDeck } from '../../lib/deckedit';
import { optimizeBasicLands } from '../../lib/optimizeBasics';
import { DeckMaybeboard } from './DeckMaybeboard';
import { KeybindsModal } from './KeybindsModal';
import { DeckSettingsModal } from './DeckSettingsModal';
import { DeckPackagesModal } from './DeckPackagesModal';
import { deckShareOf } from '../../lib/deckshare';
import { analysis, bracketOf, deckStats, GROUPS, groupOf, isLand, refShapeOf, roleOf, type RefShape } from '../../lib/deckstats';
import { BRACKETS, pagePath, showPage, type CardFilter, type EdhPage } from '../../lib/edhrec';
import { haptic } from '../../lib/haptics';
import { norm, slug } from '../../lib/names';
import { canLeave, openDiscoverSub, openGuidedWithDeck, openTagInNavigator, setBack } from '../../lib/nav';
import { exploreColours, journeyOn, nextTips, sendToExplore } from '../../lib/journey';
import { JourneyBar } from '../journey/JourneyBar';
import { NextTips } from '../journey/NextTips';
import { addCounts, calculateDeckOwnership } from '../../lib/ownership';
import { noPins, pinOf } from '../../lib/pins';
import { cad, fetchedNote, PRICE_METHOD, toCad } from '../../lib/prices';
import { cardsByIds, cheapest, gameChangers, peekMemCards, peekMemCheap, resolveRows, warmMemCards, warmMemCheap, withCheapest } from '../../lib/scryfall';
import { searchByText } from '../../lib/search';
import { rankSubs, recInfoOf, type SubCard } from '../../lib/subs';
import { CardMenu } from '../shared/CardMenu';
import { BuyList, ForgeCube, ForgeTop, useForgeMode } from '../forge/ForgeTop';
import { ForgeMeters } from '../forge/ForgeMeters';
import { ForgeSuggest, useDeckDrop } from '../forge/ForgeSuggest';
import { JumpRail, jumpId } from '../shared/JumpRail';
import { CardLine, CardTile, useMenuPress } from '../shared/CardItems';
import { CmdrCard } from '../shared/CardPreview';
import { DeckLight, OutsideLinks, priced as atFinish, priceSum, useBinder, useStored, VIEW_KEY, type Shared } from '../shared/helpers';
import { ShortAlert } from '../shared/ShortAlert';
import { SwapNote, type SwapOption } from '../shared/SwapNote';
import { ReadyTiles } from '../shared/Verdict';
import { heroRoom, Pips, Ransom } from '../shared/zine';
import { DeckMenu, type MenuAt } from './DeckMenu';
import { DeckToolsButton, type DeckTool } from './DeckToolsSheet';
import { BracketStat, GROUPINGS, PickCommander, type Grouping } from './DeckMetaParts';
import { DeckBar } from '../shared/DeckBar';
import { DeckPanel } from './DeckPanel';
import { HistoryDrawer } from './HistoryDrawer';
import { withDeckArt } from '../../lib/deckart';
import { useForgePanes } from '../forge/useForgePanes';
import { usePinnedSuggestions } from '../forge/usePinnedSuggestions';

const HandSheet = lazy(() => import('../hand/HandSheet').then((m) => ({ default: m.HandSheet })));
const RuleZeroModal = lazy(() => import('../rulezero/RuleZeroModal').then((m) => ({ default: m.RuleZeroModal })));
const BalanceSheet = lazy(() => import('../balance/BalanceSheet').then((m) => ({ default: m.BalanceSheet })));

export function DeckView({
  deck,
  s,
  onBack,
  onOpen,
  short,
}: {
  deck: Deck;
  s: Shared;
  onBack: () => void;
  onOpen: (id: number) => void;
  short: ReturnType<typeof shortfalls>;
}) {
  const [historyOpen, setHistoryOpen] = useState(false);
  const [keybindsOpen, setKeybindsOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [packagesOpen, setPackagesOpen] = useState(false);
  const [mvFilter, setMvFilter] = useState<number | null>(null);
  const [selected, setSelected] = useState<Set<string>>(() => new Set());
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === '?' && !e.ctrlKey && !e.metaKey) {
        e.preventDefault();
        setKeybindsOpen((o) => !o);
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a') {
        e.preventDefault();
        setSelected(new Set(deck.cards.filter((c) => c.name !== deck.commander).map((c) => c.name)));
      } else if (e.key === 'Escape' && selected.size > 0) {
        setSelected(new Set());
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [deck.cards, deck.commander, selected.size]);
  const siblings = useLiveQuery(() => db.decks.where('profile').equals(s.profile).toArray(), [s.profile]) ?? [deck];
  const sum = { ...summarize(deck.cards.map((c) => c.name), s.mine, s.other), ...deckShareOf(siblings, deck.id, s.mine) };
  const takenOthers = takenBy(siblings.filter((d) => d.id !== deck.id), s.mine);
  const ownDetails = calculateDeckOwnership(deck.cards, s.mine, addCounts(s.mine, s.other));
  useEffect(() => {
    setBack(onBack);
    return () => void setBack(null);
  }, [deck.id]);
  const deckKeys = deck.cards.map((c) => norm(c.name));
  const deckSig = `${deck.id ?? 0}:${deck.updated}:${deck.cards.length}`;
  const cardsRaw = useLiveQuery(
    async () => {
      const rows = (await db.cards.where('key').anyOf(deckKeys).toArray()).sort((a, b) => (a.at ?? 0) - (b.at ?? 0));
      warmMemCards(rows);
      return new Map(rows.map((c) => [c.key, c]));
    },
    [deckSig],
  );
  const byKey = cardsRaw ?? peekMemCards(deckKeys);
  const cheapRaw = useLiveQuery(async () => {
    const rows = (await db.cheap.bulkGet(deckKeys)).filter((c): c is Cheap => !!c);
    warmMemCheap(rows);
    return new Map(rows.map((c) => [c.key, c]));
  }, [deckSig]);
  const cheap = cheapRaw ?? peekMemCheap(deckKeys);
  // This deck's own commander art (deck menu → CHANGE ART) shows on the hero and in the card grid; prices are untouched.
  const cardOf = (name: string) => withDeckArt(withCheapest(byKey.get(norm(name)), cheap), deck);
  const [gc, setGc] = useState<Set<string> | null | undefined>(undefined);
  const checkedRef = useRef<number | string>('');
  useEffect(() => {
    gameChangers().then(setGc);
  }, [deck.id]);
  useEffect(() => {
    if (cardsRaw === undefined || cheapRaw === undefined) return;
    const missingCards = deck.cards.filter((c) => !cardsRaw.has(norm(c.name)));
    const staleCheap = deck.cards.filter((c) => !cheapRaw.has(norm(c.name))).map((c) => c.name);
    const runKey = `${deck.id}:${deck.cards.length}`;
    if (checkedRef.current === runKey && missingCards.length === 0) return;
    checkedRef.current = runKey;
    if (missingCards.length) {
      resolveRows(missingCards.map((c) => ({ name: c.name, qty: c.qty })), () => {})
        .then(() => cheapest(deck.cards.map((c) => c.name)))
        .catch(() => {});
    } else if (staleCheap.length) {
      cheapest(staleCheap).catch(() => {});
    }
  }, [deck.id, cardsRaw, cheapRaw]); // eslint-disable-line react-hooks/exhaustive-deps
  const [view, setView] = useStored<'grid' | 'stacks' | 'list' | 'compact'>(VIEW_KEY, 'stacks', ['grid', 'stacks', 'list', 'compact']);
  const [zoom, setZoom] = useStored<'s' | 'm' | 'l'>('ch:cmdrzoom', 'm', ['s', 'm', 'l']);
  const [openSearch, setOpenSearch] = useState(0);
  const [mineQ, setMineQ] = useState('');
  const [grouping, setGrouping] = useStored<Grouping>('ch:dgroup', 'type', GROUPINGS.map(([v]) => v));
  const [sort, setSort] = useStored<SortKey>('ch:dsort', 'mv', SORTS.map(([v]) => v));
  const [q, setQ] = useState('');
  const [show, setShow] = useStored<Show>('ch:dshow', 'all', SHOWS.map(([v]) => v));
  const [only, setOnly] = useState<Only>('all');
  const [swapHint, setSwapHint] = useStored<'show' | 'done'>('ch:swaphint', 'show', ['show', 'done']);
  const cardFor = (c: DeckCard) => (c.foil ? atFinish(cardOf(c.name), true) : cardOf(c.name));
  const missingCost = priceSum(deck.cards.filter((c) => statusOf(c.name, s.mine) !== 'owned').map((c) => ({ card: cardFor(c), qty: c.qty })));
  const deckCost = priceSum(deck.cards.map((c) => ({ card: cardFor(c), qty: c.qty })));
  const buyItems = deck.cards.filter((c) => statusOf(c.name, s.mine) !== 'owned').map((c) => ({ name: c.name, qty: c.qty, cad: toCad(cardFor(c)?.usd) }));
  const cubeRef = useRef<HTMLDivElement>(null);
  const [menu, setMenu] = useState<{ card: DeckCard; x: number; y: number } | null>(null);
  const [deckMenu, setDeckMenu] = useState<MenuAt | null>(null);
  const [handOpen, setHandOpen] = useState(false);
  const [ruleZeroOpen, setRuleZeroOpen] = useState(false);
  const [balanceOpen, setBalanceOpen] = useState(false);
  const [compactHero, setCompactHero] = useState(() => {
    try {
      return localStorage.getItem('ch:forge:compact_hero') === 'true';
    } catch {
      return false;
    }
  });
  const toggleCompactHero = () => {
    setCompactHero((v) => {
      try {
        localStorage.setItem('ch:forge:compact_hero', String(!v));
      } catch {}
      return !v;
    });
  };
  const narrow = typeof matchMedia === 'function' && matchMedia('(max-width: 700px)').matches;
  // phones keep the deck's tools in the bar's ⋮ instead of a row of their own (Nov 27)
  const [phone, setPhone] = useState(narrow);
  useEffect(() => {
    if (typeof matchMedia !== 'function') return;
    const mq = matchMedia('(max-width: 700px)');
    const on = () => setPhone(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  const heroPress = useMenuPress((x, y) => setDeckMenu({ x, y }));
  const [toast, setToastNow] = useState<{ text: string; undo?: () => unknown } | null>(null);
  const [last, setLast] = useState<{ text: string; run: () => void } | null>(null);
  const setToast = (t: { text: string; undo?: () => unknown } | null) => {
    setToastNow(t);
    if (t?.undo) setLast({ text: t.text, run: () => (t.undo!(), setLast(null), setToastNow(null)) });
  };
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToastNow(null), 5000);
    return () => clearTimeout(t);
  }, [toast]);
  useForgeMode(true);
  const { anExpanded, toggleAn, sugExpanded, toggleSug } = useForgePanes();
  const pricesIn = byKey.size > 0;
  const st = deckStats(deck.cards, cardOf, deck.commander);
  const hydrating = deck.cards.length > 0 && ((cardsRaw === undefined && byKey.size === 0) || (st.total > 0 && st.unknown >= st.total));
  const call = bracketOf(deck.cards.map((c) => ({ name: c.name, card: cardOf(c.name) })), gc ?? null);
  const cmdr = withDeckArt(deck.commander ? byKey.get(norm(deck.commander)) : undefined, deck);
  const partner = deck.partner ? byKey.get(norm(deck.partner)) : undefined;
  const ci = cmdr ? pairIdentity(cmdr.ci, partner?.ci) : [...new Set(deck.cards.flatMap((c) => byKey.get(norm(c.name))?.ci ?? []))];
  const cmdrSlug = deck.commander ? commanderSlug(deck.commander, deck.partner) : '';
  const prof = useLiveQuery(() => db.profiles.get(s.profile), [s.profile]);
  const aim = Number(BRACKETS.find(([v]) => v === deck.source)?.[2]) || 4;
  const aggression = (({ upgraded: 'patient', optimized: 'hungry', cedh: 'lethal' }) as Record<string, 'patient' | 'hungry' | 'lethal'>)[deck.source ?? ''] ?? prof?.brain?.aggression ?? 'hungry';
  const ready = readiness({ deck: deck.cards, cardOf, commander: deck.commander, partner: deck.partner, identity: ci, bracket: aim, aggression });
  const fit = bracketFit(call, aim);
  const failedRules = hydrating ? [] : deckRules({ deck: deck.cards, cardOf, commander: deck.commander, partner: deck.partner, identity: ci, skipIdentity: !cmdr }).filter((r) => !r.ok);
  const invalidPair = !hydrating && !!(deck.commander && deck.partner && cmdr && partner && !canPair({ name: cmdr.name, card: cmdr }, { name: partner.name, card: partner }));
  const legalReason = invalidPair
    ? `${deck.commander!.split(',')[0]} & ${deck.partner!.split(',')[0]} cannot legally pair`
    : failedRules[0]?.says ?? '';
  const refBracket = deck.source === 'cedh' ? 'cedh' : call.bracket >= 4 ? (st.lands <= 30 ? 'cedh' : 'optimized') : call.bracket === 3 ? 'upgraded' : 'core';
  const [ref, setRef] = useState<RefShape | undefined>();
  useEffect(() => {
    let live = true;
    setRef(undefined);
    const label = `EDHREC's ${refBracket === 'cedh' ? 'cEDH' : `bracket ${{ core: 2, upgraded: 3, optimized: 4 }[refBracket]}`} average deck`;
    if (cmdrSlug) showPage(pagePath('average', cmdrSlug, refBracket), (p) => live && setRef(refShapeOf(p, label))).catch(() => {});
    return () => void (live = false);
  }, [cmdrSlug, refBracket]);
  const kill = killCheck(deck.cards.map((c) => ({ name: c.name, card: cardOf(c.name) })), refBracket === 'cedh' ? 5 : Math.max(call.bracket, 2));
  const banned = deck.cards.filter((c) => cardOf(c.name)?.legal === false).map((c) => c.name);
  const offColour = cmdr ? offIdentity(deck.cards.map((c) => c.name).filter((n) => n !== deck.commander && n !== deck.partner), ci, (n) => cardOf(n)?.ci) : [];
  const read = [
    ...(offColour.length ? [{ tone: 'low' as const, text: `${offColour.length} ${offColour.length === 1 ? 'card is' : 'cards are'} outside ${(deck.commander ?? '').split(' // ')[0]}'s colours: ${offColour.slice(0, 5).join(', ')}${offColour.length > 5 ? '…' : ''}. Swap ${offColour.length === 1 ? 'it' : 'them'} out before you play.` }] : []),
    ...(banned.length ? [{ tone: 'low' as const, text: `${banned.length} ${banned.length === 1 ? "card isn't" : "cards aren't"} legal in Commander: ${banned.slice(0, 5).join(', ')}${banned.length > 5 ? '…' : ''}. Swap ${banned.length === 1 ? 'it' : 'them'} out before you play.` }] : []),
    ...analysis(st, { bracket: refBracket === 'cedh' ? 5 : call.bracket, ref }),
    { tone: (kill.verdict === 'lethal' ? 'ok' : 'low') as 'ok' | 'low', text: kill.says },
  ];

  const [swapFor, setSwapFor] = useState<string | null>(null);
  const [recs, setRecs] = useState<EdhPage | null>(null);
  useEffect(() => {
    let live = true;
    setRecs(null);
    if (cmdrSlug) showPage(pagePath('commander', cmdrSlug), (p) => live && setRecs(p)).catch(() => {});
    return () => void (live = false);
  }, [cmdrSlug]);
  const pins = (deck.commander && prof?.pins?.[deck.commander]) || noPins();
  const [cf, setCf] = useState<CardFilter>({ inc: [], exc: [] });
  const filtered = usePinnedSuggestions(recs, cf, pins, pagePath('commander', cmdrSlug));
  const sugg = filtered?.page ?? recs;
  const [edhCards, setEdhCards] = useState<Map<string, Card>>(new Map());
  useEffect(() => {
    const want = (sugg?.lists ?? []).flatMap((l) => l.cards.map((c) => c.id)).filter(Boolean) as string[];
    let live = true;
    if (want.length)
      cardsByIds(want.slice(0, 400), undefined, (partial) => {
        if (live) setEdhCards((prev) => new Map([...prev, ...[...partial.values()].map((c) => [c.key, c] as const)]));
      })
        .then(async (m) => {
          if (!live) return;
          const named = new Map([...m.values()].map((c) => [c.key, c]));
          setEdhCards((prev) => new Map([...prev, ...named]));
          await cheapest([...m.values()].map((c) => c.name), (ch) => {
            if (live) setEdhCards((prev) => new Map([...prev, ...[...named].map(([k, c]) => [k, withCheapest(c, ch)!] as const)]));
          });
        })
        .catch(() => {});
    return () => void (live = false);
  }, [sugg]);
  const binder = useBinder(s.profile);
  const binderCard = new Map(binder.map((c) => [c.key, c]));
  const never = new Set(pins.out.map(norm));
  const inDeck = new Set(deck.cards.map((c) => norm(c.name)));
  const recInfo = recInfoOf(sugg?.lists ?? [], norm, (c) => binderCard.get(norm(c.name)) ?? byKey.get(norm(c.name)) ?? edhCards.get(norm(c.name)));
  const listed = [...recInfo.values()].filter((c) => statusOf(c.name, s.mine) === 'owned' && !never.has(norm(c.name)));
  const candidates = binderCandidates(listed, binder, ci, never).filter((c) => !inDeck.has(norm(c.name)));
  const unownedCandidates = [...recInfo.values()].filter((c) => statusOf(c.name, s.mine) !== 'owned' && !never.has(norm(c.name)) && !inDeck.has(norm(c.name)));
  const slotInfo = (name: string): SubCard => {
    const card = cardOf(name);
    return { ...recInfo.get(norm(name)), name, type: card?.type, cmc: card?.cmc };
  };
  const others = siblings;
  const alloc = allocate(others, s.mine);
  const deckCol = new Map(others.map((d) => [d.name, deckColour(d)]));
  const optionOf = (sub: SubCard): SwapOption => {
    const bc = binderCard.get(norm(sub.name));
    const img = bc?.img;
    const use = inUseChip(alloc, sub.name, (d) => d === deck.name);
    return { sub, img, big: img?.replace('/small/', '/normal/'), owned: s.mine.get(norm(sub.name)) ?? 0, text: bc?.text, inUse: use && { ...use, colour: deckCol.get(use.deck) } };
  };
  const forgePool = () =>
    binder.filter((b) => b.ci.every((x) => ci.includes(x)) && !inDeck.has(b.key) && !never.has(b.key)).map((b) => optionOf({ ...recInfo.get(b.key), name: b.name, type: b.type, cmc: b.cmc }));
  async function swapIn(from: string, to: string) {
    setSwapHint('done');
    if (cmdr && offIdentity([to], ci, (n) => binderCard.get(norm(n))?.ci ?? cardOf(n)?.ci).length) return;
    haptic('success');
    const key = deck.commander ?? deck.name;
    void recordTaste(s.profile, from, 'cut', key).then(() => recordTaste(s.profile, to, 'add', key));
    setSwapFor(null);
    setPlacing(null);
    setToast({ text: `Swapped ${from} for ${to}`, undo: await replaceInDeck(deck, from, to) });
    setEditedHere(true);
  }
  const [placing, setPlacing] = useState<string | null>(null);
  const forgeCands = [...recInfo.values()].filter((c) => !never.has(norm(c.name))).concat(binderCandidates([], binder, ci, never));
  const anyCard = (n: string) => withDeckArt(byKey.get(norm(n)) ?? binderCard.get(norm(n)) ?? edhCards.get(norm(n)), deck);
  const swapCtx = { deck: deck.cards, cardOf: anyCard, commander: deck.commander, partner: deck.partner, bracket: aim, aggression, taste: prof?.brain?.taste, focus: commanderThemes(cmdr, recs?.tags)[0], taken: takenOthers };
  const sugImg = (n: string) => binderCard.get(norm(n))?.img ?? edhCards.get(norm(n))?.img ?? byKey.get(norm(n))?.img;
  async function addCard(n: string) {
    if (cmdr && offIdentity([n], ci, (x: string) => anyCard(x)?.ci).length) return;
    void recordTaste(s.profile, n, 'add', deck.commander ?? deck.name);
    setPlacing(null);
    setToast({ text: `Added ${n}`, undo: await addToDeck(deck, n) });
    setEditedHere(true);
  }
  async function cutCard(n: string) {
    if (n === deck.commander || n === deck.partner) return;
    void recordTaste(s.profile, n, 'cut', deck.commander ?? deck.name);
    setToast({ text: `Cut ${n}`, undo: await removeFromDeck(deck, n) });
    setEditedHere(true);
  }
  const drop = useDeckDrop((onto, card) => onto !== deck.commander && void swapIn(onto, card), (card) => void addCard(card));

  const shortHere = short.filter((x) => x.decks.includes(deck.name));
  const owned = (n: string) => statusOf(n, s.mine) === 'owned';
  const keyOf = (c: DeckCard) => {
    const card = cardOf(c.name);
    if (grouping === 'none') return 'All cards';
    if (grouping === 'own') {
      const st = statusOf(c.name, s.mine, s.other);
      return st === 'owned' ? 'Owned' : st === 'other' ? `In ${s.otherName}` : 'Missing';
    }
    if (c.name === deck.commander || c.name === deck.partner) return 'Commander';
    if (grouping === 'type') return groupOf(card?.type);
    if (!card) return 'Other';
    if (isLand(card.type)) return 'Lands';
    if (grouping === 'role') {
      if (c.category) return c.category;
      const r = roleOf({ ...card, name: c.name });
      if (r.includes('ramp')) return 'Ramp';
      if (r.includes('draw')) return 'Card Draw';
      if (r.includes('removal')) return 'Removal';
      if (r.includes('wipes')) return 'Board Wipes';
      return 'Synergy / Other';
    }
    if (grouping === 'rarity') {
      const r = (card.rarity ?? 'common').toLowerCase();
      return r === 'mythic' ? 'Mythic' : r === 'rare' ? 'Rare' : r === 'uncommon' ? 'Uncommon' : 'Common';
    }
    if (grouping === 'price') {
      const p = Number(card.usd ?? 0);
      return p >= 20 ? 'Premium ($20+)' : p >= 5 ? 'High ($5–$20)' : p >= 1 ? 'Mid ($1–$5)' : 'Budget (< $1)';
    }
    if (grouping === 'set') {
      return (card.set ?? 'OTHER').toUpperCase();
    }
    if (grouping === 'ci') {
      const ci = card.ci ?? [];
      return ci.length ? ci.join('') : 'Colorless';
    }
    if (grouping === 'color') {
      const ci = card.ci ?? [];
      if (ci.length === 0) return 'Colorless';
      if (ci.length > 1) return 'Multicolor';
      return ({ W: 'White', U: 'Blue', B: 'Black', R: 'Red', G: 'Green' } as Record<string, string>)[ci[0]] ?? 'Colorless';
    }
    const mv = Math.round(card.cmc ?? 0);
    return mv >= 7 ? 'Mana value 7+' : `Mana value ${mv}`;
  };
  // custom categories (bulk bar SET CATEGORY) are groups of their own under ROLE, so their cards are drawn too
  const ROLE_GROUPS = ['Commander', 'Ramp', 'Card Draw', 'Removal', 'Board Wipes', 'Synergy / Other', 'Lands'];
  const customCats = [...new Set(deck.cards.map((c) => c.category).filter((x): x is string => !!x && !ROLE_GROUPS.includes(x)))].sort();
  const dynamicKeys =
    grouping === 'set' || grouping === 'ci'
      ? ['Commander', ...[...new Set(deck.cards.filter((c) => c.name !== deck.commander).map((c) => keyOf(c)))].sort()]
      : null;
  const order =
    dynamicKeys ??
    (grouping === 'type'
      ? [...GROUPS]
      : grouping === 'role'
        ? ['Commander', 'Ramp', 'Card Draw', 'Removal', 'Board Wipes', ...customCats, 'Synergy / Other', 'Lands']
        : grouping === 'color'
          ? ['Commander', 'White', 'Blue', 'Black', 'Red', 'Green', 'Multicolor', 'Colorless', 'Lands']
          : grouping === 'rarity'
            ? ['Commander', 'Mythic', 'Rare', 'Uncommon', 'Common', 'Lands', 'Other']
            : grouping === 'price'
              ? ['Commander', 'Premium ($20+)', 'High ($5–$20)', 'Mid ($1–$5)', 'Budget (< $1)', 'Lands', 'Other']
              : grouping === 'mv'
                ? ['Commander', ...Array.from({ length: 7 }, (_, i) => `Mana value ${i}`), 'Mana value 7+', 'Lands', 'Other']
                : grouping === 'own'
                  ? ['Owned', `In ${s.otherName}`, 'Missing']
                  : ['All cards']);
  const sections = new Map<string, DeckCard[]>(order.map((k) => [k, []]));
  const shown = searchByText(
    deck.cards.filter((c) => {
      if (!shows(show, owned(c.name)) || !onlyOk(only, { gc: !!gc?.has(norm(c.name)), cad: toCad(cardFor(c)?.usd) })) return false;
      if (mvFilter !== null) {
        const card = cardOf(c.name);
        if (!card || isLand(card.type)) return false;
        const mv = Math.min(7, Math.round(card.cmc ?? 0));
        if (mv !== mvFilter) return false;
      }
      return true;
    }),
    q,
    (c) => ({ name: c.name, type: cardOf(c.name)?.type, text: cardOf(c.name)?.text }),
  );
  const sorted = sortBy(shown, sort, (c) => {
    const card = cardOf(c.name);
    return {
      name: c.name,
      usd: card?.usd ? Number(card.usd) : undefined,
      mv: card ? (isLand(card.type) ? 99 : card.cmc) : undefined,
      owned: owned(c.name),
      type: card?.type,
      rarity: card?.rarity,
      color: card?.ci?.length ? card.ci.join('') : 'Z',
    };
  });
  for (const c of sorted) if (c.name !== deck.commander) sections.get(keyOf(c))?.push(c);
  const Item = view === 'grid' || view === 'stacks' ? CardTile : CardLine;
  // your order of the groups (drag a group's title), kept per deck and grouping on this device
  const shownSections = [...sections].filter(([, cs]) => cs.length);
  const groupOrder = useGroupOrder(`deck:${deck.id ?? norm(deck.commander ?? deck.name)}:${grouping}`, shownSections.map(([h]) => h), view === 'stacks');
  const orderedSections = groupOrder.order.map((h) => [h, sections.get(h)!] as const);
  const stackFit = useStackLayout(orderedSections.length, zoom, view === 'stacks');

  // TOOLS (Nov 28): the deck's analysis and playtest tools behind one button on the strip, each with a line on what it does
  const deckTools: DeckTool[] = [
    { key: 'balance', label: 'BALANCE', desc: 'Fill to 100, Cut Lab, Bracket Path and Worth Buying', onOpen: () => setBalanceOpen(true) },
    { key: 'hand', label: 'HAND & ODDS', desc: 'Draw a test hand, goldfish a few turns, see the draw odds', onOpen: () => setHandOpen(true) },
    { key: 'rulezero', label: 'RULE ZERO', desc: 'A card to show the table before you play', onOpen: () => setRuleZeroOpen(true) },
    // Plan phase 4 (Nov 30): keep building this deck step by step, also once it is finished (the journey bar is hidden then)
    ...(deck.id !== undefined && deck.commander
      ? [{ key: 'guided', label: 'GUIDED BUILD', desc: 'Keep building this deck step by step from your own cards', onOpen: () => void canLeave().then((ok) => ok && openGuidedWithDeck(deck.id!)) }]
      : []),
    ...(deck.id ? [{ key: 'history', label: 'HISTORY', desc: 'Earlier versions of this deck; put one back', onOpen: () => setHistoryOpen(true) }] : []),
    {
      key: 'optimize-basics',
      label: 'OPTIMIZE BASICS',
      desc: 'Auto-balance Plains, Islands, Swamps, Mountains & Forests to match your color pips',
      onOpen: async () => {
        const res = optimizeBasicLands(deck.cards, cardOf, ci);
        if (!res.changed) return setToast({ text: res.summary });
        const prev = deck.cards;
        await db.decks.update(deck.id!, { cards: res.next, updated: Date.now() });
        setToast({
          text: `Basics optimized: ${res.summary}`,
          undo: async () => void (await db.decks.update(deck.id!, { cards: prev, updated: Date.now() })),
        });
      },
    },
    ...(deck.id
      ? [
          {
            key: 'clone',
            label: 'CLONE DECK',
            desc: 'Make an independent copy of this deck to test new ideas',
            onOpen: async () => {
              const { id: _id, ...rest } = deck;
              const copyId = await db.decks.add({ ...rest, name: `${deck.name} (Copy)`, updated: Date.now() });
              setToast({ text: `Cloned as "${deck.name} (Copy)"` });
              if (copyId) onOpen(copyId as number);
            },
          },
        ]
      : []),
    { key: 'packages', label: 'CARD PACKAGES', desc: 'Save & drop reusable Ramp, Draw or Removal packages into any deck', onOpen: () => setPackagesOpen(true) },
    { key: 'keybinds', label: 'KEYBINDS', desc: 'Keyboard shortcuts for faster deckbuilding (?)', onOpen: () => setKeybindsOpen(true) },
    ...(deck.id ? [{ key: 'settings', label: 'DECK SETTINGS', desc: 'Rename, Theorycrafted toggle, copy reservation & delete', onOpen: () => setSettingsOpen(true) }] : []),
  ];
  // The journey bar and NEXT tips show while a deck is being built: under 100 cards or not legal yet, or changed in the
  // Forge during this visit. A finished deck you are only looking at stays clean (Guillermo, Nov 28).
  const [editedHere, setEditedHere] = useState(false);
  const showJourney = !hydrating && journeyOn({ total: st.total, legal: failedRules.length === 0 && !invalidPair, editedHere });

  return (
    <>
      <main className="dpage forgemain">
        {!compactHero && (
          <section className={`vhero dhero hasmenu${cmdr?.img ? '' : ' noimg'}`} {...heroPress} aria-label={`${deck.name}: deck`} title="Right-click (or press and hold) for deck options">
            {cmdr?.img && (
              <div className="vcard os-vcard-stack">
                <div className="os-vcard-art">
                  <CmdrCard
                    src={cmdr.img.replace('/small/', '/normal/')}
                    name={cmdr.name}
                    onMenu={(x, y) => setMenu({ card: deck.cards.find((c) => c.name === deck.commander) ?? { name: cmdr.name, qty: 1 }, x, y })}
                  />
                </div>
                <div className="os-vcard-active" onClick={(e) => e.stopPropagation()}>
                  <DeckLight deck={deck} />
                </div>
              </div>
            )}
            <div className="vinfo">
              <div className="vname">
                <span className="vslash" aria-hidden="true" />
                <h1 aria-label={deck.name} {...heroPress}>
                  <Ransom text={deck.name.replace(/_+/g, ' ').trim().toUpperCase().slice(0, 48)} size={narrow ? (deck.name.length > 16 ? 22 : 28) : deck.name.length > 28 ? 34 : 46} seed={33} room={narrow && cmdr?.img ? heroRoom() : undefined} />
                </h1>
              </div>
              <div className="vmeta" onClick={(e) => e.stopPropagation()}>
                <Pips ci={ci} size={20} />
                {deck.commander && <span>{deck.commander.split(' // ')[0]}</span>}
                <span>{st.total} cards</span>
                {!hydrating && <span>{st.lands} lands</span>}
                {!hydrating && st.avgMv > 0 && <span>avg MV {st.avgMv.toFixed(2)}</span>}
                <BracketStat call={call} cedh={deck.source === 'cedh'} />
                {!cmdr?.img && <DeckLight deck={deck} />}
                {deck.commander && <OutsideLinks commander={deck.commander} edhrecPath={`commanders/${slug(deck.commander)}`} />}
              </div>
              <div className="vmatch" aria-label={`${sum.pct}% match: you own ${sum.owned} of ${sum.total} cards in ${s.binderName}`}>
                <b className="num">{sum.pct}%</b>
                <span className="vbar">
                  {pricesIn && deckCost > 0 && (
                    <span className="os-mono os-money os-deckval" title={`${PRICE_METHOD} ${fetchedNote(deck.cards.map((c) => cardOf(c.name)?.priceAt ?? cardOf(c.name)?.at))}`}>
                      DECK ≈{cad(deckCost)}
                    </span>
                  )}
                  <small>
                    collection match · you own {sum.owned} of {sum.total}
                    {sum.other > 0 ? ` · ${sum.other} in ${s.otherName}` : ''}
                  </small>
                </span>
              </div>
              {hydrating ? (
                <p className="small muted" role="status" style={{ margin: '8px 0 0' }}>
                  Loading card data &amp; readiness checks…
                </p>
              ) : (
                <ReadyTiles ready={ready} fit={fit} cardNames={deck.cards.map((c) => c.name)} />
              )}
            </div>
          </section>
        )}

        {(() => {
          const statusLine = (
            <p className="dstatus" role="status">
              {(failedRules.length > 0 || invalidPair) && (
                <span
                  title={[...(invalidPair ? [legalReason] : []), ...failedRules.map((r) => r.says)].join('\n')}
                  style={{ color: '#ff6b76', fontWeight: 800, letterSpacing: '0.04em', marginRight: 10 }}
                >
                  NOT LEGAL · {invalidPair ? 'invalid partner pair' : `${failedRules[0].label}: ${failedRules[0].value}`}{failedRules.length > 1 ? ` (+${failedRules.length - 1})` : ''}
                </span>
              )}
              {pricesIn && (
                <span className="dcost" title={`${PRICE_METHOD} ${fetchedNote(deck.cards.map((c) => cardOf(c.name)?.priceAt ?? cardOf(c.name)?.at))}`}>
                  deck ≈{cad(deckCost)}
                </span>
              )}
              {ownDetails.missingToBuy > 0 ? (
                <span className="dmiss">
                  {ownDetails.missingToBuy} to buy{pricesIn ? ` ≈${cad(missingCost)}` : ''}
                  {ownDetails.ownedElsewhere > 0 ? ` · ${ownDetails.ownedElsewhere} in ${s.otherName}` : ''}
                  {` · ${ownDetails.assignedHere} in this deck`}
                </span>
              ) : ownDetails.ownedElsewhere > 0 ? (
                <span className="dmiss">
                  all owned · {ownDetails.assignedHere} here · {ownDetails.ownedElsewhere} in {s.otherName}
                </span>
              ) : (
                <span>every card is yours ({ownDetails.assignedHere} in this deck)</span>
              )}
            </p>
          );
          const compactStrip = phone;
          return (
            <section className="dstrip" aria-label="Deck status">
              {!compactStrip && statusLine}
              <div className="dacts">
                <DeckToolsButton
                  tools={deckTools}
                  compact={compactHero}
                  onToggleHeader={toggleCompactHero}
                  forging
                  alertCount={shortHere.length}
                  headerBadge={<ShortAlert items={shortHere} inline currentDeck={deck.name} />}
                  summary={
                    <div className="os-tools-record-row" aria-label="Deck win and loss record">
                      <div className="os-tools-rec-info">
                        <span className="os-tools-rec-lbl">RECORD</span>
                        <span className="drec-val">{formatRecord(deck.wins, deck.losses) || '0W–0L'}</span>
                      </div>
                      <div className="os-tools-rec-acts">
                        <button
                          type="button"
                          className="drec-btn win"
                          title="Record win"
                          aria-label="Record win"
                          onClick={async () => {
                            haptic('select');
                            const undo = await recordDeckResult(deck, 'win');
                            setToast({ text: `Logged win for ${deck.name}`, undo });
                          }}
                        >
                          + WIN
                        </button>
                        <button
                          type="button"
                          className="drec-btn loss"
                          title="Record loss"
                          aria-label="Record loss"
                          onClick={async () => {
                            haptic('select');
                            const undo = await recordDeckResult(deck, 'loss');
                            setToast({ text: `Logged loss for ${deck.name}`, undo });
                          }}
                        >
                          + LOSS
                        </button>
                        {(deck.wins ?? 0) + (deck.losses ?? 0) > 0 && (
                          <button
                            type="button"
                            className="drec-btn reset"
                            title="Reset record"
                            aria-label="Reset win loss record"
                            onClick={async () => {
                              haptic('undo');
                              const undo = await recordDeckResult(deck, 'reset');
                              setToast({ text: `Reset record for ${deck.name}`, undo });
                            }}
                          >
                            ↺
                          </button>
                        )}
                      </div>
                    </div>
                  }
                />
              </div>
              {showJourney && (
                <div className="os-capsule-next">
                  <NextTips
                    tips={nextTips(ready.checks, st.total, phone ? 1 : 2)}
                    onGo={(tip) => {
                      if (tip.go.step === 'balance') return setBalanceOpen(true);
                      const tag = tip.go.tag;
                      void canLeave().then((ok) => {
                        if (!ok) return;
                        sendToExplore({ colours: exploreColours(cmdr ? ci : undefined), deckId: deck.id });
                        openTagInNavigator(tag);
                        openDiscoverSub('tags');
                      });
                    }}
                  />
                </div>
              )}
            </section>
          );
        })()}

        {balanceOpen && (
          <Suspense fallback={null}>
            <BalanceSheet
              deck={deck}
              ctx={swapCtx}
              candidates={candidates}
              unownedCandidates={unownedCandidates}
              identity={ci}
              pinned={pins.in}
              never={never}
              recOf={slotInfo}
              cardOf={anyCard}
              priceOf={(n) => toCad(anyCard(n)?.usd)}
              call={call}
              aggression={aggression}
              gameChangers={gc}
              onToast={setToast}
              onClose={() => setBalanceOpen(false)}
            />
          </Suspense>
        )}

        {handOpen && (
          <Suspense fallback={null}>
            <HandSheet deckName={deck.name} cards={deck.cards} commander={deck.commander} partner={deck.partner} st={st} cardOf={cardOf} onClose={() => setHandOpen(false)} />
          </Suspense>
        )}
        {ruleZeroOpen && (
          <Suspense fallback={null}>
            <RuleZeroModal
              deckName={deck.name}
              commander={deck.commander}
              commanderImg={cmdr?.img}
              ci={ci}
              ownedPct={sum.pct}
              st={st}
              call={call}
              cedh={deck.source === 'cedh'}
              onClose={() => setRuleZeroOpen(false)}
            />
          </Suspense>
        )}

        {!deck.commander && <PickCommander deck={deck} cardOf={cardOf} />}

        {deckMenu && <DeckMenu deck={deck} at={deckMenu} onClose={() => setDeckMenu(null)} onDeleted={onBack} onOpen={onOpen} onHistory={() => setHistoryOpen(true)} />}
        {historyOpen && deck.id && <HistoryDrawer deck={deck} onClose={() => setHistoryOpen(false)} />}
        {keybindsOpen && <KeybindsModal onClose={() => setKeybindsOpen(false)} />}
        {selected.size > 0 && deck.id && (
          <div className="os-bulkbar" role="region" aria-label="Bulk card actions">
            <span className="os-bulk-cnt">{selected.size} SELECTED</span>
            <button
              type="button"
              className="u-btn ghost"
              onClick={async () => {
                const cat = prompt('Custom category name (e.g. Sac Outlet, Wincon, Combo):')?.trim();
                if (!cat) return;
                const prev = deck.cards;
                const next = deck.cards.map((c) => (selected.has(c.name) ? { ...c, category: cat } : c));
                await db.decks.update(deck.id!, { cards: next, updated: Date.now() });
                setSelected(new Set());
                setToast({
                  text: `Tagged ${selected.size} cards as "${cat}"`,
                  undo: async () => void (await db.decks.update(deck.id!, { cards: prev, updated: Date.now() })),
                });
              }}
            >
              SET CATEGORY
            </button>
            <button
              type="button"
              className="u-btn ghost"
              onClick={async () => {
                const prev = deck.cards;
                const next = deck.cards.map((c) => (selected.has(c.name) ? { ...c, foil: !c.foil } : c));
                await db.decks.update(deck.id!, { cards: next, updated: Date.now() });
                setSelected(new Set());
                setToast({
                  text: `Toggled foil on ${selected.size} cards`,
                  undo: async () => void (await db.decks.update(deck.id!, { cards: prev, updated: Date.now() })),
                });
              }}
            >
              TOGGLE FOIL
            </button>
            <button
              type="button"
              className="u-btn ghost"
              onClick={async () => {
                const prev = deck.cards;
                const prevMb = deck.maybeboard ?? [];
                const moved = deck.cards.filter((c) => selected.has(c.name));
                const next = deck.cards.filter((c) => !selected.has(c.name));
                await db.decks.update(deck.id!, { cards: next, maybeboard: [...prevMb, ...moved], updated: Date.now() });
                setSelected(new Set());
                setToast({
                  text: `Moved ${moved.length} cards to Considering`,
                  undo: async () => void (await db.decks.update(deck.id!, { cards: prev, maybeboard: prevMb, updated: Date.now() })),
                });
              }}
            >
              → CONSIDERING
            </button>
            <button
              type="button"
              className="u-btn ghost os-ds-del"
              onClick={async () => {
                const prev = deck.cards;
                const next = deck.cards.filter((c) => !selected.has(c.name));
                await db.decks.update(deck.id!, { cards: next, updated: Date.now() });
                setSelected(new Set());
                setToast({
                  text: `Removed ${selected.size} cards`,
                  undo: async () => void (await db.decks.update(deck.id!, { cards: prev, updated: Date.now() })),
                });
              }}
            >
              REMOVE
            </button>
            <button type="button" className="u-btn ghost" onClick={() => setSelected(new Set())}>
              ✕
            </button>
          </div>
        )}
        {settingsOpen && deck.id && (
          <DeckSettingsModal
            deck={deck}
            onClose={() => setSettingsOpen(false)}
            onDeleted={onBack}
            onToast={(text) => setToast({ text })}
          />
        )}
        {packagesOpen && deck.id && (
          <DeckPackagesModal
            roleBuckets={[...sections.entries()]
              .filter(([k, list]) => k !== 'Commander' && list.length >= 2)
              .slice(0, 6)
              .map(([label, list]) => ({ label, cards: list.map((c) => c.name) }))}
            onApply={async (pkg) => {
              const existing = new Set(deck.cards.map((c) => norm(c.name)));
              const toAdd = pkg.cards.filter((n) => !existing.has(norm(n)));
              if (!toAdd.length) return setToast({ text: `All cards in "${pkg.name}" are already in this deck` });
              const prev = deck.cards;
              const next = [...deck.cards, ...toAdd.map((name) => ({ name, qty: 1 }))];
              await db.decks.update(deck.id!, { cards: next, updated: Date.now() });
              setToast({
                text: `Added ${toAdd.length} cards from "${pkg.name}"`,
                undo: async () => void (await db.decks.update(deck.id!, { cards: prev, updated: Date.now() })),
              });
            }}
            onClose={() => setPackagesOpen(false)}
          />
        )}

        {/* The journey (Nov 27): this deck is at TUNE; EXPLORE opens the tag graph in its colours, START opens Guided.
            Only while the deck is being built (journeyOn); a finished deck you are viewing stays clean (Nov 28). */}
        {showJourney && (
        <JourneyBar
          current="tune"
          done={['start']}
          onPick={(step) =>
            void canLeave().then((ok) => {
              if (!ok) return;
              if (step === 'explore') {
                sendToExplore({ colours: exploreColours(cmdr ? ci : undefined), deckId: deck.id });
                openDiscoverSub('tags');
              } else if (deck.id !== undefined && deck.commander) openGuidedWithDeck(deck.id);
              // Plan phase 4 (Nov 30): START reopens Guided on this deck; a deck with no commander yet starts fresh.
              else openDiscoverSub('guided');
            })
          }
        />
        )}

        <ForgeTop label={deck.name} sub={`${st.total} cards${deck.commander ? ` · ${deck.commander.split(' // ')[0]}` : ''}`} undo={last ?? undefined} onLeave={onBack} reserved={deck.alloc === 'reserved'} />

        <ForgeCube grid={cubeRef} buyCount={buyItems.reduce((n, c) => n + c.qty, 0)} />
        <div ref={cubeRef} className={`deckgrid after-sw forge-split${!anExpanded ? ' an-contracted' : ''}${!sugExpanded ? ' sug-contracted' : ''}`} data-zoom={zoom}>
          {swapFor && <div className="backdrop" onClick={() => setSwapFor(null)} />}
          <div className={`dside forge-analysis${!anExpanded ? ' is-contracted' : ''}`}>
            <DeckPanel
              deck={deck}
              st={st}
              read={read}
              cardOf={cardOf}
              meters={
                <ForgeMeters
                  st={st}
                  range={(r) => (r === 'tutors' ? undefined : AGGRESSION[aggression][r])}
                  expanded={anExpanded}
                  onToggleExpand={toggleAn}
                  names={deck.cards.map((c) => c.name)}
                  isOwned={(n) => statusOf(n, s.mine) === 'owned'}
                  activeMv={mvFilter}
                  onPickMv={setMvFilter}
                />
              }
            />
          </div>
          <div className={`lists${view === 'stacks' ? ' is-stacks' : ''}`} ref={stackFit.ref} style={stackFit.style} onClickCapture={view === 'stacks' ? onStackClickCapture : undefined} {...drop}>
            <DeckBar
              quickAdd={{ binder, deckNames: new Set(deck.cards.map((c) => norm(c.name))), onAdd: (n) => void addCard(n) }}
              label="Deck cards: filter, search and display"
              q={q}
              setQ={setQ}
              view={view}
              setView={setView}
              zoom={zoom}
              setZoom={setZoom}
              sort={{ value: sort, options: SORTS, set: (v) => setSort(v as SortKey), usual: 'mv' }}
              group={{ value: grouping, options: GROUPINGS, set: (v) => setGrouping(v as Grouping), usual: 'type' }}
              groupOrder={groupOrder}
              show={{ value: show, options: SHOWS, set: (v) => setShow(v as Show), usual: 'all' }}
              only={{ value: only, options: ONLYS, set: (v) => setOnly(v as Only), usual: 'all' }}
              shown={sorted.filter((c) => c.name !== deck.commander).reduce((n, c) => n + c.qty, 0)}
              total={deck.cards.filter((c) => c.name !== deck.commander).reduce((n, c) => n + c.qty, 0)}
              onMine={binder.length > 0 ? (typed) => (setMineQ(typed), setOpenSearch((n) => n + 1)) : undefined}
            />
            <JumpRail headers={groupOrder.order} />
            {swapHint === 'show' && <p className="forgehint">tap a card to swap it · drag a suggestion onto a card to swap, or onto the list to add · drag a card out to cut it</p>}
            {(() => {
              let tileIdx = 0;
              return orderedSections.map(([h, cs]) => {
                  const ls = summarize(cs.map((c) => c.name), s.mine, s.other);
                  return (
                    <details key={h} id={jumpId(h)} className="cat" open {...groupOrder.box(h)}>
                      <summary {...groupOrder.title(h)}>
                        <span className="pm" aria-hidden="true" />
                        <span className="h">
                          {h} ({cs.reduce((n, c) => n + c.qty, 0)})
                        </span>
                        {pricesIn && (
                          <span className="gval" title="What this group's cards are worth (cheapest printings, foils at foil price)">
                            ≈{cad(priceSum(cs.map((c) => ({ card: cardFor(c), qty: c.qty }))))}
                          </span>
                        )}
                        <span className="dots" aria-hidden="true" />
                        <span className="n">
                          {ls.owned}/{ls.total} owned
                        </span>
                      </summary>

                      <ul className={view === 'stacks' ? 'zgrid zstacks' : view === 'grid' ? 'zgrid' : view === 'compact' ? 'zlist zcompact' : 'zlist'} data-zoom={view === 'grid' || view === 'stacks' ? zoom : undefined}>
                        {cs.map((c, idx) => (
                          <Item
                            key={c.name}
                            name={c.name}
                            card={cardFor(c)}
                            s={s}
                            eager={tileIdx++ < 8}
                            note={[c.foil ? '✦ FOIL' : '', c.qty > 1 ? `×${c.qty}` : '', call.gameChangers.includes(c.name) ? 'Game Changer' : ''].filter(Boolean).join(' · ')}
                            onMenu={(x, y) => setMenu({ card: c, x, y })}
                            foil={c.foil}
                            quiet={owned(c.name)}
                            drag={c.name !== deck.commander}
                            onOpen={c.name === deck.commander || (BASICS.has(norm(c.name)) && !placing) ? undefined : () => (placing ? void swapIn(c.name, placing) : setSwapFor(c.name))}
                          >
                            {swapFor === c.name && (
                              <SwapNote
                                name={c.name}
                                missing={slotInfo(c.name)}
                                big={cardOf(c.name)?.img?.replace('/small/', '/normal/')}
                                ctx={swapCtx}
                                options={rankSubs(slotInfo(c.name), candidates, 5, swapCtx).map(optionOf)}
                                pool={forgePool()}
                                loading={!!deck.commander && !recs}
                                pin={pinOf(pins, c.name)}
                                canPinIn={owned(c.name)}
                                cmdr={(deck.commander ?? deck.name).split(' // ')[0]}
                                onPick={(to) => swapIn(c.name, to)}
                                onUndo={() => setSwapFor(null)}
                                onPin={deck.commander ? (side) => (void pinCard(s.profile, deck.commander!, c.name, side), setSwapFor(null)) : undefined}
                                deck={deck.cards.map((x) => x.name)}
                                bracket={call.bracket}
                                onPrev={
                                  idx > 0
                                    ? () => setSwapFor(cs[idx - 1].name)
                                    : undefined
                                }
                                onNext={
                                  idx < cs.length - 1
                                    ? () => setSwapFor(cs[idx + 1].name)
                                    : undefined
                                }
                                onClose={() => setSwapFor(null)}
                              />
                            )}
                          </Item>
                        ))}
                      </ul>
                    </details>
                  );
                });
            })()}
            {deck.id && (
              <DeckMaybeboard
                items={deck.maybeboard ?? []}
                onAdd={async (name) => {
                  const cur = deck.maybeboard ?? [];
                  if (cur.some((x) => norm(x.name) === norm(name))) return;
                  await db.decks.update(deck.id!, { maybeboard: [...cur, { name, qty: 1 }], updated: Date.now() });
                  setToast({ text: `Stashed ${name} in Considering` });
                }}
                onMoveToDeck={async (name) => {
                  const nextMb = (deck.maybeboard ?? []).filter((x) => norm(x.name) !== norm(name));
                  await db.decks.update(deck.id!, { maybeboard: nextMb, updated: Date.now() });
                  void addCard(name);
                }}
                onRemove={async (name) => {
                  const nextMb = (deck.maybeboard ?? []).filter((x) => norm(x.name) !== norm(name));
                  await db.decks.update(deck.id!, { maybeboard: nextMb, updated: Date.now() });
                }}
              />
            )}
          </div>
          <div className="dside forge-buy">
            <BuyList items={buyItems} binder={s.binderName} />
          </div>
          <div className={`dside forge-suggestions${!sugExpanded ? ' is-contracted' : ''}`}>
            <ForgeSuggest
              profile={s.profile}
              deck={deck.cards}
              commander={deck.commander}
              partner={deck.partner}
              pinned={pins.in}
              deckTotal={st.total}
              bracket={aim}
              aggression={aggression}
              candidates={forgeCands}
              cardOf={anyCard}
              ownedOf={(n) => s.mine.get(norm(n)) ?? 0}
              taken={takenOthers}
              imgOf={sugImg}
              themes={recs?.tags ?? []}
              cf={cf}
              onCf={deck.commander ? setCf : undefined}
              cfNote={filtered?.pins && !(cf.inc.length + cf.exc.length) ? `From ${filtered.page.numDecks?.toLocaleString()} EDHREC decks that fit your pins.` : cf.inc.length + cf.exc.length ? (!filtered ? 'Asking EDHREC…' : filtered.applied ? `From ${filtered.page.numDecks?.toLocaleString()} EDHREC decks.` : "EDHREC didn't filter this page from the app.") : undefined}
              placing={placing}
              onPlace={setPlacing}
              onAdd={(n) => void addCard(n)}
              onCut={(n) => void cutCard(n)}
              onSwap={(from, to) => void swapIn(from, to)}
              onBalance={() => setBalanceOpen(true)}
              loading={!!deck.commander && !recs}
              expanded={sugExpanded}
              onToggleExpand={toggleSug}
              openSearch={openSearch}
              openSearchQ={mineQ}
              whyNot={(text) => notOffered(text, binder, cmdr ? ci : undefined, inDeck, never)}
            />
          </div>
        </div>
        {menu && (
          <CardMenu
            name={menu.card.name}
            at={menu}
            profile={s.profile}
            binderName={s.binderName}
            owned={s.mine.get(norm(menu.card.name)) ?? 0}
            deck={deck}
            onSwap={menu.card.name === deck.commander || BASICS.has(norm(menu.card.name)) ? undefined : () => setSwapFor(menu.card.name)}
            pin={deck.commander ? { side: pinOf(pins, menu.card.name), canIn: owned(menu.card.name), onPin: (side) => pinCard(s.profile, deck.commander!, menu.card.name, side) } : undefined}
            onClose={() => setMenu(null)}
            onToast={setToast}
          />
        )}
        {toast && (
          <div className="toast" role="status">
            <span>{toast.text}</span>
            {toast.undo && (
              <button onClick={() => (haptic('undo'), toast.undo!(), setToast(null))}>
                UNDO
              </button>
            )}
          </div>
        )}
      </main>
    </>
  );
}
