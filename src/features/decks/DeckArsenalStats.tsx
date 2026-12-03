import { useMemo, useState } from 'react';
import type { Card, Deck } from '../../lib/db';
import { deckStats, isLand } from '../../lib/deckstats';
import { norm } from '../../lib/names';
import { cad, finishUsd, toCad } from '../../lib/prices';

export type Wubrg = 'W' | 'U' | 'B' | 'R' | 'G';
const WUBRG: { key: Wubrg; label: string; basic: RegExp }[] = [
  { key: 'W', label: 'White', basic: /\bPlains\b/i },
  { key: 'U', label: 'Blue', basic: /\bIsland\b/i },
  { key: 'B', label: 'Black', basic: /\bSwamp\b/i },
  { key: 'R', label: 'Red', basic: /\bMountain\b/i },
  { key: 'G', label: 'Green', basic: /\bForest\b/i },
];

export interface ArsenalStats {
  pod: {
    wins: number;
    losses: number;
    games: number;
    winRate: number;
    byDeck: { id: number; name: string; color?: string; wins: number; losses: number; games: number; pct: number }[];
  };
  curveAll: number[];
  mvByDeck: { id: number; name: string; color?: string; avgMv: number; lands: number; curve: number[] }[];
  manaBalance: { key: Wubrg; label: string; pips: number; pipPct: number; sources: number; sourcePct: number; delta: number }[];
  brackets: { b2: number; b3: number; b4: number; cedh: number };
  rarity: { key: string; label: string; count: number }[];
  totalUsd: number;
}

function landColors(c: Pick<Card, 'type' | 'text' | 'ci'>): Wubrg[] {
  const text = c.text ?? '';
  if (/mana of any color|one mana of any colour/i.test(text)) return ['W', 'U', 'B', 'R', 'G'];
  const hit = new Set<Wubrg>();
  for (const { key, basic } of WUBRG) {
    if (text.includes(`{${key}}`) || basic.test(text) || basic.test(c.type ?? '')) hit.add(key);
  }
  if (!hit.size && c.ci?.length) {
    for (const ci of c.ci) if (ci === 'W' || ci === 'U' || ci === 'B' || ci === 'R' || ci === 'G') hit.add(ci);
  }
  return [...hit];
}

export function computeArsenalStats(
  decks: Deck[],
  cardOf: (name: string) => Card | undefined,
  bracketOfFn: (d: Deck) => number
): ArsenalStats {
  const curveAll = Array(8).fill(0);
  const mvByDeck: ArsenalStats['mvByDeck'] = [];
  const pips: Record<Wubrg, number> = { W: 0, U: 0, B: 0, R: 0, G: 0 };
  const sources: Record<Wubrg, number> = { W: 0, U: 0, B: 0, R: 0, G: 0 };
  const brackets = { b2: 0, b3: 0, b4: 0, cedh: 0 };
  const rarCounts: Record<string, number> = { mythic: 0, rare: 0, uncommon: 0, common: 0, other: 0 };
  let totalUsd = 0;

  let totalWins = 0;
  let totalLosses = 0;
  const byDeck: ArsenalStats['pod']['byDeck'] = [];

  for (const d of decks) {
    const wins = d.wins ?? 0;
    const losses = d.losses ?? 0;
    const games = wins + losses;
    totalWins += wins;
    totalLosses += losses;
    byDeck.push({
      id: d.id ?? 0,
      name: d.name,
      color: d.color,
      wins,
      losses,
      games,
      pct: games ? Math.round((wins / games) * 100) : 0,
    });

    const st = deckStats(d.cards, cardOf, d.commander);
    for (let i = 0; i < 8; i++) curveAll[i] += st.curve[i];
    mvByDeck.push({
      id: d.id ?? 0,
      name: d.name,
      color: d.color,
      avgMv: st.avgMv,
      lands: st.lands,
      curve: st.curve,
    });

    for (const k of ['W', 'U', 'B', 'R', 'G'] as const) pips[k] += st.pips[k];

    for (const dc of d.cards) {
      const c = cardOf(dc.name);
      if (!c) continue;
      const q = dc.qty || 1;
      const unit = Number(finishUsd(c, dc.foil) ?? 0);
      totalUsd += unit * q;
      const rk = c.rarity && rarCounts[c.rarity] !== undefined ? c.rarity : 'other';
      rarCounts[rk] += q;
      if (isLand(c.type)) {
        for (const col of landColors(c)) sources[col] += q;
      }
    }

    if (d.source === 'cedh') brackets.cedh++;
    else {
      const b = bracketOfFn(d);
      if (b >= 4) brackets.b4++;
      else if (b === 3) brackets.b3++;
      else if (b > 0) brackets.b2++;
    }
  }

  byDeck.sort((a, b) => b.games - a.games || b.pct - a.pct || a.name.localeCompare(b.name));
  mvByDeck.sort((a, b) => a.avgMv - b.avgMv);

  const totalPips = Math.max(1, Object.values(pips).reduce((a, b) => a + b, 0));
  const totalSources = Math.max(1, Object.values(sources).reduce((a, b) => a + b, 0));
  const manaBalance = WUBRG.map(({ key, label }) => {
    const pipPct = Math.round((pips[key] / totalPips) * 100);
    const sourcePct = Math.round((sources[key] / totalSources) * 100);
    return {
      key,
      label,
      pips: pips[key],
      pipPct,
      sources: sources[key],
      sourcePct,
      delta: sourcePct - pipPct,
    };
  }).filter((row) => row.pips > 0 || row.sources > 0);

  const totalGames = totalWins + totalLosses;
  return {
    pod: {
      wins: totalWins,
      losses: totalLosses,
      games: totalGames,
      winRate: totalGames ? Math.round((totalWins / totalGames) * 100) : 0,
      byDeck,
    },
    curveAll,
    mvByDeck,
    manaBalance,
    brackets,
    rarity: [
      { key: 'mythic', label: 'Mythic', count: rarCounts.mythic },
      { key: 'rare', label: 'Rare', count: rarCounts.rare },
      { key: 'uncommon', label: 'Uncommon', count: rarCounts.uncommon },
      { key: 'common', label: 'Common', count: rarCounts.common },
      { key: 'other', label: 'Other', count: rarCounts.other },
    ].filter((r) => r.count > 0),
    totalUsd,
  };
}

