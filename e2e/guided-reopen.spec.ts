import { expect, test, type Page } from '@playwright/test';
import { fits, mockWorld, seed } from './mock';

/**
 * Reopen Guided from a saved deck (guided deckbuilder plan, phase 4; Guillermo, Nov 30). A deck's START, or TOOLS ·
 * GUIDED BUILD, opens Guided on a copy of that deck at the first step still under its target. Nothing is written until
 * you save; SAVE CHANGES updates the same deck after a HISTORY checkpoint, SAVE AS NEW leaves it alone.
 */
test.beforeEach(async ({ page }) => {
  await mockWorld(page);
  await seed(page);
  await page.evaluate(() => localStorage.setItem('ch:tab', 'decks'));
  await page.reload();
  await page.locator('.dcard').first().click();
});

const decks = (page: Page) =>
  page.evaluate(async () => {
    const db: IDBDatabase = await new Promise((ok) => (indexedDB.open('collectionhub').onsuccess = (e: any) => ok(e.target.result)));
    return new Promise<{ id: number; name: string; cards: { name: string; qty: number }[] }[]>(
      (ok) => (db.transaction('decks').objectStore('decks').getAll().onsuccess = (e: any) => ok(e.target.result)),
    );
  });
const total = (cards: { qty: number }[]) => cards.reduce((n, c) => n + c.qty, 0);

const openFromTools = async (page: Page) => {
  await page.locator('.forgemain > .dstrip').getByRole('button', { name: 'TOOLS' }).click();
  await page.getByRole('dialog', { name: 'Deck tools' }).getByRole('button', { name: /^GUIDED BUILD/ }).click();
  await expect(page.getByTestId('guided-editing')).toContainText('Tatyova Lands');
};
const toReview = (page: Page) => page.getByRole('navigation', { name: 'Guided build steps' }).getByRole('button', { name: /Review & Save/ }).click();

test('TOOLS · GUIDED BUILD opens the deck in Guided, with its cards, past the commander step', async ({ page }, info) => {
  const [deck] = await decks(page);
  await openFromTools(page);
  await expect(page.getByText(`${total(deck.cards)} / 100 CARDS`)).toBeVisible();
  await expect(page.getByText('Step 1 of 9', { exact: false })).toHaveCount(0);
  await expect(page.getByText('Tatyova, Benthic Druid').first()).toBeVisible();
  await fits(page, ['[data-testid="guided-editing"]']);
  await page.screenshot({ path: `test-results/guided-reopen-${info.project.name}.png` });
  // opening it is read-only: the saved deck is exactly as it was
  expect(await decks(page)).toEqual([deck]);
});

test('START on the deck page’s journey bar opens Guided on that deck', async ({ page }) => {
  await page.getByRole('navigation', { name: 'Deckbuilding journey' }).getByRole('button', { name: 'START', exact: true }).click();
  await expect(page.getByTestId('guided-editing')).toContainText('Tatyova Lands');
  await expect(page.getByText('Step 1 of 9', { exact: false })).toHaveCount(0);
});

test('SAVE CHANGES writes back to the same deck after a HISTORY checkpoint', async ({ page }, info) => {
  const [deck] = await decks(page);
  await openFromTools(page);
  // change the deck: one more basic land, then Review & Save
  await page.getByRole('button', { name: /^Add one / }).first().click();
  await expect(page.getByText(`${total(deck.cards) + 1} / 100 CARDS`)).toBeVisible();
  await toReview(page);
  await expect(page.getByText('Step 9 of 9', { exact: false })).toBeVisible();
  await page.getByRole('button', { name: 'Save as new deck' }).scrollIntoViewIfNeeded();
  await expect(page.getByRole('button', { name: 'Save as new deck' })).toBeVisible();
  await page.screenshot({ path: `test-results/guided-reopen-review-${info.project.name}.png` });
  await page.getByRole('button', { name: 'Save changes to deck' }).click();
  await expect(page.locator('.forgemain')).toBeVisible();

  const after = await decks(page);
  expect(after).toHaveLength(1); // no second deck
  expect(after[0].id).toBe(deck.id);
  expect(after[0].name).toBe(deck.name);
  expect(total(after[0].cards)).toBe(total(deck.cards) + 1);
  // the commander stays in the list once, as it was saved
  expect(after[0].cards.filter((c) => c.name === 'Tatyova, Benthic Druid')).toHaveLength(1);
  const snaps = await page.evaluate((id) => JSON.parse(localStorage.getItem(`hub_deck_snapshots_${id}`) ?? '[]'), deck.id);
  const before = snaps.find((s: { label?: string }) => s.label === 'Before Guided edit');
  expect(before?.cards).toEqual(deck.cards);
  // the Guided draft is cleared, so the next + GUIDED starts fresh
  expect(await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('ch:guided_draft_')))).toEqual([]);
});

test('SAVE AS NEW leaves the saved deck alone', async ({ page }) => {
  const [deck] = await decks(page);
  await openFromTools(page);
  await page.getByRole('button', { name: /^Add one / }).first().click();
  await toReview(page);
  await page.getByRole('button', { name: 'Save as new deck' }).click();
  await expect(page.locator('.forgemain')).toBeVisible();
  const after = await decks(page);
  expect(after).toHaveLength(2);
  expect(after.find((d) => d.id === deck.id)).toEqual(deck);
});

test('picking another commander while building a saved deck asks first; saying no keeps the deck', async ({ page }) => {
  await openFromTools(page);
  page.once('dialog', (d) => void d.dismiss());
  await page.getByRole('navigation', { name: 'Guided build steps' }).getByRole('button', { name: /Commander/ }).click();
  await page.getByRole('button', { name: 'CHOOSE' }).first().click();
  await expect(page.getByTestId('guided-editing')).toContainText('Tatyova Lands');
  await toReview(page);
  await expect(page.getByRole('button', { name: 'Save changes to deck' })).toBeVisible();
});
