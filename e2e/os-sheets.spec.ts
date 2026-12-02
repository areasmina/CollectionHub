import { expect, test } from '@playwright/test';
import { mockWorld, seed } from './mock';

// OVERRIDE // OS step 9 (Dec 2): the FILTER and DISPLAY sheets as the mockup's "FILTER // PARAMS" and
// "DISPLAY // MATRIX". Look only: every option, count and 44px target stays. Mono head, colour buttons fill with their
// mana colour when on, chips turn volt, DISPLAY choices are a seg with paper for the chosen one, SHOW / DONE in volt.
test.beforeEach(async ({ page }) => {
  await mockWorld(page);
  await seed(page);
  await page.evaluate(() => localStorage.setItem('ch:tab', 'collection'));
  await page.reload();
});

test('FILTER // PARAMS: mono head, mana-coloured colour buttons, volt chips and SHOW', async ({ page }) => {
  await page.getByRole('button', { name: /^Filter/ }).first().click();
  const sheet = page.locator('.ob-sheet');
  await expect(sheet.locator('.ob-ttl')).toHaveText('FILTER // PARAMS');
  await expect(sheet).toHaveAttribute('aria-label', /filter/i); // the dialog keeps its name
  const blue = sheet.getByRole('button', { name: 'Blue' });
  await blue.click();
  expect(await blue.evaluate((e) => getComputedStyle(e).backgroundColor)).toBe('rgb(47, 123, 214)');
  const creature = sheet.getByRole('button', { name: /^CREATURE$/i });
  await creature.click();
  expect(await creature.evaluate((e) => getComputedStyle(e).color)).toBe('rgb(255, 248, 36)');
  expect((await creature.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  expect(await sheet.locator('.fs-foot .u-btn.primary').evaluate((e) => getComputedStyle(e).backgroundColor)).toBe('rgb(255, 248, 36)');
});

test('DISPLAY // MATRIX: chosen option on paper, long sort names wrap inside their cell', async ({ page }) => {
  await page.getByRole('button', { name: /^Display:/ }).click();
  const sheet = page.getByRole('dialog', { name: 'Display' });
  await expect(sheet.locator('.ob-ttl')).toHaveText('DISPLAY // MATRIX');
  const on = sheet.getByRole('group', { name: 'View' }).locator('[aria-pressed="true"]');
  expect(await on.evaluate((e) => getComputedStyle(e).backgroundColor)).toBe('rgb(244, 241, 234)');
  for (const b of await sheet.getByRole('group', { name: 'Sort' }).locator('button').all()) {
    const fits = await b.evaluate((e) => e.scrollWidth <= e.clientWidth + 1);
    expect(fits, `${await b.textContent()} spills out of its cell`).toBe(true);
  }
});

// Guillermo (Dec 2): every FILTER option row stays on one line; when it doesn't fit it scrolls sideways.
test('FILTER: every option row is one line and scrolls sideways when it does not fit', async ({ page }) => {
  await page.getByRole('button', { name: /^Filter/ }).first().click();
  const sheet = page.locator('.ob-sheet');
  const rows = sheet.locator('.fs-group:not(.ob-choice) > .fs-row');
  expect(await rows.count()).toBeGreaterThanOrEqual(6);
  for (let i = 0; i < (await rows.count()); i++) {
    const row = rows.nth(i);
    const sel = `row ${i}`;
    const tops = await row.locator('.u-chip').evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().top)));
    expect(new Set(tops).size, sel).toBe(1);
    const { sw, cw } = await row.evaluate((e) => ({ sw: e.scrollWidth, cw: e.clientWidth }));
    if (sw > cw) {
      await row.evaluate((e) => (e.scrollLeft = e.scrollWidth));
      expect(await row.evaluate((e) => e.scrollLeft), sel).toBeGreaterThan(0);
      const last = row.locator('.u-chip').last();
      await expect(last).toBeInViewport();
      await last.click(); // the last chip is reachable and still works
      await expect(last).toHaveAttribute('aria-pressed', 'true');
    }
  }
  const ruler = await sheet.evaluate((e) => e.scrollWidth <= e.clientWidth + 1);
  expect(ruler).toBe(true); // the sheet itself never scrolls sideways
});
