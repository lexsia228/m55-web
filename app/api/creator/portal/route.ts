import { NextResponse } from 'next/server';
import { resolveR8CreatorCommercialContractAuthorityV1 } from '../../../../lib/m55/creatorDashboard/r8CreatorCommercialContractRuntime';
import { getCreatorPortal } from '../../../../lib/m55/creatorDistribution/repository';
import { PRIVATE_RESPONSE_HEADERS, requireCreatorUserId } from '../../../../lib/m55/creatorDistribution/security';

export const dynamic = 'force-dynamic';
export async function GET() {
  const userId = await requireCreatorUserId();
  if (!userId) return NextResponse.json({ error: 'UNAUTHORIZED' }, { status: 401, headers: PRIVATE_RESPONSE_HEADERS });
  try {
    const portal = await getCreatorPortal(userId);
    return NextResponse.json(
      {
        ...portal,
        commercialContractAuthority: resolveR8CreatorCommercialContractAuthorityV1(),
      },
      { headers: PRIVATE_RESPONSE_HEADERS },
    );
  } catch {
    return NextResponse.json({ error: 'PORTAL_UNAVAILABLE' }, { status: 503, headers: PRIVATE_RESPONSE_HEADERS });
  }
}
