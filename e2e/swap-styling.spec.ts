import { expect, test } from '@playwright/test';
import { addSignet, fits, mockWorld, seed } from './mock';

test.beforeEach(async ({ page }) => {
  await mockWorld(page);
  await seed(page);
});

test('Swap window: dark neo-brutalist styling, clean composition, refined undo banner and responsive layout', async ({ page }, info) => {
  await addSignet(page);
  await page.locator('.ccard').first().click();
  await expect(page.locator('.vhero')).toBeVisible();

  // 1. Open swap dialog for Sol Ring
  await page.getByRole('button', { name: 'Swap Sol Ring', exact: true }).click();
  const note = page.getByRole('dialog', { name: 'Swap Sol Ring' });
  await expect(note).toBeVisible();

  // Verify modal fits within viewport
  await fits(page, ['.swapnote', '.swapnote .omatch', '.swapnote .owhy']);

  // Check background color of the swapnote modal (should be dark carbon, not white)
  const bg = await note.evaluate((el) => window.getComputedStyle(el).backgroundColor);
  // #0e0e12 or #141418 dark carbon
  expect(bg).toMatch(/rgb\((14,\s*14,\s*18|20,\s*20,\s*24)\)|rgba\((14,\s*14,\s*18|20,\s*20,\s*24)/);

  // Check suggestion item exists and has clean dark styling
  const pickItem = note.locator('.picks button', { hasText: 'Arcane Signet' }).first();
  await expect(pickItem).toBeVisible();

  // Each pick reads at a glance (Guillermo, Nov 15): EDHREC's lift and play rate as numbers, then one plain line of why,
  // nothing on a stark white badge
  await expect(pickItem.locator('.ostats .olift')).toHaveText(/(× lift|% synergy)$/);
  await expect(pickItem.locator('.ostats .oincl')).toHaveText('20% of decks');
  await expect(pickItem.locator('.owhy')).toBeVisible();
  // What it shares with the card in the slot (Guillermo, Dec 4): Sol Ring's one Tagger job lit as a chip, and one "why swap" phrase that says what the chips add up to.
  await expect(pickItem.locator('.omatch .mchip.on')).toHaveText('ramp');
  await expect(pickItem.locator('.omatch .mchip.off')).toHaveCount(0);
  await expect(pickItem.locator('.owhy .owhy-k')).toHaveText('why swap');
  // (the mock world has no mana value for Arcane Signet's EDHREC entry, so no MV chip here; unit tests cover it)
  await expect(pickItem.locator('.owhy-fact')).toHaveText('covers its job');
  // then at most two of the brain's reasons, from the same score that ordered the picks, deck needs included (lib/subs.ts
  // scoreStandIn): the mock deck has 3 ramp cards, under what the dial wants. Chips' facts aren't repeated in words.
  expect(await pickItem.locator('.owhy-brain').evaluate((el) => el.textContent!.split(' · ').length)).toBeLessThanOrEqual(2);
  await expect(pickItem.locator('.owhy-brain')).toContainText(/fills ramp \(deck has \d+, \w+ wants \d+–\d+\)/);
  await expect(pickItem.locator('.owhy')).not.toContainText(/Same job|Mana value/);
  // The dossier lists the slot card's own jobs, and lights the ones a hovered pick shares (mouse only)
  await expect(note.locator('.viewer .slotjobs .mchip')).toHaveText(['ramp']);
  if (info.project.name === 'desktop') {
    await pickItem.hover();
    await expect(note.locator('.viewer .slotjobs.vs .mchip.on')).toHaveText('ramp');
    await expect(note.locator('.viewer .slot-role-tag')).toHaveText('↔ Arcane Signet instead of Sol Ring');
    await page.mouse.move(0, 0);
  }
  // The dossier fills its column (an old 230px pin left an empty strip beside it)
  if (info.project.name !== 'phone') {
    const [v, b] = await Promise.all([note.locator('.viewer').boundingBox(), note.locator('.swapbody').boundingBox()]);
    expect(b!.x + b!.width - (v!.x + v!.width)).toBeLessThan(20);
  }
  for (const sel of ['.olift', '.owhy']) expect(await pickItem.locator(sel).evaluate((el) => getComputedStyle(el).backgroundColor)).not.toBe('rgb(255, 255, 255)');

  // Take screenshot of standard swap window
  await page.screenshot({
    path: `test-results/swapnote-dark-specimen-${info.project.name}.png`,
  });

  // 2. Perform the swap to Arcane Signet
  await pickItem.click();
  await expect(page.locator('.swapmark', { hasText: '↔ for Sol Ring' })).toBeVisible();

  // 3. Open swap modal on the swapped card to verify the elegant UNDO banner
  await page.getByRole('button', { name: 'Swap Arcane Signet (in place of Sol Ring)' }).click();
  const swappedNote = page.getByRole('dialog', { name: 'Swap Arcane Signet' });
  await expect(swappedNote).toBeVisible();

  const undoBtn = swappedNote.locator('.undo');
  await expect(undoBtn).toBeVisible();
  await expect(undoBtn).toContainText('↺ UNDO');
  await expect(undoBtn).toContainText('back to Sol Ring');

  // Verify undo button is NOT a jarring solid bright yellow block (rgb(255, 212, 0))
  const undoBg = await undoBtn.evaluate((el) => window.getComputedStyle(el).backgroundColor);
  expect(undoBg).not.toBe('rgb(255, 212, 0)');

  // Capture screenshot showing the elegant UNDO banner, left specimen, and right suggestions
  await page.screenshot({
    path: `test-results/swapnote-swapped-undo-${info.project.name}.png`,
  });

  // Verify Undo works
  await undoBtn.click();
  await expect(page.locator('.swapmark', { hasText: 'for Sol Ring' })).toHaveCount(0);
});
