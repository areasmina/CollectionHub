import { expect, test } from '@playwright/test';
import { fits, mockWorld, seed } from './mock';

// OVERRIDE // OS step 5 (Dec 2): Discover as the mockup's screen 01. Small ransom title on a red halftone slash with the
// flaming eye at its end, a TOP FIT dossier (crop marks, Syne name, colours, decks, 10-dot matrix), then slim rows.
test.beforeEach(async ({ page }) => {
  await mockWorld(page);
  await seed(page);
  await page.evaluate(() => localStorage.setItem('ch:tab', 'discover'));
  await page.reload();
});

test('hero with eye doodle and first commander row opens dossier', async ({ page }) => {
  const hero = page.locator('.os-dhero');
  await expect(hero).toBeVisible();
  await expect(hero.locator('.os-deye')).toBeVisible();
  const firstRow = page.locator('.cgrid.os-rows .ccard').first();
  await expect(firstRow).toBeVisible();
  await fits(page, ['.os-dhero', '.cgrid.os-rows .ccard']);
  await page.getByRole('searchbox', { name: 'Search commander' }).fill('zzz');
  await expect(firstRow).toHaveCount(0);
  await page.getByRole('searchbox', { name: 'Search commander' }).fill('');
  await firstRow.click();
  await expect(page.locator('.vcard').first()).toBeVisible();
});

test('slim rows: card, name, colours + decks avg, then % and dots on the right', async ({ page }) => {
  const row = page.locator('.cgrid.os-rows .ccard').first();
  await expect(row).toBeVisible();
  // measured once the row has settled (the thumb and fonts load after the row first shows, which moved it on slow runs)
  const boxes = () => Promise.all([row.locator('.os-rthumb'), row.locator('.cinfo'), row.locator('.cmatch')].map((l) => l.boundingBox()));
  await expect.poll(async () => { const [a, , m] = await boxes(); return Math.abs(a!.y + a!.height / 2 - (m!.y + m!.height / 2)); }).toBeLessThan(12); // one line, centred
  const [art, info, match] = await boxes();
  expect(art!.x).toBeLessThan(info!.x);
  expect(info!.x).toBeLessThan(match!.x);
  await expect(row.locator('.cfoot')).toContainText(/DECKS AVG/i);
  expect(await row.locator('.cmatch b').evaluate((e) => getComputedStyle(e).fontFamily)).toContain('Space Mono');
  expect(await row.evaluate((e) => getComputedStyle(e).borderBottomStyle)).toBe('dashed');
  await fits(page, ['.cgrid.os-rows .ccard']);
});
