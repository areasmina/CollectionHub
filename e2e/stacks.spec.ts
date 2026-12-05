import { expect, test, type Page } from '@playwright/test';
import { fits, mockWorld, seed } from './mock';

// STACKS view (Guillermo, Dec 4: "like Archidekt or Moxfield, with the animation and all"). Each card group is a column
// of overlapped cards with only the name bars showing; pointing at a card (mouse) or tapping it (touch) slides the
// cards below out of the way. Card pictures keep their 63:88 shape. Before this, the view showed a plain grid (phone)
// or one card per row with no overlap (tablet, desktop).

async function openStacks(page: Page) {
  await mockWorld(page);
  await seed(page);
  await page.evaluate(() => {
    localStorage.setItem('ch:tab', 'decks');
    localStorage.setItem('ch:cardview', 'stacks');
  });
  await page.reload();
  await page.locator('.dgrid > .dtile').first().click();
  await expect(page.locator('.dpage .lists.is-stacks ul.zstacks').first()).toBeVisible();
}

const lands = (page: Page) => page.locator('.dpage .lists.is-stacks details.cat', { hasText: /lands \(/i }).first().locator('ul.zstacks > li');
const boxOf = (page: Page, i: number) => lands(page).nth(i).evaluate((e) => { const r = e.getBoundingClientRect(); const img = e.querySelector('.timg')!.getBoundingClientRect(); return { top: r.top, imgTop: img.top, w: img.width, h: img.height }; });

test('Stacks: columns by type, cards overlapped to their name bars, card shape kept', async ({ page }, info) => {
  await openStacks(page);
  await expect(lands(page)).toHaveCount(2);
  await lands(page).first().scrollIntoViewIfNeeded();
  const [a, b] = [await boxOf(page, 0), await boxOf(page, 1)];
  expect(Math.abs(a.w / a.h - 63 / 88)).toBeLessThan(0.02); // never squeezed
  const peek = b.imgTop - a.imgTop;
  expect(peek, 'the next card covers all but the name bar').toBeGreaterThan(a.w * 0.12);
  expect(peek).toBeLessThan(a.h * 0.3);
  // the covered card's name bar is still what you touch there
  const hit = await page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.closest('li')?.getAttribute('data-card'), [a.w / 2 + (await lands(page).first().boundingBox())!.x, a.imgTop + 6]);
  expect(hit).toBe('Forest');
  // groups sit side by side as columns (phones at M: two across)
  const tops = await page.locator('.dpage .lists.is-stacks > details.cat').evaluateAll((els) => els.slice(0, 2).map((e) => Math.round(e.getBoundingClientRect().top)));
  expect(tops[0]).toBe(tops[1]);
  await fits(page, ['.dpage .lists.is-stacks > details.cat']);
  await page.screenshot({ path: `test-results/stacks-${info.project.name}.png` });
});

test('Stacks: pointing at (mouse) or tapping (touch) a covered card parts the stack below it', async ({ page }, info) => {
  await openStacks(page);
  const first = lands(page).first();
  await first.scrollIntoViewIfNeeded();
  const before = await boxOf(page, 1);
  if (info.project.name === 'desktop') {
    await first.hover({ position: { x: 30, y: 8 } });
  } else {
    await first.tap({ position: { x: 30, y: 8 } });
    await expect(first).toHaveAttribute('data-lift', '');
    await expect(page.locator('.swapnote')).toHaveCount(0); // the first tap only lifts
  }
  const a = await boxOf(page, 0);
  await expect.poll(async () => (await boxOf(page, 1)).imgTop - before.imgTop).toBeGreaterThan(a.h * 0.6);
  // the whole first card is now readable: its bottom is clear of the next card, once the slide (a CSS transition) ends.
  // Polled: the check above passes at 60% of the way, so a single read here could land mid-slide (Dec 5, CI on #195).
  await expect.poll(async () => (await boxOf(page, 1)).imgTop).toBeGreaterThanOrEqual(a.imgTop + a.h);
});
