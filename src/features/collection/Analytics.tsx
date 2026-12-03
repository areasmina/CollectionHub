import { useEffect, useMemo, useState } from 'react';
import { allSnapshots, analyse, type Slice } from '../../lib/analytics';
import type { Card, Deck, Entry } from '../../lib/db';
import { cad, toCad } from '../../lib/prices';
import { KEEP_DAYS, mergeWorth, worthLog, worthReadings, type WorthDay } from '../../lib/worthlog';

/**
 * Collection analytics (Phase 4 Revamp): interactive charts for what your binder is made of
 * and what it has been worth over time. Reads existing entries, cached Scryfall cards, decks,
 * daily price snapshots, and worthLog — saves nothing.
 */
const money = (usd: number) => cad(toCad(usd) ?? 0);
const pct = (n: number, of: number) => (of > 0 ? Math.round((n / of) * 100) : 0);
type MetricMode = 'cards' | 'usd';

/** One bar of a chart: a torn strip whose length is its share, with the count and value on it. */
function Bar({ s, of, tone, metric }: { s: Slice; of: number; tone?: string; metric: MetricMode }) {
  const val = metric === 'usd' ? s.usd : s.cards;
  const w = of > 0 ? Math.max(val > 0 ? 4 : 0, Math.round((val / of) * 100)) : 0;
  return (
    <li className={`abar k-${s.key}${tone ? ` ${tone}` : ''}`} style={{ '--w': `${w}%` } as React.CSSProperties}>
      <span className="alabel">{s.label}</span>
      <span className="atrack" aria-hidden="true">
        <span className="afill" />
      </span>
      <span className="acount">{s.cards.toLocaleString()}</span>
      {s.usd > 0 && <span className="avalue">{money(s.usd)}</span>}
    </li>
  );
}

/** A chart's heading: its figure number (an editor's mark, like a magazine's FIG. 03), its name and a quiet note. */
function Head({ fig, title, note }: { fig: number; title: string; note?: string }) {
  return (
    <h3>
      <span className="afig" aria-hidden="true">
        FIG.{String(fig).padStart(2, '0')}
      </span>
      {title}
      {note && <small>{note}</small>}
    </h3>
  );
}

function Chart({
  fig,
  kind,
  title,
  note,
  slices,
  tone,
  metric,
}: {
  fig: number;
  kind: string;
  title: string;
  note?: string;
  slices: Slice[];
  tone?: string;
  metric: MetricMode;
}) {
  const shown = slices.filter((s) => s.cards > 0);
  if (!shown.length) return null;
  const of = Math.max(1, ...shown.map((s) => (metric === 'usd' ? s.usd : s.cards)));
  return (
    <section className={`acard ak-${kind}`}>
      <Head fig={fig} title={title} note={note} />
      <ul className="abars">
        {shown.map((s) => (
          <Bar key={s.key} s={s} of={of} tone={tone} metric={metric} />
        ))}
      </ul>
    </section>
  );
}

/** Interactive vertical Mana Curve column chart for non-land cards. */
function CurveChart({ slices, metric }: { slices: Slice[]; metric: MetricMode }) {
  const [active, setActive] = useState<string | null>(null);
  const totalCards = slices.reduce((n, s) => n + s.cards, 0);
  if (!totalCards) return null;
  const peak = Math.max(1, ...slices.map((s) => (metric === 'usd' ? s.usd : s.cards)));
  const avgMv =
    slices.reduce((sum, s, idx) => sum + s.cards * idx, 0) / Math.max(1, totalCards);
  const picked = slices.find((s) => s.key === active) ?? null;

  return (
    <section className="acard ak-curve">
      <Head
        fig={5}
        title="MANA CURVE"
        note={picked ? `${picked.label} MV · ${picked.cards.toLocaleString()} cards · ${money(picked.usd)}` : `avg MV ${avgMv.toFixed(2)} · lands left out`}
      />
      <div className="acurve" role="list" aria-label="Collection mana curve">
        {slices.map((s) => {
          const val = metric === 'usd' ? s.usd : s.cards;
          const h = val > 0 ? Math.max(8, Math.round((val / peak) * 100)) : 0;
          const isOn = active === s.key;
          return (
            <button
              key={s.key}
              type="button"
              role="listitem"
              className={`acurve-col${isOn ? ' on' : ''}`}
              aria-pressed={isOn}
              aria-label={`MV ${s.label}: ${s.cards} cards, ${money(s.usd)}`}
              onMouseEnter={() => setActive(s.key)}
              onMouseLeave={() => setActive(null)}
              onClick={() => setActive((cur) => (cur === s.key ? null : s.key))}
            >
              <span className="acurve-val">{metric === 'usd' ? (s.usd > 0 ? money(s.usd).replace(/^CA\$/, '$') : '') : s.cards || ''}</span>
              <span className="acurve-track" aria-hidden="true">
                <span className="acurve-fill" style={{ height: `${h}%` }} />
              </span>
              <span className="acurve-lbl">{s.label}</span>
            </button>
          );
        })}
      </div>
    </section>
  );
}

