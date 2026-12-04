import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { closeOpts, display, mockWorld, seed } from './mock';

// Dec 4 (Guillermo: "make stack view default everywhere ... make sure we utilize all the available space ... we should
// also be able to drag and move around the groups of cards"). STACKS opens first on the deck page, the commander page
// and the Collection, and any other view you pick is kept; the stack columns share the whole width; a group can be
// dragged by its title (mouse: press and move; touch: hold, then move), and that order is kept for that deck.

/** Start from a device that never picked a view (the checks' config starts older checks in GRID). */
async function fresh(page: Page, tab: string, extra: Record<string, string> = {}) {
  await mockWorld(page);
  await seed(page);
  await page.evaluate(
    ([t, x]) => {
      for (const k of ['ch:cardview', 'ch:cardview:stacks', 'ch:collview']) localStorage.removeItem(k);
      for (const [k, v] of Object.entries(x)) localStorage.setItem(k, v);
      localStorage.setItem('ch:tab', t);
    },
    [tab, extra] as const,
  );
  await page.reload();
}
async function commander(page: Page, extra: Record<string, string> = {}) {
  await fresh(page, 'discover', extra);
  await page.locator('.cgrid.os-rows .ccard').first().click();
  await expect(page.locator('.dpage .lists details.cat').first()).toBeVisible();
}
const groupNames = (page: Page) => page.locator('.dpage .lists > details.cat').evaluateAll((els) => els.map((e) => e.getAttribute('data-group')));
const title = (page: Page, h: string) => page.locator(`.dpage .lists > details.cat[data-group="${h}"] > summary`);

test('STACKS opens first on the commander page, deck page and Collection; another pick is kept', async ({ page }) => {
  await commander(page);
  await expect(page.locator('.dpage .lists.is-stacks ul.zstacks').first()).toBeVisible();
  await expect(page.locator('.dpage .onebar').first()).toContainText('STACKS');

  // a saved deck opens in STACKS too
  await page.evaluate(() => localStorage.setItem('ch:tab', 'decks'));
  await page.reload();
  await page.locator('.dgrid > .dtile').first().click();
  await expect(page.locator('.dpage .lists.is-stacks ul.zstacks').first()).toBeVisible();
  // pick GRID: kept after a reload
  await (await display(page)).getByRole('group', { name: 'View' }).getByRole('button', { name: /GRID/ }).click();
  await closeOpts(page);
  await expect(page.locator('.dpage .lists.is-stacks')).toHaveCount(0);
  expect(await page.evaluate(() => localStorage.getItem('ch:cardview'))).toBe('grid');

  // the Collection: STACKS columns by card type, and its own pick is kept too
  await page.evaluate(() => localStorage.setItem('ch:tab', 'collection'));
  await page.reload();
  await expect(page.locator('.cstacks > details.cat').first()).toBeVisible();
  await expect(page.locator('.cstacks > details.cat[data-group="Lands"] ul.zstacks > li')).toHaveCount(2);
  await (await display(page, '.collbar')).getByRole('group', { name: 'View' }).getByRole('button', { name: /GRID/ }).click();
  await closeOpts(page);
  await page.reload();
  await expect(page.locator('ul.cgrid2').first()).toBeVisible();
  await expect(page.locator('.cstacks')).toHaveCount(0);
});

test('a GRID saved before is moved to STACKS once; a saved TEXT view stays', async ({ page }) => {
  await commander(page, { 'ch:cardview': 'grid' });
  await expect(page.locator('.dpage .lists.is-stacks')).toBeVisible();
  await fresh(page, 'discover', { 'ch:cardview': 'list' });
  await page.locator('.cgrid.os-rows .ccard').first().click();
  await expect(page.locator('.dpage .lists ul.zlist').first()).toBeVisible();
  await expect(page.locator('.dpage .lists.is-stacks')).toHaveCount(0);
});

test('stack columns use the whole width (wrap into even rows on narrow screens)', async ({ page }, info) => {
  await commander(page);
  const box = await page.locator('.dpage .lists.is-stacks').evaluate((el) => {
    const cs = getComputedStyle(el);
    const r = el.getBoundingClientRect();
    const cols = [...el.querySelectorAll(':scope > details.cat')].map((d) => d.getBoundingClientRect());
    return { left: r.left + parseFloat(cs.paddingLeft), right: r.right - parseFloat(cs.paddingRight), cols: cols.map((c) => ({ l: c.left, r: c.right, t: Math.round(c.top) })) };
  });
  const firstRow = box.cols.filter((c) => c.t === box.cols[0].t);
  expect(firstRow[0].l).toBeLessThanOrEqual(box.left + 2);
  // the last column of the first row reaches the right edge (before Dec 4 the row stopped at about two thirds)
  expect(firstRow[firstRow.length - 1].r).toBeGreaterThan(box.right - 4);
  if (info.project.name !== 'phone') {
    const rows = [...new Set(box.cols.map((c) => c.t))].map((t) => box.cols.filter((c) => c.t === t).length);
    expect(Math.max(...rows) - Math.min(...rows), `rows are even: ${rows}`).toBeLessThanOrEqual(1);
  }
  // cards keep their shape at the new width
  const img = await page.locator('.dpage .lists.is-stacks ul.zstacks > li > .timg').first().boundingBox();
  expect(Math.abs(img!.width / img!.height - 63 / 88)).toBeLessThan(0.02);
});

