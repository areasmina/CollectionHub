import { expect, test, type Page } from '@playwright/test';
import { fits, mockWorld, seed } from './mock';

/**
 * My Decks on the one bar (Guillermo, Nov 28, "Search · FILTER · DISPLAY"; overrides Nov 26's status chips on the bar).
 * FILTER first, holding the status (ALL / ALL OWNED / IN PROGRESS / ACTIVE), tags and folders; the search; DISPLAY
 * last, named for the tile size ("SIZE S") and holding size and sort. Chips show under the bar only while a filter is on.
 * The Dynamic Island carries no filters.
 */
test.beforeEach(async ({ page }) => {
  await mockWorld(page);
  await seed(page);
  // a second deck with its own tag, so a tag can narrow the list
  await page.evaluate(async () => {
    const db: IDBDatabase = await new Promise((ok) => (indexedDB.open('collectionhub').onsuccess = (e: any) => ok(e.target.result)));
    const tx = db.transaction(['decks'], 'readwrite');
    tx.objectStore('decks').put({ profile: 1, name: 'Cobra Ramp', commander: 'Tatyova, Benthic Druid', tags: ['Budget'], cards: [{ name: 'Sol Ring', qty: 1 }], updated: Date.now() });
    await new Promise((ok) => (tx.oncomplete = ok));
    localStorage.setItem('ch:tab', 'decks');
  });
  await page.reload();
  await expect(page.locator('.decktoolbar .onebar')).toBeVisible();
});

const bar = (page: Page) => page.locator('.decktoolbar .onebar');
const decks = (page: Page) => page.locator('.dgrid > li');

test('My Decks: one row, FILTER · search · DISPLAY, each 44px, nothing else on the bar at rest', async ({ page }, info) => {
  await expect(page.locator('.pillnav .island-filter-btn, .island-filter-drawer')).toHaveCount(0);
  const kids = await bar(page).evaluate((el) => [...el.children].map((c) => (c.classList.contains('ob-filter') ? 'filter' : c.classList.contains('tsearch') ? 'search' : c.classList.contains('ob-display') ? 'display' : c.className)));
  expect(kids).toEqual(['filter', 'search', 'display']);
  await fits(page, ['.decktoolbar .onebar', '.decktoolbar .onebar > *']);
  const boxes = await bar(page).locator('> *').evaluateAll((els) => els.map((e) => e.getBoundingClientRect()).map((r) => ({ top: r.top, h: r.height, w: r.width })));
  for (const b of boxes) {
    expect(Math.abs(b.top - boxes[0].top), 'all three on one row').toBeLessThan(2);
    expect(Math.min(b.h, b.w)).toBeGreaterThanOrEqual(44);
  }
  expect(boxes[1].w).toBeGreaterThan(Math.max(boxes[0].w, boxes[2].w));
  // the old bar's pieces are gone: no sort list, no status chips, no SIZE button, no chip row while nothing is filtered
  await expect(page.locator('.decktoolbar select, .decktoolbar .dstatuspick, .decktoolbar .dsize, .dactive-chips')).toHaveCount(0);
  await expect(page.getByRole('group', { name: 'Active filters' })).toHaveCount(0);
  await page.screenshot({ path: `test-results/deck-onebar-${info.project.name}.png` });
});

