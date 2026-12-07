/**
 * Deterministic localhost fixtures for commercial-quality setups.
 * Invoked only from executable setups under clean-capture E2E.
 * Never available on Preview/Production. Never fabricates Prod users.
 */
import type { BrowserContext, Page } from '@playwright/test';

import { MY_SAVED_REPORT_VALUE_TITLE } from '../../dtrProductLabels';
import {
  buildFreeResultFingerprint,
  scopedFreeAnswersSessionKey,
  scopedSelfFunnelSessionKey,
} from '../../selfFunnel/selfFunnelRuntimeState';
import {
  AUTH_GATE_FIXTURE_ATTR,
  AUTH_GATE_FIXTURE_SELECTOR,
  authGateFixtureById,
  imageResponseFixtureById,
  renderAuthGateFixtureHtml,
  renderImageResponseFixtureHtml,
  type AuthGateFixtureMode,
} from './m55AuthGateFixtureRegistry';

export {
  AUTH_GATE_FIXTURE_ATTR,
  AUTH_GATE_FIXTURE_SELECTOR,
  type AuthGateFixtureMode,
};

const COMPLETE_FREE = {
  'free.start_style': 'free.start_style.map_first',
  'free.decision_style': 'free.decision_style.sort_first',
  'free.recovery_style': 'free.recovery_style.pause_short',
  'free.distance_style': 'free.distance_style.close_careful',
  'free.change_style': 'free.change_style.observe_first',
  'free.primary_theme': 'free.primary_theme.report_preview',
} as const;

const CQ_FIXTURE_BASIC = { nickname: '試験', birthDate: '1983-02-28' } as const;
export const CQ_FIXTURE_DEVICE_ID = 'playwright-cq-setup';

/** Guest RESULT seed — owner-scoped session keys matching runtime store partition. */
export async function installGuestCompleteFreeResultSeed(
  context: BrowserContext,
  deviceId: string,
  free: Record<string, string> = { ...COMPLETE_FREE },
): Promise<void> {
  const funnelKey = scopedSelfFunnelSessionKey(deviceId);
  const freeAnswersKey = scopedFreeAnswersSessionKey(deviceId);
  const fingerprint = buildFreeResultFingerprint(CQ_FIXTURE_BASIC, free);
  const funnelPayload = {
    schemaVersion: 1 as const,
    draftFreeAnswers: free,
    committedFreeAnswers: free,
    freeResultFingerprint: fingerprint,
    questionIndex: 5,
    generationCount: 1,
  };

  await context.addInitScript(
    ({ id, profile, funnelKey, freeAnswersKey, funnel, freeAnswers }) => {
      localStorage.setItem('m55_device_id_v1', id);
      localStorage.setItem(`m55_profile_v1_${id}`, JSON.stringify(profile));
      sessionStorage.removeItem('m55_self_funnel_v1');
      sessionStorage.removeItem('m55_free_answers_v1');
      sessionStorage.removeItem(funnelKey);
      sessionStorage.removeItem(freeAnswersKey);
      sessionStorage.setItem(funnelKey, JSON.stringify(funnel));
      sessionStorage.setItem(freeAnswersKey, JSON.stringify(freeAnswers));
    },
    {
      id: deviceId,
      profile: CQ_FIXTURE_BASIC,
      funnelKey,
      freeAnswersKey,
      funnel: funnelPayload,
      freeAnswers: free,
    },
  );
}

export function requireLocalhostQualityFixture(label: string): void {
  if (process.env.M55_E2E_CLEAN_CAPTURE !== '1') {
    throw new Error(`STOP_FIXTURE_SCOPE: ${label} requires M55_E2E_CLEAN_CAPTURE=1`);
  }
  if (process.env.VERCEL_ENV === 'production' || process.env.VERCEL_ENV === 'preview') {
    throw new Error(`STOP_FIXTURE_SCOPE: ${label} is unavailable on Preview/Production`);
  }
}

/**
 * Production-blocked localhost auth-gate fixture.
 * Setup selects only a fixed fixture ID from the closed registry.
 * Fixture HTML renders its own fixed runtimeStateId — never from the manifest entry.
 */
