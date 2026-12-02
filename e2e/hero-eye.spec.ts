import { expect, test } from '@playwright/test';
import { fits, mockWorld, seed } from './mock';

test.beforeEach(async ({ page }) => {
  await mockWorld(page);
  await seed(page);
});

// Guillermo, Dec 2: "can we bring back the eye logo we had before instead of the floating cards?"
// The Discover header art is the flaming eye again (fire, eyeball with a moving iris, hanging skull, orbiting
// cherub and imp), not the five floating mana cards. Everything around it (title, tagline, the one bar) stays.
test('Discover header shows the flaming eye, not the floating cards', async ({ page }, info) => {
  const eye = page.locator('.discohero .eyedoodle');
  await expect(eye).toBeVisible();
  await expect(eye.locator('.eyeball')).toHaveCount(1);
  await expect(eye.locator('.firebeat')).toHaveCount(1);
  await expect(eye.locator('.eyeball .iris')).toHaveCount(1);
  await expect(eye.locator('image[href="/cherub.png"]')).toHaveCount(1);
  await expect(eye.locator('.mana-card-bob')).toHaveCount(0);
  // decorative only: hidden from screen readers, never takes taps from the title or the bar
  await expect(eye).toHaveAttribute('aria-hidden', 'true');
  expect(await eye.evaluate((e) => getComputedStyle(e).pointerEvents)).toBe('none');
  await expect(page.locator('.discohero .tagline')).toBeVisible();
  await fits(page, ['.discohero']);
  await page.locator('.discohero').screenshot({ path: `test-results/hero-eye-${info.project.name}.png` });
});
