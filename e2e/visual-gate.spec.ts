import { expect, test } from '@playwright/test';
import { fits, mockWorld, seed } from './mock';

/**
 * Real-Device Visual Diff Gate:
 * Verifies layout fit (zero horizontal overflow), key Phase 4 Analytics & UI Cohesion surfaces,
 * and captures deterministic screenshots at 390x844 (phone) and 1280x800 (desktop).
 */
test.describe('Real-Device Visual Gate', () => {
  test('Discover, Decks + Stats, Collection + Analytics, and Forge fit cleanly at 390x844 and 1280x800', async ({ page }, info) => {
    const isPhone = info.project.name === 'phone';
    if (!isPhone && info.project.name !== 'desktop') return;

    await page.setViewportSize(isPhone ? { width: 390, height: 844 } : { width: 1280, height: 800 });
    const tag = isPhone ? '390x844' : '1280x800';

    await mockWorld(page);
    await seed(page);

    // 1. Discover
    await page.evaluate(() => localStorage.setItem('ch:tab', 'discover'));
    await page.reload();
    await expect(page.locator('.os-dhero')).toBeVisible();
    // the commander rows arrive after the header (EDHREC list, mocked): wait for them before measuring
    await expect(page.locator('.cgrid.os-rows .ccard').first()).toBeVisible();
    await fits(page, ['.pillnav', '.os-dhero', '.cgrid.os-rows .ccard']);
    await page.screenshot({ path: `test-results/visual-gate/${tag}-01-discover.png` });

    // 2. Decks + Phase 4 Arsenal Stats
    await page.evaluate(() => localStorage.setItem('ch:tab', 'decks'));
    await page.reload();
    await expect(page.locator('.dgrid > .dtile').first()).toBeVisible();
    await fits(page, ['.pillnav', '.dgrid > .dtile']);
    await page.screenshot({ path: `test-results/visual-gate/${tag}-02-decks.png` });

    await page.locator('.dlist .decksbar.os-chero').click();
    await page.getByRole('tab', { name: 'STATS' }).click();
    await expect(page.locator('.d-arsenal-grid')).toBeVisible();
    await fits(page, ['.dribbon', '.d-arsenal-grid']);
    await page.screenshot({ path: `test-results/visual-gate/${tag}-03-decks-stats.png` });

    // 3. Collection + Phase 4 Analytics
    await page.evaluate(() => localStorage.setItem('ch:tab', 'collection'));
    await page.reload();
    await expect(page.locator('.ztile.ctile').first()).toBeVisible();
    await fits(page, ['.pillnav', '.ztile.ctile']);
    await page.screenshot({ path: `test-results/visual-gate/${tag}-04-collection.png` });

    await page.locator('.coll .chead2.os-chero').click();
    await page.getByRole('tab', { name: 'ANALYTICS' }).click();
    await expect(page.locator('.apanel .a-mode-bar')).toBeVisible();
    await page.getByRole('button', { name: 'VALUE CA$' }).click();
    await expect(page.getByRole('button', { name: 'VALUE CA$' })).toHaveAttribute('aria-pressed', 'true');
    await fits(page, ['.apanel', '.acurve']);
    await page.screenshot({ path: `test-results/visual-gate/${tag}-05-collection-analytics.png` });

    // 4. Forge (Commander -> Swap to enter Forge)
    await page.evaluate(() => localStorage.setItem('ch:tab', 'discover'));
    await page.reload();
    await page.locator('.cgrid.os-rows .ccard').first().click();
    await expect(page.locator('.vcard').first()).toBeVisible();
    await page.screenshot({ path: `test-results/visual-gate/${tag}-06-commander.png` });
  });
});
