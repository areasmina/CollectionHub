import { expect, test } from '@playwright/test';
import { fits, mockWorld, seed } from './mock';

// OVERRIDE // OS step 7 (Dec 2): Collection head as the mockup's screen 03. YOUR COLLECTION in small ransom letters
// on the red halftone slash, CARDS · ANALYTICS as the segmented control (paper for the open tab, Space Mono), + DECK as
// a ghost button and IMPORT as the yellow signal button. My Decks shares the same tab row, so it matches.
test('Collection head: slash title, mono seg tabs, signal IMPORT; My Decks wears the same row', async ({ page }) => {
  await mockWorld(page);
  await seed(page);
  await page.evaluate(() => localStorage.setItem('ch:tab', 'collection'));
  await page.reload();
  const head = page.locator('.coll .chead2.os-chero');
  await expect(head.locator('.ztitle')).toHaveAttribute('aria-label', 'Collection');
  await expect(head.locator('.os-ctw > .slash')).toHaveCount(1);
  const on = page.locator('.coll .ctab.on');
  await expect(on).toContainText('CARDS');
  const look = (sel: string) => page.locator(sel).first().evaluate((e) => { const s = getComputedStyle(e); return [s.backgroundColor, s.fontFamily]; });
  const [onBg, onFont] = await look('.coll .ctab.on');
  expect(onBg).not.toBe('rgb(230, 0, 18)'); // paper, no longer the red sticker
  expect(onFont).toMatch(/Space Mono/i);
  const [impBg] = await look('.coll .slip-btn.import');
  expect(impBg).toBe('rgb(255, 248, 36)');
  await fits(page, ['.coll .chead2', '.coll .ctab-acts']);
  // My Decks: the same tab row and buttons
  await page.evaluate(() => localStorage.setItem('ch:tab', 'decks'));
  await page.reload();
  const [deckImp] = await look('.dlist .slip-btn.import');
  expect(deckImp).toBe(impBg);
});
