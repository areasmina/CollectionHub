import { expect, test } from '@playwright/test';
import { mockWorld, seed, settled } from './mock';

/** Guillermo, Dec 4: "the tools and the next step … are sticking to the screen, do not do that, leave them where they
 *  are". The deck strip (status line, TOOLS, NEXT tips) scrolls away with the page at every size. */
test('Forge: the deck strip with TOOLS and NEXT scrolls with the page instead of pinning to the top', async ({ page }) => {
  await mockWorld(page);
  await seed(page);
  await page.evaluate(() => localStorage.setItem('ch:tab', 'decks'));
  await page.reload();
  await page.locator('.dcard').first().click();
  await expect(page.locator('.forgetop')).toBeVisible();
  await settled(page);
  const strip = page.locator('main.dpage > .dstrip');
  await expect(strip).toBeVisible();
  // room to scroll on the small fake deck
  await page.evaluate(() => ((document.querySelector('.lists') as HTMLElement).style.minHeight = '3000px'));
  const before = (await strip.boundingBox())!.y;
  await page.evaluate((y) => window.scrollBy(0, y), before + 800);
  await expect.poll(async () => (await strip.boundingBox())!.y).toBeLessThan(before - 700);
});
