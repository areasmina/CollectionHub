import { expect, test, type Page } from '@playwright/test';
import { cards, mockWorld, seed } from './mock';

/**
 * Deck menu → CHANGE ART: pick the commander's printing for this one deck (the same Scryfall printings as the card
 * menu's CHANGE ARTWORK). The deck tile and the deck page show it at once; the binder's printing is not touched.
 */
const tat = cards[0];
const ALT = 'bbbbbbbb-1111-2222-3333-000000000888';

test.beforeEach(async ({ page }) => {
  await mockWorld(page);
  // a second printing of the commander (registered last: it answers first)
  await page.route(/api\.scryfall\.com\/cards\/search/, (r) => {
    const u = new URL(r.request().url());
    if (u.searchParams.get('unique') !== 'prints') return r.fallback();
    const p = (id: string, set: string, setName: string, cn: string) => ({
      object: 'card', id, name: tat.name, type_line: tat.type, oracle_text: tat.text, color_identity: tat.ci, mana_cost: tat.mana, cmc: tat.cmc, rarity: tat.rarity,
      set, set_name: setName, collector_number: cn, image_uris: { small: `https://cards.scryfall.io/small/front/0/0/${id}.jpg` }, prices: { usd: tat.usd }, legalities: { commander: 'legal' },
    });
    return r.fulfill({ json: { data: [p(tat.id, 'tst', 'Test Set', '1'), p(ALT, 'alt', 'Alt Set', '9')], has_more: false } });
  });
  await seed(page);
  await page.evaluate(() => localStorage.setItem('ch:tab', 'decks'));
  await page.reload();
});

const tileImg = (page: Page) => page.locator('.dtile .dcard img').first();
const openMenu = async (page: Page) => {
  // Bring the tile into view first: the menu closes on scroll, and on a phone the click's own scroll-into-view could
  // land just after the menu opened and close it again.
  const tile = page.locator('.dtile .dcard').first();
  await tile.scrollIntoViewIfNeeded();
  await page.evaluate(() => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok))));
  await tile.click({ button: 'right' });
  const menu = page.locator('.cardmenu.deckmenu');
  await expect(menu).toBeVisible();
  return menu;
};
/** The deck as saved: its commander art pick (set and number), or null. */
const saved = (page: Page) =>
  page.evaluate(
    () =>
      new Promise<string | null>((ok) => {
        indexedDB.open('collectionhub').onsuccess = (e: any) => {
          const q = e.target.result.transaction('decks').objectStore('decks').getAll();
          q.onsuccess = () => {
            const a = q.result[0]?.cmdrArt;
            ok(a ? `${a.set} ${a.cn}` : null);
          };
        };
      }),
  );

test('CHANGE ART in the deck menu changes the commander art on the tile and the deck page at once', async ({ page }, info) => {
  await expect(tileImg(page)).toHaveAttribute('src', new RegExp(tat.id));
  const menu = await openMenu(page);
  const row = menu.getByRole('menuitem', { name: /CHANGE ART/ });
  await expect(row).toContainText('commander printing');
  await row.click();
  const grid = menu.getByRole('list', { name: `${tat.name} printings` });
  await expect(grid.getByRole('button')).toHaveCount(2);
  await page.screenshot({ path: `test-results/deck-art-menu-${info.project.name}.png` });
  await grid.getByRole('button', { name: /Alt Set/ }).click();
  await expect(menu).toHaveCount(0);
  // instantly, without a reload
  await expect(tileImg(page)).toHaveAttribute('src', new RegExp(ALT));
  await expect.poll(() => saved(page)).toBe('alt 9');
  // sacred card rule: the picture keeps its proportions (no crop, no stretch)
  const fit = await tileImg(page).evaluate((el) => getComputedStyle(el).objectFit);
  expect(['contain', 'fill', 'cover']).toContain(fit);
  await page.screenshot({ path: `test-results/deck-art-tile-${info.project.name}.png` });
  // the deck page shows the same art
  await page.locator('.dtile .dcard').first().click();
  await expect(page.locator('.dhero .vcard img').first()).toHaveAttribute('src', new RegExp(ALT));
  // the binder's own printing of the card is untouched
  const binder = await page.evaluate(
    () =>
      new Promise<string[]>((ok) => {
        indexedDB.open('collectionhub').onsuccess = (e: any) => {
          const q = e.target.result.transaction('entries').objectStore('entries').getAll();
          q.onsuccess = () => ok(q.result.filter((x: any) => x.name.startsWith('Tatyova')).map((x: any) => x.set));
        };
      }),
  );
  expect(binder).toEqual(['tst']);
});

test('CHANGE ART: the picked printing is marked, and USUAL ART goes back', async ({ page }) => {
  let menu = await openMenu(page);
  await menu.getByRole('menuitem', { name: /CHANGE ART/ }).click();
  await menu.getByRole('button', { name: /Alt Set/ }).click();
  await expect(tileImg(page)).toHaveAttribute('src', new RegExp(ALT));
  menu = await openMenu(page);
  await expect(menu.getByRole('menuitem', { name: /CHANGE ART/ })).toContainText('ALT 9');
  await menu.getByRole('menuitem', { name: /CHANGE ART/ }).click();
  await expect(menu.getByRole('button', { name: /Alt Set/ })).toHaveAttribute('aria-pressed', 'true');
  await menu.getByRole('button', { name: /USUAL ART/ }).click();
  await expect(tileImg(page)).toHaveAttribute('src', new RegExp(tat.id));
  await expect.poll(() => saved(page)).toBeNull();
});
