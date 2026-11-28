import { expect, test, type Page } from '@playwright/test';
import { fits, mockWorld, seed } from './mock';

// THE ONE BAR on a deck's card list (Guillermo, Nov 28): the commander page, a saved deck, and the Forge. FILTER first
// (SHOW, ONLY, and on the commander page the EDHREC deck: pins, themes, gear, price cap), the search with DECK | MINE
// (it replaced + MY CARDS), then DISPLAY (view, size, sort, group). His note: on a ~360px phone, typing in the search keeps
// comfortable room, so the switch tucks away while you type.

test.beforeEach(async ({ page }) => {
  await mockWorld(page);
  await seed(page);
});

const bar = (page: Page) => page.locator('.dpage .lists > .onebar').first();
const order = (page: Page) =>
  bar(page).evaluate((el) => [...el.children].map((c) => (c.classList.contains('ob-filter') ? 'filter' : c.classList.contains('tsearch') ? 'search' : c.classList.contains('ob-display') ? 'display' : c.className)));

async function oneRow(page: Page) {
  expect(await order(page)).toEqual(['filter', 'search', 'display']);
  await bar(page).scrollIntoViewIfNeeded();
  await fits(page, ['.dpage .lists > .onebar', '.dpage .lists > .onebar > *']);
  const boxes = await bar(page).locator('> *').evaluateAll((els) => els.map((e) => e.getBoundingClientRect()).map((r) => ({ top: r.top, h: r.height, w: r.width })));
  for (const b of boxes) {
    expect(Math.abs(b.top - boxes[0].top), 'all three on one row').toBeLessThan(2);
    expect(Math.min(b.h, b.w)).toBeGreaterThanOrEqual(44);
  }
  expect(boxes[1].w).toBeGreaterThan(Math.max(boxes[0].w, boxes[2].w));
  // and the eye meets them in that order too (no leftover CSS reordering from the old bar)
  const xs = await bar(page).locator('> *').evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().left)));
  expect([...xs].sort((a, b) => a - b)).toEqual(xs);
  // the old bar's parts are gone from the deck bar
  await expect(page.locator('.dpage .lists .tbmore, .dpage .lists .qview-btn, .dpage .lists .qzoom-btn, .dpage .lists .qadd-btn, .dpage .lists .qshow-btn, .dpage .lists .sortsel')).toHaveCount(0);
}

test('Commander page: one row; DISPLAY changes view, size and sort; FILTER holds SHOW, ONLY and the EDHREC deck', async ({ page }, info) => {
  await page.locator('.ccard').first().click();
  await expect(page.locator('ul.zgrid').first()).toBeVisible();
  await oneRow(page);
  await page.screenshot({ path: `test-results/deck-bar-cmdr-${info.project.name}.png` });

  const disp = bar(page).getByRole('button', { name: /^Display:/ });
  await expect(disp).toHaveText(/GRID · M/);
  await expect(disp.locator('.ob-dot')).toHaveCount(0);
  await disp.click();
  const display = page.getByRole('dialog', { name: 'Display' });
  await fits(page, ['.fsheet2']);
  await display.getByRole('group', { name: 'Card size' }).getByRole('button', { name: 'L', exact: true }).click();
  await expect(page.locator('ul.zgrid').first()).toHaveAttribute('data-zoom', 'l');
  await display.getByRole('group', { name: 'Sort' }).getByRole('button', { name: 'NAME A→Z' }).click();
  await display.getByRole('group', { name: 'View' }).getByRole('button', { name: /LIST/ }).click();
  await expect(page.locator('ul.zlist:not(.zcompact)').first()).toBeVisible();
  await expect(display.getByRole('group', { name: 'Card size' })).toHaveCount(0); // size is a grid setting
  await display.getByRole('button', { name: 'DONE' }).click();
  await expect(disp).toHaveText(/LIST/);
  await expect(disp.locator('.ob-dot')).toBeVisible();
  await expect(disp).toHaveAttribute('aria-label', /sorted name a→z/);

  await bar(page).getByRole('button', { name: 'Filter cards' }).click();
  const filter = page.getByRole('dialog', { name: 'Filter cards' });
  await expect(filter.getByRole('group', { name: 'Show' })).toBeVisible();
  await expect(filter.getByRole('group', { name: 'Only' })).toBeVisible();
  await expect(filter.getByRole('region', { name: 'EDHREC deck' })).toBeVisible();
  await expect(filter.getByLabel('Pin card in deck')).toBeVisible();
  await expect(filter.getByRole('group', { name: 'EDHREC themes' })).toBeVisible();
  await expect(filter.locator('.fs-group > .lbl', { hasText: 'Gear' })).toBeVisible();
  await fits(page, ['.fsheet2']);
  await page.screenshot({ path: `test-results/deck-bar-cmdr-filter-${info.project.name}.png` });
  // a theme: counted on FILTER, a chip under the bar; RESET takes it off
  await filter.getByRole('group', { name: 'EDHREC themes' }).getByRole('button').first().click();
  await expect(bar(page).getByRole('button', { name: 'Filter cards, 1 active' })).toBeVisible();
  await filter.getByRole('group', { name: 'Show' }).getByRole('button', { name: 'OWNED ONLY' }).click();
  await expect(bar(page).getByRole('button', { name: 'Filter cards, 2 active' })).toBeVisible();
  await filter.getByRole('button', { name: /^SHOW \d+ CARDS?$/ }).click();
  const chips = page.getByRole('group', { name: 'Active filters' });
  await expect(chips).toContainText('THEME');
  await expect(chips).toContainText('OWNED ONLY');
  await expect(chips.getByRole('status')).toContainText(/\d+ of \d+ cards shown/);
  await chips.getByRole('button', { name: 'Clear all' }).click();
  await expect(chips).toHaveCount(0);
  await expect(bar(page).getByRole('button', { name: 'Filter cards', exact: true })).toBeVisible();
});

