import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { db } from '../../lib/db';
import { haptic } from '../../lib/haptics';
import { setTourState, TOUR_EVENT, TOUR_STEPS, tourOnOpen, tourState } from '../../lib/tour';
import { BrandMark } from '../brand/BrandMark';
import { Meter } from '../shared/parts';
import './tour.css';

type Tab = 'discover' | 'collection' | 'decks';

/**
 * The six-step tour (Override OS step 10). Starts on its own once for a new user, asks a returning user once, and can
 * be replayed or switched off from the binder menu and the sync menu (src/lib/tour.ts). Level 1 clarity inside a
 * dossier card: plain words, BACK / NEXT, SKIP, Escape closes. Steps that belong to a page open that page behind it.
 */
export function Tour({ onTab }: { onTab: (t: Tab) => void }) {
  const [mode, setMode] = useState<'off' | 'ask' | 'tour'>('off');
  const [i, setI] = useState(0);
  const main = useRef<HTMLButtonElement>(null);
  // the page switch goes through the app's own "leave the Forge?" check; kept in a ref so it runs once per step
  const tabRef = useRef(onTab);
  useEffect(() => void (tabRef.current = onTab));

  // once per app start: decide from the stored answer and whether this device already holds cards
  useEffect(() => {
    let live = true;
    const st = tourState();
    if (st !== 'new') return;
    void db.entries
      .count()
      .catch(() => 0)
      .then((n) => {
        if (!live) return;
        const next = tourOnOpen(st, n > 0);
        if (next === 'start') {
          setI(0);
          setMode('tour');
        }
        else if (next === 'ask') setMode('ask');
      });
    return () => void (live = false);
  }, []);

  // the replay buttons in the menus
  useEffect(() => {
    const go = () => (setI(0), setMode('tour'));
    addEventListener(TOUR_EVENT, go);
    return () => removeEventListener(TOUR_EVENT, go);
  }, []);

  const close = useCallback((state: 'done' | 'off' = 'done') => {
    // a replay while switched off leaves the switch off
    if (!(state === 'done' && tourState() === 'off')) setTourState(state);
    setMode('off');
  }, []);

  useEffect(() => {
    if (mode === 'off') return;
    main.current?.focus({ preventScroll: true });
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && close();
    addEventListener('keydown', esc);
    return () => removeEventListener('keydown', esc);
  }, [mode, i, close]);

  // a step that belongs to a page shows that page behind the card
  const step = TOUR_STEPS[i];
  useEffect(() => {
    if (mode === 'tour' && step.tab) tabRef.current(step.tab);
  }, [mode, step]);

  if (mode === 'off') return null;
  const last = i === TOUR_STEPS.length - 1;

  return createPortal(
    <div className="os-tour" role="presentation">
      <div className="os-tour-scrim" aria-hidden="true" onClick={() => close()} />
      {mode === 'ask' ? (
        <section className="os-tour-card" role="dialog" aria-modal="true" aria-labelledby="os-tour-title">
          <span className="os-crop tl" aria-hidden="true" />
          <span className="os-crop br" aria-hidden="true" />
          <p className="os-tour-kick">NEW LOOK // OVERRIDE V2</p>
          <h2 id="os-tour-title" className="os-tour-title">
            <BrandMark size={22} /> Take the six-step tour?
          </h2>
          <p className="os-tour-body">A quick look at where everything sits now. About a minute, and you can stop at any step.</p>
          <div className="os-tour-acts">
            <button type="button" className="os-tour-btn ghost" onClick={() => (haptic('tap'), close('off'))}>
              DON'T ASK AGAIN
            </button>
            <button type="button" className="os-tour-btn ghost" onClick={() => (haptic('tap'), close())}>
              NOT NOW
            </button>
            <button ref={main} type="button" className="os-tour-btn sig" onClick={() => (haptic('open'), setI(0), setMode('tour'))}>
              TAKE THE TOUR
            </button>
          </div>
        </section>
      ) : (
        <section className="os-tour-card" role="dialog" aria-modal="true" aria-labelledby="os-tour-title" aria-describedby="os-tour-body">
          <span className="os-crop tl" aria-hidden="true" />
          <span className="os-crop br" aria-hidden="true" />
          <div className="os-tour-top">
            <p className="os-tour-kick">{step.kick}</p>
            <button type="button" className="os-tour-skip" onClick={() => (haptic('tap'), close())}>
              SKIP
            </button>
          </div>
          <h2 id="os-tour-title" className="os-tour-title">
            {step.title}
          </h2>
          <p id="os-tour-body" className="os-tour-body">
            {step.body}
          </p>
          <div className="os-tour-foot">
            <span className="os-tour-prog">
              <Meter pct={Math.round(((i + 1) / TOUR_STEPS.length) * 100)} label={`Step ${i + 1} of ${TOUR_STEPS.length}`} />
              <span className="os-tour-n" aria-hidden="true">
                {i + 1}/{TOUR_STEPS.length}
              </span>
            </span>
            <span className="os-tour-acts">
              {i > 0 && (
                <button type="button" className="os-tour-btn ghost" onClick={() => (haptic('tap'), setI(i - 1))}>
                  BACK
                </button>
              )}
              <button ref={main} type="button" className="os-tour-btn sig" onClick={() => (haptic(last ? 'success' : 'select'), last ? close() : setI(i + 1))}>
                {last ? 'DONE' : 'NEXT'}
              </button>
            </span>
          </div>
        </section>
      )}
    </div>,
    document.body,
  );
}
