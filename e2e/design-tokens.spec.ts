import { expect, test } from '@playwright/test';
import { mockWorld, seed } from './mock';

// Design system (Dec 4, roadmap phase 2, step 1): one set of tokens in src/tokens.css. The three older spacing scales
// (--s*, --sp*, --mo-s*) are the same values by name, and the One Bar is drawn from the tokens, so later steps can move
// every screen onto them without a value drifting.
test.beforeEach(async ({ page }) => {
  await mockWorld(page);
  await seed(page);
});

test('one spacing scale, and the older names read from it', async ({ page }) => {
  const v = await page.evaluate(() => {
    const s = getComputedStyle(document.documentElement);
    const g = (n: string) => s.getPropertyValue(n).trim();
    return { g: Object.fromEntries(['--space-1', '--space-2', '--space-3', '--space-4', '--space-5', '--space-6', '--space-7', '--ctl-lg', '--ctl-sm', '--ctl-xs', '--r-ctl', '--r-panel'].map((n) => [n, g(n)])),
      old: [1, 2, 3, 4, 5, 6, 7].map((i) => [g(`--s${i}`), g(`--sp${i}`), g(`--mo-s${i}`), g(`--space-${i}`)]) };
  });
  expect(v.g).toEqual({ '--space-1': '4px', '--space-2': '8px', '--space-3': '12px', '--space-4': '16px', '--space-5': '24px', '--space-6': '32px', '--space-7': '48px',
    '--ctl-lg': '44px', '--ctl-sm': '32px', '--ctl-xs': '24px', '--r-ctl': '4px', '--r-panel': '6px' });
  for (const [s, sp, mo, space] of v.old) {
    expect(s).toBe(space);
    expect(sp).toBe(space);
    expect(mo).toBe(space);
  }
});

for (const tab of ['discover', 'collection', 'decks'] as const) {
  test(`${tab}: the One Bar is drawn from the tokens (52px bar, 44px buttons, 4px and 6px corners)`, async ({ page }) => {
    await page.evaluate((t) => localStorage.setItem('ch:tab', t), tab);
    await page.reload();
    const bar = page.locator('main .onebar').first();
    await expect(bar).toBeVisible();
    const m = await bar.evaluate((e) => {
      const f = e.querySelector('.ob-filter')!;
      const bs = getComputedStyle(e), fs = getComputedStyle(f);
      return { h: e.getBoundingClientRect().height, br: bs.borderTopLeftRadius, fh: f.getBoundingClientRect().height, fr: fs.borderTopLeftRadius, ff: fs.fontFamily, fz: fs.fontSize };
    });
    expect(m.h).toBe(52);
    expect(m.br).toBe('6px');
    expect(m.fh).toBe(44);
    expect(m.fr).toBe('4px');
    expect(m.ff).toMatch(/Space Mono/);
    expect(m.fz).toBe('11px');
  });
}

// Step 3 (Dec 4): one bar width. On every list screen the One Bar lines up with the screen head above it (the page
// gutter on both sides), and nothing draws a second box around it.
for (const tab of ['discover', 'collection', 'decks'] as const) {
  test(`${tab}: the One Bar spans the page like the head above it, with no box around it`, async ({ page }) => {
    await page.evaluate((t) => localStorage.setItem('ch:tab', t), tab);
    await page.reload();
    const bar = page.locator('main .onebar').first();
    await expect(bar).toBeVisible();
    const [b, h] = await Promise.all([bar.boundingBox(), page.locator('main .os-head').boundingBox()]);
    expect(Math.abs(b!.x - h!.x)).toBeLessThanOrEqual(1);
    expect(Math.abs(b!.x + b!.width - (h!.x + h!.width))).toBeLessThanOrEqual(1);
    const wrap = await bar.evaluate((e) => {
      const s = getComputedStyle(e.parentElement!);
      return { bg: s.backgroundColor, line: s.borderTopColor, w: parseFloat(s.borderTopWidth) };
    });
    expect(wrap.bg).toBe('rgba(0, 0, 0, 0)');
    if (wrap.w > 0) expect(wrap.line).toBe('rgba(0, 0, 0, 0)');
  });
}

