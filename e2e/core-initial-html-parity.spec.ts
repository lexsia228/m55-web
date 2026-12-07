/**
 * Anonymous /core: public H1 + lead + related links must survive hydration.
 * P2: intake form geometry stays stable from first paint → interactive form.
 */
import { test, expect, type Browser, type BrowserContext, type Page } from '@playwright/test';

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

async function installClsObserver(page: Page): Promise<void> {
  await page.addInitScript(() => {
    (window as unknown as { __m55ClsTotal?: number }).__m55ClsTotal = 0;
    try {
      const observer = new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          const ls = entry as PerformanceEntry & { value?: number; hadRecentInput?: boolean };
          if (ls.hadRecentInput) continue;
          (window as unknown as { __m55ClsTotal: number }).__m55ClsTotal += ls.value ?? 0;
        }
      });
      observer.observe({ type: 'layout-shift', buffered: true });
    } catch {
      /* no-op */
    }
  });
}

type AnchorMetrics = {
  h1Text: string;
  h1Top: number;
  trustTop: number;
  navTop: number;
  formHeight: number;
  nicknameDisabled: boolean;
};

async function readAnchors(page: Page): Promise<AnchorMetrics> {
  return page.evaluate(() => {
    const h1 = document.querySelector('h1');
    const trust = document.querySelector('[data-testid="m55-core-intake-trust"]');
    const nav = document.querySelector('[data-testid="m55-core-public-initial-nav"]');
    const form = document.querySelector('[data-testid="m55-core-intake-form-region"]');
    const nick = document.querySelector(
      '[data-testid="m55-free-profile-nickname"]',
    ) as HTMLInputElement | null;
    return {
      h1Text: h1?.textContent?.trim() ?? '',
      h1Top: h1?.getBoundingClientRect().top ?? -1,
      trustTop: trust?.getBoundingClientRect().top ?? -1,
      navTop: nav?.getBoundingClientRect().top ?? -1,
      formHeight: form?.getBoundingClientRect().height ?? -1,
      nicknameDisabled: Boolean(nick?.disabled),
    };
  });
}

test.describe('/core public content parity after hydration', () => {
  test('anonymous locked intake keeps public H1, 5問説明, and related links', async ({ browser }) => {
    const context = await cleanContext(browser);
    const page = await context.newPage();
    await page.goto('/core', { waitUntil: 'domcontentloaded', timeout: 60_000 });

    await expect(page.getByTestId('m55-core-locked')).toBeVisible({ timeout: 15_000 });
    await expect(page.getByTestId('m55-core-profile-intake')).toBeVisible({ timeout: 15_000 });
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
    await expect(page.getByTestId('m55-free-profile-nickname')).toBeEnabled();
    await expect(page.getByTestId('m55-core-start-intake')).toBeEnabled();
    await expect(page.getByRole('heading', { level: 1, name: '無料結果を開く' })).toHaveCount(0);

    await context.close();
  });

  test('390px intake form geometry stays stable through hydration', async ({ browser }) => {
    const context = await cleanContext(browser);
    const page = await context.newPage();
    await installClsObserver(page);

    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(String(err)));

    let releaseHydration!: () => void;
    const hydrationGate = new Promise<void>((resolve) => { releaseHydration = resolve; });
    await page.route(/\/_next\/static\/.*\.js(?:\?|$)/, async (route) => {
      await hydrationGate;
      await route.continue();
    });
    await page.goto('/core', { waitUntil: 'commit', timeout: 60_000 });

    await expect(page.getByTestId('m55-core-public-initial')).toBeVisible({ timeout: 15_000 });
    const protectedHeadline = page.getByTestId('m55-core-prerequisite-headline');
    await expect(protectedHeadline).toHaveText('無料で自分の傾向を見る');
    const form = page.getByTestId('m55-core-intake-form-region');
    await expect(form).toBeVisible();
    await expect(form).toHaveAttribute('inert', '');
    await expect(page.getByTestId('m55-free-profile-nickname')).toBeDisabled();
    await expect(page.getByTestId('m55-core-start-intake')).toBeDisabled();

    const before = await readAnchors(page);
    expect(before.h1Text).toBe('無料で自分の傾向を見る');
    expect(before.formHeight).toBeGreaterThan(80);
    expect(before.nicknameDisabled).toBe(true);

    releaseHydration();
    await expect(page.getByTestId('m55-core-profile-intake')).toBeVisible({ timeout: 15_000 });
    await expect(page.getByTestId('m55-free-profile-nickname')).toBeEnabled();
    await expect(page.getByTestId('m55-core-start-intake')).toBeEnabled();

    await expect(protectedHeadline).toHaveText('無料で自分の傾向を見る');
    const after = await readAnchors(page);
    expect(after.h1Text).toBe('無料で自分の傾向を見る');
    expect(after.nicknameDisabled).toBe(false);

    const h1Delta = Math.abs(after.h1Top - before.h1Top);
    const trustDelta = Math.abs(after.trustTop - before.trustTop);
    const navDelta = Math.abs(after.navTop - before.navTop);
    const formDelta = Math.abs(after.formHeight - before.formHeight);

    // Prior Preview evidence: ~183px nav/copy shift and CLS ~0.0533. Require clear improvement.
    expect(navDelta).toBeLessThan(40);
    expect(trustDelta).toBeLessThan(40);
    expect(h1Delta).toBeLessThan(24);
    expect(formDelta).toBeLessThan(48);

    const cls = await page.evaluate(
      () => (window as unknown as { __m55ClsTotal?: number }).__m55ClsTotal ?? 0,
    );
    expect(cls).toBeLessThan(0.04);

    expect(pageErrors).toEqual([]);

    // eslint-disable-next-line no-console
    console.log(
      JSON.stringify({
        marker: 'm55-core-p2-layout',
        before,
        after,
        deltas: { h1Delta, trustDelta, navDelta, formDelta },
        cls,
      }),
    );

    await context.close();
  });
});
