import { db, type CardPackage } from './db';

/**
 * Reusable Card Packages (Archidekt-inspired): save a set of cards (e.g. "Dimir Ramp", "Staple Removal") and drop
 * them into any deck in 1 click.
 *
 * Where they live (Dec 2026): in the app's database (db.packages), so they travel with sync like binders and decks.
 * Before, they lived in this browser's localStorage only. The first time this version runs, those are copied into the
 * database once (packagesReady). The old localStorage copy is never written or removed again: it stays as the backup.
 */
export type { CardPackage };

/** The old home of packages: read once to move them, then left alone as a backup copy. */
export const LEGACY_KEY = 'ch:card_packages:v1';
/** Set (to the time) once the old packages were copied into the database, so they are copied only once. */
export const MOVED_KEY = 'ch:card_packages:moved';

const MAX_PACKAGES = 500;
const MAX_CARDS = 500;
const MAX_TEXT = 200;

/** Packages from anywhere outside this code (a sync copy, a backup file, the old storage) made safe to keep: only
 *  well-formed ones, each id once, text trimmed to a sane length. Not a list at all → undefined ("nothing said"). */
export function cleanPackages(raw: unknown): CardPackage[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const seen = new Set<string>();
  const out: CardPackage[] = [];
  for (const p of raw) {
    if (!p || typeof p !== 'object') continue;
    const { id, name, cards, created } = p as Record<string, unknown>;
    if (typeof id !== 'string' || !id || id.length > MAX_TEXT || seen.has(id) || !Array.isArray(cards)) continue;
    seen.add(id);
    out.push({
      id,
      name: (typeof name === 'string' && name.trim() ? name.trim() : 'Untitled Package').slice(0, MAX_TEXT),
      cards: cards.filter((c): c is string => typeof c === 'string' && !!c.trim()).map((c) => c.trim().slice(0, MAX_TEXT)).slice(0, MAX_CARDS),
      created: typeof created === 'number' && Number.isFinite(created) ? created : 0,
    });
    if (out.length >= MAX_PACKAGES) break;
  }
  return out;
}

/** Newest first, the order the packages list always showed. */
export const newestFirst = (list: readonly CardPackage[]) => [...list].sort((a, b) => b.created - a.created || a.id.localeCompare(b.id));

/** What the old localStorage holds (nothing when storage is blocked or holds something else). */
export function readLegacyPackages(): CardPackage[] {
  try {
    const raw = localStorage.getItem(LEGACY_KEY);
    return raw ? (cleanPackages(JSON.parse(raw)) ?? []) : [];
  } catch {
    return [];
  }
}

/** The old packages still to copy: those the database doesn't hold yet (by id), so a repeat copies nothing twice. */
export const packagesToMove = (legacy: readonly CardPackage[], have: ReadonlySet<string>) => legacy.filter((p) => !have.has(p.id));

const movedAlready = () => {
  try {
    return !!localStorage.getItem(MOVED_KEY);
  } catch {
    return false;
  }
};

let ready: Promise<void> | null = null;
/** Copies the old localStorage packages into the database, once per device. Safe to call any number of times. */
export function packagesReady(): Promise<void> {
  ready ??= (async () => {
    if (typeof localStorage === 'undefined' || movedAlready()) return;
    const legacy = readLegacyPackages();
    // Nothing saved the old way: nothing to move and nothing written (no flag either; checking again costs nothing).
    if (!legacy.length) return;
    await db.transaction('rw', db.packages, async () => {
      const have = new Set((await db.packages.toCollection().primaryKeys()) as string[]);
      const add = packagesToMove(legacy, have);
      if (add.length) await db.packages.bulkAdd(add);
    });
    // Only after the copy is safely in the database. The old key itself stays as it was (the backup).
    try {
      localStorage.setItem(MOVED_KEY, String(Date.now()));
    } catch {
      /* private mode: the copy simply runs again next time, and adds nothing new */
    }
  })().catch((e) => {
    ready = null; // try again next time; the old copy is untouched
    throw e;
  });
  return ready;
}

/** Every saved package, newest first. */
export async function allPackages(): Promise<CardPackage[]> {
  await packagesReady().catch(() => {});
  return newestFirst(await db.packages.toArray());
}

export async function createPackage(name: string, cards: string[]): Promise<CardPackage> {
  await packagesReady().catch(() => {});
  const clean = [...new Set(cards.map((c) => c.trim()).filter(Boolean))];
  const pkg: CardPackage = { id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, name: name.trim() || 'Untitled Package', cards: clean, created: Date.now() };
  await db.packages.add(pkg);
  return pkg;
}

export async function deletePackage(id: string) {
  await packagesReady().catch(() => {});
  await db.packages.delete(id);
}

// ---- sync: comparing and merging two devices' packages (pure, used by lib/sync and lib/syncmerge) ----

const body = (p: CardPackage | undefined) => (p ? `${p.name}\u0000${p.cards.join('\u0001')}` : '');

/** A text form that is the same when two copies hold the same packages (order doesn't matter). No list = none. */
export const packagesKey = (list?: readonly CardPackage[]) =>
  (list ?? [])
    .map((p) => `${p.id}\u0002${body(p)}`)
    .sort()
    .join('\n');

/**
 * Packages merged from this device and the cloud, against the copy both last held (base).
 * A copy WITHOUT a packages list (`undefined`) comes from an app version from before packages synced: it says nothing
 * about packages, so it never removes any. Without a base list, every package from both sides is kept.
 * With one: a package only on one side is new there (kept), or was deleted on the other side (gone, unless it changed
 * since). The same package on both sides: the side that changed it wins, else this device's.
 */
export function mergePackages(base: readonly CardPackage[] | undefined, mine: readonly CardPackage[] | undefined, theirs: readonly CardPackage[] | undefined): CardPackage[] | undefined {
  if (!mine && !theirs) return undefined;
  if (!theirs) return newestFirst(mine!);
  if (!mine) return newestFirst(theirs);
  const B = base ? new Map(base.map((p) => [p.id, p])) : null;
  const T = new Map(theirs.map((p) => [p.id, p]));
  const M = new Map(mine.map((p) => [p.id, p]));
  const out: CardPackage[] = [];
  for (const m of mine) {
    const t = T.get(m.id);
    const b = B?.get(m.id);
    if (t) out.push(b && body(m) === body(b) ? t : m);
    else if (!b || body(m) !== body(b)) out.push(m); // new here, or deleted in the cloud but changed here
  }
  for (const t of theirs) {
    if (M.has(t.id)) continue;
    const b = B?.get(t.id);
    if (!b || body(t) !== body(b)) out.push(t); // new in the cloud, or deleted here but changed there
  }
  return newestFirst(out.map((p) => ({ ...p, cards: [...p.cards] })));
}
