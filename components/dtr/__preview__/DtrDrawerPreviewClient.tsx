'use client';

import DtrFullReader from '../DtrFullReader';
import { useEffect, useRef, type ComponentProps } from 'react';
import upgradeStyles from '../LightToFullUpgradeCta.module.css';
import CorePairReadingCrossSell from '../../core/CorePairReadingCrossSell';
import { PublicHeaderContainer } from '../../shell/PublicHeaderContainer';
import { PublicFooter } from '../../../app/_components/PublicFooter';
import corePage from '../../../app/dtr/core/core.module.css';
import layoutStyles from '../../../app/dtr/core/layout.module.css';

type DtrFullReaderProps = ComponentProps<typeof DtrFullReader>;

const STEM_COOKIE = 'm55_dev_preview_stem';
const STEM_STORE = 'm55_dev_preview_stem';
const STEM_NAME_PREFIX = 'm55devstem:';

function parseStemLane(raw: string | null | undefined): number | undefined {
  if (raw == null || !/^\d+$/.test(raw)) return undefined;
  return Math.min(9, Math.max(0, Number(raw)));
}

function readCookieStem(): number | undefined {
  try {
    const hit = document.cookie
      .split(';')
      .map((part) => part.trim())
      .find((part) => part.startsWith(`${STEM_COOKIE}=`));
    return parseStemLane(hit?.slice(STEM_COOKIE.length + 1));
  } catch {
    return undefined;
  }
}

function readWindowNameStem(): number | undefined {
  try {
    const name = window.name || '';
    if (!name.startsWith(STEM_NAME_PREFIX)) return undefined;
    return parseStemLane(name.slice(STEM_NAME_PREFIX.length));
  } catch {
    return undefined;
  }
}

function persistStem(stem: number) {
  try {
    document.cookie = `${STEM_COOKIE}=${stem}; path=/; SameSite=Lax; max-age=3600`;
  } catch {
    /* preview identity still held by window.name across Clerk host flips */
  }
  try {
    sessionStorage.setItem(STEM_STORE, String(stem));
  } catch {
    /* ignore */
  }
  try {
    window.name = `${STEM_NAME_PREFIX}${stem}`;
  } catch {
    /* ignore */
  }
}

/**
 * Dev-only preview shell mirrors /dtr/core layout chrome (PublicHeader + PublicFooter).
 * Does not change Clerk auth, ownership, API, or Production blocking.
 *
 * Stem identity: SSR props are authoritative when ?stem= survives.
 * Clerk keyless host-flip (127.0.0.1 → localhost) drops the query and origin cookies.
 * window.name survives that same-tab hop so requested stem can be restored once.
 */
export default function DtrDrawerPreviewClient({
  showLightUpgrade = false,
  initialOpenPanel,
  requestedStem,
  resolvedStem,
  ...props
}: DtrFullReaderProps & {
  showLightUpgrade?: boolean;
  requestedStem?: number;
  resolvedStem?: number;
}) {
  const stemKey =
    typeof requestedStem === 'number'
      ? requestedStem
      : typeof resolvedStem === 'number'
        ? resolvedStem
        : props.purchasedSnapshot.envelope.auditMeta.stemLaneIndex;

  const pinRef = useRef<{
    resolvedStem: number;
    purchasedSnapshot: DtrFullReaderProps['purchasedSnapshot'];
    premiumProjection: DtrFullReaderProps['premiumProjection'];
  } | null>(null);

  if (!pinRef.current || pinRef.current.resolvedStem !== stemKey) {
    pinRef.current = {
      resolvedStem: stemKey,
      purchasedSnapshot: props.purchasedSnapshot,
      premiumProjection: props.premiumProjection,
    };
  }

  const pinned = pinRef.current;

  useEffect(() => {
    const url = new URL(window.location.href);
    const urlStem = parseStemLane(url.searchParams.get('stem'));
    if (typeof requestedStem === 'number' && Number.isFinite(requestedStem)) {
      persistStem(requestedStem);
    }
    const pinnedStem =
      urlStem ??
      (typeof requestedStem === 'number' ? requestedStem : undefined) ??
      readWindowNameStem() ??
      parseStemLane(sessionStorage.getItem(STEM_STORE)) ??
      readCookieStem();
    if (pinnedStem == null) return;
    persistStem(pinnedStem);
    if (urlStem === pinnedStem) return;
    url.searchParams.set('stem', String(pinnedStem));
    const next = `${url.pathname}${url.search}${url.hash}`;
    if (`${window.location.pathname}${window.location.search}${window.location.hash}` !== next) {
      window.location.replace(next);
    }
  }, [requestedStem, resolvedStem]);

  return (
    <div
      className={layoutStyles.shell}
      data-m55-dtr-reader-shell="true"
      data-m55-public-shell
      data-m55-pathname="/dtr/core"
      data-m55-archetype="DIGITAL_PUBLICATION"
      data-m55-dev-preview-shell="dtr-drawer"
      data-m55-dev-stem-requested={
        typeof requestedStem === 'number' ? String(requestedStem) : undefined
      }
      data-m55-dev-stem-resolved={String(pinned.resolvedStem)}
    >
      <div
        className={layoutStyles.printHiddenHeader}
        data-m55-dtr-reader-public-header="true"
        data-m55-print-hide
      >
        <PublicHeaderContainer />
      </div>
      <DtrFullReader
        key={`dtr-preview-stem-${pinned.resolvedStem}`}
        {...props}
        purchasedSnapshot={pinned.purchasedSnapshot}
        premiumProjection={pinned.premiumProjection}
        devPreviewFixtureReady
        initialOpenPanel={initialOpenPanel}
      />
      <div className={corePage.upgradeAssist}>
        <CorePairReadingCrossSell tone="night" />
      </div>
      {showLightUpgrade ? (
        <div className={upgradeStyles.subtle} data-testid="m55-light-upgrade-preview">
          <button type="button" className={upgradeStyles.subtleBtn} disabled>
            FULL化を確認する
          </button>
          <p className={upgradeStyles.note}>開発プレビューでは購入処理を行いません。</p>
        </div>
      ) : null}
      <PublicFooter />
    </div>
  );
}
