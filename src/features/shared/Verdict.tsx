import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { BracketFit, Readiness } from '../../brain/validate';
import type { Why } from '../../brain/why';
import { haptic } from '../../lib/haptics';
import { deckSalt, saltMap } from '../../lib/edhrec';
import { ROMAN } from '../../brain/brackets';

const VERDICT: Record<Readiness['verdict'], string> = { ready: 'READY', almost: 'ALMOST', 'not ready': 'NOT READY', 'not legal': 'NOT LEGAL' };

/** Closes a <details> on a tap outside it or Esc. */
function useOutside() {
  const ref = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const out = (e: PointerEvent) => ref.current?.open && !ref.current.contains(e.target as Node) && ref.current.removeAttribute('open');
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && ref.current?.removeAttribute('open');
    document.addEventListener('pointerdown', out);
    document.addEventListener('keydown', esc);
    return () => (document.removeEventListener('pointerdown', out), document.removeEventListener('keydown', esc));
  }, []);
  return ref;
}

/**
 * Build Readiness and Bracket Fit, next to Collection Match (Deck Wizard's three numbers). Logic: brain/validate.ts
 * (readiness, bracketFit); this only shows it. Tap a tile for the checks / the reasons. No scores: counts and verdicts.
 */
export function ReadyTiles({
  ready,
  fit,
  bracket,
  onBracketChange,
  brackets,
  cardNames,
  note,
}: {
  ready: Readiness;
  fit?: BracketFit;
  bracket?: string;
  onBracketChange?: (b: string) => void;
  brackets?: readonly (readonly [string, string, string?])[] | [string, string, string][];
  cardNames?: string[];
  /** What the deck takes from your binder and what it costs: it rides with the squares instead of in a bar of its own
      (Guillermo, Nov 15: "price value can be moved below to the squares… remove black bar"). */
  note?: ReactNode;
}) {
  const r = useOutside();
  const f = useOutside();
  const sRef = useOutside();
  const [saltData, setSaltData] = useState<Map<string, number> | null>(null);
  useEffect(() => {
    if (cardNames && cardNames.length > 0) void saltMap().then(setSaltData);
  }, [cardNames?.length]);

  const saltScore = saltData && cardNames && cardNames.length > 0 ? deckSalt(cardNames, saltData) : null;
  const sTotal = saltScore?.total ?? 0;
  const sVerdict = sTotal < 15 ? 'LOW SALT' : sTotal < 35 ? 'MODERATE' : sTotal < 60 ? 'HIGH SALT' : 'SUPER SALTY';
  const sClass = sTotal < 15 ? 's-low' : sTotal < 35 ? 's-med' : sTotal < 60 ? 's-high' : 's-extreme';
  return (
    <div className={`vtiles${note ? ' hasnote' : ''}`}>
      <details className={`vtile ready v-${ready.verdict.replace(' ', '-')}`} ref={r} onToggle={(e) => e.currentTarget.open && haptic('open')}>
        <summary aria-label={`Build readiness: ${ready.verdict}, ${ready.passed} of ${ready.checks.length} checks pass`}>
          <span className="lbl">READINESS</span>
          <b>{VERDICT[ready.verdict]}</b>
          <small>
            {ready.passed}/{ready.checks.length} checks
          </small>
        </summary>
        <div className="vpop" role="dialog" aria-label="Readiness checks">
          <ul>
            {ready.checks.map((c) => (
              <li key={c.key} className={c.ok ? 'ok' : 'no'}>
                <span className="mk" aria-hidden="true">
                  {c.ok ? '✓' : '✕'}
                </span>
                <span>
                  <b>{c.label}</b> {c.value} <small>· target {c.target}</small>
                  <span className="says">{c.says}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      </details>
      {fit && (
        <details className={`vtile fit f-${fit.fit}${fit.est === 0 ? ' f-empty' : ''}`} ref={f} onToggle={(e) => e.currentTarget.open && haptic('open')}>
          <summary aria-label={`Bracket fit: ${fit.says}`}>
            <span className="lbl">BRACKET FIT</span>
            <b>
              {fit.est === 0
                ? 'NO BRACKET'
                : fit.fit === 'over'
                  ? `PLAYS ${ROMAN[fit.est]}`
                  : `FITS ${ROMAN[fit.est]}`}
            </b>
            <small>
              {fit.est === 0
                ? 'add cards to calculate'
                : fit.fit === 'over'
                  ? `above ${ROMAN[fit.aim]}`
                  : fit.fit === 'under'
                    ? `below target (${ROMAN[fit.aim]})`
                    : 'on target'}
            </small>
          </summary>
          <div className="vpop" role="dialog" aria-label="Bracket fit">
            {brackets && onBracketChange && (
              <div className="vbracket-target-picker">
                <span className="vsubhead">TARGET BRACKET:</span>
                <div className="vbracket-pills" role="radiogroup" aria-label="Target Bracket">
                  {brackets.map(([v, t, b]) => {
                    const sel = bracket === v;
                    return (
                      <button
                        key={v}
                        type="button"
                        role="radio"
                        aria-checked={sel}
                        className={`vbpill${sel ? ' sel' : ''}`}
                        onClick={() => {
                          haptic('select');
                          onBracketChange(v);
                        }}
                      >
                        {b ? `${t.toUpperCase()} · B${b}` : t.toUpperCase()}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
            <p className="vfit-says">{fit.says}</p>
            {fit.over.length > 0 && (
              <div className="vbracket-sec">
                <span className="vsubhead">ABOVE TARGET ({fit.over.length}):</span>
                <ul className="vreasons">
                  {fit.over.map((o) => (
                    <li key={o} className="no">
                      <span className="mk" aria-hidden="true">
                        ↑
                      </span>
                      <span>{o}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {fit.est > 0 && fit.reasons && fit.reasons.length > 0 && (
              <div className="vbracket-sec">
                <span className="vsubhead">BRACKET {ROMAN[fit.est] || fit.est} SIGNALS:</span>
                <ul className="vreasons">
                  {fit.reasons.map((r, i) => (
                    <li key={i} className="ok">
                      <span className="mk" aria-hidden="true">
                        ●
                      </span>
                      <span>{r}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {fit.est > 0 && fit.gameChangers && fit.gameChangers.length > 0 && (
              <div className="vbracket-sec">
                <span className="vsubhead">GAME CHANGERS ({fit.gameChangers.length}):</span>
                <p className="vgc-names">{fit.gameChangers.join(', ')}</p>
              </div>
            )}
            {fit.est > 0 && fit.combos && fit.combos.length > 0 && (
              <div className="vbracket-sec">
                <span className="vsubhead">TWO-CARD COMBOS ({fit.combos.length}):</span>
                <ul className="vreasons">
                  {fit.combos.map((c, i) => (
                    <li key={i} className={c.early ? 'no' : 'ok'}>
                      <span className="mk" aria-hidden="true">
                        ●
                      </span>
                      <span>{c.cards.join(' + ')}{c.early ? ' (early-game)' : ''}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </details>
      )}
      {saltScore && (
        <details className={`vtile salt-tile ${sClass}`} ref={sRef} onToggle={(e) => e.currentTarget.open && haptic('open')}>
          <summary aria-label={`Salt Level: ${sVerdict}, total score ${sTotal.toFixed(1)}`}>
            <span className="lbl">SALT LEVEL</span>
            <b>{sVerdict}</b>
            <small>{sTotal.toFixed(1)} score · {saltScore.top.length} salty</small>
          </summary>
          <div className="vpop" role="dialog" aria-label="Salt breakdown">
            <span className="vsubhead">SALTIEST CARDS:</span>
            {saltScore.top.length > 0 ? (
              <ul>
                {saltScore.top.map((c) => (
                  <li key={c.name}>
                    <span>{c.name}</span>
                    <b>{c.salt.toFixed(2)}</b>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="small" style={{ margin: '6px 0' }}>No cards from EDHREC's salt list.</p>
            )}
            <p className="salt-expl">
              Sum of EDHREC player-voted salt scores (0–4 scale per card). Lower salt means less table groan.
            </p>
          </div>
        </details>
      )}
      {note && <div className="vtile vnote">{note}</div>}
    </div>
  );
}

/** "Why this card?": the brain's reasons in words (headline, then parts as "label · source"); no numbers shown. */
export function WhyCard({ why }: { why: Why }) {
  return (
    <div className="whycard" aria-label={`Why ${why.name}`}>
      <p className="wh">{why.headline}</p>
      {why.parts.length > 0 && (
        <ul className="wparts">
          {why.parts.map((p, i) => (
            <li key={i}>
              {p.label}
              {p.source && <small> · {p.source}</small>}
            </li>
          ))}
        </ul>
      )}
      {why.combos.length > 0 && (
        <p className="wcombo">
          Combo with {why.combos.map((c) => `${c.with}${c.allowed ? '' : ' (not allowed at this power)'}`).join(', ')}
        </p>
      )}
      {why.notes.map((n) => (
        <p key={n} className="wnote">
          {n}
        </p>
      ))}
    </div>
  );
}
