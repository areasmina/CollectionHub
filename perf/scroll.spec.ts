import { expect, test, type Page } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { mockWorld } from '../e2e/mock';
import { fillForSpeed } from './fill';

/**
 * Big Collection, part 2 (Dec 4): with every card showing, how smooth is scrolling, and how long does LIST take?
 * Same test binder as speed.spec.ts (10,000 rows). Results: printed, and written to test-results/scroll-<project>.json.
 *
 * Scroll: the page is scrolled down the grid at a steady 2,000 px a second for 6 seconds (a quick flick, held), and every
 * frame the browser paints is timed. A frame longer than 50 ms is a visible hitch; "blank" counts the frames where the
 * middle of the screen showed an empty spacer (cards not drawn yet).
 */
const more = (page: Page) => page.locator('button.more');
async function showAll(page: Page) {
  while (await more(page).isVisible()) {
    const before = (await more(page).textContent()) ?? '';
    await more(page).click();
    await expect.poll(async () => ((await more(page).count()) ? await more(page).textContent() : ''), { timeout: 120_000, intervals: [50] }).not.toBe(before);
  }
}

/** Scroll at `speed` px/s for `ms`, timing frames. Runs in the page. */
const scrollRun = (page: Page, speed: number, ms: number) =>
  page.evaluate(
    ({ speed, ms }) =>
      new Promise<{ frames: number; avg: number; worst: number; over50: number; blank: number; longTasks: number; longTaskMs: number }>((ok) => {
        const lt: number[] = [];
        const po = new PerformanceObserver((l) => l.getEntries().forEach((e) => lt.push(e.duration)));
        try {
          po.observe({ type: 'longtask', buffered: false });
        } catch {
          /* not supported */
        }
        const gaps: number[] = [];
        let blank = 0;
        const t0 = performance.now();
        let last = t0;
        const y0 = scrollY;
        const step = (now: number) => {
          gaps.push(now - last);
          last = now;
          scrollTo(0, y0 + ((now - t0) / 1000) * speed);
          // blank: the middle of the screen shows an empty spacer (the cards there are not drawn yet)
          const mid = innerHeight / 2;
          const gap = [...document.querySelectorAll('[data-spacer]')].some((el) => {
            const r = el.getBoundingClientRect();
            return r.top <= mid && r.bottom >= mid;
          });
          if (gap) blank++;
          if (now - t0 < ms) requestAnimationFrame(step);
          else {
            po.disconnect();
            const g = gaps.slice(1);
            ok({
              frames: g.length,
              avg: Math.round((g.reduce((a, b) => a + b, 0) / g.length) * 10) / 10,
              worst: Math.round(Math.max(...g)),
              over50: g.filter((x) => x > 50).length,
              blank,
              longTasks: lt.length,
              longTaskMs: Math.round(lt.reduce((a, b) => a + b, 0)),
            });
          }
        };
        requestAnimationFrame((n) => ((last = n), requestAnimationFrame(step)));
      }),
    { speed, ms },
  );

test('big collection: scrolling and the list view', async ({ page, context }, info) => {
  test.setTimeout(900_000);
  await mockWorld(page);
  await fillForSpeed(page);
  await page.evaluate(() => localStorage.setItem('ch:tab', 'collection'));
  await page.reload();
  await expect(page.locator('.cgrid2 > .ctile').first()).toBeVisible();
  await showAll(page); // at full speed: this part is measured by speed.spec.ts
  const cdp = await context.newCDPSession(page);
  if (info.project.name === 'phone') await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  const r: Record<string, unknown> = {};
  await cdp.send('Performance.enable');
  // the browser's own timers over a run: script, style and layout work, in ms
  const work = async () => {
    const m = new Map((await cdp.send('Performance.getMetrics')).metrics.map((x) => [x.name, x.value]));
    return { script: m.get('ScriptDuration') ?? 0, style: m.get('RecalcStyleDuration') ?? 0, layout: m.get('LayoutDuration') ?? 0 };
  };
  const timed = async <T,>(run: () => Promise<T>) => {
    const a = await work();
    const out = await run();
    const b = await work();
    const ms = (k: 'script' | 'style' | 'layout') => Math.round((b[k] - a[k]) * 1000);
    return { ...out, scriptMs: ms('script'), styleMs: ms('style'), layoutMs: ms('layout') };
  };

  // grid: scroll from the top
  await page.evaluate(() => scrollTo(0, 0));
  await page.waitForTimeout(500);
  r['Grid: scroll 6 s at 2,000 px/s'] = await timed(() => scrollRun(page, 2000, 6000));
  console.log('  Grid scroll:', JSON.stringify(r['Grid: scroll 6 s at 2,000 px/s']));
  r['Grid: cards drawn'] = await page.locator('.cgrid2 > .ctile').count();

  // list: switch with every card showing
  await page.evaluate(() => scrollTo(0, 0));
  const t = Date.now();
  await page.locator('.ob-display').first().click();
  await page.getByRole('group', { name: 'View' }).getByRole('button', { name: /LIST/ }).click();
  await expect(page.locator('.crows > .crow').first()).toBeVisible();
  await page.evaluate(() => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok))));
  r['List: switch to LIST with every card showing (s)'] = Math.round((Date.now() - t) / 100) / 10;
  console.log(`  Switch to LIST: ${r['List: switch to LIST with every card showing (s)']} s`);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(500);
  r['List: rows drawn'] = await page.locator('.crows > .crow').count();
  r['List: scroll 6 s at 2,000 px/s'] = await timed(() => scrollRun(page, 2000, 6000));
  console.log('  List scroll:', JSON.stringify(r['List: scroll 6 s at 2,000 px/s']));
  const heap = await page.evaluate(() => (performance as any).memory?.usedJSHeapSize ?? 0);
  r['Memory in use (MB)'] = Math.round(heap / 1e6);
  console.log(`  Memory in use: ${r['Memory in use (MB)']} MB`);
  mkdirSync('test-results', { recursive: true });
  writeFileSync(`test-results/scroll-${info.project.name}.json`, JSON.stringify(r, null, 2));
});
