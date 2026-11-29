import { expect, test } from '@playwright/test';
import { display, mockWorld, opts, seed } from './mock';

// The one bar (Nov 28): FILTER decides which cards show, DISPLAY how they look. On the commander page FILTER holds
// SHOW, ONLY and the EDHREC deck (PIN & WITHOUT, then THEME, GEAR, PRICE CAP); sort, view and size are never in it.
test('Commander and saved deck: FILTER holds what narrows the list, DISPLAY holds view and sort, no dropdowns', async ({ page }) => {
  await mockWorld(page);
  await seed(page);
  await page.locator('.ccard').first().click();
  await expect(page.locator('.vhero')).toBeVisible();

  const f = await opts(page, '.dpage .lists');
  await expect(f.getByRole('group', { name: 'Show', exact: true })).toBeVisible();
  await expect(f.getByRole('group', { name: 'Only', exact: true })).toBeVisible();
  const edh = f.getByRole('region', { name: 'EDHREC deck' });
  const cfRow = edh.locator('.cfilter .cf-row');
  await expect(cfRow.locator('.tab', { hasText: 'PIN' })).toBeVisible();
  await expect(cfRow.locator('.tab', { hasText: 'WITHOUT' })).toBeVisible();
  await expect(f.locator('.fs-foot').getByRole('button', { name: 'APPLY PINS' })).toBeVisible(); // on the footer: a card list under PIN never covers it
  await expect(edh.getByRole('group', { name: 'EDHREC themes' })).toBeVisible();
  await expect(edh.locator('.fs-group > .lbl', { hasText: 'Gear' })).toBeVisible();
  await expect(edh.locator('.fs-group > .lbl', { hasText: 'Price cap' })).toBeVisible();
  // never in FILTER: sort, view, size; and no dropdowns anywhere in the sheet
  await expect(f.getByRole('group', { name: /^(Sort|View|Card size)$/ })).toHaveCount(0);
  await expect(f.locator('select, .pickgrid, .sbox.pick')).toHaveCount(0);
  await page.keyboard.press('Escape');

  const d = await display(page, '.dpage .lists');
  await expect(d.getByRole('group', { name: 'View' })).toBeVisible();
  await expect(d.getByRole('group', { name: 'Sort' })).toBeVisible();
  await expect(d.locator('select')).toHaveCount(0);
  await page.keyboard.press('Escape');

  // the saved deck: the same two sheets, plus Group in DISPLAY
  await page.evaluate(() => localStorage.setItem('ch:tab', 'decks'));
  await page.reload();
  await page.locator('.dcard', { hasText: 'Tatyova Lands' }).click();
  const f2 = await opts(page, '.dpage .lists');
  await expect(f2.getByRole('group', { name: 'Show', exact: true })).toBeVisible();
  await expect(f2.getByRole('region', { name: 'EDHREC deck' })).toHaveCount(0); // a saved deck has no EDHREC source
  await page.keyboard.press('Escape');
  const d2 = await display(page, '.dpage .lists');
  await expect(d2.getByRole('group', { name: 'Group' })).toBeVisible();
});
