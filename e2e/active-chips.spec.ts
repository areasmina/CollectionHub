import { expect, test, type Page } from '@playwright/test';
import { closeOpts, mockWorld, opts, seed } from './mock';

/**
 * Active settings as chips (audit roadmap, phase 2; the one bar, Nov 28): whatever narrows a commander page or a deck
 * page shows under the bar as a removable chip, with "Clear all" and "N of M cards shown", the same strip Collection,
 * My Decks and Discover use.
 */
test.beforeEach(async ({ page }) => {
  await mockWorld(page);
  await seed(page);
});

/** Sets SHOW or ONLY in the FILTER sheet, then closes it. */
const pick = async (page: Page, group: 'Show' | 'Only', value: string) => {
  const d = await opts(page, '.lists');
  await d.getByRole('group', { name: group, exact: true }).getByRole('button', { name: value, exact: true }).click();
  await closeOpts(page);
};

test('Commander page: SHOW and ONLY appear as chips; each chip removes its setting, Clear all removes them all', async ({ page }, info) => {
  await page.locator('.ccard').first().click();
  await expect(page.locator('details.cat').first()).toBeVisible();
  const chips = page.getByRole('group', { name: 'Active filters' });
  await expect(chips).toHaveCount(0); // nothing on: no strip
  await pick(page, 'Show', 'OWNED ONLY');
  await expect(chips.locator('.fchip')).toHaveText(['OWNED ONLY ✕']);
  await pick(page, 'Only', 'UNDER CA$5');
  await expect(chips.locator('.fchip')).toHaveCount(2);
  await expect(chips.getByRole('button', { name: 'Remove filter UNDER CA$5' })).toBeVisible();
  await expect(chips.getByRole('status')).toContainText(/\d+ of \d+ cards shown/);
  // the strip stays inside the screen and the chips are tappable
  const box = (await chips.boundingBox())!;
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(page.viewportSize()!.width + 1);
  await page.screenshot({ path: `test-results/active-chips-commander-${info.project.name}.png` });
  await chips.getByRole('button', { name: 'Remove filter OWNED ONLY' }).click();
  await expect(chips.locator('.fchip')).toHaveText(['UNDER CA$5 ✕']);
  await pick(page, 'Show', 'OWNED ONLY');
  await chips.getByRole('button', { name: 'Clear all' }).click();
  await expect(chips).toHaveCount(0);
  // the settings really went back, not just the chips
  const d = await opts(page, '.lists');
  await expect(d.getByRole('group', { name: 'Only', exact: true }).getByRole('button', { name: 'EVERY CARD' })).toHaveAttribute('aria-pressed', 'true');
  await expect(d.getByRole('group', { name: 'Show', exact: true }).getByRole('button', { name: 'ALL CARDS' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.lists .onebar').getByRole('button', { name: 'Filter cards', exact: true })).toBeVisible(); // and FILTER counts none
});

test('Deck page: ONLY appears as a chip and the chip removes it', async ({ page }) => {
  await page.evaluate(() => localStorage.setItem('ch:tab', 'decks'));
  await page.reload();
  await page.locator('.dcard').first().click();
  await expect(page.locator('details.cat').first()).toBeVisible();
  const chips = page.getByRole('group', { name: 'Active filters' });
  await expect(chips).toHaveCount(0);
  await pick(page, 'Only', 'UNDER CA$5');
  await expect(chips.locator('.fchip')).toHaveText(['UNDER CA$5 ✕']);
  await chips.locator('.fchip').click();
  await expect(chips).toHaveCount(0);
  await expect(page.locator('details.cat').first()).toBeVisible();
});
