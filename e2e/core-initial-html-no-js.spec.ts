/**
 * /core crawler-facing first HTML: DOM body must exist with JS disabled.
 * Serialized RSC payload / script text alone is not acceptance.
 */
import { test, expect } from '@playwright/test';

test.describe('/core initial HTML without JavaScript', () => {
  test.use({ javaScriptEnabled: false });

  test('serves meaningful main, H1, public lead, and crawlable links', async ({ page }) => {
    const response = await page.goto('/core', { waitUntil: 'domcontentloaded', timeout: 60_000 });
    expect(response?.ok()).toBeTruthy();

    const main = page.locator('main');
    await expect(main).toBeVisible();

    await expect(
      main.getByRole('heading', { level: 1, name: '無料で自分の傾向を見る' }),
    ).toBeVisible();
    await expect(main.getByText('ニックネームと生年月日を入力すると')).toBeVisible();
    await expect(main.getByTestId('m55-core-public-initial')).toBeVisible();
    await expect(main.getByTestId('m55-core-prerequisite-headline')).toHaveText(
      '無料で自分の傾向を見る',
    );

    expect(await page.locator('a[href="/home"]').count()).toBeGreaterThan(0);
    expect(await page.locator('a[href="/how-m55-works"]').count()).toBeGreaterThan(0);
    expect(await page.locator('a[href="/ten-views"]').count()).toBeGreaterThan(0);
    expect(await page.locator('a[href="/self-understanding"]').count()).toBeGreaterThan(0);
    expect(await page.locator('a[href="/synastry"]').count()).toBeGreaterThan(0);

    const visibleText = ((await main.innerText()) || '').replace(/\s+/g, '');
    expect(visibleText.length).toBeGreaterThan(80);
    expect(visibleText).not.toContain('読み込み中');
  });
});
