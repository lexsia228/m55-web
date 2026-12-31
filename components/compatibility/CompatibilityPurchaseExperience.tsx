'use client';

import WaitScene from '../experience/WaitScene';
import { SignedIn, SignedOut, SignInButton, useUser } from '@clerk/nextjs';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import {
  capturePreAuthSessionJourneyCandidate,
  claimPreAuthSessionJourneyForUser,
  guestJourneyV3ToPurchaseJourney,
  purgeUnownedPairGuestSession,
  persistCompletedPairJourney,
  readCompatibilityGuestJourneyV3FromSession,
  readLastCompletedPairJourney,
  captureCheckoutTabIdentity,
  readPairOwnedStateIdentityForSession,
  readPairOwnedStateIdentityForUser,
  verifyCheckoutTabBindingStillCoherent,
  resolveSignedInPurchaseHandoff,
  resolveSignedOutPurchaseHandoff,
  type CompatibilityPurchaseHandoffResolution,
  type CompatibilityPurchaseJourney,
} from '../../lib/m55/compatibility/pairGuestClientStore';
import type { CompatibilityGuestJourneyV3 } from '../../lib/m55/compatibility/pairReadingGuestContract';
import { buildCompatibilityCurrentContextDisplayV2 } from '../../lib/m55/compatibility/currentContextContract.v2';
import type { CompatibilityCurrentContextAnswersV2 } from '../../lib/m55/compatibility/currentContextContract.v2';
import {
  M55_FUNNEL_EVENTS,
  trackFunnelAction,
  trackFunnelImpressionOnce,
} from '../../lib/m55/privacySafeFunnelAnalytics';
import styles from './CompatibilityPurchaseExperience.module.css';
import { fetchJsonWithTimeout, useBoundedReadiness } from '../../lib/m55/commercialUx/boundedAsync';
import BoundedRecoveryState from '../common/BoundedRecoveryState';
import { buildPairDisplayIdentity, isSpecificPairPartnerLabel } from '../../lib/m55/compatibility/pairDisplayIdentity';
import {
  classifyOwnedReportsRelativeToBaseline,
  clearPairPostPurchaseSuccessMarker,
  computeBoundedPollDelayMs,
  computeBoundedPollFetchTimeoutMs,
  extractOwnedReportIdsFromReportsApiPayload,
  readPairPostPurchaseSuccessMarker,
  writePairPostPurchaseSuccessMarker,
} from '../../lib/m55/compatibility/pairPostPurchaseSuccessTransition';
import {
  classifyPairOwnedState,
  parseCompatibilityCheckoutResponse,
  type PairOwnedStateClassification,
  type PairOwnedStateIdentityV1,
} from '../../lib/m55/compatibility/pairOwnedStateIdentity';

const PAIR_POST_PURCHASE_BASELINE_FETCH_MS = 3_000;
const PAIR_OWNED_STATE_LOOKUP_MS = 4_000;
const PAIR_POST_PURCHASE_SUCCESS_POLL_INTERVAL_MS = 1_500;
const PAIR_POST_PURCHASE_SUCCESS_POLL_DEADLINE_MS = 20_000;
const PAIR_POST_PURCHASE_SUCCESS_FETCH_MS = 5_000;

type PairPurchaseSuccessViewState = 'auth_loading' | 'processing' | 'ready' | 'manual';

type PreviewAuthState = 'signed_in' | 'signed_out' | 'redirecting';

const PREVIEW_CURRENT_CONTEXT: CompatibilityCurrentContextAnswersV2 = {
  expressionPace: 'words_soon',
  contactPace: 'steady_contact',
  focus: 'conversation_focus',
};

function ProductDetails() {
  return (
    <>
      <dl className={styles.details}>
        <div><dt>商品</dt><dd>二人の相性レポート</dd></div>
        <div>
          <dt>内容</dt>
          <dd>二人の相性レポート（6章）・追加読み解き1件</dd>
        </div>
        <div><dt>価格</dt><dd className={styles.price}>¥1,480（税込）</dd></div>
        <div><dt>支払</dt><dd>買い切り（一回払い）</dd></div>
        <div><dt>自動更新</dt><dd>なし</dd></div>
        <div><dt>提供時期</dt><dd>支払い確認後にマイページへ表示</dd></div>
        <div><dt>閲覧</dt><dd>購入したアカウントのマイページから保存・読み返し</dd></div>
        <div><dt>変更・取消</dt><dd>決済前は内容を見直せます</dd></div>
      </dl>
      <p className={styles.note}>
        このレポートは、関係を決めつけたり、改善を保証・予測したりするものではありません。
      </p>
      <p className={styles.privacy}>
        二人の生年月日と回答はレポート作成時に使用します。購入後のレポートは購入したアカウントに保存され、生年月日や回答IDは含まれません。相手への自動共有はありません。
      </p>
    </>
  );
}

