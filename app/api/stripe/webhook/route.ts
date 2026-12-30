import { NextRequest, NextResponse } from 'next/server';
import { headers } from 'next/headers';
import { revalidatePath } from 'next/cache';
import Stripe from 'stripe';
import { getStripe } from '../../../../lib/stripe';
import { getSupabaseAdmin } from '../../../../lib/supabaseAdmin';
import {
  fulfillDtrCoreFromCheckoutSessionId,
} from '../../../../lib/m55/dtrCoreCheckoutFulfillment';
import {
  ADDITIONAL_REPLY_TICKET_PRODUCT_KEY,
  DTR_CORE_LIGHT_TO_FULL_UPGRADE_V1_PRODUCT_KEY,
  isLegacyAdditionalReplyTicketProductKey,
  isReplyTicketFulfillmentProductKey,
  REPLY_TICKET_CHECKOUT_METADATA_KEYS,
} from '../../../../lib/m55/reply/replyTicketCheckoutConstants';
import { ALLOWED_ONE_TIME_PRODUCTS } from '../../../../lib/oneTimeCheckout';
import {
  applyFullRefundSavedReportAccessRevocationV1,
  isSavedReportRefundProductId,
  recordFullRefundChargeObservationV1,
} from '../../../../lib/m55/dtrFullRefundAccessRevocation';
import {
  parseCheckoutSessionUserRefHashV1,
  resolveRefundEvidenceOwnerUserIdV1,
} from '../../../../lib/m55/dtrRefundEvidenceOwnerV1';
import {
  consumePendingReplyTicketDiagnosticSummary,
  handleReplyTicketCheckoutCompleted,
} from '../../../../lib/m55/reply/replyTicketWebhookLane';
import {
  notifyM55OpsFireAndForget,
  m55OpsEventInternalProcessingFailed,
  m55OpsEventMissingClientReferenceId,
} from '../../../../lib/m55/ops/m55OpsNotify';
import { hashUserIdForLedgerLog } from '../../../../lib/m55/reply/readReplyWalletProbe';
import { fulfillCompatibilityCheckoutSession } from '../../../../lib/m55/compatibility/compatibilityCheckoutFulfillment';
import { COMPATIBILITY_REPORT_FULL_PRODUCT_KEY } from '../../../../lib/m55/compatibility/compatibilityCommerceAuthority';
import {
  resolveCheckoutOwnerUserId,
  resolveCheckoutPurchaseContextOwner,
} from '../../../../lib/m55/paidResult/resolveCheckoutOwnerUserId';
import { verifyPaymentIntentCheckoutSessionProofV1 } from '../../../../lib/m55/attribution/r5VerifyPaymentIntentCheckoutSessionProof';
import { callRecordCanonicalPaymentRpcV1 } from '../../../../lib/m55/attribution/r5RecordCanonicalPaymentRpc';
import { callRecordCanonicalPaymentHoldRpcV1 } from '../../../../lib/m55/attribution/r5RecordCanonicalPaymentHoldRpc';
import {
  M55_R5_RECORD_RPC_TRANSPORT_ERROR,
  M55_R5_HOLD_RPC_TRANSPORT_ERROR,
  M55_R5_STRIPE_PURCHASE_ATTEMPT_METADATA_KEY,
  parseMetadataPurchaseAttemptIdV1,
  stripeEventCreatedToMsV1,
} from '../../../../lib/m55/attribution/r5PurchaseAttemptContract';
import {
  callRecordPurchaseMoneyEvidenceRpcV1,
  loadPurchaseMoneySnapshotByCanonicalIdentityV1,
  M55_R6_MONEY_RPC_TRANSPORT_ERROR,
  M55_R6_PURCHASE_MONEY_SNAPSHOT_READ_FAILED,
  normalizePurchaseMoneyEvidenceFromProofV1,
  validateCompletedMoneyReplayV1,
} from '../../../../lib/m55/commission/r6PurchaseMoneyEvidenceContract';
import {
  callRecordDisputeEconomicEvidenceRpcV1,
  callRecordRefundEconomicEvidenceRpcV1,
  isR6EconomicEvidenceEventTypeV1,
  M55_R6_ECONOMIC_RPC_TRANSPORT_ERROR,
  normalizeDisputeEconomicEventV1,
  normalizeRefundEconomicEventV1,
} from '../../../../lib/m55/commission/r6EconomicEventEvidenceContract';
import {
  isCommissionLedgerRpcFailureMessageV1,
  runR6CommissionLedgerPipelineForPaymentIntentV1,
} from '../../../../lib/m55/commission/r6CommissionLedgerContract';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** TODO(M55 reply ticket diagnostic): remove `[reply-ticket-diagnostic:*]` logs after observation SSOT. */

const PRODUCT_ID_FROM_META = 'DTR_CORE_STATIC_V1';
/** 本丸イベント: 内部処理失敗時は 500 + failed_fulfillments 記録 */
const ONE_TIME_KEY_EVENTS: ReadonlySet<string> = new Set(['checkout.session.completed', 'charge.refunded']);
const USER_REF_HASH_RE = /^[0-9a-f]{16}$/;

