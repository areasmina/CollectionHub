import { expect, type Page } from '@playwright/test';

/** Small fake Scryfall / EDHREC world: a few cards, one commander, prices, an exchange rate. */
type C = { name: string; type: string; cmc: number; mana: string; text: string; ci: string[]; usd: string; rarity: string };
const list: C[] = [
  { name: 'Tatyova, Benthic Druid', type: 'Legendary Creature — Merfolk Druid', cmc: 5, mana: '{3}{G}{U}', text: 'Landfall — you gain 1 life and draw a card.', ci: ['G', 'U'], usd: '0.40', rarity: 'rare' },
  { name: 'Sol Ring', type: 'Artifact', cmc: 1, mana: '{1}', text: '{T}: Add {C}{C}.', ci: [], usd: '1.50', rarity: 'uncommon' },
  { name: 'Cultivate', type: 'Sorcery', cmc: 3, mana: '{2}{G}', text: 'Search your library for up to two basic land cards.', ci: ['G'], usd: '0.40', rarity: 'common' },
  { name: 'Rhystic Study', type: 'Enchantment', cmc: 3, mana: '{2}{U}', text: 'Whenever an opponent casts a spell, you may draw a card unless that player pays {1}.', ci: ['U'], usd: '38.00', rarity: 'rare' },
  { name: 'Counterspell', type: 'Instant', cmc: 2, mana: '{U}{U}', text: 'Counter target spell.', ci: ['U'], usd: '1.20', rarity: 'common' },
  { name: 'Lotus Cobra', type: 'Creature — Snake', cmc: 2, mana: '{1}{G}', text: 'Landfall — add one mana of any color.', ci: ['G'], usd: '6.50', rarity: 'mythic' },
  { name: 'Forest', type: 'Basic Land — Forest', cmc: 0, mana: '', text: '({T}: Add {G}.)', ci: [], usd: '0.10', rarity: 'common' },
  { name: 'Island', type: 'Basic Land — Island', cmc: 0, mana: '', text: '({T}: Add {U}.)', ci: [], usd: '0.10', rarity: 'common' },
];
export const cards = list.map((c, i) => ({ ...c, id: `${(i + 1).toString(16).padStart(8, '0')}-1111-2222-3333-${String(i).padStart(12, '0')}` }));
const byName = new Map(cards.map((c) => [c.name.toLowerCase(), c]));
const sc = (c: (typeof cards)[number]) => ({
  object: 'card', id: c.id, name: c.name, type_line: c.type, oracle_text: c.text, color_identity: c.ci, mana_cost: c.mana, cmc: c.cmc, rarity: c.rarity, set: 'tst', collector_number: '1',
  image_uris: { small: `https://cards.scryfall.io/small/front/0/0/${c.id}.jpg` }, prices: { usd: c.usd, usd_foil: (Number(c.usd) * 2).toFixed(2) }, legalities: { commander: 'legal' },
  // One card in the fake world transforms, so the flip control has something to turn over. Everything else about it
  // (name, text, price, count) stays on the front, exactly as Scryfall serves a double-faced card.
  ...(c.name === 'Lotus Cobra'
    ? {
        layout: 'transform',
        card_faces: [
          { object: 'card_face', name: c.name, type_line: c.type, oracle_text: c.text, mana_cost: c.mana, image_uris: { small: `https://cards.scryfall.io/small/front/0/0/${c.id}.jpg` } },
          { object: 'card_face', name: 'Lotus Cobra, Unfurled', type_line: 'Creature — Snake Avatar', oracle_text: 'Landfall — add two mana of any one color.', mana_cost: '', image_uris: { small: `https://cards.scryfall.io/small/back/0/0/${c.id}.jpg` } },
        ],
      }
    : {}),
});
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkqGcAAAIEAQAhVzR2AAAAAElFTkSuQmCC', 'base64');

