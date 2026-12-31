import { cookies } from 'next/headers';
import { notFound } from 'next/navigation';
import DtrDrawerPreviewClient from '../../../components/dtr/__preview__/DtrDrawerPreviewClient';
import { getDtrDrawerPreviewReaderProps } from '../../../lib/m55/fixtures/dtrDrawerPreviewFixture';
import styles from '../../dtr/core/core.module.css';

function isPreviewBlockedInProduction(): boolean {
  if (process.env.NODE_ENV === 'production') return true;
  if (process.env.VERCEL_ENV === 'production') return true;
  return false;
}

function parseStemLane(raw: string | undefined): number | undefined {
  if (raw == null || !/^\d+$/.test(raw)) return undefined;
  return Math.min(9, Math.max(0, Number(raw)));
}

/** Dev fixture must not be statically cached — stem/openPanel are searchParams. */
export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'DTR Drawer Preview (dev)',
  robots: { index: false, follow: false },
};

export default async function DtrDrawerPreviewPage({
  searchParams,
}: {
  searchParams: Promise<{
    withConsult?: string;
    consultWallet?: string;
    lightUpgrade?: string;
    projection?: string;
    /** Dev fixture only: open a drawer panel without clicking (avoids Clerk keyless interception). */
    openPanel?: string;
    /** Dev fixture only: stem lane 0–9 for trait hero verification (no DB). */
    stem?: string;
  }>;
}) {
  if (isPreviewBlockedInProduction()) {
    notFound();
  }

  const sp = await searchParams;
  const withConsult = sp.withConsult === '1';
  const jar = await cookies();
  /** Cookie pin survives Clerk/host soft redirects that drop ?stem= (dev preview only). */
  const stemLaneIndexOverride =
    parseStemLane(sp.stem) ?? parseStemLane(jar.get('m55_dev_preview_stem')?.value);
  const readerProps = getDtrDrawerPreviewReaderProps(
    withConsult,
    sp.consultWallet,
    sp.projection === '1',
    stemLaneIndexOverride,
  );
  const openPanel =
    sp.openPanel === 'chapter-1' || sp.openPanel === 'summary' || sp.openPanel === 'consult'
      ? sp.openPanel
      : undefined;
  const resolvedStem =
    stemLaneIndexOverride ??
    readerProps.purchasedSnapshot.envelope.auditMeta.stemLaneIndex;
  const requestedStem = parseStemLane(sp.stem) ?? stemLaneIndexOverride;

  return (
    <main
      className={styles.page}
      data-m55-dev-preview="dtr-drawer"
      data-m55-experience-tier="PREMIUM"
      data-m55-visual-authority="premium.experience.home_editorial_sample_v1"
      data-m55-premium-state="purchased.report.body"
      data-m55-dev-stem-requested={requestedStem != null ? String(requestedStem) : undefined}
      data-m55-dev-stem-resolved={String(resolvedStem)}
    >
      <script
        dangerouslySetInnerHTML={{
          __html:
            requestedStem != null
              ? `(function(){var s=${JSON.stringify(String(requestedStem))};try{document.cookie='m55_dev_preview_stem='+s+'; path=/; SameSite=Lax; max-age=3600';}catch(e){}try{sessionStorage.setItem('m55_dev_preview_stem',s);}catch(e){}try{window.name='m55devstem:'+s;}catch(e){}})();`
              : `(function(){try{var u=new URL(location.href);if(u.searchParams.get('stem'))return;var n=window.name||'';if(n.indexOf('m55devstem:')!==0)return;var s=n.slice(11);if(!/^\\d$/.test(s))return;u.searchParams.set('stem',s);location.replace(u.pathname+u.search+u.hash);}catch(e){}})();`,
        }}
      />
      {/* Shell chrome (PublicHeader/Footer) is owned by DtrDrawerPreviewClient. */}
      <DtrDrawerPreviewClient
        {...readerProps}
        showLightUpgrade={sp.lightUpgrade === '1'}
        initialOpenPanel={openPanel}
        requestedStem={requestedStem}
        resolvedStem={resolvedStem}
      />
    </main>
  );
}