export async function POST(req: NextRequest) {
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!webhookSecret) {
    return NextResponse.json({ error: 'Webhook not configured' }, { status: 503 });
  }

  let rawBody: string;
  try {
    rawBody = await req.text();
  } catch {
    return NextResponse.json({ error: 'Invalid body' }, { status: 400 });
  }

  const sig = (await headers()).get('stripe-signature');
  if (!sig) {
    return NextResponse.json({ error: 'Missing signature' }, { status: 400 });
  }

  let event: Stripe.Event;
  try {
    const stripe = getStripe();
    event = stripe.webhooks.constructEvent(rawBody, sig, webhookSecret);
  } catch (e) {
    console.error(
      '[webhook]',
      JSON.stringify({
        lane: 'signature',
        status: 'failed',
        failure_reason: e instanceof Error ? e.name : 'unknown',
      }),
    );
    return NextResponse.json({ error: 'Invalid signature' }, { status: 400 });
  }

  const supabase = getSupabaseAdmin();
  const db = supabase as any;
  const { data: existing } = await db
    .from('stripe_events')
    .select('event_id')
    .eq('event_id', event.id)
    .limit(1)
    .maybeSingle();

  if (event.type === 'payment_intent.succeeded') {
    return handlePaymentIntentSucceededR5b(event, db);
  }

  if (isR6EconomicEvidenceEventTypeV1(event.type)) {
    return handleR6EconomicEvidenceEventV1(event, db);
  }

  if (existing) {
    if (event.type === 'checkout.session.completed') {
      try {
        const session = event.data.object as Stripe.Checkout.Session;
        const md = session.metadata ?? {};
        const pk =
          md[REPLY_TICKET_CHECKOUT_METADATA_KEYS.productKey] ?? md.product_key;
        const product_key_value =
          typeof pk === 'string' && isLegacyAdditionalReplyTicketProductKey(pk)
            ? 'additional_reply_ticket'
            : typeof pk === 'string' &&
                pk.trim() === DTR_CORE_LIGHT_TO_FULL_UPGRADE_V1_PRODUCT_KEY
              ? 'light_to_full_upgrade'
              : typeof pk === 'string' && pk.trim().length > 0
                ? 'other'
                : 'unknown';
        console.info(
          '[reply-ticket-diagnostic:dedupe_early]',
          JSON.stringify({
            event_type_checkout_completed: true,
            product_key: product_key_value,
            reply_lane_selected: false,
            dedupe_checked: true,
            dedupe_inserted_or_already_processed: 'already_processed',
            route_response_2xx: true,
            rpc_called: false,
            global_dedupe_returned_before_reply_lane: true,
          })
        );
      } catch {
        console.info(
          '[reply-ticket-diagnostic:dedupe_early]',
          JSON.stringify({
            event_type_checkout_completed: true,
            product_key: 'unknown',
            reply_lane_selected: false,
            dedupe_checked: true,
            dedupe_inserted_or_already_processed: 'already_processed',
            route_response_2xx: true,
            rpc_called: false,
            global_dedupe_returned_before_reply_lane: true,
          })
        );
      }
    }
    return NextResponse.json({ received: true }, { status: 200 });
  }

  const eventType = event.type ?? 'unknown';

  // 非対象イベント（one-time completed/refunded 以外）: stripe_events 記録後 200 early return
  if (!ONE_TIME_KEY_EVENTS.has(event.type ?? '')) {
    if (event.type === 'invoice.paid') {
      console.warn(
        '[webhook] legacy_invoice_paid_ignored',
        JSON.stringify({
          event_id_present: true,
          event_type: event.type,
          lane: 'legacy_invoice_paid_ignored',
        })
      );
    }
    const { error: insErr } = await db.from('stripe_events').insert({ event_id: event.id, event_type: eventType });
    if (insErr?.code === '23505') {
      return NextResponse.json({ received: true }, { status: 200 });
    }
    return NextResponse.json({ received: true }, { status: 200 });
  }

  const stripe = getStripe();
  let res: NextResponse;

  if (event.type === 'checkout.session.completed') {
    res = await handleCheckoutCompleted(stripe, event, db);
  } else if (event.type === 'charge.refunded') {
    res = await handleChargeRefunded(stripe, event, db);
  } else {
    res = NextResponse.json({ received: true }, { status: 200 });
  }

  if (res.status !== 200) {
    const diagFail = consumePendingReplyTicketDiagnosticSummary();
    if (diagFail) {
      console.info(
        '[reply-ticket-diagnostic:final]',
        JSON.stringify({
          ...diagFail,
          dedupe_inserted_or_already_processed: 'skipped',
          route_response_2xx: false,
        })
      );
    }
    return res;
  }

  const { error: insertErr } = await db
    .from('stripe_events')
    .insert({ event_id: event.id, event_type: eventType });
  if (insertErr) {
    if (insertErr.code === '23505') {
      const diagDup = consumePendingReplyTicketDiagnosticSummary();
      if (diagDup) {
        console.info(
          '[reply-ticket-diagnostic:final]',
          JSON.stringify({
            ...diagDup,
            dedupe_inserted_or_already_processed: 'already_processed',
            route_response_2xx: true,
          })
        );
      }
      return NextResponse.json({ received: true }, { status: 200 });
    }
    const stripeEventsInsertErrorCode =
      insertErr && typeof insertErr === 'object' && 'code' in insertErr
        ? String((insertErr as { code?: unknown }).code ?? 'unknown')
        : 'unknown';
    console.error(
      '[webhook]',
      JSON.stringify({
        lane: 'stripe_events',
        event_type: eventType,
        status: 'failed',
        failure_reason: 'stripe_events_insert',
        event_id_present: true,
        error_code: stripeEventsInsertErrorCode,
      }),
    );
    if (ONE_TIME_KEY_EVENTS.has(event.type ?? '')) {
      const diagIdemFail = consumePendingReplyTicketDiagnosticSummary();
      if (diagIdemFail) {
        console.info(
          '[reply-ticket-diagnostic:final]',
          JSON.stringify({
            ...diagIdemFail,
            dedupe_inserted_or_already_processed: 'unknown',
            route_response_2xx: false,
          })
        );
      }
      const checkoutSessionId =
        event.type === 'charge.refunded'
          ? await lookupCheckoutSessionForRefund(db, event)
          : (event.data?.object as Stripe.Checkout.Session | undefined)?.id ?? null;
      if (checkoutSessionId) {
        let stripeEventsInsertFailedUserRefHash: string | null = null;
        if (event.type === 'checkout.session.completed') {
          const session = event.data?.object as Stripe.Checkout.Session | undefined;
          const clientReferenceId =
            typeof session?.client_reference_id === 'string' ? session.client_reference_id.trim() : '';
          if (clientReferenceId.length > 0) {
            stripeEventsInsertFailedUserRefHash = hashUserIdForLedgerLog(clientReferenceId);
          }
        }
        await insertFailedFulfillment(
          db,
          event.id,
          checkoutSessionId,
          'stripe_events_insert_failed',
          null,
          stripeEventsInsertFailedUserRefHash
        );
      }
      return NextResponse.json({ error: 'Idempotency failed' }, { status: 500 });
    }
    const diagInsSoft = consumePendingReplyTicketDiagnosticSummary();
    if (diagInsSoft) {
      console.info(
        '[reply-ticket-diagnostic:final]',
        JSON.stringify({
          ...diagInsSoft,
          dedupe_inserted_or_already_processed: 'unknown',
          route_response_2xx: true,
        })
      );
    }
    return NextResponse.json({ received: true }, { status: 200 });
  }

  const diagOk = consumePendingReplyTicketDiagnosticSummary();
  if (diagOk) {
    console.info(
      '[reply-ticket-diagnostic:final]',
      JSON.stringify({
        ...diagOk,
        dedupe_inserted_or_already_processed: 'inserted',
        route_response_2xx: true,
      })
    );
  }

  return res;
}

