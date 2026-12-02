import { expect, test } from '@playwright/test';
import { mockWorld, seed } from './mock';

// OVERRIDE // OS step 10 (Dec 2): a Collection card leans toward the mouse at a quarter of the deck stacks' strength
// (at most 4° and 5°), and is flat at rest and again when the mouse leaves. Card integrity: never rotated in the grid.
test('Collection card: gentle tilt under the mouse, flat at rest and after', async ({ page }, info) => {
  test.skip(info.project.name === 'phone', 'mouse only: touch never tilts');
  await mockWorld(page);
  await seed(page);
  await page.evaluate(() => localStorage.setItem('ch:tab', 'collection'));
  await page.reload();
  const art = page.locator('.ctile .cart').first();
  await expect(art).toBeVisible();
  expect(await art.evaluate((e) => getComputedStyle(e).transform)).toBe('none'); // flat at rest
  const b = (await art.boundingBox())!;
  await page.mouse.move(b.x + b.width * 0.85, b.y + b.height * 0.15); // near the top-right corner
  await expect.poll(() => art.evaluate((e) => e.style.getPropertyValue('--cty'))).not.toBe('');
  const [rx, ry] = await art.evaluate((e) => [parseFloat(e.style.getPropertyValue('--ctx')), parseFloat(e.style.getPropertyValue('--cty'))]);
  expect(rx).toBeGreaterThan(0);
  expect(ry).toBeGreaterThan(0);
  expect(rx).toBeLessThanOrEqual(4);
  expect(ry).toBeLessThanOrEqual(5);
  await page.mouse.move(2, 2);
  await expect.poll(() => art.evaluate((e) => e.style.getPropertyValue('--ctx'))).toBe('');
  await expect.poll(() => art.evaluate((e) => getComputedStyle(e).transform)).toBe('none');
});
