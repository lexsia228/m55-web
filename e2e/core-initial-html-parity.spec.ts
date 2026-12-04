/**
 * Anonymous /core: public H1 + lead + related links must survive hydration.
 */
import { test, expect, type Browser, type BrowserContext } from '@playwright/test';

async function cleanContext(browser: Browser): Promise<BrowserContext> {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const boot = await context.newPage();
  await boot.goto('/home');
  await boot.evaluate(async () => {
    localStorage.clear();
    sessionStorage.clear();
    try {
      const dbs = await indexedDB.databases?.();
      dbs?.forEach((db) => {
        if (db.name) indexedDB.deleteDatabase(db.name);
      });
    } catch {
      /* no-op */
    }
  });
  await boot.close();
  return context;
}

test.describe('/core public content parity after hydration', () => {
  test('anonymous locked intake keeps public H1, 5問説明, and related links', async ({ browser }) => {
    const context = await cleanContext(browser);
    const page = await context.newPage();
    await page.goto('/core', { waitUntil: 'domcontentloaded', timeout: 60_000 });

    await expect(page.getByTestId('m55-core-locked')).toBeVisible({ timeout: 15_000 });
    await expect(
      page.getByRole('heading', { level: 1, name: '無料で自分の傾向を見る' }),
    ).toBeVisible();
    await expect(page.getByText('ニックネームと生年月日を入力すると')).toBeVisible();
    await expect(page.getByText('5つの問いを選ぶと、無料結果を開けます')).toBeVisible();
    await expect(page.getByTestId('m55-core-public-initial-nav')).toBeVisible();
    await expect(page.locator('a[href="/self-understanding"]')).toHaveCount(1);
    await expect(page.locator('[data-testid="m55-core-public-initial-nav"] a[href="/home"]')).toHaveCount(1);
    await expect(page.locator('[data-testid="m55-core-public-initial-nav"] a[href="/how-m55-works"]')).toHaveCount(1);
    await expect(page.locator('[data-testid="m55-core-public-initial-nav"] a[href="/ten-views"]')).toHaveCount(1);
    await expect(page.locator('[data-testid="m55-core-public-initial-nav"] a[href="/synastry"]')).toHaveCount(1);
    await expect(page.getByTestId('m55-free-profile-nickname')).toBeVisible();
    await expect(page.getByRole('heading', { level: 1, name: '無料結果を開く' })).toHaveCount(0);

    await context.close();
  });
});
