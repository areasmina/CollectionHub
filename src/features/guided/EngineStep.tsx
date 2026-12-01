import type { StepRead } from '../../brain/guided';
import { AGGRESSION, type Aggression } from '../../brain/win';
import type { Card, DeckCard } from '../../lib/db';
import { haptic } from '../../lib/haptics';
import { norm } from '../../lib/names';
import { cad, toCad } from '../../lib/prices';
import s from './GuidedBuilder.module.css';
import { isTargetStep } from './guidedDraft';
import {
  TARGET_LIMITS,
  TARGET_PRESETS,
  WIZARD_STEPS,
  WIZARD_STEP_LABEL,
  withTarget,
  type StepTargets,
  type WizardStep,
} from './guidedState';

const PRICE_CAPS: Array<{ label: string; value: number | null }> = [
  { label: 'ANY', value: null },
  { label: '≤CA$5', value: 5 },
  { label: '≤CA$15', value: 15 },
  { label: '≤CA$30', value: 30 },
];

const BRACKET_OPTIONS = [2, 3, 4, 5] as const;

/** One step's read from the brain, with your own target applied (the brain's own count kept as brainTarget). */
export type GuidedStepRead = Omit<StepRead, 'target'> & { target: [number, number] | undefined; brainTarget: StepRead['target'] };