function SignInBoundary() {
  return (
    <div className={styles.authBoundary} data-testid="compatibility-sign-in-boundary">
      <h2>購入にはログインが必要です</h2>
      <p>ログイン後も、このタブに入力状態を残したまま最終確認へ戻れます。</p>
      <SignInButton mode="modal">
        <button type="button" className={styles.primary}>
          ログインして購入を続ける
        </button>
      </SignInButton>
    </div>
  );
}

function PreviewSignInBoundary() {
  return (
    <div className={styles.authBoundary} data-testid="compatibility-sign-in-boundary">
      <h2>購入にはログインが必要です</h2>
      <p>ログイン後も、このタブに入力状態を残したまま最終確認へ戻れます。</p>
      <button type="button" className={styles.primary}>ログインして購入を続ける</button>
    </div>
  );
}

export function CompatibilityPurchaseConfirmation({
  commerceEnabled,
  cancelled = false,
  previewAuthState,
  previewCurrentContext = PREVIEW_CURRENT_CONTEXT,
}: {
  commerceEnabled: boolean;
  cancelled?: boolean;
  previewAuthState?: PreviewAuthState;
  previewCurrentContext?: CompatibilityCurrentContextAnswersV2;
}) {
  const { user, isLoaded } = useUser();
  const preAuthSessionJourneyRef = useRef<CompatibilityGuestJourneyV3 | null>(null);
  const preAuthSessionCapturedRef = useRef(false);
  const preAuthSessionClaimedRef = useRef(false);
  const hasObservedSignedInIdentityRef = useRef(false);
  const [journey, setJourney] = useState<CompatibilityPurchaseJourney | null>(
    previewAuthState
      ? {
          input: { personA: '1990-01-01', personB: '1992-02-02' },
          relationStatusId: 'R2',
          currentContext: previewCurrentContext,
        }
      : null,
  );
  const [handoff, setHandoff] = useState<CompatibilityPurchaseHandoffResolution | 'pending'>(
    previewAuthState ? { kind: 'session', journey: {
      input: { personA: '1990-01-01', personB: '1992-02-02' },
      relationStatusId: 'R2',
      currentContext: previewCurrentContext,
    } } : 'pending',
  );
  const [loading, setLoading] = useState(previewAuthState === 'redirecting');
  const [error, setError] = useState('');
  const [legacyPartnerLabel, setLegacyPartnerLabel] = useState('');
  const [ownedState, setOwnedState] = useState<
    PairOwnedStateClassification | 'pending' | 'lookup_failed'
  >('pending');
  const checkoutInFlightRef = useRef(false);
  const checkoutTabIdentityRef = useRef<PairOwnedStateIdentityV1 | null>(null);
  const ownedLookupRequestIdRef = useRef(0);
  const authReadiness = useBoundedReadiness(Boolean(previewAuthState) || isLoaded);

  useEffect(() => {
    if (!previewAuthState) return;
    setJourney({
      input: { personA: '1990-01-01', personB: '1992-02-02' },
      relationStatusId: 'R2',
      currentContext: previewCurrentContext,
    });
    setLoading(previewAuthState === 'redirecting');
  }, [previewAuthState, previewCurrentContext]);

  useEffect(() => {
    if (previewAuthState) return;
    if (!isLoaded) return;

    const sessionStorageRef =
      typeof sessionStorage !== 'undefined' ? sessionStorage : null;
    const sessionJourneyV3 = readCompatibilityGuestJourneyV3FromSession(sessionStorageRef);
    const clerkUserId = user?.id ?? null;

    if (!clerkUserId) {
      if (!preAuthSessionCapturedRef.current) {
        preAuthSessionJourneyRef.current = capturePreAuthSessionJourneyCandidate(
          preAuthSessionJourneyRef.current,
          sessionJourneyV3,
          hasObservedSignedInIdentityRef.current,
        );
        preAuthSessionCapturedRef.current = true;
      }
      const resolution = resolveSignedOutPurchaseHandoff({
        sessionJourney: preAuthSessionJourneyRef.current
          ? guestJourneyV3ToPurchaseJourney(preAuthSessionJourneyRef.current)
          : null,
        hasObservedSignedInIdentity: hasObservedSignedInIdentityRef.current,
      });
      setHandoff(resolution);
      setJourney(
        resolution.kind === 'session' ? resolution.journey : null,
      );
    } else if (
      preAuthSessionJourneyRef.current &&
      !preAuthSessionClaimedRef.current
    ) {
      hasObservedSignedInIdentityRef.current = true;
      preAuthSessionClaimedRef.current = true;
      const resolution = claimPreAuthSessionJourneyForUser(
        clerkUserId,
        preAuthSessionJourneyRef.current,
        sessionStorageRef,
      );
      preAuthSessionJourneyRef.current = null;
      setHandoff(resolution);
      setJourney(resolution.journey);
    } else {
      hasObservedSignedInIdentityRef.current = true;
      purgeUnownedPairGuestSession(sessionStorageRef);
      const resolution = resolveSignedInPurchaseHandoff({
        clerkUserId,
        persistedJourney: readLastCompletedPairJourney(clerkUserId),
      });
      setHandoff(resolution);
      setJourney(
        resolution.kind === 'persisted' ? resolution.journey : null,
      );
    }

    trackFunnelImpressionOnce(
      M55_FUNNEL_EVENTS.compatibilityPurchaseView,
      'compatibility_purchase',
      'compatibility-purchase-view',
    );
  }, [previewAuthState, isLoaded, user?.id]);

  useEffect(() => {
    if (previewAuthState || !journey) {
      checkoutTabIdentityRef.current = null;
      return;
    }
    const sessionStorageRef =
      typeof sessionStorage !== 'undefined' ? sessionStorage : null;
    checkoutTabIdentityRef.current = captureCheckoutTabIdentity({
      clerkUserId: user?.id ?? null,
      sessionStorageRef,
      tabJourney: journey,
    });
  }, [previewAuthState, journey, user?.id]);

  useEffect(() => {
    if (previewAuthState) return;

    ownedLookupRequestIdRef.current += 1;
    const requestId = ownedLookupRequestIdRef.current;

    if (!isLoaded || !user?.id) {
      setOwnedState('pending');
      return () => {
        ownedLookupRequestIdRef.current += 1;
      };
    }
    if (
      handoff !== 'pending' &&
      handoff.kind !== 'session' &&
      handoff.kind !== 'persisted'
    ) {
      setOwnedState('pending');
      return () => {
        ownedLookupRequestIdRef.current += 1;
      };
    }
    if (!journey || !isSpecificPairPartnerLabel(journey.displayIdentity?.partnerLabel)) {
      setOwnedState('pending');
      return () => {
        ownedLookupRequestIdRef.current += 1;
      };
    }

    const sessionStorageRef =
      typeof sessionStorage !== 'undefined' ? sessionStorage : null;
    const identity =
      readPairOwnedStateIdentityForUser(user.id) ??
      readPairOwnedStateIdentityForSession(sessionStorageRef);
    if (!identity) {
      setOwnedState({ kind: 'unknown' });
      return () => {
        ownedLookupRequestIdRef.current += 1;
      };
    }

    setOwnedState('pending');

    void fetchJsonWithTimeout<unknown>(
      '/api/compatibility/reports',
      { credentials: 'include', cache: 'no-store' },
      PAIR_OWNED_STATE_LOOKUP_MS,
    )
      .then(({ response, data }) => {
        if (ownedLookupRequestIdRef.current !== requestId) return;
        if (!response.ok) {
          setOwnedState('lookup_failed');
          return;
        }
        setOwnedState(
          classifyPairOwnedState({
            currentIdentity: identity,
            reportsPayload: data,
          }),
        );
      })
      .catch(() => {
        if (ownedLookupRequestIdRef.current !== requestId) return;
        setOwnedState('lookup_failed');
      });

    return () => {
      ownedLookupRequestIdRef.current += 1;
    };
  }, [previewAuthState, isLoaded, user?.id, handoff, journey]);

  async function startCheckout() {
    if (!journey || !commerceEnabled || loading || checkoutInFlightRef.current) return;
    if (ownedState === 'pending' || ownedState === 'lookup_failed') return;
    if (ownedState.kind === 'exact_owned' || ownedState.kind === 'unknown') return;
    if (!isSpecificPairPartnerLabel(journey.displayIdentity?.partnerLabel)) {
      setError('購入する二人を区別するため、相手の短い呼び名を入力してください。');
      return;
    }
    if (previewAuthState) {
      setLoading(true);
      return;
    }
    const sessionStorageRef =
      typeof sessionStorage !== 'undefined' ? sessionStorage : null;
    const clerkUserId = user?.id ?? null;
    const identity = checkoutTabIdentityRef.current;
    if (
      !identity ||
      !verifyCheckoutTabBindingStillCoherent({
        clerkUserId,
        sessionStorageRef,
        tabJourney: journey,
        tabIdentity: identity,
      })
    ) {
      setError(
        'このタブの入力内容が別の画面と一致しません。ページを更新してから、もう一度お試しください。',
      );
      return;
    }

    checkoutInFlightRef.current = true;
    setLoading(true);
    setError('');
    trackFunnelAction(
      M55_FUNNEL_EVENTS.compatibilityCheckoutIntent,
      'compatibility_purchase',
    );
    try {

      const baselineReportsPromise = fetchJsonWithTimeout<{ reports?: { id?: unknown }[] }>(
        '/api/compatibility/reports',
        {
          credentials: 'include',
          cache: 'no-store',
        },
        PAIR_POST_PURCHASE_BASELINE_FETCH_MS,
      )
        .then(({ response, data }) => {
          if (!response.ok) return null;
          return extractOwnedReportIdsFromReportsApiPayload(data);
        })
        .catch(() => null);

      const checkoutPromise = fetchJsonWithTimeout<unknown>(
        '/api/compatibility/checkout',
        {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            personA: journey.input.personA,
            personB: journey.input.personB,
            relationStatusId: journey.relationStatusId,
            currentContext: journey.currentContext,
            displayIdentity: journey.displayIdentity
              ?? buildPairDisplayIdentity('', journey.relationStatusId),
            pairIdentityId: identity.pairIdentityId,
            paidContextId: identity.paidContextId,
          }),
        },
      );

      const [baselineReportIds, checkoutResult] = await Promise.all([
        baselineReportsPromise,
        checkoutPromise,
      ]);

      const { response, data } = checkoutResult;
      const parsedCheckout = parseCompatibilityCheckoutResponse(data);
      if (parsedCheckout?.kind === 'checkout_unknown') {
        setError('購入手続きを確認できませんでした。マイページで状況を確認するか、時間をおいてお試しください。');
        setLoading(false);
        checkoutInFlightRef.current = false;
        return;
      }
      if (!response.ok || !parsedCheckout) {
        throw new Error('checkout unavailable');
      }

      if (parsedCheckout.kind === 'already_owned') {
        window.location.assign(`/synastry/report/${parsedCheckout.reportId}`);
        return;
      }
      if (parsedCheckout.kind === 'checkout_in_progress') {
        setError('購入手続きを確認できませんでした。マイページで状況を確認するか、時間をおいてお試しください。');
        setLoading(false);
        checkoutInFlightRef.current = false;
        return;
      }
      if (parsedCheckout.kind !== 'checkout') {
        throw new Error('checkout unavailable');
      }

      if (clerkUserId && baselineReportIds !== null) {
        writePairPostPurchaseSuccessMarker(
          sessionStorageRef,
          clerkUserId,
          baselineReportIds,
        );
      } else {
        clearPairPostPurchaseSuccessMarker(sessionStorageRef);
      }

      trackFunnelAction(
        M55_FUNNEL_EVENTS.compatibilityCheckoutRedirect,
        'compatibility_purchase',
      );
      window.location.assign(parsedCheckout.url);
    } catch {
      setError('購入手続きを開始できませんでした。時間をおいてもう一度お試しください。');
      setLoading(false);
      checkoutInFlightRef.current = false;
    }
  }

  function completeLegacyPairIdentity() {
    if (!journey || !user?.id || !isSpecificPairPartnerLabel(legacyPartnerLabel)) {
      setError('本名ではなくても大丈夫です。相手を区別できる短い呼び名を入力してください。');
      return;
    }
    const displayIdentity = buildPairDisplayIdentity(
      legacyPartnerLabel,
      journey.relationStatusId,
    );
    const completedJourney = { ...journey, displayIdentity };
    persistCompletedPairJourney(sessionStorage, user.id, {
      version: 'journey_v3',
      input: completedJourney.input,
      relationStatusId: completedJourney.relationStatusId,
      answers: completedJourney.currentContext,
      displayIdentity,
    });
    setJourney(completedJourney);
    setError('');
  }

  if (!commerceEnabled) return null;

  const contextDisplay = journey
    ? buildCompatibilityCurrentContextDisplayV2(
      journey.currentContext,
      journey.relationStatusId,
    )
    : null;
  const purchaseIdentity = journey
    ? journey.displayIdentity ?? buildPairDisplayIdentity('', journey.relationStatusId)
    : null;
  const signedInContent = (
    <div className={styles.actionArea}>
      {authReadiness.timedOut ? (
        <BoundedRecoveryState
          title="購入内容を確認できませんでした"
          description="ログイン状態の確認に時間がかかっています。もう一度確認するか、無料結果へ戻れます。"
          onRetry={() => window.location.reload()}
          escapeHref="/synastry"
          escapeLabel="無料結果へ戻る"
        />
      ) : handoff === 'pending' || !isLoaded ? (
        <p className={styles.inputReady}>購入内容を準備しています…</p>
      ) : handoff.kind === 'session' || handoff.kind === 'persisted' ? (
        !isSpecificPairPartnerLabel(journey?.displayIdentity?.partnerLabel) ? (
          <div className={styles.identityCompletion} data-testid="compatibility-purchase-identity-completion">
            <h2>このレポートの相手を区別する</h2>
            <p>本名は不要です。短い呼び名は購入した非公開レポートに保存され、公開シェアには自動で含まれません。</p>
            <label htmlFor="compatibility-purchase-partner-label">相手の呼び名</label>
            <input
              id="compatibility-purchase-partner-label"
              type="text"
              required
              maxLength={24}
              value={legacyPartnerLabel}
              placeholder="例：Aさん、Y"
              autoComplete="off"
              onChange={(event) => setLegacyPartnerLabel(event.target.value)}
            />
            <button type="button" className={styles.primary} onClick={completeLegacyPairIdentity}>
              この呼び名で購入内容を確認する
            </button>
          </div>
        ) : ownedState === 'lookup_failed' ||
          (ownedState !== 'pending' && ownedState.kind === 'unknown') ? (
          <BoundedRecoveryState
            title="購入可否を確認できませんでした"
            description="所有状況を確認できないため、ここから新しい購入手続きは開始できません。マイページで確認するか、もう一度お試しください。"
            onRetry={() => window.location.reload()}
            escapeHref="/my"
            escapeLabel="マイページへ"
          />
        ) : ownedState !== 'pending' && ownedState.kind === 'exact_owned' ? (
          <>
            <div className={styles.personalization}>
              <strong>{purchaseIdentity?.selfLabel} × {purchaseIdentity?.partnerLabel}</strong>
              <span>この二人・この内容のレポートはすでに購入済みです。</span>
            </div>
            <Link
              className={styles.primaryLink}
              href={`/synastry/report/${ownedState.reportId}`}
            >
              購入済みレポートを開く
            </Link>
            <Link className={styles.quietLink} href="/my">マイページで見る</Link>
          </>
        ) : (
        <>
          <div className={styles.personalization}>
            <strong>{purchaseIdentity?.selfLabel} × {purchaseIdentity?.partnerLabel}</strong>
            <span>現在の二人に合わせた6章 · {purchaseIdentity?.relationLabel}</span>
            <span>今の焦点：{contextDisplay?.focusLabel}</span>
            <small>無料結果で答えた現在の状況を、購入後の6章にも反映します。</small>
            {ownedState !== 'pending' && ownedState.kind === 'same_pair_new_context' && (
              <small>現在の状況に合わせた新しい6章レポートの購入です。</small>
            )}
          </div>
          <button
            type="button"
            className={styles.primary}
            onClick={() => void startCheckout()}
            disabled={loading || ownedState === 'pending'}
            aria-busy={loading}
          >
            {loading ? '支払い画面を準備しています…' : '¥1,480で購入手続きへ'}
          </button>
        </>
        )
      ) : (
        <div className={styles.authBoundary} data-testid="compatibility-purchase-recovery">
          <h2>二人の無料結果を開き直す</h2>
          <p>購入を続けるには、二人の無料結果が必要です。</p>
          <Link href="/synastry" className={styles.primary}>
            二人の無料結果を開き直す
          </Link>
        </div>
      )}
      {error && <p className={styles.error} role="alert">{error}</p>}
    </div>
  );

  return (
    <main className={styles.page} data-testid="compatibility-purchase-confirmation">
      <article className={styles.card}>
        <p className={styles.eyebrow}>支払い前の最終確認</p>
        <h1>二人の相性レポート</h1>
        <p className={styles.lead}>購入後はマイページから読み返せます。買い切りで、自動更新はありません。</p>
        {cancelled && (
          <p className={styles.cancelled} role="status">
            決済は完了していません。内容を確認して、もう一度進めます。
          </p>
        )}
        <ProductDetails />
        {previewAuthState === 'signed_out' ? (
          <PreviewSignInBoundary />
        ) : previewAuthState ? (
          signedInContent
        ) : (
          <>
            <SignedOut><SignInBoundary /></SignedOut>
            <SignedIn>{signedInContent}</SignedIn>
          </>
        )}
        <div className={styles.secondaryActions}>
          <Link href="/synastry">無料結果へ戻る</Link>
          <Link href="/synastry">入力内容を見直す</Link>
        </div>
        <nav className={styles.legal} aria-label="購入に関する規約">
          <Link href="/legal/tokushoho">特定商取引法に基づく表記</Link>
          <Link href="/legal/terms">利用規約</Link>
          <Link href="/legal/privacy">プライバシー</Link>
          <Link href="/legal/refund">返金・キャンセル</Link>
        </nav>
      </article>
    </main>
  );
}

