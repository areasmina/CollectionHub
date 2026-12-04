import { expect, test, type Page } from '@playwright/test';
import { addSignet, cards, fits, mockWorld, seed } from './mock';

// Dec 4 (Guillermo): on the commander page the SHORT stamp is out of the TO BUY · BEST FOR MY CARDS · FORGE row, and
// FILTER · search · DISPLAY is exactly as wide as START · EXPLORE · TUNE above it.
// Dec 4, round 2: hung off the header's corner it covered START while forging, so it now sits in the header's flow,
// beside DECK ≈ on the collection-match line.
test.beforeEach(async ({ page }) => {
  await mockWorld(page);
  await seed(page);
  // one copy of everything and a second deck with the same cards, so the copies check finds shortfalls
  await page.evaluate(async (cs) => {
    const db: IDBDatabase = await new Promise((ok, no) => {
      const q = indexedDB.open('collectionhub');
      q.onsuccess = () => ok(q.result);
      q.onerror = no;
    });
    const tx = db.transaction(['entries', 'decks'], 'readwrite');
    tx.objectStore('entries').clear();
    cs.forEach((c, i) => tx.objectStore('entries').put({ profile: 1, cardId: c.id, name: c.name, qty: 1, set: 'tst', cn: String(i) }));
    tx.objectStore('decks').put({ profile: 1, name: 'Neku Wheels', commander: 'Nekusar, the Mindrazer', cards: cs.map((c) => ({ name: c.name, qty: 1 })), updated: Date.now() });
    await new Promise((ok) => (tx.oncomplete = ok));
  }, cards);
  await page.evaluate(() => localStorage.setItem('ch:tab', 'discover'));
  await page.reload();
  await page.locator('.cgrid.os-rows .ccard').first().click();
  await expect(page.locator('.vhero')).toBeVisible();
  await expect(page.locator('.onebar')).toBeVisible();
});

const overlaps = (a: { x: number; y: number; width: number; height: number }, b: { x: number; y: number; width: number; height: number }) =>
  a.x < b.x + b.width - 1 && b.x < a.x + a.width - 1 && a.y < b.y + b.height - 1 && b.y < a.y + a.height - 1;

/** The stamp sits inside the header, on the collection-match line, and covers nothing around it. */
async function stampFits(page: Page) {
  const stamp = page.locator('.vhero .vmatch .os-hero-short .short-stamp');
  await expect(stamp).toBeVisible();
  await expect(stamp).toContainText('SHORT');
  const [hero, s, match] = await Promise.all([page.locator('.vhero').boundingBox(), stamp.boundingBox(), page.locator('.vhero .vmatch').boundingBox()]);
  // inside the header frame and on its match line
  expect(s!.x).toBeGreaterThanOrEqual(hero!.x);
  expect(s!.x + s!.width).toBeLessThanOrEqual(hero!.x + hero!.width + 1);
  expect(s!.y).toBeGreaterThanOrEqual(match!.y - 1);
  expect(s!.y + s!.height).toBeLessThanOrEqual(match!.y + match!.height + 1);
  // it never covers the readiness tiles, the action row or START · EXPLORE · TUNE
  const others = page.locator('.vhero .vtile, .dstrip .dacts > *, nav[aria-label="Deckbuilding journey"], .vhero .vmatch .num, .vhero .vmatch small, .vhero .os-deckval');
  for (const o of await others.all()) {
    const b = await o.boundingBox();
    if (b && b.width > 0) expect(overlaps(s!, b), `stamp covers ${await o.evaluate((e) => e.className)}`).toBe(false);
  }
  await fits(page, ['.vhero .os-hero-short .short-stamp']);
  // still opens the shortfall breakdown
  await stamp.click();
  await expect(page.locator('.shortpop')).toBeVisible();
}

test('SHORT stamp sits on the header\'s collection-match line, not in the action row, and covers nothing', async ({ page }) => {
  await expect(page.locator('.dstrip .dacts .shortin')).toHaveCount(0);
  await stampFits(page);
});

test('SHORT stamp still covers nothing while forging (TUNE, no action row under the header)', async ({ page }) => {
  await addSignet(page);
  await page.locator('.cgrid.os-rows .ccard').first().click();
  await page.getByRole('button', { name: 'Swap Sol Ring', exact: true }).click();
  await page.getByRole('dialog', { name: 'Swap Sol Ring' }).locator('.picks button', { hasText: 'Arcane Signet' }).first().click();
  await expect(page.getByRole('navigation', { name: 'Deckbuilding journey' }).locator('[aria-current="step"]')).toHaveText(/TUNE/);
  await stampFits(page);
});

test('FILTER · search · DISPLAY is as wide as START · EXPLORE · TUNE', async ({ page }) => {
  const [bar, journey] = await Promise.all([page.locator('.onebar').boundingBox(), page.getByRole('navigation', { name: 'Deckbuilding journey' }).boundingBox()]);
  expect(Math.abs(bar!.x - journey!.x)).toBeLessThanOrEqual(1);
  expect(Math.abs(bar!.width - journey!.width)).toBeLessThanOrEqual(1);
});
