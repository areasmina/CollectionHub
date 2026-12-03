import { type ReactNode } from 'react';
import { type Card, type Deck } from '../../lib/db';
import { analysis, GROUPS, roleSource, type DeckStats } from '../../lib/deckstats';
import { colorCostVsProduction, extractDeckTokens } from '../../lib/optimizeBasics';
import { haptic } from '../../lib/haptics';
import { useStored } from '../shared/helpers';
import { Curve, DeckNotes } from './DeckMetaParts';

const PIPC: Record<string, string> = { W: '#E9DDB5', U: '#3F6FC6', B: '#2A2A30', R: '#B5463A', G: '#2F7D4A', C: '#8A8A8A' };

/** Side panel: the Forge's live meters, then the details (types, colour pips vs production, tokens, the read, note and tags). */
export function DeckPanel({
  deck,
  st,
  read,
  meters,
  cardOf,
}: {
  deck: Deck;
  st: DeckStats;
  read: ReturnType<typeof analysis>;
  meters?: ReactNode;
  cardOf?: (name: string) => Card | undefined;
}) {
  const pipTotal = Object.values(st.pips).reduce((a, b) => a + b, 0);
  const colorSplits = cardOf ? colorCostVsProduction(deck.cards, cardOf) : [];
  const tokens = cardOf ? extractDeckTokens(deck.cards, cardOf) : [];
  const [fold, setFold] = useStored<'open' | 'closed'>('ch:analysis', 'closed', ['open', 'closed']);
  const low = read.filter((a) => a.tone !== 'ok').length;
  return (
    <aside className={`dpanel ${fold}`} aria-label="Deck analysis">
      {meters}
      <h2>
        <button className="dfold" aria-expanded={fold === 'open'} onClick={() => (haptic('open'), setFold(fold === 'open' ? 'closed' : 'open'))}>
          DETAILS
          <span className="dsum">{low ? `${low} to look at` : 'looks solid'}</span>
          <span className="pm" aria-hidden="true" />
        </button>
      </h2>
      <div className="dbody">
        {!meters && (
          <div className="dsec">
            <h3>
              mana curve <small>avg {st.avgMv.toFixed(2)}</small>
            </h3>
            <Curve curve={st.curve} />
          </div>
        )}
        <div className="dsec">
          <h3>the read</h3>
          <ul className="dread">
            {read.map((a) => (
              <li key={a.text} className={a.tone}>
                {a.text}
              </li>
            ))}
          </ul>
          <small className="fetched">
            Roles come from Scryfall Tagger ({deck.cards.filter((c) => roleSource(c.name) === 'Scryfall Tagger').length} of {deck.cards.length} cards), the rest from rules text.
            {st.unknown ? ` ${st.unknown} cards still loading.` : ''}
          </small>
        </div>
        <div className="dsec">
          <h3>types</h3>
          <ul className="dtypes">
            {GROUPS.filter((g) => st.groups.get(g)).map((g) => (
              <li key={g}>
                <span>{g}</span>
                <b>{st.groups.get(g)}</b>
              </li>
            ))}
          </ul>
        </div>
        {colorSplits.length > 0 ? (
          <div className="dsec">
            <h3>color cost vs. production</h3>
            <div className="os-col-bars">
              {colorSplits.map((cs) => (
                <div key={cs.color} className="os-col-row">
                  <span className="os-col-pip" style={{ background: PIPC[cs.color], color: cs.color === 'W' ? '#111' : '#fff' }}>
                    {cs.color}
                  </span>
                  <div className="os-col-tracks">
                    <div className="os-col-line">
                      <small>COST {cs.pipPct}%</small>
                      <span className="os-col-track">
                        <i style={{ width: `${cs.pipPct}%`, background: PIPC[cs.color] }} />
                      </span>
                    </div>
                    <div className="os-col-line">
                      <small>PROD {cs.sourcePct}%</small>
                      <span className="os-col-track">
                        <i style={{ width: `${cs.sourcePct}%`, background: '#38bdf8' }} />
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : (
          pipTotal > 0 && (
            <div className="dsec">
              <h3>colour pips</h3>
              <div className="pipbar" role="img" aria-label={Object.entries(st.pips).filter(([, n]) => n).map(([k, n]) => `${k} ${n}`).join(', ')}>
                {Object.entries(st.pips)
                  .filter(([, n]) => n)
                  .map(([k, n]) => (
                    <span key={k} style={{ flex: n, background: PIPC[k], color: k === 'W' ? '#1a1a1a' : '#fff' }}>
                      {k} {n}
                    </span>
                  ))}
              </div>
            </div>
          )
        )}
        {tokens.length > 0 && (
          <div className="dsec">
            <h3>
              deck tokens <small>{tokens.length}</small>
            </h3>
            <ul className="os-token-list">
              {tokens.slice(0, 12).map((t) => (
                <li key={t.label} title={`Created by: ${t.sources.join(', ')}`}>
                  <span>{t.label}</span>
                  <small>×{t.sources.length}</small>
                </li>
              ))}
            </ul>
          </div>
        )}
        <div className="dsec dnotes">
          <h3>note &amp; tags</h3>
          <DeckNotes deck={deck} />
        </div>
      </div>
    </aside>
  );
}
