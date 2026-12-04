import { useRef, type ReactNode } from 'react';
import { statusOf } from '../../lib/compare';
import type { Card } from '../../lib/db';
import { dragEnd, dragStart } from '../../lib/drag';
import { haptic } from '../../lib/haptics';
import { norm } from '../../lib/names';
import { PriceLink, Thumb } from './CardPreview';
import type { Shared } from './helpers';
import { ManaSymbol } from './Mana';
import { costSymbols } from '../../lib/mana';

/**
 * After a press and hold opens a menu, the finger lifting off still ends in a click, and that click lands on whatever
 * the new menu now puts under the finger: its backdrop (the menu closed again at once) or one of its items (it ran).
 * Which one depended on where the menu landed, so the hold seemed to work on some tiles and not others. This swallows
 * that one click, wherever it lands; the next press starts clean.
 */
function swallowReleaseClick() {
  let timer: number | undefined;
  const stop = (e: Event) => (e.stopPropagation(), e.preventDefault(), done());
  const later = () => (clearTimeout(timer), (timer = window.setTimeout(done, 400)));
  function done() {
    clearTimeout(timer);
    removeEventListener('click', stop, true);
    removeEventListener('pointerdown', done, true);
    removeEventListener('pointerup', later, true);
    removeEventListener('pointercancel', later, true);
  }
  addEventListener('click', stop, true);
  addEventListener('pointerdown', done, true); // a new press: nothing left to swallow
  addEventListener('pointerup', later, true); // the release's click follows its pointerup at once; give up soon after
  addEventListener('pointercancel', later, true);
}

/** Right-click or 0.5s press-and-hold opens a card menu at that spot. */
export function useMenuPress(onMenu?: (x: number, y: number) => void) {
  const timer = useRef<number>(undefined);
  const start = useRef<{ x: number; y: number } | null>(null);
  if (!onMenu) return {};
  const cancel = () => (clearTimeout(timer.current), (start.current = null));
  return {
    onContextMenu: (e: React.MouseEvent) => {
      e.preventDefault();
      cancel();
      // a phone's own press and hold ends here, and its release can click the menu the same way (never for the mouse or the
      // keyboard's menu key: their next click is a real one)
      if ((e.nativeEvent as PointerEvent).pointerType === 'touch') swallowReleaseClick();
      if (e.clientX === 0 && e.clientY === 0) {
        const r = e.currentTarget.getBoundingClientRect();
        return onMenu(r.left + r.width / 2, r.top + r.height / 2);
      }
      onMenu(e.clientX, e.clientY);
    },
    onPointerDown: (e: React.PointerEvent) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      start.current = { x: e.clientX, y: e.clientY };
      timer.current = window.setTimeout(() => {
        swallowReleaseClick();
        haptic('open');
        onMenu(start.current!.x, start.current!.y);
      }, 500);
    },
    onPointerMove: (e: React.PointerEvent) => start.current && Math.hypot(e.clientX - start.current.x, e.clientY - start.current.y) > 10 && cancel(),
    onPointerUp: cancel,
    onPointerCancel: cancel,
  };
}

/** Mana cost drawn with Scryfall's real mana symbols (colour identity rule); the cost is also said in words. */
export function ManaPips({ mana, size = 15 }: { mana?: string; size?: number }) {
  const syms = costSymbols(mana);
  if (!syms.length) return null;
  return (
    <span className="manapips" role="img" aria-label={`Mana cost: ${mana}`}>
      {syms.map((p, i) => (
        <ManaSymbol key={i} sym={p} size={size} quiet className="manapip" />
      ))}
    </span>
  );
}

/**
 * The card menu button, one look in every view and section (Guillermo, Dec 4: "should look like Moxfield"): a small dark
 * square with a down caret, hidden until the card is pointed at (mouse) or selected (a tap, or keyboard focus). It sits
 * on the art, never on the name, mana cost, type line or rules text. Right-click and press-and-hold open the same menu.
 * Styles: src/styles/os/os-18-card-menu.layer.css.
 */
export function CardMoreButton({ name, onMenu, className }: { name: string; onMenu: (x: number, y: number) => void; className?: string }) {
  return (
    <button
      type="button"
      className={`morebtn cardmore${className ? ` ${className}` : ''}`}
      aria-label={`More for ${name}`}
      aria-haspopup="menu"
      title="More (right-click or hold works too)"
      onClick={(e) => {
        e.stopPropagation();
        const r = e.currentTarget.getBoundingClientRect();
        haptic('open');
        onMenu(r.left, r.bottom);
      }}
    >
      <svg className="cardmore-ico" viewBox="0 0 12 12" width="12" height="12" aria-hidden="true" focusable="false">
        <path d="M2.5 4.25 6 7.75l3.5-3.5" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </button>
  );
}

