import { expect, test, type Page } from '@playwright/test';
import { mockWorld, seed } from './mock';

/**
 * The Forge tools added on Dec 3 (Quick-Add in the deck search, CONSIDERING / maybeboard, bulk select with custom
 * categories, the clickable mana curve, KEYBINDS, DECK SETTINGS, CARD PACKAGES, OPTIMIZE BASICS, CLONE DECK), checked
 * as they work today on the seeded deck "Tatyova Lands" (commander Tatyova; Sol Ring, Cultivate, Rhystic Study,
 * Counterspell, Lotus Cobra, 20 Forests, 20 Islands; every card also in the binder).
 */
type DeckRow = { id: number; name: string; inactive?: boolean; alloc?: string; cards: { name: string; qty: number; foil?: boolean; category?: string }[]; maybeboard?: { name: string; qty: number }[] };

/** The saved decks, read straight from the app's database (IndexedDB). */
const decks = (page: Page) =>
  page.evaluate(
    () =>
      new Promise<DeckRow[]>((ok, no) => {
        const q = indexedDB.open('collectionhub');
        q.onerror = no;
        q.onsuccess = () => {
          const r = q.result.transaction('decks').objectStore('decks').getAll();
          r.onsuccess = () => ok(r.result as DeckRow[]);
          r.onerror = no;
        };
      }),
  );
const deck = async (page: Page) => (await decks(page))[0];
const qtyOf = (d: DeckRow, name: string) => d.cards.find((c) => c.name === name)?.qty ?? 0;

/** Take a card out of the seeded deck before the page opens it (so there is something to add back). */
const withoutCard = (page: Page, name: string) =>
  page.evaluate(
    (n) =>
      new Promise<void>((ok, no) => {
        const q = indexedDB.open('collectionhub');
        q.onerror = no;
        q.onsuccess = () => {
          const tx = q.result.transaction('decks', 'readwrite');
          const st = tx.objectStore('decks');
          const r = st.getAll();
          r.onsuccess = () => {
            const d = r.result[0];
            st.put({ ...d, cards: d.cards.filter((c: { name: string }) => c.name !== n) });
          };
          tx.oncomplete = () => ok();
          tx.onerror = no;
        };
      }),
    name,
  );

async function openDeck(page: Page, remove?: string) {
  if (remove) await withoutCard(page, remove);
  await page.evaluate(() => localStorage.setItem('ch:tab', 'decks'));
  await page.reload();
  await page.locator('.dcard').first().click();
  await expect(page.locator('ul.zgrid').first()).toBeVisible();
}
const toast = (page: Page) => page.locator('.toast');
const search = (page: Page) => page.locator('.dpage .lists .onebar').first().getByRole('searchbox', { name: 'Search this deck' });
async function tool(page: Page, name: string) {
  await page.locator('.forgemain > .dstrip').getByRole('button', { name: 'TOOLS' }).click();
  const sheet = page.getByRole('dialog', { name: 'Deck tools' });
  await sheet.getByRole('button', { name: new RegExp(`^${name}`) }).click();
  await expect(sheet).toHaveCount(0);
}

test.beforeEach(async ({ page }) => {
  await mockWorld(page);
  await seed(page);
});

test('Quick-Add: typing in the deck search lists binder cards with + ADD or IN DECK; a pick adds it and clears the search', async ({ page }, info) => {
  await openDeck(page, 'Counterspell');
  const pop = page.getByRole('listbox', { name: 'Quick add from binder' });
  await search(page).click();
  await search(page).fill('c');
  await expect(pop).toHaveCount(0); // one letter is not enough
  await search(page).fill('counter');
  await expect(pop.getByRole('option')).toHaveCount(1);
  await expect(pop.getByRole('option').first()).toContainText('Counterspell');
  await expect(pop.getByRole('option').first()).toContainText('+ ADD');
  await page.screenshot({ path: `test-results/forge-tools-quickadd-${info.project.name}.png` });
  await search(page).fill('sol ring');
  await expect(pop.getByRole('option').first()).toContainText('IN DECK');
  await search(page).fill('counter');
  await pop.getByRole('option').first().getByRole('button').click();
  await expect(toast(page)).toContainText('Added Counterspell');
  await expect(search(page)).toHaveValue('');
  await expect(pop).toHaveCount(0);
  await expect.poll(async () => qtyOf(await deck(page), 'Counterspell')).toBe(1);
});

