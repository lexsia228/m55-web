import { NextResponse } from 'next/server';
import { PRIVATE_JSON_RESPONSE_HEADERS } from '../../../../../lib/m55/creatorDistribution/security';
import { syncCreatorProviderSnapshotForSessionV1 } from '../../../../../lib/m55/creatorProvider/onboardingService';
import { parseClientIdempotencyKey } from '../../../../../lib/m55/creatorProvider/contract';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

function parseSyncSnapshotBody(json: unknown): { idempotencyKey: string } | null {
  if (json == null || typeof json !== 'object') return null;
  const body = json as Record<string, unknown>;
  const idempotencyKey = parseClientIdempotencyKey(body.idempotencyKey);
  if (!idempotencyKey) return null;
  return { idempotencyKey };
}

export async function POST(request: Request) {
  const contentType = request.headers.get('content-type')?.toLowerCase() ?? '';
  if (!contentType.includes('application/json')) {
    return NextResponse.json({ error: 'INVALID_INPUT' }, { status: 400, headers: PRIVATE_JSON_RESPONSE_HEADERS });
  }

  let json: unknown;
  try {
    json = await request.json();
  } catch {
    return NextResponse.json({ error: 'INVALID_INPUT' }, { status: 400, headers: PRIVATE_JSON_RESPONSE_HEADERS });
  }
  const parsed = parseSyncSnapshotBody(json);
  if (!parsed) {
    return NextResponse.json({ error: 'INVALID_INPUT' }, { status: 400, headers: PRIVATE_JSON_RESPONSE_HEADERS });
  }

  const requestOrigin = request.headers.get('origin');
  const result = await syncCreatorProviderSnapshotForSessionV1({
    idempotencyKey: parsed.idempotencyKey,
    requestOrigin,
  });

  if (!result.ok) {
    const status =
      result.error === 'UNAUTHORIZED'
        ? 401
        : result.error === 'FORBIDDEN' ||
            result.error === 'CREATOR_PROFILE_REQUIRED' ||
            result.error === 'ORIGIN_FORBIDDEN' ||
            result.error === 'PROVIDER_NOT_LINKED'
          ? 403
          : result.error === 'INVALID_INPUT'
            ? 400
            : result.error === 'PROVIDER_SURFACE_INACTIVE'
              ? 403
              : result.error === 'COMMERCIAL_AUTHORITY_INCONSISTENT'
                ? 503
                : result.error === 'RATE_LIMITED' || result.error === 'ISOLATED_RUNTIME_NOT_VERIFIED'
                  ? 429
                  : result.error === 'PROVIDER_ACCOUNT_BINDING_CONFLICT'
                    ? 409
                    : 503;
    return NextResponse.json(
      { error: result.error, retryable: result.retryable ?? false },
      { status, headers: PRIVATE_JSON_RESPONSE_HEADERS },
    );
  }

  return NextResponse.json(
    {
      outcome: result.outcome,
      readiness: result.readiness,
      taxProfile: result.taxProfile,
      adapterMode: result.adapterMode,
    },
    { headers: PRIVATE_JSON_RESPONSE_HEADERS },
  );
}