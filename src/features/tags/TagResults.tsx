import { useState } from 'react';
import { countOwnedForTag, type TagIndex } from './tagState';
import styles from './TagsNavigator.module.css';

const STEP = 50;
/** The same folding findTags uses: case and dashes/underscores do not matter. */
const fold = (s: string) => s.toLowerCase().replace(/[-_]+/g, ' ');

/**
 * Every tag the search reaches (Dec 4, Guillermo: "I should have access to all tags"). It sits under the one bar, in the
 * page flow: the old dropdown hung inside the bar, whose box cuts off anything that sticks out, so it was never seen.
 * Lists search hits in the search's own order, or every tag A–Z; each row shows the tag's cards you own / all its cards
 * (same counts as BROADER / NARROWER). Counts are worked out only for the rows on screen. Read-only: picking a row opens
 * that tag exactly as a starter chip does. The parent keys it by the words typed, so new words start from the top.
 */
export function TagResults({
  index,
  hits,
  query,
  owned,
  canAdd,
  onOpen,
  onAdd,
  onClose,
}: {
  index: TagIndex;
  /** Rows of index.data.tags, already in the order to show. */
  hits: number[];
  /** The words typed; empty when listing every tag A–Z. */
  query: string;
  owned: Set<string>;
  /** True when the query already has a tag, so a row can be added to it (AND). */
  canAdd: boolean;
  onOpen: (tagIdx: number) => void;
  onAdd: (tagIdx: number) => void;
  onClose: () => void;
}) {
  const [shown, setShown] = useState(STEP);
  const q = query.trim();
  const rows = hits.slice(0, shown);
  const left = hits.length - rows.length;

  return (
    <section className={styles.results} aria-label="Tag results">
      <div className={styles.resultsHead}>
        <span className={styles.resultsCount} role="status">
          {q
            ? `${hits.length.toLocaleString()} ${hits.length === 1 ? 'TAG MATCHES' : 'TAGS MATCH'} “${q}”`
            : `ALL ${hits.length.toLocaleString()} TAGS · A–Z`}
        </span>
        <span className={styles.resultsKey}>yours / all cards</span>
        <button type="button" className={styles.resultsClose} onClick={onClose} aria-label="Close tag results">
          ✕
        </button>
      </div>
      {hits.length === 0 ? (
        <p className={styles.resultsEmpty}>No Scryfall Tagger tag has that name or alias. Try a shorter word, like “sac” or “token”.</p>
      ) : (
        <ul className={styles.resultsList}>
          {rows.map((tIdx) => {
            const t = index.data.tags[tIdx];
            const c = countOwnedForTag(index, tIdx, owned);
            // found through an alias: say which, so the row does not look like a wrong hit
            const alias = q && !fold(t.label).includes(fold(q)) ? t.aliases.find((a) => fold(a).includes(fold(q))) : undefined;
            return (
              <li key={tIdx} className={styles.resultRow} data-empty={c.owned === 0}>
                <button type="button" className={styles.resultOpen} onClick={() => onOpen(tIdx)}>
                  <span className={styles.resultLabel}>
                    {t.label}
                    {alias && <span className={styles.resultAlias}> · aka {alias}</span>}
                  </span>
                  <span className={styles.branchOwned}>
                    {c.owned.toLocaleString()}/{c.total.toLocaleString()}
                  </span>
                </button>
                {canAdd && (
                  <button type="button" className={styles.resultAdd} onClick={() => onAdd(tIdx)} aria-label={`Add ${t.label} to the query`}>
                    + AND
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {left > 0 && (
        <button type="button" className={styles.resultsMore} onClick={() => setShown((n) => n + STEP)}>
          SHOW {Math.min(STEP, left)} MORE · {left.toLocaleString()} LEFT
        </button>
      )}
    </section>
  );
}