test('Saved deck (the Forge): one row; DISPLAY holds the grouping too; MINE opens the search of my cards with what I typed', async ({ page }, info) => {
  await page.evaluate(() => localStorage.setItem('ch:tab', 'decks'));
  await page.reload();
  await page.locator('.dcard').first().click();
  await expect(page.locator('ul.zgrid').first()).toBeVisible();
  await oneRow(page);
  await page.screenshot({ path: `test-results/deck-bar-deck-${info.project.name}.png` });

  const disp = bar(page).getByRole('button', { name: /^Display:/ });
  await disp.click();
  const display = page.getByRole('dialog', { name: 'Display' });
  await display.getByRole('group', { name: 'Group' }).getByRole('button', { name: 'MANA VALUE' }).click();
  await page.keyboard.press('Escape');
  await expect(disp.locator('.ob-dot')).toBeVisible();
  await expect(disp).toHaveAttribute('aria-label', /grouped by mana value/);

  // DECK | MINE: DECK is this bar's search; MINE carries the words over to MY CARDS
  const scope = bar(page).getByRole('group', { name: 'Search in' });
  await expect(scope.getByRole('button', { name: 'DECK' })).toHaveAttribute('aria-pressed', 'true');
  await bar(page).getByRole('searchbox', { name: 'Search this deck' }).fill('island');
  await bar(page).getByRole('searchbox', { name: 'Search this deck' }).blur();
  await scope.getByRole('button', { name: 'Search my cards to add' }).click();
  await expect(page.getByRole('searchbox', { name: 'Search my cards (name or rules text)' })).toHaveValue('island');
});

test('Phone ~360px: typing in the deck search shrinks DECK | MINE to MINE, so the field has room and MINE still works', async ({ page }, info) => {
  test.skip(info.project.name !== 'phone', 'narrow phones');
  await page.setViewportSize({ width: 360, height: 700 });
  await page.evaluate(() => localStorage.setItem('ch:tab', 'decks'));
  await page.reload();
  await page.locator('.dcard').first().click();
  await expect(page.locator('ul.zgrid').first()).toBeVisible();
  await oneRow(page);
  const input = bar(page).getByRole('searchbox', { name: 'Search this deck' });
  const scope = bar(page).getByRole('group', { name: 'Search in' });
  await expect(scope.getByRole('button', { name: 'DECK' })).toBeVisible();
  const before = (await input.boundingBox())!.width;
  await input.click();
  await input.fill('sol ring');
  await expect(scope.getByRole('button', { name: 'DECK' })).toBeHidden();
  const typing = (await input.boundingBox())!.width;
  expect(typing).toBeGreaterThan(before);
  expect(typing, 'room to type').toBeGreaterThanOrEqual(140);
  await fits(page, ['.dpage .lists > .onebar', '.dpage .lists > .onebar > *']);
  const xs = await bar(page).locator('> *').evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().left)));
  expect([...xs].sort((a, b) => a - b), 'FILTER · search · DISPLAY while typing too').toEqual(xs);
  await page.screenshot({ path: 'test-results/deck-bar-360-typing.png' });
  // MINE is still one tap away while typing, and takes the words along
  const mine = scope.getByRole('button', { name: 'Search my cards to add' });
  const m = (await mine.boundingBox())!;
  expect(Math.min(m.width, m.height)).toBeGreaterThanOrEqual(44);
  await mine.click();
  await expect(page.getByRole('searchbox', { name: 'Search my cards (name or rules text)' })).toHaveValue('sol ring');
});
