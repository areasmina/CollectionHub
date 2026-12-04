import { expect, test, type Page } from '@playwright/test';
import { fits, mockWorld, seed } from './mock';

// Search every tag (Guillermo, Dec 4: "it won't let me look for any other tags, just the clickable ones"). The search
// always matched every tag, but its list hung inside the one bar, which cuts off what sticks out, so nobody saw it.
// Now the matches sit under the bar in the page flow, with no 20-tag cap, owned/all counts, Enter for the best match,
// and ALL TAGS A–Z for browsing the whole snapshot. Uses the real public/tags/tags.json.

test.beforeEach(async ({ page }) => {
  await mockWorld(page);
  await seed(page);
});

const openExplore = async (page: Page) => {
  await page.evaluate(() => localStorage.setItem('ch:tab', 'decks'));
  await page.reload();
  await page.locator('.dtile .dcard').first().click();
  await page.getByRole('navigation', { name: 'Deckbuilding journey' }).getByRole('button', { name: 'EXPLORE', exact: true }).click();
  await expect(page.getByRole('group', { name: 'Active tag conditions' })).toContainText(/\w/);
};

/** The point at a row's middle is that row (not hidden under, or cut off by, anything else). */
const reallyShown = async (page: Page, sel: ReturnType<Page['locator']>) => {
  await sel.scrollIntoViewIfNeeded();
  expect(
    await sel.evaluate((el) => {
      const r = el.getBoundingClientRect();
      const hit = document.elementFromPoint(r.left + Math.min(20, r.width / 2), r.top + r.height / 2);
      return !!hit && el.contains(hit);
    }),
  ).toBe(true);
};

test('Tag search lists every matching tag on screen, with counts, and opens the one picked', async ({ page }, info) => {
  await openExplore(page);
  const search = page.getByRole('searchbox', { name: 'Search Scryfall tags' });
  const results = page.getByRole('region', { name: 'Tag results' });
  const conds = page.getByRole('group', { name: 'Active tag conditions' });

  await search.fill('sacrifice');
  await expect(results).toBeVisible();
  await expect(results.getByRole('status')).toHaveText(/^\d+ TAGS MATCH “sacrifice”$/);
  const rows = results.getByRole('listitem');
  expect(await rows.count()).toBeGreaterThan(20); // the old list stopped at 20
  await expect(rows.first()).toContainText(/\d+\/\d+/); // yours / all cards
  await reallyShown(page, rows.first().getByRole('button').first());
  await fits(page, ['.onebar']);
  await page.screenshot({ path: `test-results/tags-search-${info.project.name}.png` });

  // a row opens its tag, then the list closes and the words clear
  await results.getByRole('button', { name: /^sacrifice outlet \d/ }).click();
  await expect(results).toHaveCount(0);
  await expect(search).toHaveValue('');
  await expect(conds).toContainText('sacrifice outlet');

  // + AND adds a match to the query instead
  await search.fill('treasures');
  await results.getByRole('button', { name: 'Add repeatable treasures to the query' }).click();
  await expect(conds).toContainText('sacrifice outlet');
  await expect(conds).toContainText('repeatable treasures');

  // Enter opens the best match; Escape closes; a word with no tag says so
  await search.fill('wheel');
  await search.press('Enter');
  await expect(results).toHaveCount(0);
  await expect(conds).toContainText('wheel');
  await search.fill('zzqx');
  await expect(results).toContainText('No Scryfall Tagger tag');
  await search.press('Escape');
  await expect(results).toHaveCount(0);
});

test('ALL TAGS A–Z lists the whole snapshot, 50 at a time', async ({ page }) => {
  await openExplore(page);
  const all = page.getByRole('button', { name: /^ALL [\d,]+ TAGS A–Z$/ });
  await all.click();
  const results = page.getByRole('region', { name: 'Tag results' });
  await expect(results.getByRole('status')).toHaveText(/^ALL [\d,]+ TAGS · A–Z$/);
  const total = Number((await results.getByRole('status').textContent())!.replace(/\D/g, ''));
  expect(total).toBeGreaterThan(1000);
  const rows = results.getByRole('listitem');
  await expect(rows).toHaveCount(50);
  await results.getByRole('button', { name: /^SHOW 50 MORE/ }).click();
  await expect(rows).toHaveCount(100);
  await reallyShown(page, rows.nth(60).getByRole('button').first());
  await results.getByRole('button', { name: 'Close tag results' }).click();
  await expect(results).toHaveCount(0);
});

test('NARROWER shows 60 tags, then SHOW ALL reaches the rest', async ({ page }) => {
  await openExplore(page);
  // BROWSE view, on "cycle" (over a thousand narrower tags in the snapshot)
  await page.getByRole('button', { name: /^Display:/ }).click();
  const display = page.getByRole('dialog', { name: 'Display' });
  await display.getByRole('group', { name: 'View' }).getByRole('button', { name: 'BROWSE' }).click();
  await display.getByRole('button', { name: 'DONE' }).click();
  const search = page.getByRole('searchbox', { name: 'Search Scryfall tags' });
  await search.fill('cycle');
  await search.press('Enter');
  const pane = page.getByRole('region', { name: 'Browse tag branches' });
  await expect(pane.getByRole('heading', { level: 2 })).toHaveText('cycle');
  const more = pane.getByRole('button', { name: /^SHOW ALL \d+$/ });
  const n = Number((await more.textContent())!.replace(/\D/g, ''));
  expect(n).toBeGreaterThan(60);
  // 60 narrower + broader chips + SOLO / ADD before; all n after
  const narrower = pane.locator('div', { has: page.getByText(/^NARROWER \(/) }).last().getByRole('button');
  await expect(narrower).toHaveCount(61);
  await more.click();
  await expect(narrower).toHaveCount(n);
});