/** Guided steps 2–8 (lands, ramp, draw…): bracket, dial, price cap, targets, then the brain's picks for this step. */
export function EngineStep({
  step,
  onStep,
  stepRead,
  bracket,
  onBracket,
  aggression,
  onAggression,
  maxPriceCad,
  onMaxPriceCad,
  targets,
  onTargets,
  activePreset,
  slotsAsked,
  onAutoFill,
  cardByKey,
  draftCards,
  totalCount,
  onAdjustCard,
}: {
  step: WizardStep;
  onStep: (st: WizardStep) => void;
  stepRead: GuidedStepRead;
  bracket: number;
  onBracket: (b: number) => void;
  aggression: Aggression;
  onAggression: (a: Aggression) => void;
  maxPriceCad: number | null;
  onMaxPriceCad: (v: number | null) => void;
  targets: StepTargets;
  onTargets: (t: StepTargets | ((t: StepTargets) => StepTargets)) => void;
  activePreset: string;
  slotsAsked: number;
  onAutoFill: () => void;
  cardByKey: Map<string, Card>;
  draftCards: DeckCard[];
  totalCount: number;
  onAdjustCard: (name: string, delta: number) => void;
}) {
  return (
      <>
        {/* Bracket, Dial, and CAD Cap Controls */}
        <div className={s.dialBar}>
          <div className={s.dialGroup}>
            <span className={s.dialLabel}>Bracket</span>
            <div className={s.seg} role="group" aria-label="Target bracket">
              {BRACKET_OPTIONS.map((b) => (
                <button
                  key={b}
                  type="button"
                  className={s.segBtn}
                  aria-pressed={bracket === b}
                  onClick={() => onBracket(b)}
                >
                  B{b}
                </button>
              ))}
            </div>
          </div>

          <div className={s.dialGroup}>
            <span className={s.dialLabel}>Dial</span>
            <div className={s.seg} role="group" aria-label="Aggression dial">
              {(['patient', 'hungry', 'lethal'] as const).map((a) => (
                <button
                  key={a}
                  type="button"
                  className={s.segBtn}
                  aria-pressed={aggression === a}
                  onClick={() => onAggression(a)}
                >
                  {AGGRESSION[a].label}
                </button>
              ))}
            </div>
          </div>

          <div className={s.dialGroup}>
            <span className={s.dialLabel}>Max Card</span>
            <div className={s.seg} role="group" aria-label="Maximum per-card CAD price">
              {PRICE_CAPS.map((cap) => (
                <button
                  key={cap.label}
                  type="button"
                  className={s.segBtn}
                  aria-pressed={maxPriceCad === cap.value}
                  onClick={() => onMaxPriceCad(cap.value)}
                >
                  {cap.label}
                </button>
              ))}
            </div>
          </div>

          {/* Plan phase 3: your own counts. A preset fills a few; the rest stay on the bracket + dial. */}
          <div className={s.dialGroup}>
            <span className={s.dialLabel}>Targets</span>
            <div className={s.seg} role="group" aria-label="Target presets">
              {TARGET_PRESETS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  className={s.segBtn}
                  aria-pressed={activePreset === p.id}
                  title={p.note}
                  onClick={() => (haptic('select'), onTargets({ ...p.targets }))}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>
        </div>
        <p className={s.mutedNote} data-testid="target-note">
          {activePreset === 'custom'
            ? 'Targets: your own counts. Steps you did not change follow your bracket and dial.'
            : `Targets: ${TARGET_PRESETS.find((p) => p.id === activePreset)!.note}.`}{' '}
          Your targets change the counts and where Auto-fill stops, never which cards are suggested.
        </p>
        {slotsAsked > 100 && (
          <p className={s.targetWarn} role="status">
            Your targets ask for {slotsAsked} slots and a deck has 100. Lower one, or Auto-fill stops at 100.
          </p>
        )}

        <div className={s.actionsRow} style={{ justifyContent: 'space-between' }}>
          {isTargetStep(step) ? (
            <div className={s.targetRow} role="group" aria-label={`${WIZARD_STEP_LABEL[step]} target`}>
              <span className={s.counterBadge}>Have: {stepRead.have}</span>
              <span className={s.dialLabel}>Target</span>
              <button
                type="button"
                className={s.targetBtn}
                aria-label={`Lower ${WIZARD_STEP_LABEL[step]} target`}
                disabled={(stepRead.target?.[0] ?? 0) <= TARGET_LIMITS[step][0]}
                onClick={() => (haptic('tap'), onTargets((t) => withTarget(t, step, (stepRead.target?.[0] ?? 0) - 1)))}
              >
                −
              </button>
              <output className={s.targetValue} aria-live="polite" data-testid="step-target">
                {targets[step] ?? (stepRead.target ? `${stepRead.target[0]}–${stepRead.target[1]}` : '–')}
              </output>
              <button
                type="button"
                className={s.targetBtn}
                aria-label={`Raise ${WIZARD_STEP_LABEL[step]} target`}
                disabled={(stepRead.target?.[0] ?? 0) >= TARGET_LIMITS[step][1]}
                onClick={() => (haptic('tap'), onTargets((t) => withTarget(t, step, (stepRead.target?.[0] ?? 0) + 1)))}
              >
                +
              </button>
              <span className={s.targetSource}>
                {targets[step] !== undefined ? 'Yours' : 'Bracket + dial'}
              </span>
              {targets[step] !== undefined && stepRead.brainTarget && (
                <button type="button" className={s.targetReset} onClick={() => (haptic('tap'), onTargets((t) => withTarget(t, step, undefined)))}>
                  Back to {stepRead.brainTarget[0]}–{stepRead.brainTarget[1]}
                </button>
              )}
            </div>
          ) : (
            <span className={s.counterBadge}>
              Have: {stepRead.have}
              {stepRead.target ? ` · Target: ${stepRead.target[0]}–${stepRead.target[1]}` : ''}
            </span>
          )}
          <button
            type="button"
            className={`${s.btn} ${s.btnHazard}`}
            onClick={onAutoFill}
          >
            Auto-fill to Target
          </button>
        </div>

        <div className={s.pickList} data-testid="pick-list">
          {stepRead.picks.length === 0 ? (
            <p className={s.mutedNote}>
              No unpicked {WIZARD_STEP_LABEL[step].toLowerCase()} suggestions left in this
              price cap / identity. Use Auto-fill or advance to the next step.
            </p>
          ) : (
            stepRead.picks.map((pick) => {
              const meta = cardByKey.get(norm(pick.name));
              const priceCad = toCad(meta?.usd);
              const why = pick.parts[0]?.label;
              const inDeck = draftCards.some((d) => norm(d.name) === norm(pick.name));
              return (
                <div key={pick.name} className={s.pickRow}>
                  {meta?.img && <img src={meta.img} alt={pick.name} className={s.pickArt} loading="lazy" />}
                  <div className={s.pickMain}>
                    <span className={s.pickName}>{pick.name}</span>
                    <span className={s.pickMeta}>
                      <span>{meta?.type ?? ''}</span>
                      {priceCad != null && <span>≈{cad(priceCad)}</span>}
                      {pick.blocked && (
                        <span className={s.blockedTag}>{pick.blocked}</span>
                      )}
                    </span>
                    {why && <span className={s.pickWhy}>{why}</span>}
                  </div>
                  <button
                    type="button"
                    className={`${s.btn} ${inDeck ? '' : s.btnPrimary}`}
                    disabled={inDeck || totalCount >= 100 || !!pick.blocked}
                    onClick={() => onAdjustCard(pick.name, 1)}
                  >
                    {inDeck ? 'Added' : 'Add'}
                  </button>
                </div>
              );
            })
          )}
        </div>

        <div className={s.actionsRow} style={{ justifyContent: 'space-between' }}>
          <button
            type="button"
            className={s.btn}
            onClick={() => {
              const i = WIZARD_STEPS.indexOf(step);
              if (i > 0) onStep(WIZARD_STEPS[i - 1]);
            }}
          >
            Back
          </button>
          <button
            type="button"
            className={`${s.btn} ${s.btnPrimary}`}
            onClick={() => {
              const i = WIZARD_STEPS.indexOf(step);
              if (i < WIZARD_STEPS.length - 1) onStep(WIZARD_STEPS[i + 1]);
            }}
          >
            Next Step
          </button>
        </div>
      </>
  );
}
