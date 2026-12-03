import { expect, test } from '@playwright/test';
import { cards, mockWorld, seed } from './mock';

// IMPORT sits beside + NEW DECK on My Decks; a pasted list becomes a saved deck; the Collection is left alone.
test('Decks: IMPORT DECK turns a pasted list into a deck and opens it', async ({ page }) => {
  await mockWorld(page);
  await seed(page);
  await page.evaluate(() => localStorage.setItem('ch:tab', 'decks'));
  await page.reload();

  // MY DECKS actions start collapsed by default; click header to expand
  await page.locator('.decksbar.os-chero').click();
  await expect(page.getByRole('button', { name: 'IMPORT', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: '+ NEW DECK', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'IMPORT', exact: true }).click();

  const pop = page.getByRole('dialog', { name: 'Import a deck' });
  await expect(pop).toBeVisible();
  await pop.getByLabel('Deck name').fill('Pasted deck');
  await pop.getByLabel('Deck list').fill(`1 ${cards[0].name}`);
  await pop.getByRole('button', { name: 'IMPORT', exact: true }).click();

  // Either it opened the deck straight away, or it reports what it left out and offers OPEN DECK.
  const open = pop.getByRole('button', { name: 'OPEN DECK' });
  if (await open.isVisible().catch(() => false)) await open.click();
  await expect(page.locator('.dhero h1')).toHaveAttribute('aria-label', 'Pasted deck');
});

test('Decks: DISPLAY changes the deck grid size (the one bar, Nov 28: SIZE moved into DISPLAY)', async ({ page }) => {
  await mockWorld(page);
  await seed(page);
  await page.evaluate(() => localStorage.setItem('ch:tab', 'decks'));
  await page.reload();
  const disp = page.getByRole('button', { name: /^Display:/ });
  await expect(disp).toBeVisible();
  const before = (await disp.textContent()) ?? '';
  const next = before.includes('SIZE L') ? 'S' : 'L';
  await disp.click();
  await page.getByRole('dialog', { name: 'Display' }).getByRole('group', { name: 'Deck size' }).getByRole('button', { name: next, exact: true }).click();
  await page.keyboard.press('Escape');
  await expect(disp).toHaveText(new RegExp(`SIZE ${next}`));
});
