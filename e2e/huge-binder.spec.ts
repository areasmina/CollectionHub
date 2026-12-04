import { expect, test, type Page } from '@playwright/test';
import { mockWorld } from './mock';

/**
 * Faster big Collection (Dec 2): past 400 cards the grid draws only the rows near the screen and two empty spacers
 * stand in for the rest (src/features/collection/rowWindow.ts). These checks prove nothing you can see changed: the page
 * is just as tall, every card sits in its row in name order wherever you scroll, the screen is never left empty, the
 * last card shows with its picture, and search and SHOW MORE still work.
 */
const N = 1000;
const name = (i: number) => `Huge Binder Card ${String(i).padStart(4, '0')}`;

async function hugeBinder(page: Page) {
  await mockWorld(page);
  await page.goto('/');
  await page.waitForSelector('.pillnav', { state: 'attached' });
  await page.evaluate(async (N) => {
    const db: IDBDatabase = await new Promise((ok) => (indexedDB.open('collectionhub').onsuccess = (e: any) => ok(e.target.result)));
    const tx = db.transaction(['entries', 'cards'], 'readwrite');
    for (let i = 0; i < N; i++) {
      const id = `${i.toString(16).padStart(8, '0')}-aaaa-4bbb-8ccc-${String(i).padStart(12, '0')}`;
      const name = `Huge Binder Card ${String(i).padStart(4, '0')}`;
      tx.objectStore('cards').put({ id, name, key: name.toLowerCase(), type: 'Instant', text: '', ci: ['U'], set: 'tst', cn: String(i), img: `https://cards.scryfall.io/small/front/0/0/${id}.jpg`, usd: '1.50', usdFoil: '3.00', mana: '{U}', cmc: 1, rarity: 'common', legal: true, pv: 4, at: Date.now() });
      tx.objectStore('entries').put({ profile: 1, cardId: id, name, qty: 1, set: 'tst', cn: String(i) });
    }
    await new Promise((ok) => (tx.oncomplete = ok));
    localStorage.setItem('ch:tab', 'collection');
  }, N);
  await page.reload();
  await expect(page.locator('.cgrid2 > .ctile').first()).toBeVisible();
  const more = page.locator('button.more');
  while (await more.count()) await more.click();
}

/** Where the grid is now: card size, columns, and each drawn card's index (from its name) and row. */
const layout = (page: Page) =>
  page.locator('.cgrid2').evaluate((ul) => {
    const tiles = [...ul.querySelectorAll(':scope > .ctile')] as HTMLElement[];
    const ulTop = ul.getBoundingClientRect().top;
    const y0 = tiles[0].getBoundingClientRect().top;
    let cols = 1;
    while (cols < tiles.length && Math.abs(tiles[cols].getBoundingClientRect().top - y0) < 1) cols++;
    const gap = parseFloat(getComputedStyle(ul).rowGap) || 0;
    const tileH = tiles[0].getBoundingClientRect().height;
    const pad = parseFloat(getComputedStyle(ul).paddingTop) || 0;
    return {
      cols,
      rowH: tileH + gap,
      gap,
      tileH,
      inner: ul.getBoundingClientRect().height - pad - (parseFloat(getComputedStyle(ul).paddingBottom) || 0),
      drawn: tiles.map((t) => ({ i: Number(t.querySelector('.tname')!.textContent!.match(/\d+$/)![0]), y: t.getBoundingClientRect().top - ulTop - pad })),
    };
  });