/** The fake EDHREC commander page (deck count can be changed, e.g. to fake a filtered page). */
export const edhJson = (numDecks: number) => ({ container: { json_dict: { card: { id: cards[0].id, color_identity: ['G', 'U'], num_decks: numDecks }, cardlists: [{ header: 'Top Cards', cardviews: cards.slice(1, 6).map((c) => ({ name: c.name, id: c.id, num_decks: 1000, potential_decks: 4000, synergy: 0.2 })) }, { header: 'Mana Artifacts', cardviews: [{ name: 'Arcane Signet', id: 'aaaaaaaa-1111-2222-3333-000000000099', num_decks: 800, potential_decks: 4000, synergy: 0.1 }] }] } }, panels: { taglinks: [{ slug: 'landfall', value: 'Landfall', count: 2100 }, { slug: 'ramp', value: 'Ramp', count: 900 }, ...['Lands Matter', 'Tokens', 'Card Draw', 'Counters', 'Control', 'Midrange', 'Elementals', 'Big Mana'].map((v, i) => ({ slug: v.toLowerCase().replace(/ /g, '-'), value: v, count: 800 - i * 60 }))] } });

export async function mockWorld(page: Page) {
  await page.route(/cards\.scryfall\.io|svgs\.scryfall\.io/, (r) => r.fulfill({ body: PNG, contentType: 'image/png' }));
  await page.route(/frankfurter/, (r) => r.fulfill({ json: { rates: { CAD: 1.38 }, date: '2026-10-12' } }));
  await page.route(/api\.scryfall\.com/, async (r) => {
    const u = new URL(r.request().url());
    if (u.pathname === '/cards/collection') {
      const ids = JSON.parse(r.request().postData() ?? '{}').identifiers ?? [];
      return r.fulfill({ json: { data: ids.map((i: any) => (i.id ? cards.find((c) => c.id === i.id) : byName.get((i.name ?? '').toLowerCase()))).filter(Boolean).map(sc), not_found: [] } });
    }
    if (u.pathname === '/sets') return r.fulfill({ json: { data: [{ code: 'tst', name: 'Test Set', released_at: '2024-01-01', set_type: 'core', digital: false, card_count: 280 }] } });
    const names = [...(u.searchParams.get('q') ?? '').matchAll(/!"([^"]+)"/g)].map((m) => m[1].toLowerCase());
    return r.fulfill({ json: { data: names.map((n) => byName.get(n)).filter(Boolean).map(sc), has_more: false } });
  });
  const deck = { cards: { Creatures: [['Lotus Cobra', 1]], Artifacts: [['Sol Ring', 1]], Sorceries: [['Cultivate', 1]], Enchantments: [['Rhystic Study', 1]], Instants: [['Counterspell', 1]], Lands: [['Forest', 10], ['Island', 10]] } };
  const json = edhJson(4321);
  await page.route(/json\.edhrec\.com/, (r) => {
    const u = r.request().url();
    if (u.includes('/top/salt')) return u.includes('salt--') ? r.fulfill({ status: 404, body: '' }) : r.fulfill({ json: { cardviews: [{ name: 'Rhystic Study', salt: 2.7 }] } });
    return r.fulfill({ json: u.includes('average-decks') ? { ...json, deck } : json });
  });
}

/** A binder with every mock card (some foil) and one saved deck. */
export async function seed(page: Page) {
  await page.goto('/');
  await page.waitForSelector('.pillnav', { state: 'attached' });
  await page.evaluate(async (cs) => {
    const db: IDBDatabase = await new Promise((ok, no) => {
      const q = indexedDB.open('collectionhub');
      q.onsuccess = () => ok(q.result);
      q.onerror = no;
    });
    const tx = db.transaction(['entries', 'decks', 'cards'], 'readwrite');
    cs.forEach((c, i) => {
      tx.objectStore('cards').put({ id: c.id, name: c.name, key: c.name.toLowerCase(), type: c.type, text: c.text, ci: c.ci, img: `https://cards.scryfall.io/small/front/0/0/${c.id}.jpg`, back: c.name === 'Lotus Cobra' ? `https://cards.scryfall.io/small/back/0/0/${c.id}.jpg` : undefined, usd: c.usd, usdFoil: c.usd, mana: c.mana, cmc: c.cmc, rarity: c.rarity, legal: true, pv: 4, at: Date.now() });
      tx.objectStore('entries').put({ profile: 1, cardId: c.id, name: c.name, qty: (i % 4) + 1, set: 'tst', cn: String(i), foil: i === 3 });
    });
    tx.objectStore('decks').put({ profile: 1, name: 'Tatyova Lands', commander: cs[0].name, cards: cs.map((c) => ({ name: c.name, qty: c.type.startsWith('Basic') ? 20 : 1 })), updated: Date.now() });
    await new Promise((ok) => (tx.oncomplete = ok));
  }, cards);
  // Reload, and wait until the new page has started for real: on its first render the app writes the tab it opened on
  // to localStorage ('ch:tab'). Tests set ch:tab next and reload again; done before that first write, the app's own
  // 'discover' can land on top of the test's choice and the second reload opens the wrong page. That fits the CI-only
  // failures where a binder's cards or a deck "never appeared" (Nov 22); not reproduced here, so it is the likely
  // cause, not a proven one. Clearing the key first makes its return the signal.
  await page.evaluate(() => localStorage.removeItem('ch:tab'));
  await page.reload();
  await page.waitForFunction(() => localStorage.getItem('ch:tab') !== null);
}


