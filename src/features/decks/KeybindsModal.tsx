import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Ransom } from '../shared/zine';

const KEYS: [string, string][] = [
  ["Ctrl + '", 'Focus Quick-Add bar to add any card'],
  ['Ctrl + Z', 'Undo last deck edit'],
  ['?', 'Open this Keybinds cheat sheet'],
  ['Esc', 'Close open modal / sheet or leave Forge'],
  ['Right-Click', 'Open Card Menu (printing, foil, move, remove)'],
];

export function KeybindsModal({ onClose }: { onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return createPortal(
    <>
      <div className="backdrop fbackdrop" onClick={onClose} />
      <div className="fsheet2 os-keybinds" role="dialog" aria-modal="true" aria-label="Keyboard shortcuts">
        <div className="nh">
          <Ransom text="KEYBINDS" size={22} seed={31} />
          <button type="button" className="close" onClick={onClose} aria-label="Close keybinds">
            ✕
          </button>
        </div>
        <ul className="os-kb-list">
          {KEYS.map(([k, desc]) => (
            <li key={k}>
              <kbd>{k}</kbd>
              <span>{desc}</span>
            </li>
          ))}
        </ul>
      </div>
    </>,
    document.body,
  );
}