test('Huge binder: only the cards near the screen are drawn, yet the page and every card are where they were', async ({ page }, info) => {
  test.setTimeout(90_000);
  await hugeBinder(page);
  await expect(page.locator('button.more')).toHaveCount(0);
  // back at the top: far fewer than 1,000 cards are drawn, and the first ones are cards 0, 1, 2… in order
  await page.evaluate(() => scrollTo(0, 0));
  await expect.poll(async () => (await layout(page)).drawn.slice(0, 5).map((d) => d.i)).toEqual([0, 1, 2, 3, 4]);
  const L = await layout(page);
  expect(L.drawn.length).toBeLessThan(N / 2);
  await expect(page.locator('.cgrid2 > li[data-spacer]')).toHaveCount(1); // the one below the drawn cards
  // the grid is exactly as tall as 1,000 cards drawn: rows × row height, less the gap after the last row
  const rows = Math.ceil(N / L.cols);
  expect(Math.abs(L.inner - (rows * L.rowH - L.gap))).toBeLessThan(2);

  // scroll through the whole grid: at every stop each drawn card sits in the row its place in the list puts it in,
  // and the middle of the screen always shows a card (never an empty gap)
  const ulTop = await page.locator('.cgrid2').evaluate((ul) => ul.getBoundingClientRect().top + scrollY);
  const end = ulTop + L.inner;
  for (const at of [0.25, 0.5, 0.75, 1]) {
    await page.evaluate((y) => scrollTo(0, y - innerHeight / 2), ulTop + (end - ulTop) * at);
    await expect
      .poll(async () => {
        const now = await layout(page);
        const wrong = now.drawn.filter((d) => Math.abs(d.y - Math.floor(d.i / now.cols) * now.rowH) > 1.5);
        // a card (not an empty spacer) is drawn across the middle of the screen
        const seen = await page.locator('.cgrid2 > .ctile').evaluateAll((els) => els.some((t) => { const r = t.getBoundingClientRect(); return r.top <= innerHeight / 2 + 40 && r.bottom >= innerHeight / 2 - 40; }));
        return { wrong: wrong.length, drawn: now.drawn.length, seen };
      }, { message: `scrolled ${at * 100}% down` })
      .toEqual({ wrong: 0, drawn: expect.any(Number), seen: true });
  }
  // at the bottom: the last card is drawn, with its picture
  const last = page.locator('.cgrid2 > .ctile', { hasText: name(N - 1) });
  await last.scrollIntoViewIfNeeded();
  await expect(last.locator('img')).toBeVisible();
  await expect.poll(() => last.locator('img').evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0)).toBe(true);
  await page.screenshot({ path: `test-results/huge-binder-end-${info.project.name}.png` });
  // back to the top: card 0 is drawn again, where it was
  await page.evaluate(() => scrollTo(0, 0));
  await expect(page.locator('.cgrid2 > .ctile').first().locator('.tname')).toHaveText(name(0));
});

test('Huge binder: search finds a card from the far end, and clearing it brings the whole grid back', async ({ page }) => {
  test.setTimeout(90_000);
  await hugeBinder(page);
  const L = await layout(page);
  const search = page.getByLabel('Search cards by name or rules text');
  // scrolled halfway down, search for the very last card: it shows, alone, at the top of the grid
  await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight / 2));
  await search.fill(name(N - 1));
  await expect(page.locator('.cgrid2 > .ctile')).toHaveCount(1);
  await expect(page.locator('.cgrid2 > li[data-spacer]')).toHaveCount(0);
  await expect(page.locator('.cgrid2 > .ctile .tname')).toHaveText(name(N - 1));
  // cleared: the grid is whole again, just as tall as before (SHOW MORE starts over at the first cards)
  await search.fill('');
  const more = page.locator('button.more');
  while (await more.count()) await more.click();
  await expect.poll(async () => (await layout(page)).inner).toBeCloseTo(L.inner, 0);
});

test('A list of up to 400 cards is drawn whole, exactly as before', async ({ page }) => {
  await hugeBinder(page);
  // narrow the 1,000 cards down to about 120 with a search: every match is drawn, with no spacers
  await page.getByLabel('Search cards by name or rules text').fill('Huge Binder Card 03');
  const tiles = page.locator('.cgrid2 > .ctile');
  // the search has been applied once its first match (0003: the search also finds "03" inside a number) leads the grid;
  // the number of cards drawn can't tell, it was already small
  await expect(tiles.first().locator('.tname')).toHaveText(name(3));
  const more = page.locator('button.more');
  while (await more.count()) await more.click();
  const n = await tiles.count();
  expect(n).toBeGreaterThanOrEqual(100);
  expect(n).toBeLessThanOrEqual(400);
  await expect(page.locator('.cgrid2 > li[data-spacer]')).toHaveCount(0);
  // every match is there, from the first to the last
  await expect(tiles.locator('.tname', { hasText: /0300$/ })).toHaveCount(1);
  await expect(tiles.locator('.tname', { hasText: /0399$/ })).toHaveCount(1);
});

/** The LIST view's rows as drawn: each row's index (from its name), its top and its bottom, in px from the list's top. */
const listRows = (page: Page) =>
  page.locator('.crows').evaluate((ul) => {
    const top = ul.getBoundingClientRect().top;
    const kids = [...ul.children] as HTMLElement[];
    return {
      height: ul.getBoundingClientRect().height,
      spacers: kids.filter((k) => k.hasAttribute('data-spacer')).map((k) => k.getBoundingClientRect().height),
      rows: kids
        .filter((k) => k.classList.contains('crow'))
        .map((r) => ({ i: Number(r.querySelector('.cn b')!.textContent!.match(/\d+$/)![0]), top: r.getBoundingClientRect().top - top, bottom: r.getBoundingClientRect().bottom - top })),
    };
  });