/**
 * checkout.session.completed: one-time lane only (payment mode).
 * Legacy subscription checkout sessions are ignored with 200 (no DB fulfillment).
 */
async function handleCheckoutCompleted(stripe: Stripe, event: Stripe.Event, db: any): Promise<NextResponse> {
  const session = event.data.object as Stripe.Checkout.Session;
  if (session.metadata?.product_key === COMPATIBILITY_REPORT_FULL_PRODUCT_KEY) {
    const result = await fulfillCompatibilityCheckoutSession(stripe, session);
    if (result.ok) {
      try {
        revalidatePath('/my');
      } catch {
        /* Delivery is authoritative even if cache invalidation is unavailable. */
      }
      return NextResponse.json({ received: true }, { status: 200 });
    }
    await insertFailedFulfillment(
      db,
      event.id,
      session.id,
      `compatibility_${result.reason}`,
      null,
      null,
    );
    const retryable =
      result.reason === 'db_error' ||
      result.reason === 'line_item_retrieve_failed';
    return NextResponse.json(
      retryable ? { error: 'fulfillment_failed' } : { received: true },
      { status: retryable ? 500 : 200 },
    );
  }
  const userId = await resolveCheckoutOwnerUserId(session);
  const productId = (session.metadata?.productId as string) ?? PRODUCT_ID_FROM_META;

  if (!userId) {
    await insertFailedFulfillment(db, event.id, session.id, 'missing_client_reference_id', null, null);
    console.error(
      '[webhook] lane=checkout',
      JSON.stringify({
        event_type: 'checkout.session.completed',
        status: 'failed',
        failure_reason: 'missing_client_reference_id',
        checkout_session_id_present: true,
        event_id_present: true,
      }),
    );
    notifyM55OpsFireAndForget(m55OpsEventMissingClientReferenceId());
    return NextResponse.json({ received: true }, { status: 200 });
  }

  if (session.subscription && typeof session.subscription === 'string') {
    console.warn(
      '[webhook] legacy_subscription_checkout_ignored',
      JSON.stringify({
        event_id_present: true,
        event_type: event.type,
        lane: 'legacy_subscription_checkout_ignored',
      })
    );
    return NextResponse.json({ received: true }, { status: 200 });
  }

  // One-time lane: mode=payment only
  if (session.mode !== 'payment') {
    return NextResponse.json({ received: true }, { status: 200 });
  }

  const md = session.metadata ?? {};
  const metadataProductKey =
    md[REPLY_TICKET_CHECKOUT_METADATA_KEYS.productKey] ?? md.product_key;
  if (
    typeof metadataProductKey === 'string' &&
    isReplyTicketFulfillmentProductKey(metadataProductKey)
  ) {
    const mode =
      session.livemode === false ? 'test' : session.livemode === true ? 'live' : 'unknown';
    const isLegacy = isLegacyAdditionalReplyTicketProductKey(metadataProductKey);
    const isUpgrade =
      metadataProductKey.trim() === DTR_CORE_LIGHT_TO_FULL_UPGRADE_V1_PRODUCT_KEY;
    console.info(
      '[reply-ticket-diagnostic:route_received]',
      JSON.stringify({
        event_type: 'checkout.session.completed',
        checkout_session_mode: mode,
        metadata_product_key_present: metadataProductKey.length > 0,
        metadata_product_key_is_additional_reply_ticket: isLegacy,
        metadata_product_key_is_light_to_full_upgrade: isUpgrade,
        client_reference_id_present:
          typeof session.client_reference_id === 'string' &&
          session.client_reference_id.trim().length > 0,
      })
    );
    console.info(
      '[reply-ticket-diagnostic:route_branch]',
      JSON.stringify({
        reply_lane_branch_selected: true,
        dtr_branch_selected: false,
        global_dedupe_returned_before_reply_lane: false,
        route_response_kind: 'reply_ticket_delegate',
      })
    );
    return handleReplyTicketCheckoutCompleted(event, session);
  }

  if (!ALLOWED_ONE_TIME_PRODUCTS.has(productId)) {
    await insertFailedFulfillment(
      db,
      event.id,
      session.id,
      'product_mismatch',
      { productId },
      hashUserIdForLedgerLog(userId)
    );
    console.error(
      '[webhook] lane=one_time',
      JSON.stringify({
        event_type: 'checkout.session.completed',
        status: 'failed',
        failure_reason: 'product_mismatch',
        product_id_present: Boolean(productId),
        checkout_session_id_present: true,
        event_id_present: true,
      }),
    );
    return NextResponse.json({ received: true }, { status: 200 });
  }

  return handleCheckoutCompletedOneTime(stripe, event, db, session, userId, productId);
}

