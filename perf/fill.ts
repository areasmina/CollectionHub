import type { Page } from '@playwright/test';

/** The speed tests' big binder (shared by speed.spec.ts and scroll.spec.ts). */
export const SIZE = { unique: Number(process.env.SPEED_UNIQUE ?? 6000), entries: Number(process.env.SPEED_ENTRIES ?? 10000), commanders: 150, decks: 25 };

export async function fillForSpeed(page: Page) {
  await page.goto('/');
  await page.waitForSelector('.pillnav', { state: 'attached' });
  await page.evaluate(async (S) => {
    const db: IDBDatabase = await new Promise((ok) => (indexedDB.open('collectionhub').onsuccess = (e: any) => ok(e.target.result)));
    const tx = db.transaction(['entries', 'decks', 'cards'], 'readwrite');
    const COL = [['W'], ['U'], ['B'], ['R'], ['G'], ['G', 'U'], ['B', 'R'], ['W', 'U'], ['B', 'G'], ['R', 'W'], ['U', 'B', 'R'], []];
    const TYPES = ['Instant', 'Sorcery', 'Creature — Elf', 'Artifact', 'Enchantment', 'Land', 'Creature — Human Wizard', 'Planeswalker'];
    const RAR = ['common', 'uncommon', 'rare', 'mythic'];
    const ids: string[] = [];
    const names: string[] = [];
    for (let i = 0; i < S.unique; i++) {
      const id = `${i.toString(16).padStart(8, '0')}-5eed-4bbb-8ccc-${String(i).padStart(12, '0')}`;
      const cmdr = i < S.commanders;
      const name = cmdr ? `Speed Commander ${i}, the Tester` : `Speed Card ${i}`;
      const ci = COL[i % COL.length];
      ids.push(id);
      names.push(name);
      tx.objectStore('cards').put({
        id, name, key: name.toLowerCase(), type: cmdr ? 'Legendary Creature — Human Wizard' : TYPES[i % TYPES.length],
        text: cmdr ? 'Whenever you cast a spell, draw a card.' : `Speed test card number ${i}. Draw a card.`, ci, set: `s${i % 40}`, cn: String(i),
        img: `https://cards.scryfall.io/small/front/0/0/${id}.jpg`, usd: ((i % 97) / 7 + 0.1).toFixed(2), usdFoil: ((i % 97) / 3 + 0.2).toFixed(2),
        mana: '{1}{U}', cmc: i % 8, rarity: RAR[i % 4], legal: true, pv: 4, at: Date.now(),
      });
    }
    for (let i = 0; i < S.entries; i++) {
      const c = i % S.unique; // the rest are second printings / foils of the same cards
      tx.objectStore('entries').put({ profile: 1, cardId: ids[c], name: names[c], qty: (i % 3) + 1, set: `s${c % 40}`, cn: String(c), foil: i >= S.unique && i % 2 === 0, added: Date.now() - i * 60_000 });
    }
    for (let d = 0; d < S.decks; d++) {
      const cards = [{ name: names[d], qty: 1 }];
      for (let k = 0; k < 99; k++) cards.push({ name: names[S.commanders + ((d * 97 + k * 13) % (S.unique - S.commanders))], qty: 1 });
      tx.objectStore('decks').put({ profile: 1, name: `Speed Deck ${d + 1}`, commander: names[d], cards, updated: Date.now() - d * 3_600_000, inactive: d >= 10 });
    }
    await new Promise((ok) => (tx.oncomplete = ok));
  }, SIZE);
}
