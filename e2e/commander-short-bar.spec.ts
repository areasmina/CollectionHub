import { expect, test } from '@playwright/test';
import { cards, mockWorld, seed } from './mock';

// Dec 4 (Guillermo): on the commander page the SHORT stamp sits on the header's bottom-left corner, out of the TO BUY · BEST FOR MY CARDS · FORGE row, and FILTER · search · DISPLAY is exactly as wide as
// START · EXPLORE · TUNE above it.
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

test('SHORT stamp sits on the header bottom-left corner, not in the action row', async ({ page }) => {
  const stamp = page.locator('.vhero > .os-hero-short .short-stamp');
  await expect(stamp).toBeVisible();
  await expect(stamp).toContainText('SHORT');
  await expect(page.locator('.dstrip .dacts .shortin')).toHaveCount(0);
  const [hero, s] = await Promise.all([page.locator('.vhero').boundingBox(), stamp.boundingBox()]);
  // left edge inside the frame, on the bottom edge (overlapping the frame's bottom line)
  expect(s!.x).toBeGreaterThanOrEqual(hero!.x);
  expect(s!.x).toBeLessThan(hero!.x + 40);
  expect(s!.y).toBeLessThan(hero!.y + hero!.height);
  expect(s!.y + s!.height).toBeGreaterThan(hero!.y + hero!.height);
  // it never covers what comes next (START · EXPLORE · TUNE) or the readiness tiles
  const next = await page.getByRole('navigation', { name: 'Deckbuilding journey' }).boundingBox();
  expect(s!.y + s!.height).toBeLessThanOrEqual(next!.y + 1);
  for (const t of await page.locator('.vhero .vtile').all()) {
    const b = (await t.boundingBox())!;
    expect(s!.y).toBeGreaterThanOrEqual(b.y + b.height - 1);
  }
  // still opens the shortfall breakdown
  await stamp.click();
  await expect(page.locator('.shortpop')).toBeVisible();
});

test('FILTER · search · DISPLAY is as wide as START · EXPLORE · TUNE', async ({ page }) => {
  const [bar, journey] = await Promise.all([page.locator('.onebar').boundingBox(), page.getByRole('navigation', { name: 'Deckbuilding journey' }).boundingBox()]);
  expect(Math.abs(bar!.x - journey!.x)).toBeLessThanOrEqual(1);
  expect(Math.abs(bar!.width - journey!.width)).toBeLessThanOrEqual(1);
});