// Step 4 (Dec 4): one button style on the commander page, the deck page and the Forge. Labels are Space Mono 700 (no
// Anton), control corners 4px, and the one filled primary is volt: BEST FOR MY CARDS is an outline, not red.
test('commander, deck and Forge buttons: Space Mono labels, 4px corners, BEST FOR MY CARDS is an outline', async ({ page }) => {
  await page.evaluate(() => localStorage.setItem('ch:tab', 'discover'));
  await page.reload();
  await page.locator('.cgrid.os-rows .ccard').first().click();
  const best = page.locator('.pillnav.actions-island .cmdtop > .bestfit');
  await expect(best).toBeVisible();
  const chip = await best.evaluate((e) => { const s = getComputedStyle(e, '::before'); return { bg: s.backgroundColor, bw: s.borderTopWidth, h: e.getBoundingClientRect().height }; });
  expect(chip.bg).toBe('rgba(0, 0, 0, 0)');
  expect(chip.bw).toBe('1px');
  expect(chip.h).toBe(44); // the tap box did not change
  const font = (sel: string) => page.locator(sel).first().evaluate((e) => { const s = getComputedStyle(e); return `${s.fontFamily}|${s.fontWeight}`; });
  for (const sel of ['main nav ol > li > button', '.dtools.tbar.onebar .ob-scope > button']) {
    const f = await font(sel);
    expect(f, sel).toMatch(/Space Mono/);
    expect(f, sel).not.toMatch(/Anton/);
    expect(f.split('|')[1], sel).toBe('700');
  }
  await page.getByRole('button', { name: /FORGE/ }).first().click();
  await expect(page.locator('.forge-island-wrap')).toBeVisible();
  expect(await page.locator('.forgetop .fleave').evaluate((e) => getComputedStyle(e).borderTopLeftRadius)).toBe('4px');
  const tools = page.locator(':is(.dstrip .dacts, .forge-analysis .os-an-tools) > .u-btn.ghost').first();
  if (await tools.isVisible()) {
    const t = await tools.evaluate((e) => { const s = getComputedStyle(e); return `${s.fontSize}|${s.borderTopLeftRadius}`; });
    expect(t).toBe('11px|4px');
  }
  const fold = page.locator('.fexp-btn').first();
  if (await fold.count()) expect(await fold.evaluate((e) => getComputedStyle(e).fontFamily)).toMatch(/Space Mono/);
});

// Step 5 (Dec 4): the Collection and My Decks action rows use the same button: 11px Space Mono 700 with the 0.04em
// track at every size, and every dark button has the One Bar's FLT fill and line (IMPORT stays volt).
for (const [tab, head] of [['collection', '.chead2.os-chero'], ['decks', '.dlist .decksbar.os-chero']] as const) {
  test(`${tab}: the action buttons share one style with the One Bar`, async ({ page }) => {
    await page.evaluate((t) => localStorage.setItem('ch:tab', t), tab);
    await page.reload();
    await page.locator(head).first().click();
    const acts = page.locator('.ctab-acts .slip-btn');
    await expect(acts.first()).toBeVisible();
    const flt = await page.locator('main .onebar .ob-filter').first().evaluate((e) => { const s = getComputedStyle(e); return `${s.backgroundColor}|${s.borderTopColor}`; });
    for (const b of await acts.all()) {
      const s = await b.evaluate((e) => { const c = getComputedStyle(e); return { cls: e.className, fs: c.fontSize, ls: c.letterSpacing, ff: c.fontFamily, fill: `${c.backgroundColor}|${c.borderTopColor}`, h: e.getBoundingClientRect().height }; });
      expect(s.ff).toMatch(/Space Mono/);
      expect(s.fs).toBe('11px');
      expect(s.ls).toBe('0.44px');
      expect(s.h).toBeGreaterThanOrEqual(44);
      if (!/import/.test(s.cls)) expect(s.fill, s.cls).toBe(flt);
    }
  });
}

