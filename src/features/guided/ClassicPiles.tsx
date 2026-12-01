import type { Card } from '../../lib/db';
import { norm } from '../../lib/names';
import s from './GuidedBuilder.module.css';
import type { TabletopPile } from './guidedState';

/** The CLASSIC view of the draft: piles as plain lists, with − to take one out (never the commander or partner). */
export function ClassicPiles({
  piles,
  commander,
  partner,
  onAdjustCard,
}: {
  piles: TabletopPile[];
  commander: Card;
  partner?: string;
  onAdjustCard: (name: string, delta: number) => void;
}) {
  return (
      <div className={s.classicGroups}>
        {piles.map((pile) => (
          <div key={pile.id} className={s.pile}>
            <header className={s.pileHead}>
              <span>{pile.label}</span>
              <span>
                {pile.count}
                {pile.target ? ` / ${pile.target[0] === pile.target[1] ? pile.target[0] : `${pile.target[0]}–${pile.target[1]}`}` : ''}
              </span>
            </header>
            {pile.cards.length === 0 ? (
              <p className={s.mutedNote}>None yet</p>
            ) : (
              pile.cards.map((entry) => {
                const isLead = (commander && norm(entry.name) === commander.key) || (partner && norm(entry.name) === norm(partner));
                return (
                  <div key={entry.name} className={s.pickRow}>
                    <span className={s.pickName}>
                      {entry.qty}x {entry.name}
                    </span>
                    {!isLead && (
                      <button
                        type="button"
                        className={s.miniBtn}
                        aria-label={`Remove one ${entry.name}`}
                        onClick={() => onAdjustCard(entry.name, -1)}
                      >
                        -
                      </button>
                    )}
                  </div>
                );
              })
            )}
          </div>
        ))}
      </div>
  );
}
