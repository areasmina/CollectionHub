import { expect, test, type Locator, type Page } from '@playwright/test';
import { fits, mockWorld, seed } from './mock';

/**
 * Drag cards between Tabletop piles (guided deckbuilder plan, phase 2; Guillermo, Nov 30). Mouse: drag. Touch: hold,
 * then drag; a hold without moving opens MOVE TO. Keyboard: M. Moving changes the table only: the deck, its card
 * count and the step counts stay as they were.
 */
test.beforeEach(async ({ page }) => {
  await mockWorld(page);
  await seed(page);
  await page.evaluate(() => localStorage.setItem('ch:tab', 'decks'));
  await page.reload();
  await page.locator('.dcard').first().click();
  await page.locator('.forgemain > .dstrip').getByRole('button', { name: 'TOOLS' }).click();
  await page.getByRole('dialog', { name: 'Deck tools' }).getByRole('button', { name: /^GUIDED BUILD/ }).click();
  await expect(page.getByTestId('guided-editing')).toBeVisible();
});

const pile = (page: Page, id: string) => page.getByRole('region', { name: `${id} pile` });
const card = (page: Page, id: string, name: string) => pile(page, id).getByRole('button', { name: new RegExp(`^${name}`) });
const center = async (l: Locator) => {
  const b = (await l.boundingBox())!;
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
};
const counter = (page: Page) => page.getByText(/\d+ \/ 100 CARDS/).textContent();

test('drag with a mouse moves a card to another pile; M puts it back', async ({ page, isMobile }) => {
  test.skip(isMobile, 'touch has its own check below');
  const total = await counter(page);
  const have = await page.getByRole('group', { name: 'Ramp target' }).getByText(/Have:/).textContent();
  await pile(page, 'Ramp').evaluate((e) => e.scrollIntoView({ block: 'start' }));
  const from = await center(card(page, 'Ramp', 'Sol Ring'));
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(from.x + 20, from.y + 5, { steps: 3 });
  // Re-measure target after drag starts in case the layout shifted on tablet
  let to = await center(pile(page, 'Removal').locator('header'));
  await page.mouse.move(to.x, to.y, { steps: 8 });
  if (!(await pile(page, 'Removal').evaluate((el) => el.className.includes('pileDropOk')))) {
    to = await center(pile(page, 'Removal').locator('header'));
    await page.mouse.move(to.x, to.y, { steps: 4 });
  }
  await expect(pile(page, 'Removal')).toHaveClass(/pileDropOk/);
  await page.mouse.up();

  await expect(card(page, 'Removal', 'Sol Ring')).toContainText('MOVED');
  await expect(card(page, 'Ramp', 'Sol Ring')).toHaveCount(0);
  // nothing was added or removed, and the step still reads the card's rules text
  expect(await counter(page)).toBe(total);
  await expect(page.getByRole('group', { name: 'Ramp target' }).getByText(/Have:/)).toHaveText(have!);

  await card(page, 'Removal', 'Sol Ring').focus();
  await page.keyboard.press('m');
  const menu = page.getByRole('group', { name: 'Move Sol Ring' });
  await expect(menu).toBeVisible();
  await menu.getByRole('button', { name: 'Ramp (back)' }).click();
  await expect(card(page, 'Ramp', 'Sol Ring')).not.toContainText('MOVED');
  expect(await counter(page)).toBe(total);
});

test('touch: hold and drag moves a card; hold without moving opens MOVE TO; a move survives a reload', async ({ page, isMobile }, info) => {
  test.skip(!isMobile, 'phone only');
  const total = await counter(page);
  await card(page, 'Ramp', 'Sol Ring').scrollIntoViewIfNeeded();
  const from = await center(card(page, 'Ramp', 'Sol Ring'));
  const to = await center(pile(page, 'Card Advantage'));
  const cdp = await page.context().newCDPSession(page);
  const touch = (type: string, x: number, y: number) =>
    cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });

  // hold, then drag
  await touch('touchStart', from.x, from.y);
  await page.waitForTimeout(500);
  for (let i = 1; i <= 8; i++) await touch('touchMove', from.x + ((to.x - from.x) * i) / 8, from.y + ((to.y - from.y) * i) / 8);
  await expect(page.locator('[class*="dragGhost"]')).toHaveText('Sol Ring');
  await page.screenshot({ path: `test-results/guided-drag-${info.project.name}.png` });
  await touch('touchEnd', to.x, to.y);
  await expect(card(page, 'Card Advantage', 'Sol Ring')).toContainText('MOVED');
  expect(await counter(page)).toBe(total);

  // hold without moving: MOVE TO
  const c = await center(card(page, 'Card Advantage', 'Sol Ring'));
  await touch('touchStart', c.x, c.y);
  await page.waitForTimeout(500);
  await touch('touchEnd', c.x, c.y);
  const menu = page.getByRole('group', { name: 'Move Sol Ring' });
  await expect(menu).toBeVisible();
  await fits(page, ['[aria-label="Move Sol Ring"]']);
  for (const b of await menu.getByRole('button').all()) expect((await b.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await page.screenshot({ path: `test-results/guided-drag-menu-${info.project.name}.png` });
  await page.waitForTimeout(450); // the tap that ended the hold can't pick an item; a real next tap comes later
  await menu.getByRole('button', { name: 'Removal' }).click();
  await expect(card(page, 'Removal', 'Sol Ring')).toContainText('MOVED');
  expect(await counter(page)).toBe(total); // the hold did not take a copy out

  await page.evaluate(() => localStorage.setItem('ch:tab', 'decks'));
  await page.reload();
  await page.locator('.dcard').first().click();
  await page.locator('.forgemain > .dstrip').getByRole('button', { name: 'TOOLS' }).click();
  await page.getByRole('dialog', { name: 'Deck tools' }).getByRole('button', { name: /^GUIDED BUILD/ }).click();
  // reopening the same saved deck with an unchanged list keeps the draft, moves included
  await expect(card(page, 'Removal', 'Sol Ring')).toContainText('MOVED');
});
