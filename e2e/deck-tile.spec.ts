import { expect, test } from '@playwright/test';
import { fits, mockWorld, seed } from './mock';

// My Decks tile, tightened (Dec 4): the whole deck name shows (no "DOCTOR DOOM, KING OF..."), colour identity and the
// whole-deck price sit under it without opening the ▾, and the % row is slim (its 44px tap area is invisible), so the
// box under the 3D stack has no dead space.
test('My Decks tile: full name, colours and price up front, slim % row', async ({ page }) => {
  await mockWorld(page);
  await seed(page);
  await page.evaluate(async () => {
    const db: IDBDatabase = await new Promise((ok) => (indexedDB.open('collectionhub').onsuccess = (e: any) => ok(e.target.result)));
    const tx = db.transaction(['decks'], 'readwrite');
    tx.objectStore('decks').put({ profile: 1, name: 'Doctor Doom, King of Latveria', commander: 'Lotus Cobra', cards: [{ name: 'Lotus Cobra', qty: 1 }, { name: 'Forest', qty: 30 }], updated: Date.now() + 1000 });
    await new Promise((ok) => (tx.oncomplete = ok));
  });
  await page.evaluate(() => (localStorage.setItem('ch:tab', 'decks'), localStorage.setItem('ch:deckzoom', 'm')));
  await page.reload();
  const tile = page.locator('.dgrid > .dtile').filter({ hasText: 'Doctor Doom' });
  await expect(tile.locator('.cinfo-price')).toHaveText(/^≈CA\$\d/);
  await expect(tile.locator('.cinfo-meta .pips')).toHaveAttribute('aria-label', /Colours: /);
  const name = await tile.locator('.nm b').evaluate((e) => ({ cut: e.scrollHeight > e.clientHeight + 1 }));
  expect(name.cut).toBe(false);
  const row = await tile.locator('.cmatch').evaluate((e) => ({ h: e.getBoundingClientRect().height, hit: parseFloat(getComputedStyle(e, '::after').height) }));
  expect(row.h).toBeLessThan(28);
  expect(row.hit).toBeGreaterThanOrEqual(44);
  // The price moved up front, so the ▾ peek no longer repeats it; the % row still opens the peek.
  await tile.locator('.cmatch').click();
  await expect(tile).toHaveAttribute('data-peek', 'true');
  await expect(tile.locator('.cfoot')).toContainText('cards');
  await expect(tile.locator('.cfoot')).not.toContainText('≈');
  await fits(page, ['.dgrid > .dtile']);
});
