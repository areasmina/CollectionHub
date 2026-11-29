import { expect, test, type Page } from '@playwright/test';
import { fits, mockWorld, seed } from './mock';

// THE ONE BAR on the tag graph (Guillermo, Nov 28, last page of the rollout): FILTER first (SHOW, FORMAT, the colour pips),
// the same tag search with its dropdown, then DISPLAY (GRAPH or BROWSE). BUILD WITH THESE TAGS stays with the results;
// the card-name filter moved into FILTER (Nov 29).

test.beforeEach(async ({ page }) => {
  await mockWorld(page);
  await seed(page);
});

const bar = (page: Page) => page.locator('.onebar').filter({ has: page.getByRole('searchbox', { name: 'Search Scryfall tags' }) });

test('Tag graph: FILTER · tag search · DISPLAY on one row; GRAPH | BROWSE in DISPLAY; SHOW, FORMAT and colours in FILTER', async ({ page }, info) => {
  // EXPLORE from a saved deck opens the graph in the deck's colours (U and G)
  await page.evaluate(() => localStorage.setItem('ch:tab', 'decks'));
  await page.reload();
  await page.locator('.dtile .dcard').first().click();
  await page.getByRole('navigation', { name: 'Deckbuilding journey' }).getByRole('button', { name: 'EXPLORE', exact: true }).click();
  await expect(bar(page)).toBeVisible();

  // one row, in the eye's order, nothing past the edge, every control thumb-sized
  const kinds = await bar(page).evaluate((el) => [...el.children].map((c) => (c.classList.contains('ob-filter') ? 'filter' : c.classList.contains('tsearch') ? 'search' : c.classList.contains('ob-display') ? 'display' : c.className)));
  expect(kinds).toEqual(['filter', 'search', 'display']);
  await fits(page, ['.onebar', '.onebar > *']);
  const boxes = await bar(page).locator('> *').evaluateAll((els) => els.map((e) => e.getBoundingClientRect()).map((r) => ({ x: r.left, top: r.top, h: r.height, w: r.width })));
  for (const b of boxes) {
    expect(Math.abs(b.top - boxes[0].top)).toBeLessThan(2);
    expect(Math.min(b.h, b.w)).toBeGreaterThanOrEqual(44);
  }
  expect(boxes.map((b) => b.x)).toEqual([...boxes.map((b) => b.x)].sort((a, b) => a - b));
  // the old controls are gone from the page
  await expect(page.getByRole('group', { name: 'Tag navigator view' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /^SHOW:/ })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /^FORMAT:/ })).toHaveCount(0);
  await page.screenshot({ path: `test-results/tags-bar-${info.project.name}.png` });

  // the colours show as chips while they are on
  const chips = page.getByRole('group', { name: 'Active filters' });
  await expect(chips).toContainText('COLOUR U');

  // DISPLAY: GRAPH | BROWSE
  const disp = bar(page).getByRole('button', { name: /^Display:/ });
  await expect(disp).toHaveText(/GRAPH/);
  await expect(page.getByRole('region', { name: 'Tag relationship graph' })).toBeVisible();
  await disp.click();
  const display = page.getByRole('dialog', { name: 'Display' });
  await fits(page, ['.fsheet2']);
  await display.getByRole('group', { name: 'View' }).getByRole('button', { name: 'BROWSE' }).click();
  await display.getByRole('button', { name: 'DONE' }).click();
  await expect(disp).toHaveText(/BROWSE/);
  await expect(page.getByRole('region', { name: 'Browse tag branches' })).toBeVisible();

  // FILTER: SHOW, FORMAT, colours; RESET clears them all
  await bar(page).getByRole('button', { name: 'Filter cards, 2 active' }).click();
  const filter = page.getByRole('dialog', { name: 'Filter cards' });
  await fits(page, ['.fsheet2']);
  await filter.getByRole('group', { name: 'Format' }).getByRole('button', { name: 'ONLINE' }).click();
  await filter.getByRole('group', { name: 'Show' }).getByRole('button', { name: 'ALL CARDS' }).click();
  await expect(bar(page).getByRole('button', { name: 'Filter cards, 4 active' })).toBeVisible();
  await expect(filter.getByRole('button', { name: 'Filter colour G' })).toHaveAttribute('aria-pressed', 'true');
  await page.screenshot({ path: `test-results/tags-bar-filter-${info.project.name}.png` });
  await filter.getByRole('button', { name: 'RESET' }).click();
  await expect(bar(page).getByRole('button', { name: 'Filter cards', exact: true })).toBeVisible();
  await expect(filter.locator('[aria-label^="Filter colour"][aria-pressed="true"]')).toHaveCount(0);
  await filter.getByRole('button', { name: /^SHOW [\d,]+ CARDS?$/ }).click();
  await expect(chips).toHaveCount(0);

  // one search box on the screen: the card-name filter lives in FILTER (Nov 29), and shows as a chip while on
  await expect(page.getByRole('searchbox')).toHaveCount(1);
  await bar(page).getByRole('button', { name: 'Filter cards', exact: true }).click();
  await page.getByRole('dialog', { name: 'Filter cards' }).getByRole('searchbox', { name: 'Filter matching cards by name' }).fill('sol');
  await expect(bar(page).getByRole('button', { name: 'Filter cards, 1 active' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(chips).toContainText('NAME “sol”');
  await chips.getByRole('button', { name: 'Clear all' }).click();
  await expect(chips).toHaveCount(0);
});
