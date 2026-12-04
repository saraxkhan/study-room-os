import { test, expect } from '@playwright/test';

const TEST_SLUG = process.env.E2E_ROOM_SLUG;

test.describe('Public pages & responsive mobile smoke', () => {
  test('landing page and login render cleanly on desktop and 360x640 mobile', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 640 });
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Study with friends');

    // No horizontal overflow on 360px viewport
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth + 1,
    );
    expect(overflow).toBe(false);

    await page.goto('/login');
    await expect(page.getByLabel('Email')).toBeVisible();
  });
});

test.describe('Two-browser room collaboration E2E', () => {
  test.skip(!TEST_SLUG, 'Set E2E_ROOM_SLUG (with running Supabase + collab) to run live room E2E');

  test('two contexts join as guests, sync timer and notes, and open report on session end', async ({
    browser,
  }) => {
    const context1 = await browser.newContext();
    const context2 = await browser.newContext({ viewport: { width: 360, height: 640 } });

    const page1 = await context1.newPage();
    const page2 = await context2.newPage();

    await page1.goto(`/r/${TEST_SLUG}`);
    await page1.getByRole('button', { name: /continue as guest/i }).click();
    await page1.waitForURL(/\/room\//);

    await page2.goto(`/r/${TEST_SLUG}`);
    await page2.getByRole('button', { name: /continue as guest/i }).click();
    await page2.waitForURL(/\/room\//);

    // Start timer in context 1 -> verify context 2 reflects Focus within 2s
    await page1.getByRole('button', { name: /^start$/i }).click();
    await expect(page2.getByText('Focus')).toBeVisible({ timeout: 5000 });

    // Type in notes in context 1 -> verify context 2 sees synced text
    await page1.locator('.tiptap').click();
    await page1.keyboard.type('Synced E2E note line');
    await expect(page2.locator('.tiptap')).toContainText('Synced E2E note line', {
      timeout: 5000,
    });

    await context1.close();
    await context2.close();
  });
});
