'use client';

import { useAuth } from '@clerk/nextjs';
import { useEffect, useMemo, useState } from 'react';
import { ensureSealedCoreResult } from '../../lib/m55/coreResult/store';
import { buildFreeDepthAnalysisV1 } from '../../lib/m55/freeResult/buildFreeDepthAnalysisV1';
import { resolveTraitIdentity } from '../../lib/m55/commercialUx/traitIdentityCatalog';
import { STATIC_FREE_TO_PAID_BRIDGE } from '../core/corePublicCopy';
import {
  resolveOwnerBoundSnapshot,
  type OwnerBoundSnapshot,
} from '../../lib/m55/selfFunnel/coreEssenceOwnerBinding';
import { readPremiumFreeResultPrerequisite } from '../../lib/m55/selfFunnel/selfFunnelClientStore';
import { resolveFunnelStorageOwnerKey } from '../../lib/m55/selfFunnel/selfFunnelClientStore';
import PremiumExperienceSurface from '../experience/PremiumExperienceSurface';
import styles from './DtrLpPremiumContinuity.module.css';

type ContinuityView = {
  traitName: string;
  titleJa: string;
  continuationJa: string;
  lockedHeadingsJa: readonly string[];
};

export default function DtrLpPremiumContinuityIntro() {
  const { userId, isLoaded } = useAuth();
  const ownerKey = useMemo(
    () => (isLoaded ? resolveFunnelStorageOwnerKey(userId) : null),
    [isLoaded, userId],
  );
  const [boundSnapshot, setBoundSnapshot] = useState<OwnerBoundSnapshot<ContinuityView> | null>(
    null,
  );

  useEffect(() => {
    if (!isLoaded || !ownerKey) {
      setBoundSnapshot(null);
      return;
    }
    const prereq = readPremiumFreeResultPrerequisite(userId ?? null);
    if (!prereq) {
      setBoundSnapshot(null);
      return;
    }
    const { profile, committedAnswers } = prereq;
    const sealed = ensureSealedCoreResult(userId ?? null, profile);

    const depthBuilt = buildFreeDepthAnalysisV1({
      birthDate: profile.birthDate,
      stemLaneIndex: sealed.stemLaneIndex,
      freeAnswerSet: committedAnswers,
    });
    if (!depthBuilt.ok) {
      setBoundSnapshot(null);
      return;
    }

    const identity = resolveTraitIdentity(sealed.stemLaneIndex);
    if (!identity) {
      setBoundSnapshot(null);
      return;
    }

    setBoundSnapshot({
      ownerKey,
      traitName: identity.traitName,
      titleJa: identity.premiumContinuityTemplate,
      continuationJa: depthBuilt.value.premiumOpenLoopJa,
      lockedHeadingsJa: depthBuilt.value.premiumLockedHeadingsJa.slice(0, 2),
    });
  }, [isLoaded, userId, ownerKey]);

  const view = resolveOwnerBoundSnapshot(boundSnapshot, ownerKey, isLoaded);

  useEffect(() => {
    if (!view) return;
    if (window.location.hash !== '#m55-paid-questionnaire') return;

    let innerFrame = 0;
    const outerFrame = requestAnimationFrame(() => {
      innerFrame = requestAnimationFrame(() => {
        document
          .getElementById('m55-paid-questionnaire')
          ?.scrollIntoView({ block: 'start' });
      });
    });

    return () => {
      cancelAnimationFrame(outerFrame);
      if (innerFrame) cancelAnimationFrame(innerFrame);
    };
  }, [view]);

  if (!view) return null;

  const copy = STATIC_FREE_TO_PAID_BRIDGE;

  return (
    <PremiumExperienceSurface stateId="premium.lp.prerequisite" testId="m55-premium-experience-continuity">
    <section
      className={styles.root}
      aria-labelledby="dtr-lp-continuity-heading"
      data-testid="m55-dtr-lp-continuity"
      data-m55-premium-owner-key={ownerKey ?? ''}
    >
      <h2 id="dtr-lp-continuity-heading" className={styles.title}>
        {view.titleJa}
      </h2>
      <p className={styles.continuation}>{view.continuationJa}</p>
      <ul className={styles.lockedList}>
        {view.lockedHeadingsJa.map((heading) => (
          <li key={heading}>{heading}</li>
        ))}
      </ul>
      <ul className={styles.outcomes}>
        {copy.outcomesJa.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
      <p className={styles.support}>{copy.ctaSupportJa}</p>
    </section>
    </PremiumExperienceSurface>
  );
}