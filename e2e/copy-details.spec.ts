import { expect, test, type Page } from '@playwright/test';
import { mockWorld, seed } from './mock';

/**
 * A card's details travel with it: moving a copy to another binder, or deleting a binder (its cards go to Unassigned
 * Cards), keeps the copy's condition, language and etched finish, and never merges it into a copy that differs in
 * those (lib/copykey). Runs at phone, tablet and desktop.
 */
const COUNTERSPELL = '00000005-1111-2222-3333-000000000004';

/** Binder 1 "My Cards" holds an etched, Lightly Played, Japanese Counterspell; Unassigned Cards already holds a plain
 *  Near Mint English one of the same printing. */
async function setUp(page: Page) {
  await page.evaluate(async (id) => {
    localStorage.setItem('ch:profile', '1');
    localStorage.setItem('ch:tab', 'collection');
    const db: IDBDatabase = await new Promise((ok) => (indexedDB.open('collectionhub').onsuccess = (e: any) => ok(e.target.result)));
    const tx = db.transaction(['profiles', 'entries'], 'readwrite');
    tx.objectStore('profiles').put({ id: 1, name: 'My Cards' });
    tx.objectStore('profiles').put({ id: 2, name: 'Trade Box' });
    const store = tx.objectStore('entries');
    store.getAll().onsuccess = (e: any) => {
      for (const r of e.target.result) if (r.cardId === id) store.delete(r.id);
      store.put({ profile: 1, cardId: id, name: 'Counterspell', qty: 1, set: 'tst', cn: '4', foil: true, finish: 'etched', condition: 'lightly_played', lang: 'ja' });
      store.put({ profile: 0, cardId: id, name: 'Counterspell', qty: 2, set: 'tst', cn: '4', condition: 'near_mint', lang: 'en' });
    };
    await new Promise((ok) => (tx.oncomplete = ok));
  }, COUNTERSPELL);
  await page.reload();
}

const counterspells = (page: Page) =>
  page.evaluate(async (id) => {
    const db: IDBDatabase = await new Promise((ok) => (indexedDB.open('collectionhub').onsuccess = (e: any) => ok(e.target.result)));
    const all = await new Promise<any[]>((ok) => (db.transaction('entries').objectStore('entries').getAll().onsuccess = (e: any) => ok(e.target.result)));
    return all
      .filter((e) => e.cardId === id)
      .map((e) => `${e.profile} ${e.finish ?? (e.foil ? 'foil' : 'normal')} ${e.condition} ${e.lang} x${e.qty}`)
      .sort();
  }, COUNTERSPELL);

test.beforeEach(async ({ page }) => {
  await mockWorld(page);
  await seed(page);
  await setUp(page);
});

test('Card menu MOVE TO BINDER keeps the copy’s condition, language and etched finish', async ({ page }) => {
  const tile = page.locator('.ctile', { hasText: 'Counterspell' }).first();
  await expect(tile).toBeVisible();
  await tile.click({ button: 'right' });
  const menu = page.locator('.cardmenu');
  await menu.getByRole('button', { name: /MOVE TO BINDER/ }).click();
  await menu.getByRole('button', { name: /Unassigned Cards/ }).click();
  await expect.poll(() => counterspells(page)).toEqual(['0 etched lightly_played ja x1', '0 normal near_mint en x2']);
});

test('DELETE THIS BINDER releases its cards to Unassigned Cards with their details', async ({ page }) => {
  page.on('dialog', (d) => d.accept());
  await expect(page.locator('.cgrid2 > .ctile').first()).toBeVisible();
  await page.locator('.coll .chead2.os-chero').first().click();
  await page.getByRole('button', { name: /BINDERS/i }).first().click();
  await page.getByRole('menu', { name: 'Binders' }).getByRole('menuitem', { name: 'DELETE THIS BINDER' }).click();
  await expect.poll(() => counterspells(page)).toEqual(['0 etched lightly_played ja x1', '0 normal near_mint en x2']);
});