test('Huge binder, LIST view: only the rows near the screen are drawn, in order, with no gaps, from the first to the last', async ({ page }, info) => {
  test.setTimeout(120_000);
  await hugeBinder(page);
  // every seventh card is in an active deck: its row gets the "in 1 deck" mark, so rows are not all the same height
  await page.evaluate(async (N) => {
    const db: IDBDatabase = await new Promise((ok) => (indexedDB.open('collectionhub').onsuccess = (e: any) => ok(e.target.result)));
    const tx = db.transaction(['decks'], 'readwrite');
    const cards = Array.from({ length: Math.ceil(N / 7) }, (_, k) => ({ name: `Huge Binder Card ${String(k * 7).padStart(4, '0')}`, qty: 1 }));
    tx.objectStore('decks').put({ profile: 1, name: 'Huge Deck', commander: cards[0].name, cards, updated: Date.now() });
    await new Promise((ok) => (tx.oncomplete = ok));
  }, N);
  await page.reload();
  await expect(page.locator('.cgrid2 .inuse').first()).toBeAttached();
  const more = page.locator('button.more');
  while (await more.count()) await more.click();
  await page.locator('.ob-display').first().click();
  await page.getByRole('group', { name: 'View' }).getByRole('button', { name: /LIST/ }).click();
  await page.keyboard.press('Escape');
  await expect(page.locator('.crows > .crow').first()).toBeVisible();
  await page.evaluate(() => scrollTo(0, 0));

  // at the top: far fewer than 1,000 rows, starting with row 0, and one spacer below them
  await expect.poll(async () => (await listRows(page)).rows.slice(0, 3).map((r) => r.i)).toEqual([0, 1, 2]);
  const first = await listRows(page);
  expect(first.rows.length).toBeLessThan(N / 2);
  expect(first.spacers.length).toBe(1);

  // scrolled through the whole list: at every stop the drawn rows are consecutive cards, each starting where the one
  // above it ends (the spacer above ends where the first drawn row starts), and a row crosses the middle of the screen
  const listTop = await page.locator('.crows').evaluate((ul) => ul.getBoundingClientRect().top + scrollY);
  for (const at of [0.2, 0.45, 0.7, 0.95]) {
    const h = (await listRows(page)).height;
    await page.evaluate((y) => scrollTo(0, y - innerHeight / 2), listTop + h * at);
    await expect
      .poll(async () => {
        const L = await listRows(page);
        const before = L.spacers.length && L.rows[0].i > 0 ? L.spacers[0] : 0;
        const order = L.rows.every((r, k) => k === 0 || r.i === L.rows[k - 1].i + 1);
        const joined = L.rows.every((r, k) => Math.abs(r.top - (k === 0 ? before : L.rows[k - 1].bottom)) < 1.5);
        const mid = await page.evaluate(() => [...document.querySelectorAll('.crows > .crow')].some((r) => { const b = r.getBoundingClientRect(); return b.top <= innerHeight / 2 && b.bottom >= innerHeight / 2; }));
        return { order, joined, mid };
      }, { message: `scrolled ${at * 100}% down` })
      .toEqual({ order: true, joined: true, mid: true });
  }
  // the very end: the last card's row, with its "in 1 deck" mark where it has one
  await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
  await expect(page.locator('.crows > .crow', { hasText: name(N - 1) })).toBeVisible();
  await expect(page.locator('.crows > .crow', { hasText: name(994) }).locator('.inuse')).toHaveText(/in 1 deck/);
  await page.screenshot({ path: `test-results/huge-binder-list-end-${info.project.name}.png` });
  // back to the top: row 0 again, right under the column heads
  await page.evaluate(() => scrollTo(0, 0));
  await expect(page.locator('.crows > .crow').first().locator('.cn b')).toHaveText(name(0));
  // search still finds a card from the far end, alone and with no spacers
  await page.getByLabel('Search cards by name or rules text').fill(name(N - 1));
  await expect(page.locator('.crows > .crow')).toHaveCount(1);
  await expect(page.locator('.crows > li[data-spacer]')).toHaveCount(0);
});
