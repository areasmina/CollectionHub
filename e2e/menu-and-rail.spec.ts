import { expect, test } from '@playwright/test';
import { mockWorld, seed, settled } from './mock';

/**
 * Round 7c (Guillermo, Nov 16): three things that belong to the whole app.
 *  - the jump rail is drawn over the cards, never behind them;
 *  - the ⋮ on a card is nearly invisible while you read the card and clear as soon as you point at it;
 *  - the ⋮ options button is the first thing on every tool bar ("should be a world rule in the app").
 */
test.beforeEach(async ({ page }) => {
  await mockWorld(page);
  await seed(page);
});

test('The jump rail is painted over the cards, not behind them', async ({ page }, info) => {
  await page.evaluate(() => localStorage.setItem('ch:tab', 'decks'));
  await page.reload();
  await page.locator('.dcard', { hasText: 'Tatyova Lands' }).click();
  const rail = page.getByRole('navigation', { name: 'Jump to section' });
  if (info.project.name === 'phone') {
    await expect(page.locator('.dpage .lists').first()).toBeAttached();
    await page.locator('.lists > .os-quickadd > .tbar').first().evaluate((e) => e.scrollIntoView({ block: 'start' }));
  }
  await expect(rail).toBeVisible();
  await settled(page);
  // Every rail tag is the thing the browser hits at its own centre: nothing from the card list is on top of it.
  // The sticky tool bar is frame and sits over everything in its lane; the cards must not.
  const buried = await rail.evaluate((nav) => {
    const bad: string[] = [];
    for (const b of nav.querySelectorAll('button')) {
      const r = b.getBoundingClientRect();
      const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2) as HTMLElement | null;
      if (!hit || nav.contains(hit) || hit.closest('.tbar, .pillnav, .islandwrap')) continue;
      bad.push(`${b.getAttribute('aria-label')} → ${hit.tagName.toLowerCase()}.${String(hit.className).split(' ')[0]}`);
    }
    return bad;
  });
  expect(buried, 'rail tags covered by the cards').toEqual([]);
});

test('A card\'s ⋮ is faint until you point at it', async ({ page }) => {
  await page.evaluate(() => localStorage.setItem('ch:tab', 'collection'));
  await page.reload();
  const tile = page.locator('.coll .ctile').first();
  await expect(tile).toBeVisible();
  const more = tile.locator('.morebtn').first();
  const rest = await more.evaluate((e) => Number(getComputedStyle(e).opacity));
  const canHover = await page.evaluate(() => matchMedia('(hover: hover)').matches && matchMedia('(min-width: 701px)').matches);
  if (!canHover) {
    // a finger cannot hover: the dots keep enough presence to be found, and still stay out of the way
    expect(rest).toBeGreaterThan(0.3);
    expect(rest).toBeLessThan(0.7);
  } else {
    expect(rest).toBeLessThan(0.35);
    await tile.hover();
    await expect.poll(() => more.evaluate((e) => Number(getComputedStyle(e).opacity))).toBe(1);
  }
  // it is still a full tap target, whatever its colour
  const box = (await more.boundingBox())!;
  expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(24);
});

// Nov 16 rule ("⋮ first on every tool bar"), updated by the one bar (Nov 28): the first thing on a bar is the button
// that opens its settings, FILTER, now that every list screen is on the one bar.
test('The settings button is the first thing on every tool bar: FILTER on the one bar', async ({ page }) => {
  await page.evaluate(() => localStorage.setItem('ch:tab', 'collection'));
  await page.reload();
  const one = page.locator('.coll .onebar');
  await expect(one).toBeVisible();
  expect(await one.evaluate((b) => b.firstElementChild?.classList.contains('ob-filter'))).toBe(true);
  // Discover moved onto the one bar too (step 3)
  await page.evaluate(() => localStorage.setItem('ch:tab', 'discover'));
  await page.reload();
  const disc = page.locator('.dfind .onebar');
  await expect(disc).toBeVisible();
  expect(await disc.evaluate((b) => b.firstElementChild?.classList.contains('ob-filter'))).toBe(true);
  expect(await disc.evaluate((b) => [...b.children].filter((e) => e.getBoundingClientRect().width > 4).every((e, _, all) => e.getBoundingClientRect().left >= all[0].getBoundingClientRect().left - 1))).toBe(true);
  // the deck page's own list bar follows the same rule
  await page.evaluate(() => localStorage.setItem('ch:tab', 'decks'));
  await page.reload();
  await page.locator('.dcard', { hasText: 'Tatyova Lands' }).click();
  const bar = page.locator('.lists .onebar').first();
  await expect(bar).toBeVisible();
  expect(await bar.evaluate((b) => b.firstElementChild?.classList.contains('ob-filter'))).toBe(true);
  // and the commander page's
  await page.evaluate(() => localStorage.setItem('ch:tab', 'discover'));
  await page.reload();
  await page.locator('.ccard').first().click();
  const cbar = page.locator('.dpage .lists .onebar').first();
  await expect(cbar).toBeVisible();
  expect(await cbar.evaluate((b) => b.firstElementChild?.classList.contains('ob-filter'))).toBe(true);
  // no ⋮ is left on any bar
  await expect(page.locator('.tbmore')).toHaveCount(0);
});
