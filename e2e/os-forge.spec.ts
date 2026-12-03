import { expect, test } from '@playwright/test';
import { mockWorld, seed } from './mock';

// OVERRIDE // OS step 8b (Dec 2): The Forge as the mockup's screen 05. Look only: the role counts, suggestion order,
// Theme Chips and Live Suggestions behave exactly as before. Panels are chassis boxes, headings and role meters are
// Space Mono, and the island's Forge mode reads FORGE stamp · CARDS | STATS | BUY seg · SAVE in volt.
test('Forge: chassis panels, mono role meters, island seg with paper CARDS and a volt SAVE', async ({ page }, info) => {
  await mockWorld(page);
  await seed(page);
  await page.evaluate(() => localStorage.setItem('ch:tab', 'discover'));
  await page.reload();
  await page.locator('.cgrid.os-rows .ccard').first().click();
  await page.getByRole('button', { name: /FORGE/ }).first().click();
  const island = page.locator('.forge-island-wrap');
  await expect(island).toBeVisible();
  const cards = island.locator('.fcube > button[aria-selected="true"]');
  await expect(cards).toHaveCount(1);
  expect(await cards.evaluate((e) => getComputedStyle(e).fontFamily)).toMatch(/Space Mono/i);
  expect(await cards.evaluate((e) => getComputedStyle(e).backgroundColor)).toBe('rgb(244, 241, 234)');
  expect(await island.locator('.forgetop .u-btn.primary.forge').evaluate((e) => getComputedStyle(e).backgroundColor)).toBe('rgb(255, 248, 36)');
  if (info.project.name === 'desktop') {
    const panel = page.locator('.dside.forge-analysis');
    await expect(panel).toBeVisible();
    expect(await panel.evaluate((e) => getComputedStyle(e).backgroundColor)).toBe('rgb(18, 18, 22)');
    expect(await panel.locator('.fmeters li.fm > .fl').first().evaluate((e) => getComputedStyle(e).fontFamily)).toMatch(/Space Mono/i);
  }
});
