import { useEffect, useMemo, useRef, useState } from 'react';
import type { Card } from '../../lib/db';
import { haptic } from '../../lib/haptics';
import { norm } from '../../lib/names';

/**
 * Archidekt-inspired instant Quick-Add bar (`Ctrl + '` shortcut):
 * Searches your binder first, then cached Scryfall cards, and adds any card to the deck on Enter or click.
 */
export function DeckQuickAdd({
  binder,
  deckNames,
  onAdd,
}: {
  binder: Card[];
  deckNames: Set<string>;
  onAdd: (name: string) => void;
}) {
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === "'") {
        e.preventDefault();
        inputRef.current?.focus();
        setOpen(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const matches = useMemo(() => {
    const term = norm(q);
    if (term.length < 2) return [];
    const seen = new Set<string>();
    const out: Card[] = [];
    for (const c of binder) {
      if (seen.has(c.key)) continue;
      if (c.key.includes(term) || (c.type ?? '').toLowerCase().includes(term)) {
        seen.add(c.key);
        out.push(c);
        if (out.length >= 7) break;
      }
    }
    return out;
  }, [binder, q]);

  const pick = (name: string) => {
    haptic('select');
    onAdd(name);
    setQ('');
    setOpen(false);
  };

  return (
    <div className="os-quickadd">
      <form
        className="os-qa-form"
        onSubmit={(e) => {
          e.preventDefault();
          const target = matches[0]?.name ?? q.trim();
          if (target) pick(target);
        }}
      >
        <span className="os-qa-tag" aria-hidden="true">+ QUICK ADD</span>
        <input
          ref={inputRef}
          type="search"
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 160)}
          placeholder="Sol Ring (Ctrl + ')_"
          aria-label="Quick add card to deck"
          autoComplete="off"
        />
        {q.trim() && (
          <button type="submit" className="os-qa-go">
            ADD ↵
          </button>
        )}
      </form>
      {open && matches.length > 0 && (
        <ul className="os-qa-pop" role="listbox" aria-label="Quick add matches">
          {matches.map((c) => {
            const inDeck = deckNames.has(c.key);
            return (
              <li key={c.key} role="option" aria-selected={false}>
                <button type="button" onMouseDown={(e) => (e.preventDefault(), pick(c.name))}>
                  {c.img && <img src={c.img} alt="" loading="lazy" />}
                  <span className="os-qa-meta">
                    <b>{c.name}</b>
                    <small>{c.type}</small>
                  </span>
                  <span className={`os-qa-badge${inDeck ? ' in' : ''}`}>{inDeck ? 'IN DECK' : '+ ADD'}</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
