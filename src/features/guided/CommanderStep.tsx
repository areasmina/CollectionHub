import type { Card } from '../../lib/db';
import s from './GuidedBuilder.module.css';
import { MAX_SEED_CARDS, type CommanderMatch } from './guidedState';

/** Guided step 1: pick a commander, or seed up to {MAX_SEED_CARDS} owned cards and pick from the commanders they fit. */
export function CommanderStep({
  startMode,
  onStartMode,
  query,
  onQuery,
  seedCards,
  seedSuggestions,
  onToggleSeed,
  commanderMatches,
  binderName,
  onChoose,
}: {
  startMode: 'commander' | 'cards';
  onStartMode: (m: 'commander' | 'cards') => void;
  query: string;
  onQuery: (q: string) => void;
  seedCards: Card[];
  seedSuggestions: Card[];
  onToggleSeed: (c: Card) => void;
  commanderMatches: CommanderMatch[];
  binderName: string;
  onChoose: (c: Card) => void;
}) {
  return (
      <>
        <div className={s.seg} role="group" aria-label="Commander start mode">
          <button
            type="button"
            className={s.segBtn}
            aria-pressed={startMode === 'commander'}
            onClick={() => onStartMode('commander')}
          >
            Start with Commander
          </button>
          <button
            type="button"
            className={s.segBtn}
            aria-pressed={startMode === 'cards'}
            onClick={() => onStartMode('cards')}
          >
            Start with Cards ({seedCards.length}/{MAX_SEED_CARDS})
          </button>
        </div>

        <input
          type="search"
          className={s.input}
          aria-label={startMode === 'cards' ? 'Filter seed cards or commanders' : 'Search commanders'}
          placeholder={
            startMode === 'cards'
              ? 'Search cards in binder to seed...'
              : 'Search legal commanders...'
          }
          value={query}
          onChange={(e) => onQuery(e.target.value)}
        />

        {startMode === 'cards' && (
          <>
            {seedCards.length > 0 && (
              <div className={s.seedChips} aria-label="Selected seed cards">
                {seedCards.map((c) => (
                  <span key={c.key} className={s.chip}>
                    {c.name}
                    <button
                      type="button"
                      className={s.chipRemove}
                      aria-label={`Remove seed ${c.name}`}
                      onClick={() => onToggleSeed(c)}
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>
            )}

            <div>
              <span className={s.dialLabel}>Pick seed cards (optional)</span>
              <div className={s.pickList} style={{ maxHeight: 190, marginTop: 6 }}>
                {seedSuggestions.length === 0 ? (
                  <p className={s.mutedNote}>
                    No cards loaded in this binder yet. Import cards in Collection first.
                  </p>
                ) : (
                  seedSuggestions.map((card) => (
                    <div key={card.key} className={s.pickRow}>
                      <div className={s.pickMain}>
                        <span className={s.pickName}>{card.name}</span>
                        <span className={s.pickMeta}>
                          <span>{card.type}</span>
                          <span>{card.ci?.length ? card.ci.join('') : 'C'}</span>
                        </span>
                      </div>
                      <button type="button" className={s.btn} onClick={() => onToggleSeed(card)}>
                        Seed
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          </>
        )}

        <div>
          <span className={s.dialLabel}>
            Matching Commanders ({commanderMatches.length})
          </span>
          <div className={s.pickList} style={{ marginTop: 6 }}>
            {commanderMatches.length === 0 ? (
              <p className={s.mutedNote}>
                No matching commanders found in {binderName}. Adjust seed cards or import a commander.
              </p>
            ) : (
              commanderMatches.slice(0, 40).map((m) => (
                <div key={m.card.key} className={s.pickRow}>
                  {m.card.img && <img src={m.card.img} alt={m.card.name} className={s.pickArt} loading="lazy" />}
                  <div className={s.pickMain}>
                    <span className={s.pickName}>{m.card.name}</span>
                    <span className={s.pickMeta}>
                      <span>{m.card.ci?.length ? m.card.ci.join('') : 'Colorless'}</span>
                      {startMode === 'cards' && m.totalSeeds > 0 && (
                        <span>
                          Fits {m.matchedSeeds}/{m.totalSeeds} seeds
                        </span>
                      )}
                    </span>
                  </div>
                  <button
                    type="button"
                    className={`${s.btn} ${s.btnPrimary}`}
                    onClick={() => onChoose(m.card)}
                  >
                    Choose
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      </>
  );
}