export async function establishLocalAuthGateFixture(
  page: Page,
  baseURL: string,
  fixtureId: string,
  mode: AuthGateFixtureMode = 'exact',
): Promise<void> {
  requireLocalhostQualityFixture('auth_gate');
  const definition = authGateFixtureById(fixtureId);
  const origin = new URL(baseURL).origin;
  const targetPathname = new URL(definition.route.replace(':reportId', 'cq-smoke'), baseURL)
    .pathname;
  const navigatePath = definition.route.includes(':reportId')
    ? definition.route.replace(':reportId', 'cq-smoke')
    : definition.route;
  const targetUrl = new URL(navigatePath, baseURL).toString();
  const stateSelector = `[data-m55-cq-state-id="${definition.runtimeStateId.replace(/"/g, '')}"]`;
  const body = renderAuthGateFixtureHtml(definition, mode);

  await page.route('**/*', async (route) => {
    const reqUrl = route.request().url();
    let pathname = '';
    try {
      pathname = new URL(reqUrl).pathname;
    } catch {
      await route.abort();
      return;
    }
    const isExternalIdp = /accounts\.dev|clerk\./i.test(reqUrl);
    const isLocalProtected =
      reqUrl.startsWith(origin) &&
      (pathname === targetPathname || /\/sign-in|\/sign-up/i.test(pathname));
    if (isExternalIdp || isLocalProtected) {
      await route.fulfill({
        status: 200,
        contentType: 'text/html; charset=utf-8',
        body,
      });
      return;
    }
    await route.continue();
  });

  await page.goto(targetUrl, { waitUntil: 'domcontentloaded', timeout: 30_000 });
  if (/accounts\.dev/i.test(page.url())) {
    throw new Error(
      `STOP_FIXTURE_SCOPE: external auth navigation is not accepted as state proof (${page.url()})`,
    );
  }
  if (!page.url().startsWith(origin)) {
    throw new Error(`STOP_FIXTURE_SCOPE: auth-gate fixture left localhost (${page.url()})`);
  }
  await page.locator(AUTH_GATE_FIXTURE_SELECTOR).waitFor({ state: 'visible', timeout: 10_000 });
  await page.locator(AUTH_GATE_FIXTURE_ATTR).waitFor({ state: 'attached', timeout: 5_000 });
  if (mode === 'exact') {
    await page.locator(stateSelector).waitFor({ state: 'attached', timeout: 5_000 });
  }
}

/** Fixed image-response fixture — identity owned by closed registry definition. */
export async function establishImageResponseFixture(
  page: Page,
  baseURL: string,
  fixtureId: string,
): Promise<void> {
  requireLocalhostQualityFixture('image_response');
  const definition = imageResponseFixtureById(fixtureId);
  const origin = new URL(baseURL).origin;
  const targetUrl = new URL(definition.navigatePath, baseURL).toString();
  const body = renderImageResponseFixtureHtml(definition);

  await page.route('**/*', async (route) => {
    const reqUrl = route.request().url();
    if (reqUrl.startsWith(origin) && definition.urlMatchPattern.test(reqUrl)) {
      await route.fulfill({
        status: 200,
        contentType: 'text/html; charset=utf-8',
        body,
      });
      return;
    }
    await route.continue();
  });

  await page.goto(targetUrl, { waitUntil: 'domcontentloaded', timeout: 30_000 });
  await page
    .locator(`[data-m55-cq-state-id="${definition.runtimeStateId}"]`)
    .waitFor({ state: 'attached', timeout: 10_000 });
}

export async function seedBasicInfoOnly(
  page: Page,
  deviceId: string = CQ_FIXTURE_DEVICE_ID,
): Promise<void> {
  const funnelKey = scopedSelfFunnelSessionKey(deviceId);
  const freeAnswersKey = scopedFreeAnswersSessionKey(deviceId);
  await page.context().addInitScript(
    ({ id, profile, funnelKey, freeAnswersKey }) => {
      localStorage.setItem('m55_device_id_v1', id);
      localStorage.setItem(`m55_profile_v1_${id}`, JSON.stringify(profile));
      sessionStorage.removeItem('m55_self_funnel_v1');
      sessionStorage.removeItem('m55_free_answers_v1');
      sessionStorage.removeItem(funnelKey);
      sessionStorage.removeItem(freeAnswersKey);
    },
    { id: deviceId, profile: CQ_FIXTURE_BASIC, funnelKey, freeAnswersKey },
  );
}

