import { expect, test, type Page } from '@playwright/test';
import { writeFileSync, mkdirSync } from 'node:fs';
import { mockWorld } from '../e2e/mock';
import { fillForSpeed, SIZE } from './fill';

/**
 * Big-collection speed test (tidy-up step 9, Dec 2). Fills the app with a large binder, then times what a person
 * waits for on the main screens. Scryfall and EDHREC are mocked (e2e/mock.ts), so network time is not counted: this
 * measures the app's own work. On the phone run the CPU is slowed 4x to stand in for a mid-range Android phone.
 * Results: printed, and written to test-results/speed-<project>.json.
 */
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
