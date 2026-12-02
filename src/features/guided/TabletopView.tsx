import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { haptic } from '../../lib/haptics';
import type { Card, DeckCard } from '../../lib/db';
import { norm } from '../../lib/names';
import {
  BASIC_LAND_FOR,
  MOVABLE_PILES,
  groupForTabletop,
  withBasicFallback,
  type PileMoves,
  type TabletopGroupBy,
  type TabletopPlacement,
  type TabletopStackStyle,
} from './guidedState';
import s from './GuidedBuilder.module.css';

interface TabletopViewProps {
  cards: DeckCard[];
  commander?: string;
  partner?: string;
  identity: readonly string[];
  groupBy: TabletopGroupBy;
  onGroupBy: (mode: TabletopGroupBy) => void;
  cardOf: (name: string) => Pick<Card, 'type' | 'text' | 'cmc' | 'mana' | 'ci' | 'usd' | 'img'> | undefined;
  onAdjustCard: (name: string, delta: number) => void;
  /** Your own counts by pile id (plan phase 3). */
  pileTargets?: Readonly<Record<string, [number, number] | undefined>>;
  /** Your Tabletop moves (plan phase 2) and how to make one: `home` is the pile the card would sit in anyway. */
  moves?: Readonly<PileMoves>;
  onMoveCard?: (name: string, pile: string, home: string) => void;
}

const MOVABLE = new Set<string>(MOVABLE_PILES);
/** Touch: hold this long without moving to pick a card up (shorter would fight scrolling). */
const HOLD_MS = 350;

interface Press {
  id: number;
  name: string;
  from: string;
  home: string;
  x0: number;
  y0: number;
  mouse: boolean;
  started: boolean;
  timer?: number;
}

