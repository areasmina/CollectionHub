import { useState } from 'react';
import { haptic } from '../../lib/haptics';
import type { Card, Deck } from '../../lib/db';
import { type BracketCall } from '../../lib/deckstats';
import { guessCommander } from '../../lib/commander';
import { setCommander } from '../../lib/deckedit';
import { getDraftCheckpoint, setDraftCheckpoint, clearDraftCheckpoint } from '../../lib/drafts';
import { ROMAN } from '../../brain/brackets';
import { addDeckTag, removeDeckTag, setDeckNote } from '../../lib/decks';

export type Grouping = 'type' | 'role' | 'mv' | 'color' | 'ci' | 'rarity' | 'price' | 'set' | 'own' | 'none';
export const GROUPINGS: [Grouping, string][] = [
  ['type', 'CARD TYPE'],
  ['role', 'ROLE / USE'],
  ['mv', 'MANA VALUE'],
  ['color', 'COLOR'],
  ['ci', 'COLOR IDENTITY'],
  ['rarity', 'RARITY'],
  ['price', 'PRICE TIER'],
  ['set', 'SET'],
  ['own', 'OWNED / MISSING'],
  ['none', 'FULL DECK'],
];

/** A deck's own note and tags (saved on this device, synced on Push). */
export function DeckNotes({ deck }: { deck: Deck }) {
  const [tag, setTag] = useState('');
  const tags = deck.tags ?? [];
  const draftKey = `deck_note_${deck.id}`;
  const initialNote = getDraftCheckpoint<string>(draftKey) ?? deck.note ?? '';
  const [noteText, setNoteText] = useState(initialNote);

  const addTag = () => {
    const t = tag.trim().toLowerCase().slice(0, 30);
    if (t && !tags.includes(t)) void addDeckTag(deck, t);
    setTag('');
  };

  const handleNoteChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const val = e.target.value;
    setNoteText(val);
    setDraftCheckpoint(draftKey, val);
  };

  const handleNoteBlur = async () => {
    if (noteText !== (deck.note ?? '')) {
      await setDeckNote(deck.id!, noteText);
    }
    clearDraftCheckpoint(draftKey);
  };

  return (
    <section className="decknotes" aria-label="Deck note and tags">
      <label className="notebook">
        <textarea
          aria-label="Deck note"
          rows={3}
          placeholder="game plan, who it's for, what to swap next_"
          value={noteText}
          onChange={handleNoteChange}
          onBlur={handleNoteBlur}
        />
      </label>
      <div className="tagrow">
        {tags.map((t) => (
          <button key={t} className="dtag" aria-label={`Remove tag ${t}`} onClick={() => removeDeckTag(deck, t)}>
            #{t} <span aria-hidden="true">×</span>
          </button>
        ))}
        <input aria-label="New tag" placeholder="+ tag_" value={tag} onChange={(e) => setTag(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && addTag()} onBlur={addTag} />
      </div>
    </section>
  );
}

/** Bracket estimate stamp; tap shows the reasons. */
export function BracketStat({ call, cedh }: { call: BracketCall; cedh?: boolean }) {
  const plus = cedh && call.bracket === 4;
  return (
    <details className="scrap bracket">
      <summary aria-label={`Estimated bracket ${call.bracket}${plus ? ' or 5, built from cEDH data' : ''}. Show why`}>
        <span className="k">BRACKET</span>
        <span className="bstamp">
          {ROMAN[call.bracket]}
          {plus && '+'}
        </span>
        <span className="caret" aria-hidden="true">
          ▾
        </span>
      </summary>
      <ul className="popnote">
        {plus && (
          <li>
            <b>IV+ · built from cEDH data</b>: forged from EDHREC's cEDH list, so it's meant for bracket 5 tables
          </li>
        )}
        {call.reasons.map((r) => (
          <li key={r}>{r}</li>
        ))}
        {call.gameChangers.length > 0 && (
          <li>
            Game Changers: <b>{call.gameChangers.join(', ')}</b>
          </li>
        )}
        {call.combos.length > 0 && (
          <li>
            Two-card combos (Commander Spellbook): <b>{call.combos.map((c) => `${c.cards.join(' + ')}${c.early ? ' (early)' : ''}`).join(', ')}</b>
          </li>
        )}
        <li className="small">
          An estimate from the official bracket rules we can check: Game Changers, mass land denial, chained extra turns and two-card combos
          {call.combosChecked ? '' : ' (combo list still loading)'}. Bracket I vs II and V depend on how the deck is meant to play.
        </li>
      </ul>
    </details>
  );
}

/** A deck saved without a commander: suggest the likely one (one tap sets it); the card menu can set any card. */
export function PickCommander({ deck, cardOf }: { deck: Deck; cardOf: (name: string) => Card | undefined }) {
  const guess = guessCommander(deck.cards.map((c) => ({ name: c.name, card: cardOf(c.name) })));
  return (
    <aside className="shortalert pickcmdr" role="status">
      <b>▲ NO COMMANDER</b>{' '}
      {guess ? (
        <>
          This deck has no commander yet. It looks like <mark>{guess}</mark>.{' '}
          <button className="btn" onClick={() => (haptic('success'), setCommander(deck, guess))}>
            SET AS COMMANDER
          </button>
        </>
      ) : (
        'This deck has no commander yet. Right-click (or long-press) a card and choose Set as commander.'
      )}
    </aside>
  );
}

/** Mana curve: non-land cards by mana value (7 = 7+). Click a bar to filter the deck list to that MV. */
export function Curve({
  curve,
  activeMv,
  onPickMv,
}: {
  curve: number[];
  activeMv?: number | null;
  onPickMv?: (mv: number | null) => void;
}) {
  const max = Math.max(1, ...curve);
  return (
    <div className="curve" role="group" aria-label={`Mana curve: ${curve.map((n, i) => `${n} at ${i === 7 ? '7 or more' : i}`).join(', ')}`}>
      {curve.map((n, i) => {
        const on = activeMv === i;
        return (
          <button
            key={i}
            type="button"
            className={`col${on ? ' is-mv-on' : ''}${onPickMv ? ' is-clickable' : ''}`}
            aria-pressed={onPickMv ? on : undefined}
            title={onPickMv ? (on ? 'Click to clear mana value filter' : `Filter deck to mana value ${i === 7 ? '7+' : i}`) : undefined}
            onClick={() => onPickMv && (haptic('select'), onPickMv(on ? null : i))}
          >
            <span className="n">{n || ''}</span>
            <span className="bar" style={{ height: `${(n / max) * 100}%` }} />
            <span className="mv">{i === 7 ? '7+' : i}</span>
          </button>
        );
      })}
    </div>
  );
}
