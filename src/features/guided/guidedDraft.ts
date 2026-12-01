// Guided's draft, kept in this browser between visits: what you were building, and your own step targets.
import type { Aggression } from '../../brain/win';
import type { DeckCard } from '../../lib/db';
import { readMoves, readTargets, TARGET_STEPS, WIZARD_STEPS, type DeckInGuided, type PileMoves, type StepTargets, type TargetStep, type WizardStep } from './guidedState';

export interface GuidedDraft {
  commanderKey: string | null;
  draftCards: DeckCard[];
  deckName: string;
  step: WizardStep;
  bracket: number;
  aggression: Aggression;
  /** Set while Guided is building a saved deck (reopened from its page): saving writes back to it. */
  editing?: EditingDeck | null;
  /** Tabletop moves (plan phase 2): which pile you put a card in. Part of this draft only. */
  moves?: PileMoves;
}

/** The saved deck Guided is working on (plan phase 4). Its list in Guided is a copy until you save. */
export interface EditingDeck extends Pick<DeckInGuided, 'listHasCommander'> {
  id: number;
  name: string;
  partner?: string;
}

export const readEditing = (e: unknown): EditingDeck | null => {
  const x = e as Partial<EditingDeck> | null | undefined;
  return x && typeof x.id === 'number' && typeof x.name === 'string'
    ? { id: x.id, name: x.name, listHasCommander: x.listHasCommander !== false, partner: typeof x.partner === 'string' ? x.partner : undefined }
    : null;
};

export const draftKeyFor = (profile: number) => `ch:guided_draft_${profile}`;
/** Your own targets (plan phase 3) are a preference of this binder, kept across builds, not part of one draft. */
export const targetsKeyFor = (profile: number) => `ch:guided_targets_${profile}`;
export function loadTargets(profile: number): StepTargets {
  try {
    return readTargets(JSON.parse(localStorage.getItem(targetsKeyFor(profile)) ?? 'null'));
  } catch {
    return {};
  }
}
export const isTargetStep = (st: string): st is TargetStep => (TARGET_STEPS as readonly string[]).includes(st);

export function loadGuidedDraft(profile: number): GuidedDraft | null {
  try {
    const raw = localStorage.getItem(draftKeyFor(profile));
    if (!raw) return null;
    const p = JSON.parse(raw) as Partial<GuidedDraft>;
    if (!p || !Array.isArray(p.draftCards)) return null;
    return {
      commanderKey: typeof p.commanderKey === 'string' ? p.commanderKey : null,
      draftCards: p.draftCards,
      deckName: typeof p.deckName === 'string' ? p.deckName : '',
      step: WIZARD_STEPS.includes(p.step as WizardStep) ? (p.step as WizardStep) : 'commander',
      bracket: typeof p.bracket === 'number' ? p.bracket : 3,
      aggression: p.aggression === 'patient' || p.aggression === 'hungry' || p.aggression === 'lethal' ? p.aggression : 'hungry',
      editing: readEditing(p.editing),
      moves: readMoves(p.moves),
    };
  } catch {
    return null;
  }
}
