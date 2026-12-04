import { expect, test, type Page } from '@playwright/test';
import { mockWorld, seed } from './mock';

/**
 * 44px tap targets on phones (audit roadmap, phase 3). Every button, tab, select and section header on the main screens
 * is at least 44px tall, and icon buttons are at least 44px wide. Text links inside sentences, and inputs that sit inside
 * a taller labelled box, are not buttons and are left out.
 */
const small = (page: Page) =>
  page.evaluate(() => {
    const vis = (e: Element) => {
      const r = e.getBoundingClientRect();
      const s = getComputedStyle(e);
      return r.width > 0 && r.height > 0 && s.pointerEvents !== 'none' && (e as HTMLElement).checkVisibility({ visibilityProperty: true, contentVisibilityAuto: true });
    };
    const out: string[] = [];
      // an invisible ::after can widen the tap area without growing the control on screen (os-13): count it, but
      // only where a tap on its edges really lands on the control (not clipped or covered)
      const hit = (el: Element) => {
        const a = getComputedStyle(el, '::after');
        if (a.content === 'none' || a.position !== 'absolute') return el.getBoundingClientRect();
        el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
        const r = el.getBoundingClientRect();
        const w = Math.max(r.width, parseFloat(a.width) || 0), h = Math.max(r.height, parseFloat(a.height) || 0);
        const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
        const pts = [[cx, cy - h / 2 + 1], [cx, cy + h / 2 - 1], [cx - w / 2 + 1, cy], [cx + w / 2 - 1, cy]];
        const lands = pts.every(([x, y]) => { const t = document.elementFromPoint(x, y); return !!t && (t === el || el.contains(t)); });
        return lands ? { width: w, height: h } : r;
      };
    for (const e of document.querySelectorAll('button, summary, select, [role=button], [role=radio], [role=tab]')) {
      if (!vis(e) || e.closest('.pillnav, .island, [hidden]')) continue; // the island is phase 4
      // the jump rail is a slim strip by design: its tap area is widened by a ::before, checked separately below
      if (e.closest('.jrail')) continue;
      // tablet / desktop: the theme badges on a My Decks tile stay small buttons (mouse); on phones they are plain labels
      if (e.matches('.themebadge, .tagbadge')) continue;
      // a control inside a taller tappable box (label.sbox, a card tile) counts by that box
      const box = (e.matches('select, input') ? e.closest('label') : null) ?? e;
      const r = hit(box);
      // a slim control whose tap area is an invisible ::after at least 44px tall (the My Decks % row, Dec 4) counts by it
      const after = getComputedStyle(e, '::after');
      if (after.content !== 'none' && after.position === 'absolute' && parseFloat(after.height) >= 43.5 && r.width >= 43.5) continue;
      if (r.height < 43.5 || r.width < 43.5) out.push(`${e.tagName.toLowerCase()}.${(e.className || '').toString().trim().split(/\s+/).slice(0, 2).join('.')} ${Math.round(r.width)}x${Math.round(r.height)} "${(e.textContent || '').trim().slice(0, 16)}"`);
    }
    return [...new Set(out)];
  });

test('Phone: no button, tab, select or section header under 44px on the main screens', async ({ page }, info) => {
  test.skip(info.project.name !== 'phone', '44px is the touch rule; mouse screens keep their compact controls');
  await mockWorld(page);
  await seed(page);
  const go = async (tab: string) => (await page.evaluate((t) => localStorage.setItem('ch:tab', t), tab), await page.reload(), await page.waitForTimeout(700));
  const found: Record<string, string[]> = {};
  await page.waitForSelector('.ccard');
  found.discover = await small(page);
  await page.locator('.ccard').first().click();
  await page.waitForSelector('details.cat');
  found.commander = await small(page);
  await go('collection');
  await page.waitForSelector('.timg');
  found.collection = await small(page);
  await go('decks');
  await page.waitForSelector('.dcard');
  found.decks = await small(page);
  // phones: theme and tag badges on a deck tile are plain labels, not tiny buttons (Nov 19)
  expect(await page.locator('.dcard .dtags [role=button]').count()).toBe(0);
  await page.locator('.dcard').first().click();
  await page.waitForSelector('details.cat');
  found.deck = await small(page);
  expect(found).toEqual({ discover: [], commander: [], collection: [], decks: [], deck: [] });
  // jump rail: 44px tall, and its tap area (the ::before) is 44px wide
  const rail = page.locator('.jrail > button').first();
  if (await rail.count()) {
    await page.locator('details.cat').last().scrollIntoViewIfNeeded();
    if (await rail.isVisible()) expect((await rail.boundingBox())!.height).toBeGreaterThanOrEqual(43.5);
    expect(await rail.evaluate((e) => parseFloat(getComputedStyle(e, '::before').width))).toBeGreaterThanOrEqual(44);
  }
});
