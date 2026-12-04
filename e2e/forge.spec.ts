import { expect, test } from '@playwright/test';
import { addSignet, closeOpts, display, edhJson, mockWorld, opts, seed } from './mock';

test.beforeEach(async ({ page }) => {
  await mockWorld(page);
  await seed(page);
});

const openDeck = async (page: import('@playwright/test').Page) => {
  await page.evaluate(() => localStorage.setItem('ch:tab', 'decks'));
  await page.reload();
  await page.locator('.dcard').first().click();
};

test('Forge on a saved deck: focus mode, sorts, theme chips, own-card search, tap then tap to swap, undo', async ({ page }, info) => {
  await addSignet(page);
  await openDeck(page);
  const top = page.locator('.forgetop');
  // The bar carries no deck name any more (Guillermo, Nov 15): it names the deck to screen readers only.
  await expect(top).toHaveAttribute('aria-label', 'Forge: Tatyova Lands');
  await expect(top).not.toContainText('Tatyova Lands');
  await expect(page.locator('.pillnav')).toBeVisible(); // Dynamic Island stays accessible in the Forge
  await page.screenshot({ path: `test-results/dynamic-island-in-forge-${info.project.name}.png` });
  const sugg = page.locator('.fsugg');
  // on phones the sheet peeks as one row; pull it up so sorts, radios and chips are visible
  if (await sugg.locator('.fgrab').isVisible()) await sugg.locator('.fgrab').click();
  // the same one bar as every list (Nov 29): FILTER · MY CARDS search (sort merged into FLT)
  const sbar = sugg.getByRole('toolbar', { name: 'Suggestions: filter, search and sort' });
  const parts = await sbar.locator('> *').evaluateAll((els) => els.map((e) => ({ k: e.classList.contains('ob-filter') ? 'filter' : e.classList.contains('tsearch') ? 'search' : 'display', ...(({ left, top, width, height }) => ({ left, top, width, height }))(e.getBoundingClientRect()) })));
  expect(parts.map((p) => p.k)).toEqual(['filter', 'search']);
  for (const p of parts) expect(Math.abs(p.top - parts[0].top), 'one row').toBeLessThan(2), expect(Math.min(p.width, p.height)).toBeGreaterThanOrEqual(44);
  expect(parts[0].left).toBeLessThan(parts[1].left);
  await expect(page.locator('.fmeters')).toBeVisible();

  // Nov 15: the suggestions are cards you own, full stop — no ALL / OWNED / NOT OWNED tabs, and nothing missing in the
  // list. What you don't own is TO BUY's job.
  await expect(sugg.locator('.ftabs')).toHaveCount(0);
  expect(await sugg.locator('.frows li').count()).toBeGreaterThan(0);
  await expect(sugg.locator('.frows li:not(.own)')).toHaveCount(0);
  // the suggestion: an owned card EDHREC plays here, with its reasons
  const row = sugg.locator('.frows li', { hasText: 'Arcane Signet' });
  await expect(row).toHaveClass(/own/);
  // no "owned" tag on the row since Nov 15: every suggestion is a card of yours, so the row only says what it does
  await expect(row.locator('.whys')).not.toContainText('owned');
  await expect(row.locator('.fprice')).toHaveCount(0);
  // themes are EDHREC's tags read as rules-text tests: Landfall filters the list to cards whose text fits
  // (they sit in FILTER now, still one sideways row; a theme that is on shows as a chip under the bar)
  await sbar.getByRole('button', { name: 'Filter suggestions' }).click();
  const fs = page.getByRole('dialog', { name: 'Filter suggestions' });
  await fs.getByRole('button', { name: '#landfall' }).click();
  await expect(fs.getByRole('button', { name: '#landfall' })).toHaveAttribute('aria-pressed', 'true');
  await expect(sbar.getByRole('button', { name: 'Filter suggestions, 1 active' })).toBeVisible();
  await expect(row).toHaveCount(0);
  await closeOpts(page);
  await expect(sugg.getByRole('group', { name: 'Active filters' })).toContainText('THEME LANDFALL');
  await sugg.getByRole('group', { name: 'Active filters' }).getByRole('button', { name: 'Clear all' }).click();
  await expect(row).toHaveCount(1);
  // sorts live in FILTER since Dec 3 (the suggestions bar is FILTER · search, no DISPLAY)
  await sbar.getByRole('button', { name: /^Filter suggestions/ }).click();
  const ds = page.getByRole('dialog', { name: 'Filter suggestions' });
  await expect(ds.getByRole('group', { name: 'Sort' }).getByRole('button')).toHaveText(['OUR PICK', 'EDHREC LIFT', 'POPULAR']);
  await ds.getByRole('group', { name: 'Sort' }).getByRole('button', { name: 'EDHREC LIFT' }).click();
  await expect(ds.getByRole('group', { name: 'Sort' }).getByRole('button', { name: 'EDHREC LIFT' })).toHaveAttribute('aria-pressed', 'true');
  await closeOpts(page);
  // search covers your own cards' text
  await sugg.getByRole('searchbox').fill('signet');
  await expect(sugg.locator('.frows li')).toHaveCount(1);
  await sugg.getByRole('searchbox').fill('');
  await page.screenshot({ path: `test-results/forge-deck-${info.project.name}.png` });
  // tap the suggestion, then tap a deck card: swapped, with UNDO in the Forge bar
  await row.locator('.frow').click();
  await expect(sugg.locator('.fplace')).toContainText('Arcane Signet');
  // on phones the forge sheet may overlap the bottom cards. A forced mouse click lands on whatever is on top at that
  // spot (sometimes the sheet, which made this check fail about 1 run in 8), so click the card element itself.
  await page.locator('.lists [data-card="Sol Ring"]').first().evaluate((el) => (el as HTMLElement).click());
  await expect(page.locator('.toast')).toContainText('Swapped Sol Ring for Arcane Signet');
  await expect(page.locator('.lists [data-card="Arcane Signet"]')).toHaveCount(1);
  await top.locator('.fundo').click();
  await expect(page.locator('.lists [data-card="Sol Ring"]')).toHaveCount(1);
  // ✕ LEAVE goes back to the decks, and the nav comes back
  await top.locator('.fleave').click();
  await expect(page.locator('.pillnav')).toBeVisible();
});