test('My Decks FILTER: status, tags and folders in one sheet; a tag narrows the decks with a removable chip and N of M', async ({ page }, info) => {
  const btn = page.getByRole('button', { name: 'Filter decks' });
  await btn.click();
  const sheet = page.getByRole('dialog', { name: 'Filter decks' });
  await expect(sheet).toBeVisible();
  await fits(page, ['.dfsheet']);
  await expect(sheet.getByRole('group', { name: 'Show decks' }).getByRole('button')).toHaveCount(4);
  await expect(sheet.getByText('Tags', { exact: true })).toBeVisible();
  await expect(sheet.getByLabel('Deck folders')).toBeVisible();
  await page.screenshot({ path: `test-results/deck-filters-${info.project.name}.png` });

  await expect(decks(page)).toHaveCount(2);
  await sheet.getByRole('button', { name: '#Budget' }).click();
  await expect(sheet.getByRole('button', { name: '#Budget' })).toHaveAttribute('aria-pressed', 'true');
  await sheet.getByRole('button', { name: 'SHOW 1 DECK' }).click();
  await expect(sheet).toHaveCount(0);
  await expect(decks(page)).toHaveCount(1);
  await expect(decks(page)).toContainText(/COBRA RAMP/i);
  await expect(page.getByRole('button', { name: 'Filter decks, 1 active' })).toBeVisible();

  const chips = page.getByRole('group', { name: 'Active filters' });
  await expect(chips.getByRole('status')).toHaveText('1 of 2 decks shown');
  await chips.getByRole('button', { name: /Remove filter #Budget/ }).click();
  await expect(decks(page)).toHaveCount(2);
  await expect(chips).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Filter decks', exact: true })).toBeVisible();
});

test('My Decks FILTER: a status narrows the list; RESET clears everything', async ({ page }) => {
  await page.getByRole('button', { name: 'Filter decks' }).click();
  const sheet = page.getByRole('dialog', { name: 'Filter decks' });
  await sheet.getByRole('group', { name: 'Show decks' }).getByRole('button', { name: 'IN PROGRESS' }).click();
  await sheet.getByRole('button', { name: '#Budget' }).click();
  await expect(page.getByRole('button', { name: 'Filter decks, 2 active' })).toBeVisible();
  await sheet.getByRole('button', { name: 'RESET' }).click();
  await expect(page.getByRole('button', { name: 'Filter decks', exact: true })).toBeVisible();
  await expect(sheet.getByRole('group', { name: 'Show decks' }).getByRole('button', { name: 'ALL', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('Escape');
  await expect(decks(page)).toHaveCount(2);
});

test('My Decks DISPLAY: names the size, changes size and sort, and shows a dot when the sort is not the usual one', async ({ page }) => {
  const disp = page.getByRole('button', { name: /^Display:/ });
  await expect(disp).toHaveText(/SIZE [SML]/);
  await expect(disp.locator('.ob-dot')).toHaveCount(0);
  await disp.click();
  const sheet = page.getByRole('dialog', { name: 'Display' });
  await expect(sheet).toBeVisible();
  await fits(page, ['.fsheet2']);
  await sheet.getByRole('group', { name: 'Deck size' }).getByRole('button', { name: 'L', exact: true }).click();
  await sheet.getByRole('group', { name: 'Sort' }).getByRole('button', { name: 'NAME A–Z' }).click();
  await sheet.getByRole('button', { name: 'DONE' }).click();
  await expect(sheet).toHaveCount(0);
  await expect(disp).toHaveText(/SIZE L/);
  await expect(disp.locator('.ob-dot')).toBeVisible();
  await expect(disp).toHaveAttribute('aria-label', /sorted name a–z/);
  // A–Z: Cobra Ramp before the seeded deck names that follow it
  const names = await decks(page).evaluateAll((els) => els.map((e) => (e.textContent || '').trim().toLowerCase()));
  expect(names[0]).toContain('cobra ramp');
});

test('My Decks sheets close with Escape and with the backdrop', async ({ page }) => {
  await page.getByRole('button', { name: 'Filter decks' }).click();
  await expect(page.getByRole('dialog', { name: 'Filter decks' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog', { name: 'Filter decks' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Filter decks' })).toBeFocused();
  await page.getByRole('button', { name: /^Display:/ }).click();
  await page.locator('.fbackdrop').click({ position: { x: 5, y: 5 } });
  await expect(page.getByRole('dialog', { name: 'Display' })).toHaveCount(0);
});

test('Phone: nothing under 44px in the My Decks FILTER sheet', async ({ page }, info) => {
  test.skip(info.project.name !== 'phone', '44px is the touch rule');
  await page.getByRole('button', { name: 'Filter decks' }).click();
  await expect(page.locator('.dfsheet')).toBeVisible();
  await page.waitForTimeout(500);
  const small = await page.locator('.dfsheet').evaluate((root) => {
    const out: string[] = [];
    for (const e of root.querySelectorAll('button, input, label')) {
      const r = e.getBoundingClientRect();
      if (!(r.width > 0 && r.height > 0)) continue;
      if (r.height < 43.5 || r.width < 43.5) out.push(`${(e.textContent || '').trim().slice(0, 16)} ${Math.round(r.width)}x${Math.round(r.height)}`);
    }
    return out;
  });
  expect(small).toEqual([]);
});
