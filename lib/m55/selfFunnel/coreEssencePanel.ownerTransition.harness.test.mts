/**
 * Real CoreEssencePanelBody via offline esbuild bundle + Playwright.
 */
import assert from 'node:assert/strict';
import { execSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { createServer, type Server } from 'node:http';
import { extname, join } from 'node:path';
import { after, before, describe, it } from 'node:test';
import { chromium, type Browser, type Page } from '@playwright/test';
import { ensureSealedCoreResult } from '../coreResult/store';
import { resolveTraitIdentity } from '../commercialUx/traitIdentityCatalog';
import { ProfileRepository } from '../../soul/profile';
import { resetCalendarBundleCacheForTests } from '../calendar/loadCalendarBundle';
import {
  buildFreeResultFingerprint,
  commitFreeResult,
  emptyPersistedFunnel,
} from './selfFunnelRuntimeState';
import { writePersistedFunnel } from './selfFunnelClientStore';
import type { DtrDraftSyncPayload } from '../dtrDraftClientSync';

const ROOT = join(import.meta.dirname, '../../..');
const PORT = 4173;
const DEVICE_ID = 'harness-device-v1';
const CLERK_A = 'user_harness_clerk_a';
const CLERK_B = 'user_harness_clerk_b';
const GUEST_BASIC = { nickname: 'guest', birthDate: '1992-12-19' };
const CLERK_BASIC = { nickname: 'clerk', birthDate: '1983-02-28' };
const SHARED_BASIC = { nickname: 'same', birthDate: '1990-06-15' };
const ANSWERS = {
  'free.start_style': 'free.start_style.map_first',
  'free.decision_style': 'free.decision_style.sort_first',
  'free.recovery_style': 'free.recovery_style.pause_short',
  'free.distance_style': 'free.distance_style.middle_steady',
  'free.change_style': 'free.change_style.observe_first',
  'free.primary_theme': 'free.primary_theme.work',
};

const HARNESS_HTML = '/test/harness/ownerTransitionHarness.html';
const HARNESS_BUNDLE = '/test-output/core-owner-harness.js';
const PREMIUM_HARNESS_HTML = '/test/harness/premiumOwnerHarness.html';
const PREMIUM_HARNESS_BUNDLE = '/test-output/premium-owner-harness.js';
const DRAFT_CLAIM_HTML = '/test/harness/draftClaimHarness.html';
const DRAFT_CLAIM_BUNDLE = '/test-output/draft-claim-harness.js';
const PREMIUM_BASIC_A = { nickname: 'owner-a', birthDate: '1991-03-10' };
const PREMIUM_BASIC_B = { nickname: 'owner-b', birthDate: '1984-07-22' };
const DRAFT_CLERK = 'user_harness_draft_claim_a';
const REVEAL_TIMER_CAPTURE = '/test/harness/revealTimerCapture.js';

declare global {
  interface Window {
    __m55OwnerHarness?: {
      setClerk: (snapshot: { isLoaded: boolean; userId: string | null }) => void;
      getMountCount: () => number;
    };
    __m55PremiumOwnerHarness?: {
      setClerk: (snapshot: { isLoaded: boolean; userId: string | null }) => void;
    };
    __m55DraftClaimHarness?: {
      setClerk: (snapshot: { isLoaded: boolean; userId: string | null }) => void;
      queueDtrDraftSync: (userId: string | null, profile: DtrDraftSyncPayload) => void;
      isDtrDraftAuthEpochCurrent: (userId: string | null | undefined, epoch: number) => boolean;
      getAuthEpoch: () => number;
    };
    __m55HarnessCaptureRevealTimers?: boolean;
    __m55HarnessPendingRevealCallbacks?: Array<() => void>;
    __m55StaleProfileOnValidSubmit?: () => void;
    __m55StaleProfileEditSave?: () => void;
  }
}

let browser: Browser;
let httpServer: Server;
let baseUrl = '';

function installNodeBrowserShim(deviceId: string): void {
  const local = new Map<string, string>();
  const session = new Map<string, string>();
  local.set('m55_device_id_v1', deviceId);
  Object.defineProperty(globalThis, 'window', {
    value: { dispatchEvent: () => true },
    configurable: true,
    writable: true,
  });
  Object.defineProperty(globalThis, 'localStorage', {
    value: {
      getItem: (k: string) => local.get(k) ?? null,
      setItem: (k: string, v: string) => local.set(k, v),
      removeItem: (k: string) => local.delete(k),
    },
    configurable: true,
    writable: true,
  });
  Object.defineProperty(globalThis, 'sessionStorage', {
    value: {
      getItem: (k: string) => session.get(k) ?? null,
      setItem: (k: string, v: string) => session.set(k, v),
      removeItem: (k: string) => session.delete(k),
    },
    configurable: true,
    writable: true,
  });
  Object.defineProperty(globalThis, 'fetch', {
    value: async () => ({ ok: true, json: async () => ({ ok: true }) }),
    configurable: true,
    writable: true,
  });
}

function seedGuestResultInNode(deviceId: string): string {
  installNodeBrowserShim(deviceId);
  resetCalendarBundleCacheForTests();
  ProfileRepository.save(null, GUEST_BASIC);
  const committed = commitFreeResult(emptyPersistedFunnel(), GUEST_BASIC, ANSWERS);
  assert.ok(committed);
  writePersistedFunnel(committed!, null);
  ensureSealedCoreResult(null, GUEST_BASIC);
  return buildFreeResultFingerprint(GUEST_BASIC, ANSWERS);
}

async function startStaticServer(): Promise<void> {
  httpServer = createServer(async (req, res) => {
    const pathname = decodeURIComponent((req.url ?? '/').split('?')[0]!);
    const allowedPaths = new Set([
      HARNESS_HTML,
      HARNESS_BUNDLE,
      PREMIUM_HARNESS_HTML,
      PREMIUM_HARNESS_BUNDLE,
      DRAFT_CLAIM_HTML,
      DRAFT_CLAIM_BUNDLE,
      REVEAL_TIMER_CAPTURE,
    ]);
    const allowed = allowedPaths.has(pathname) ? join(ROOT, pathname) : null;
    if (!allowed) {
      res.writeHead(403);
      res.end('forbidden');
      return;
    }
    try {
      const body = await readFile(allowed);
      const mime =
        extname(allowed) === '.html' ? 'text/html; charset=utf-8' : 'application/javascript; charset=utf-8';
      res.writeHead(200, { 'Content-Type': mime });
      res.end(body);
    } catch {
      res.writeHead(404);
      res.end('not found');
    }
  });
  await new Promise<void>((resolve) => {
    httpServer.listen(PORT, '127.0.0.1', resolve);
  });
  baseUrl = `http://127.0.0.1:${PORT}`;
}

async function openHarness(page: Page): Promise<void> {
  await page.goto(`${baseUrl}/test/harness/ownerTransitionHarness.html`, {
    waitUntil: 'domcontentloaded',
  });
  await page.waitForFunction(() => Boolean(window.__m55OwnerHarness));
}

async function setClerk(page: Page, snap: { isLoaded: boolean; userId: string | null }): Promise<void> {
  await page.evaluate((s) => window.__m55OwnerHarness!.setClerk(s), snap);
}

async function openPremiumHarness(page: Page): Promise<void> {
  await page.goto(`${baseUrl}${PREMIUM_HARNESS_HTML}`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => Boolean(window.__m55PremiumOwnerHarness));
}

async function setPremiumClerk(
  page: Page,
  snap: { isLoaded: boolean; userId: string | null },
): Promise<void> {
  await page.evaluate((s) => window.__m55PremiumOwnerHarness!.setClerk(s), snap);
}

async function openDraftClaimHarness(page: Page): Promise<void> {
  await page.goto(`${baseUrl}${DRAFT_CLAIM_HTML}`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => Boolean(window.__m55DraftClaimHarness));
}

async function submitGuestProfileIntake(
  page: Page,
  nick: string,
  year: string,
  month: string,
  day: string,
): Promise<void> {
  await page.getByTestId('m55-free-profile-nickname').fill(nick);
  await page.locator('input[aria-label="年"]').fill(year);
  await page.locator('input[aria-label="月"]').fill(month);
  await page.locator('input[aria-label="日"]').fill(day);
  await page.getByTestId('m55-core-start-intake').click();
}

/** Capture real CoreFreeSegmentedDobFields onValidSubmit (stale React closure) while guest intake is mounted. */
async function captureStaleProfileOnValidSubmit(page: Page, birthDateIso: string): Promise<void> {
  await page.evaluate(
    `(iso) => {
      function fiberFromDom(node) {
        if (!node) return null;
        const key = Object.keys(node).find((k) => k.startsWith('__reactFiber$'));
        return key ? node[key] : null;
      }
      function walkFiberReturn(fiber, name) {
        let cur = fiber;
        while (cur) {
          if (cur.type && cur.type.name === name) return cur;
          cur = cur.return;
        }
        return null;
      }
      function findChildFiber(fiber, name) {
        const stack = fiber && fiber.child ? [fiber.child] : [];
        while (stack.length > 0) {
          const cur = stack.pop();
          if (cur.type && cur.type.name === name) return cur;
          if (cur.sibling) stack.push(cur.sibling);
          if (cur.child) stack.push(cur.child);
        }
        return null;
      }
      const form = document.querySelector('[data-testid="m55-core-start-intake"]')?.closest('form');
      if (!form) throw new Error('profile intake form missing');
      const formFiber = fiberFromDom(form);
      const intakeFiber = walkFiberReturn(formFiber, 'CoreFreeProfileIntakeSection');
      if (!intakeFiber) throw new Error('CoreFreeProfileIntakeSection fiber missing');
      const dobFiber = findChildFiber(intakeFiber, 'CoreFreeSegmentedDobFields');
      const onValidSubmit = dobFiber && dobFiber.memoizedProps && dobFiber.memoizedProps.onValidSubmit;
      if (!onValidSubmit) throw new Error('onValidSubmit missing');
      window.__m55StaleProfileOnValidSubmit = () => onValidSubmit(iso);
    }`,
    birthDateIso,
  );
}

async function invokeStaleProfileOnValidSubmit(page: Page): Promise<void> {
  await page.evaluate(() => {
    window.__m55StaleProfileOnValidSubmit?.();
  });
}

async function captureStaleProfileEditSave(page: Page): Promise<void> {
  await page.evaluate(
    `() => {
      function fiberFromDom(node) {
        if (!node) return null;
        const key = Object.keys(node).find((k) => k.startsWith('__reactFiber$'));
        return key ? node[key] : null;
      }
      const btn = document.querySelector('[data-testid="m55-birth-intake-start"]');
      if (!btn) throw new Error('birth intake start missing');
      const btnFiber = fiberFromDom(btn);
      const onClick = btnFiber && btnFiber.memoizedProps && btnFiber.memoizedProps.onClick;
      if (!onClick) throw new Error('edit save onClick missing');
      window.__m55StaleProfileEditSave = onClick;
    }`,
  );
}

async function invokeStaleProfileEditSave(page: Page): Promise<void> {
  await page.evaluate(() => {
    window.__m55StaleProfileEditSave?.();
  });
}

async function answerAllFreeQuestions(page: Page): Promise<void> {
  for (let i = 0; i < 5; i++) {
    await page.locator('[data-testid="m55-free-questionnaire"] button[aria-label^="1."]').first().click();
    const testId = i === 4 ? 'm55-free-generate-result' : 'm55-free-next-question';
    await page.getByTestId(testId).click();
  }
}

async function resultNavVisible(page: Page): Promise<boolean> {
  return page.getByTestId('m55-free-result-section-nav').isVisible().catch(() => false);
}

type SeedPayload = {
  deviceId: string;
  guestFp: string;
  guestBasic: typeof GUEST_BASIC;
  clerkId: string;
  clerkBasic: typeof GUEST_BASIC;
  guestAnswers: typeof ANSWERS;
  clerkFunnelJson?: string | null;
  clerkProfileJson?: string | null;
};

function guestResultInitScript(payload: SeedPayload): void {
  const {
    deviceId,
    guestFp,
    guestBasic,
    clerkId,
    guestAnswers,
    clerkFunnelJson,
    clerkProfileJson,
  } = payload;
  localStorage.setItem('m55_device_id_v1', deviceId);
  localStorage.setItem(
    `m55_profile_v1_${deviceId}`,
    JSON.stringify({ nickname: guestBasic.nickname, birthDate: guestBasic.birthDate }),
  );
  if (clerkProfileJson) {
    localStorage.setItem(`m55_profile_v1_${clerkId}`, clerkProfileJson);
  }
  sessionStorage.setItem(
    `m55_self_funnel_v1__${deviceId}`,
    JSON.stringify({
      schemaVersion: 1,
      draftFreeAnswers: guestAnswers,
      committedFreeAnswers: guestAnswers,
      freeResultFingerprint: guestFp,
      questionIndex: 4,
      generationCount: 1,
    }),
  );
  if (clerkFunnelJson) {
    sessionStorage.setItem(`m55_self_funnel_v1__${clerkId}`, clerkFunnelJson);
  }
}

describe('CoreEssencePanel owner transition — real React harness', () => {
  before(async () => {
    execSync('node scripts/build-core-owner-harness.mjs', { cwd: ROOT, stdio: 'pipe' });
    await startStaticServer();
    browser = await chromium.launch();
  });

  after(async () => {
    await browser?.close();
    await new Promise<void>((resolve) => httpServer.close(() => resolve()));
  });

  it('Case 1: guest RESULT → distinct clerk — no mixed-owner result nav during rebound', async () => {
    const guestFp = seedGuestResultInNode(DEVICE_ID);
    const page = await browser.newPage();
    await page.addInitScript(guestResultInitScript, {
      deviceId: DEVICE_ID,
      guestFp,
      guestBasic: GUEST_BASIC,
      clerkId: CLERK_A,
      clerkBasic: CLERK_BASIC,
      guestAnswers: ANSWERS,
      clerkFunnelJson: null,
      clerkProfileJson: JSON.stringify(CLERK_BASIC),
    });

    await openHarness(page);
    await setClerk(page, { isLoaded: true, userId: null });
    await page.waitForFunction(() => {
      const el = document.querySelector('[data-testid="m55-free-result-section-nav"]');
      return Boolean(el);
    }, { timeout: 8000 });

    await setClerk(page, { isLoaded: false, userId: CLERK_A });
    await setClerk(page, { isLoaded: true, userId: CLERK_A });

    let sawGuestResultNavDuringClerkTransition = false;
    for (let i = 0; i < 15; i++) {
      if (await resultNavVisible(page)) {
        const dob = await page.getByTestId('m55-free-result-dob-summary').textContent().catch(() => '');
        if (dob?.includes('1992')) sawGuestResultNavDuringClerkTransition = true;
      }
      await page.waitForTimeout(50);
    }
    assert.equal(sawGuestResultNavDuringClerkTransition, false);
    await page.waitForTimeout(300);
    assert.equal(
      await resultNavVisible(page),
      false,
      'must not show free result nav for distinct clerk without owned answers',
    );
    const dobSummary = await page.getByTestId('m55-free-result-dob-summary').textContent().catch(() => '');
    if (dobSummary) {
      assert.match(dobSummary, /1983/);
      assert.doesNotMatch(dobSummary, /1992/);
    }
    await page.close();
  });

  it('Case 2: same nickname/DOB on two clerks — foreign scoped blob not restored', async () => {
    const fp = buildFreeResultFingerprint(SHARED_BASIC, ANSWERS);
    const funnelBlob = JSON.stringify({
      schemaVersion: 1,
      draftFreeAnswers: ANSWERS,
      committedFreeAnswers: ANSWERS,
      freeResultFingerprint: fp,
      questionIndex: 4,
      generationCount: 1,
    });
    const page = await browser.newPage();
    await page.addInitScript(
      ({ deviceId, clerkA, clerkB, shared, funnelBlob }) => {
        localStorage.setItem('m55_device_id_v1', deviceId);
        localStorage.setItem(`m55_profile_v1_${clerkA}`, JSON.stringify(shared));
        localStorage.setItem(`m55_profile_v1_${clerkB}`, JSON.stringify(shared));
        sessionStorage.setItem(`m55_self_funnel_v1__${clerkA}`, funnelBlob);
      },
      { deviceId: DEVICE_ID, clerkA: CLERK_A, clerkB: CLERK_B, shared: SHARED_BASIC, funnelBlob },
    );
    await openHarness(page);
    await setClerk(page, { isLoaded: true, userId: CLERK_B });
    await page.waitForTimeout(800);
    assert.equal(await resultNavVisible(page), false);
    await page.close();
  });

  it('Case 3: clerk with authoritative saved answers shows RESULT', async () => {
    const fp = buildFreeResultFingerprint(CLERK_BASIC, ANSWERS);
    const page = await browser.newPage();
    await page.addInitScript(
      ({ deviceId, clerkId, clerkBasic, fp, answers }) => {
        localStorage.setItem('m55_device_id_v1', deviceId);
        localStorage.setItem(`m55_profile_v1_${clerkId}`, JSON.stringify(clerkBasic));
        sessionStorage.setItem(
          `m55_self_funnel_v1__${clerkId}`,
          JSON.stringify({
            schemaVersion: 1,
            draftFreeAnswers: answers,
            committedFreeAnswers: answers,
            freeResultFingerprint: fp,
            questionIndex: 4,
            generationCount: 1,
          }),
        );
      },
      { deviceId: DEVICE_ID, clerkId: CLERK_A, clerkBasic: CLERK_BASIC, fp, answers: ANSWERS },
    );
    await openHarness(page);
    await setClerk(page, { isLoaded: true, userId: CLERK_A });
    await page.waitForFunction(
      () => document.querySelector('[data-testid="m55-free-result-section-nav"]') !== null,
      { timeout: 8000 },
    );
    await page.close();
  });

  it('Case 4: sealed-capable profile without committed answers — no fabricated result nav', async () => {
    const page = await browser.newPage();
    await page.addInitScript(({ deviceId, clerkId, clerkBasic }) => {
      localStorage.setItem('m55_device_id_v1', deviceId);
      localStorage.setItem(`m55_profile_v1_${clerkId}`, JSON.stringify(clerkBasic));
      sessionStorage.setItem(
        `m55_self_funnel_v1__${clerkId}`,
        JSON.stringify({
          schemaVersion: 1,
          draftFreeAnswers: {},
          committedFreeAnswers: null,
          freeResultFingerprint: null,
          questionIndex: 0,
          generationCount: 0,
        }),
      );
    }, { deviceId: DEVICE_ID, clerkId: CLERK_A, clerkBasic: CLERK_BASIC });
    await openHarness(page);
    await setClerk(page, { isLoaded: true, userId: CLERK_A });
    await page.waitForTimeout(800);
    assert.equal(await resultNavVisible(page), false);
    await page.close();
  });

  it('Case 5: guest-to-empty-clerk promotion restores RESULT', async () => {
    const guestFp = buildFreeResultFingerprint(GUEST_BASIC, ANSWERS);
    const page = await browser.newPage();
    await page.addInitScript(guestResultInitScript, {
      deviceId: DEVICE_ID,
      guestFp,
      guestBasic: GUEST_BASIC,
      clerkId: CLERK_A,
      clerkBasic: GUEST_BASIC,
      guestAnswers: ANSWERS,
      clerkFunnelJson: null,
      clerkProfileJson: null,
    });
    await openHarness(page);
    await setClerk(page, { isLoaded: true, userId: null });
    await setClerk(page, { isLoaded: true, userId: CLERK_A });
    await page.waitForFunction(
      () => document.querySelector('[data-testid="m55-free-result-section-nav"]') !== null,
      { timeout: 8000 },
    );
    await page.close();
  });

  it('Case 6: clerk with committed funnel — guest promotion does not overwrite', async () => {
    const clerkAnswers = { ...ANSWERS, 'free.primary_theme': 'free.primary_theme.relation' };
    const clerkFp = buildFreeResultFingerprint(GUEST_BASIC, clerkAnswers);
    const guestFp = buildFreeResultFingerprint(GUEST_BASIC, ANSWERS);
    const page = await browser.newPage();
    await page.addInitScript(
      ({ deviceId, clerkId, guestBasic, guestFp, clerkFp, guestAnswers, clerkAnswers }) => {
        localStorage.setItem('m55_device_id_v1', deviceId);
        localStorage.setItem(
          `m55_profile_v1_${deviceId}`,
          JSON.stringify(guestBasic),
        );
        localStorage.setItem(`m55_profile_v1_${clerkId}`, JSON.stringify(guestBasic));
        sessionStorage.setItem(
          `m55_self_funnel_v1__${deviceId}`,
          JSON.stringify({
            schemaVersion: 1,
            draftFreeAnswers: guestAnswers,
            committedFreeAnswers: guestAnswers,
            freeResultFingerprint: guestFp,
            questionIndex: 4,
            generationCount: 1,
          }),
        );
        sessionStorage.setItem(
          `m55_self_funnel_v1__${clerkId}`,
          JSON.stringify({
            schemaVersion: 1,
            draftFreeAnswers: clerkAnswers,
            committedFreeAnswers: clerkAnswers,
            freeResultFingerprint: clerkFp,
            questionIndex: 4,
            generationCount: 1,
          }),
        );
      },
      {
        deviceId: DEVICE_ID,
        clerkId: CLERK_A,
        guestBasic: GUEST_BASIC,
        guestFp,
        clerkFp,
        guestAnswers: ANSWERS,
        clerkAnswers: clerkAnswers,
      },
    );
    await openHarness(page);
    await setClerk(page, { isLoaded: true, userId: CLERK_A });
    await page.waitForFunction(
      () => document.querySelector('[data-testid="m55-free-result-section-nav"]') !== null,
      { timeout: 8000 },
    );
    const scopedAfter = await page.evaluate(
      (clerkId) => sessionStorage.getItem(`m55_self_funnel_v1__${clerkId}`),
      CLERK_A,
    );
    assert.ok(scopedAfter?.includes('free.primary_theme.relation'));
    assert.doesNotMatch(scopedAfter ?? '', /free\.primary_theme\.work/);
    await page.close();
  });

  it('Case 7: clerk rebound clears stale in-memory result before foreign async settle', async () => {
    const guestFp = seedGuestResultInNode(DEVICE_ID);
    const page = await browser.newPage();
    await page.addInitScript(guestResultInitScript, {
      deviceId: DEVICE_ID,
      guestFp,
      guestBasic: GUEST_BASIC,
      clerkId: CLERK_A,
      clerkBasic: CLERK_BASIC,
      guestAnswers: ANSWERS,
      clerkFunnelJson: null,
      clerkProfileJson: JSON.stringify(CLERK_BASIC),
    });
    await openHarness(page);
    await setClerk(page, { isLoaded: true, userId: null });
    await page.waitForFunction(
      () => document.querySelector('[data-testid="m55-free-result-section-nav"]') !== null,
      { timeout: 8000 },
    );
    await setClerk(page, { isLoaded: false, userId: CLERK_A });
    await setClerk(page, { isLoaded: true, userId: CLERK_A });
    let sawGuestNav = false;
    for (let i = 0; i < 20; i++) {
      if (await resultNavVisible(page)) {
        const dob = await page.getByTestId('m55-free-result-dob-summary').textContent().catch(() => '');
        if (dob?.includes('1992')) sawGuestNav = true;
      }
      await page.waitForTimeout(50);
    }
    assert.equal(sawGuestNav, false);
    await page.close();
  });

  it('Case A: Premium intro/context first commit after owner switch does not show A view', async () => {
    resetCalendarBundleCacheForTests();
    installNodeBrowserShim(DEVICE_ID);
    const fpA = buildFreeResultFingerprint(PREMIUM_BASIC_A, ANSWERS);
    const fpB = buildFreeResultFingerprint(PREMIUM_BASIC_B, ANSWERS);
    const traitA = resolveTraitIdentity(
      ensureSealedCoreResult(CLERK_A, PREMIUM_BASIC_A).stemLaneIndex,
    )!.traitName;
    const traitB = resolveTraitIdentity(
      ensureSealedCoreResult(CLERK_B, PREMIUM_BASIC_B).stemLaneIndex,
    )!.traitName;
    assert.notEqual(traitA, traitB);

    const page = await browser.newPage();
    await page.addInitScript(
      ({ deviceId, clerkA, clerkB, basicA, basicB, fpA, fpB, answers }) => {
        localStorage.setItem('m55_device_id_v1', deviceId);
        localStorage.setItem(`m55_profile_v1_${clerkA}`, JSON.stringify(basicA));
        localStorage.setItem(`m55_profile_v1_${clerkB}`, JSON.stringify(basicB));
        sessionStorage.setItem(
          `m55_self_funnel_v1__${clerkA}`,
          JSON.stringify({
            schemaVersion: 1,
            draftFreeAnswers: answers,
            committedFreeAnswers: answers,
            freeResultFingerprint: fpA,
            questionIndex: 4,
            generationCount: 1,
          }),
        );
        sessionStorage.setItem(
          `m55_self_funnel_v1__${clerkB}`,
          JSON.stringify({
            schemaVersion: 1,
            draftFreeAnswers: answers,
            committedFreeAnswers: answers,
            freeResultFingerprint: fpB,
            questionIndex: 4,
            generationCount: 1,
          }),
        );
      },
      {
        deviceId: DEVICE_ID,
        clerkA: CLERK_A,
        clerkB: CLERK_B,
        basicA: PREMIUM_BASIC_A,
        basicB: PREMIUM_BASIC_B,
        fpA,
        fpB,
        answers: ANSWERS,
      },
    );

    await openPremiumHarness(page);
    await setPremiumClerk(page, { isLoaded: true, userId: CLERK_A });
    await page.waitForSelector('[data-testid="m55-dtr-lp-continuity"]', { timeout: 8000 });
    const introOwnerA = await page.getByTestId('m55-dtr-lp-continuity').getAttribute('data-m55-premium-owner-key');
    assert.equal(introOwnerA?.includes(CLERK_A), true);

    await setPremiumClerk(page, { isLoaded: false, userId: CLERK_B });
    await setPremiumClerk(page, { isLoaded: true, userId: CLERK_B });

    let leakedA = false;
    for (let i = 0; i < 12; i++) {
      const html = await page.locator('[data-testid="m55-premium-owner-harness-root"]').innerHTML();
      if (html.includes(traitA) && !html.includes(traitB)) leakedA = true;
      const intro = await page.getByTestId('m55-dtr-lp-continuity').isVisible().catch(() => false);
      const strip = await page.getByTestId('m55-paid-result-context').isVisible().catch(() => false);
      if (intro || strip) {
        if (html.includes(traitA)) leakedA = true;
      }
      await page.waitForTimeout(30);
    }
    assert.equal(leakedA, false);
    await page.waitForSelector('[data-testid="m55-paid-result-context"]', { timeout: 8000 });
    const stripHtml = await page.getByTestId('m55-paid-result-context').innerHTML();
    assert.match(stripHtml, new RegExp(traitB));
    assert.doesNotMatch(stripHtml, new RegExp(traitA));
    await page.close();
  });

  it('Case F: delayed reveal callback from A does not commit after B switch', async () => {
    const page = await browser.newPage();
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.addInitScript(({ deviceId, guestBasic, clerkId, clerkBasic }) => {
      localStorage.setItem('m55_device_id_v1', deviceId);
      localStorage.setItem(`m55_profile_v1_${deviceId}`, JSON.stringify(guestBasic));
      localStorage.setItem(`m55_profile_v1_${clerkId}`, JSON.stringify(clerkBasic));
      sessionStorage.setItem(
        `m55_self_funnel_v1__${deviceId}`,
        JSON.stringify({
          schemaVersion: 1,
          draftFreeAnswers: {},
          committedFreeAnswers: null,
          freeResultFingerprint: null,
          questionIndex: 0,
          generationCount: 0,
        }),
      );
    }, {
      deviceId: DEVICE_ID,
      guestBasic: GUEST_BASIC,
      clerkId: CLERK_B,
      clerkBasic: CLERK_BASIC,
    });

    await openHarness(page);
    await setClerk(page, { isLoaded: true, userId: null });
    await page.waitForSelector('[data-testid="m55-free-journey-task"]', { timeout: 8000 });
    await page.evaluate(() => {
      window.__m55HarnessCaptureRevealTimers = true;
      if (window.__m55HarnessPendingRevealCallbacks) {
        window.__m55HarnessPendingRevealCallbacks.length = 0;
      }
    });
    await answerAllFreeQuestions(page);
    await page.waitForSelector('[data-testid="m55-free-reveal-transition"]', { timeout: 8000 });

    await setClerk(page, { isLoaded: false, userId: CLERK_B });
    await setClerk(page, { isLoaded: true, userId: CLERK_B });
    await page.waitForSelector('[data-testid="m55-free-journey-task"]', { timeout: 8000 });
    await answerAllFreeQuestions(page);
    await page.waitForSelector('[data-testid="m55-free-reveal-transition"]', { timeout: 8000 });

    const staleAReleased = await page.evaluate(() => {
      const pending = window.__m55HarnessPendingRevealCallbacks ?? [];
      const first = pending.shift();
      if (!first) return false;
      first();
      return true;
    });
    assert.equal(staleAReleased, true);

    await page.waitForTimeout(300);
    assert.equal(await resultNavVisible(page), false);
    const guestFunnel = await page.evaluate((deviceId) => {
      const raw = sessionStorage.getItem(`m55_self_funnel_v1__${deviceId}`);
      return raw ? JSON.parse(raw) : null;
    }, DEVICE_ID);
    assert.equal(guestFunnel?.committedFreeAnswers, null);
    assert.equal(guestFunnel?.freeResultFingerprint, null);
    const clerkBFunnel = await page.evaluate(
      (clerkId) => {
        const raw = sessionStorage.getItem(`m55_self_funnel_v1__${clerkId}`);
        return raw ? JSON.parse(raw) : null;
      },
      CLERK_B,
    );
    const bReleased = await page.evaluate(() => {
      const pending = window.__m55HarnessPendingRevealCallbacks ?? [];
      const next = pending.shift();
      if (!next) return false;
      next();
      return true;
    });
    assert.equal(bReleased, true);
    await page.waitForFunction(
      () => document.querySelector('[data-testid="m55-free-result-section-nav"]') !== null,
      { timeout: 8000 },
    );
    const clerkBDob = await page.getByTestId('m55-free-result-dob-summary').textContent();
    assert.match(clerkBDob ?? '', /1983/);
    await page.close();
  });

  it('Profile A: UNRESOLVED — no profile intake persistence or questionnaire', async () => {
    const page = await browser.newPage();
    let draftPosts = 0;
    await page.route('**/api/dtr/draft**', async (route) => {
      if (route.request().method() === 'POST') draftPosts += 1;
      await route.fulfill({ status: 200, body: JSON.stringify({ ok: true }) });
    });
    await page.addInitScript(({ deviceId }) => {
      localStorage.setItem('m55_device_id_v1', deviceId);
    }, { deviceId: DEVICE_ID });
    await openHarness(page);
    await setClerk(page, { isLoaded: false, userId: null });
    await page.waitForTimeout(400);
    assert.equal(
      await page.getByTestId('m55-core-profile-intake').isVisible().catch(() => false),
      false,
    );
    assert.equal(
      await page.getByTestId('m55-free-journey-task').isVisible().catch(() => false),
      false,
    );
    const storage = await page.evaluate((deviceId) => ({
      profile: localStorage.getItem(`m55_profile_v1_${deviceId}`),
      funnel: sessionStorage.getItem(`m55_self_funnel_v1__${deviceId}`),
    }), DEVICE_ID);
    assert.equal(storage.profile, null);
    assert.equal(storage.funnel, null);
    assert.equal(draftPosts, 0);
    await page.close();
  });

  it('Profile B: RESOLVED_GUEST — profile save, sync, and questionnaire', async () => {
    const page = await browser.newPage();
    let draftPosts = 0;
    await page.route('**/api/dtr/draft**', async (route) => {
      if (route.request().method() === 'POST') draftPosts += 1;
      await route.fulfill({ status: 200, body: JSON.stringify({ ok: true }) });
    });
    await page.addInitScript(({ deviceId }) => {
      localStorage.setItem('m55_device_id_v1', deviceId);
    }, { deviceId: DEVICE_ID });
    await openHarness(page);
    await setClerk(page, { isLoaded: true, userId: null });
    await page.waitForSelector('[data-testid="m55-core-profile-intake"]', { timeout: 8000 });
    await submitGuestProfileIntake(page, 'harness-guest', '1992', '12', '19');
    await page.waitForSelector('[data-testid="m55-free-journey-task"]', { timeout: 8000 });
    const storage = await page.evaluate((deviceId) => ({
      profile: localStorage.getItem(`m55_profile_v1_${deviceId}`),
    }), DEVICE_ID);
    assert.ok(storage.profile?.includes('harness-guest'));
    assert.equal(draftPosts, 1);
    await page.locator('[data-testid="m55-free-questionnaire"] button[aria-label^="1."]').first().click();
    const funnelAfterAnswer = await page.evaluate(
      (deviceId) => sessionStorage.getItem(`m55_self_funnel_v1__${deviceId}`),
      DEVICE_ID,
    );
    assert.ok(funnelAfterAnswer?.includes('free.start_style'));
    await page.close();
  });

  it('Profile C: UNRESOLVED then authenticated — no guest bleed before bound', async () => {
    const page = await browser.newPage();
    await page.addInitScript(({ deviceId }) => {
      localStorage.setItem('m55_device_id_v1', deviceId);
    }, { deviceId: DEVICE_ID });
    await openHarness(page);
    await setClerk(page, { isLoaded: false, userId: CLERK_A });
    await page.waitForTimeout(300);
    await setClerk(page, { isLoaded: true, userId: CLERK_A });
    await page.waitForSelector('[data-testid="m55-core-profile-intake"]', { timeout: 8000 });
    const clerkProfileBeforeSave = await page.evaluate(
      (clerkId) => localStorage.getItem(`m55_profile_v1_${clerkId}`),
      CLERK_A,
    );
    assert.equal(clerkProfileBeforeSave, null);
    await submitGuestProfileIntake(page, 'clerk-a', '1983', '02', '28');
    await page.waitForSelector('[data-testid="m55-free-journey-task"]', { timeout: 8000 });
    const guestProfile = await page.evaluate(
      (deviceId) => localStorage.getItem(`m55_profile_v1_${deviceId}`),
      DEVICE_ID,
    );
    assert.equal(guestProfile, null);
    const clerkProfile = await page.evaluate(
      (clerkId) => localStorage.getItem(`m55_profile_v1_${clerkId}`),
      CLERK_A,
    );
    assert.ok(clerkProfile?.includes('clerk-a'));
    await page.close();
  });

  it('Profile E: held stale profile onValidSubmit after UNRESOLVED does not persist or transition', async () => {
    const page = await browser.newPage();
    let draftPosts = 0;
    await page.route('**/api/dtr/draft**', async (route) => {
      if (route.request().method() === 'POST') draftPosts += 1;
      await route.fulfill({ status: 200, body: JSON.stringify({ ok: true }) });
    });
    await page.addInitScript(({ deviceId }) => {
      localStorage.setItem('m55_device_id_v1', deviceId);
    }, { deviceId: DEVICE_ID });
    await openHarness(page);
    await setClerk(page, { isLoaded: true, userId: null });
    await page.waitForSelector('[data-testid="m55-core-profile-intake"]', { timeout: 8000 });
    await page.getByTestId('m55-free-profile-nickname').fill('stale-guest');
    await page.locator('input[aria-label="年"]').fill('1992');
    await page.locator('input[aria-label="月"]').fill('12');
    await page.locator('input[aria-label="日"]').fill('19');
    await captureStaleProfileOnValidSubmit(page, '1992-12-19');

    await setClerk(page, { isLoaded: false, userId: CLERK_B });
    await page.waitForTimeout(300);
    assert.equal(
      await page.getByTestId('m55-core-profile-intake').isVisible().catch(() => false),
      false,
    );

    const draftPostsBeforeReplay = draftPosts;
    await invokeStaleProfileOnValidSubmit(page);
    await page.waitForTimeout(200);

    await setClerk(page, { isLoaded: true, userId: CLERK_B });
    await page.waitForSelector('[data-testid="m55-core-profile-intake"]', { timeout: 8000 });

    const guestLeak = await page.evaluate(
      (deviceId) => localStorage.getItem(`m55_profile_v1_${deviceId}`),
      DEVICE_ID,
    );
    assert.equal(guestLeak, null);
    assert.doesNotMatch(guestLeak ?? '', /stale-guest/);
    const clerkBeforeBoundSave = await page.evaluate(
      (clerkId) => localStorage.getItem(`m55_profile_v1_${clerkId}`),
      CLERK_B,
    );
    assert.equal(clerkBeforeBoundSave, null);
    assert.equal(
      await page.getByTestId('m55-free-journey-task').isVisible().catch(() => false),
      false,
    );
    assert.equal(draftPosts, draftPostsBeforeReplay);
    await page.close();
  });

  it('Profile E2: A→B→A does not revive stale guest profile save operation', async () => {
    const page = await browser.newPage();
    await page.addInitScript(({ deviceId }) => {
      localStorage.setItem('m55_device_id_v1', deviceId);
    }, { deviceId: DEVICE_ID });
    await openHarness(page);
    await setClerk(page, { isLoaded: true, userId: null });
    await page.waitForSelector('[data-testid="m55-core-profile-intake"]', { timeout: 8000 });
    await page.getByTestId('m55-free-profile-nickname').fill('stale-guest');
    await page.locator('input[aria-label="年"]').fill('1992');
    await page.locator('input[aria-label="月"]').fill('12');
    await page.locator('input[aria-label="日"]').fill('19');
    await captureStaleProfileOnValidSubmit(page, '1992-12-19');

    await setClerk(page, { isLoaded: false, userId: CLERK_B });
    await setClerk(page, { isLoaded: true, userId: CLERK_B });
    await page.waitForSelector('[data-testid="m55-core-profile-intake"]', { timeout: 8000 });
    await invokeStaleProfileOnValidSubmit(page);
    await page.waitForTimeout(150);

    await setClerk(page, { isLoaded: false, userId: null });
    await setClerk(page, { isLoaded: true, userId: null });
    await page.waitForSelector('[data-testid="m55-core-profile-intake"]', { timeout: 8000 });
    await invokeStaleProfileOnValidSubmit(page);
    await page.waitForTimeout(150);

    const guestLeak = await page.evaluate(
      (deviceId) => localStorage.getItem(`m55_profile_v1_${deviceId}`),
      DEVICE_ID,
    );
    assert.equal(guestLeak, null);

    await submitGuestProfileIntake(page, 'fresh-guest', '1992', '12', '19');
    await page.waitForSelector('[data-testid="m55-free-journey-task"]', { timeout: 8000 });
    const guestSaved = await page.evaluate(
      (deviceId) => localStorage.getItem(`m55_profile_v1_${deviceId}`),
      DEVICE_ID,
    );
    assert.ok(guestSaved?.includes('fresh-guest'));
    await page.close();
  });

  it('Profile F: held stale profile edit save after UNRESOLVED does not persist or transition', async () => {
    const page = await browser.newPage();
    const staleDraftBodies: string[] = [];
    await page.route('**/api/dtr/draft**', async (route) => {
      if (route.request().method() === 'POST') {
        const body = route.request().postData() ?? '';
        if (body.includes('stale-edit')) staleDraftBodies.push(body);
      }
      await route.fulfill({ status: 200, body: JSON.stringify({ ok: true }) });
    });
    await page.addInitScript(({ deviceId }) => {
      localStorage.setItem('m55_device_id_v1', deviceId);
    }, { deviceId: DEVICE_ID });
    await openHarness(page);
    await setClerk(page, { isLoaded: true, userId: null });
    await page.waitForSelector('[data-testid="m55-core-profile-intake"]', { timeout: 8000 });
    await submitGuestProfileIntake(page, 'edit-base', '1992', '12', '19');
    await page.waitForSelector('[data-testid="m55-free-journey-task"]', { timeout: 8000 });
    await page.getByTestId('m55-free-profile-edit').click();
    await page.waitForSelector('[data-testid="m55-core-profile-edit-layer"]', { timeout: 8000 });
    await page.getByTestId('m55-core-profile-edit-layer').locator('input[name="nickname"]').fill('stale-edit');
    await captureStaleProfileEditSave(page);

    await setClerk(page, { isLoaded: false, userId: CLERK_B });
    await page.waitForFunction(
      () => document.querySelector('[data-testid="m55-core-profile-edit-layer"]') === null,
      { timeout: 8000 },
    );
    await page.waitForFunction(
      () => document.body.textContent?.includes('読み込み中') === true,
      { timeout: 8000 },
    );
    await invokeStaleProfileEditSave(page);
    await page.waitForTimeout(200);
    const guestAfterStale = await page.evaluate(
      (deviceId) => localStorage.getItem(`m55_profile_v1_${deviceId}`),
      DEVICE_ID,
    );
    assert.doesNotMatch(guestAfterStale ?? '', /stale-edit/);
    assert.equal(staleDraftBodies.length, 0);

    await setClerk(page, { isLoaded: true, userId: CLERK_B });
    await page.waitForTimeout(400);
    const guestProfile = await page.evaluate(
      (deviceId) => localStorage.getItem(`m55_profile_v1_${deviceId}`),
      DEVICE_ID,
    );
    assert.doesNotMatch(guestProfile ?? '', /stale-edit/);
    const clerkProfile = await page.evaluate(
      (clerkId) => localStorage.getItem(`m55_profile_v1_${clerkId}`),
      CLERK_B,
    );
    assert.doesNotMatch(clerkProfile ?? '', /stale-edit/);
    await page.close();
  });

  it('Profile G-edit: current owner profile edit save still persists', async () => {
    const page = await browser.newPage();
    await page.addInitScript(({ deviceId }) => {
      localStorage.setItem('m55_device_id_v1', deviceId);
    }, { deviceId: DEVICE_ID });
    await openHarness(page);
    await setClerk(page, { isLoaded: true, userId: null });
    await page.waitForSelector('[data-testid="m55-core-profile-intake"]', { timeout: 8000 });
    await submitGuestProfileIntake(page, 'edit-base', '1992', '12', '19');
    await page.waitForSelector('[data-testid="m55-free-journey-task"]', { timeout: 8000 });
    await page.getByTestId('m55-free-profile-edit').click();
    await page.waitForSelector('[data-testid="m55-core-profile-edit-layer"]', { timeout: 8000 });
    await page.getByTestId('m55-core-profile-edit-layer').locator('input[name="nickname"]').fill('edit-ok');
    await page.getByTestId('m55-birth-intake-start').click();
    await page.waitForSelector('[data-testid="m55-free-journey-task"]', { timeout: 8000 });
    const guestProfile = await page.evaluate(
      (deviceId) => localStorage.getItem(`m55_profile_v1_${deviceId}`),
      DEVICE_ID,
    );
    assert.ok(guestProfile?.includes('edit-ok'));
    await page.close();
  });

  it('Profile D: owner switch rejects stale guest save action', async () => {
    const page = await browser.newPage();
    await page.addInitScript(({ deviceId }) => {
      localStorage.setItem('m55_device_id_v1', deviceId);
    }, { deviceId: DEVICE_ID });
    await openHarness(page);
    await setClerk(page, { isLoaded: true, userId: null });
    await page.waitForSelector('[data-testid="m55-core-profile-intake"]', { timeout: 8000 });
    await page.getByTestId('m55-free-profile-nickname').fill('stale-guest');
    await setClerk(page, { isLoaded: false, userId: CLERK_B });
    await setClerk(page, { isLoaded: true, userId: CLERK_B });
    await page.waitForSelector('[data-testid="m55-core-profile-intake"]', { timeout: 8000 });
    const startDisabled = await page.getByTestId('m55-core-start-intake').isDisabled();
    assert.equal(startDisabled, false);
    await submitGuestProfileIntake(page, 'clerk-b', '1983', '02', '28');
    await page.waitForSelector('[data-testid="m55-free-journey-task"]', { timeout: 8000 });
    const guestLeak = await page.evaluate(
      (deviceId) => localStorage.getItem(`m55_profile_v1_${deviceId}`),
      DEVICE_ID,
    );
    assert.equal(guestLeak, null);
    assert.doesNotMatch(guestLeak ?? '', /stale-guest/);
    await page.close();
  });

  it('Case G: DraftClaim restores profile + free answers from deferred /me only', async () => {
    const page = await browser.newPage();
    let releaseMe!: () => void;
    const meDeferred = new Promise<void>((r) => {
      releaseMe = r;
    });

    let draftSyncPosts = 0;
    await page.route('**/api/dtr/draft**', async (route) => {
      const url = route.request().url();
      const method = route.request().method();
      if (url.endsWith('/claim') && method === 'POST') {
        await route.fulfill({ status: 200, body: JSON.stringify({ ok: true }) });
        return;
      }
      if (url.endsWith('/me') && method === 'GET') {
        await meDeferred;
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            draft: {
              nickname: 'claimed',
              birthDate: '1993-05-20',
              extraJson: { freeAnswerSet: ANSWERS },
            },
          }),
        });
        return;
      }
      if (method === 'POST' && /\/api\/dtr\/draft\/?$/.test(url.replace(/\?.*$/, ''))) {
        draftSyncPosts += 1;
        await route.fulfill({ status: 200, body: JSON.stringify({ ok: true }) });
        return;
      }
      await route.continue();
    });

    await page.addInitScript(({ deviceId }) => {
      localStorage.setItem('m55_device_id_v1', deviceId);
    }, { deviceId: DEVICE_ID });

    await openDraftClaimHarness(page);
    await page.evaluate((clerkId) => {
      window.__m55DraftClaimHarness!.setClerk({ isLoaded: true, userId: clerkId });
    }, DRAFT_CLERK);

    await page.waitForFunction(() => window.__m55DraftClaimHarness !== undefined);

    releaseMe();
    await page.waitForFunction(
      (clerkId) => {
        const profile = localStorage.getItem(`m55_profile_v1_${clerkId}`);
        const funnel = sessionStorage.getItem(`m55_self_funnel_v1__${clerkId}`);
        return Boolean(
          profile?.includes('claimed') &&
            funnel &&
            funnel.includes('free.primary_theme.work'),
        );
      },
      DRAFT_CLERK,
      { timeout: 8000 },
    );
    assert.ok(draftSyncPosts >= 1, 'DraftClaim profile save should enqueue at least one sync');
    await page.close();
  });

  it('Case C: DraftClaim tolerates same-owner profile save + queue during deferred /me', async () => {
    const page = await browser.newPage();
    let releaseMe!: () => void;
    const meDeferred = new Promise<void>((r) => {
      releaseMe = r;
    });

    await page.route('**/api/dtr/draft/**', async (route) => {
      const url = route.request().url();
      if (url.endsWith('/claim') && route.request().method() === 'POST') {
        await route.fulfill({ status: 200, body: JSON.stringify({ ok: true }) });
        return;
      }
      if (url.endsWith('/me') && route.request().method() === 'GET') {
        await meDeferred;
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            draft: {
              nickname: 'claimed',
              birthDate: '1993-05-20',
              extraJson: {
                freeAnswerSet: ANSWERS,
              },
            },
          }),
        });
        return;
      }
      await route.continue();
    });

    await page.addInitScript(({ deviceId, clerkId }) => {
      localStorage.setItem('m55_device_id_v1', deviceId);
      localStorage.setItem(
        `m55_profile_v1_${clerkId}`,
        JSON.stringify({ nickname: 'claimed', birthDate: '1993-05-20' }),
      );
    }, { deviceId: DEVICE_ID, clerkId: DRAFT_CLERK });

    await openDraftClaimHarness(page);
    await page.evaluate((clerkId) => {
      window.__m55DraftClaimHarness!.setClerk({ isLoaded: true, userId: clerkId });
    }, DRAFT_CLERK);

    await page.waitForFunction(() => window.__m55DraftClaimHarness !== undefined);
    const claimEpoch = await page.evaluate((clerkId) => {
      const tools = window.__m55DraftClaimHarness!;
      return tools.getAuthEpoch();
    }, DRAFT_CLERK);

    const epochStillValid = await page.evaluate(
      ({ clerkId, epoch }) =>
        window.__m55DraftClaimHarness!.isDtrDraftAuthEpochCurrent(clerkId, epoch),
      { clerkId: DRAFT_CLERK, epoch: claimEpoch },
    );
    assert.equal(epochStillValid, true);

    await page.evaluate(
      ({ clerkId }) => {
        window.__m55DraftClaimHarness!.queueDtrDraftSync(clerkId, {
          nickname: 'claimed',
          birthDate: '1993-05-20',
          extraJson: { freeAnswerSet: { ping: '1' } },
        });
      },
      { clerkId: DRAFT_CLERK },
    );

    const epochAfterQueue = await page.evaluate(
      ({ clerkId, epoch }) =>
        window.__m55DraftClaimHarness!.isDtrDraftAuthEpochCurrent(clerkId, epoch),
      { clerkId: DRAFT_CLERK, epoch: claimEpoch },
    );
    assert.equal(epochAfterQueue, true);

    releaseMe();
    await page.waitForFunction(
      (clerkId) => {
        const raw = sessionStorage.getItem(`m55_self_funnel_v1__${clerkId}`);
        return Boolean(raw && raw.includes('committedFreeAnswers'));
      },
      DRAFT_CLERK,
      { timeout: 8000 },
    );
    const funnelJson = await page.evaluate(
      (clerkId) => sessionStorage.getItem(`m55_self_funnel_v1__${clerkId}`),
      DRAFT_CLERK,
    );
    assert.ok(funnelJson?.includes('free.primary_theme.work'));
    await page.close();
  });
});