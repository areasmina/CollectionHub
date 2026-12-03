import { haptic } from '../../lib/haptics';
import { searchByText } from '../../lib/search';
import { useLiveQuery } from 'dexie-react-hooks';
import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { CardSpin } from '../shared/CardSpin';

const CommanderView = lazy(() => import('../commander/CommanderView').then((m) => ({ default: m.CommanderView })));
const TagsNavigator = lazy(() => import('../tags/TagsNavigator').then((m) => ({ default: m.TagsNavigator })));
const GuidedBuilder = lazy(() => import('../guided/GuidedBuilder').then((m) => ({ default: m.GuidedBuilder })));
import { db, type Card } from '../../lib/db';
import { cachedPage, cachedPages, fetchPage, NoPage, pagePath } from '../../lib/edhrec';
import { binderSig, loadStats, plan, saveStats, statOf, type SavedStat } from '../../lib/cmdrstats';
import { slug } from '../../lib/names';
import { onDiscoverSub, openCollection, openDeck, setBack, takeDiscoverSub, type DiscoverSubTab } from '../../lib/nav';
import { EmptyState, Progress, usd, useStored, type Shared } from '../shared/helpers';
import { SearchBox } from '../shared/ToolBar';
import { useMenuPress } from '../shared/CardItems';
import { BarChips, Choice, DisplayBtn, FilterBtn, OneBar, Sheet } from '../shared/OneBar';
import { TileMenu, type TileToast } from './TileMenu';
import { Pips, Title, EyeDoodle, ManaIcon, PageDecor } from '../shared/zine';
import { Meter } from '../shared/parts';
import { OsHead, teleLine } from '../os/OsHead';

export const isCommander = (type: string, text: string) => (/legendary/i.test(type) && /creature/i.test(type)) || /can be your commander/i.test(text);
const SORTS: [string, string][] = [
  ['name', 'NAME A→Z'],
  ['name-desc', 'NAME Z→A'],
  ['match', '% OWNED: MOST FIRST'],
  ['match-asc', '% OWNED: LEAST FIRST'],
  ['price-desc', 'PRICE: HIGH → LOW'],
  ['price', 'PRICE: LOW → HIGH'],
  ['added', 'RECENTLY ADDED'],
];
/** Discover's DISPLAY (one bar, Nov 28): card size. */
const DISCO_SIZES = [['s', 'S'], ['m', 'M'], ['l', 'L']] as const;
// OVERRIDE // OS (step 5): commanders list as the mockup's slim rows by default; the tile grid stays one tap away.
const DISCO_VIEWS = [['rows', 'ROWS'], ['grid', 'GRID']] as const;
const READINESS_OPTS = [['all', 'ALL'], ['ready', 'READY 100%'], ['80', '80%+'], ['50', '50%+']] as const;
const COLOR_COUNT_OPTS = [['all', 'ANY'], ['0', 'COLORLESS'], ['1', 'MONO'], ['2', '2C'], ['3', '3C'], ['4+', '4–5C']] as const;
/** 31,204 → "31.2K", the mockup's telemetry style for deck counts. */
export const compactCount = (n: number) => new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 }).format(n).toUpperCase();
const COLOURS: [string, string, string][] = [
  ['W', 'White', '#F3E7B0'],
  ['U', 'Blue', '#2F7FD8'],
  ['B', 'Black', '#8C8C8C'],
  ['R', 'Red', '#E60012'],
  ['G', 'Green', '#2FA35A'],
];
type Cmdr = Card & { added?: number };

// Stats are saved on the device per binder (lib/cmdrstats), so a reload shows them at once; this copy also skips the
// IndexedDB read when switching pages. Old EDHREC pages are re-downloaded quietly after everything is shown.
const REFRESH_MS = 7 * 864e5;
let memo: { profile: number; sig: string; map: Map<string, SavedStat> } | null = null;