// Step 6 (Dec 4): every layout gap on the spacing scale, one screen at a time. Discover first.
const SCALE = [0, 2, 4, 8, 12, 16, 24, 32, 48];
test('Discover: the head, title block and commander rows sit on the spacing scale', async ({ page }) => {
  await page.evaluate(() => localStorage.setItem('ch:tab', 'discover'));
  await page.reload();
  await expect(page.locator('main.disc li > button.ccard').first()).toBeVisible();
  const gaps = await page.evaluate(() => {
    const px = (sel: string, prop: string) => parseFloat(getComputedStyle(document.querySelector(sel)!).getPropertyValue(prop));
    return {
      headBelow: px('main.disc > .os-head', 'margin-bottom'),
      wordmarkBelow: px('main.disc > .os-head > .os-hd', 'padding-bottom'),
      kicker: px('main.disc > .os-head > .os-kick', 'column-gap'),
      titleAbove: px('main.disc .os-dhero > .os-dtw', 'padding-top'),
      titleBelow: px('main.disc .os-dhero > .os-dtw', 'padding-bottom'),
      row: px('main.disc li > button.ccard', 'column-gap'),
      rowText: px('main.disc button.ccard > .cinfo', 'row-gap'),
    };
  });
  for (const [k, v] of Object.entries(gaps)) expect(SCALE, `${k} = ${v}px`).toContain(v);
});

test('Collection: the head, title block and bar sit on the spacing scale', async ({ page }) => {
  await page.evaluate(() => localStorage.setItem('ch:tab', 'collection'));
  await page.reload();
  await page.locator('.chead2.os-chero').first().click();
  await expect(page.locator('main.coll .collbar .onebar')).toBeVisible();
  const gaps = await page.evaluate(() => {
    const px = (sel: string, prop: string) => parseFloat(getComputedStyle(document.querySelector(sel)!).getPropertyValue(prop));
    return {
      headBelow: px('main.coll > .os-head', 'margin-bottom'),
      wordmarkBelow: px('main.coll > .os-head > .os-hd', 'padding-bottom'),
      kicker: px('main.coll > .os-head > .os-kick', 'column-gap'),
      heroRows: px('main.coll > .chead2', 'row-gap'),
      titleAbove: px('main.coll .chead2 > .os-ctw', 'padding-top'),
      titleBelow: px('main.coll .chead2 > .os-ctw', 'padding-bottom'),
      chev: px('main.coll .os-ctw > .os-title-chev', 'margin-left'),
      barParts: px('main.coll .collbar', 'row-gap'),
      barBelow: px('main.coll .collbar > .onebar', 'margin-bottom'),
    };
  });
  for (const [k, v] of Object.entries(gaps)) expect(SCALE, `${k} = ${v}px`).toContain(v);
});

test('My Decks: the head, title block and deck tile text sit on the spacing scale', async ({ page }) => {
  await page.evaluate(() => localStorage.setItem('ch:tab', 'decks'));
  await page.reload();
  await page.locator('.dlist .decksbar.os-chero').first().click();
  await expect(page.locator('main.dlist .dcard').first()).toBeVisible();
  const gaps = await page.evaluate(() => {
    const px = (sel: string, prop: string) => parseFloat(getComputedStyle(document.querySelector(sel)!).getPropertyValue(prop));
    return {
      headBelow: px('main.dlist > .os-head', 'margin-bottom'),
      wordmarkBelow: px('main.dlist > .os-head > .os-hd', 'padding-bottom'),
      kicker: px('main.dlist > .os-head > .os-kick', 'column-gap'),
      titleAbove: px('main.dlist .decksbar > .os-ctw', 'padding-top'),
      titleBelow: px('main.dlist .decksbar > .os-ctw', 'padding-bottom'),
      chev: px('main.dlist .os-ctw > .os-title-chev', 'margin-left'),
      tileName: px('main.dlist .dcard > .cinfo > .cinfo-head', 'column-gap'),
      tileLines: px('main.dlist .dcard > .cinfo > .cinfo-more', 'row-gap'),
    };
  });
  for (const [k, v] of Object.entries(gaps)) expect(SCALE, `${k} = ${v}px`).toContain(v);
});

