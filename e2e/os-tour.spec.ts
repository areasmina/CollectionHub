import { expect, test } from '@playwright/test';
import { fits, mockWorld, seed } from './mock';

// OVERRIDE // OS step 10 (Dec 2): the six-step tour. A brand-new user sees it once on its own; a returning user (cards
// already here) is asked once; the binder menu and the sync menu hold its off switch and a replay button.
test.use({ storageState: { cookies: [], origins: [] } }); // the tour is switched off in every other check

const card = (page: import('@playwright/test').Page) => page.locator('.os-tour-card');

test('new user: the tour starts by itself, walks six steps across the pages, and never returns on its own', async ({ page }) => {
  await mockWorld(page);
  await page.goto('/');
  await expect(card(page)).toBeVisible();
  await expect(page.getByRole('dialog', { name: 'Your cards run this' })).toBeVisible();
  await fits(page, ['.os-tour-card']);
  const next = page.getByRole('button', { name: 'NEXT' });
  await expect(next).toBeFocused();
  const kicks: string[] = [];
  for (let i = 0; i < 5; i++) {
    kicks.push((await card(page).locator('.os-tour-kick').textContent()) ?? '');
    await next.click();
    if (i === 2) await expect.poll(() => page.evaluate(() => localStorage.getItem('ch:tab'))).toBe('collection'); // step 4 opens Collection
  }
  kicks.push((await card(page).locator('.os-tour-kick').textContent()) ?? '');
  expect(kicks).toEqual(['01 // WELCOME', '02 // DISCOVER', '03 // DOSSIER', '04 // ARCHIVE', '05 // GARAGE', '06 // ISLAND']);
  await expect(card(page).getByRole('img', { name: 'Step 6 of 6' })).toBeVisible();
  await page.getByRole('button', { name: 'DONE' }).click();
  await expect(card(page)).toHaveCount(0);
  expect(await page.evaluate(() => localStorage.getItem('ch:tutorial'))).toBe('done');
  await page.reload();
  await expect(page.locator('.pillnav')).toBeVisible();
  await expect(card(page)).toHaveCount(0);
});

test('returning user: asked once; NOT NOW closes it for good, Escape works too', async ({ page }) => {
  await mockWorld(page);
  await seed(page); // cards already in the binder
  await expect(page.getByRole('dialog', { name: 'Take the six-step tour?' })).toBeVisible();
  await page.getByRole('button', { name: 'NOT NOW' }).click();
  await expect(card(page)).toHaveCount(0);
  await page.reload();
  await expect(page.locator('.pillnav')).toBeVisible();
  await page.waitForTimeout(600);
  await expect(card(page)).toHaveCount(0);
});

test('binder menu: switch the tour off, and replay it', async ({ page }) => {
  await mockWorld(page);
  await seed(page);
  await expect(page.getByRole('dialog', { name: 'Take the six-step tour?' })).toBeVisible();
  await page.keyboard.press('Escape'); // answer the one-time question
  await expect(card(page)).toHaveCount(0);
  await page.evaluate(() => localStorage.setItem('ch:tab', 'collection'));
  await page.reload();
  const openMenu = () => page.locator('.chead2.os-chero').click({ button: 'right' });
  await openMenu();
  const sw = page.getByRole('menuitemcheckbox', { name: /Tour (on|off)/ });
  await expect(sw).toHaveAttribute('aria-checked', 'true');
  await sw.click();
  await expect(sw).toHaveAttribute('aria-checked', 'false');
  expect(await page.evaluate(() => localStorage.getItem('ch:tutorial'))).toBe('off');
  await page.getByRole('menuitem', { name: /REPLAY THE TOUR/ }).click();
  await expect(page.getByRole('dialog', { name: 'Your cards run this' })).toBeVisible();
  await page.getByRole('button', { name: 'SKIP' }).click();
  await expect(card(page)).toHaveCount(0);
});

test('a replay while switched off leaves the switch off', async ({ page }) => {
  await mockWorld(page);
  await seed(page);
  await page.evaluate(() => localStorage.setItem('ch:tutorial', 'off'));
  await page.evaluate(() => localStorage.setItem('ch:tab', 'collection'));
  await page.reload();
  await page.locator('.chead2.os-chero').click({ button: 'right' });
  await page.getByRole('menuitem', { name: /REPLAY THE TOUR/ }).click();
  await page.getByRole('button', { name: 'SKIP' }).click();
  expect(await page.evaluate(() => localStorage.getItem('ch:tutorial'))).toBe('off');
});