test("Quick-Add: Ctrl+' puts the cursor in the deck search from anywhere on the page", async ({ page }, info) => {
  test.skip(info.project.name === 'phone', 'keyboard check: computers');
  await openDeck(page);
  await page.locator('body').click({ position: { x: 5, y: 5 } });
  await expect(search(page)).not.toBeFocused();
  await page.keyboard.press("Control+'");
  await expect(search(page)).toBeFocused();
});

test('CONSIDERING: stash cards outside the 100, move one into the deck, take one away; it is saved with the deck', async ({ page }, info) => {
  await openDeck(page, 'Counterspell');
  const before = await deck(page);
  const zone = page.locator('details.os-maybeboard');
  await zone.scrollIntoViewIfNeeded();
  await expect(zone.locator('summary')).toContainText('CONSIDERING (0)');
  await zone.locator('summary').click();
  const input = zone.getByRole('textbox', { name: 'Add card to considering list' });
  for (const name of ['Counterspell', 'Mana Crypt', 'counterspell']) {
    await input.fill(name);
    await zone.getByRole('button', { name: '+ STASH' }).click();
  }
  await expect(zone.locator('summary')).toContainText('CONSIDERING (2)'); // the same card twice is kept once
  await expect(zone.locator('.os-mb-name')).toHaveText(['Counterspell', 'Mana Crypt']);
  await expect(toast(page)).toContainText('Stashed Mana Crypt in Considering');
  let now = await deck(page);
  expect(now.cards).toEqual(before.cards); // the deck itself is untouched
  expect(now.maybeboard).toEqual([{ name: 'Counterspell', qty: 1 }, { name: 'Mana Crypt', qty: 1 }]);
  await page.screenshot({ path: `test-results/forge-tools-considering-${info.project.name}.png` });

  // + DECK moves it into the deck
  await zone.locator('li', { hasText: 'Counterspell' }).getByRole('button', { name: '+ DECK' }).click();
  await expect(toast(page)).toContainText('Added Counterspell');
  await expect(zone.locator('.os-mb-name')).toHaveText(['Mana Crypt']);
  // ✕ takes it off the list
  await zone.getByRole('button', { name: 'Remove Mana Crypt from considering' }).click();
  await expect(zone.locator('summary')).toContainText('CONSIDERING (0)');
  now = await deck(page);
  expect(qtyOf(now, 'Counterspell')).toBe(1);
  expect(now.maybeboard).toEqual([]);
});