export function DeckArsenalStats({
  decks,
  priced,
  bracketOfFn,
  onOpenDeck,
}: {
  decks: Deck[];
  priced: Map<string, Card>;
  bracketOfFn: (d: Deck) => number;
  onOpenDeck: (id: number) => void;
}) {
  const [curveDeckId, setCurveDeckId] = useState<number | 'all'>('all');
  const cardOf = (name: string) => priced.get(norm(name));
  const data = useMemo(() => computeArsenalStats(decks, cardOf, bracketOfFn), [decks, priced, bracketOfFn]);

  const activeDeck = curveDeckId === 'all' ? null : data.mvByDeck.find((d) => d.id === curveDeckId) ?? null;
  const shownCurve = activeDeck ? activeDeck.curve : data.curveAll;
  const curvePeak = Math.max(1, ...shownCurve);
  const maxMv = Math.max(4, ...data.mvByDeck.map((d) => d.avgMv));
  const rarPeak = Math.max(1, ...data.rarity.map((r) => r.count));

  return (
    <div className="d-arsenal-grid" aria-label="Arsenal analytics">
      {/* FIG.01 POD WIN-LOSS LEDGER */}
      <section className="acard d-arsenal-card">
        <h3>
          <span className="afig" aria-hidden="true">FIG.01</span>
          POD WIN–LOSS LEDGER
          <small>{data.pod.games ? `${data.pod.wins}W–${data.pod.losses}L · ${data.pod.winRate}% WR` : 'log games in Deck Tools'}</small>
        </h3>
        <ul className="d-wl-list">
          {data.pod.byDeck.map((d) => (
            <li key={d.id}>
              <button type="button" className="d-wl-row" onClick={() => onOpenDeck(d.id)}>
                <span className="d-wl-swatch" style={{ background: d.color || 'var(--os-volt)' }} aria-hidden="true" />
                <span className="d-wl-name">{d.name}</span>
                <span className="d-wl-track" aria-hidden="true">
                  <span
                    className={`d-wl-fill ${d.games === 0 ? 'empty' : d.pct >= 50 ? 'good' : 'warn'}`}
                    style={{ width: `${d.games ? Math.max(8, d.pct) : 0}%` }}
                  />
                </span>
                <span className="d-wl-rec">{d.games ? `${d.wins}W–${d.losses}L (${d.pct}%)` : '0W–0L'}</span>
              </button>
            </li>
          ))}
        </ul>
      </section>

      {/* FIG.02 ARSENAL MANA CURVE & MV COMPARISON */}
      <section className="acard d-arsenal-card">
        <h3>
          <span className="afig" aria-hidden="true">FIG.02</span>
          MANA CURVE &amp; MV COMPARISON
          <small>{activeDeck ? `${activeDeck.name} · avg ${activeDeck.avgMv.toFixed(2)}` : 'all decks combined'}</small>
        </h3>
        <div className="d-curve-pills" role="group" aria-label="Filter curve by deck">
          <button type="button" className={curveDeckId === 'all' ? 'on' : ''} onClick={() => setCurveDeckId('all')}>
            ALL DECKS
          </button>
          {data.mvByDeck.slice(0, 6).map((d) => (
            <button key={d.id} type="button" className={curveDeckId === d.id ? 'on' : ''} onClick={() => setCurveDeckId(d.id)}>
              {d.name.slice(0, 14)}
            </button>
          ))}
        </div>
        <div className="acurve d-arsenal-curve" aria-label="Deck mana curve">
          {shownCurve.map((count, mv) => (
            <div key={mv} className="acurve-col">
              <span className="acurve-val">{count || ''}</span>
              <span className="acurve-track" aria-hidden="true">
                <span className="acurve-fill" style={{ height: `${count > 0 ? Math.max(8, Math.round((count / curvePeak) * 100)) : 0}%` }} />
              </span>
              <span className="acurve-lbl">{mv === 7 ? '7+' : mv}</span>
            </div>
          ))}
        </div>
        <ul className="d-mv-list" aria-label="Average mana value by deck">
          {data.mvByDeck.map((d) => (
            <li key={d.id} className="d-mv-row">
              <span className="d-mv-name">{d.name}</span>
              <span className="d-mv-track" aria-hidden="true">
                <span className="d-mv-fill" style={{ width: `${Math.round((d.avgMv / maxMv) * 100)}%`, background: d.color || '#38bdf8' }} />
              </span>
              <span className="d-mv-val">{d.avgMv.toFixed(2)}</span>
            </li>
          ))}
        </ul>
      </section>

      {/* FIG.03 PIP DEMAND VS LAND PRODUCTION */}
      {data.manaBalance.length > 0 && (
        <section className="acard d-arsenal-card">
          <h3>
            <span className="afig" aria-hidden="true">FIG.03</span>
            PIP DEMAND VS. LAND SOURCES
            <small>share of coloured pips vs land production</small>
          </h3>
          <ul className="d-pip-list">
            {data.manaBalance.map((m) => (
              <li key={m.key} className="d-pip-row">
                <div className="d-pip-head">
                  <span className={`d-pip-tag pip-${m.key.toLowerCase()}`}>{m.label}</span>
                  <span className={`d-pip-delta ${m.delta < -6 ? 'short' : m.delta > 6 ? 'surplus' : 'ok'}`}>
                    {m.delta < -6 ? `${m.delta}% SHORT` : m.delta > 6 ? `+${m.delta}% SURPLUS` : 'BALANCED'}
                  </span>
                </div>
                <div className="d-pip-bars">
                  <div className="d-pip-bar">
                    <span>PIPS {m.pipPct}%</span>
                    <i style={{ width: `${Math.max(4, m.pipPct)}%` }} />
                  </div>
                  <div className="d-pip-bar src">
                    <span>LANDS {m.sourcePct}%</span>
                    <i style={{ width: `${Math.max(4, m.sourcePct)}%` }} />
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* FIG.04 BRACKET, RARITY & ARSENAL VALUE */}
      <section className="acard d-arsenal-card">
        <h3>
          <span className="afig" aria-hidden="true">FIG.04</span>
          BRACKETS, RARITY &amp; VALUE
          <small>{cad(toCad(data.totalUsd) ?? 0)} total</small>
        </h3>
        <div className="d-bracket-strip">
          <span className="d-b-pill">B2 <b>{data.brackets.b2}</b></span>
          <span className="d-b-pill">B3 <b>{data.brackets.b3}</b></span>
          <span className="d-b-pill">B4 <b>{data.brackets.b4}</b></span>
          <span className="d-b-pill cedh">cEDH <b>{data.brackets.cedh}</b></span>
        </div>
        <ul className="abars">
          {data.rarity.map((r) => (
            <li key={r.key} className={`abar k-${r.key}`} style={{ '--w': `${Math.max(4, Math.round((r.count / rarPeak) * 100))}%` } as React.CSSProperties}>
              <span className="alabel">{r.label}</span>
              <span className="atrack" aria-hidden="true"><span className="afill" /></span>
              <span className="acount">{r.count.toLocaleString()}</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
