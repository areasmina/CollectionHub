/**
 * Reusable Card Packages (Archidekt-inspired):
 * Save a set of cards (e.g. "Dimir Ramp", "Staple Removal") in localStorage and drop them into any deck in 1 click.
 */
export interface CardPackage {
  id: string;
  name: string;
  cards: string[];
  created: number;
}

const KEY = 'ch:card_packages:v1';

export function loadPackages(): CardPackage[] {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as CardPackage[]) : [];
  } catch {
    return [];
  }
}

export function savePackages(list: CardPackage[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(list));
  } catch {}
}

export function createPackage(name: string, cards: string[]): CardPackage[] {
  const clean = [...new Set(cards.map((c) => c.trim()).filter(Boolean))];
  const next: CardPackage[] = [
    { id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, name: name.trim() || 'Untitled Package', cards: clean, created: Date.now() },
    ...loadPackages(),
  ];
  savePackages(next);
  return next;
}

export function deletePackage(id: string): CardPackage[] {
  const next = loadPackages().filter((p) => p.id !== id);
  savePackages(next);
  return next;
}