/** First run (or a binder with no legends yet): three numbered steps instead of an empty page. */
function Welcome({ empty }: { empty: boolean }) {
  const steps: [string, string][] = [
    ['IMPORT YOUR CARDS', 'ManaBox CSV, Moxfield / Archidekt text or a plain list. No list yet? Try the sample collection there. Nothing leaves this device.'],
    ['SEE WHAT YOU CAN BUILD', 'Every commander you own, ranked by how much of its deck is already in your binder.'],
    ['OPEN ONE, SWAP FROM YOUR BINDER', 'Missing cards get stand-ins you own. Buy only what\'s worth it.'],
  ];
  return (
    <section className="welcome u-panel" aria-label="Getting started">
      <ol>
        {steps.map(([h, p], i) => (
          <li key={h}>
            <span className="wn">{i + 1}</span>
            <b>{h}</b>
            <span>{p}</span>
          </li>
        ))}
      </ol>
      <p className="count">{empty ? 'Your binder is empty.' : 'No commanders in this binder yet.'} You can also type any commander in the search above and press Enter.</p>
      <button className="u-btn primary" onClick={() => (haptic('select'), openCollection())}>
        IMPORT YOUR CARDS →
      </button>
    </section>
  );
}

/** A commander tile: the tap opens the commander page (unchanged); right-click or press and hold opens its menu. */
function PressTile({ onMenu, children, ...props }: { onMenu: (x: number, y: number) => void } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  const press = useMenuPress(onMenu);
  return (
    <button type="button" className="ccard" {...props} {...press}>
      {children}
    </button>
  );
}

/** The mockup's TOP FIT dossier: the card with yellow crop marks, TOP FIT // %, a READY stamp when you own it all,
 *  the name in Syne, colours + EDHREC decks, the 10-dot matrix. One tap opens the commander, as its row does. */
function TopFit({ c, st, onOpen, onWarm }: { c: Cmdr; st: NonNullable<SavedStat['stat']>; onOpen: () => void; onWarm: () => void }) {
  const ready = st.missing === 0;
  return (
    <button type="button" className="os-topfit" onClick={() => (haptic('open'), onOpen())} onPointerEnter={onWarm} onTouchStart={onWarm} aria-label={`Top fit: ${c.name}, ${st.pct}% of the average deck owned`}>
      <span className="os-tf-card">
        {c.img && <img src={c.img} alt="" draggable={false} />}
        <i className="os-crop tl" />
        <i className="os-crop br" />
      </span>
      <span className="os-tf-info">
        <span className="os-tf-row">
          <span className="os-mono os-money">TOP FIT // {st.pct}%</span>
          {ready && <span className="os-stamp">READY</span>}
        </span>
        <b className="os-tf-name">{c.name.split(' // ')[0]}</b>
        <span className="os-mono os-tf-meta">
          <Pips ci={c.ci} size={15} />
          {st.decks != null && <span>{compactCount(st.decks)} DECKS AVG</span>}
        </span>
        <Meter pct={st.pct} label={`${st.pct}% of the average deck owned`} tone="discover" />
      </span>
    </button>
  );
}

