'use client';

import { usePathname } from 'next/navigation';
import { useAuth } from '@clerk/nextjs';
import { useEffect, useState } from 'react';
import { readSelfFunnelStage } from '../../lib/m55/selfFunnel/selfFunnelClientStore';
import { resolveCoreRouteView } from '../../lib/m55/selfFunnel/selfFunnelRuntimeState';
import { resolvePublicHeaderState } from '../../lib/m55/commercialUx/publicHeaderState';
import { PublicHeader } from './PublicHeader';

/**
 * Reads the resolved owner’s funnel stage at shell level and passes explicit header contract inputs.
 * PublicHeader must not read localStorage/sessionStorage directly.
 */
export function PublicHeaderContainer() {
  const pathname = usePathname() ?? '/';
  const { isLoaded, isSignedIn, userId } = useAuth();
  const ownerId = !isLoaded ? undefined : isSignedIn ? userId ?? undefined : null;
  const [funnelResult, setFunnelResult] = useState<{ ownerId: string | null; available: boolean } | null>(null);

  useEffect(() => {
    if (!isLoaded || ownerId === undefined) {
      setFunnelResult(null);
      return;
    }

    const sync = () => {
      const stage = readSelfFunnelStage(ownerId);
      setFunnelResult({ ownerId, available: resolveCoreRouteView(stage) === 'result' });
    };
    sync();
    window.addEventListener('m55:profile_updated', sync);
    window.addEventListener('pageshow', sync);
    window.addEventListener('focus', sync);
    return () => {
      window.removeEventListener('m55:profile_updated', sync);
      window.removeEventListener('pageshow', sync);
      window.removeEventListener('focus', sync);
    };
  }, [isLoaded, ownerId, pathname]);

  const freeResultAvailable = isLoaded && funnelResult?.ownerId === ownerId && funnelResult?.available === true;
  const coreHasResult = freeResultAvailable && (pathname === '/core' || pathname.startsWith('/core/'));
  const headerState = resolvePublicHeaderState({
    pathname,
    freeResultAvailable,
    signedIn: Boolean(isSignedIn),
    coreHasResult,
  });

  return <PublicHeader state={headerState} pathname={pathname} />;
}