test('Forge: the deck head, ANALYSIS panel, SUGGESTIONS and tile pop-ups sit on the spacing scale', async ({ page }) => {
  await page.evaluate(() => localStorage.setItem('ch:tab', 'discover'));
  await page.reload();
  await page.locator('.cgrid.os-rows .ccard').first().click();
  await page.getByRole('button', { name: /FORGE/ }).first().click();
  await expect(page.locator('.forge-island-wrap')).toBeVisible();
  await expect(page.locator('html.forging main.dpage > section.vhero')).toBeVisible();
  const gaps = await page.evaluate(() => {
    const out: Record<string, number> = {};
    const px = (name: string, sel: string, props: string[]) => {
      const el = document.querySelector(sel);
      if (!el) return;
      const s = getComputedStyle(el);
      for (const p of props) out[`${name} ${p}`] = parseFloat(s.getPropertyValue(p));
    };
    px('deck head', 'main.dpage > section.vhero', ['padding-top', 'padding-right', 'padding-bottom', 'padding-left', 'row-gap']);
    px('analysis', '.forge-split section.fmeters', ['padding-top', 'padding-left', 'padding-bottom']);
    px('curve', 'section.fmeters > .fcurve', ['margin-top']);
    px('colours', 'section.fmeters > .fm-pips-sec', ['margin-top']);
    px('colour advice', 'section.fmeters .fm-pip-advice', ['margin-top']);
    px('speed bar', 'section.fmeters > .fm-velocity-bar', ['margin-top', 'margin-bottom']);
    px('build banner', 'section.fsugg > .just-build-banner', ['margin-bottom']);
    px('tile pop-up', '.vtile > .vpop', ['padding-top', 'padding-bottom']);
    px('fit line', '.vpop > .vfit-says', ['margin-bottom']);
    px('reason row', '.vpop ul.vreasons > li', ['padding-top', 'padding-bottom']);
    return out;
  });
  expect(Object.keys(gaps).length).toBeGreaterThan(10);
  for (const [k, v] of Object.entries(gaps)) expect(SCALE, `${k} = ${v}px`).toContain(v);
});

// Dec 5: the One Bar's insides on the scale, the same on every screen. FLT and DSP 8 at the sides and 8 between icon
// and words (were 10 and 6); the bar's parts 4 apart everywhere (phone Collection had 2). FLT never wider than before.
// Phones up to 380px keep their tighter sides (not checked here: the test phone is 412px wide).
for (const tab of ['discover', 'collection', 'decks'] as const) {
  test(`${tab}: inside the One Bar, FLT and DSP and the gaps sit on the spacing scale`, async ({ page }) => {
    await page.evaluate((t) => localStorage.setItem('ch:tab', t), tab);
    await page.reload();
    const bar = page.locator('main .onebar').first();
    await expect(bar).toBeVisible();
    const m = await bar.evaluate((e) => {
      const st = (sel: string) => getComputedStyle(e.querySelector(sel)!);
      const f = st('.ob-filter'), d = st('.ob-display');
      const fb = e.querySelector('.ob-filter')!;
      const kids = [...fb.children].filter((k) => (k as HTMLElement).offsetWidth || k.tagName === 'svg').map((k) => k.getBoundingClientRect().width);
      // what FLT would measure with the old 10px sides and 6px gap, from its own icon and label (no fixed px: fonts render a
      // fraction of a pixel differently on each machine)
      const old = kids.reduce((a, b) => a + b, 0) + 6 * (kids.length - 1) + 2 * 10 + parseFloat(f.borderLeftWidth) + parseFloat(f.borderRightWidth);
      return { parts: getComputedStyle(e).columnGap, fpad: [f.paddingLeft, f.paddingRight, f.columnGap], dpad: [d.paddingLeft, d.paddingRight, d.columnGap], fw: fb.getBoundingClientRect().width, old };
    });
    expect(m.parts).toBe('4px');
    expect(m.fpad).toEqual(['8px', '8px', '8px']);
    expect(m.dpad).toEqual(['8px', '8px', '8px']);
    expect(m.fw).toBeLessThan(m.old); // FLT got narrower, never wider
  });
}
