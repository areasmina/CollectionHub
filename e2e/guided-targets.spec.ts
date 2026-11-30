import { expect, test, type Page } from '@playwright/test';
import { fits, mockWorld, seed } from './mock';

/**
 * Your own targets per step (guided deckbuilder plan, phase 3; Guillermo, Nov 30). Each step's target can be raised or
 * lowered, or set from a preset; it changes the counts and where Auto-fill stops, never which cards are suggested.
 * Also: START on the tag graph, when it is adding into a deck, reopens that deck in Guided.
 */
test.beforeEach(async ({ page }) => {
  await mockWorld(page);
  await seed(page);
  await page.evaluate(() => localStorage.setItem('ch:tab', 'decks'));
  await page.evaluate(() => localStorage.setItem('ch:tab', 'decks'));
  await page.reload();
  await page.locator('.dcard').first().click();
});

const openGuided = async (page: Page) => {
  await page.locator('.forgemain > .dstrip').getByRole('button', { name: 'TOOLS' }).click();
  await page.getByRole('dialog', { name: 'Deck tools' }).getByRole('button', { name: /^GUIDED BUILD/ }).click();
  await expect(page.getByTestId('guided-editing')).toContainText('Tatyova Lands');
};
const target = (page: Page) => page.getByTestId('step-target');
const picks = (page: Page) => page.getByTestId('pick-list').innerText();

test('a step’s target can be raised, says it is yours, stays after a reload, and goes back to the default', async ({ page }, info) => {
  await openGuided(page);
  await expect(page.getByText('Step 3 of 9 · Ramp', { exact: false })).toBeVisible();
  const before = (await target(page).textContent())!; // the bracket + dial range, e.g. 9–12
  expect(before).toMatch(/^\d+–\d+$/);
  const lo = Number(before.split('–')[0]);
  const suggestions = await picks(page);

  await page.getByRole('button', { name: 'Raise Ramp target' }).click();
  await expect(target(page)).toHaveText(String(lo + 1));
  const row = page.getByRole('group', { name: 'Ramp target' });
  await expect(row).toContainText('Yours');
  await expect(page.getByTestId('target-note')).toContainText('your own counts');
  await expect(page.getByRole('group', { name: 'Target presets' }).locator('[aria-pressed="true"]')).toHaveCount(0);
  // the Tabletop Ramp pile shows your count too
  await expect(page.getByRole('region', { name: 'Ramp pile' })).toContainText(`/ ${lo + 1}`);
  // same suggestions, same order: a target never changes which cards the brain picks
  expect(await picks(page)).toBe(suggestions);
  await fits(page, ['[aria-label="Ramp target"]']);
  if (info.project.name === 'phone') for (const b of await row.getByRole('button').all()) expect((await b.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await page.screenshot({ path: `test-results/guided-targets-${info.project.name}.png` });

  await page.evaluate(() => localStorage.setItem('ch:tab', 'decks'));
  await page.reload();
  await page.locator('.dcard').first().click();
  await openGuided(page);
  await expect(target(page)).toHaveText(String(lo + 1));
  await page.getByRole('button', { name: `Back to ${before}` }).click();
  await expect(target(page)).toHaveText(before);
  await expect(page.getByRole('group', { name: 'Ramp target' })).toContainText('Bracket + dial');
});

test('a preset sets a few counts and the note says what it does', async ({ page }) => {
  await openGuided(page);
  const presets = page.getByRole('group', { name: 'Target presets' });
  await expect(presets.getByRole('button', { name: 'Dial' })).toHaveAttribute('aria-pressed', 'true');
  await presets.getByRole('button', { name: 'Landfall' }).click();
  await expect(presets.getByRole('button', { name: 'Landfall' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByTestId('target-note')).toContainText('38 lands, 12 ramp');
  await expect(target(page)).toHaveText('12');
  await page.getByRole('navigation', { name: 'Guided build steps' }).getByRole('button', { name: /mana base/i }).click();
  await expect(target(page)).toHaveText('38');
  await presets.getByRole('button', { name: 'Dial' }).click();
  await expect(target(page)).toHaveText(/^\d+–\d+$/);
});

test('START on the tag graph, adding into a deck, reopens that deck in Guided', async ({ page }) => {
  const bar = page.getByRole('navigation', { name: 'Deckbuilding journey' });
  await bar.getByRole('button', { name: 'EXPLORE', exact: true }).click();
  await expect(bar.locator('[aria-current="step"]')).toHaveText(/EXPLORE/);
  await bar.getByRole('button', { name: 'START', exact: true }).click();
  await expect(page.getByTestId('guided-editing')).toContainText('Tatyova Lands');
});
