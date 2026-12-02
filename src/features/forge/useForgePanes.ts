import { useState } from 'react';

/** One Forge pane's open / closed state, remembered in this browser (open unless you closed it). */
function usePane(key: string): [boolean, () => void] {
  const [open, setOpen] = useState(() => {
    try {
      return localStorage.getItem(key) !== 'false';
    } catch {
      return true;
    }
  });
  const toggle = () => {
    setOpen((v) => {
      try {
        localStorage.setItem(key, String(!v));
      } catch {}
      return !v;
    });
  };
  return [open, toggle];
}

/** The Forge's analysis and suggestions panes, open or folded: shared by the commander page and a saved deck. */
export function useForgePanes() {
  const [anExpanded, toggleAn] = usePane('ch:forge:an_expanded');
  const [sugExpanded, toggleSug] = usePane('ch:forge:sug_expanded');
  return { anExpanded, toggleAn, sugExpanded, toggleSug };
}
