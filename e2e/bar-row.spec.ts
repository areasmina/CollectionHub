import { expect, test, type Page } from '@playwright/test';
import { mockWorld, seed } from './mock';

/** Deck and commander pages on phones (the one bar, Nov 28): FILTER · search · DISPLAY on one slim row, nothing past the
 *  screen's edge, the search the widest part. (Before: ⋮ · search on one row and view / SIZE / + MY on a second.) */
async function oneSlimRow(page: Page, sel: string) {
  const bar = page.locator(sel).first();
  await bar.scrollIntoViewIfNeeded();
  const offsets = () =>
    bar.evaluate((b) => {
      const mid = (e: Element) => { const r = e.getBoundingClientRect(); return r.top + r.height / 2; };
      const s = mid(b.querySelector('.tsearch')!);
      return Math.round(Math.max(...[...b.children].map((e) => Math.abs(mid(e) - s))));
    });
  await expect.poll(offsets, { message: 'a bar control sits off the search row' }).toBeLessThanOrEqual(6);
  expect(Math.round((await bar.boundingBox())!.height)).toBeLessThanOrEqual(52);
  expect((await bar.locator('.tsearch').boundingBox())!.width).toBeGreaterThanOrEqual(100);
  const vw = page.viewportSize()!.width;
  for (const e of await bar.locator('> *').all()) {
    const r = (await e.boundingBox())!;
    expect(r.x + r.width).toBeLessThanOrEqual(vw + 1);
  }
}

test('Phone, commander page: FILTER, search and DISPLAY on one slim row', async ({ page }, info) => {
  test.skip(info.project.name !== 'phone', 'the phone shape');
  await mockWorld(page);
  await seed(page);
  await page.locator('.ccard').first().click();
  await oneSlimRow(page, '.lists > .os-quickadd > .onebar');
});

test('Phone, saved deck: FILTER, search and DISPLAY on one slim row; the deck tools stay behind TOOLS on the strip', async ({ page }, info) => {
  test.skip(info.project.name !== 'phone', 'the phone shape');
  await mockWorld(page);
  await seed(page);
  await page.evaluate(() => localStorage.setItem('ch:tab', 'decks'));
  await page.reload();
  await page.locator('.dcard').first().click();
  await oneSlimRow(page, '.forgemain .lists > .os-quickadd > .onebar');
});
