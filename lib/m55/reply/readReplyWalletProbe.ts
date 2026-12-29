import { createHash } from 'crypto';
import { readWalletSpendableCountV1 } from './replyWalletSpendable';

/** Short stable hash — log correlation only; not reversible to Clerk id. */
export function hashUserIdForLedgerLog(userId: string): string {
  return createHash('sha256').update(userId, 'utf8').digest('hex').slice(0, 16);
}

/**
 * Read-only probe for reply_ticket_wallets (PR1 ledger observability).
 * Does not mutate wallet or ledger.
 */
export type ReplyWalletProbeResult = {
  availableCount: number | null;
  status: string | null;
  readError: boolean;
  /** Echo of optional probe context (`dtr_report_snapshots.id` when known). */
  requestedReportInstanceId?: string;
  /** True when lookup used (user_id, report_instance_id) scoped SELECT. */
  scopedWalletLookupActive: boolean;
};

export async function readReplyWalletProbe(
  db: any,
  userId: string,
  reportInstanceId?: string,
): Promise<ReplyWalletProbeResult> {
  const reportScope = reportInstanceId?.trim();

  if (reportScope) {
    const { data, error } = await db
      .from('reply_ticket_wallets')
      .select('id, status')
      .eq('user_id', userId)
      .eq('report_instance_id', reportScope)
      .maybeSingle();

    if (error) {
      console.error('[readReplyWalletProbe] scoped select failed', error);
      return {
        availableCount: null,
        status: null,
        readError: true,
        requestedReportInstanceId: reportScope,
        scopedWalletLookupActive: true,
      };
    }

    if (!data) {
      return {
        availableCount: null,
        status: null,
        readError: false,
        requestedReportInstanceId: reportScope,
        scopedWalletLookupActive: true,
      };
    }

    const st = data.status;
    const spendable = await readWalletSpendableCountV1(db, String(data.id));

    return {
      availableCount: spendable,
      status: typeof st === 'string' ? st : null,
      readError: spendable === null,
      requestedReportInstanceId: reportScope,
      scopedWalletLookupActive: true,
    };
  }

  const { data, error } = await db
    .from('reply_ticket_wallets')
    .select('id, status')
    .eq('user_id', userId)
    .maybeSingle();

  if (error) {
    console.error('[readReplyWalletProbe] select failed', error);
    return {
      availableCount: null,
      status: null,
      readError: true,
      scopedWalletLookupActive: false,
    };
  }

  if (!data) {
    return {
      availableCount: null,
      status: null,
      readError: false,
      scopedWalletLookupActive: false,
    };
  }

  const spendable = await readWalletSpendableCountV1(db, String(data.id));
  const st = data.status;
  return {
    availableCount: spendable,
    status: typeof st === 'string' ? st : null,
    readError: spendable === null,
    scopedWalletLookupActive: false,
  };
}
