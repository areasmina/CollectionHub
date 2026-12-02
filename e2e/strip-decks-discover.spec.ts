import { expect, test } from '@playwright/test';
import { closeOpts, display, fits, mockWorld, seed } from './mock';

/** The same control bar on Discover and on a deck page: sort sits in the bar, active filters show as chips with a reset. */
test.beforeEach(async ({ page }) => {
  await mockWorld(page);
  await seed(page);
});

test('Discover on the one bar: FILTER · search · DISPLAY; sort in DISPLAY with a dot; a colour shows as a chip and Clear all brings the commanders back', async ({ page }, info) => {
  await page.evaluate(() => localStorage.setItem('ch:tab', 'discover'));
  await page.reload();
  await expect(page.locator('.ccard').first()).toBeVisible();
  const bar = page.locator('.dfind .onebar');
  const kids = await bar.evaluate((el) => [...el.children].map((c) => (c.classList.contains('ob-filter') ? 'filter' : c.classList.contains('tsearch') ? 'search' : c.classList.contains('ob-display') ? 'display' : c.className)));
  expect(kids).toEqual(['filter', 'search', 'display']);
  await fits(page, ['.dfind .onebar', '.dfind .onebar > *']);
  for (const b of await bar.locator('> *').evaluateAll((els) => els.map((e) => e.getBoundingClientRect()))) expect(Math.min(b.width, b.height)).toBeGreaterThanOrEqual(44);
  // the old bar's ⋮, sort list and SIZE button are gone
  await expect(page.locator('.dfind .tbmore, .dfind .sortsel, .dfind .qzoom-btn')).toHaveCount(0);
  await page.screenshot({ path: `test-results/discover-onebar-${info.project.name}.png` });

  // DISPLAY: size and sort; a sort other than % OWNED, most first, shows the dot
  const disp = bar.getByRole('button', { name: /^Display:/ });
  await expect(disp.locator('.ob-dot')).toHaveCount(0);
  await disp.click();
  const display = page.getByRole('dialog', { name: 'Display' });
  // the tile grid is one tap away (View: GRID), then its card size
  await display.getByRole('group', { name: 'View' }).getByRole('button', { name: 'GRID', exact: true }).click();
  await expect(page.locator('.cgrid')).toHaveAttribute('data-view', 'grid');
  await display.getByRole('group', { name: 'Card size' }).getByRole('button', { name: 'L', exact: true }).click();
  await expect(page.locator('.cgrid')).toHaveAttribute('data-zoom', 'l');
  await display.getByRole('group', { name: 'Sort' }).getByRole('button', { name: 'NAME A→Z' }).click();
  await display.getByRole('button', { name: 'DONE' }).click();
  await expect(disp).toHaveText(/GRID · L/);
  await expect(disp.locator('.ob-dot')).toBeVisible();

  // FILTER: colour, counted on the button, a chip with N of M under the bar
  await bar.getByRole('button', { name: 'Filter commanders' }).click();
  const filter = page.getByRole('dialog', { name: 'Filter commanders' });
  await fits(page, ['.fsheet2']);
  await filter.getByRole('button', { name: 'Red' }).click();
  await filter.getByRole('button', { name: /^SHOW/ }).click();
  await expect(bar.getByRole('button', { name: 'Filter commanders, 1 active' })).toBeVisible();
  const chips = page.getByRole('group', { name: 'Active filters' });
  await expect(chips.getByRole('button', { name: 'Remove filter Red' })).toBeVisible();
  await expect(chips.getByRole('status')).toHaveText('0 of 1 commanders shown');
  await fits(page, ['.fchips']);
  await chips.getByRole('button', { name: 'Clear all' }).click();
  await expect(chips).toHaveCount(0);
  await expect(page.locator('.ccard')).toHaveCount(1);
});

test('Deck page: sort is in DISPLAY at every width, and a sort that is not the usual one shows the dot', async ({ page }) => {
  await page.evaluate(() => localStorage.setItem('ch:tab', 'decks'));
  await page.reload();
  await page.locator('.dcard', { hasText: 'Tatyova Lands' }).click();
  await expect(page.locator('.lists .onebar select, .lists .onebar .sortsel')).toHaveCount(0);
  const btn = page.locator('.lists .onebar .ob-display');
  await expect(btn.locator('.ob-dot')).toHaveCount(0);
  const d = await display(page, '.lists');
  await fits(page, ['.ob-sheet']);
  await d.getByRole('group', { name: 'Sort' }).getByRole('button', { name: 'NAME A→Z' }).click();
  await closeOpts(page);
  await expect(btn.locator('.ob-dot')).toBeVisible();
  await expect(btn).toHaveAttribute('aria-label', /sorted name a→z/);
});