test('Forge on the commander page: the first swap opens it, with SUGGESTIONS', async ({ page }, info) => {
  await addSignet(page);
  await page.locator('.ccard').first().click();
  await expect(page.locator('.forgetop')).toHaveCount(0);
  await page.getByRole('button', { name: 'Swap Sol Ring', exact: true }).click();
  await page.getByRole('dialog', { name: 'Swap Sol Ring' }).locator('.picks button', { hasText: 'Arcane Signet' }).click();
  await expect(page.locator('.forgetop')).toContainText('1 swap');
  const sugg = page.locator('.fsugg');
  await expect(sugg).toContainText('SUGGESTIONS');
  await expect(sugg.getByRole('tab', { name: 'TO BUY' })).toHaveCount(0);
  await expect(page.locator('.fmeters')).toBeVisible();
  await page.screenshot({ path: `test-results/forge-cmdr-${info.project.name}.png` });
  // on phones the sheet peeks at the bottom; expand it so the TO BUY tab is reachable
  if (info.project.name === 'phone') {
    await page.locator('.fcube').getByRole('tab', { name: /ANALYSIS/ }).click();
    await expect(page.locator('.fmeters')).toBeVisible();
  }
  // undo the swap from the Forge bar
  await page.locator('.forgetop .fundo').click();
  await expect(page.locator('.forgetop')).toHaveCount(0);
});

test('Pins drive EDHREC: suggestions come from decks with your 📌 cards and without your 💀 ones', async ({ page }) => {
  const asked: string[] = [];
  await page.route(/json\.edhrec\.com\/pages\/commanders\/.*\?f=/, (r) => {
    asked.push(decodeURIComponent(r.request().url()));
    return r.fulfill({ json: edhJson(312) });
  });
  await page.locator('.ccard').first().click();
  await page.getByRole('button', { name: 'Swap Sol Ring', exact: true }).click();
  await page.getByRole('dialog', { name: 'Swap Sol Ring' }).getByRole('button', { name: /NEVER USE/ }).click();
  await expect(page.locator('.dstrip .dstatus')).toContainText('suggestions from 312 EDHREC decks that fit your pins');
  expect(asked.some((u) => u.includes('f=out=Sol Ring'))).toBe(true);
});

