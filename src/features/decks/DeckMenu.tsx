import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { Deck } from '../../lib/db';
import { deckArtOf } from '../../lib/deckart';
import { deckColour, hsvHex } from '../../lib/deckcolor';
import { getDeckSnapshots, saveDeckSnapshot } from '../../lib/deckhistory';
import { deckArena, deckCsv, deckText, download } from '../../lib/export';
import { haptic } from '../../lib/haptics';
import { freeDeckName } from '../../lib/nav';
import { printingsOf } from '../../lib/scryfall';
import { addDeckTag, deleteDeck, duplicateDeck, removeDeckTag, renameDeck, setDeckActive, setDeckCmdrArt, setDeckColour } from '../../lib/decks';

export type MenuAt = { x: number; y: number; anchor?: DOMRect };

function ColourWheel({ value, onPick }: { value: string; onPick: (c: string) => void }) {
  const [hue, setHue] = useState(0);
  return (
    <span className="cwheel-wrap">
      <div
        className="cwheel"
        role="slider"
        tabIndex={0}
        aria-label="Deck colour picker: click to choose any colour, or use arrow keys to step hue"
        aria-valuemin={0}
        aria-valuemax={359}
        aria-valuenow={Math.round(hue)}
        aria-valuetext={value}
        onKeyDown={(e) => {
          const step = e.key === 'ArrowRight' || e.key === 'ArrowUp' ? 10 : e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? -10 : 0;
          if (!step) return;
          e.preventDefault();
          const h = (hue + step + 360) % 360;
          setHue(h);
          haptic('select');
          onPick(hsvHex(h, 1, 1));
        }}
      >
        <input
          type="color"
          className="cwheel-input"
          value={value}
          aria-label="Pick deck colour"
          onChange={(e) => onPick(e.target.value)}
        />
        <span className="cwheel-now" style={{ background: value }} aria-hidden="true" />
      </div>
      <code className="cwheel-val">{value.toUpperCase()}</code>
    </span>
  );
}

