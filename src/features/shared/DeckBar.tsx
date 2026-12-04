import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { Card } from '../../lib/db';
import { haptic } from '../../lib/haptics';
import { norm } from '../../lib/names';
import { SearchBox } from './ToolBar';
import { BarChips, Choice, DisplayBtn, FilterBtn, OneBar, Sheet } from './OneBar';

/*
 * THE ONE BAR on a deck's card list (Guillermo, Nov 28): a saved deck, the commander page and the Forge.
 *   FILTER  · SHOW (all / owned / missing), ONLY (game changers, price bands), plus the page's own section (the commander
 *             page's EDHREC deck: pins, themes, gear, price cap)
 *   search  · DECK | MINE: DECK finds cards in this deck; MINE opens the search of your own cards (it was + MY CARDS),
 *             carrying what you typed. On narrow phones the switch shrinks to MINE while you type, so the field has room.
 *   DISPLAY · view, card size, sort and grouping; named "GRID · M" / "LIST" / "COMPACT", a dot when sort or grouping is
 *             not the page's usual one.
 */

type Opt<T extends string> = readonly (readonly [T, string])[];
export type DeckView = 'grid' | 'stacks' | 'list' | 'compact';
type Zoom = 's' | 'm' | 'l';
type Chip = { key: string; label: string; off: () => unknown };
export type BarSheet = 'filter' | 'display' | null;

const VIEWS = [['stacks', '▥ STACKS'], ['grid', '▦ GRID'], ['list', '☰ TEXT'], ['compact', '≡ TABLE']] as const;
/** The view's name on the bar, the same word as in DISPLAY (☰ TEXT shows as TEXT, not "LIST"). */
const viewName = (v: string) => (VIEWS.find(([k]) => k === v)?.[1] ?? v).replace(/^\S+\s/, '');
const SIZES = [['s', 'S'], ['m', 'M'], ['l', 'L']] as const;

/** One setting: its value, its choices, what to call it, and the page's usual value (no dot, no chip). */
export type Setting<T extends string> = { value: T; options: Opt<T>; set: (v: T) => void; usual: T };

const nameOf = <T extends string>(s: Setting<T>) => s.options.find(([v]) => v === s.value)?.[1] ?? s.value;

/** Unified search shortcut inside the search box: one clean button to search your binder and add cards. */
function Scope({ onMine }: { onMine: () => void }) {
  return (
    // a press here never takes focus from the field first (on a phone that would shrink the switch under the finger)
    <span className="ob-scope" role="group" aria-label="Search my binder" onMouseDown={(e) => e.preventDefault()}>
      <button type="button" aria-label="Search my cards to add" title="Search your own cards and put them in this deck" onClick={() => (haptic('open'), onMine())}>
        + BINDER
      </button>
    </span>
  );
}

