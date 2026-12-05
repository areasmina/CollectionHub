import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { mockWorld, seed } from './mock';
// @ts-expect-error plain JS worker module
import worker, { SyncBox } from '../worker/sync.js';

/**
 * Card packages sync between devices (Dec 2026). They used to live in each browser's localStorage only; now they live
 * in the app's database and travel with the binders and decks. Packages saved before are moved in once, and the old
 * localStorage copy is left exactly as it was (the backup).
 */
const LEGACY = 'ch:card_packages:v1';
const OLD = [
  { id: '1733000000000-ab12', name: 'Dimir Ramp', cards: ['Arcane Signet', 'Mind Stone'], created: 1733000000000 },
  { id: '1732000000000-cd34', name: 'Removal (3)', cards: ['Counterspell', 'Swords to Plowshares', 'Beast Within'], created: 1732000000000 },
];
const oldJson = JSON.stringify(OLD);

/** What a device saved before this version: packages in localStorage only (set before the app starts). */
const withOldPackages = (page: Page) =>
  page.addInitScript(([k, v]) => {
    if (!localStorage.getItem(k)) localStorage.setItem(k, v);
  }, [LEGACY, oldJson] as const);

const dbPackages = (page: Page) =>
  page.evaluate(
    () =>
      new Promise<string[]>((ok) => {
        const q = indexedDB.open('collectionhub');
        q.onsuccess = () => {
          if (!q.result.objectStoreNames.contains('packages')) return ok([]);
          const g = q.result.transaction('packages').objectStore('packages').getAll();
          g.onsuccess = () => ok(g.result.map((p: { name: string }) => p.name).sort());
        };
      }),
  );

const openPackages = async (page: Page) => {
  await page.locator('.forgemain > .dstrip').getByRole('button', { name: 'TOOLS' }).click();
  await page.getByRole('dialog', { name: 'Deck tools' }).getByRole('button', { name: /^CARD PACKAGES/ }).click();
  const sheet = page.getByRole('dialog', { name: 'Card packages' });
  await expect(sheet).toBeVisible();
  return sheet;
};
const openDeck = async (page: Page) => {
  await page.evaluate(() => localStorage.setItem('ch:tab', 'decks'));
  await page.reload();
  await page.locator('.dcard').first().click();
};

test('packages saved before this version move into the database once; the old copy stays untouched', async ({ page }, info) => {
  await withOldPackages(page);
  await mockWorld(page);
  await seed(page);
  await openDeck(page);
  const sheet = await openPackages(page);
  await expect(sheet).toContainText('SAVED PACKAGES (2)');
  await expect(sheet.locator('li').first()).toContainText('Dimir Ramp'); // newest first, as before
  await expect(sheet.locator('li').nth(1)).toContainText('Removal (3)');
  await page.screenshot({ path: `test-results/packages-${info.project.name}.png` });
  expect(await dbPackages(page)).toEqual(['Dimir Ramp', 'Removal (3)']);
  expect(await page.evaluate((k) => localStorage.getItem(k), LEGACY)).toBe(oldJson); // the backup, byte for byte

  // Delete one and make a new one: a reload keeps that (the move does not run again and bring the old one back).
  await sheet.getByRole('button', { name: 'Delete Removal (3)' }).click();
  await sheet.getByPlaceholder(/New package name/).fill('Card Draw');
  await sheet.getByPlaceholder(/Card names/).fill('Rhystic Study, Phyrexian Arena');
  await sheet.getByRole('button', { name: 'SAVE PACKAGE' }).click();
  await expect(sheet).toContainText('SAVED PACKAGES (2)');
  await expect(sheet.locator('li').first()).toContainText('Card Draw');
  await page.reload();
  await expect.poll(() => dbPackages(page)).toEqual(['Card Draw', 'Dimir Ramp']);
  expect(await page.evaluate((k) => localStorage.getItem(k), LEGACY)).toBe(oldJson);

  // + ADD ALL still drops a package into the deck
  await page.locator('.dcard').first().click();
  const again = await openPackages(page);
  await again.locator('li', { hasText: 'Card Draw' }).getByRole('button', { name: '+ ADD ALL' }).click();
  await expect(page.locator('[role=status]').last()).toContainText(/Added 1 cards from "Card Draw"|Added 2 cards from "Card Draw"/);
});

