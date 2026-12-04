import { expect, test } from '@playwright/test';
import { fits, mockWorld, seed } from './mock';

// OVERRIDE // OS step 6 (Dec 2): the commander page as the mockup's dossier (screen 02). A "02 // COMMANDER DOSSIER"
// kicker, a chassis box with a hard shadow and volt crop marks around the card, a big mono % in owned green, mono
// readouts, and FORGE as the volt signal button with the flaming mark.
test.beforeEach(async ({ page }) => {
  await mockWorld(page);
  await seed(page);
  await page.evaluate(() => localStorage.setItem('ch:tab', 'discover'));
  await page.reload();
  await page.locator('.cgrid.os-rows .ccard').first().click();
  await expect(page.locator('.vhero')).toBeVisible();
});

test('dossier kicker, crop marks, mono % in green, FORGE with the mark', async ({ page }) => {
  const hero = page.locator('.vhero');
  const kick = hero.locator('.os-dkick');
  await expect(kick).toHaveText(/^02 \/\/ COMMANDER DOSSIER/);
  // the kicker sits above the name and the card, never squeezed under the card on phones
  const [k, card, name] = await Promise.all([kick.boundingBox(), hero.locator('.vcard').boundingBox(), hero.locator('.vname').boundingBox()]);
  expect(k!.y + k!.height).toBeLessThanOrEqual(card!.y + 2);
  expect(k!.y + k!.height).toBeLessThanOrEqual(name!.y + 2);
  // crop marks are drawn around the card frame, not over the art
  const before = await hero.locator('.vcard').evaluate((e) => getComputedStyle(e, '::before').borderTopColor);
  expect(before).toBe('rgb(255, 248, 36)');
  const num = hero.locator('.vmatch .num');
  const [font, color] = await num.evaluate((e) => [getComputedStyle(e).fontFamily, getComputedStyle(e).color]);
  expect(font).toMatch(/Space Mono/i);
  expect(color).toBe('rgb(43, 214, 90)');
  // FORGE rides in the Dynamic Island (Dec 4): the volt chip is painted inside its 44px tap box
  const forge = page.locator('.pillnav .cmdtop .forge');
  await expect(forge.locator('svg, img').first()).toBeVisible();
  expect(await forge.evaluate((e) => getComputedStyle(e, '::before').backgroundColor)).toBe('rgb(255, 248, 36)');
  await fits(page, ['.vhero', '.dstrip']);
});
