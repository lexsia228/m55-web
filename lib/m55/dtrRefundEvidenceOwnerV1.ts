import { USER_REF_HASH_RE, isValidClerkUserId } from './accountDeletionClerkWebhookContract';

export const M55_DELETION_SUBJECT_PREFIX = 'm55-del:' as const;

export function isM55DeletionSubjectId(value: string): boolean {
  return value.startsWith(M55_DELETION_SUBJECT_PREFIX);
}

export async function lookupDeletionSubjectIdByUserRefHashV1(
  db: any,
  userRefHash: string | null | undefined,
): Promise<string | null> {
  const hash = userRefHash?.trim() ?? '';
  if (!USER_REF_HASH_RE.test(hash)) return null;
  const { data, error } = await db
    .from('clerk_webhook_events')
    .select('deletion_subject_id')
    .eq('user_ref_hash', hash)
    .eq('status', 'succeeded')
    .not('deletion_subject_id', 'is', null)
    .order('completed_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  const subject = data?.deletion_subject_id;
  return typeof subject === 'string' && isM55DeletionSubjectId(subject) ? subject : null;
}

async function accountStillLiveV1(db: any, userId: string): Promise<boolean> {
  const ent = await db.from('entitlements').select('id').eq('user_id', userId).limit(1).maybeSingle();
  if (ent.data) return true;
  const wallet = await db.from('reply_ticket_wallets').select('id').eq('user_id', userId).limit(1).maybeSingle();
  return wallet.data != null;
}

/**
 * Retained refund evidence must use pseudonymous deletion subjects, not resurrected raw Clerk IDs.
 */
export async function resolveRefundEvidenceOwnerUserIdV1(
  db: any,
  params: { candidateUserId: string | null; userRefHash: string | null | undefined },
): Promise<string | null> {
  const candidate = params.candidateUserId?.trim() || null;
  if (candidate && isM55DeletionSubjectId(candidate)) {
    return candidate;
  }

  const deletionSubject = await lookupDeletionSubjectIdByUserRefHashV1(db, params.userRefHash);
  if (deletionSubject) {
    return deletionSubject;
  }

  if (candidate && isValidClerkUserId(candidate)) {
    const live = await accountStillLiveV1(db, candidate);
    if (!live) {
      return null;
    }
  }

  return candidate;
}

export function parseCheckoutSessionUserRefHashV1(
  metadata: Record<string, string> | null | undefined,
): string | null {
  if (!metadata) return null;
  const raw = metadata.user_ref_hash?.trim() ?? '';
  return USER_REF_HASH_RE.test(raw) ? raw : null;
}