test('Bulk select: Ctrl+A picks every card but the commander; SET CATEGORY, TOGGLE FOIL, → CONSIDERING and REMOVE (with UNDO); Esc lets go', async ({ page }, info) => {
  test.skip(info.project.name === 'phone', 'Ctrl+A is the only way in, a keyboard check: computers');
  await openDeck(page);
  const bulk = page.getByRole('region', { name: 'Bulk card actions' });
  await expect(bulk).toHaveCount(0);
  await page.keyboard.press('Control+a');
  await expect(bulk).toContainText('7 SELECTED');
  await page.screenshot({ path: `test-results/forge-tools-bulk-${info.project.name}.png` });
  await page.keyboard.press('Escape');
  await expect(bulk).toHaveCount(0);

  // SET CATEGORY asks for a name and stores it on each picked card
  await page.keyboard.press('Control+a');
  page.once('dialog', (d) => void d.accept('Wincon'));
  await bulk.getByRole('button', { name: 'SET CATEGORY' }).click();
  await expect(toast(page)).toContainText('Tagged 7 cards as "Wincon"');
  await expect(bulk).toHaveCount(0);
  let d = await deck(page);
  expect(d.cards.filter((c) => c.name !== 'Tatyova, Benthic Druid').every((c) => c.category === 'Wincon')).toBe(true);
  expect(d.cards.find((c) => c.name === 'Tatyova, Benthic Druid')?.category).toBeUndefined();

  // TOGGLE FOIL flips each picked card
  await page.keyboard.press('Control+a');
  await bulk.getByRole('button', { name: 'TOGGLE FOIL' }).click();
  await expect(toast(page)).toContainText('Toggled foil on 7 cards');
  d = await deck(page);
  expect(d.cards.filter((c) => c.foil).map((c) => c.name).sort()).toEqual(['Counterspell', 'Cultivate', 'Forest', 'Island', 'Lotus Cobra', 'Rhystic Study', 'Sol Ring']);
  await toast(page).getByRole('button', { name: 'UNDO' }).click();
  await expect.poll(async () => (await deck(page)).cards.some((c) => c.foil)).toBe(false);

  // REMOVE takes them out; UNDO brings them back
  await page.keyboard.press('Control+a');
  await bulk.getByRole('button', { name: 'REMOVE' }).click();
  await expect(toast(page)).toContainText('Removed 7 cards');
  await expect.poll(async () => (await deck(page)).cards.map((c) => c.name)).toEqual(['Tatyova, Benthic Druid']);
  await toast(page).getByRole('button', { name: 'UNDO' }).click();
  await expect.poll(async () => (await deck(page)).cards.length).toBe(8);

  // → CONSIDERING moves them to the maybeboard
  await page.keyboard.press('Control+a');
  await bulk.getByRole('button', { name: '→ CONSIDERING' }).click();
  await expect(toast(page)).toContainText('Moved 7 cards to Considering');
  d = await deck(page);
  expect(d.cards.map((c) => c.name)).toEqual(['Tatyova, Benthic Druid']);
  expect(d.maybeboard).toHaveLength(7);
  await expect(page.locator('details.os-maybeboard summary')).toContainText('CONSIDERING (7)');
});

test('Ctrl+A in a text box still selects the text, not the cards', async ({ page }, info) => {
  test.skip(info.project.name === 'phone', 'keyboard check: computers');
  await openDeck(page);
  await search(page).fill('sol');
  await search(page).press('Control+a');
  await expect(page.getByRole('region', { name: 'Bulk card actions' })).toHaveCount(0);
});

test('A custom category is its own group when the deck is grouped by ROLE', async ({ page }, info) => {
  test.skip(info.project.name === 'phone', 'Ctrl+A is the only way to set one: computers');
  await openDeck(page);
  await page.keyboard.press('Control+a');
  page.once('dialog', (d) => void d.accept('Wincon'));
  await page.getByRole('region', { name: 'Bulk card actions' }).getByRole('button', { name: 'SET CATEGORY' }).click();
  await expect(toast(page)).toContainText('Tagged 7 cards');
  await page.locator('.dpage .lists .onebar').first().getByRole('button', { name: /^Display:/ }).click();
  const display = page.getByRole('dialog', { name: 'Display' });
  await display.getByRole('group', { name: 'Group' }).getByRole('button', { name: 'ROLE' }).click();
  await page.keyboard.press('Escape');
  const group = page.locator('.dpage .lists details.cat', { has: page.locator('summary', { hasText: 'Wincon' }) });
  await expect(group).toBeVisible();
  for (const n of ['Sol Ring', 'Cultivate', 'Rhystic Study', 'Counterspell', 'Lotus Cobra']) await expect(group).toContainText(n);
  // lands stay under Lands
  await expect(page.locator('.dpage .lists details.cat', { has: page.locator('summary', { hasText: 'Lands' }) })).toContainText('Forest');
});

