import type { Entry } from './db';

type CopyFields = Pick<Entry, 'cardId' | 'foil' | 'finish' | 'condition' | 'lang' | 'list'>;

/** The finish a binder row holds: its own `finish`, else foil or normal (rows saved before etched existed). */
export const finishOf = (e: Pick<Entry, 'foil' | 'finish'>) => e.finish ?? (e.foil ? 'foil' : 'normal');

/**
 * The one "same copy?" rule for binder rows. Two rows are the same kind of copy, and may be merged into one row with
 * the counts added, only when they share the printing (`cardId`), finish, condition, language and list/folder.
 * Anything else stays a separate row, so moving, syncing or tidying cards never turns a Lightly Played Japanese copy
 * into a Near Mint English one. The binder (profile) is not part of the key: callers that mix binders add it.
 */
export const copyKey = (e: CopyFields) =>
  [e.cardId, finishOf(e), e.condition ?? '', e.lang ?? '', e.list ?? ''].join('|');

/** True when `a` and `b` are the same kind of copy (see `copyKey`). */
export const sameCopy = (a: CopyFields, b: CopyFields) => copyKey(a) === copyKey(b);

/** A binder row's details carried to a new row in another binder or list: everything but its id. */
export function copyOf(e: Entry, over: Partial<Entry>): Entry {
  const { id: _id, ...rest } = e;
  return { ...rest, ...over };
}
