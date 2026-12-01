import type { Card } from '../../lib/db';
import s from './GuidedBuilder.module.css';

/** Guided last step: the totals, the deck's name, and save / copy. */
export function ReviewStep({
  commander,
  stats,
  totalCount,
  bracket,
  deckName,
  onDeckName,
  saving,
  editing,
  onSave,
  onCopy,
}: {
  commander: Card;
  stats: { lands: number; avgMv: number };
  totalCount: number;
  /** The bracket the deck reads as (or the one you aimed for, when it can't tell yet). */
  bracket: number;
  deckName: string;
  onDeckName: (n: string) => void;
  saving: boolean;
  /** True while building a saved deck: saving writes back to it. */
  editing: boolean;
  onSave: (asNew: boolean) => void;
  onCopy: () => void;
}) {
  return (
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
            <div className={s.statValue}>B{bracket}</div>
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
          onChange={(e) => onDeckName(e.target.value)}
          placeholder={`${commander.name} (Guided)`}
        />

        <div className={s.actionsRow}>
          <button
            type="button"
            className={`${s.btn} ${s.btnPrimary}`}
            disabled={saving}
            onClick={() => onSave(false)}
          >
            {saving ? 'Saving...' : editing ? 'Save changes to deck' : 'Save to My Decks'}
          </button>
          {editing && (
            <button type="button" className={s.btn} disabled={saving} onClick={() => onSave(true)}>
              Save as new deck
            </button>
          )}
          <button type="button" className={s.btn} onClick={() => onCopy()}>
            Copy Decklist
          </button>
        </div>
      </>
  );
}
