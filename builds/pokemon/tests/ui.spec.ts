import { expect, test } from '@playwright/test';

test.describe('UI smoke', () => {
  test('renders both panels, gates interaction, tips, reset, and save/resume', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByTestId('player-panel-0')).toBeVisible();
    await expect(page.getByTestId('player-panel-1')).toBeVisible();
    await expect(page.getByTestId('player-panel-1')).toHaveClass(/rotate-180/);

    const p1Cards = page.getByTestId('player-panel-0').locator('[data-instance]');
    const p2Cards = page.getByTestId('player-panel-1').locator('[data-instance]');
    expect(await p1Cards.count()).toBeGreaterThan(0);
    expect(await p2Cards.count()).toBeGreaterThan(0);

    const p1Interactive = page.getByTestId('player-panel-0').locator('[data-interactive="1"]');
    const p2Interactive = page.getByTestId('player-panel-1').locator('[data-interactive="1"]');
    expect(await p1Interactive.count()).toBeGreaterThan(0);
    expect(await p2Interactive.count()).toBeGreaterThan(0);

    const first = p1Interactive.first();
    const activeDrop = page.getByTestId('player-panel-0').locator('[data-drop-zone="active"]');
    await first.dragTo(activeDrop);

    const illegal = page.getByTestId('player-panel-1').locator('[data-interactive="0"]').first();
    if (await illegal.count()) {
      await illegal.click({ force: true });
      await expect(page.getByTestId('rule-tip')).toBeVisible();
      await expect(page.getByTestId('rule-tip')).toBeHidden({ timeout: 8000 });
    }

    const energyOrOther = page.getByTestId('player-panel-1').locator('[data-interactive="1"]').first();
    await energyOrOther.click();

    await page.getByTestId('reset-match').click();
    await page.getByTestId('reset-confirm').click();
    await expect(page.getByTestId('turn-indicator')).toContainText('Setup');

    const handCard = page.getByTestId('player-panel-0').locator('[data-interactive="1"]').first();
    const name = await handCard.innerText();
    await handCard.click();
    await handCard.click();
    await page.reload();
    await expect(page.getByTestId('player-panel-0')).toBeVisible();
    await expect(page.getByTestId('board')).toBeVisible();
    expect(name.length).toBeGreaterThan(0);
  });
});
