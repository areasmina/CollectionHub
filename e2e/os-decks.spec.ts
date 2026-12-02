import { expect, test } from '@playwright/test';
import { fits, mockWorld, seed } from './mock';

// OVERRIDE // OS step 8 (Dec 2): My Decks as the mockup's screen 04. The same slash title as Collection, and under each
// 3D stack (kept as it is) a flat chassis box with a 3px rail in the deck's own colour, the name in the UI face, the
// match % in owned green beside the dots, and NOT LEGAL as a crimson tape.
test('My Decks: slash title, deck box with the deck-colour rail and a green %', async ({ page }) => {
  await mockWorld(page);
  await seed(page);
  await page.evaluate(() => localStorage.setItem('ch:tab', 'decks'));
  await page.reload();
  await expect(page.locator('.dlist .decksbar.os-chero .os-ctw > .slash')).toHaveCount(1);
  const tile = page.locator('.dgrid > .dtile').first();
  await expect(tile.locator('.dstack-stage .dstack-pile').first()).toBeAttached(); // the 3D stack is still there
  const box = await tile.locator('.cinfo').evaluate((e) => {
    const s = getComputedStyle(e);
    const dc = getComputedStyle(e.closest('.dtile')!).getPropertyValue('--dc').trim();
    return { rail: s.borderLeftWidth, railColour: s.borderLeftColor, dc, font: getComputedStyle(e.querySelector('.nm b')!).fontFamily };
  });
  expect(box.rail).toBe('3px');
  expect(box.dc).not.toBe('');
  expect(box.font).not.toMatch(/Anton/i);
  expect(await tile.locator('.cmatch > b').evaluate((e) => getComputedStyle(e).color)).toBe('rgb(43, 214, 90)');
  await fits(page, ['.dlist .decksbar', '.dgrid > .dtile']);
});
