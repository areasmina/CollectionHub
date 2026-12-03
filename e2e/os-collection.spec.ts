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
  // By default only the BINDER ransom-letter title is shown; clicking it toggles actions on
  await expect(page.locator('.coll .ctab.on')).toHaveCount(0);
  await expect(page.locator('.coll .bmbtn')).toHaveCount(0);
  await head.click({ button: 'right' });
  await expect(page.locator('.coll .bmenu')).toBeVisible();
  await page.keyboard.press('Escape');
  await head.click();
  const on = page.locator('.coll .ctab.on');
  await expect(on).toContainText('CARDS');
  const look = (sel: string) => page.locator(sel).first().evaluate((e) => { const s = getComputedStyle(e); return [s.backgroundColor, s.fontFamily]; });
  const [onBg, onFont] = await look('.coll .ctab.on');
  expect(onBg).not.toBe('rgb(230, 0, 18)'); // paper, no longer the red sticker
  expect(onFont).toMatch(/Space Mono/i);
  const [impBg] = await look('.coll .slip-btn.import');
  expect(impBg).toBe('rgb(255, 248, 36)');
  await fits(page, ['.coll .chead2', '.coll .ctab-acts']);
  // My Decks: clicking MY DECKS toggles the same tab row and buttons
  await page.evaluate(() => localStorage.setItem('ch:tab', 'decks'));
  await page.reload();
  await expect(page.locator('.dlist .slip-btn.import')).toHaveCount(0);
  await page.locator('.dlist .decksbar.os-chero').click();
  const [deckImp] = await look('.dlist .slip-btn.import');
  expect(deckImp).toBe(impBg);
});

// Step 7b: BY SET, ManaBox-style. One flat row per set: symbol, name over CODE · year · ≈value, owned/size with a
// progress bar, ×copies. Display only: the numbers come from the binder and Scryfall's set size.
test('BY SET rows: name, code and year, owned of set size with a bar, copies', async ({ page }) => {
  await mockWorld(page);
  await seed(page);
  await page.evaluate(() => localStorage.setItem('ch:tab', 'collection'));
  await page.reload();
  await page.getByRole('button', { name: /^Display:/ }).click();
  await page.getByRole('dialog', { name: 'Display' }).getByRole('group', { name: 'Group' }).getByRole('button', { name: 'BY SET' }).click();
  await page.keyboard.press('Escape');
  const row = page.locator('.setgrp > summary').first();
  await expect(row.locator('.h')).toContainText('Test Set');
  await expect(row.locator('.os-setsub')).toHaveText(/^TST · 2024 · ≈CA\$[\d,.]+$/);
  // the seed holds 8 different cards (20 copies) from a 280-card set
  await expect(row.locator('.os-setprog')).toHaveAttribute('aria-label', '8 of 280 cards in this set');
  await expect(row.locator('.os-setn')).toHaveText('8/280');
  await expect(row.locator('.n')).toHaveText('×20');
  const name = (await row.locator('.h').boundingBox())!;
  expect(name.width).toBeGreaterThan(80); // the name gets the room, never squeezed to a few letters
  await fits(page, ['.setgrp > summary']);
  await row.click();
  await expect(page.locator('.setgrp .ctile').first()).toBeVisible();
});