async function insertFailedFulfillment(
  db: any,
  eventId: string,
  checkoutSessionId: string,
  failureReason: string,
  rawMetadata: Record<string, unknown> | null,
  userRefHash: string | null
): Promise<void> {
  if (userRefHash !== null && !USER_REF_HASH_RE.test(userRefHash)) {
    console.error(
      '[webhook] failed_fulfillments_validation_failed',
      JSON.stringify({ error_code: 'INVALID_USER_REF_HASH' })
    );
    return;
  }
  try {
    await db.from('failed_fulfillments').insert({
      event_id: eventId,
      checkout_session_id: checkoutSessionId,
      failure_reason: failureReason,
      raw_metadata: rawMetadata ? (rawMetadata as object) : null,
      user_ref_hash: userRefHash,
    });
  } catch (e) {
    console.error(
      '[webhook]',
      JSON.stringify({
        lane: 'failed_fulfillments',
        status: 'failed',
        failure_reason: e instanceof Error ? e.name : 'unknown',
      }),
    );
  }
}

/** charge.refunded 時に stripe_events insert 失敗で failed_fulfillments に記録するため checkout_session_id を取得 */
async function lookupCheckoutSessionForRefund(db: any, event: Stripe.Event): Promise<string | null> {
  const charge = event.data.object as Stripe.Charge;
  const paymentIntentId = typeof charge.payment_intent === 'string' ? charge.payment_intent : (charge.payment_intent as Stripe.PaymentIntent)?.id ?? null;
  if (!paymentIntentId) return null;
  const { data } = await db.from('one_time_fulfillments').select('checkout_session_id').eq('payment_intent_id', paymentIntentId).maybeSingle();
  return (data as { checkout_session_id?: string } | null)?.checkout_session_id ?? null;
}

/**
 * One-time Checkout fulfillment lane — delegates to lib (shared with /purchase/success).
 */