export function DeckBar({
  label,
  q,
  setQ,
  view,
  setView,
  zoom,
  setZoom,
  sort,
  group,
  show,
  only,
  shown,
  total,
  onMine,
  filterExtra,
  extraCount = 0,
  extraChips = [],
  extraReset,
  sheet,
  onSheet,
  footExtra,
  quickAdd,
  groupOrder,
}: {
  label: string;
  q: string;
  setQ: (v: string) => void;
  view: DeckView;
  setView: (v: DeckView) => void;
  zoom: Zoom;
  setZoom: (v: Zoom) => void;
  sort: Setting<string>;
  group?: Setting<string>;
  show: Setting<string>;
  only: Setting<string>;
  /** cards left after the filters and the search, and in the whole list */
  shown: number;
  total: number;
  /** MINE: open the search of my own cards with what was typed */
  onMine?: (typed: string) => void;
  /** the page's own FILTER section (the commander page's EDHREC deck) */
  filterExtra?: ReactNode;
  extraCount?: number;
  extraChips?: Chip[];
  extraReset?: () => void;
  /** which sheet is open, kept by the page when the bar can be rebuilt under it (the commander page reloads
   *  EDHREC's deck when a theme or gear changes; the sheet stays open through it) */
  sheet?: BarSheet;
  onSheet?: (s: BarSheet) => void;
  /** a commit button of the page's own FILTER section, on the footer between RESET and SHOW N (APPLY PINS) */
  footExtra?: ReactNode;
  /** Optional Quick-Add integration merged directly into the main search bar (Ctrl + '). */
  quickAdd?: { binder: Card[]; deckNames: Set<string>; onAdd: (name: string) => void };
  /** your own order of the groups (drag a group's title): RESET in DISPLAY puts the usual order back */
  groupOrder?: { custom: boolean; reset: () => void };
}) {
  const [own, setOwn] = useState<BarSheet>(null);
  const [qaOpen, setQaOpen] = useState(false);
  useEffect(() => {
    if (!quickAdd) return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === "'") {
        e.preventDefault();
        const input = document.querySelector<HTMLInputElement>('.onebar input[type="search"]');
        input?.focus();
        setQaOpen(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [quickAdd]);
  const qaMatches = useMemo(() => {
    if (!quickAdd || !qaOpen) return [];
    const term = norm(q);
    if (term.length < 2) return [];
    const seen = new Set<string>();
    const out: Card[] = [];
    for (const c of quickAdd.binder) {
      if (seen.has(c.key)) continue;
      if (c.key.includes(term) || (c.type ?? '').toLowerCase().includes(term)) {
        seen.add(c.key);
        out.push(c);
        if (out.length >= 6) break;
      }
    }
    return out;
  }, [quickAdd, qaOpen, q]);
  const open = onSheet ? (sheet ?? null) : own;
  const setOpen = onSheet ?? setOwn;
  const close = useCallback(() => setOpen(null), [setOpen]);
  const n = (show.value !== show.usual ? 1 : 0) + (only.value !== only.usual ? 1 : 0) + extraCount;
  const reset = () => (haptic('select'), show.set(show.usual), only.set(only.usual), extraReset?.());
  const changed = [sort.value !== sort.usual ? `sorted ${nameOf(sort).toLowerCase()}` : '', group && group.value !== group.usual ? `grouped by ${nameOf(group).toLowerCase()}` : '', groupOrder?.custom ? 'groups in your order' : ''].filter(Boolean).join(', ');
  const chips: Chip[] = [
    ...extraChips,
    ...(show.value !== show.usual ? [{ key: 'show', label: nameOf(show), off: () => show.set(show.usual) }] : []),
    ...(only.value !== only.usual ? [{ key: 'only', label: nameOf(only), off: () => only.set(only.usual) }] : []),
  ];
  return (
    <>
      <div
        className="os-quickadd"
        onFocus={() => quickAdd && setQaOpen(true)}
        onBlur={() => setTimeout(() => setQaOpen(false), 160)}
      >
        <OneBar
          label={label}
          filter={<FilterBtn what="cards" count={n} open={open === 'filter'} onClick={() => setOpen('filter')} />}
          search={<SearchBox q={q} setQ={(v) => (setQ(v), quickAdd && setQaOpen(true))} placeholder={quickAdd ? "search or quick add (Ctrl+')_" : 'search_'} ariaLabel="Search this deck" after={onMine ? <Scope onMine={() => onMine(q)} /> : undefined} />}
          display={<DisplayBtn now={view === 'grid' || view === 'stacks' ? `${viewName(view)} · ${zoom.toUpperCase()}` : viewName(view)} open={open === 'display'} onClick={() => setOpen('display')} changed={changed || undefined} />}
        />
        {quickAdd && qaMatches.length > 0 && (
          <ul className="os-qa-pop" role="listbox" aria-label="Quick add from binder">
            {qaMatches.map((c) => {
              const inDeck = quickAdd.deckNames.has(c.key);
              return (
                <li key={c.key} role="option" aria-selected={false}>
                  <button
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      haptic('select');
                      quickAdd.onAdd(c.name);
                      setQ('');
                      setQaOpen(false);
                    }}
                  >
                    {c.img && <img src={c.img} alt="" loading="lazy" />}
                    <span className="os-qa-meta">
                      <b>{c.name}</b>
                      <small>{c.type}</small>
                    </span>
                    <span className={`os-qa-badge${inDeck ? ' in' : ''}`}>{inDeck ? 'IN DECK' : '+ ADD'}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
      {onMine && q.trim().length >= 2 && (
        <button type="button" className="os-unified-add" onClick={() => (haptic('open'), onMine(q))}>
          <span>NOT IN DECK?</span> <b>+ SEARCH &ldquo;{q.trim()}&rdquo; IN MY BINDER →</b>
        </button>
      )}
      <BarChips chips={chips} clear={reset} shown={shown} total={total} oneRow />
      {open === 'filter' && (
        <Sheet
          title="FILTER CARDS"
          seed={53}
          label="Filter cards"
          className="dkfsheet"
          onClose={close}
          foot={
            <>
              <button type="button" className="u-btn ghost" disabled={!n} onClick={reset}>
                RESET
              </button>
              {footExtra}
              <button type="button" className="u-btn primary" onClick={close}>
                SHOW {shown.toLocaleString()} {shown === 1 ? 'CARD' : 'CARDS'}
              </button>
            </>
          }
        >
          <Choice label="Show" now={nameOf(show)} value={show.value} options={show.options} onChange={show.set} />
          <Choice label="Only" now={nameOf(only)} value={only.value} options={only.options} onChange={only.set} />
          {filterExtra}
        </Sheet>
      )}
      {open === 'display' && (
        <Sheet
          title="DISPLAY"
          seed={55}
          label="Display"
          onClose={close}
          foot={
            <button type="button" className="u-btn primary" onClick={close}>
              DONE
            </button>
          }
        >
          <Choice label="View" now={view.toUpperCase()} value={view} options={VIEWS} onChange={setView} />
          {(view === 'grid' || view === 'stacks') && <Choice label="Card size" now={zoom.toUpperCase()} value={zoom} options={SIZES} onChange={setZoom} />}
          <Choice label="Sort" now={nameOf(sort)} value={sort.value} options={sort.options} onChange={sort.set} />
          {group && <Choice label="Group" now={nameOf(group)} value={group.value} options={group.options} onChange={group.set} />}
          {groupOrder && <GroupOrderRow {...groupOrder} />}
          <div className="fs-group">
            <span className="lbl">Card Data</span>
            <span className="fs-row">
              <button
                type="button"
                className="u-chip"
                aria-pressed={!document.documentElement.classList.contains('hide-card-prices')}
                onClick={(e) => {
                  haptic('select');
                  const next = document.documentElement.classList.toggle('hide-card-prices');
                  e.currentTarget.setAttribute('aria-pressed', String(!next));
                }}
              >
                PRICE TAGS
              </button>
              <button
                type="button"
                className="u-chip"
                aria-pressed={!document.documentElement.classList.contains('hide-card-mana')}
                onClick={(e) => {
                  haptic('select');
                  const next = document.documentElement.classList.toggle('hide-card-mana');
                  e.currentTarget.setAttribute('aria-pressed', String(!next));
                }}
              >
                MANA COST
              </button>
            </span>
          </div>
        </Sheet>
      )}
    </>
  );
}

/** DISPLAY: how to move the groups, and RESET once you have moved one (back to the usual order). */
export function GroupOrderRow({ custom, reset }: { custom: boolean; reset: () => void }) {
  return (
    <div className="fs-group grouporder">
      <span className="lbl">Group order</span>
      <span className="fs-row">
        <small className="go-how">{custom ? 'Yours. ' : ''}Drag a group by its title to move it (on touch: hold, then drag).</small>
        {custom && (
          <button type="button" className="u-chip" onClick={reset}>
            RESET ORDER
          </button>
        )}
      </span>
    </div>
  );
}
