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

test('TOP FIT dossier: the best-owned commander, crop-marked, and one tap opens it', async ({ page }) => {
  const tf = page.locator('.os-topfit');
  await expect(tf).toBeVisible();
  await expect(tf.locator('.os-money')).toHaveText('TOP FIT // 100%');
  await expect(tf.locator('.os-stamp')).toHaveText('READY');
  await expect(tf.locator('.os-tf-name')).toHaveText(/Tatyova/i);
  expect(await tf.locator('.os-tf-name').evaluate((e) => getComputedStyle(e).fontFamily)).toContain('Syne');
  await expect(tf.locator('.os-crop')).toHaveCount(2);
  await expect(tf.locator('img.manasym')).toHaveCount(2);
  await expect(tf.locator('.u-meter i')).toHaveCount(10);
  await expect(tf).toHaveAttribute('aria-label', /Top fit: Tatyova.*100% of the average deck owned/);
  await fits(page, ['.os-dhero', '.os-topfit']);
  // it hides while you search, so it never contradicts the list
  await page.getByRole('searchbox', { name: 'Search commander' }).fill('zzz');
  await expect(tf).toHaveCount(0);
  await page.getByRole('searchbox', { name: 'Search commander' }).fill('');
  await tf.click();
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