export function Discover(s: Shared) {
  const [subTab, setSubTab] = useState<DiscoverSubTab>(() => takeDiscoverSub() ?? 'commanders');
  const [open, setOpen] = useState<string | null>(null);
  const [openNo, setOpenNo] = useState<number>();
  // a stop on the journey opened from anywhere (a commander's page included) replaces what Discover shows
  useEffect(() => onDiscoverSub((sub) => (setOpen(null), setSubTab(sub))), []);
  // the Island's back arrow goes from Guided or the tag graph back to the commanders
  useEffect(() => {
    if (subTab === 'commanders' || open) return;
    setBack(() => setSubTab('commanders'));
    return () => void setBack(null);
  }, [subTab, open]);
  // The tile menu (right-click / press and hold) and the note it leaves behind (copied, saved + UNDO).
  const [menu, setMenu] = useState<{ c: Cmdr; no: number; x: number; y: number } | null>(null);
  const [toast, setToast] = useState<TileToast | null>(null);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 5000);
    return () => clearTimeout(t);
  }, [toast]);
  // Scrolling through commanders: a soft detent tick as each card comes into view (throttled in haptic()).
  const gridRef = useRef<HTMLUListElement>(null);
  useEffect(() => {
    const ul = gridRef.current;
    if (!ul || typeof IntersectionObserver === 'undefined') return;
    let armed = false;
    const arm = () => (armed = true);
    addEventListener('scroll', arm, { passive: true });
    const io = new IntersectionObserver((es) => armed && es.some((e) => e.isIntersecting) && haptic('tick'), { rootMargin: '0px 0px -35% 0px' });
    ul.querySelectorAll(':scope > li').forEach((li) => io.observe(li));
    return () => (io.disconnect(), removeEventListener('scroll', arm));
  });
  const [q, setQ] = useState('');
  const [sort, setSort] = useState('match'); // most owned first
  const [colours, setColours] = useState<string[]>([]);
  const [readiness, setReadiness] = useState<'all' | 'ready' | '80' | '50'>('all');
  const [colorCount, setColorCount] = useState<'all' | '0' | '1' | '2' | '3' | '4+'>('all');
  const [zoom, setZoom] = useStored<'s' | 'm' | 'l'>('ch:discozoom', 'm', ['s', 'm', 'l']);
  const [view, setView] = useStored<'rows' | 'grid'>('ch:discoview', 'rows', ['rows', 'grid']);
  const [sheet, setSheet] = useState<'filter' | 'display' | null>(null);
  const closeSheet = useCallback(() => setSheet(null), []);
  const [phone, setPhone] = useState(() => (typeof matchMedia === 'function' ? matchMedia('(max-width: 700px)').matches : window.innerWidth <= 700));
  useEffect(() => {
    if (typeof matchMedia !== 'function') return;
    const mp = matchMedia('(max-width: 700px)');
    const onP = () => setPhone(mp.matches);
    mp.addEventListener('change', onP);
    return () => mp.removeEventListener('change', onP);
  }, []);
  const sig = binderSig(s.profile, s.mine);
  // Saved stats of this binder (from memory, else from the device); shown even while a changed binder is recounted.
  const [saved, setSaved] = useState<{ profile: number; sig: string; map: Map<string, SavedStat> } | null>(() => (memo?.profile === s.profile ? memo : null));
  useEffect(() => {
    if (memo?.profile === s.profile) return setSaved(memo);
    let live = true;
    setSaved(null);
    loadStats(s.profile).then((r) => live && setSaved((memo = { profile: s.profile, ...r })));
    return () => {
      live = false;
    };
  }, [s.profile]);
  const stats = new Map([...(saved?.map ?? [])].map(([k, v]) => [k, v.stat]));
  const data = useLiveQuery(async () => {
    const entries = await db.entries.where('profile').equals(s.profile).toArray();
    const cards = await db.cards.bulkGet([...new Set(entries.map((e) => e.cardId))]);
    const byId = new Map(cards.filter(Boolean).map((c) => [c!.id, c!]));
    const out = new Map<string, Cmdr>();
    for (const e of entries) {
      const c = byId.get(e.cardId);
      if (!c || !c.legal || !isCommander(c.type, c.text)) continue;
      const prev = out.get(c.key);
      const added = Math.min(prev?.added ?? Infinity, e.added ?? Infinity);
      out.set(c.key, { ...(prev ?? c), added: added === Infinity ? undefined : added });
    }
    return { commanders: [...out.values()], undated: entries.some((e) => !e.added) };
  }, [s.profile]);
  const commanders = data?.commanders ?? [];

  // Stats for every commander. First recount from pages already on the device (fast bulk read, no network), then fetch missing
  // or old pages from EDHREC one by one (paced, cached), saving as it goes. Paused while a commander is open.
  const work = saved && data ? plan(commanders.map((c) => c.key), saved.map, saved.sig === sig, Date.now(), REFRESH_MS) : null;
  // The progress bar counts only commanders with nothing to show yet or a recount under way; old pages refresh silently.
  const pending = work ? new Set([...work.recount, ...work.refresh.filter((k) => !saved!.map.has(k))]).size : commanders.length;
  useEffect(() => {
    if (!saved || !data || !work || open || (!work.recount.length && !work.refresh.length)) return;
    let live = true;
    const profile = s.profile;
    const byKey = new Map(commanders.map((c) => [c.key, c]));
    const map = saved.sig === sig ? new Map(saved.map) : new Map([...saved.map].filter(([k]) => byKey.has(k)));
    let lastFlush = 0;
    let lastSave = 0;
    const flush = (force = false) => {
      const now = Date.now();
      if (!force && now - lastFlush < 250) return;
      lastFlush = now;
      memo = { profile, sig, map: new Map(map) };
      setSaved(memo);
      if (force || now - lastSave > 2000) {
        lastSave = now;
        void saveStats(profile, sig, map);
      }
    };
    (async () => {
      const refresh = new Set(work.refresh);
      if (work.recount.length) {
        const pairs = work.recount.map((k) => [k, pagePath('average', slug(byKey.get(k)!.name))] as const);
        const hits = await cachedPages(pairs.map(([, p]) => p));
        if (!live) return;
        let anyHit = false;
        for (const [k, p] of pairs) {
          const hit = hits.get(p);
          if (hit) {
            map.set(k, { stat: statOf(hit.page, s.mine, byKey.get(k)?.name), at: hit.at });
            anyHit = true;
          } else {
            refresh.add(k);
          }
        }
        if (anyHit) flush(true);
      }
      if (live) await saveStats(profile, sig, map);
      const queue = [...refresh].sort((a, b) => byKey.get(a)!.name.localeCompare(byKey.get(b)!.name));
      let idx = 0;
      const worker = async () => {
        while (live && idx < queue.length) {
          const k = queue[idx++];
          const path = pagePath('average', slug(byKey.get(k)!.name));
          // No EDHREC page = null; offline or an error: keep what's shown and try again next time.
          const stat = await fetchPage(path, REFRESH_MS)
            .then((p) => statOf(p, s.mine, byKey.get(k)!.name))
            .catch((e) => (e instanceof NoPage ? null : undefined));
          if (!live) return;
          if (stat !== undefined) {
            map.set(k, { stat, at: Date.now() });
            flush(false);
          }
        }
      };
      await Promise.all(Array.from({ length: 6 }, () => worker()));
      if (live) flush(true);
    })();
    return () => {
      live = false;
      saveStats(profile, sig, map);
    };
  }, [saved?.profile, sig, commanders.length, open, !!data]);

  useEffect(() => {
    if (open) scrollTo(0, 0);
  }, [open]);

  if (open)
    return (
      <Suspense fallback={<CardSpin page />}>
        <CommanderView name={open} s={s} no={openNo} onBack={() => setOpen(null)} />
      </Suspense>
    );

  // Numeric sort with unknown values (no EDHREC deck, no price) always last.
  const byNum = (get: (c: Cmdr) => number | null | undefined, dir: 1 | -1) => (a: Cmdr, b: Cmdr) => {
    const x = get(a),
      y = get(b);
    const ux = x == null || Number.isNaN(x),
      uy = y == null || Number.isNaN(y);
    return ux || uy ? Number(ux) - Number(uy) : dir * (x - y);
  };
  const price = (c: Cmdr) => (c.usd ? Number(c.usd) : null);
  const pct = (c: Cmdr) => stats.get(c.key)?.pct;
  const cmp: Record<string, (a: Cmdr, b: Cmdr) => number> = {
    name: (a, b) => a.name.localeCompare(b.name),
    'name-desc': (a, b) => b.name.localeCompare(a.name),
    match: byNum(pct, -1),
    'match-asc': byNum(pct, 1),
    'price-desc': byNum(price, -1),
    price: byNum(price, 1),
    added: byNum((c) => c.added, -1),
  };
  // The search reads a commander's name, its type line and its rules text, reminder text included (Guillermo, Nov 15:
  // "we should be able to find cards by name and oracle text and reminder text"), the same as every other search here.
  // The chosen order still decides the order; the search only decides who is shown.
  const matches = new Set(searchByText(commanders, q, (c) => ({ name: c.name, type: c.type, text: c.text })).map((c) => c.key));
  const shown = commanders
    .filter((c) => matches.has(c.key))
    .filter((c) => colours.every((col) => c.ci.includes(col)))
    .filter((c) => {
      if (readiness === 'all') return true;
      const st = stats.get(c.key);
      if (!st) return false;
      return readiness === 'ready' ? st.missing === 0 : st.pct >= Number(readiness);
    })
    .filter((c) => {
      if (colorCount === 'all') return true;
      return colorCount === '4+' ? c.ci.length >= 4 : c.ci.length === Number(colorCount);
    })
    .sort((a, b) => cmp[sort](a, b) || a.name.localeCompare(b.name));
  const empty = commanders.length === 0; // nothing to sort or filter yet
  const toggle = (col: string) => setColours((cs) => (cs.includes(col) ? cs.filter((x) => x !== col) : [...cs, col]));
  const warmCmdr = (name: string) => {
    void import('../commander/CommanderView');
    const sSlug = slug(name);
    void cachedPage(pagePath('average', sSlug));
    void cachedPage(pagePath('commander', sSlug));
  };

  // TOP FIT: the commander whose average deck you own most of (ties: the most played), the mockup's dossier box
  const top = commanders.reduce<{ c: Cmdr; st: NonNullable<SavedStat['stat']> } | null>((best, c) => {
    const st = stats.get(c.key);
    if (!st) return best;
    if (!best || st.pct > best.st.pct || (st.pct === best.st.pct && (st.decks ?? 0) > (best.st.decks ?? 0))) return { c, st };
    return best;
  }, null);
  const runnerUp = top
    ? commanders.reduce<{ c: Cmdr; st: NonNullable<SavedStat['stat']> } | null>((best, c) => {
        if (c.id === top.c.id) return best;
        const st = stats.get(c.key);
        if (!st || st.pct < 50) return best;
        if (!best || st.pct > best.st.pct || (st.pct === best.st.pct && (st.decks ?? 0) > (best.st.decks ?? 0))) return { c, st };
        return best;
      }, null)
    : null;
  const activeFilters = colours.length + (readiness !== 'all' ? 1 : 0) + (colorCount !== 'all' ? 1 : 0);
  const resetFilters = () => (setColours([]), setReadiness('all'), setColorCount('all'));
  const sortName = (SORTS.find(([v]) => v === sort)?.[1] ?? '').split(':')[0];
  const open1 = () => q.trim() && (setOpenNo(shown[0] ? 1 : undefined), setOpen(shown[0]?.name ?? q.trim()));

  // THE OVERHAUL, Discover: the loud frame (ransom title, the eye, one tagline) → one tool bar → a flat grid of commanders.
  return (
    <>
      <PageDecor
        seed={501}
        rays="46% 30%"
        sheet={{
          side: 'right',
          top: 520,
          rot: -6,
        }}
      />
      <main className="dpage disc">
      <OsHead
        tele={teleLine(s.binderName, [...s.mine.values()].reduce((a, b) => a + b, 0))}
        kicker={`01 // DISCOVER COMMANDERS${commanders.length ? ` · ${[...stats.values()].filter((v) => v && v.missing === 0).length} READY` : ''}`}
      />
      {/* OVERRIDE // OS hero (the mockup's "WHAT CAN I BUILD?"): small ransom letters on a red halftone slash, the
          flaming eye at its end (Guillermo's eye, Dec 2: one of the zine details kept), the count said to screen readers. */}
      <section className="os-dhero" aria-label="What can I build?">
        <Title
          text="WHAT CAN I BUILD?"
          label="What can I build?"
          size={phone ? 20 : 34}
          seed={7}
          className="os-dtw"
          behind={
            <span className="os-deye" aria-hidden="true">
              <EyeDoodle bare />
            </span>
          }
          after={
            <>
              {commanders.length > 0 && (
              <p className="tanswer vh" aria-live="polite" aria-label={shown.length === commanders.length ? `${commanders.length} commander decks you can build` : `${shown.length} of ${commanders.length} commanders shown`}>
                {shown.length === commanders.length ? `${commanders.length} DECK${commanders.length === 1 ? '' : 'S'}` : `${shown.length} OF ${commanders.length}`}
              </p>
              )}
              {/* the textured black tape tagline: one of the zine details kept beside the mockup's look */}
              <p className="tagline">Your collection. Real decks. No guesswork.</p>
            </>
          }
        />
      </section>
      {subTab === 'commanders' && top && !q.trim() && !activeFilters && (
        <div className="os-spotlight-row">
          <TopFit
            c={top.c}
            st={top.st}
            onOpen={() => (setOpenNo(shown.findIndex((x) => x.id === top.c.id) + 1 || 1), setOpen(top.c.name))}
            onWarm={() => warmCmdr(top.c.name)}
          />
          {runnerUp && (
            <button
              type="button"
              className="os-spotlight-card"
              onClick={() => (haptic('open'), setOpenNo(shown.findIndex((x) => x.id === runnerUp.c.id) + 1 || 2), setOpen(runnerUp.c.name))}
              onPointerEnter={() => warmCmdr(runnerUp.c.name)}
              onTouchStart={() => warmCmdr(runnerUp.c.name)}
              aria-label={`Next ready: ${runnerUp.c.name}, ${runnerUp.st.pct}% of the average deck owned`}
            >
              <span className="os-tf-card">
                {runnerUp.c.img && <img src={runnerUp.c.img} alt="" draggable={false} />}
              </span>
              <span className="os-tf-info">
                <span className="os-tf-row">
                  <span className="os-mono os-money">NEXT READY // {runnerUp.st.pct}%</span>
                  {runnerUp.st.missing === 0 && <span className="os-stamp">READY</span>}
                </span>
                <b className="os-tf-name">{runnerUp.c.name.split(' // ')[0]}</b>
                <span className="os-mono os-tf-meta">
                  <Pips ci={runnerUp.c.ci} size={15} />
                  {runnerUp.st.decks != null && <span>{compactCount(runnerUp.st.decks)} DECKS AVG</span>}
                </span>
                <Meter pct={runnerUp.st.pct} label={`${runnerUp.st.pct}% of the average deck owned`} tone="discover" />
              </span>
            </button>
          )}
        </div>
      )}

      {/* Discover finds the commander (journey step 4, Nov 28). Guided and the tag graph are stops on the deck's journey
          (START · EXPLORE · TUNE), reached from that bar, + GUIDED and Ctrl/Cmd+K; from either, this goes back. */}
      {subTab !== 'commanders' && (
        <div className="ctabs disc-tabs disc-back">
          <button type="button" className="ctab" onClick={() => (haptic('tap'), setSubTab('commanders'))}>
            ← COMMANDERS
          </button>
        </div>
      )}

      {subTab === 'tags' ? (
        <Suspense fallback={<CardSpin page />}>
          <TagsNavigator
            profile={s.profile}
            binderName={s.binderName}
            mine={s.mine}
            onToast={(t) => setToast({ text: t.text, undo: t.undo })}
          />
        </Suspense>
      ) : subTab === 'guided' ? (
        <Suspense fallback={<CardSpin page />}>
          <GuidedBuilder
            profile={s.profile}
            binderName={s.binderName}
            mine={s.mine}
            onToast={(t) => setToast({ text: t.text, undo: t.undo })}
          />
        </Suspense>
      ) : (
        <>
      {/* The one bar (Nov 28): FILTER (colour identity) · search (Enter opens the first match, or any commander by
          name) · DISPLAY (card size and sort, named "SIZE M"; a dot when the sort is not % OWNED, most first). */}
      <form className="dfind" aria-label="Find a commander" onSubmit={(e) => (e.preventDefault(), open1())}>
        <OneBar
          label="Commanders: filter, search and display"
          filter={<FilterBtn what="commanders" count={activeFilters} open={sheet === 'filter'} onClick={() => setSheet('filter')} />}
          search={<SearchBox q={q} setQ={setQ} placeholder="search commanders_" ariaLabel="Search commander" />}
          display={<DisplayBtn now={view === 'rows' ? 'ROWS' : `GRID · ${zoom.toUpperCase()}`} open={sheet === 'display'} onClick={() => setSheet('display')} changed={sort === 'match' ? undefined : `sorted ${sortName.toLowerCase()}`} />}
        />
      </form>
      {sheet === 'filter' && (
        <Sheet
          title="FILTER"
          seed={47}
          label="Filter commanders"
          onClose={closeSheet}
          foot={
            <>
              <button type="button" className="u-btn ghost" disabled={!activeFilters} onClick={() => (haptic('select'), resetFilters())}>
                RESET
              </button>
              <button type="button" className="u-btn primary" onClick={closeSheet}>
                SHOW {shown.length.toLocaleString()} {shown.length === 1 ? 'COMMANDER' : 'COMMANDERS'}
              </button>
            </>
          }
        >
          {/* Mana identity: a commander shows when its colours include every colour picked */}
          <div className="fs-group">
            <span className="lbl">Colour</span>
            <div className="fs-row colours" role="group" aria-label="Filter by colour identity">
              {COLOURS.map(([l, n]) => (
                <button
                  type="button"
                  key={l}
                  data-c={l}
                  className="u-chip mana-filter-btn"
                  aria-pressed={colours.includes(l)}
                  aria-label={n}
                  title={n}
                  onClick={() => (haptic(colours.includes(l) ? 'tap' : 'select'), toggle(l))}
                >
                  <ManaIcon c={l} />
                </button>
              ))}
            </div>
          </div>
          <Choice label="Readiness" now={READINESS_OPTS.find(([v]) => v === readiness)?.[1] ?? 'ALL'} value={readiness} options={READINESS_OPTS} onChange={setReadiness} />
          <Choice label="Color count" now={COLOR_COUNT_OPTS.find(([v]) => v === colorCount)?.[1] ?? 'ANY'} value={colorCount} options={COLOR_COUNT_OPTS} onChange={setColorCount} />
        </Sheet>
      )}
      {sheet === 'display' && (
        <Sheet
          title="DISPLAY"
          seed={49}
          label="Display"
          onClose={closeSheet}
          foot={
            <button type="button" className="u-btn primary" onClick={closeSheet}>
              DONE
            </button>
          }
        >
          <Choice label="View" now={view.toUpperCase()} value={view} options={DISCO_VIEWS} onChange={setView} />
          <Choice
            label="Card size"
            now={zoom.toUpperCase()}
            value={zoom}
            options={DISCO_SIZES}
            onChange={(z) => {
              setZoom(z);
              if (view !== 'grid') setView('grid');
            }}
          />
          <Choice label="Sort" now={sortName} value={sort} options={SORTS} onChange={setSort} />
        </Sheet>
      )}
      <BarChips
        chips={[
          ...colours.map((l) => ({ key: l, label: COLOURS.find(([x]) => x === l)?.[1] ?? l, off: () => toggle(l) })),
          ...(readiness !== 'all' ? [{ key: 'readiness', label: READINESS_OPTS.find(([v]) => v === readiness)?.[1] ?? readiness, off: () => setReadiness('all') }] : []),
          ...(colorCount !== 'all' ? [{ key: 'colorCount', label: COLOR_COUNT_OPTS.find(([v]) => v === colorCount)?.[1] ?? colorCount, off: () => setColorCount('all') }] : []),
        ]}
        clear={resetFilters}
        shown={shown.length}
        total={commanders.length}
        noun="commanders"
      />

      {pending > 0 && commanders.length > 0 && <Progress done={commanders.length - pending} total={commanders.length} what="Checking EDHREC average decks" />}
      {sort === 'added' && data?.undated && (
        <p className="count">Cards imported before dates were recorded have no date, so they're listed last. Re-import your ManaBox CSV with "Replace binder" (Collection tab) to use its real "Added" dates.</p>
      )}
      {/* The commander count is the title's answer ("335 DECKS"), so no count line here */}
      {!commanders.length && data && <Welcome empty={s.mine.size === 0} />}
      {!empty && shown.length === 0 && (
        <EmptyState
          title="No commander matches"
          action={
            <button type="button" className="u-btn" onClick={() => (haptic('select'), setQ(''), setColours([]))}>
              CLEAR SEARCH AND COLOURS
            </button>
          }
        >
          {q.trim() ? `None of your ${commanders.length} commanders matches “${q.trim()}”. Press Enter to open any commander by name.` : 'None of your commanders has all of these colours.'}
        </EmptyState>
      )}
      <ul className={`cgrid${view === 'rows' ? ' os-rows' : ''}`} data-zoom={zoom} data-view={view} ref={gridRef}>
        {shown.map((c, i) => {
          const st = stats.get(c.key);
          const ready = st && st.missing === 0; // READY is kept for the build checks; this is ownership
          return (
            <li key={c.id}>
              <PressTile
                onMenu={(x, y) => (warmCmdr(c.name), setMenu({ c, no: i + 1, x, y }))}
                onPointerEnter={() => warmCmdr(c.name)}
                onTouchStart={() => warmCmdr(c.name)}
                onClick={() => (setOpenNo(i + 1), setOpen(c.name))}
                aria-label={`${c.name}${st ? `, ${st.pct}% owned of the average EDHREC deck, ${st.missing} cards missing` : ''}`}
              >
                {view === 'rows' ? (
                  <>
                    <span className="cart os-rthumb">{c.img && <img src={c.img} alt="" loading="lazy" draggable={false} />}</span>
                    <span className="cinfo">
                      <span className="nm">
                        <span>{c.name.split(' // ')[0]}</span>
                      </span>
                      <span className="cfoot os-mono">
                        <Pips ci={c.ci} size={14} />
                        <span>{st?.decks != null ? `${compactCount(st.decks)} decks avg` : st === null ? 'no EDHREC deck yet' : 'checking EDHREC…'}</span>
                        {st && <span className={`cstate${ready ? ' ready' : ''}`}>{ready ? 'ALL OWNED' : `${st.missing} MISSING`}</span>}
                      </span>
                    </span>
                    {st && (
                      <span className="cmatch">
                        <b>{st.pct}%</b>
                        <Meter pct={st.pct} label={`${st.pct}% of the average deck owned`} tone="discover" />
                      </span>
                    )}
                  </>
                ) : (
                  <>
                    <span className="cart">{c.img && <img src={c.img.replace('/small/', '/art_crop/')} alt="" loading="lazy" draggable={false} />}</span>
                    <span className="cinfo">
                      <span className={`nm${c.ci.length >= 4 ? ' wide-pips' : ''}`}>
                        <span>{c.name.split(' // ')[0]}</span>
                        <Pips ci={c.ci} size={zoom === 's' ? (c.ci.length >= 4 ? 12 : 14) : zoom === 'l' ? 22 : 17} />
                      </span>
                      {st ? (
                        <span className="cmatch">
                          <b>{st.pct}%</b>
                          <Meter pct={st.pct} label={`${st.pct}% of the average deck owned`} tone="discover" />
                        </span>
                      ) : (
                        <span className="own">{st === null ? 'No EDHREC deck yet' : 'Checking EDHREC…'}</span>
                      )}
                      <span className="cfoot">
                        <span>{[st?.decks != null ? `${st.decks.toLocaleString()} decks avg` : '', usd(c)].filter(Boolean).join(' · ')}</span>
                        {st && <span className={`cstate${ready ? ' ready' : ''}`}>{ready ? 'ALL OWNED' : `${st.missing} MISSING`}</span>}
                      </span>
                    </span>
                  </>
                )}
              </PressTile>
            </li>
          );
        })}
      </ul>
      {menu && (
        <TileMenu
          name={menu.c.name}
          at={menu}
          profile={s.profile}
          mine={s.mine}
          stat={stats.get(menu.c.key)}
          onOpen={() => (setOpenNo(menu.no), setOpen(menu.c.name))}
          onClose={() => setMenu(null)}
          onToast={setToast}
        />
      )}
        </>
      )}
      {toast && (
        <div className="toast" role="status">
          <span>{toast.text}</span>
          {toast.open && (
            <button type="button" onClick={() => (haptic('open'), openDeck(toast.open!), setToast(null))}>
              OPEN
            </button>
          )}
          {toast.undo && (
            <button type="button" onClick={() => (haptic('undo'), toast.undo!(), setToast(null))}>
              UNDO
            </button>
          )}
        </div>
      )}
    </main>
    </>
  );
}