test('Mana curve: a bar in the expanded Forge analysis filters the deck to that mana value; again clears it', async ({ page }, info) => {
  // phones hide the Forge's curve (forge.css: html.forging .fcurve { display: none } under the phone width), so the
  // filter has no way in there yet
  test.skip(info.project.name === 'phone', 'no curve on the phone Forge');
  await openDeck(page);
  const meters = page.getByRole('region', { name: 'Forge analysis' });
  if (await meters.getByRole('button', { name: 'Expand analysis' }).isVisible()) await meters.getByRole('button', { name: 'Expand analysis' }).click();
  const bar3 = meters.locator('.fcurve > span').nth(3);
  await bar3.click();
  await expect(bar3).toHaveClass(/is-mv-on/);
  const names = page.locator('.dpage .lists details.cat li');
  await expect(names).toHaveCount(2);
  await expect(page.locator('.dpage .lists')).toContainText('Cultivate');
  await expect(page.locator('.dpage .lists')).toContainText('Rhystic Study');
  await page.screenshot({ path: `test-results/forge-tools-curve-${info.project.name}.png` });
  await bar3.click();
  await expect(bar3).not.toHaveClass(/is-mv-on/);
  await expect(names).toHaveCount(7);
});

test('KEYBINDS: from TOOLS, and ? opens it on a computer; Esc or ✕ closes it', async ({ page }, info) => {
  await openDeck(page);
  await tool(page, 'KEYBINDS');
  const kb = page.getByRole('dialog', { name: 'Keyboard shortcuts' });
  await expect(kb).toBeVisible();
  await expect(kb.locator('kbd')).toHaveText(["Ctrl + '", 'Ctrl + Z', '?', 'Esc', 'Right-Click']);
  await page.screenshot({ path: `test-results/forge-tools-keybinds-${info.project.name}.png` });
  await kb.getByRole('button', { name: 'Close keybinds' }).click();
  await expect(kb).toHaveCount(0);
  if (info.project.name === 'phone') return;
  await page.keyboard.press('?');
  await expect(kb).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(kb).toHaveCount(0);
  // typing a ? in the search does not open it
  await search(page).fill('?');
  await expect(kb).toHaveCount(0);
});

test('DECK SETTINGS: rename, mark theorycrafted and reserve copies; DELETE asks first and only then deletes', async ({ page }, info) => {
  await openDeck(page);
  await tool(page, 'DECK SETTINGS');
  const box = page.getByRole('dialog', { name: 'Deck settings' });
  await expect(box.getByRole('textbox')).toHaveValue('Tatyova Lands');
  await page.screenshot({ path: `test-results/forge-tools-settings-${info.project.name}.png` });
  await box.getByRole('textbox').fill('  Tatyova Test  ');
  await box.getByRole('checkbox', { name: /THEORYCRAFTED/ }).check();
  await box.getByRole('checkbox', { name: /RESERVE PHYSICAL COPIES/ }).check();
  await box.getByRole('button', { name: 'SAVE CHANGES' }).click();
  await expect(box).toHaveCount(0);
  await expect(toast(page)).toContainText('Deck settings saved');
  await expect.poll(async () => {
    const d = await deck(page);
    return [d.name, d.inactive, d.alloc];
  }).toEqual(['Tatyova Test', true, 'reserved']);

  // an empty name keeps the old one
  await tool(page, 'DECK SETTINGS');
  await box.getByRole('textbox').fill('   ');
  await box.getByRole('button', { name: 'SAVE CHANGES' }).click();
  await expect.poll(async () => (await deck(page)).name).toBe('Tatyova Test');

  // DELETE: saying no keeps the deck; yes deletes it and goes back to the list
  await tool(page, 'DECK SETTINGS');
  page.once('dialog', (d) => void d.dismiss());
  await box.getByRole('button', { name: 'DELETE DECK' }).click();
  await expect(box).toBeVisible();
  expect(await decks(page)).toHaveLength(1);
  page.once('dialog', (d) => {
    expect(d.message()).toContain('Delete "Tatyova Test"?');
    void d.accept();
  });
  await box.getByRole('button', { name: 'DELETE DECK' }).click();
  await expect.poll(async () => (await decks(page)).length).toBe(0);
  await expect(page.locator('.dpage.dlist')).toBeVisible(); // back on My Decks
  await expect(page.locator('.dcard')).toHaveCount(0);
});

