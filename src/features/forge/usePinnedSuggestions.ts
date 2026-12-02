import { useEffect, useState } from 'react';
import { fetchFiltered, type CardFilter, type EdhPage } from '../../lib/edhrec';
import { pinnedSuggestions, withPins, type PinnedPage, type Pins } from '../../lib/pins';

/**
 * The commander page and a saved deck's Forge both suggest cards from EDHREC filtered by your With / Without boxes and
 * your 📌 / 💀 pins (`at` = the commander's EDHREC page). Null while there is no filter, or while the filtered page loads:
 * the plain page (`recs`) is used meanwhile.
 */
export function usePinnedSuggestions(recs: EdhPage | null, cf: CardFilter, pins: Pins, at: string): PinnedPage<EdhPage> | null {
  const [filtered, setFiltered] = useState<PinnedPage<EdhPage> | null>(null);
  const fqKey = JSON.stringify(withPins(cf, pins));
  useEffect(() => {
    setFiltered(null);
    if (!recs) return;
    let live = true;
    void pinnedSuggestions(cf, pins, recs, (f) => fetchFiltered(at, f, recs)).then((r) => {
      if (live && r) setFiltered(r);
    });
    return () => void (live = false);
  }, [recs, fqKey, at]); // eslint-disable-line react-hooks/exhaustive-deps
  return filtered;
}
