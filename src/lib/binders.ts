import { copyOf, sameCopy } from './copykey';
import { db, type Profile } from './db';
import { UNASSIGNED_PROFILE } from './deckedit';
import { norm } from './names';

/**
 * Binder (profile) and binder-row writes the screens use (cleanup Phase C: screens ask, this file writes). Each one is
 * the exact write the screen used to make itself.
 */

export const addBinder = (id: number, name: string) => db.profiles.add({ id, name });
export const renameBinder = (id: number, name: string) => db.profiles.update(id, { name });

/**
 * Deletes a binder in one go: its cards are released to Unassigned Cards (joining a row of the same kind of copy, else
 * as a new row with every detail kept), its decks are removed, then the binder itself.
 */
export function deleteBinder(profile: number) {
  return db.transaction('rw', db.profiles, db.entries, db.decks, async () => {
    const binderEntries = await db.entries.where('profile').equals(profile).toArray();
    const unassignedEntries = await db.entries.where('profile').equals(UNASSIGNED_PROFILE).toArray();
    for (const entry of binderEntries) {
      const destMatch = unassignedEntries.find((u) => sameCopy(u, entry));
      if (destMatch) await db.entries.update(destMatch.id!, { qty: destMatch.qty + entry.qty });
      // every detail of the copy comes along (finish, condition, language, list)
      else await db.entries.add(copyOf(entry, { profile: UNASSIGNED_PROFILE, added: entry.added ?? Date.now() }));
      await db.entries.delete(entry.id!);
    }
    await db.decks.where('profile').equals(profile).delete();
    await db.profiles.delete(profile);
  });
}

/** A binder row's copy count. */
export const setEntryQty = (id: number, qty: number) => db.entries.update(id, { qty });
/** Takes a row (all its copies) out of the binder. */
export const removeEntry = (id: number) => db.entries.delete(id);

/** The binder's settings row, made (with `fallbackName`) when it doesn't exist yet. */
async function profileOf(id: number, fallbackName: string): Promise<Profile> {
  let p = await db.profiles.get(id);
  if (!p) {
    p = { id, name: fallbackName };
    await db.profiles.put(p);
  }
  return p;
}

/** The swaps chosen on one commander page (`path`); makes the binder's settings row first when it has none. */
export async function swapsFor(id: number, fallbackName: string, path: string): Promise<Record<string, string>> {
  return { ...((await profileOf(id, fallbackName)).swaps?.[path] ?? {}) };
}
/** Saves the swaps (missing card → stand-in) chosen on one commander page (`path`). */
export async function saveSwaps(id: number, fallbackName: string, path: string, swaps: Record<string, string>) {
  const p = await profileOf(id, fallbackName);
  await db.profiles.update(id, { swaps: { ...(p.swaps ?? {}), [path]: swaps } });
}
/** Forgets the swaps chosen on one commander page. */
export async function clearSwaps(id: number, path: string) {
  const p = await db.profiles.get(id);
  if (!p) return;
  const { [path]: _, ...rest } = p.swaps ?? {};
  await db.profiles.update(id, { swaps: rest });
}
/** Ticks a card as bought (or unticks it) on the TO BUY list. */
export async function toggleBought(id: number, fallbackName: string, cardName: string) {
  const p = await profileOf(id, fallbackName);
  const set = new Set(p.bought ?? []);
  const k = norm(cardName);
  if (set.has(k)) set.delete(k);
  else set.add(k);
  await db.profiles.update(id, { bought: [...set] });
}
