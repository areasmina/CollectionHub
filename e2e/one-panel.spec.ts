import { expect, test } from '@playwright/test';
import { closeOpts, display, mockWorld, opts, seed } from './mock';

/**
 * Guillermo, Nov 15 (round 5): "that filter is redundant as we already have there in the buttons… the apply button is
 * positioned awkwardly… it should feel efficient and easy to read and use. Snappy!"
 *
 * The options sheet is one panel in one language: every setting is a line of chips, no dropdowns, SHOW only where the
 * bar has no room for its own buttons, and the sheet's one commit button on a footer that stays on screen.
 */
test.beforeEach(async ({ page }) => {
  await mockWorld(page);
  await seed(page);
});

test('The FILTER sheet speaks one language: chips, no dropdowns, RESET · SHOW N on a footer that stays on screen', async ({ page }, info) => {
  await page.locator('.ccard').first().click();
  const d = await opts(page, '.lists');
  // nothing in the panel is a dropdown
  await expect(d.locator('select, .pickgrid, .sbox.pick')).toHaveCount(0);
  // SHOW and ONLY are chip rows that say what is on
  for (const label of ['Show', 'Only']) await expect(d.getByRole('group', { name: label, exact: true }).getByRole('button', { pressed: true })).toHaveCount(1);
  // the footer: inside the screen without scrolling the sheet, full thumb targets on phones
  const foot = d.locator('.fs-foot');
  await expect(foot.getByRole('button', { name: 'RESET' })).toBeVisible();
  const show = foot.getByRole('button', { name: /^SHOW \d+ CARDS?$/ });
  await expect(show).toBeVisible();
  await page.waitForTimeout(400);
  const box = (await show.boundingBox())!;
  expect(box.y + box.height).toBeLessThanOrEqual(page.viewportSize()!.height + 1);
  expect(box.x).toBeGreaterThanOrEqual(0);
  if (info.project.name === 'phone') expect(box.height).toBeGreaterThanOrEqual(43.5);
  await page.screenshot({ path: `test-results/one-panel-sheet-${info.project.name}.png` });
  // and APPLY PINS still applies a pin
  await d.getByLabel('Pin card in deck').fill('Sol Ring');
  await d.getByRole('button', { name: 'APPLY PINS' }).click();
  await expect(page.locator('.cf-pins .pinchip.in')).toContainText('Sol Ring');
});

test('Deck page: no dropdowns in either sheet; SORT and GROUP are chip rows in DISPLAY', async ({ page }) => {
  await page.evaluate(() => localStorage.setItem('ch:tab', 'decks'));
  await page.reload();
  await page.locator('.dcard').first().click();
  const d = await opts(page, '.lists');
  await expect(d.locator('select, .sbox.pick')).toHaveCount(0);
  await closeOpts(page);
  const v = await display(page, '.lists');
  await expect(v.locator('select, .sbox.pick')).toHaveCount(0);
  await expect(v.getByRole('group', { name: 'Sort' })).toBeVisible();
  await expect(v.getByRole('group', { name: 'Group' })).toBeVisible();
});

test('Collection opens as one block: four lanes, no gaps between them, cards near the top', async ({ page }, info) => {
  await page.evaluate(() => localStorage.setItem('ch:tab', 'collection'));
  await page.reload();
  // Since Nov 15 the tabs ride the ransom title band above 700px, so there the block is the list ribbon and the tools
  const phone = info.project.name === 'phone';
  if (!phone) await expect(page.locator('.coll .titleacts .ctab').first()).toBeVisible();
  // the folders live in the FILTER sheet (phones Nov 27, every width Nov 28): on phones the tabs lane touches the bar;
  // wider, the tabs ride the title band and the bar is the whole block
  const lanes = phone ? ['.coll .ctabs', '.coll .collbar'] : ['.coll .collbar'];
  for (const sel of lanes) await expect(page.locator(sel), `${sel} is missing`).toBeVisible();
  // the lanes touch: no empty band between the tabs, the list ribbon and the tools
  // (neighbouring lanes share their 2px rule, so a 2px overlap is that rule, not a gap). Measured once the page has
  // stopped laying out: on a slow machine the lanes were read one by one while a late font still moved them.
  const gaps = async () => {
    const boxes = [];
    for (const sel of lanes) boxes.push((await page.locator(sel).boundingBox())!);
    return Math.max(0, ...boxes.slice(1).map((b, i) => Math.abs(b.y - (boxes[i].y + boxes[i].height))));
  };
  await expect.poll(gaps, { message: 'a gap opened between the lanes' }).toBeLessThanOrEqual(3);
  // the binder starts near the top, not a third of the way down
  const first = (await page.locator('#cpane-cards .zgrid, #cpane-cards .clist').first().boundingBox())!;
  // a phone's ransom title is small, so the cards sit right under it; wider screens keep the big title's full height
  const limit = phone ? 340 : 460;
  expect(first.y, 'the cards start too far down the screen').toBeLessThanOrEqual(limit);
  // and nothing of the block hangs off the side
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'the page scrolls sideways').toBe(true);
  await page.screenshot({ path: `test-results/one-panel-collection-${info.project.name}.png` });
});