export function TabletopView({
  cards,
  commander,
  partner,
  identity,
  groupBy,
  onGroupBy,
  cardOf,
  onAdjustCard,
  pileTargets,
  moves,
  onMoveCard,
}: TabletopViewProps) {
  const [placement, setPlacement] = useState<TabletopPlacement>('primary');
  const [stackStyle, setStackStyle] = useState<TabletopStackStyle>('compact');

  const resolve = withBasicFallback(cardOf);
  const piles = groupForTabletop(cards, resolve, groupBy, commander, partner, placement, pileTargets, moves);

  // Plan phase 2: drag a card between the role piles. Mouse: drag. Touch: hold, then drag (a quick tap still takes
  // one copy out, as before; a hold without moving opens MOVE TO). Keyboard: M on a focused card opens MOVE TO.
  const canMove = groupBy === 'categories' && !!onMoveCard;
  const [drag, setDrag] = useState<{ name: string; from: string; x: number; y: number; over?: string } | null>(null);
  const [menu, setMenuState] = useState<{ name: string; from: string; home: string } | null>(null);
  // MOVE TO opens right under the finger, so the tap that ends the hold must not land on one of its buttons.
  const menuAt = useRef(0);
  const setMenu = (m: { name: string; from: string; home: string } | null, underFinger = false) => (
    (menuAt.current = m && underFinger ? Date.now() : 0), setMenuState(m)
  );
  const settled = () => Date.now() - menuAt.current > 400;
  const press = useRef<Press | null>(null);
  const dragging = useRef(false);
  const swallowClick = useRef(false);
  useEffect(() => {
    // While a card is held, the page must not scroll under the finger.
    const hold = (e: TouchEvent) => dragging.current && e.cancelable && e.preventDefault();
    document.addEventListener('touchmove', hold, { passive: false });
    return () => document.removeEventListener('touchmove', hold);
  }, []);
  // Near the top or bottom edge while dragging, the page scrolls so a far pile can be reached (phones: one column).
  const lastY = useRef(0);
  const dragOn = !!drag;
  useEffect(() => {
    if (!dragOn) return;
    let raf = 0;
    const tick = () => {
      const y = lastY.current;
      const edge = 72;
      const dy = y < edge ? -Math.ceil((edge - y) / 6) : y > innerHeight - edge ? Math.ceil((y - (innerHeight - edge)) / 6) : 0;
      if (dy) scrollBy(0, dy);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [dragOn]);
  const pileAt = (x: number, y: number) => (document.elementFromPoint(x, y)?.closest('[data-pile]') as HTMLElement | null)?.dataset.pile;
  const pickUp = (p: Press, el: Element, x: number, y: number) => {
    p.started = true;
    dragging.current = true;
    setMenu(null);
    haptic('select');
    try {
      el.setPointerCapture(p.id);
    } catch {
      /* the pointer may already be gone */
    }
    lastY.current = y;
    setDrag({ name: p.name, from: p.from, x, y, over: p.from });
  };
  const endPress = () => {
    if (press.current?.timer) clearTimeout(press.current.timer);
    press.current = null;
    dragging.current = false;
    setDrag(null);
  };
  const dragProps = (name: string, from: string, home: string) =>
    canMove && MOVABLE.has(from)
      ? {
          onPointerDown: (e: ReactPointerEvent<HTMLElement>) => {
            if (e.button !== 0) return;
            const el = e.currentTarget;
            const p: Press = { id: e.pointerId, name, from, home, x0: e.clientX, y0: e.clientY, mouse: e.pointerType === 'mouse', started: false };
            press.current = p;
            if (!p.mouse) p.timer = window.setTimeout(() => press.current === p && pickUp(p, el, p.x0, p.y0), HOLD_MS);
          },
          onPointerMove: (e: ReactPointerEvent<HTMLElement>) => {
            const p = press.current;
            if (!p || p.id !== e.pointerId) return;
            const far = Math.hypot(e.clientX - p.x0, e.clientY - p.y0);
            if (!p.started) {
              if (p.mouse && far > 6) pickUp(p, e.currentTarget, e.clientX, e.clientY);
              else if (!p.mouse && far > 10) endPress(); // a scroll, not a hold
              return;
            }
            lastY.current = e.clientY;
            setDrag((d) => d && { ...d, x: e.clientX, y: e.clientY, over: pileAt(e.clientX, e.clientY) });
          },
          onPointerUp: (e: ReactPointerEvent<HTMLElement>) => {
            const p = press.current;
            if (!p || p.id !== e.pointerId) return;
            const started = p.started;
            const still = Math.hypot(e.clientX - p.x0, e.clientY - p.y0) <= 10;
            const over = started ? pileAt(e.clientX, e.clientY) : undefined;
            endPress();
            if (!started) return; // a plain tap: the click below does what it always did
            swallowClick.current = true;
            if (!p.mouse && still) setMenu({ name, from, home }, true);
            else if (over && MOVABLE.has(over) && over !== from) { haptic('success'); onMoveCard!(name, over, home); }
          },
          onPointerCancel: (e: ReactPointerEvent<HTMLElement>) => {
            // A long press can end as a cancel (the browser's own press menu): a hold that never moved opens MOVE TO.
            const p = press.current;
            const held = !!p && p.started && !p.mouse && Math.hypot(e.clientX - p.x0, e.clientY - p.y0) <= 10;
            endPress();
            if (held) { swallowClick.current = true; setMenu({ name, from, home }, true); }
          },
          onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
          onKeyDown: (e: React.KeyboardEvent) => {
            if (e.key === 'm' || e.key === 'M') { e.preventDefault(); setMenu({ name, from, home }); }
          },
          'aria-keyshortcuts': 'M',
        }
      : {};
  const leadSet = new Set([commander, partner].filter(Boolean).map((n) => norm(n!)));

  const colorBasics = identity
    .filter((c): c is 'W' | 'U' | 'B' | 'R' | 'G' => c in BASIC_LAND_FOR)
    .map((c) => BASIC_LAND_FOR[c]);
  const basicPool = colorBasics.length > 0 ? colorBasics : ['Wastes'];

  const qtyOf = (name: string) => cards.find((c) => norm(c.name) === norm(name))?.qty ?? 0;

  return (
    <div className={s.tabletopCanvas}>
      <div className={s.tabletopToolbar}>
        <div className={s.dialGroup}>
          <span className={s.dialLabel}>Group by</span>
          <div className={s.seg} role="group" aria-label="Tabletop group by">
            {(
              [
                ['categories', 'Categories'],
                ['type', 'Card Type'],
                ['mv', 'Mana Value'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                className={s.segBtn}
                aria-pressed={groupBy === id}
                onClick={() => onGroupBy(id)}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {groupBy === 'categories' && (
          <div className={s.dialGroup}>
            <span className={s.dialLabel}>Placement</span>
            <div className={s.seg} role="group" aria-label="Card placement mode">
              <button
                type="button"
                className={s.segBtn}
                aria-pressed={placement === 'primary'}
                onClick={() => setPlacement('primary')}
              >
                Primary
              </button>
              <button
                type="button"
                className={s.segBtn}
                aria-pressed={placement === 'all'}
                onClick={() => setPlacement('all')}
              >
                All Roles
              </button>
            </div>
          </div>
        )}

        <div className={s.dialGroup}>
          <span className={s.dialLabel}>Stack</span>
          <div className={s.seg} role="group" aria-label="Tabletop stack style">
            <button
              type="button"
              className={s.segBtn}
              aria-pressed={stackStyle === 'compact'}
              onClick={() => setStackStyle('compact')}
            >
              Compact
            </button>
            <button
              type="button"
              className={s.segBtn}
              aria-pressed={stackStyle === 'art'}
              onClick={() => setStackStyle('art')}
            >
              Art
            </button>
          </div>
        </div>

        <div className={s.basicsBar} aria-label="Basic land steppers">
          {basicPool.map((land) => {
            const count = qtyOf(land);
            return (
              <div key={land} className={s.basicStepper}>
                <span>{land}</span>
                <button
                  type="button"
                  className={s.miniBtn}
                  aria-label={`Remove one ${land}`}
                  disabled={count === 0}
                  onClick={() => onAdjustCard(land, -1)}
                >
                  -
                </button>
                <span>{count}</span>
                <button
                  type="button"
                  className={s.miniBtn}
                  aria-label={`Add one ${land}`}
                  onClick={() => onAdjustCard(land, 1)}
                >
                  +
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {canMove && (
        <p className={s.mutedNote} data-testid="move-hint">
          Hold a card and drag it to another pile (with a keyboard, press M on it). Moving changes this table only: the
          step counts still read each card&apos;s rules text.
        </p>
      )}

      <div className={s.pilesGrid}>
        {piles.map((pile) => {
          const hitTarget =
            pile.target && pile.count >= pile.target[0] && pile.count <= pile.target[1];
          const dropOk = !!drag && drag.over === pile.id && MOVABLE.has(pile.id) && drag.from !== pile.id;
          return (
            <section
              key={pile.id}
              className={`${s.pile} ${dropOk ? s.pileDropOk : ''} ${drag && MOVABLE.has(pile.id) && drag.from !== pile.id ? s.pileDropZone : ''}`}
              aria-label={`${pile.label} pile`}
              data-pile={pile.id}
            >
              <header className={s.pileHead}>
                <span>{pile.label}</span>
                <span className={hitTarget ? s.pileCountOk : undefined}>
                  {pile.count}
                  {pile.target ? ` / ${pile.target[0] === pile.target[1] ? pile.target[0] : `${pile.target[0]}–${pile.target[1]}`}` : ''}
                </span>
              </header>

              {pile.cards.length === 0 ? (
                <p className={s.mutedNote}>Empty pile</p>
              ) : (
                <div className={s.pileStack}>
                  {pile.cards.map((entry) => {
                    const isLead = leadSet.has(norm(entry.name));
                    const meta = resolve(entry.name);
                    const home = pile.movedFrom?.[norm(entry.name)] ?? pile.id;
                    const movedIn = home !== pile.id;
                    const movable = canMove && MOVABLE.has(pile.id) && !isLead;
                    return (
                      <button
                        key={`${pile.id}-${entry.name}`}
                        type="button"
                        className={`${s.pileCard} ${movable ? s.pileCardMovable : ''} ${drag?.name === entry.name ? s.pileCardLifted : ''}`}
                        title={isLead ? 'Commander' : movable ? `Tap to remove 1x ${entry.name}; hold and drag (or press M) to move it` : `Click to remove 1x ${entry.name}`}
                        disabled={isLead}
                        onClick={() => {
                          if (swallowClick.current) return void (swallowClick.current = false);
                          onAdjustCard(entry.name, -1);
                        }}
                        {...(movable ? dragProps(entry.name, pile.id, home) : {})}
                      >
                        <span className={stackStyle === 'art' ? s.pileCardArt : undefined}>
                          {stackStyle === 'art' && meta?.img && (
                            <img
                              className={s.pileThumb}
                              src={meta.img.replace('/small/', '/art_crop/')}
                              alt=""
                              loading="lazy"
                            />
                          )}
                          <span>
                            {entry.qty > 1 ? `${entry.qty}x ` : ''}
                            {entry.name}
                          </span>
                        </span>
                        <span className={s.pileCardMv}>
                          {movedIn && <span className={s.movedTag} title={`You moved it here from ${home}`}>MOVED · </span>}
                          {isLead ? 'CMD' : meta?.cmc != null ? `${meta.cmc}` : ''}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}

              {menu && menu.from === pile.id && (
                <div className={s.moveMenu} role="group" aria-label={`Move ${menu.name}`}>
                  <span className={s.dialLabel}>Move {menu.name} to</span>
                  {MOVABLE_PILES.filter((id) => id !== menu.from).map((id, i) => (
                    <button
                      key={id}
                      type="button"
                      className={s.moveBtn}
                      autoFocus={i === 0}
                      onClick={() => {
                        if (!settled()) return;
                        haptic('success');
                        onMoveCard?.(menu.name, id, menu.home);
                        setMenu(null);
                      }}
                    >
                      {id}
                      {id === menu.home ? ' (back)' : ''}
                    </button>
                  ))}
                  <button type="button" className={s.moveBtn} onClick={() => settled() && setMenu(null)}>
                    Cancel
                  </button>
                </div>
              )}
            </section>
          );
        })}
      </div>

      {drag && (
        <div className={s.dragGhost} style={{ left: drag.x, top: drag.y }} aria-hidden="true">
          {drag.name}
        </div>
      )}
    </div>
  );
}
