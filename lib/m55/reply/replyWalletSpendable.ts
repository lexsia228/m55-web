/**
 * Wallet reads backed by the database grant-validity contract. Server-only.
 * `null` means the balance could not be read; callers must not treat it as a balance.
 * Aggregate counters are used only when the rights migration is not applied.
 */
import { isRightsContractAbsentError } from '../dtrPurchaseFulfillmentGate';

function toCount(value: unknown): number | null {
  if (value === null || value === undefined) return null;
  const n = Number(value);
  return Number.isFinite(n) ? Math.max(0, Math.trunc(n)) : null;
}

export async function readWalletSpendableCountV1(db: any, walletId: string): Promise<number | null> {
  if (!walletId.trim()) return null;
  const { data, error } = await db.rpc('m55_dtr_wallet_spendable_count_v1', {
    p_wallet_id: walletId,
  });
  if (!error) return toCount(data);
  if (!isRightsContractAbsentError(error)) return null;
  const legacy = await db
    .from('reply_ticket_wallets')
    .select('available_count')
    .eq('id', walletId)
    .maybeSingle();
  return legacy.error ? null : toCount(legacy.data?.available_count);
}

/** Included and purchased units from purchases that are not refunded. */
export async function readWalletLiveCountsV1(
  db: any,
  walletId: string,
): Promise<{ included: number; purchased: number } | null> {
  if (!walletId.trim()) return null;
  const { data, error } = await db.rpc('m55_dtr_wallet_live_counts_v1', { p_wallet_id: walletId });
  let included: number | null;
  let purchased: number | null;
  if (!error) {
    included = toCount(data?.included);
    purchased = toCount(data?.purchased);
  } else {
    if (!isRightsContractAbsentError(error)) return null;
    const legacy = await db
      .from('reply_ticket_wallets')
      .select('initial_included_count, purchased_count')
      .eq('id', walletId)
      .maybeSingle();
    if (legacy.error) return null;
    included = toCount(legacy.data?.initial_included_count);
    purchased = toCount(legacy.data?.purchased_count);
  }
  return included === null || purchased === null ? null : { included, purchased };
}
