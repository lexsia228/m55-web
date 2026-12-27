'use client';

import { useEffect, useId, useState } from 'react';
import Link from 'next/link';
import { ProfileRepository } from '../../lib/soul/profile';
import { GUEST_PROFILE_INTAKE_COPY_V1 } from '../../lib/m55/freeResult/guestFreeJourneyCopyV1';
import { FREE_FUNNEL_PAGE_CONTENT as C } from '../../lib/m55/commercialUx/experience/pageContent/freeFunnelCopy';
import { M55_COMMERCIAL_TERMINOLOGY as T } from '../../lib/m55/commercialUx/terminology';
import { M55_METHOD_CANONICAL_ROUTE, M55_METHOD_ROUTE_LINK_LABEL_JA } from '../../lib/m55/method/m55MethodAuthority';
import { TOP_FREE_ENTRY_PUBLIC_COPY } from '../../lib/m55/topFreeEntryPublicCopy';
import type { ProfileIntakeSaveOperation } from '../../lib/m55/selfFunnel/coreEssenceOwnerBinding';
import CoreFreeContinuousFlowProgress from './CoreFreeContinuousFlowProgress';
import CoreFreeSegmentedDobFields from './CoreFreeSegmentedDobFields';
import styles from './CoreExperience.module.css';

/** Shared anonymous / first-paint H1 — must stay stable across loading → locked. */
export const CORE_PUBLIC_ENTRY_H1_JA = '無料で自分の傾向を見る';

export const CORE_PUBLIC_RELATED_LINKS: ReadonlyArray<{
  href: string;
  label: string;
  testId?: string;
}> = [
  { href: '/home', label: C.homeLinkJa, testId: 'm55-core-locked-home-link' },
  { href: M55_METHOD_CANONICAL_ROUTE, label: M55_METHOD_ROUTE_LINK_LABEL_JA },
  { href: '/ten-views', label: `${T.tenQualities}を見る` },
  { href: '/self-understanding', label: '自己理解について読む' },
  { href: '/synastry', label: T.pairEntry },
];

type Props =
  | {
      ownerId: null;
      interactionEnabled: false;
      profileSaveOperation?: never;
      onTryCommitProfile?: never;
      profileIntakeEnabled?: never;
    }
  | {
      ownerId: string | null;
      interactionEnabled?: true;
      profileSaveOperation: ProfileIntakeSaveOperation;
      onTryCommitProfile: (
        operation: ProfileIntakeSaveOperation,
        profile: { nickname: string; birthDate: string },
      ) => boolean;
      /** UI-only; stale submit callbacks must still be rejected at commit boundary. */
      profileIntakeEnabled?: boolean;
    };