async function handleCheckoutCompletedOneTime(
  stripe: Stripe,
  event: Stripe.Event,
  db: any,
  session: Stripe.Checkout.Session,
  userId: string,
  productId: string
): Promise<NextResponse> {
  void stripe;
  void productId;

  const result = await fulfillDtrCoreFromCheckoutSessionId({
    checkoutSessionId: session.id,
    expectedUserId: userId,
    eventIdForFulfillmentRow: event.id,
  });

  if (result.ok) {
    try {
      revalidatePath('/dtr/core');
      revalidatePath('/dtr/processing');
      revalidatePath('/dtr');
      revalidatePath('/dtr/lp');
      revalidatePath('/purchase/success');
    } catch (e) {
      console.error(
        '[webhook]',
        JSON.stringify({
          lane: 'one_time',
          event: 'revalidatePath',
          status: 'failed_non_fatal',
          failure_reason: e instanceof Error ? e.name : 'unknown',
        }),
      );
    }
    console.info(
      '[webhook] lane=one_time',
      JSON.stringify({
        event_type: 'checkout.session.completed',
        status: 'fulfilled',
        fulfillment_newly_created: result.fulfillmentNewlyCreated,
        checkout_session_id_present: true,
        event_id_present: true,
        user_id_present: true,
      }),
    );
    return NextResponse.json({ received: true }, { status: 200 });
  }

  if (result.reason === 'payment_not_paid') {
    await insertFailedFulfillment(
      db,
      event.id,
      session.id,
      'payment_status_not_paid',
      { payment_status: result.detail ?? null },
      hashUserIdForLedgerLog(userId)
    );
    console.info(
      '[webhook] lane=one_time',
      JSON.stringify({
        event_type: 'checkout.session.completed',
        status: 'skipped',
        failure_reason: 'payment_status_not_paid',
        payment_status_detail_present: Boolean(result.detail),
        checkout_session_id_present: true,
        event_id_present: true,
        user_id_present: true,
      }),
    );
    return NextResponse.json({ received: true }, { status: 200 });
  }

  if (
    result.reason === 'purchase_refunded' ||
    result.reason === 'purchase_revoked' ||
    result.reason === 'session_incomplete' ||
    result.reason === 'purchase_context_invalid' ||
    result.reason === 'purchase_validation_failed' ||
    result.reason === 'user_mismatch' ||
    result.reason === 'not_payment' ||
    result.reason === 'product_not_allowed'
  ) {
    await insertFailedFulfillment(
      db,
      event.id,
      session.id,
      `fulfill_${result.reason}`,
      null,
      hashUserIdForLedgerLog(userId)
    );
    return NextResponse.json({ received: true }, { status: 200 });
  }

  console.error(
    '[webhook] lane=one_time',
    JSON.stringify({
      event_type: 'checkout.session.completed',
      status: 'failed',
      failure_reason: result.reason,
      checkout_session_id_present: true,
      event_id_present: true,
    }),
  );
  await insertFailedFulfillment(
    db,
    event.id,
    session.id,
    'internal_processing_failed',
    null,
    hashUserIdForLedgerLog(userId)
  );
  notifyM55OpsFireAndForget(m55OpsEventInternalProcessingFailed(result.reason));
  return NextResponse.json({ error: 'Processing failed' }, { status: 500 });
}

/**
 * charge.refunded: one-time lane only. Full refund = revoke; partial refund = keep access.
 * - Full: amount_refunded >= amount → revoke entitlement.
 * - Partial: amount_refunded < amount → no revoke (policy: partial refund keeps access).
 * Subscription refunds are out of scope.
 */
