import { expect, test } from '@playwright/test';
import { mockWorld, seed } from './mock';

// OVERRIDE // OS phase 1 (Dec 2): every tape wears the same detailed texture (fibres, grain, sheen, crinkle, torn ends)
// over its own colour, and the texture never lands on a card picture.
test.beforeEach(async ({ page }) => {
  await mockWorld(page);
  await seed(page);
});

const bg = (e: Element) => getComputedStyle(e).backgroundImage;

test('tapes carry the detailed texture; card pictures stay clean', async ({ page }) => {
  await page.evaluate(() => localStorage.setItem('ch:tab', 'discover'));
  await page.reload();
  const tagline = page.locator('.discohero .titlewrap > .tagline');
  await expect(tagline).toBeVisible();
  const tb = await tagline.evaluate(bg);
  expect(tb).toContain('data:image/svg+xml'); // fibre / grain / sheen layers
  expect(tb).toContain('linear-gradient'); // crinkle and torn ends
  // contrast: the tagline's own colour is still underneath
  expect(await tagline.evaluate((e) => getComputedStyle(e).backgroundColor)).toBe('rgb(10, 10, 10)');

  await page.evaluate(() => localStorage.setItem('ch:tab', 'collection'));
  await page.reload();
  const price = page.locator('.ztile .price.tapey').first();
  await expect(price).toBeAttached();
  expect(await price.evaluate(bg)).toContain('data:image/svg+xml');
  // sacred card rule: the card picture has no texture over it
  const imgs = page.locator('.ztile img');
  await expect(imgs.first()).toBeAttached();
  for (const b of await imgs.evaluateAll((els) => els.map((e) => getComputedStyle(e).backgroundImage))) expect(b).toBe('none');
});