// Two devices (browser contexts) syncing through the real Worker code in memory, as in e2e/sync.spec.ts.
function fakeCloud() {
  const boxes = new Map<string, SyncBox>();
  const storage = () => {
    const m = new Map<string, unknown>();
    const s: any = {
      get: async (k: string | string[]) => (Array.isArray(k) ? new Map(k.filter((x) => m.has(x)).map((x) => [x, m.get(x)])) : m.get(k)),
      put: async (k: any, v?: unknown) => (typeof k === 'string' ? m.set(k, v) : Object.entries(k).forEach(([a, b]) => m.set(a, b))),
      delete: async (k: string | string[]) => (Array.isArray(k) ? k : [k]).forEach((x) => m.delete(x)),
      deleteAll: async () => m.clear(),
      transaction: async (f: (tx: unknown) => Promise<void>) => f(s),
    };
    return s;
  };
  const env = { BOX: { idFromName: (n: string) => n, get: (n: string) => (boxes.has(n) || boxes.set(n, new SyncBox({ storage: storage() })), boxes.get(n)!) } };
  return async (ctx: BrowserContext) =>
    ctx.route(/collectionhub-sync\.areasmina\.workers\.dev/, async (route) => {
      const q = route.request();
      const body = q.postDataBuffer();
      const res: Response = await worker.fetch(new Request(q.url(), { method: q.method(), headers: q.headers(), body: body && q.method() !== 'GET' ? body : undefined }), env);
      await route.fulfill({ status: res.status, headers: Object.fromEntries(res.headers), body: Buffer.from(await res.arrayBuffer()) });
    });
}
const openSync = async (page: Page) => {
  await page.locator('.pillnav').getByRole('button', { name: /Sync light/i }).click();
  await expect(page.getByRole('dialog', { name: 'Dynamic Island Sync' }).or(page.getByRole('heading', { name: 'SYNC BETWEEN DEVICES' })).first()).toBeVisible();
};
const upToDate = (page: Page) => expect(page.locator('[aria-label="Dynamic Island Sync Settings"]')).toContainText(/Up to date/i, { timeout: 15_000 });

test('packages travel to a linked device, and a deletion there comes back', async ({ browser }, info) => {
  test.skip(info.project.name !== 'desktop', 'one size is enough for the sync flow');
  const cloud = fakeCloud();
  const [ca, cb] = [await browser.newContext({ viewport: { width: 1280, height: 900 } }), await browser.newContext({ viewport: { width: 400, height: 860 } })];
  await Promise.all([cloud(ca), cloud(cb)]);
  const a = await ca.newPage();
  const b = await cb.newPage();
  await withOldPackages(a); // device A: an existing install with packages in localStorage
  await mockWorld(a);
  await mockWorld(b);
  await seed(a);
  await expect.poll(() => dbPackages(a)).toEqual(['Dimir Ramp', 'Removal (3)']);

  await openSync(a);
  await a.getByRole('button', { name: 'TURN ON SYNC' }).click();
  const code = (await a.locator('[aria-label="Your sync code"] > :first-child').innerText()).replace(/-/g, '');
  await upToDate(a);

  // Device B links (empty device: it takes the cloud copy) and gets both packages.
  await b.goto('/#sync/' + code);
  await b.getByRole('button', { name: 'LINK THIS DEVICE' }).click();
  await expect.poll(() => dbPackages(b), { timeout: 15_000 }).toEqual(['Dimir Ramp', 'Removal (3)']);
  await openSync(b);
  await upToDate(b);

  // B deletes one package (the way the ✕ button does) and syncs; A gets the deletion.
  await b.evaluate(
    () =>
      new Promise<void>((ok) => {
        const q = indexedDB.open('collectionhub');
        q.onsuccess = () => {
          const tx = q.result.transaction('packages', 'readwrite');
          tx.objectStore('packages').delete('1732000000000-cd34');
          tx.oncomplete = () => (localStorage.setItem('ch:sync:dirty', String(Date.now())), ok());
        };
      }),
  );
  await b.getByRole('button', { name: /sync now/i }).first().click();
  await upToDate(b);
  await a.getByRole('button', { name: /sync now/i }).first().click();
  await expect.poll(() => dbPackages(a), { timeout: 15_000 }).toEqual(['Dimir Ramp']);
  // A's old localStorage copy is still the untouched backup, and the move does not bring the deleted one back
  expect(await a.evaluate((k) => localStorage.getItem(k), LEGACY)).toBe(oldJson);
  await a.reload();
  await expect.poll(() => dbPackages(a)).toEqual(['Dimir Ramp']);
  await ca.close();
  await cb.close();
});
