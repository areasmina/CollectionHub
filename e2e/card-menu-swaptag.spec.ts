import { expect, test, type Locator, type Page } from '@playwright/test';
import { addSignet, mockWorld, seed } from './mock';

/**
 * Dec 4 (Guillermo):
 *  - the card menu button looks the same in every view and section (Moxfield's idea: a small dark square with a down
 *    caret), shows only on hover or when the card is selected, and never sits on the card's name bar;
 *  - the swap note under a card ("↔ for X") is a slim yellow tape on the art, shown on hover or selection, instead of a
 *    big block under the card; the words stay on the page for screen readers.
 */
test.beforeEach(async ({ page }) => {
  await mockWorld(page);
  await seed(page);
  await addSignet(page);
});

const look = (b: Locator) =>
  b.evaluate((e) => {
    const s = getComputedStyle(e);
    const r = e.getBoundingClientRect();
    return { w: Math.round(r.width), h: Math.round(r.height), bg: s.backgroundColor, radius: s.borderTopLeftRadius, border: s.borderTopColor, svg: !!e.querySelector('svg.cardmore-ico'), text: (e.textContent ?? '').trim() };
  });

/** Selects a card as a finger or the keyboard would (hover on a mouse) and returns its menu button. */
async function reveal(page: Page, card: Locator, focusOn: Locator = card) {
  const more = card.locator('.cardmore').first();
  if (await page.evaluate(() => matchMedia('(hover: hover)').matches)) await card.hover();
  else await focusOn.focus();
  await expect.poll(() => more.evaluate((e) => Number(getComputedStyle(e).opacity))).toBe(1);
  return more;
}

/** The commander page in TUNE after swapping Sol Ring for Arcane Signet. */
async function swapped(page: Page) {
  await page.locator('.cgrid.os-rows .ccard').first().click();
  await page.getByRole('button', { name: 'Swap Sol Ring', exact: true }).click();
  await page.getByRole('dialog', { name: 'Swap Sol Ring' }).locator('.picks button', { hasText: 'Arcane Signet' }).first().click();
  const tile = page.locator('ul.zgrid > li.ztile[data-card="Arcane Signet"]').first();
  await expect(tile).toBeAttached();
  return tile;
}

test('One card menu button: same look in Collection grid, Collection list and the deck grid, off the name bar', async ({ page }) => {
  await page.evaluate(() => localStorage.setItem('ch:tab', 'collection'));
  await page.reload();
  const ctile = page.locator('.coll .ctile').first();
  await expect(ctile).toBeVisible();
  const a = await look(await reveal(page, ctile));
  expect(a.svg).toBe(true);
  expect(a.text).toBe(''); // no ⋮ glyph any more
  // on the art, below the name bar (the top 11% of a card) and inside the card
  const [cb, mb] = await Promise.all([ctile.locator('.timg').first().boundingBox(), ctile.locator('.cardmore').boundingBox()]);
  expect(mb!.y).toBeGreaterThanOrEqual(cb!.y + cb!.height * 0.11);
  expect(mb!.y + mb!.height).toBeLessThanOrEqual(cb!.y + cb!.height * 0.56);
  expect(mb!.x + mb!.width).toBeLessThanOrEqual(cb!.x + cb!.width + 1);

  // the deck grid on the commander page
  await page.evaluate(() => localStorage.setItem('ch:tab', 'discover'));
  await page.reload();
  const tile = await swapped(page);
  await tile.scrollIntoViewIfNeeded();
  await page.mouse.move(0, 0);
  const b = await look(await reveal(page, tile, tile.locator('.swapbtn.tilehit')));
  expect(b).toEqual(a);
});

test('Swap tag: a slim tape on the art, hidden until the card is pointed at or selected', async ({ page }) => {
  const tile = await swapped(page);
  const tag = tile.locator('.swapmark');
  await expect(tag).toHaveText('↔ for Sol Ring');
  await tile.scrollIntoViewIfNeeded();
  await page.mouse.move(0, 0);
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  const opacity = () => tag.evaluate((e) => Number(getComputedStyle(e).opacity));
  await expect.poll(opacity).toBe(0);
  // it takes no room under the card: the tile is as tall as its picture
  const [tb, ib] = await Promise.all([tile.boundingBox(), tile.locator('.timg').boundingBox()]);
  expect(tb!.height).toBeLessThanOrEqual(ib!.height + 24);

  if (await page.evaluate(() => matchMedia('(hover: hover)').matches)) await tile.hover();
  else await tile.locator('.swapbtn.tilehit').focus();
  await expect.poll(opacity).toBe(1);
  // yellow tape, inside the art band: under the name bar, above the type line and rules text
  const [g, img] = await Promise.all([tag.boundingBox(), tile.locator('.timg').boundingBox()]);
  expect(g!.y).toBeGreaterThanOrEqual(img!.y + img!.height * 0.11);
  expect(g!.y + g!.height).toBeLessThanOrEqual(img!.y + img!.height * 0.56);
  expect(await tag.evaluate((e) => getComputedStyle(e).backgroundColor)).toBe('rgb(255, 248, 36)');
});
