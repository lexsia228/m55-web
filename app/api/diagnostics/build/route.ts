import { NextResponse } from "next/server";

export const runtime = "nodejs";

export async function GET() {
  return NextResponse.json({
    vercel_env: process.env.VERCEL_ENV ?? null,
    vercel_git_sha: process.env.VERCEL_GIT_COMMIT_SHA ?? null,
    vercel_branch: process.env.VERCEL_GIT_COMMIT_REF ?? null,
    node_env: process.env.NODE_ENV ?? null,
  }, {
    headers: { "Cache-Control": "no-store" },
  });
}

export async function POST(request: Request) {
  try {
    const { runtimeBindingResponse } = process.env.VERCEL_ENV === 'production'
      ? await import('../../../../lib/m55/diagnostics/r8ProductionRuntimeBindingProof')
      : await import('../../../../lib/m55/previewRemoteApply/pairP5RuntimeBindingProof');
    return await runtimeBindingResponse(request);
  } catch {
    return new Response(null, { status: 404, headers: { 'Cache-Control': 'no-store' } });
  }
}