const dragProps = (name: string, on?: boolean) => (on ? { draggable: true, onDragStart: (e: React.DragEvent) => dragStart(e, name, 'deck'), onDragEnd: dragEnd } : {});

export interface CardRowProps {
  drag?: boolean;
  markText?: string;
  quiet?: boolean;
  eager?: boolean;
  onMenu?: (x: number, y: number) => void;
  foil?: boolean;
  name: string;
  img?: string;
  card?: Card;
  s: Shared;
  note?: ReactNode;
  marker?: string;
  onOpen?: () => void;
  onClose?: () => void;
  children?: ReactNode;
}

/** List row representation of a deck card. */
export function CardLine({ name, img, card, s, note, marker, markText, quiet, onOpen, onMenu, foil, drag, children }: CardRowProps) {
  const st = statusOf(name, s.mine, s.other);
  const press = useMenuPress(onMenu);
  const ownQty = s.mine.get(norm(name)) ?? 0;

  return (
    <li className={`zrow ${st}${onMenu ? ' hasmenu' : ''}`} data-card={name} tabIndex={onMenu ? -1 : undefined} onClick={onOpen} {...press} {...dragProps(name, drag)}>
      <Thumb src={card?.img ?? img} back={card?.back} className={`thumb xart${foil ? ' foil' : ''}`} name={name} onPick={st !== 'owned' ? onOpen : undefined} />
      <span className="info">
        <span className="zrow-head">
          <span className="nm">{name}</span>
          <ManaPips mana={card?.mana} />
          {card?.type && <span className="zrow-type">{card.type}</span>}
        </span>
        <span className="zrow-sub">
          {st === 'owned' && (
            <span className="zrow-owned-badge">
              <span className="zrow-check">✓</span> OWNED{ownQty > 0 ? <span className="zrow-binder-qty"> · {ownQty} in binder</span> : ''}
            </span>
          )}
          {st === 'missing' && <span className="zrow-missing-badge">MISSING · NEEDS 1</span>}
          {st === 'other' && <span className="tagother">in {s.otherName}</span>}
          {(markText ?? marker) && <span className="swapmark">{markText ?? `↔ for ${marker}`}</span>}
          {card?.legal === false && (
            <span className="bannedtag" title="Not legal in Commander (Scryfall)">
              BANNED
            </span>
          )}
          {note && <span className="note">{note}</span>}
          {st === 'missing' && <span className="sr">(missing)</span>}
        </span>
      </span>
      <span className="acts">
        <PriceLink card={card} tape={name} />
        {onOpen && (
          <button
            className={`swapbtn${quiet ? ' quiet' : ''}`}
            onClick={(e) => (e.stopPropagation(), onOpen())}
            aria-label={marker ? `Swap ${name} (in place of ${marker})` : `Swap ${name}`}
            title="Swap or pin"
          >
            <span className="swap-icon">{quiet ? '⇄' : '↺'}</span>
            <span className="swap-lbl">SWAP</span>
          </button>
        )}
        {onMenu && <CardMoreButton name={name} onMenu={onMenu} />}
      </span>
      {children}
    </li>
  );
}

/** Grid tile representation of a deck card. */
export function CardTile({ name, img, card, s, note, marker, markText, eager, onOpen, onMenu, foil, drag, children }: CardRowProps) {
  const st = statusOf(name, s.mine, s.other);
  const src = (card?.img ?? img)?.replace('/small/', '/normal/');
  const press = useMenuPress(onMenu);
  return (
    <li className={`ztile ${st}${onMenu ? ' hasmenu' : ''}`} data-card={name} onClick={onOpen} tabIndex={onOpen ? undefined : 0} {...press} {...dragProps(name, drag)}>
      <Thumb src={src} back={card?.back} eager={eager} className={`timg xart${foil ? ' foil' : ''}`} name={name} onPick={st !== 'owned' ? onOpen : undefined} />
      {card?.legal === false && (
        <span className="bannedtape" title="Not legal in Commander (Scryfall)">
          BANNED
        </span>
      )}
      <span className="tname">
        {name}
        {st === 'missing' && <span className="sr">(missing)</span>}
      </span>
      {note && <span className="tnote">{note}</span>}
      {(markText ?? marker) && <span className="swapmark">{markText ?? `↔ for ${marker}`}</span>}
      {st === 'other' && <span className="tagother">in {s.otherName}</span>}
      <span className="tacts">
        {onOpen && (
          <button className="swapbtn tilehit" onClick={(e) => (e.stopPropagation(), onOpen())} aria-label={marker ? `Swap ${name} (in place of ${marker})` : `Swap ${name}`} title="Swap or pin">
            <span className="sr">Swap</span>
          </button>
        )}
        {onMenu && <CardMoreButton name={name} onMenu={onMenu} />}
      </span>
      <PriceLink card={card} tape={name} />
      {children}
    </li>
  );
}