/** Drag the title of group `from` onto the left half (or top) of group `to`: mouse on desktop, hold-then-drag by touch. */
async function dragGroup(page: Page, info: TestInfo, from: string, to: string) {
  await title(page, to).scrollIntoViewIfNeeded();
  await title(page, from).scrollIntoViewIfNeeded();
  const a = (await title(page, from).boundingBox())!;
  const b = (await title(page, to).boundingBox())!;
  const [x0, y0, x1, y1] = [a.x + 24, a.y + a.height / 2, b.x + 6, b.y + b.height / 2];
  if (info.project.name === 'desktop') {
    await page.mouse.move(x0, y0);
    await page.mouse.down();
    for (let i = 1; i <= 8; i++) await page.mouse.move(x0 + ((x1 - x0) * i) / 8, y0 + ((y1 - y0) * i) / 8);
    await expect(page.locator(`details.cat[data-group="${to}"]`)).toHaveAttribute('data-drop', /before|after/);
    await page.mouse.up();
    return;
  }
  const cdp = await page.context().newCDPSession(page);
  const touch = (type: string, x: number, y: number) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  await touch('touchStart', x0, y0);
  await page.waitForTimeout(600); // hold: the group lifts
  for (let i = 1; i <= 8; i++) await touch('touchMove', x0 + ((x1 - x0) * i) / 8, y0 + ((y1 - y0) * i) / 8);
  await expect(page.locator(`details.cat[data-group="${to}"]`)).toHaveAttribute('data-drop', /before|after/);
  await touch('touchEnd', x1, y1);
}

test('drag a group by its title; the order is kept for that commander, RESET ORDER puts it back', async ({ page }, info) => {
  await commander(page);
  const before = await groupNames(page);
  expect(before.length).toBeGreaterThan(2);
  // the last group goes in front of the one before it (side by side at every size)
  const [prev, last] = before.slice(-2) as string[];
  const moved = [...before.slice(0, -2), last, prev];
  await dragGroup(page, info, last, prev);
  await expect.poll(() => groupNames(page)).toEqual(moved);
  // the drag did not fold the group, and a plain tap still folds it
  await expect(page.locator(`details.cat[data-group="${last}"]`)).toHaveAttribute('open', '');
  await page.reload();
  await page.locator('.cgrid.os-rows .ccard').first().click();
  await expect.poll(() => groupNames(page)).toEqual(moved);
  const first = before[0]!;
  await title(page, first).click();
  await expect(page.locator(`details.cat[data-group="${first}"]`)).not.toHaveAttribute('open', '');
  // DISPLAY: RESET ORDER
  await (await display(page)).getByRole('button', { name: 'RESET ORDER' }).click();
  await closeOpts(page);
  await expect.poll(() => groupNames(page)).toEqual(before);
});

test('a quick swipe on a group title scrolls the page and moves nothing (touch)', async ({ page }, info) => {
  test.skip(info.project.name === 'desktop', 'touch only');
  await commander(page);
  const before = await groupNames(page);
  const a = (await title(page, before[0]!).boundingBox())!;
  const cdp = await page.context().newCDPSession(page);
  const y0 = await page.evaluate(() => scrollY);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: a.x + 30, y: a.y + 10 }] });
  for (let i = 1; i <= 6; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: a.x + 30, y: a.y + 10 - i * 30 }] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await expect(page.locator('details.cat[data-drop]')).toHaveCount(0);
  await expect(page.locator('.groupghost')).toHaveCount(0);
  expect(await groupNames(page)).toEqual(before);
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(y0);
});

test('Alt + arrow on a focused group title moves the group (keyboard)', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', 'keyboard');
  await commander(page);
  const before = await groupNames(page);
  await title(page, before[0]!).focus();
  await page.keyboard.press('Alt+ArrowRight');
  await expect.poll(() => groupNames(page)).toEqual([before[1], before[0], ...before.slice(2)]);
});
