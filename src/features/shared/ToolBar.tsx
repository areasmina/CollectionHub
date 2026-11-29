import { type ReactNode } from 'react';
import { haptic } from '../../lib/haptics';
import { snapTick } from './helpers';

export function Segs({ label, value, options, onChange, roman }: { label: string; value: string; options: ([string, string] | [string, string, string])[]; onChange: (v: string) => void; roman?: boolean }) {
  return (
    <div className="segs" role="radiogroup" aria-label={label}>
      {options.map(([v, text, tip]) => (
        <button key={v} type="button" role="radio" className={roman && v ? 'roman' : ''} title={tip} aria-checked={value === v} onClick={() => (haptic('select'), onChange(v))}>
          {text}
        </button>
      ))}
    </div>
  );
}

/** One setting as a wrapping/scrolling line of chips inside ToolBar options. */
export function ChipPick<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: readonly (readonly [T, string])[]; onChange: (v: T) => void }) {
  return (
    <OptRow label={label}>
      <div className="chiprow" role="radiogroup" aria-label={label} onScroll={snapTick}>
        {options.map(([v, t]) => (
          <button key={v} type="button" role="radio" className="u-chip" aria-checked={value === v} aria-pressed={value === v} onClick={() => (haptic('select'), onChange(v))}>
            {t}
          </button>
        ))}
      </div>
    </OptRow>
  );
}

/** Magnifier icon inside SearchBox. */
export function SearchIcon() {
  return (
    <svg className="sicon" width="18" height="18" viewBox="0 0 18 18" aria-hidden="true" focusable="false">
      <circle cx="7.5" cy="7.5" r="5" fill="none" stroke="currentColor" strokeWidth="2" />
      <path d="M11.2 11.2 16 16" stroke="currentColor" strokeWidth="2.2" strokeLinecap="square" />
    </svg>
  );
}

/** Search segment every toolbar starts with. */
export function SearchBox({ q, setQ, placeholder = 'search cards_', ariaLabel = 'Search cards by name or rules text', after }: { q: string; setQ: (v: string) => void; placeholder?: string; ariaLabel?: string; /** inside the box, after the field (the DECK | MINE switch) */ after?: ReactNode }) {
  return (
    <label className={`sbox dark tsearch${after ? ' ob-scoped' : ''}`}>
      <span className="tab">SEARCH</span>
      <SearchIcon />
      <input type="search" placeholder={placeholder} value={q} onChange={(e) => setQ(e.target.value)} aria-label={ariaLabel} enterKeyHint="search" />
      <span aria-hidden="true" className="fade" />
      {after}
    </label>
  );
}

/** One labelled row inside the toolbar options. */
function OptRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="optrow">
      <span className="lbl">{label}</span>
      {children}
    </div>
  );
}