/** Every element matching these selectors sits within the screen width (the page hides sideways scroll, so a too-wide
 *  element would be cut off rather than scroll: check edges, not scrollWidth). */
export async function fits(page: Page, selectors: string[]) {
  const vw = page.viewportSize()!.width;
  for (const sel of selectors) {
    const boxes = await page.locator(sel).evaluateAll((els) => els.map((e) => { const r = e.getBoundingClientRect(); return [r.left, r.right, r.width]; }));
    if (!boxes.length) throw new Error(`nothing matches ${sel}`);
    for (const [l, r, w] of boxes) if (w > 0 && (l < -2 || r > vw + 2)) throw new Error(`${sel} spills off the screen (${Math.round(l)}–${Math.round(r)}px on a ${vw}px screen)`);
  }
}

/** One more owned card (Arcane Signet) so Sol Ring has a swap to offer. */
export const addSignet = async (page: Page) => {
  await page.evaluate(async () => {
    const db: IDBDatabase = await new Promise((ok) => (indexedDB.open('collectionhub').onsuccess = (e: any) => ok(e.target.result)));
    const tx = db.transaction(['cards', 'entries'], 'readwrite');
    const id = 'aaaaaaaa-1111-2222-3333-000000000099';
    tx.objectStore('cards').put({ id, name: 'Arcane Signet', key: 'arcane signet', type: 'Artifact', text: '', ci: [], cmc: 2, rarity: 'uncommon', legal: true, pv: 3, at: Date.now() });
    tx.objectStore('entries').put({ profile: 1, cardId: id, name: 'Arcane Signet', qty: 1 });
    await new Promise((ok) => (tx.oncomplete = ok));
  });
  await page.reload();
};

/** Opens the one tool bar's ⋮ options (power, budget, sort, show, view, size). */
export const opts = async (page: Page, scope = '') => {
  const sheet = page.locator('.ob-sheet').filter({ has: page.locator('.fs-body') });
  if (!(await sheet.count())) await page.locator(`${scope} .onebar .ob-filter`.trim()).first().click();
  await sheet.first().waitFor();
  return sheet.first();
};
/** THE ONE BAR (Nov 28): opens DISPLAY (view, size, sort, group) and returns its sheet. */
export const display = async (page: Page, scope = '') => {
  if (!(await page.getByRole('dialog', { name: 'Display' }).count())) await page.locator(`${scope} .onebar .ob-display`.trim()).first().click();
  const d = page.getByRole('dialog', { name: 'Display' });
  await d.waitFor();
  return d;
};

/** Closes whichever one-bar sheet is open (its ✕), and waits for it to go. */
export const closeOpts = async (page: Page) => {
  // The commander page reloads EDHREC's deck after a theme or gear pick and the FILTER sheet comes back with it, so a
  // close that lands on the sheet being replaced is tried again on the one that took its place.
  await expect(async () => {
    const x = page.locator('.ob-sheet .ob-grab .close');
    if (await x.count()) await x.first().click({ timeout: 2000 });
    else await page.keyboard.press('Escape');
    await page.locator('.ob-sheet').first().waitFor({ state: 'detached', timeout: 1500 });
  }).toPass({ timeout: 15000 });
};