export function CompatibilityPurchaseSuccess() {
  const { user, isLoaded } = useUser();
  const successAuthReadiness = useBoundedReadiness(isLoaded);
  const [viewState, setViewState] = useState<PairPurchaseSuccessViewState>('auth_loading');
  const [readyReportId, setReadyReportId] = useState<string | null>(null);

  useEffect(() => {
    if (!isLoaded) {
      if (successAuthReadiness.timedOut) {
        setReadyReportId(null);
        setViewState('manual');
      } else {
        setViewState('auth_loading');
      }
      return;
    }

    const sessionStorageRef =
      typeof sessionStorage !== 'undefined' ? sessionStorage : null;
    const clerkUserId = user?.id ?? null;

    if (!clerkUserId) {
      setReadyReportId(null);
      setViewState('manual');
      return;
    }

    const marker = readPairPostPurchaseSuccessMarker(sessionStorageRef, clerkUserId);
    if (!marker) {
      setReadyReportId(null);
      setViewState('manual');
      return;
    }

    setViewState('processing');
    setReadyReportId(null);

    let cancelled = false;
    let pollTimer: ReturnType<typeof setTimeout> | null = null;
    const deadlineAt = Date.now() + PAIR_POST_PURCHASE_SUCCESS_POLL_DEADLINE_MS;

    const finishManual = () => {
      if (cancelled) return;
      setReadyReportId(null);
      setViewState('manual');
    };

    const scheduleNext = () => {
      if (cancelled) return;
      const pollDelayMs = computeBoundedPollDelayMs(
        deadlineAt,
        Date.now(),
        PAIR_POST_PURCHASE_SUCCESS_POLL_INTERVAL_MS,
      );
      if (pollDelayMs === null) {
        finishManual();
        return;
      }
      pollTimer = setTimeout(() => {
        void pollOnce();
      }, pollDelayMs);
    };

    const pollOnce = async () => {
      if (cancelled) return;
      const fetchTimeoutMs = computeBoundedPollFetchTimeoutMs(
        deadlineAt,
        Date.now(),
        PAIR_POST_PURCHASE_SUCCESS_FETCH_MS,
      );
      if (fetchTimeoutMs === null) {
        finishManual();
        return;
      }

      try {
        const { response, data } = await fetchJsonWithTimeout<{ reports?: { id?: unknown }[] }>(
          '/api/compatibility/reports',
          {
            credentials: 'include',
            cache: 'no-store',
          },
          fetchTimeoutMs,
        );
        if (!response.ok) throw new Error('reports unavailable');
        const currentIds = extractOwnedReportIdsFromReportsApiPayload(data);
        if (!currentIds) throw new Error('reports malformed');

        const classification = classifyOwnedReportsRelativeToBaseline(
          marker.baselineReportIds,
          currentIds,
        );

        if (classification.kind === 'ambiguous') {
          finishManual();
          return;
        }
        if (classification.kind === 'ready') {
          if (cancelled) return;
          setReadyReportId(classification.reportId);
          setViewState('ready');
          return;
        }
      } catch {
        // bounded retry until deadline
      }

      scheduleNext();
    };

    void pollOnce();

    return () => {
      cancelled = true;
      if (pollTimer !== null) clearTimeout(pollTimer);
    };
  }, [isLoaded, user?.id, successAuthReadiness.timedOut]);

  if (viewState === 'ready' && readyReportId) {
    return (
      <main className={styles.page} data-testid="compatibility-purchase-ready">
        <article className={styles.card}>
          <p className={styles.eyebrow}>支払い確認済み</p>
          <WaitScene kind="pair-premium" finished label="レポートの準備ができました" />
          <h1>レポートの準備ができました</h1>
          <p className={styles.lead}>
            購入した6章レポートを開けます。マイページからもいつでも読み返せます。
          </p>
          <div className={styles.personalization} role="status">
            <strong>レポートを開く準備ができました</strong>
            <span>この画面からすぐ開くか、マイページで確認できます。</span>
          </div>
          <Link className={styles.primaryLink} href={`/synastry/report/${readyReportId}`}>
            レポートを開く
          </Link>
          <Link className={styles.quietLink} href="/my">マイページで見る</Link>
        </article>
      </main>
    );
  }

  if (viewState === 'manual') {
    return (
      <main className={styles.page} data-testid="compatibility-purchase-manual">
        <article className={styles.card}>
          <p className={styles.eyebrow}>支払い確認中</p>
          <WaitScene kind="pair-premium" finished={false} paused label="確認が続いています" />
          <h1>レポートをマイページで確認してください</h1>
          <p className={styles.lead}>
            支払いの確認とレポートの準備は続いている場合があります。マイページがいちばん確実な確認場所です。
          </p>
          <div className={styles.personalization} role="status">
            <strong>この画面だけではレポートを特定できません</strong>
            <span>表示が遅い場合も、支払いが失敗したとは限りません。</span>
            <small>マイページに6章レポートが出たら、そのまま開けます。</small>
          </div>
          <Link className={styles.primaryLink} href="/my">マイページで確認する</Link>
          <Link className={styles.quietLink} href="/synastry">無料結果へ戻る</Link>
          <Link className={styles.quietLink} href="/support">確認が続く場合はサポートへ</Link>
        </article>
      </main>
    );
  }

  return (
    <main className={styles.page} data-testid="compatibility-purchase-processing">
      <article className={styles.card}>
        <p className={styles.eyebrow}>支払い確認中</p>
        <WaitScene kind="pair-premium" finished={false} pay label="支払い確認中" />
        <h1>レポートをマイページへ準備しています</h1>
        <p className={styles.lead}>
          決済サービスからの確認が届き次第、6章レポートをマイページに表示します。この画面を閉じても確認処理は続きます。
        </p>
        <div className={styles.personalization} role="status">
          <strong>現在：支払い情報を確認しています</strong>
          <span>マイページに表示された時点で、レポートを開けます。</span>
          <small>すぐに表示されない場合は、少し待ってからマイページでもう一度確認してください。</small>
        </div>
        <Link className={styles.primaryLink} href="/my">マイページで確認する</Link>
        <Link className={styles.quietLink} href="/synastry">無料結果へ戻る</Link>
        <Link className={styles.quietLink} href="/support">確認が続く場合はサポートへ</Link>
      </article>
    </main>
  );
}
