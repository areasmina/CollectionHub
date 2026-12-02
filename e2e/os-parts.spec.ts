import { expect, test } from '@playwright/test';
import { fits, mockWorld, seed } from './mock';

// OVERRIDE // OS step 4 (Dec 2): the mockup's shared parts on every main screen. The screen head (OVERRIDE V2 with the
// BrandMark, binder // cards telemetry, numbered volt kicker), the 10-dot ownership matrix, and the One Bar drawn as
// FLT · QUERY · DSP in Space Mono.
test.beforeEach(async ({ page }) => {
  await mockWorld(page);
  await seed(page);
});

for (const [tab, kick] of [
  ['discover', /^01 \/\/ DISCOVER COMMANDERS/],
  ['collection', /^03 \/\/ ARCHIVE$/],
  ['decks', /^04 \/\/ GARAGE \[\d\d\]$/],
] as const) {
  test(`${tab}: OVERRIDE head, kicker and the FLT · DSP bar`, async ({ page }) => {
    await page.evaluate((t) => localStorage.setItem('ch:tab', t), tab);
    await page.reload();
    const head = page.locator('main .os-head');
    await expect(head).toBeVisible();
    await expect(head.locator('.os-wm')).toContainText('OVERRIDE');
    await expect(head.locator('.os-wm svg.brandmark2')).toBeVisible();
    await expect(head.locator('.os-tele')).toHaveText(/^[A-Z0-9 ]+ \/\/ [\d,]+$/);
    await expect(head.locator('.os-kick > .os-mono').first()).toHaveText(kick);
    expect(await head.locator('.os-wm').evaluate((e) => getComputedStyle(e).fontFamily)).toContain('Syne');

    const bar = page.locator('main .onebar').first();
    await expect(bar.locator('.ob-filter .flabel')).toHaveText('FLT');
    await expect(bar.locator('.ob-filter .flabel')).toBeVisible();
    await expect(bar.locator('.ob-display .ob-dsp')).toHaveText('DSP');
    expect(await bar.locator('.ob-filter').evaluate((e) => getComputedStyle(e).fontFamily)).toContain('Space Mono');
    await fits(page, ['main .os-head', 'main .onebar']);
  });
}

test('ownership meters are ten round dots: green when owned, all volt at 100%', async ({ page }) => {
  await page.evaluate(() => localStorage.setItem('ch:tab', 'discover'));
  await page.reload();
  const m = page.locator('.cgrid .u-meter').first();
  await expect(m).toBeVisible();
  await expect(m.locator('i')).toHaveCount(10);
  const dot = await m.locator('i').first().evaluate((e) => {
    const s = getComputedStyle(e);
    return { r: s.borderTopLeftRadius, w: parseFloat(s.width), h: parseFloat(s.height), t: s.transform };
  });
  expect(dot.r).toBe('50%');
  expect(dot.w).toBe(dot.h);
  expect(dot.t).toBe('none');
  // the seeded commander is fully owned: every dot is lit in signal volt
  await expect(m).toHaveClass(/full/);
  expect(await m.locator('i.on').first().evaluate((e) => getComputedStyle(e).backgroundColor)).toBe('rgb(255, 248, 36)');
});
