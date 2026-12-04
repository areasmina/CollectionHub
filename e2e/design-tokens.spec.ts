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