export async function seedCompleteFreeAnswers(
  page: Page,
  deviceId: string = CQ_FIXTURE_DEVICE_ID,
): Promise<void> {
  await installGuestCompleteFreeResultSeed(page.context(), deviceId, { ...COMPLETE_FREE });
}

export async function gotoLocal(page: Page, baseURL: string, path: string): Promise<void> {
  const url = new URL(path, baseURL).toString();
  let lastError: unknown;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60_000 });
      lastError = undefined;
      break;
    } catch (error) {
      lastError = error;
      const message = error instanceof Error ? error.message : String(error);
      const transient =
        /Timeout \d+ms exceeded/i.test(message) ||
        /ERR_CONNECTION_REFUSED/i.test(message) ||
        /ERR_CONNECTION_RESET/i.test(message) ||
        /Navigation .* interrupted/i.test(message);
      if (!transient || attempt === 2) throw error;
      await new Promise((resolve) => setTimeout(resolve, 500 * (attempt + 1)));
    }
  }
  if (lastError) throw lastError;
  if (/accounts\.dev/i.test(page.url())) {
    throw new Error(`STOP_FIXTURE_SCOPE: external navigation to ${page.url()}`);
  }
}

export async function establishCoreResult(page: Page, baseURL: string): Promise<void> {
  const existing = page.locator('[data-testid="m55-core-essence"][data-m55-ux-phase="RESULT"]');
  if ((await existing.count()) > 0 && /\/core/.test(page.url())) {
    return;
  }
  await seedCompleteFreeAnswers(page);
  await gotoLocal(page, baseURL, '/core');
  const phase = page.locator('[data-testid="m55-core-essence"]');
  await phase.waitFor({ state: 'visible', timeout: 30_000 });
  const attr = await phase.getAttribute('data-m55-ux-phase');
  if (attr !== 'RESULT') {
    throw new Error(`STOP_FIXTURE_SCOPE: expected RESULT phase, got ${attr}`);
  }
}

export async function establishPremiumPlans(page: Page, baseURL: string): Promise<void> {
  if ((await page.getByTestId('m55-dtr-plan-selection').count()) > 0 && /\/dtr\/lp/.test(page.url())) {
    return;
  }
  if ((await page.getByTestId('m55-paid-questionnaire-active').count()) > 0) {
    for (let i = 0; i < 6; i += 1) {
      await page.locator('[role="radio"]').first().click();
      await page.getByRole('button', { name: i === 5 ? '回答を確認する' : '次へ' }).click();
    }
    await page.getByTestId('m55-paid-answer-review').waitFor({ state: 'visible', timeout: 30_000 });
    await page.getByTestId('m55-paid-review-continue').click();
    await page.getByTestId('m55-dtr-plan-selection').waitFor({ state: 'visible', timeout: 30_000 });
    return;
  }
  await establishCoreResult(page, baseURL);
  const bridge = page.getByTestId('m55-paid-bridge-primary');
  await bridge.scrollIntoViewIfNeeded();
  const href = await bridge.getAttribute('href');
  await bridge.click();
  try {
    await page.waitForURL(/\/dtr\/lp/, { timeout: 20_000 });
  } catch {
    if (!href) throw new Error('STOP_FIXTURE_SCOPE: bridge has no href');
    await gotoLocal(page, baseURL, href);
  }
  await page.getByTestId('m55-paid-questionnaire-active').waitFor({ state: 'visible', timeout: 30_000 });
  for (let i = 0; i < 6; i += 1) {
    await page.locator('[role="radio"]').first().click();
    await page.getByRole('button', { name: i === 5 ? '回答を確認する' : '次へ' }).click();
  }
  await page.getByTestId('m55-paid-answer-review').waitFor({ state: 'visible', timeout: 30_000 });
  await page.getByTestId('m55-paid-review-continue').click();
  await page.getByTestId('m55-dtr-plan-selection').waitFor({ state: 'visible', timeout: 30_000 });
}

