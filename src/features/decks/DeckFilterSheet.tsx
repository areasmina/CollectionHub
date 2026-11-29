import { useState } from 'react';
import { haptic } from '../../lib/haptics';
import type { Deck } from '../../lib/db';
import { FilterBtn, Sheet } from '../shared/OneBar';
import { DeckFolderBar } from './DeckFolderBar';
import type { DeckFolderStore, FolderFilter } from './deckOrg';
import css from './DeckFilterSheet.module.css';

export type DeckStatus = 'all' | 'ready' | 'in-progress' | 'active';
export const STATUS_LABEL: Record<DeckStatus, string> = { all: 'ALL', ready: 'ALL OWNED', 'in-progress': 'IN PROGRESS', active: 'ACTIVE' };

/**
 * My Decks' FILTER, first on the one bar (Guillermo, Nov 26 "one home for filters"; Nov 28 the one bar). The sheet holds
 * which decks show: status (all owned, in progress, active, which used to be a row on the page), tags and folders.
 * The same sheet as Collection's: a bottom sheet on a phone (swipe down to close), a panel on wider screens.
 */
export function DeckFilterButton({
  status,
  setStatus,
  tags,
  tag,
  setTag,
  decks,
  folderStore,
  folder,
  setFolder,
  onChangeFolders,
  shown,
}: {
  status: DeckStatus;
  setStatus: (s: DeckStatus) => void;
  tags: readonly string[];
  tag: string;
  setTag: (t: string) => void;
  decks: readonly Deck[];
  folderStore: DeckFolderStore;
  folder: FolderFilter;
  setFolder: (f: FolderFilter) => void;
  onChangeFolders: (next: DeckFolderStore) => void;
  /** decks left after the filters and the search */
  shown: number;
}) {
  const [open, setOpen] = useState(false);
  const n = (status !== 'all' ? 1 : 0) + (tag !== 'all' ? 1 : 0) + (folder !== 'all' ? 1 : 0);
  const close = () => setOpen(false);
  return (
    <>
      <FilterBtn what="decks" count={n} open={open} onClick={() => setOpen(true)} />
      {open && (
        <Sheet
          title="FILTER DECKS"
          seed={43}
          label="Filter decks"
          className="dfsheet"
          onClose={close}
          foot={
            <>
              <button type="button" className="u-btn ghost" disabled={!n} onClick={() => (haptic('select'), setStatus('all'), setTag('all'), setFolder('all'))}>
                RESET
              </button>
              <button type="button" className="u-btn primary" onClick={close}>
                SHOW {shown.toLocaleString()} {shown === 1 ? 'DECK' : 'DECKS'}
              </button>
            </>
          }
        >
          <div className="fs-group">
            <span className="lbl">Show</span>
            <div className="fs-row" role="group" aria-label="Show decks">
              {(Object.keys(STATUS_LABEL) as DeckStatus[]).map((st) => (
                <button key={st} type="button" className="u-chip" aria-pressed={status === st} onClick={() => (haptic('select'), setStatus(st))}>
                  {STATUS_LABEL[st]}
                </button>
              ))}
            </div>
          </div>
          <div className="fs-group">
            <span className="lbl">Tags</span>
            {tags.length ? (
              <div className="fs-row" role="group" aria-label="Filter by tag">
                <button type="button" className="u-chip" aria-pressed={tag === 'all'} onClick={() => (haptic('select'), setTag('all'))}>
                  ALL
                </button>
                {tags.map((t) => (
                  <button key={t} type="button" className="u-chip" aria-pressed={tag === t} onClick={() => (haptic('select'), setTag(tag === t ? 'all' : t))}>
                    #{t}
                  </button>
                ))}
              </div>
            ) : (
              <p className={`small ${css.none}`}>No tags yet: a deck's themes and your own tags show here.</p>
            )}
          </div>
          {/* the folder bar names itself (FOLDERS) */}
          <div className="fs-group">
            <DeckFolderBar decks={decks} store={folderStore} active={folder} onChangeStore={onChangeFolders} onSelect={setFolder} />
          </div>
        </Sheet>
      )}
    </>
  );
}
