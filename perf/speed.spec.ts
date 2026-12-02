import { expect, test, type Page } from '@playwright/test';
import { writeFileSync, mkdirSync } from 'node:fs';
import { mockWorld } from '../e2e/mock';

/**
 * Big-collection speed test (tidy-up step 9, Dec 2). Fills the app with a large binder, then times what a person
 * waits for on the main screens. Scryfall and EDHREC are mocked (e2e/mock.ts), so network time is not counted: this
 * measures the app's own work. On the phone run the CPU is slowed 4x to stand in for a mid-range Android phone.
 * Results: printed, and written to test-results/speed-<project>.json.
 */
const SIZE = { unique: Number(process.env.SPEED_UNIQUE ?? 6000), entries: Number(process.env.SPEED_ENTRIES ?? 10000), commanders: 150, decks: 25 };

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

/** Time from `start` until `done` resolves, in seconds (one decimal). */
async function time(label: string, results: Record<string, number>, start: () => Promise<unknown>, done: () => Promise<unknown>) {
  const t = Date.now();
  await start();
  await done();
  results[label] = Math.round((Date.now() - t) / 100) / 10;
  console.log(`  ${label}: ${results[label]} s`);
}

const open = async (page: Page, tab: string) => {
  await page.evaluate((t) => localStorage.setItem('ch:tab', t), tab);
  return page.reload();
};

test('big collection: how long the main screens take', async ({ page, context }, info) => {
  await mockWorld(page);
  await fillForSpeed(page);
  const cdp = await context.newCDPSession(page);
  if (info.project.name === 'phone') await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  const r: Record<string, number> = {};
  console.log(`${info.project.name}: ${SIZE.entries} binder rows, ${SIZE.unique} unique cards, ${SIZE.commanders} commanders, ${SIZE.decks} decks`);

  // Discover: the commanders you own, then the EDHREC match on every tile
  await time('Discover: first commander tiles', r, () => open(page, 'discover'), () => expect(page.locator('.disc .ccard').first()).toBeVisible());
  await time('Discover: every tile has its % owned', r, async () => {}, () => expect(page.locator('.disc .ccard .own')).toHaveCount(0));
  await time('Discover again (EDHREC pages saved): every % owned', r, () => open(page, 'discover'), async () => {
    await expect(page.locator('.disc .ccard').first()).toBeVisible();
    await expect(page.locator('.disc .ccard .own')).toHaveCount(0);
  });
  await time('Discover: search one commander', r, () => page.getByLabel('Search commander').fill('Commander 77,'), () => expect(page.locator('.disc .ccard')).toHaveCount(1));

  // Collection: open, show every card, search
  await time('Collection: first cards', r, () => open(page, 'collection'), () => expect(page.locator('.cgrid2 > .ctile').first()).toBeVisible());
  const search = page.locator('input[type="search"]').first();
  await time('Collection: search one card (first 100 showing)', r, () => search.fill('Speed Card 4321'), () => expect(page.locator('.cgrid2 > .ctile')).toHaveCount(1));
  await time('Collection: clear the search', r, () => search.fill(''), () => expect(page.locator('.cgrid2 > .ctile')).toHaveCount(100));
  const more = page.locator('button.more');
  // each SHOW MORE adds 200 cards; time the first and the last press on their own (the list grows in between)
  const tiles = page.locator('.cgrid2 > .ctile');
  // done when the cards left went down (or the button is gone) and the new cards are drawn: a big binder draws only the
  // cards near the screen (rowWindow.ts), so the number of cards on the page no longer tells
  const left = async () => ((await more.count()) ? Number((await more.textContent())?.match(/\((\d+) LEFT\)/)?.[1] ?? 0) : 0);
  const press = async () => {
    const before = await left();
    await more.click();
    await expect.poll(left, { timeout: 120_000, intervals: [50] }).toBeLessThan(before);
    await page.evaluate(() => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok)))); // drawn on screen
  };
  let presses = 0;
  await time('Collection: first SHOW MORE (+200 cards)', r, async () => {}, async () => (await press(), presses++));
  await time('Collection: SHOW MORE until every card shows', r, async () => {}, async () => {
    while (await more.isVisible()) {
      if ((await left()) > 200) await press();
      else await time('Collection: last SHOW MORE', r, async () => {}, press);
      presses++;
    }
  });
  r['Collection: SHOW MORE presses'] = presses;
  r['Collection: cards drawn at the end'] = await tiles.count();
  await time('Collection: search one card (every card showing)', r, () => search.fill('Speed Card 4321'), () =>
    expect(page.locator('.cgrid2 > .ctile')).toHaveCount(1),
  );

  // Decks: the list, then one deck
  await time('My Decks: deck tiles', r, () => open(page, 'decks'), () => expect(page.locator('.dtile').first()).toBeVisible());
  await time('Deck page: the deck\'s cards', r, () => page.locator('.dtile').first().click(), () => expect(page.locator('.ztile, .zrow').nth(20)).toBeVisible());

  const heap = await page.evaluate(() => (performance as any).memory?.usedJSHeapSize ?? 0);
  r['Memory in use (MB)'] = Math.round(heap / 1e6);
  console.log(`  Memory in use: ${r['Memory in use (MB)']} MB`);
  mkdirSync('test-results', { recursive: true });
  writeFileSync(`test-results/speed-${info.project.name}.json`, JSON.stringify({ size: SIZE, seconds: r }, null, 2));
});