const day = (s: string) => new Date(s + 'T12:00:00').toLocaleDateString(undefined, { month: 'short', day: 'numeric' });

/** Worth over time: interactive scrubbable SVG line with today, change, and best day readings. */
function History({ points }: { points: WorthDay[] }) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const r = worthReadings(points);
  if (!r || points.length < 2)
    return (
      <section className="acard awide ahistory ak-worth">
        <Head fig={1} title="WORTH OVER TIME" />
        <p className="anone">
          {points.length === 1 ? 'One day recorded so far. ' : 'No days recorded yet. '}
          The binder's worth is saved once a day while you use the app, so the line fills in from tomorrow (a year is kept).
        </p>
      </section>
    );
  const lo = Math.min(...points.map((p) => p.usd));
  const hi = Math.max(...points.map((p) => p.usd));
  const span = hi - lo || 1;
  const x = (i: number) => (i / (points.length - 1)) * 100;
  const y = (v: number) => 46 - ((v - lo) / span) * 40;
  const d = points.map((p, i) => `${i ? 'L' : 'M'} ${x(i).toFixed(2)} ${y(p.usd).toFixed(2)}`).join(' ');
  const up = r.change >= 0;
  const focused = hoverIdx != null && points[hoverIdx] ? points[hoverIdx] : null;
  const onMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    if (!rect.width) return;
    const ratio = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    setHoverIdx(Math.round(ratio * (points.length - 1)));
  };

  return (
    <section className="acard awide ahistory ak-worth">
      <Head
        fig={1}
        title="WORTH OVER TIME"
        note={focused ? `${day(focused.day)} · ${money(focused.usd)}` : `since ${day(r.first.day)} · ${points.length} ${points.length === 1 ? 'day' : 'days'}`}
      />
      <dl className="areads">
        <div>
          <dt>{r.today.day === new Date().toISOString().slice(0, 10) ? 'today' : day(r.today.day)}</dt>
          <dd>{money(r.today.usd)}</dd>
        </div>
        <div className={up ? 'up' : 'down'}>
          <dt>since {day(r.first.day)}</dt>
          <dd>
            {up ? '▲' : '▼'} {money(Math.abs(r.change))}
          </dd>
        </div>
        <div>
          <dt>best day</dt>
          <dd>
            {money(r.best.usd)} <small>{day(r.best.day)}</small>
          </dd>
        </div>
      </dl>
      <svg
        className="aline"
        viewBox="0 0 100 50"
        preserveAspectRatio="none"
        role="img"
        aria-label={`Worth over time: ${money(r.first.usd)} on ${day(r.first.day)}, ${money(r.today.usd)} today`}
        onPointerMove={onMove}
        onPointerLeave={() => setHoverIdx(null)}
      >
        <path d={`${d} L 100 50 L 0 50 Z`} className="aarea" />
        <path d={d} className="apath" />
        {hoverIdx != null && focused && (
          <>
            <line x1={x(hoverIdx)} x2={x(hoverIdx)} y1={0} y2={50} className="ahover-line" />
            <circle cx={x(hoverIdx)} cy={y(focused.usd)} r={1.8} className="ahover-dot" />
          </>
        )}
      </svg>
      <p className="afoot">
        What this binder was worth each day you opened it, at that day's Scryfall prices, in CA$; cards you add or remove
        move it too. Kept for {Math.round(KEEP_DAYS / 30.5)} months.
        {r.estimated > 0 &&
          ` The first ${r.estimated} ${r.estimated === 1 ? 'day is' : 'days are'} estimated: your cards today at that day's saved prices.`}
      </p>
    </section>
  );
}

