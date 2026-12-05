import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../lib/db';
import { createPackage, deletePackage, newestFirst, packagesReady, type CardPackage } from '../../lib/packages';
import { haptic } from '../../lib/haptics';
import { Ransom } from '../shared/zine';

/**
 * Reusable Card Packages modal:
 * Save a role (e.g. Ramp, Draw, Removal) or custom card list as a reusable package and drop it into any deck in 1 click.
 * Packages are kept in the app's database and sync between devices with the binders and decks (lib/packages).
 */
export function DeckPackagesModal({
  roleBuckets,
  onApply,
  onClose,
}: {
  roleBuckets: { label: string; cards: string[] }[];
  onApply: (pkg: CardPackage) => void;
  onClose: () => void;
}) {
  // Live: a package made or deleted on another device shows up here as soon as sync brings it.
  const pkgs = useLiveQuery(async () => newestFirst(await db.packages.toArray()), []);
  const [name, setName] = useState('');
  const [draftCards, setDraftCards] = useState('');

  useEffect(() => {
    void packagesReady().catch(() => {}); // moves packages saved before Dec 2026 (localStorage) in, once
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const saveCustom = (e: React.FormEvent) => {
    e.preventDefault();
    const list = draftCards
      .split(/\r?\n|,/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (!list.length) return;
    haptic('success');
    void createPackage(name || 'Custom Package', list);
    setName('');
    setDraftCards('');
  };

  return createPortal(
    <>
      <div className="backdrop fbackdrop" onClick={onClose} />
      <div className="fsheet2 os-dsettings" role="dialog" aria-modal="true" aria-label="Card packages">
        <div className="nh">
          <Ransom text="CARD PACKAGES" size={22} seed={71} />
          <button type="button" className="close" onClick={onClose} aria-label="Close card packages">
            ✕
          </button>
        </div>
        <div className="os-ds-form">
          {roleBuckets.length > 0 && (
            <div className="os-ds-field">
              <span>SAVE FROM THIS DECK</span>
              <div className="os-pkg-chips">
                {roleBuckets.map((b) => (
                  <button
                    key={b.label}
                    type="button"
                    className="u-chip"
                    onClick={() => {
                      haptic('success');
                      void createPackage(`${b.label} (${b.cards.length})`, b.cards);
                    }}
                  >
                    + SAVE {b.label.toUpperCase()} ({b.cards.length})
                  </button>
                ))}
              </div>
            </div>
          )}

          <form className="os-pkg-new" onSubmit={saveCustom}>
            <input type="text" value={name} onChange={(e) => setName(e.target.value)} placeholder="New package name (e.g. Dimir Ramp)_" />
            <textarea rows={2} value={draftCards} onChange={(e) => setDraftCards(e.target.value)} placeholder="Card names (one per line or comma-separated)_" />
            <button type="submit" className="u-btn ghost">
              SAVE PACKAGE
            </button>
          </form>

          <div className="os-ds-field">
            <span>SAVED PACKAGES ({pkgs?.length ?? 0})</span>
            {!pkgs ? null : pkgs.length === 0 ? (
              <p className="small" style={{ margin: 0, color: 'var(--os-mute)' }}>
                No packages yet. Save a role from this deck above or create a custom one.
              </p>
            ) : (
              <ul className="os-kb-list" style={{ padding: 0 }}>
                {pkgs.map((p) => (
                  <li key={p.id}>
                    <span>
                      <b>{p.name}</b> <small style={{ color: 'var(--os-mute)' }}>· {p.cards.length} cards</small>
                    </span>
                    <span className="os-mb-acts">
                      <button type="button" className="u-btn primary" onClick={() => (haptic('success'), onApply(p), onClose())}>
                        + ADD ALL
                      </button>
                      <button type="button" className="u-btn ghost" onClick={() => (haptic('undo'), void deletePackage(p.id))} aria-label={`Delete ${p.name}`}>
                        ✕
                      </button>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
    </>,
    document.body,
  );
}
