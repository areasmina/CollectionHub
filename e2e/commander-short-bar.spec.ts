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
  // measured in one go, once the page has settled (the hero grows while EDHREC's data and the tiles arrive)
  const geo = () =>
    page.evaluate(() => {
      const r = (e: Element | null) => e!.getBoundingClientRect();
      const hero = r(document.querySelector('.vhero'));
      const s = r(document.querySelector('.vhero > .os-hero-short .short-stamp'));
      const next = r(document.querySelector('nav[aria-label="Deckbuilding journey"]'));
      const tiles = [...document.querySelectorAll('.vhero .vtile')].map((t) => r(t));
      return {
        // left edge inside the frame, on the frame's bottom line
        left: s.left >= hero.left && s.left < hero.left + 40,
        onEdge: s.top < hero.bottom && s.bottom > hero.bottom,
        // it never covers what comes next (START · EXPLORE · TUNE) or the readiness tiles
        clearOfNext: s.bottom <= next.top + 1,
        clearOfTiles: tiles.every((t) => s.top >= t.bottom - 1 || s.right <= t.left || s.left >= t.right),
      };
    });
  await expect.poll(geo).toEqual({ left: true, onEdge: true, clearOfNext: true, clearOfTiles: true });
  // still opens the shortfall breakdown
  await stamp.click();
  await expect(page.locator('.shortpop')).toBeVisible();
});

test('FILTER · search · DISPLAY is as wide as START · EXPLORE · TUNE', async ({ page }) => {
  const [bar, journey] = await Promise.all([page.locator('.onebar').boundingBox(), page.getByRole('navigation', { name: 'Deckbuilding journey' }).boundingBox()]);
  expect(Math.abs(bar!.x - journey!.x)).toBeLessThanOrEqual(1);
  expect(Math.abs(bar!.width - journey!.width)).toBeLessThanOrEqual(1);
});
