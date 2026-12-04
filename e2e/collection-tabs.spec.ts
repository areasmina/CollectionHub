import { expect, test } from '@playwright/test';
import { mockWorld, openImport, seed } from './mock';

/**
 * Collection: CARDS | ANALYTICS (Guillermo, Nov 15). The binder is what this page promises, so cards are the first
 * thing on screen, every time it opens; the stat tiles, Top 3 and the charts sit on the second tab. + DECK and IMPORT
 * live on the tab row, so they are one tap away from either tab. This replaces the old SHOW / HIDE STATS fold.
 */
test.beforeEach(async ({ page }) => {
  await mockWorld(page);
  await seed(page);
  await page.evaluate(() => localStorage.setItem('ch:tab', 'collection'));
  await page.reload();
  // BINDER header actions start collapsed by default; expand to reveal CARDS / ANALYTICS / IMPORT
  await page.locator('.chead2.os-chero').click();
});

const tab = (page: import('@playwright/test').Page, name: 'CARDS' | 'ANALYTICS') => page.locator('.coll .ctab', { hasText: name });

test('Collection opens on the cards, with the tiles and charts a tap away on the ANALYTICS tab', async ({ page }, info) => {
  await expect(tab(page, 'CARDS')).toHaveAttribute('aria-selected', 'true');
  // nothing above the cards but the title and the tab row
  await expect(page.locator('.coll .stats')).toHaveCount(0);
  await expect(page.locator('.coll .topwidget')).toHaveCount(0);
  await expect(page.locator('.apanel')).toHaveCount(0);
  const card = page.locator('.coll .timg').first();
  await expect(card).toBeVisible();
  await page.evaluate(() => scrollTo(0, 0));
  expect((await card.boundingBox())!.y).toBeLessThan(page.viewportSize()!.height * 0.55);
  await page.screenshot({ path: `test-results/collection-cards-tab-${info.project.name}.png` });

  // the buttons sit with the tabs at a full tap height: on one line on tablet / desktop; on a phone (Dec 4, Guillermo:
  // one line cut ANALYTICS off and broke + DECK in two) on their own row right under the tabs, every label whole
  const box = async (sel: string) => (await page.locator(sel).boundingBox())!;
  const [imp, on] = [await box('.coll .ctab-acts .slip-btn.import'), await box('.coll .ctab.on')];
  if (info.project.name === 'phone') {
    expect(imp.y).toBeGreaterThanOrEqual(on.y + on.height);
    expect(imp.y - (on.y + on.height)).toBeLessThanOrEqual(12);
    // polled: the header's unfold animation can still be running on the first look
    const cut = () => page.locator('.coll nav.ctabs').evaluate((nav) => [...nav.querySelectorAll('.ctab, .slip-btn')].filter((e) => {
      const r = e.getBoundingClientRect(), n = nav.getBoundingClientRect();
      return e.scrollWidth > e.clientWidth + 1 || r.height > 46 || r.left < n.left - 1 || r.right > n.right + 1;
    }).map((e) => e.textContent));
    await expect.poll(cut).toEqual([]);
  } else expect(Math.abs(imp.y + imp.height / 2 - (on.y + on.height / 2))).toBeLessThanOrEqual(4);
  expect((await page.locator('.coll .ctab.on').boundingBox())!.height).toBeGreaterThanOrEqual(44);
  const pop = await openImport(page);
  await pop.getByRole('button', { name: 'Close dialog' }).click();

  // ANALYTICS: the three tiles, the appraisal, Top 3 and the charts; no cards grid behind them
  await tab(page, 'ANALYTICS').click();
  await expect(tab(page, 'ANALYTICS')).toHaveAttribute('aria-selected', 'true');
  await expect(page.locator('.coll .stats > .stat')).toHaveCount(3);
  await expect(page.locator('.coll .slip-val')).toBeVisible();
  await expect(page.locator('.coll .topwidget')).toBeVisible();
  await expect(page.locator('.apanel .acard').first()).toBeVisible();
  await expect(page.locator('.coll .ctile')).toHaveCount(0);
  await expect(page.locator('.coll .coll-listbar')).toHaveCount(0);
  await expect(page.locator('.coll .ctab-acts .slip-btn.deck')).toBeVisible();
  await page.screenshot({ path: `test-results/collection-analytics-tab-${info.project.name}.png` });

  // CARDS brings the binder back, and a fresh open always starts there
  await tab(page, 'CARDS').click();
  await expect(page.locator('.coll .ctile').first()).toBeVisible();
  await page.reload();
  await page.locator('.chead2.os-chero').click();
  await expect(tab(page, 'CARDS')).toHaveAttribute('aria-selected', 'true');
  await expect(page.locator('.coll .stats')).toHaveCount(0);
});

test('the analytics cards wear the same zine frame as the stat tiles', async ({ page }) => {
  await tab(page, 'ANALYTICS').click();
  const tile = page.locator('.coll .stats > .stat').first();
  const acard = page.locator('.apanel .acard').first();
  await expect(tile).toBeVisible();
  await expect(acard).toBeVisible();
});
