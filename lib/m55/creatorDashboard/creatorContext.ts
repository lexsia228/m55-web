import 'server-only';
import { auth } from '@clerk/nextjs/server';
import { getSupabaseAdmin } from '../../supabaseAdmin';
import { isOperatingModelReferralGateMetV1 } from '../creatorProvider/referralOperatingModelGate';
import { resolveR8CreatorCommercialContractAuthorityV1 } from './r8CreatorCommercialContractRuntime';

export type CreatorProfileStatus =
  | 'APPROVED_PENDING_ACTIVATION'
  | 'ACTIVE'
  | 'SUSPENDED'
  | 'REVOKED';

export type CreatorContextError =
  | 'UNAUTHORIZED'
  | 'CREATOR_PROFILE_REQUIRED'
  | 'PORTAL_UNAVAILABLE';

export type ResolvedCreatorContext =
  | { ok: false; error: CreatorContextError }
  | {
      ok: true;
      clerkUserId: string;
      creatorProfileId: string;
      creatorEconomicIdentityId: string;
      profileStatus: CreatorProfileStatus;
      referralIssuePermitted: boolean;
      r7ReferralIssueEligible: boolean;
      dashboardHistoryReadable: boolean;
    };

const HISTORY_READABLE: ReadonlySet<CreatorProfileStatus> = new Set([
  'ACTIVE',
  'SUSPENDED',
  'REVOKED',
]);

export function isCreatorProfileActiveForR5ReferralTouchV1(
  profileStatus: CreatorProfileStatus,
): boolean {
  return profileStatus === 'ACTIVE';
}

/** R7 Production / pre-activation path: direct compliance_cases probe. */
async function isCreatorReferralClearanceViaComplianceTableV1(
  creatorEconomicIdentityId: string,
): Promise<boolean> {
  const db = getSupabaseAdmin() as any;
  const { data, error } = await db
    .from('m55_r5_compliance_cases')
    .select('case_id')
    .eq('creator_economic_identity_id', creatorEconomicIdentityId)
    .in('status', ['OPEN', 'HOLD'])
    .or(
      'decision.is.null,decision.eq.KEEP_HOLD,decision.eq.REQUEST_CORRECTION,decision.eq.PAUSE_CREATOR,decision.eq.TERMINATE_PARTNERSHIP',
    )
    .limit(1);

  if (error) {
    throw new Error('PORTAL_UNAVAILABLE');
  }

  return (data ?? []).length === 0;
}

/** Isolated R8 contract: clearance RPC required; any failure fail-closed. */
async function isCreatorReferralClearanceViaRpcV1(
  creatorEconomicIdentityId: string,
): Promise<boolean> {
  const db = getSupabaseAdmin() as any;
  const { data, error } = await db.rpc('m55_r5_creator_referral_clearance_v1', {
    p_creator_economic_identity_id: creatorEconomicIdentityId,
  });

  if (error) {
    throw new Error('PORTAL_UNAVAILABLE');
  }

  return data === true;
}

export async function isCreatorReferralCapabilityPermittedV1(
  creatorEconomicIdentityId: string,
  profileStatus: CreatorProfileStatus,
  options?: { env?: NodeJS.ProcessEnv },
): Promise<boolean> {
  if (!isCreatorProfileActiveForR5ReferralTouchV1(profileStatus)) {
    return false;
  }

  const authority = resolveR8CreatorCommercialContractAuthorityV1(
    options?.env ?? process.env,
  );
  if (authority === 'FAIL_CLOSED_INCONSISTENT') {
    throw new Error('PORTAL_UNAVAILABLE');
  }
  if (authority === 'ISOLATED_R8_STRUCTURAL') {
    return isCreatorReferralClearanceViaRpcV1(creatorEconomicIdentityId);
  }
  return isCreatorReferralClearanceViaComplianceTableV1(creatorEconomicIdentityId);
}

export async function resolveCreatorContextFromSession(options?: {
  env?: NodeJS.ProcessEnv;
  /** Test seam only — production callers omit this and use Clerk auth. */
  authFn?: () => Promise<{ userId: string | null | undefined }>;
  /** Test seam only — production callers omit this and use getSupabaseAdmin. */
  getSupabaseAdminFn?: () => unknown;
}): Promise<ResolvedCreatorContext> {
  const env = options?.env ?? process.env;
  const { userId } = await (options?.authFn ?? auth)();
  if (!userId) {
    return { ok: false, error: 'UNAUTHORIZED' };
  }

  // Reject inconsistent isolation markers before any DB access (auth-only so far).
  const authority = resolveR8CreatorCommercialContractAuthorityV1(env);
  if (authority === 'FAIL_CLOSED_INCONSISTENT') {
    return { ok: false, error: 'PORTAL_UNAVAILABLE' };
  }

  const db = (options?.getSupabaseAdminFn ?? getSupabaseAdmin)() as any;
  const { data, error } = await db
    .from('m55_creator_profiles')
    .select('id, economic_identity_id, status')
    .eq('clerk_user_id', userId)
    .maybeSingle();

  if (error) {
    return { ok: false, error: 'PORTAL_UNAVAILABLE' };
  }
  if (!data?.id || !data.economic_identity_id) {
    return { ok: false, error: 'CREATOR_PROFILE_REQUIRED' };
  }

  const profileStatus = data.status as CreatorProfileStatus;
  const dashboardHistoryReadable = HISTORY_READABLE.has(profileStatus);
  let r7ReferralIssueEligible = false;
  let referralIssuePermitted = false;
  try {
    r7ReferralIssueEligible = await isCreatorReferralCapabilityPermittedV1(
      data.economic_identity_id as string,
      profileStatus,
      { env },
    );
    if (!r7ReferralIssueEligible) {
      referralIssuePermitted = false;
    } else if (authority === 'ISOLATED_R8_STRUCTURAL') {
      referralIssuePermitted = await isOperatingModelReferralGateMetV1(
        data.economic_identity_id as string,
      );
    } else {
      // Pre-activation Production/Preview: preserve R7 referral commercial path.
      referralIssuePermitted = true;
    }
  } catch {
    return { ok: false, error: 'PORTAL_UNAVAILABLE' };
  }

  return {
    ok: true,
    clerkUserId: userId,
    creatorProfileId: data.id as string,
    creatorEconomicIdentityId: data.economic_identity_id as string,
    profileStatus,
    referralIssuePermitted,
    r7ReferralIssueEligible,
    dashboardHistoryReadable,
  };
}

export async function resolveCreatorContextForEconomicIdentity(
  clerkUserId: string,
  clientSuppliedEconomicIdentityId: string | null | undefined,
): Promise<ResolvedCreatorContext> {
  const ctx = await resolveCreatorContextFromSession();
  if (!ctx.ok) return ctx;
  if (ctx.clerkUserId !== clerkUserId) {
    return { ok: false, error: 'UNAUTHORIZED' };
  }
  if (
    clientSuppliedEconomicIdentityId &&
    clientSuppliedEconomicIdentityId !== ctx.creatorEconomicIdentityId
  ) {
    return { ok: false, error: 'UNAUTHORIZED' };
  }
  return ctx;
}
