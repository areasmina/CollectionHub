import { useState } from 'react';
import type { DeckCard } from '../../lib/db';
import { haptic } from '../../lib/haptics';

/**
 * Collapsible Considering / Maybeboard zone at the bottom of a deck:
 * Park cards you're testing without changing your 100-card deck count.
 */
export function DeckMaybeboard({
  items,
  onAdd,
  onMoveToDeck,
  onRemove,
}: {
  items: DeckCard[];
  onAdd: (name: string) => void;
  onMoveToDeck: (name: string) => void;
  onRemove: (name: string) => void;
}) {
  const [draft, setDraft] = useState('');

  return (
    <details className="cat os-maybeboard" open={items.length > 0}>
      <summary>
        <span className="h">CONSIDERING ({items.length})</span>
        <span className="gval">MAYBEBOARD · NOT IN 100</span>
      </summary>
      <div className="os-mb-body">
        <form
          className="os-mb-form"
          onSubmit={(e) => {
            e.preventDefault();
            const n = draft.trim();
            if (!n) return;
            haptic('select');
            onAdd(n);
            setDraft('');
          }}
        >
          <input
            type="text"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Stash a card to consider later_"
            aria-label="Add card to considering list"
          />
          <button type="submit" className="u-btn ghost">
            + STASH
          </button>
        </form>
        {items.length > 0 && (
          <ul className="os-mb-list">
            {items.map((c) => (
              <li key={c.name}>
                <span className="os-mb-name">{c.name}</span>
                <span className="os-mb-acts">
                  <button type="button" className="u-btn ghost" onClick={() => (haptic('select'), onMoveToDeck(c.name))}>
                    + DECK
                  </button>
                  <button type="button" className="u-btn ghost" onClick={() => (haptic('undo'), onRemove(c.name))} aria-label={`Remove ${c.name} from considering`}>
                    ✕
                  </button>
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </details>
  );
}
