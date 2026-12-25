'use client';

import { useEffect, useMemo, useState } from 'react';
import { ensureSealedCoreResult } from '../../lib/m55/coreResult/store';
import { resolveTraitIdentity } from '../../lib/m55/commercialUx/traitIdentityCatalog';
import { PREMIUM_FUNNEL_PAGE_CONTENT as C } from '../../lib/m55/commercialUx/experience/pageContent/premiumFunnelCopy';
import { M55_METHOD_CANONICAL_COPY } from '../../lib/m55/method/m55MethodAuthority';
import {
  resolveOwnerBoundSnapshot,
  type OwnerBoundSnapshot,
} from '../../lib/m55/selfFunnel/coreEssenceOwnerBinding';
import {
  readPremiumFreeResultPrerequisite,
  resolveFunnelStorageOwnerKey,
} from '../../lib/m55/selfFunnel/selfFunnelClientStore';
import styles from './DtrPaidDecisionUx.module.css';

type StripView = {
  traitName: string;
  sentenceJa: string;
};

type Props = {
  ownerId: string | null;
  ownerReady: boolean;
};

/**
 * Compact free→Premium continuity strip shown before paid Q1/6.
 * Trait + tagline, then L1 birth/calendar foundation, L2/L3 emphasis, and effort.
 */
export default function DtrPaidResultContextStrip({ ownerId, ownerReady }: Props) {
  const ownerKey = useMemo(
    () => (ownerReady ? resolveFunnelStorageOwnerKey(ownerId) : null),
    [ownerId, ownerReady],
  );
  const [boundSnapshot, setBoundSnapshot] = useState<OwnerBoundSnapshot<StripView> | null>(null);

  useEffect(() => {
    if (!ownerReady || !ownerKey) {
      setBoundSnapshot(null);
      return;
    }
    const prereq = readPremiumFreeResultPrerequisite(ownerId);
    if (!prereq) {
      setBoundSnapshot(null);
      return;
    }
    const sealed = ensureSealedCoreResult(ownerId, prereq.profile);
    const identity = resolveTraitIdentity(sealed.stemLaneIndex);
    if (!identity) {
      setBoundSnapshot(null);
      return;
    }
    setBoundSnapshot({
      ownerKey,
      traitName: identity.traitName,
      sentenceJa: identity.canonicalTagline,
    });
  }, [ownerId, ownerKey, ownerReady]);

  const view = resolveOwnerBoundSnapshot(boundSnapshot, ownerKey, ownerReady);

  if (!view) return null;

  return (
    <aside
      className={styles.contextStrip}
      data-testid="m55-paid-result-context"
      aria-label="無料結果からの続き"
      data-m55-visual-subsystem="self"
      data-m55-premium-owner-key={ownerKey ?? ''}
    >
      <p className={styles.contextTrait}>
        あなたの資質 <strong>{view.traitName}</strong>
      </p>
      <p className={styles.contextSentence}>{view.sentenceJa}</p>
      <p className={styles.contextSentence}>
        {M55_METHOD_CANONICAL_COPY.questionnaireBirthFoundationJa}
      </p>
      <p className={styles.contextSentence}>
        {M55_METHOD_CANONICAL_COPY.questionnaireFoundationJa}
      </p>
      <p className={styles.contextEffort}>{C.preQuestionEffortJa}</p>
    </aside>
  );
}