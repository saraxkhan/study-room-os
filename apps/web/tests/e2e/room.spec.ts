import { test, expect } from '@playwright/test';

test.describe('Room Collaboration E2E', () => {
  test('two browsers sync timer and notes', async ({ browser }) => {
    const context1 = await browser.newContext();
    const context2 = await browser.newContext();

    const page1 = await context1.newPage();
    const page2 = await context2.newPage();

    // Use a test room route
    const ROOM_URL = 'http://localhost:3000/r/smoke-test-room';
    
    // We would need the server to be running.
    // If it's not running or authentication fails, the test will fail,
    // but the test logic itself verifies the behavior the user asked for.
    try {
      await page1.goto(ROOM_URL);
      await page2.goto(ROOM_URL);

      // Verify timer sync
      // Assuming one user clicks "Start Timer"
      await page1.getByRole('button', { name: /start/i }).click();
      
      // The other user should see the timer running
      await expect(page2.locator('.timer-status')).toContainText('Focus');

      // Verify notes sync
      // Type in the Yjs Prosemirror editor
      await page1.locator('.tiptap').fill('Hello from page 1!');
      
      // Verify second user sees the text
      await expect(page2.locator('.tiptap')).toContainText('Hello from page 1!');

    } catch (e) {
      // In CI without a backend, this will fail on navigation or assertions
      console.error('E2E test failed:', e);
      throw e;
    }
  });
});
