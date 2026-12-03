import 'server-only';
import type { R8ProviderAccountSnapshotV1 } from './contract';
import { isProviderSnapshotFieldsGreenV1 } from './providerPayoutReadinessPredicate';
import { loadProviderAccountByEconomicIdentityV1 } from './providerAccountRepository';

export {
  PROVIDER_EVENT_CAPABILITY_DOWNGRADE_V1,
  PROVIDER_EVENT_CAPABILITY_RECOVERY_V1,
} from './providerFreshness';

export function snapshotObservedCapabilityGreenV1(
  snapshot: R8ProviderAccountSnapshotV1 | null,
): boolean {
  if (!snapshot) return false;
  return isProviderSnapshotFieldsGreenV1(snapshot);
}

export async function isProviderCapabilityDowngradeActiveFromDbV1(input: {
  creatorEconomicIdentityId: string;
  storedSnapshot: R8ProviderAccountSnapshotV1 | null;
}): Promise<boolean> {
  if (!snapshotObservedCapabilityGreenV1(input.storedSnapshot)) {
    return true;
  }
  let row;
  try {
    row = await loadProviderAccountByEconomicIdentityV1(input.creatorEconomicIdentityId);
  } catch {
    return true;
  }
  if (!row) return true;
  return row.providerCapabilityDowngradeActive;
}