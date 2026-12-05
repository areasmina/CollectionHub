import { expect, test } from '@playwright/test';
import { deckTools, fits, mockWorld, seed } from './mock';

/**
 * TOOLS (Guillermo, Nov 28): a saved deck's analysis and playtest tools behind one button on the deck strip, in one
 * sheet with a line on what each does: a bottom sheet on phones, a panel on wider screens.
 * Dec 5 (Guillermo): on tablets and desktops TOOLS sits at the top of the open ANALYSIS panel instead; phones, and a
 * folded ANALYSIS panel, keep it on the strip.
 */
test.beforeEach(async ({ page }) => {
  await mockWorld(page);
  await seed(page);
  await page.evaluate(() => localStorage.setItem('ch:tab', 'decks'));
  await page.reload();
  await page.locator('.dcard').first().click();
});

test('TOOLS opens one sheet with BALANCE, HAND & ODDS, RULE ZERO, GUIDED BUILD, HISTORY and HEADER, each explained; a row opens its tool', async ({ page }, info) => {
  const strip = page.locator('.forgemain > .dstrip');
  await expect(deckTools(page)).toBeVisible();
  // the five buttons that used to sit under the strip are gone from it
  await expect(strip.getByRole('button', { name: 'BALANCE' })).toHaveCount(0);
  await deckTools(page).click();
  const sheet = page.getByRole('dialog', { name: 'Deck tools' });
  await expect(sheet).toBeVisible();
  await fits(page, ['.fsheet2']);
  const rows = sheet.locator('ul > li > button');
  await expect(rows).toHaveCount(11);
  for (const [name, line] of [
    ['BALANCE', /Cut Lab/],
    ['HAND & ODDS', /test hand/],
    ['RULE ZERO', /table/],
    ['GUIDED BUILD', /step by step/],
    ['HISTORY', /Earlier versions/],
    ['HEADER', /header/],
  ] as const) await expect(sheet.getByRole('button', { name: new RegExp(`^${name}`) })).toContainText(line);
  if (info.project.name === 'phone') for (const r of await rows.all()) expect((await r.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await page.screenshot({ path: `test-results/deck-tools-${info.project.name}.png` });

  // a row closes the sheet and opens its tool
  await sheet.getByRole('button', { name: /^HAND & ODDS/ }).click();
  await expect(sheet).toHaveCount(0);
  await expect(page.getByRole('dialog').first()).toBeVisible();
});

test('TOOLS sits at the top of ANALYSIS on tablets and desktops, on the strip on phones and when ANALYSIS is folded', async ({ page }, info) => {
  const strip = page.locator('.forgemain > .dstrip');
  const panel = page.locator('.forge-analysis');
  const tools = page.getByRole('button', { name: 'TOOLS', exact: true });
  await expect(tools).toHaveCount(1); // one button, never two
  if (info.project.name === 'phone') {
    await expect(strip.getByRole('button', { name: 'TOOLS', exact: true })).toBeVisible();
    await expect(panel.getByRole('button', { name: 'TOOLS', exact: true })).toHaveCount(0);
    return;
  }
  // open ANALYSIS: TOOLS is the first thing in it, above the ANALYSIS heading and lined up with it, same size as before
  const inPanel = panel.getByRole('button', { name: 'TOOLS', exact: true });
  await expect(inPanel).toBeVisible();
  await expect(strip.getByRole('button', { name: 'TOOLS', exact: true })).toHaveCount(0);
  const btn = (await inPanel.boundingBox())!;
  const head = (await panel.locator('.fmeters-header h3').boundingBox())!;
  expect(btn.y + btn.height).toBeLessThanOrEqual(head.y);
  expect(Math.abs(btn.x - head.x)).toBeLessThanOrEqual(1);
  expect(btn.height).toBeLessThanOrEqual(44);
  // the sheet opens from there; folding ANALYSIS while it is open moves the button back to the strip and keeps the sheet
  await inPanel.click();
  const sheet = page.getByRole('dialog', { name: 'Deck tools' });
  await expect(sheet).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(sheet).toHaveCount(0);
  await panel.getByRole('button', { name: 'Contract analysis' }).click();
  await expect(strip.getByRole('button', { name: 'TOOLS', exact: true })).toBeVisible();
  await expect(panel.getByRole('button', { name: 'TOOLS', exact: true })).toHaveCount(0);
  await expect(tools).toHaveCount(1);
  // unfolding brings it back to the top of ANALYSIS
  await panel.getByRole('button', { name: 'Expand analysis' }).click();
  await expect(inPanel).toBeVisible();
});