/** Band 1: the facts the stat tiles above don't already say. */
function Glance({ sets, dearest, average }: { sets: number; dearest: { name: string; usd: number; foil: boolean } | null; average: number }) {
  return (
    <section className="acard awide aglance ak-glance" aria-label="At a glance">
      <Head fig={2} title="AT A GLANCE" />
      <dl className="areads">
        <div>
          <dt>sets</dt>
          <dd>{sets.toLocaleString()}</dd>
        </div>
        <div>
          <dt>dearest copy</dt>
          <dd>
            {dearest ? money(dearest.usd) : '—'}
            {dearest && (
              <small>
                {dearest.name}
                {dearest.foil ? ' · foil' : ''}
              </small>
            )}
          </dd>
        </div>
        <div>
          <dt>average copy</dt>
          <dd>{average > 0 ? money(average) : '—'}</dd>
        </div>
      </dl>
    </section>
  );
}

export function Analytics({ entries, cards, decks, binder, profile }: { entries: Entry[]; cards: Map<string, Card>; decks: Deck[]; binder: string; profile: number }) {
  const [snaps, setSnaps] = useState<Awaited<ReturnType<typeof allSnapshots>>>([]);
  const [logged, setLogged] = useState<WorthDay[]>([]);
  const [metric, setMetric] = useState<MetricMode>('cards');
  useEffect(() => void allSnapshots().then(setSnaps).catch(() => {}), []);
  useEffect(() => void worthLog(profile).then(setLogged).catch(() => {}), [profile]);
  const a = useMemo(() => analyse(entries, cards, decks, snaps), [entries, cards, decks, snaps]);
  const line = useMemo(() => mergeWorth(logged, a.history), [logged, a.history]);
  const of = metric === 'usd' ? Math.max(1, a.inDecks.usedUsd + a.inDecks.spareUsd) : a.unique || 1;
  return (
    <section className="apanel" aria-label={`Analytics for ${binder}`}>
      <div className="a-mode-bar" role="group" aria-label="Analytics metric mode">
        <span className="a-mode-lbl">METRIC</span>
        <div className="a-mode-seg">
          <button type="button" className={metric === 'cards' ? 'on' : ''} aria-pressed={metric === 'cards'} onClick={() => setMetric('cards')}>
            COPIES
          </button>
          <button type="button" className={metric === 'usd' ? 'on' : ''} aria-pressed={metric === 'usd'} onClick={() => setMetric('usd')}>
            VALUE CA$
          </button>
        </div>
      </div>
      <div className="agrid">
        <History points={line} />
        <Glance sets={a.setCount} dearest={a.dearest} average={a.average} />
        <section className="acard ak-decks">
          <Head fig={3} title="IN YOUR DECKS" note={`${a.inDecks.decks} ${a.inDecks.decks === 1 ? 'deck' : 'decks'}`} />
          <p className="atrend">
            <b>{pct(a.inDecks.used, a.unique || 1)}%</b>
            <span>
              {a.inDecks.used.toLocaleString()} of your cards are in a deck · {a.inDecks.spareCopies.toLocaleString()} spare copies ({money(a.inDecks.spareUsd)}) free
            </span>
          </p>
          <ul className="abars">
            <Bar s={{ key: 'used', label: 'In a deck', cards: a.inDecks.used, usd: a.inDecks.usedUsd }} of={of} tone="good" metric={metric} />
            <Bar s={{ key: 'idle', label: 'Spare / idle', cards: a.inDecks.idle, usd: a.inDecks.spareUsd }} of={of} metric={metric} />
          </ul>
        </section>
        <Chart fig={4} kind="colours" title="COLOURS" note="by colour identity" slices={a.colours} metric={metric} />
        <CurveChart slices={a.curve} metric={metric} />
        <Chart fig={6} kind="types" title="CARD TYPES" slices={a.types} metric={metric} />
        <Chart fig={7} kind="rarity" title="RARITY" note="copies and what they're worth" slices={a.rarity} metric={metric} />
        <Chart fig={8} kind="sets" title="BIGGEST SETS" note="top 8" slices={a.sets} metric={metric} />
        <Chart
          fig={9}
          kind="sets"
          title="TOP SPARE CARDS"
          note="most valuable copies outside active decks"
          slices={a.topSpare.map((t) => ({ key: t.name, label: t.name, cards: t.spare, usd: t.usd }))}
          metric={metric}
        />
      </div>
    </section>
  );
}

export default Analytics;
