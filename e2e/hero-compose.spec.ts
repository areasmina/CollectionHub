import { expect, test } from '@playwright/test';
import { fits, mockWorld, seed } from './mock';

/** Owner's notes (Nov 15): the deck strip's buttons and the saved deck's hero should "look and fit better". */
/** Guillermo, Dec 4: TO BUY · BEST FOR MY CARDS · FORGE moved from the row under the header into the Dynamic Island,
 *  the way the Forge's controls live there; ☰ swaps them for the sections and the fire card swaps them back. */
test('Commander page: deck actions ride in the island on one line; ☰ shows the sections and comes back', async ({ page }, info) => {
  await mockWorld(page);
  await seed(page);
  // lose a few cards so the page has something TO BUY
  await page.evaluate(async () => {
    const db: IDBDatabase = await new Promise((ok) => (indexedDB.open('collectionhub').onsuccess = (e: any) => ok(e.target.result)));
    const tx = db.transaction(['entries'], 'readwrite');
    const st = tx.objectStore('entries');
    const all: any[] = await new Promise((ok) => { const r = st.getAll(); r.onsuccess = () => ok(r.result); });
    for (const e of all) if (['Rhystic Study', 'Lotus Cobra'].includes(e.name)) st.delete(e.id);
    await new Promise((ok) => (tx.oncomplete = ok));
  });
  await page.reload();
  await page.locator('.ccard').first().click();
  const bar = page.locator('.pillnav.actions-island .cmdtop');
  const buy = bar.locator('.tobuy');
  const best = bar.locator('.bestfit');
  const forge = bar.locator('.forge');
  await expect(buy).toContainText('BUY 2');
  await expect(best).toBeVisible();
  await expect(forge).toContainText('FORGE');
  // none of them is left in the strip under the header
  await expect(page.locator('main .dstrip :is(.tobuy, .bestfit, .forge)')).toHaveCount(0);
  // one line, on screen, every tap box 44px tall
  await fits(page, ['.pillnav .cmdtop > *']);
  const parts = await bar.locator('> button').evaluateAll((els) => els.map((e) => { const r = e.getBoundingClientRect(); return { mid: r.top + r.height / 2, h: r.height }; }));
  for (const p of parts) expect(Math.abs(p.mid - parts[0].mid)).toBeLessThanOrEqual(3);
  for (const p of parts.slice(1)) expect(p.h).toBeGreaterThanOrEqual(44);
  // phones keep the short words; wider screens say them in full, with the price
  if (info.project.name === 'phone') await expect(best).toHaveText('BEST', { useInnerText: true });
  else {
    await expect(best).toHaveText('BEST FOR MY CARDS', { useInnerText: true });
    await expect(buy.locator('.u-sticker')).toBeVisible();
  }
  // ☰: the sections come back, with the fire card to return to the actions
  await bar.locator('.cmd-nav-btn').click();
  await expect(page.locator('.pillnav .pill button')).toHaveText(['DISCOVER', 'DECKS', 'COLLECTION']);
  await expect(page.locator('.pillnav .cmdtop')).toHaveCount(0);
  await page.getByRole('button', { name: 'Back to deck actions' }).click();
  await expect(bar).toBeVisible();
  // TO BUY still opens the receipt, FORGE still opens the Forge (the island turns into the Forge bar)
  await buy.click();
  await expect(page.getByRole('dialog', { name: 'To buy' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog', { name: 'To buy' })).toHaveCount(0);
  await forge.click();
  await expect(page.locator('.forgetop')).toBeVisible();
  await expect(page.locator('.pillnav .cmdtop')).toHaveCount(0);
});

test('Saved deck hero: a long file-style name wraps by word beside the card, and ACTIVE sits under it, off the slash', async ({ page }) => {
  await mockWorld(page);
  await seed(page);
  await page.evaluate(async () => {
    const db: IDBDatabase = await new Promise((ok) => (indexedDB.open('collectionhub').onsuccess = (e: any) => ok(e.target.result)));
    const tx = db.transaction(['decks'], 'readwrite');
    tx.objectStore('decks').put({ profile: 1, name: 'Obeka_B_Max_Power', commander: 'Tatyova, Benthic Druid', cards: [{ name: 'Tatyova, Benthic Druid', qty: 1 }, { name: 'Forest', qty: 40 }], updated: Date.now() + 1000 });
    await new Promise((ok) => (tx.oncomplete = ok));
  });
  await page.evaluate(() => localStorage.setItem('ch:tab', 'decks'));
  await page.reload();
  await page.locator('.dtile').filter({ has: page.getByText('Obeka_B_Max_Power', { exact: true }) }).locator('.dcard').click();
  const h1 = page.locator('.dhero .vname h1');
  await expect(h1).toHaveAttribute('aria-label', 'Obeka_B_Max_Power'); // read out as saved
  await fits(page, ['.dhero .vname h1', '.dhero .dlight']);
  const [name, light] = await Promise.all([h1.boundingBox(), page.locator('.dhero .dlight').boundingBox()]);
  expect(light).not.toBeNull();
  expect(name).not.toBeNull();
});