function CorePublicRelatedNav() {
  return (
    <nav aria-label="関連ページ" data-testid="m55-core-public-initial-nav">
      <ul className={styles.sectionLead}>
        {CORE_PUBLIC_RELATED_LINKS.map((item) => (
          <li key={item.href}>
            <Link
              href={item.href}
              className={styles.coreProfileGateSecondaryLink}
              data-testid={item.testId}
            >
              {item.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/**
 * Inline /core profile gate — nickname + segmented DOB (no native date picker).
 * Public H1 / lead / related links are shared with the pre-hydration first paint.
 * Pre-hydration keeps the same form geometry (inert) so hydration does not shift layout.
 */
export default function CoreFreeProfileIntakeSection({
  ownerId,
  interactionEnabled = true,
  profileSaveOperation,
  onTryCommitProfile,
  profileIntakeEnabled = true,
}: Props) {
  const nickId = useId();
  const [nickname, setNickname] = useState('');
  const [nickError, setNickError] = useState<string | null>(null);
  const leadJa = TOP_FREE_ENTRY_PUBLIC_COPY.freeEntry.leadJa.replace(/\n/g, '');
  const titleId = interactionEnabled
    ? 'core-free-profile-intake-title'
    : 'core-public-initial-title';

  useEffect(() => {
    if (!interactionEnabled) return;
    const existing = ProfileRepository.get(ownerId);
    const hint = existing?.nickname?.trim() ?? '';
    if (hint) setNickname(hint);
  }, [ownerId, interactionEnabled]);

  function handleDobConfirmed(birthDateIso: string) {
    if (!interactionEnabled || !profileIntakeEnabled || !profileSaveOperation || !onTryCommitProfile) return;
    const nick = nickname.trim();
    if (!nick) {
      setNickError('ニックネームを入力してください。');
      return;
    }
    setNickError(null);
    onTryCommitProfile(profileSaveOperation, { nickname: nick, birthDate: birthDateIso });
  }

  return (
    <section
      className={`${styles.section} ${styles.coreSectionSurface} ${styles.freeGuidedShell} ${styles.freeProfileIntakeShell}`}
      aria-labelledby={titleId}
      aria-busy={interactionEnabled ? undefined : true}
      data-testid={interactionEnabled ? 'm55-core-profile-intake' : 'm55-core-public-initial'}
      data-m55-core-public-initial={interactionEnabled ? undefined : 'true'}
      data-m55-profile-save-operation={profileSaveOperation && JSON.stringify(profileSaveOperation)}
    >
      <div className={styles.freeGuidedVisualCol}>
        <p className={styles.freeGuidedSupportLabel}>{C.lockedOverlineJa}</p>
        <h1
          id={titleId}
          className={styles.freeContinuousQuestionTitle}
          data-testid="m55-core-prerequisite-headline"
        >
          {CORE_PUBLIC_ENTRY_H1_JA}
        </h1>
        <p className={styles.sectionLead}>{leadJa}</p>
        <p className={styles.sectionLead}>{C.lockedSupport1Ja}</p>
        <CoreFreeContinuousFlowProgress stepNumber={1} completedCount={0} />
      </div>
      <div className={styles.freePaperStack} data-sheets="1">
        <i className={styles.freePaperSheet} style={{ ['--k' as string]: 2 }} aria-hidden />
        <i className={styles.freePaperSheet} style={{ ['--k' as string]: 1 }} aria-hidden />
      <div className={styles.freeGuidedFormCol} data-testid="m55-core-locked">
        {/*
          Same nickname + DOB geometry for loading and locked.
          Pre-hydration is inert: no focusable writes, no profile I/O, no submit side effects.
        */}
        <div
          className={styles.freeProfileIntakeFormRegion}
          data-testid="m55-core-intake-form-region"
          data-m55-intake-inert={interactionEnabled ? undefined : 'true'}
          {...(interactionEnabled ? {} : { inert: true })}
        >
          <label htmlFor={nickId} className={styles.freeProfileNickLabel}>
            ニックネーム
          </label>
          <input
            id={nickId}
            type="text"
            name="nickname"
            autoComplete={interactionEnabled ? 'nickname' : 'off'}
            value={nickname}
            disabled={!interactionEnabled}
            readOnly={!interactionEnabled}
            tabIndex={interactionEnabled ? undefined : -1}
            onChange={(e) => {
              if (!interactionEnabled) return;
              setNickname(e.target.value);
              setNickError(null);
            }}
            className={styles.freeProfileNickInput}
            placeholder="表示名"
            data-testid="m55-free-profile-nickname"
          />
          {nickError ? (
            <p className={styles.freeSegmentedDobError} role="alert">
              {nickError}
            </p>
          ) : null}

          <p className={styles.freeProfileDobLabel}>生年月日</p>
          <CoreFreeSegmentedDobFields
            initialIsoDate=""
            onValidSubmit={handleDobConfirmed}
            submitLabelJa={GUEST_PROFILE_INTAKE_COPY_V1.primaryActionJa}
            submitTestId="m55-core-start-intake"
            submitDisabled={!interactionEnabled || !profileIntakeEnabled}
          />
        </div>

        <p className={styles.freeGuidedTrustRow} data-testid="m55-core-intake-trust">
          約1分・正解なし
        </p>
        <p className={styles.freeGuidedPrivacy}>{GUEST_PROFILE_INTAKE_COPY_V1.loginHintJa}</p>
        <CorePublicRelatedNav />
      </div>
      </div>
    </section>
  );
}