test('ONLY: price bands and Game Changers filter the deck', async ({ page }) => {
  await openDeck(page);
  // the one bar (Nov 28): ONLY lives in FILTER, and shows as a chip under the bar while it is on
  const only = async (_v: string, label: RegExp) => {
    const d = await opts(page);
    await d.getByRole('group', { name: 'Only', exact: true }).getByRole('button', { name: label }).click();
    await closeOpts(page);
  };
  await only('over20', /CA\$20 AND UP/);
  await expect(page.locator('.lists [data-card]')).toHaveCount(1);
  await expect(page.locator('.lists [data-card="Rhystic Study"]')).toHaveCount(1);
  await expect(page.getByRole('group', { name: 'Active filters' })).toContainText('CA$20 AND UP');
  await only('all', /EVERY CARD/);
  await expect(page.locator('.lists [data-card="Sol Ring"]')).toHaveCount(1);
});

test('Every screen starts on the card grid; list and compact are in DISPLAY, which names the view', async ({ page }) => {
  await page.locator('.ccard').first().click();
  await expect(page.locator('ul.zgrid').first()).toBeVisible();
  await expect(page.locator('ul.zcompact')).toHaveCount(0);
  const btn = page.locator('.dpage .lists .onebar .ob-display');
  await expect(btn).toHaveText(/GRID · M/);
  const d = await display(page, '.dpage .lists');
  await d.getByRole('group', { name: 'View' }).getByRole('button', { name: /TABLE/ }).click();
  await expect(page.locator('ul.zcompact').first()).toBeVisible();
  await d.getByRole('group', { name: 'View' }).getByRole('button', { name: /GRID/ }).click();
  await expect(page.locator('ul.zcompact')).toHaveCount(0);
  await expect(page.locator('ul.zgrid').first()).toBeVisible();
  await closeOpts(page);
  await expect(btn).toHaveText(/GRID/);
});

test('TO BUY groups by EDHREC play rate, cheapest first, with subtotals', async ({ page }, info) => {
  // give away Rhystic Study and Counterspell, so the deck has cards to buy
  await page.evaluate(async () => {
    const db: IDBDatabase = await new Promise((ok) => (indexedDB.open('collectionhub').onsuccess = (e: any) => ok(e.target.result)));
    const tx = db.transaction('entries', 'readwrite');
    const st = tx.objectStore('entries');
    st.openCursor().onsuccess = (e: any) => {
      const c = e.target.result;
      if (!c) return;
      if (['Rhystic Study', 'Counterspell'].includes(c.value.name)) c.delete();
      c.continue();
    };
    await new Promise((ok) => (tx.oncomplete = ok));
  });
  await page.reload();
  await page.locator('.ccard').first().click();
  await expect(page.locator('.pillnav .cmdtop .tobuy')).toContainText('TO BUY 2');
  await page.locator('.pillnav .cmdtop .tobuy').click();
  const r = page.getByRole('dialog', { name: 'To buy' }).locator('aside.receipt');
  // EDHREC plays both in 25% of decks: one band, cheapest first (Counterspell before Rhystic Study)
  await expect(r.locator('.rgroup .rgh').first()).toContainText('IN 25–50% OF DECKS');
  await expect(r.locator('.rgroup li .nm')).toHaveText([/Counterspell/, /Rhystic Study/]);
  await page.screenshot({ path: `test-results/tobuy-groups-${info.project.name}.png` });
});

test('Compact list: names stay on one readable line on a phone', async ({ page }, info) => {
  await page.evaluate(() => localStorage.setItem('ch:cardview', 'compact'));
  await page.reload();
  await page.locator('.ccard').first().click();
  const nm = page.locator('ul.zcompact li.zrow .nm', { hasText: 'Lotus Cobra' }).first();
  await nm.scrollIntoViewIfNeeded();
  await page.screenshot({ path: `test-results/compact-${info.project.name}.png` });
  // Dec 4 (Guillermo): the compact list keeps its one-line Dec 3 rows; a long name ends in "…" rather than taking a
  // second line, and the type stays as it was. It is still a readable name, never squashed to nothing.
  if (info.project.name === 'phone') expect(await nm.evaluate((e) => getComputedStyle(e).textOverflow)).toBe('ellipsis');
  else expect(await nm.evaluate((e) => e.scrollWidth <= e.clientWidth + 1)).toBe(true); // room enough: not cut off
  expect(await nm.evaluate((e) => e.getBoundingClientRect().width)).toBeGreaterThan(80);
  await page.screenshot({ path: `test-results/compact-${info.project.name}.png` });
});