/** Opens Collection's import pop-up (IMPORT on the appraisal slip; it opens by itself on an empty binder) and returns it. */
export const openImport = async (page: Page) => {
  const toggle = page.locator('.coll .chead2.os-chero').first();
  await toggle.waitFor();
  if ((await toggle.getAttribute('aria-expanded')) === 'false') await toggle.click();
  const pop = page.locator('.importbox-pop');
  await page.locator('.slip-btn.import').waitFor();
  if (!(await pop.isVisible())) await page.locator('.slip-btn.import').click();
  await pop.waitFor();
  return pop;
};

/**
 * The stats: on Collection they live on the ANALYTICS tab (Guillermo, Nov 15, so cards open first); on My Decks on the
 * STATS tab (Nov 19, the same two faces). Either way, this puts them on screen.
 */
export const showStats = async (page: Page) => {
  const toggle = page.locator('.coll .chead2.os-chero, .dlist .decksbar.os-chero').first();
  await toggle.waitFor();
  if ((await toggle.getAttribute('aria-expanded')) === 'false') await toggle.click();
  const tab = page.locator('.coll .ctab', { hasText: 'ANALYTICS' }).or(page.locator('.dlist .ctab', { hasText: 'STATS' }));
  await expect(tab.first()).toBeVisible();
  if ((await tab.first().getAttribute('aria-selected')) !== 'true') await tab.first().click();
  await page.locator('.stats > .stat').first().waitFor();
};

/** Wait until the page has stopped growing or shrinking (card pictures and brain data land after the first paint).
 *  A measurement taken mid-layout is not a design fault, and a shrink under a reader's scroll position fires a scroll
 *  event of its own, which closes menus and brings the island back: settle first, then measure. */
export const settled = async (page: Page, tries = 40) => {
  let last = -1;
  for (let i = 0; i < tries; i++) {
    const h = await page.evaluate(() => document.documentElement.scrollHeight);
    if (h === last) return;
    last = h;
    await page.waitForTimeout(120);
  }
};

/** Wait until one element has stopped moving (the phone cube scrolls smoothly between its faces). */
export const steady = async (page: Page, sel: string, tries = 40) => {
  let last = '';
  for (let i = 0; i < tries; i++) {
    const now = await page.locator(sel).first().evaluate((e) => { const r = e.getBoundingClientRect(); return `${Math.round(r.left)}:${Math.round(r.top)}:${Math.round(r.width)}`; });
    if (now === last) return;
    last = now;
    await page.waitForTimeout(120);
  }
};

/** Phones show the deck as a cube of faces (CARDS · ANALYSIS · TO BUY). Move to one and wait until it has really
 *  arrived: an open card menu would swallow the tap, and the slide between faces takes a moment. */
export const toFace = async (page: Page, tab: string, sel: string) => {
  await page.keyboard.press('Escape');
  await page.locator('.cardmenu').waitFor({ state: 'detached' }).catch(() => {});
  await page.getByRole('tab', { name: tab }).click();
  await page.locator(sel).first().waitFor({ state: 'visible' });
  // the cube slides sideways: wait until the face has actually arrived on screen, not just until it stopped moving
  // (a face that has not started moving yet is perfectly steady, off to the side)
  await expect
    .poll(
      () =>
        page.locator(sel).first().evaluate((e) => {
          const r = e.getBoundingClientRect();
          return r.left > -2 && r.right < innerWidth + 2;
        }),
      { timeout: 15000 },
    )
    .toBe(true);
  await steady(page, sel);
};

/** A saved deck's TOOLS button (Dec 5): at the top of the open ANALYSIS panel on tablets and desktops, on the deck strip
 *  on phones and when ANALYSIS is folded. There is only ever one; this finds it wherever it sits. */
export const deckTools = (page: Page) => page.locator('.forgemain :is(.dstrip > .dacts, .forge-analysis .os-an-tools)').getByRole('button', { name: 'TOOLS', exact: true });
