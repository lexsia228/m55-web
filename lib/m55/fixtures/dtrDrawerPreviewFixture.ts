/**
 * Local dev-only fixture for /dev/dtr-drawer-preview.
 * Deterministic v2 envelope — no DB, entitlement, or checkout.
 */
import { buildV2FulfillmentSnapshotFromFields } from '../compositeStem/buildV2FulfillmentSnapshot';
import { toCompositeCanonicalInput } from '../compositeStem/parseFulfillmentMetadata';
import { runM55CompositeStemPipeline } from '../compositeStem/pipeline';
import { buildPremiumPurchasedSemanticProjectionV1 } from '../narrative/buildPremiumPurchasedSemanticProjectionV1';
import { buildPurchaseInputSnapshotV1 } from '../paidResult/purchaseInputSnapshotV1';
import { DTR_CORE_LIGHT_V1 } from '../../oneTimeCheckout';
import {
  getConsultRoomPreviewRoomData,
  resolveConsultRoomPreviewScenario,
  type ConsultRoomPreviewRoomData,
} from './consultRoomPreviewFixture';

const PREVIEW_PROFILE = {
  nickname: 'Preview',
  birthDate: '1983-02-28',
  birthTime: '12:00',
  birthTimeUnknown: false,
  country: 'JP',
  birthplace: '東京都',
  timezone: 'Asia/Tokyo',
} as const;

const PREVIEW_FREE_ANSWERS = {
  'free.start_style': 'free.start_style.map_first',
  'free.decision_style': 'free.decision_style.sort_first',
  'free.recovery_style': 'free.recovery_style.pause_short',
  'free.distance_style': 'free.distance_style.close_careful',
  'free.change_style': 'free.change_style.observe_first',
  'free.primary_theme': 'free.primary_theme.work',
} as const;

const PREVIEW_PAID_ANSWERS = {
  'paid.work_focus': 'paid.work_focus.priority',
  'paid.decision_friction': 'paid.decision_friction.too_many',
  'paid.relation_focus': 'paid.relation_focus.words',
  'paid.fatigue_signal': 'paid.fatigue_signal.after_push',
  'paid.recovery_sequence': 'paid.recovery_sequence.pause_first',
  'paid.restart_condition': 'paid.restart_condition.overview_first',
} as const;

// Synthetic dates selected with the composite pipeline, indexed by resolved stem.
const PREVIEW_BIRTH_DATES = [
  '1983-02-09', '1983-02-10', '1983-02-01', '1983-02-02', '1983-02-03',
  '1983-02-04', '1983-02-05', '1983-02-06', '1983-02-07', PREVIEW_PROFILE.birthDate,
] as const;

function buildPreviewReport(birthDate: string, expectedStem?: number) {
  const profile = { ...PREVIEW_PROFILE, birthDate };
  const { stemLaneIndex } = runM55CompositeStemPipeline(toCompositeCanonicalInput(profile));
  if (expectedStem != null && stemLaneIndex !== expectedStem) {
    throw new Error(`dtr_drawer_preview_stem_mismatch:${expectedStem}:${stemLaneIndex}`);
  }

  const purchaseInput = buildPurchaseInputSnapshotV1({
    userId: 'user_dtr_drawer_preview',
    productId: DTR_CORE_LIGHT_V1,
    profile,
    freeAnswerSet: PREVIEW_FREE_ANSWERS,
    paidAnswerSet: PREVIEW_PAID_ANSWERS,
    stemLaneIndex,
    createdAt: '2026-08-21T00:00:00.000Z',
  });
  if (!purchaseInput.ok) {
    throw new Error(`dtr_drawer_preview_purchase_input:${purchaseInput.code}`);
  }

  const built = buildV2FulfillmentSnapshotFromFields(profile, { purchaseInput: purchaseInput.value });
  return {
    purchaseInput: purchaseInput.value,
    purchasedSnapshot: {
      envelope: built.envelope_json,
      profile: {
        nickname: built.profile_snapshot.nickname,
        birthDate: built.profile_snapshot.birthDate,
      },
    },
  };
}

const defaultPreview = buildPreviewReport(PREVIEW_PROFILE.birthDate, 9);
export const DTR_DRAWER_PREVIEW_PURCHASED_SNAPSHOT = defaultPreview.purchasedSnapshot;

export function getDtrDrawerPreviewReaderProps(
  withConsult: boolean,
  consultWallet?: string,
  withProjection = false,
  stemLaneIndexOverride?: number,
) {
  const consultDevPreviewRoomData: ConsultRoomPreviewRoomData | undefined = withConsult
    ? getConsultRoomPreviewRoomData(resolveConsultRoomPreviewScenario(consultWallet))
    : undefined;

  const requestedStem =
    stemLaneIndexOverride != null && stemLaneIndexOverride >= 0 && stemLaneIndexOverride <= 9
      ? Math.floor(stemLaneIndexOverride)
      : undefined;
  const birthDate = requestedStem == null ? undefined : PREVIEW_BIRTH_DATES[requestedStem];
  const { purchasedSnapshot, purchaseInput } =
    birthDate && birthDate !== PREVIEW_PROFILE.birthDate
      ? buildPreviewReport(birthDate, requestedStem)
      : defaultPreview;

  const projection = withProjection
    ? buildPremiumPurchasedSemanticProjectionV1({
        purchaseInput,
        stemLaneIndex: purchasedSnapshot.envelope.auditMeta.stemLaneIndex,
      })
    : null;
  if (projection && !projection.ok) {
    throw new Error(`dtr_drawer_preview_projection:${projection.code}`);
  }

  return {
    ownershipType: 'owned',
    aiConsultIncluded: withConsult,
    expiresAt: null as string | null,
    purchasedSnapshot,
    premiumProjection: projection?.value ?? null,
    consultDevPreviewRoomData,
  };
}
