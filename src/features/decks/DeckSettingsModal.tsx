import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { db, type Deck } from '../../lib/db';
import { haptic } from '../../lib/haptics';
import { Ransom } from '../shared/zine';

/**
 * Unified Deck Settings sheet (Archidekt-inspired):
 * Edit Deck Name, Active vs. Theorycrafted status, Copy Policy (Shared vs. Reserved), and Delete Deck.
 */
export function DeckSettingsModal({
  deck,
  onClose,
  onDeleted,
  onToast,
}: {
  deck: Deck;
  onClose: () => void;
  onDeleted: () => void;
  onToast: (msg: string) => void;
}) {
  const [name, setName] = useState(deck.name);
  const [inactive, setInactive] = useState(!!deck.inactive);
  const [alloc, setAlloc] = useState<'shared' | 'reserved'>(deck.alloc === 'reserved' ? 'reserved' : 'shared');

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!deck.id) return;
    const clean = name.trim() || deck.name;
    haptic('success');
    await db.decks.update(deck.id, { name: clean, inactive, alloc, updated: Date.now() });
    onToast('Deck settings saved');
    onClose();
  };

  const remove = async () => {
    if (!deck.id) return;
    if (!confirm(`Delete "${deck.name}"? This removes the deck list (your binder cards stay untouched).`)) return;
    haptic('undo');
    await db.decks.delete(deck.id);
    onClose();
    onDeleted();
  };

  return createPortal(
    <>
      <div className="backdrop fbackdrop" onClick={onClose} />
      <div className="fsheet2 os-dsettings" role="dialog" aria-modal="true" aria-label="Deck settings">
        <div className="nh">
          <Ransom text="DECK SETTINGS" size={22} seed={63} />
          <button type="button" className="close" onClick={onClose} aria-label="Close deck settings">
            ✕
          </button>
        </div>
        <form className="os-ds-form" onSubmit={save}>
          <label className="os-ds-field">
            <span>DECK NAME</span>
            <input type="text" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} />
          </label>
          <div className="os-ds-toggles">
            <label className="os-ds-check">
              <input type="checkbox" checked={inactive} onChange={(e) => setInactive(e.target.checked)} />
              <span>
                <b>THEORYCRAFTED / INACTIVE</b>
                <small>Cards in this deck won&apos;t count as &ldquo;in use&rdquo; in Collection</small>
              </span>
            </label>
            <label className="os-ds-check">
              <input
                type="checkbox"
                checked={alloc === 'reserved'}
                onChange={(e) => setAlloc(e.target.checked ? 'reserved' : 'shared')}
              />
              <span>
                <b>RESERVE PHYSICAL COPIES</b>
                <small>Lock owned copies to this deck so other reserved decks flag shortfalls</small>
              </span>
            </label>
          </div>
          <div className="os-ds-foot">
            <button type="button" className="u-btn ghost os-ds-del" onClick={remove}>
              DELETE DECK
            </button>
            <button type="submit" className="u-btn primary">
              SAVE CHANGES
            </button>
          </div>
        </form>
      </div>
    </>,
    document.body,
  );
}
