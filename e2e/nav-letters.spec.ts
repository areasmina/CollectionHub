import { expect, test } from '@playwright/test';
import { fits, mockWorld, seed } from './mock';

// OVERRIDE // OS phase 2 (Dec 2): only the active tab wears ransom letters; the others are Space Mono. Each tab's width
// is known from its letter count, so the island makes room smoothly and never spills off a phone. The sync button shows
// the sync symbol instead of the word.
test.beforeEach(async ({ page }) => {
  await mockWorld(page);
  await seed(page);
});

test('nav: ransom letters on the active tab only, steady widths, sync symbol', async ({ page }) => {
  const tabs = page.locator('.pillnav .pill button');
  await expect(tabs).toHaveText(['DISCOVER', 'DECKS', 'COLLECTION']); // labels stay readable text
  for (const name of ['DECKS', 'COLLECTION', 'DISCOVER']) {
    const tab = tabs.filter({ hasText: name });
    await tab.click();
    await expect(tab).toHaveAttribute('aria-current', 'page');
    await expect(page.locator('.pillnav .navransom')).toHaveCount(1);
    await expect(tab.locator('.navransom i')).toHaveCount(name.length);
    expect(await tab.locator('.navransom').getAttribute('aria-hidden')).toBe('true');
    // the others: plain Space Mono, no tiles
    for (const other of await tabs.filter({ hasNotText: name }).all()) {
      await expect(other.locator('.navransom')).toHaveCount(0);
      expect(await other.evaluate((e) => getComputedStyle(e).fontFamily)).toContain('Space Mono');
    }
    // width follows the letters: tiles 11px + 1px gap, 10px padding each side (after the glide settles)
    await expect.poll(async () => Math.round((await tab.boundingBox())!.width)).toBe(name.length * 12 - 1 + 20);
    await fits(page, ['.pillnav']);
  }
  // sync: the symbol, not the word; its state is still read out
  await expect(page.locator('.pillnav .syncpill .sync-ico')).toBeVisible();
  expect((await page.locator('.pillnav .syncpill .sync-lbl').boundingBox())?.width ?? 0).toBeLessThanOrEqual(1); // visually hidden
  await expect(page.locator('.pillnav .syncpill .sync-lbl')).toHaveText('SYNC');
});
