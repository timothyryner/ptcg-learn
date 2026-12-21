import { expect, test } from '@playwright/test';

test.describe('iPad Safari checklist (automated)', () => {
  test('portrait layout, rotation, touch targets, and zero external requests', async ({ page }) => {
    const external: string[] = [];
    page.on('request', (req) => {
      const url = req.url();
      if (!url.startsWith('http://127.0.0.1') && !url.startsWith('http://localhost') && !url.startsWith('data:')) {
        external.push(url);
      }
    });

    await page.setViewportSize({ width: 768, height: 1024 });
    await page.goto('/');
    await expect(page.getByTestId('board')).toBeVisible();
    await expect(page.getByTestId('player-panel-1')).toHaveClass(/rotate-180/);

    const buttons = page.locator('button');
    const count = await buttons.count();
    for (let i = 0; i < Math.min(count, 30); i++) {
      const box = await buttons.nth(i).boundingBox();
      if (!box) continue;
      expect(box.width).toBeGreaterThanOrEqual(44);
      expect(box.height).toBeGreaterThanOrEqual(44);
    }

    await page.getByTestId('player-panel-0').locator('[data-interactive="1"]').first().click();
    expect(external, external.join('\n')).toEqual([]);
  });
});
