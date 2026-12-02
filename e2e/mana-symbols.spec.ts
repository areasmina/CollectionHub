import { expect, test } from '@playwright/test';
import { mockWorld, seed } from './mock';

// OVERRIDE // OS step 3 (Dec 2), the app-wide colour identity rule: a colour or a cost is always Scryfall's real mana
// symbol (saved in the app, so it works offline), in WUBRG order, and screen readers hear the colour names.
test.beforeEach(async ({ page }) => {
  await mockWorld(page);
  await seed(page);
});

const srcs = (els: Element[]) => els.map((e) => (e as HTMLImageElement).getAttribute('src'));

test('commander colours are real mana symbols, WUBRG order, named in words', async ({ page }) => {
  await page.evaluate(() => localStorage.setItem('ch:tab', 'discover'));
  await page.reload();
  // Tatyova is blue-green: blue comes before green
  const pips = page.locator('.pips').first();
  await expect(pips).toBeVisible();
  await expect(pips).toHaveAttribute('aria-label', 'Colours: Blue, Green');
  expect(await pips.locator('img.manasym').evaluateAll(srcs)).toEqual(['/mana/U.svg', '/mana/G.svg']);
  // the picture really loads (bundled in the app, not fetched from Scryfall)
  const img = pips.locator('img.manasym').first();
  await expect.poll(() => img.evaluate((e) => (e as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
  // no old letter tile frames around the symbol
  const box = await img.evaluate((e) => { const s = getComputedStyle(e); return { b: s.borderTopWidth, sh: s.boxShadow }; });
  expect(box).toEqual({ b: '0px', sh: 'none' });
});

test('colour filter buttons are mana symbols: five on Discover, six (colourless too) in Collection', async ({ page }) => {
  await page.evaluate(() => localStorage.setItem('ch:tab', 'discover'));
  await page.reload();
  await page.getByRole('button', { name: /filter/i }).first().click();
  const btns = page.locator('.mana-filter-btn');
  await expect(btns.first()).toBeVisible();
  const imgs = btns.locator('img.manasym');
  const got = await imgs.evaluateAll(srcs);
  for (const c of ['W', 'U', 'B', 'R', 'G']) expect(got).toContain(`/mana/${c}.svg`);
  // the buttons keep their names for screen readers
  await expect(btns.filter({ has: page.locator('img[src="/mana/U.svg"]') })).toHaveAttribute('aria-label', /blue/i);

  await page.keyboard.press('Escape');
  await page.evaluate(() => localStorage.setItem('ch:tab', 'collection'));
  await page.reload();
  await page.getByRole('button', { name: /filter/i }).first().click();
  const cb = page.locator('.fsheet2 .mana-filter-btn');
  await expect(cb.first()).toBeVisible();
  const cs = await cb.locator('img.manasym').evaluateAll(srcs);
  expect(cs).toEqual(['/mana/W.svg', '/mana/U.svg', '/mana/B.svg', '/mana/R.svg', '/mana/G.svg', '/mana/C.svg']);
  await expect(page.locator('.fsheet2 .cless')).toHaveCount(0); // the old ◇ glyph is gone
});

test('mana costs in the detailed list are real symbols', async ({ page }) => {
  await page.evaluate(() => {
    localStorage.setItem('ch:tab', 'decks');
    localStorage.setItem('ch:cardview', 'list');
  });
  await page.reload();
  await page.locator('.dcard', { hasText: 'Tatyova Lands' }).click();
  const cost = page.locator('.manapips').first();
  await expect(cost).toBeVisible();
  await expect(cost).toHaveAttribute('aria-label', /^Mana cost: \{/);
  const s = await cost.locator('img.manasym').evaluateAll(srcs);
  expect(s.length).toBeGreaterThan(0);
  for (const x of s) expect(x).toMatch(/^\/mana\/[0-9A-Z]+\.svg$/);
  await expect(cost).not.toContainText('{');
});