async function handleR6EconomicEvidenceEventV1(
  event: Stripe.Event,
  db: any,
): Promise<NextResponse> {
  const eventType = event.type ?? '';
  let paymentIntentId = '';
  try {
    if (eventType === 'refund.created' || eventType === 'refund.updated') {
      const normalized = normalizeRefundEconomicEventV1(event);
      if (!normalized.ok) {
        return NextResponse.json({ error: 'Processing failed' }, { status: 500 });
      }
      paymentIntentId = normalized.payload.paymentIntentId;
      await callRecordRefundEconomicEvidenceRpcV1({ db, payload: normalized.payload });
    } else if (
      eventType === 'charge.dispute.created' ||
      eventType === 'charge.dispute.updated' ||
      eventType === 'charge.dispute.closed' ||
      eventType === 'charge.dispute.funds_withdrawn' ||
      eventType === 'charge.dispute.funds_reinstated'
    ) {
      const normalized = normalizeDisputeEconomicEventV1(event);
      if (!normalized.ok) {
        return NextResponse.json({ error: 'Processing failed' }, { status: 500 });
      }
      paymentIntentId = normalized.payload.paymentIntentId;
      await callRecordDisputeEconomicEvidenceRpcV1({ db, payload: normalized.payload });
    } else {
      return NextResponse.json({ error: 'Processing failed' }, { status: 500 });
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : '';
    if (
      message === M55_R6_ECONOMIC_RPC_TRANSPORT_ERROR ||
      message === 'INVALID_INPUT' ||
      message === 'PURCHASE_MONEY_EVIDENCE_NOT_FOUND' ||
      message === 'ECONOMIC_EVIDENCE_PAYLOAD_CONFLICT'
    ) {
      return NextResponse.json({ error: 'Processing failed' }, { status: 500 });
    }
    throw error;
  }

  try {
    await runR6CommissionLedgerPipelineForPaymentIntentV1({ db, paymentIntentId });
  } catch (error) {
    const message = error instanceof Error ? error.message : '';
    if (isCommissionLedgerRpcFailureMessageV1(message)) {
      return NextResponse.json({ error: 'Processing failed' }, { status: 500 });
    }
    throw error;
  }

  const { error: insertErr } = await db.from('stripe_events').insert({
    event_id: event.id,
    event_type: eventType,
  });
  if (insertErr && insertErr.code !== '23505') {
    return NextResponse.json({ error: 'Idempotency failed' }, { status: 500 });
  }
  return NextResponse.json({ received: true }, { status: 200 });
}

type UnfulfilledRefundPurchase = {
  userId: string | null;
  productId: string | null;
  checkoutSessionId: string;
};

/** Identifies a fully refunded purchase that has no fulfillment record yet. */
async function resolveUnfulfilledRefundPurchase(
  stripe: Stripe,
  paymentIntentId: string,
): Promise<UnfulfilledRefundPurchase | 'not_applicable' | 'lookup_failed'> {
  try {
    const listed = await stripe.checkout.sessions.list({ payment_intent: paymentIntentId, limit: 1 });
    const session = listed.data[0];
    if (!session?.id) return 'not_applicable';
    const md = session.metadata ?? {};
    const ticketKey = md[REPLY_TICKET_CHECKOUT_METADATA_KEYS.productKey] ?? md.product_key;
    if (typeof ticketKey === 'string' && isReplyTicketFulfillmentProductKey(ticketKey)) {
      return {
        userId: session.client_reference_id?.trim() || null,
        productId: ticketKey.trim(),
        checkoutSessionId: session.id,
      };
    }
    const owner = await resolveCheckoutPurchaseContextOwner(session);
    if (owner.ok) {
      return isSavedReportRefundProductId(owner.canonicalProductId)
        ? { userId: owner.ownerUserId, productId: owner.canonicalProductId, checkoutSessionId: session.id }
        : 'not_applicable';
    }
    const claimed = typeof md.productId === 'string' ? md.productId : '';
    return isSavedReportRefundProductId(claimed)
      ? { userId: null, productId: null, checkoutSessionId: session.id }
      : 'not_applicable';
  } catch {
    return 'lookup_failed';
  }
}

async function handleChargeRefunded(stripe: Stripe, event: Stripe.Event, db: any): Promise<NextResponse> {
  const charge = event.data.object as Stripe.Charge;
  const amount = charge.amount ?? 0;
  const amountRefunded = charge.amount_refunded ?? 0;
  const isFullRefund = amount > 0 && amountRefunded >= amount;

  if (!isFullRefund) {
    return NextResponse.json({ received: true }, { status: 200 });
  }

  const paymentIntentId = typeof charge.payment_intent === 'string' ? charge.payment_intent : (charge.payment_intent as Stripe.PaymentIntent)?.id ?? null;
  if (!paymentIntentId) return NextResponse.json({ received: true }, { status: 200 });

  const {
    data: fulfillment,
    error: fulfillmentLookupError,
  } = await db
    .from('one_time_fulfillments')
    .select('user_id, product_id, checkout_session_id')
    .eq('payment_intent_id', paymentIntentId)
    .maybeSingle();

  if (fulfillmentLookupError) {
    console.error(
      '[webhook] lane=one_time',
      JSON.stringify({
        event_type: 'charge.refunded',
        status: 'failed',
        failure_reason: 'fulfillment_lookup_failed',
        payment_intent_id_present: true,
        event_id_present: true,
      }),
    );
    return NextResponse.json({ error: 'Processing failed' }, { status: 500 });
  }

  let userId = (fulfillment as { user_id?: string } | null)?.user_id ?? null;
  let productId = (fulfillment as { product_id?: string } | null)?.product_id ?? null;
  let checkoutSessionId =
    (fulfillment as { checkout_session_id?: string } | null)?.checkout_session_id ?? null;

  if (!fulfillment) {
    // Upgrade and ticket purchases are recorded only as ledger grants.
    const { data: grant, error: grantLookupError } = await db
      .from('reply_wallet_ledgers')
      .select('user_id, product_key, stripe_checkout_session_id')
      .eq('stripe_payment_intent_id', paymentIntentId)
      .eq('event_type', 'purchase_grant')
      .limit(1)
      .maybeSingle();
    if (grantLookupError) {
      return NextResponse.json({ error: 'Processing failed' }, { status: 500 });
    }
    if (grant?.user_id && grant.product_key && grant.stripe_checkout_session_id) {
      userId = grant.user_id;
      productId = grant.product_key;
      checkoutSessionId = grant.stripe_checkout_session_id;
    } else {
      const pending = await resolveUnfulfilledRefundPurchase(stripe, paymentIntentId);
      if (pending === 'lookup_failed') {
        return NextResponse.json({ error: 'Processing failed' }, { status: 500 });
      }
      if (pending === 'not_applicable') {
        return NextResponse.json({ received: true }, { status: 200 });
      }
      ({ userId, productId, checkoutSessionId } = pending);
    }
  }

  try {
    if (!checkoutSessionId) throw new Error('refund_session_missing');
    let userRefHash: string | null = null;
    try {
      const session = await stripe.checkout.sessions.retrieve(checkoutSessionId);
      userRefHash = parseCheckoutSessionUserRefHashV1(
        (session.metadata ?? {}) as Record<string, string>,
      );
    } catch {
      return NextResponse.json({ error: 'Processing failed' }, { status: 500 });
    }
    userId = await resolveRefundEvidenceOwnerUserIdV1(db, {
      candidateUserId: userId,
      userRefHash,
    });
    const observation = await recordFullRefundChargeObservationV1({
      db,
      paymentIntentId,
      checkoutSessionId,
      userId,
      productId,
      amountJpy: amount,
      amountRefundedJpy: amountRefunded,
      stripeEventId: event.id,
    });
    if (!observation.ok) throw new Error(observation.reason);
    // The recorded evidence already blocks fulfillment; retry until the owner is provable.
    if (!userId || !productId) throw new Error('refund_owner_unproven');

    const revoke = await applyFullRefundSavedReportAccessRevocationV1({
      db,
      userId,
      productId,
      checkoutSessionId: checkoutSessionId ?? null,
      paymentIntentId,
    });
    if (!revoke.ok) {
      throw new Error(revoke.outcome === 'durable_unresolved' ? 'refund_rights_unresolved' : revoke.reason);
    }

    console.info(
      '[webhook] lane=one_time',
      JSON.stringify({
        event_type: 'charge.refunded',
        status: 'revoked',
        refund_type: 'full',
        payment_intent_id_present: true,
        event_id_present: true,
        user_id_present: true,
      }),
    );
  } catch (e) {
    const rightsUnresolved = e instanceof Error && e.message === 'refund_rights_unresolved';
    if (checkoutSessionId && userId && !rightsUnresolved) {
      await insertFailedFulfillment(
        db,
        event.id,
        checkoutSessionId,
        'revoke_failed',
        null,
        hashUserIdForLedgerLog(userId)
      );
    } else if (checkoutSessionId) {
      await insertFailedFulfillment(
        db,
        event.id,
        checkoutSessionId,
        userId ? 'refund_rights_unresolved' : 'refund_owner_unproven',
        null,
        userId ? hashUserIdForLedgerLog(userId) : null
      );
    }
    console.error(
      '[webhook] lane=one_time',
      JSON.stringify({
        event_type: 'charge.refunded',
        status: 'failed',
        failure_reason: rightsUnresolved ? 'refund_rights_unresolved' : 'revoke_failed',
        payment_intent_id_present: true,
        event_id_present: true,
      }),
    );
    return NextResponse.json({ error: 'Processing failed' }, { status: 500 });
  }

  return NextResponse.json({ received: true }, { status: 200 });
}

async function r5CanonicalClaimExistsV1(db: any, eventId: string): Promise<boolean> {
  const { data: hold } = await db
    .from('m55_r5_attribution_canonical_payment_holds')
    .select('hold_id')
    .eq('stripe_canonical_event_id', eventId)
    .maybeSingle();
  if (hold) return true;
  const { data: evidence } = await db
    .from('m55_r5_attribution_canonical_payment_evidence')
    .select('evidence_id')
    .eq('stripe_canonical_event_id', eventId)
    .maybeSingle();
  return Boolean(evidence);
}

async function insertPaymentIntentSucceededStripeEventV1(
  db: any,
  eventId: string,
): Promise<NextResponse> {
  const { error: insertErr } = await db
    .from('stripe_events')
    .insert({ event_id: eventId, event_type: 'payment_intent.succeeded' });
  if (!insertErr || insertErr.code === '23505') {
    return NextResponse.json({ received: true }, { status: 200 });
  }
  return NextResponse.json({ error: 'Idempotency failed' }, { status: 500 });
}

async function handlePaymentIntentSucceededR5b(
  event: Stripe.Event,
  db: any,
): Promise<NextResponse> {
  const pi = event.data.object as Stripe.PaymentIntent;
  const paymentIntentId = typeof pi.id === 'string' ? pi.id : '';
  if (!paymentIntentId) {
    return NextResponse.json({ error: 'Processing failed' }, { status: 500 });
  }
  let canonicalMs: number;
  try {
    canonicalMs = stripeEventCreatedToMsV1(event.created);
  } catch {
    return NextResponse.json({ error: 'Processing failed' }, { status: 500 });
  }
  const metadataAttemptId = parseMetadataPurchaseAttemptIdV1(
    pi.metadata?.[M55_R5_STRIPE_PURCHASE_ATTEMPT_METADATA_KEY],
  );

  let snapshot;
  try {
    snapshot = await loadPurchaseMoneySnapshotByCanonicalIdentityV1({
      db,
      stripeCanonicalEventId: event.id,
      paymentIntentId,
    });
  } catch (error) {
    if (
      error instanceof Error &&
      error.message === M55_R6_PURCHASE_MONEY_SNAPSHOT_READ_FAILED
    ) {
      return NextResponse.json({ error: 'Processing failed' }, { status: 500 });
    }
    throw error;
  }

  if (snapshot?.money) {
    const replay = validateCompletedMoneyReplayV1({
      paymentIntentAmountReceived: pi.amount_received,
      paymentIntentCurrency: pi.currency,
      stored: snapshot.money,
    });
    if (!replay.ok) {
      return NextResponse.json({ error: 'Processing failed' }, { status: 500 });
    }
    try {
      await runR6CommissionLedgerPipelineForPaymentIntentV1({ db, paymentIntentId });
    } catch (error) {
      const message = error instanceof Error ? error.message : '';
      if (isCommissionLedgerRpcFailureMessageV1(message)) {
        return NextResponse.json({ error: 'Processing failed' }, { status: 500 });
      }
      throw error;
    }
    return insertPaymentIntentSucceededStripeEventV1(db, event.id);
  }

  let stripe: ReturnType<typeof getStripe>;
  try {
    stripe = getStripe();
  } catch {
    return NextResponse.json({ error: 'Processing failed' }, { status: 500 });
  }

  const proof = await verifyPaymentIntentCheckoutSessionProofV1({
    stripe,
    paymentIntentId,
    paymentIntentMetadata: pi.metadata,
  });

  if (proof.status === 'PROVIDER_TRANSPORT_FAILURE') {
    return NextResponse.json({ error: 'Processing failed' }, { status: 500 });
  }

  try {
    if (!snapshot) {
      if (
        proof.status === 'PI_LOOKUP_ZERO' ||
        proof.status === 'PI_LOOKUP_MULTIPLE' ||
        proof.status === 'SESSION_NOT_PAYMENT'
      ) {
        const hold = await callRecordCanonicalPaymentHoldRpcV1({
          stripeCanonicalEventId: event.id,
          paymentIntentId,
          canonicalEventCreatedAtMs: canonicalMs,
          verifiedCheckoutSessionId: null,
          metadataPurchaseAttemptId: metadataAttemptId,
          resolvedPurchaseAttemptId: null,
          reasonCode: proof.status,
          providerCorrelationState:
            proof.status === 'PI_LOOKUP_ZERO'
              ? 'PROVIDER_ZERO'
              : proof.status === 'PI_LOOKUP_MULTIPLE'
                ? 'PROVIDER_MULTIPLE'
                : 'PROVIDER_NOT_ATTEMPTED',
        });
        if (hold.outcome === 'CONFLICTING_EVIDENCE') {
          const claimed = await r5CanonicalClaimExistsV1(db, event.id);
          if (!claimed) {
            return NextResponse.json({ error: 'Processing failed' }, { status: 500 });
          }
        }
        return insertPaymentIntentSucceededStripeEventV1(db, event.id);
      }

      const recorded = await callRecordCanonicalPaymentRpcV1({
        stripeCanonicalEventId: event.id,
        paymentIntentId,
        canonicalEventCreatedAtMs: canonicalMs,
        verifiedCheckoutSessionId: proof.checkoutSessionId,
        metadataPurchaseAttemptId: proof.metadataPurchaseAttemptId,
      });

      if (recorded.outcome === 'CONFLICTING_EVIDENCE') {
        const claimed = await r5CanonicalClaimExistsV1(db, event.id);
        if (!claimed) {
          return NextResponse.json({ error: 'Processing failed' }, { status: 500 });
        }
        return insertPaymentIntentSucceededStripeEventV1(db, event.id);
      }

      if (
        recorded.outcome === 'HOLD_RECONCILE' ||
        recorded.outcome === 'NO_R5_BINDING'
      ) {
        return insertPaymentIntentSucceededStripeEventV1(db, event.id);
      }
    }

    if (proof.status !== 'PROVIDER_VERIFIED') {
      return NextResponse.json({ error: 'Processing failed' }, { status: 500 });
    }

    const normalized = normalizePurchaseMoneyEvidenceFromProofV1({
      paymentIntentAmountReceived: pi.amount_received,
      paymentIntentCurrency: pi.currency,
      proof,
    });
    if (!normalized.ok) {
      return NextResponse.json({ error: 'Processing failed' }, { status: 500 });
    }

    await callRecordPurchaseMoneyEvidenceRpcV1({
      stripeCanonicalEventId: event.id,
      paymentIntentId,
      payload: normalized.payload,
    });

    try {
      await runR6CommissionLedgerPipelineForPaymentIntentV1({ db, paymentIntentId });
    } catch (error) {
      const message = error instanceof Error ? error.message : '';
      if (isCommissionLedgerRpcFailureMessageV1(message)) {
        return NextResponse.json({ error: 'Processing failed' }, { status: 500 });
      }
      throw error;
    }

    return insertPaymentIntentSucceededStripeEventV1(db, event.id);
  } catch (error) {
    const message = error instanceof Error ? error.message : '';
    if (message === 'HOLD_PAYLOAD_CONFLICT') {
      const claimed = await r5CanonicalClaimExistsV1(db, event.id);
      if (claimed) {
        return insertPaymentIntentSucceededStripeEventV1(db, event.id);
      }
    }
    if (
      message === M55_R5_RECORD_RPC_TRANSPORT_ERROR ||
      message === M55_R5_HOLD_RPC_TRANSPORT_ERROR ||
      message === M55_R6_MONEY_RPC_TRANSPORT_ERROR ||
      message === 'INVALID_INPUT' ||
      message === 'EVIDENCE_NOT_FOUND' ||
      message === 'MONEY_PAYLOAD_CONFLICT' ||
      message === 'HOLD_PAYLOAD_CONFLICT' ||
      message === 'CONFLICTING_EVIDENCE'
    ) {
      const claimed = await r5CanonicalClaimExistsV1(db, event.id);
      if (claimed && (message === 'HOLD_PAYLOAD_CONFLICT' || message === 'CONFLICTING_EVIDENCE')) {
        return insertPaymentIntentSucceededStripeEventV1(db, event.id);
      }
      return NextResponse.json({ error: 'Processing failed' }, { status: 500 });
    }
    return NextResponse.json({ error: 'Processing failed' }, { status: 500 });
  }
}
