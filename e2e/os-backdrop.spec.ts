import { expect, test } from '@playwright/test';
import { mockWorld, seed } from './mock';

// OVERRIDE // OS backdrop (Dec 2): the mockup's screen background (near-black with a 14px dot grid and faint rays)
// replaces the punk zine page decor (torn red sheet, cream edge, light streaks, big doodles, grain overlay).
for (const tab of ['discover', 'collection', 'decks']) {
  test(`${tab}: mockup dot-grid backdrop, no zine sheet, streaks, doodles or grain`, async ({ page }) => {
    await mockWorld(page);
    await seed(page);
    await page.evaluate((t) => localStorage.setItem('ch:tab', t), tab);
    await page.reload();
    await expect(page.locator('.decor').first()).toBeAttached();
    const bg = await page.evaluate(() => { const s = getComputedStyle(document.body); return [s.backgroundImage, s.backgroundColor]; });
    expect(bg[0]).toContain('radial-gradient');
    expect(bg[1]).toBe('rgb(9, 9, 11)');
    for (const sel of ['.decor .sheet', '.decor .streak', '.decor > svg', '.grainlayer']) {
      const shown = await page.locator(sel).evaluateAll((els) => els.filter((e) => getComputedStyle(e).display !== 'none').length);
      expect(shown, sel).toBe(0);
    }
  });
}