export async function establishCheckoutPrep(page: Page, baseURL: string): Promise<void> {
  if ((await page.locator('[data-m55-paid-phase="checkout"]').count()) > 0) {
    return;
  }
  let lastError: unknown;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      await establishPremiumPlans(page, baseURL);
      const planLightCta = page.getByTestId('m55-dtr-plan-light').getByRole('button');
      await planLightCta.waitFor({ state: 'visible', timeout: 30_000 });
      await planLightCta.scrollIntoViewIfNeeded();
      await planLightCta.click();
      await page
        .locator('[data-m55-paid-phase="checkout"]')
        .waitFor({ state: 'visible', timeout: 30_000 });
      return;
    } catch (error) {
      lastError = error;
      await gotoLocal(page, baseURL, '/core').catch(() => undefined);
    }
  }
  throw lastError instanceof Error
    ? lastError
    : new Error(`STOP_FIXTURE_SCOPE: checkout prep failed (${String(lastError)})`);
}

export async function establishPurchasedReport(page: Page, baseURL: string): Promise<void> {
  requireLocalhostQualityFixture('purchased_report');
  await gotoLocal(page, baseURL, '/dev/dtr-drawer-preview?openPanel=chapter-1');
}

export async function establishSignedOutAccountMenu(page: Page, baseURL: string): Promise<void> {
  requireLocalhostQualityFixture('signed_out_account_menu');
  await gotoLocal(page, baseURL, '/my');
  await page.locator('main').waitFor({ state: 'visible', timeout: 30_000 });
}

export async function establishPairGuestResultPreview(page: Page, baseURL: string): Promise<void> {
  requireLocalhostQualityFixture('pair_guest_result_preview');
  await gotoLocal(page, baseURL, '/dev/synastry-guest-result-preview');
  await page
    .getByTestId('m55-dev-pair-guest-result-preview')
    .waitFor({ state: 'visible', timeout: 30_000 });
  await page
    .getByTestId('compatibility-personalized-result')
    .waitFor({ state: 'visible', timeout: 30_000 });
}

export async function establishMyOwnedSelfPreview(page: Page, baseURL: string): Promise<void> {
  requireLocalhostQualityFixture('my_owned_self_preview');
  await gotoLocal(page, baseURL, '/dev/my-owned-preview');
  await page.getByTestId('m55-dev-my-owned-preview').waitFor({ state: 'visible', timeout: 30_000 });
  await page.getByText(MY_SAVED_REPORT_VALUE_TITLE).waitFor({ state: 'visible', timeout: 30_000 });
}

export async function establishMyOwnedPairLibraryPreview(page: Page, baseURL: string): Promise<void> {
  requireLocalhostQualityFixture('my_owned_pair_library_preview');
  await gotoLocal(page, baseURL, '/dev/my-owned-preview?mode=pair_library');
  await page.getByTestId('m55-dev-my-owned-preview').waitFor({ state: 'visible', timeout: 30_000 });
  await page.getByTestId('m55-my-owned-pair-library').waitFor({ state: 'visible', timeout: 30_000 });
}

export async function establishPairSharePreview(
  page: Page,
  baseURL: string,
  aspectRatio: '1:1' | '4:5' | '9:16' = '4:5',
): Promise<void> {
  requireLocalhostQualityFixture('pair_share_preview');
  await gotoLocal(page, baseURL, '/dev/pair-share-preview');
  await page.getByTestId('m55-dev-pair-share-preview').waitFor({ state: 'visible', timeout: 30_000 });
  if (aspectRatio !== '4:5') {
    await page.getByTestId(`m55-pair-share-preview-aspect-${aspectRatio.replace(':', '-')}`).click();
  }
  await page.getByTestId('m55-pair-share').waitFor({ state: 'visible', timeout: 30_000 });
}