export function DeckMenu({
  deck,
  at,
  onClose,
  onDeleted,
  onOpen,
  onHistory,
  folders,
  currentFolder,
  onFolderChange,
}: {
  deck: Deck;
  at: MenuAt;
  onClose: () => void;
  onDeleted?: () => void;
  onOpen: (id: number) => void;
  onHistory?: () => void;
  folders?: string[];
  currentFolder?: string;
  onFolderChange?: (folder: string | null) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const file = (ext: string) => `${deck.name.replace(/[^\w-]+/g, '_')}.${ext}`;
  const [copied, setCopied] = useState(false);
  const canShare = typeof navigator.share === 'function' && matchMedia('(pointer: coarse)').matches;
  async function share() {
    const text = deckText(deck);
    if (canShare) {
      close();
      await navigator.share({ title: deck.name, text }).catch(() => {});
      return;
    }
    await navigator.clipboard?.writeText(text).catch(() => {});
    haptic('success');
    setCopied(true);
    setTimeout(close, 900);
  }
  const close = onClose;
  const [pos, setPos] = useState({ left: at.x, top: at.y });
  useLayoutEffect(() => {
    const r = ref.current!.getBoundingClientRect();
    const b = at.anchor;
    const left = Math.max(8, Math.min(b ? b.right - r.width : at.x, innerWidth - r.width - 8));
    const top = b ? (b.bottom + 8 + r.height > innerHeight - 8 ? Math.max(8, b.top - r.height - 8) : b.bottom + 8) : Math.max(8, Math.min(at.y, innerHeight - r.height - 8));
    setPos({ left, top });
  }, [at]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => e.key === 'Escape' && close();
    addEventListener('keydown', key);
    // Close when the page really moves. A scroll event can arrive a frame after the menu opened for a scroll that
    // happened before it (the browser sends scroll events on the next frame), and that one must not close it.
    const y0 = scrollY;
    const moved = () => Math.abs(scrollY - y0) > 4 && close();
    addEventListener('scroll', moved, { passive: true });
    return () => (removeEventListener('keydown', key), removeEventListener('scroll', moved));
  }, []);
  const act = (f: () => unknown) => () => (close(), f());
  // Commander art for this deck only: the same Scryfall printings as the card menu's CHANGE ARTWORK, loaded when opened.
  const [arts, setArts] = useState<Awaited<ReturnType<typeof printingsOf>> | null | 'loading'>(null);
  const art = deckArtOf(deck);
  const openArts = async () => {
    haptic('select');
    if (arts) return setArts(null);
    setArts('loading');
    setArts(await printingsOf(deck.commander!.split(' // ')[0]));
  };
  return (
    <>
      <div className="backdrop menuback" onClick={close} onContextMenu={(e) => (e.preventDefault(), close())} />
      <div ref={ref} className="cardmenu deckmenu" role="menu" aria-label={`${deck.name} options`} style={pos}>
        <div className="mh">{deck.name}</div>
        <ul>
          <li>
            <button
              role="menuitem"
              onClick={act(async () => {
                const want = prompt('Rename deck', deck.name)?.trim();
                if (!want || want === deck.name) return;
                const name = await freeDeckName(deck.profile, want, deck.id);
                if (name !== want && !confirm(`Another deck is already called "${want}". Use "${name}"?`)) return;
                haptic('success');
                await renameDeck(deck.id!, name);
              })}
            >
              <span className="cmenu-main">RENAME</span>
            </button>
          </li>
          <li>
            <button
              role="menuitem"
              onClick={act(async () => {
                const name = await freeDeckName(deck.profile, `${deck.name} (copy)`);
                haptic('success');
                onOpen(await duplicateDeck(deck, name));
                scrollTo({ top: 0, behavior: 'smooth' });
              })}
            >
              <span className="cmenu-main">DUPLICATE</span>
              <small className="cmenu-meta">copy to edit freely</small>
            </button>
          </li>
          <li>
            <button
              role="menuitem"
              onClick={act(() => {
                haptic(deck.inactive ? 'success' : 'tap');
                return setDeckActive(deck.id!, !!deck.inactive);
              })}
            >
              <span className="cmenu-main">{deck.inactive ? 'MARK ACTIVE' : 'MARK INACTIVE'}</span>
              <small className="cmenu-meta">{deck.inactive ? 'count cards as in use' : 'pause deck · free up copies'}</small>
            </button>
          </li>
          {deck.commander && deck.id && (
            <li>
              <button role="menuitem" aria-expanded={!!arts} onClick={openArts}>
                <span className="cmenu-main">CHANGE ART…</span>
                <small className="cmenu-meta">
                  {art ? `${art.set.toUpperCase()} ${art.cn} · ` : ''}commander printing {arts ? '▲' : '▼'}
                </small>
              </button>
              {arts === 'loading' && <p className="small artsload">Loading printings from Scryfall…</p>}
              {arts && arts !== 'loading' && (
                <ul className="artgrid" aria-label={`${deck.commander} printings`}>
                  {arts.length === 0 && <li className="small">Scryfall has no other printing.</li>}
                  {art && (
                    <li>
                      <button title="Back to the usual art" onClick={act(() => (haptic('tap'), setDeckCmdrArt(deck.id!, undefined)))}>
                        <span className="artreset">USUAL ART</span>
                        <small>RESET</small>
                      </button>
                    </li>
                  )}
                  {arts.map((p) => (
                    <li key={p.id}>
                      <button
                        aria-pressed={art?.id === p.id}
                        title={`${p.setName} #${p.cn}`}
                        onClick={act(() => {
                          if (!p.img) return;
                          haptic('success');
                          return setDeckCmdrArt(deck.id!, { name: deck.commander!, id: p.id, set: p.set, cn: p.cn, img: p.img, ...(p.back ? { back: p.back } : {}) });
                        })}
                      >
                        {p.img && <img src={p.img} alt={`${p.setName} #${p.cn}`} loading="lazy" />}
                        <small>
                          {p.set.toUpperCase()} {p.cn}
                        </small>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </li>
          )}
          <li className="colourrow">
            <span className="cl">
              DECK COLOUR <small>cards glow in it</small>
            </span>
            <ColourWheel value={deckColour(deck)} onPick={(c) => (haptic('select'), setDeckColour(deck.id!, c))} />
          </li>
          <li>
            <button
              role="menuitem"
              onClick={act(async () => {
                const val = prompt('Add a tag for this deck (e.g. casual, cedh, token, artifact):', '')?.trim().toLowerCase().slice(0, 30);
                if (!val) return;
                if (!(deck.tags ?? []).includes(val)) {
                  haptic('success');
                  await addDeckTag(deck, val);
                }
              })}
            >
              <span className="cmenu-main">+ ADD TAG</span>
              <small className="cmenu-meta">{deck.tags?.length ? deck.tags.map((t) => `#${t}`).join(', ') : 'organise your decks'}</small>
            </button>
          </li>
          {deck.tags && deck.tags.length > 0 && (
            <li className="cmenu-tags-row">
              <span className="cl">
                TAGS <small>tap to remove</small>
              </span>
              <div className="cmenu-tags-list">
                {deck.tags.map((t) => (
                  <button
                    key={t}
                    type="button"
                    className="cmenu-tag-item"
                    title={`Remove tag #${t}`}
                    onClick={act(async () => {
                      haptic('tap');
                      await removeDeckTag(deck, t);
                    })}
                  >
                    #{t} ✕
                  </button>
                ))}
              </div>
            </li>
          )}
          <li>
            <button role="menuitem" onClick={share}>
              <span className="cmenu-main">{copied ? 'COPIED TO CLIPBOARD' : canShare ? 'SHARE DECK' : 'COPY DECKLIST'}</span>
              <small className="cmenu-meta">{copied ? 'paste anywhere' : canShare ? 'send to friend' : 'Moxfield, chat…'}</small>
            </button>
          </li>
          <li className="sep" role="separator" />
          <li>
            <button role="menuitem" onClick={act(() => download(file('txt'), deckText(deck)))}>
              <span className="cmenu-main">EXPORT FOR MOXFIELD</span>
              <small className="cmenu-meta">.txt</small>
            </button>
          </li>
          <li>
            <button role="menuitem" onClick={act(() => (navigator.clipboard?.writeText(deckArena(deck)).catch(() => {}), haptic('success')))}>
              <span className="cmenu-main">COPY FOR MTG ARENA</span>
              <small className="cmenu-meta">import in Arena</small>
            </button>
          </li>
          <li>
            <button role="menuitem" onClick={act(() => download(file('csv'), deckCsv(deck), 'text/csv'))}>
              <span className="cmenu-main">EXPORT AS CSV</span>
              <small className="cmenu-meta">spreadsheet</small>
            </button>
          </li>
          <li className="sep" role="separator" />
          <li>
            <button
              role="menuitem"
              onClick={act(async () => {
                const snap = saveDeckSnapshot(deck, `Manual save (${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })})`);
                if (snap) haptic('success');
              })}
            >
              <span className="cmenu-main">CREATE SNAPSHOT</span>
              <small className="cmenu-meta">save current deck version</small>
            </button>
          </li>
          {deck.id && onHistory && (
            <li>
              <button role="menuitem" onClick={act(() => onHistory())}>
                <span className="cmenu-main">VERSION HISTORY</span>
                <small className="cmenu-meta">{getDeckSnapshots(deck.id).length} saved snapshots · diff &amp; restore</small>
              </button>
            </li>
          )}
          {deck.id && folders && folders.length > 0 && onFolderChange && (
            <li style={{ padding: '6px 12px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
              <span className="cmenu-meta">FOLDER</span>
              <select
                aria-label={`Assign folder for ${deck.name}`}
                value={currentFolder ?? ''}
                onChange={(e) => (onFolderChange(e.target.value || null), close())}
                style={{ maxWidth: 150 }}
              >
                <option value="">Unfiled</option>
                {folders.map((f) => (
                  <option key={f} value={f}>
                    {f}
                  </option>
                ))}
              </select>
            </li>
          )}
          <li className="sep" role="separator" />
          <li>
            <button
              role="menuitem"
              className="danger"
              onClick={act(async () => {
                if (confirm(`Delete deck "${deck.name}"?`)) {
                  await deleteDeck(deck.id!);
                  onDeleted?.();
                }
              })}
            >
              <span className="cmenu-main">DELETE DECK</span>
            </button>
          </li>
        </ul>
      </div>
    </>
  );
}