test('CARD PACKAGES: save a list, add it to a deck (only the cards it lacks, with UNDO), save a group from the deck, delete', async ({ page }, info) => {
  await openDeck(page, 'Counterspell');
  await tool(page, 'CARD PACKAGES');
  const box = page.getByRole('dialog', { name: 'Card packages' });
  await expect(box).toContainText('SAVED PACKAGES (0)');
  await box.getByPlaceholder(/New package name/).fill('Blue tricks');
  await box.getByPlaceholder(/Card names/).fill('Counterspell, Sol Ring\nCounterspell');
  await box.getByRole('button', { name: 'SAVE PACKAGE' }).click();
  await expect(box).toContainText('SAVED PACKAGES (1)');
  await expect(box.locator('li', { hasText: 'Blue tricks' })).toContainText('2 cards');
  await page.screenshot({ path: `test-results/forge-tools-packages-${info.project.name}.png` });
  await box.locator('li', { hasText: 'Blue tricks' }).getByRole('button', { name: '+ ADD ALL' }).click();
  await expect(box).toHaveCount(0);
  await expect(toast(page)).toContainText('Added 1 cards from "Blue tricks"');
  await expect.poll(async () => qtyOf(await deck(page), 'Counterspell')).toBe(1);
  await expect.poll(async () => qtyOf(await deck(page), 'Sol Ring')).toBe(1); // already there: not doubled
  await toast(page).getByRole('button', { name: 'UNDO' }).click();
  await expect.poll(async () => qtyOf(await deck(page), 'Counterspell')).toBe(0);

  // again after adding: nothing to add
  await tool(page, 'CARD PACKAGES');
  await box.locator('li', { hasText: 'Blue tricks' }).getByRole('button', { name: '+ ADD ALL' }).click();
  await expect(toast(page)).toContainText('Added 1 cards');
  await tool(page, 'CARD PACKAGES');
  await box.locator('li', { hasText: 'Blue tricks' }).getByRole('button', { name: '+ ADD ALL' }).click();
  await expect(toast(page)).toContainText('All cards in "Blue tricks" are already in this deck');

  // a group of the deck with 2+ cards can be saved as a package; packages live in the app's database (they sync, #192)
  await tool(page, 'CARD PACKAGES');
  const save = box.getByRole('button', { name: /^\+ SAVE / }).first();
  await expect(save).toBeVisible();
  await save.click();
  await expect(box).toContainText('SAVED PACKAGES (2)');
  const stored = () =>
    page.evaluate(
      () =>
        new Promise<number>((ok) => {
          const q = indexedDB.open('collectionhub');
          q.onsuccess = () => {
            const c = q.result.transaction('packages').objectStore('packages').count();
            c.onsuccess = () => ok(c.result);
          };
        }),
    );
  await expect.poll(stored).toBe(2);
  await box.getByRole('button', { name: 'Delete Blue tricks' }).click();
  await expect(box).toContainText('SAVED PACKAGES (1)');
  await expect.poll(stored).toBe(1);
});

test('OPTIMIZE BASICS: re-splits the 40 basics by the deck’s pips (G 3 : U 4 → 17 Forests, 23 Islands); UNDO puts them back', async ({ page }) => {
  await openDeck(page);
  await tool(page, 'OPTIMIZE BASICS');
  await expect(toast(page)).toContainText('Basics optimized: 23× Island · 17× Forest');
  await expect.poll(async () => {
    const d = await deck(page);
    return [qtyOf(d, 'Forest'), qtyOf(d, 'Island'), d.cards.length];
  }).toEqual([17, 23, 8]);
  await toast(page).getByRole('button', { name: 'UNDO' }).click();
  await expect.poll(async () => {
    const d = await deck(page);
    return [qtyOf(d, 'Forest'), qtyOf(d, 'Island')];
  }).toEqual([20, 20]);
});

test('CLONE DECK: makes an independent copy and opens it', async ({ page }) => {
  await openDeck(page);
  await tool(page, 'CLONE DECK');
  await expect(toast(page)).toContainText('Cloned as "Tatyova Lands (Copy)"');
  await expect.poll(async () => (await decks(page)).map((d) => d.name).sort()).toEqual(['Tatyova Lands', 'Tatyova Lands (Copy)']);
  const [a, b] = await decks(page);
  expect(b.id).not.toBe(a.id);
  expect(b.cards).toEqual(a.cards);
  await expect(page.locator('.dpage')).toContainText('Tatyova Lands (Copy)');
});
