'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  PaidCompatibilityChapter,
  PaidCompatibilityReportSnapshot,
} from '../../lib/m55/compatibility/buildPaidCompatibilityReportV1';
import {
  M55_FUNNEL_EVENTS,
  trackFunnelAction,
  trackFunnelImpressionOnce,
} from '../../lib/m55/privacySafeFunnelAnalytics';
import PairResultSignature from './PairResultSignature';
import CompatibilityPaidShareBlock from '../narrative/CompatibilityPaidShareBlock';
import CompatibilityIncludedReplyConsult from './CompatibilityIncludedReplyConsult';
import ReaderExperienceDock from '../reader/ReaderExperienceDock';
import { attachReaderLightField } from '../reader/ReaderLightField';
import styles from './PaidCompatibilityReportReader.module.css';
import {
  legacyPairDisplayIdentity,
  type PairDisplayIdentityV1,
} from '../../lib/m55/compatibility/pairDisplayIdentity';
import {
  inferRelationStatusFromSnapshot,
  LEGACY_FIELD_RECOVERY_GUIDANCE_LEAD,
  LEGACY_FIELD_RECOVERY_GUIDANCE_TAIL,
  LEGACY_FIELD_RECOVERY_SUPPORT_HREF,
  paidCompatibilityPhraseBlockLabelForChapter,
  paidCompatibilityReportDisplayLimits,
  preparePaidCompatibilityReportForDisplay,
} from '../../lib/m55/compatibility/paidCompatibilityReportDisplayV1';

/**
 * Prefs scope from ownedReportId.
 * Reuse the product opaque id only. Unexpected shapes → session-only (null).
 * Never put names / birth / report body in the key. No dual-hash fallback.
 */
function opaquePairPrefsScope(ownedReportId: string | undefined): string | null {
  const id = ownedReportId?.trim() ?? '';
  if (!id) return null;
  if (/^[A-Za-z0-9_-]{8,128}$/.test(id)) return `p:id:${id}`;
  return null;
}

function phraseSpeakerBlockLabel(
  chapter: PaidCompatibilityChapter,
  relationStatusId: ReturnType<typeof inferRelationStatusFromSnapshot>,
): string {
  return paidCompatibilityPhraseBlockLabelForChapter(chapter, relationStatusId);
}

function perspectiveBlockLabel(
  side: 'self' | 'partner',
  displayIdentity: PairDisplayIdentityV1,
): string {
  return side === 'self'
    ? `${displayIdentity.selfLabel}から見えること`
    : `${displayIdentity.partnerLabel}から見えること`;
}

type CopyState = {
  chapterKey: string;
  status: 'success' | 'failure';
} | null;

function chapterAnchor(chapter: PaidCompatibilityChapter): string {
  return `paid-compatibility-chapter-${chapter.number}`;
}

function scrollChapterIntoView(chapter: PaidCompatibilityChapter) {
  const target = document.getElementById(chapterAnchor(chapter));
  if (!target) return;
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  target.scrollIntoView({
    behavior: reduceMotion ? 'auto' : 'smooth',
    block: 'start',
  });
}

function PaidReportExperimentSection({
  chapter,
  analyticsEnabled,
}: {
  chapter: PaidCompatibilityChapter;
  analyticsEnabled: boolean;
}) {
  const sectionRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (!analyticsEnabled) return;
    const node = sectionRef.current;
    if (!node || typeof IntersectionObserver === 'undefined') return;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting || entry.intersectionRatio <= 0) continue;
          trackFunnelImpressionOnce(
            M55_FUNNEL_EVENTS.compatibilityExperimentView,
            'compatibility_paid_report',
            `compatibility-experiment-${chapter.key}`,
          );
          observer.disconnect();
          return;
        }
      },
      { threshold: [0.2] },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [analyticsEnabled, chapter.key]);

  return (
    <section
      ref={sectionRef}
      className={`${styles.experimentBlock} ${styles.roleAction}`}
      data-testid="paid-report-experiment"
      data-visual-role="action"
    >
      <p className={styles.blockLabel}>今週、一度だけ試すこと</p>
      <p>{chapter.smallExperiment}</p>
    </section>
  );
}

export default function PaidCompatibilityReportReader({
  snapshot,
  owned = false,
  ownedReportId,
  analyticsEnabled = true,
}: {
  snapshot: PaidCompatibilityReportSnapshot;
  owned?: boolean;
  /** Required for purchaser-only included additional reading (#251). Omit on previews. */
  ownedReportId?: string;
  analyticsEnabled?: boolean;
}) {
  const [openChapterKeys, setOpenChapterKeys] = useState<readonly string[]>([]);
  const [copyState, setCopyState] = useState<CopyState>(null);
  const coverRef = useRef<HTMLDivElement | null>(null);
  const displaySnapshot = preparePaidCompatibilityReportForDisplay(snapshot);
  const displayLimits = paidCompatibilityReportDisplayLimits(snapshot);
  const inferredRelationStatus = inferRelationStatusFromSnapshot(snapshot);
  const leadChapter = displaySnapshot.chapters.find(
    (chapter) => chapter.key === displaySnapshot.highlightedChapterKeys[0],
  );
  const displayIdentity = displaySnapshot.displayIdentity ?? legacyPairDisplayIdentity();
  const prefsScope = useMemo(() => opaquePairPrefsScope(ownedReportId), [ownedReportId]);
  const dockChapters = useMemo(
    () =>
      displaySnapshot.chapters.map((chapter) => ({
        id: chapter.key,
        no: String(chapter.number).padStart(2, '0'),
        title: chapter.title,
        img: `/m55-art/pair-ch${chapter.number}.webp`,
        elementId: chapterAnchor(chapter),
      })),
    [displaySnapshot.chapters],
  );

  useEffect(() => {
    if (!analyticsEnabled) return;
    trackFunnelImpressionOnce(
      M55_FUNNEL_EVENTS.compatibilityPaidReportView,
      'compatibility_paid_report',
      'compatibility-paid-report-view',
    );
    if (owned) {
      trackFunnelImpressionOnce(
        M55_FUNNEL_EVENTS.compatibilityOwnedReportOpen,
        'compatibility_saved_report',
        'compatibility-owned-report-open',
      );
    }
  }, [analyticsEnabled, owned]);

  // Cover-only light field (shared engine). Not body prose; one context per host.
  useEffect(() => {
    const el = coverRef.current;
    if (!el) return;
    const handle = attachReaderLightField(el, { seed: 77, gains: 0.78 });
    return () => handle.destroy();
  }, []);

  function openChapter(
    chapter: PaidCompatibilityChapter,
    options?: { moveFocusToChapter?: boolean; enterMotion?: boolean },
  ) {
    const alreadyOpen = openChapterKeys.includes(chapter.key);
    setOpenChapterKeys((current) =>
      current.includes(chapter.key) ? current : [...current, chapter.key],
    );
    if (!alreadyOpen && analyticsEnabled) {
      trackFunnelAction(
        M55_FUNNEL_EVENTS.compatibilityPaidChapterOpen,
        'compatibility_paid_report',
      );
    }
    const moveFocus = options?.moveFocusToChapter === true;
    const enterMotion = options?.enterMotion !== false;
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        if (moveFocus) {
          document
            .getElementById(`${chapterAnchor(chapter)}-toggle`)
            ?.focus({ preventScroll: true });
        }
        scrollChapterIntoView(chapter);
        if (enterMotion && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
          const body = document.getElementById(`${chapterAnchor(chapter)}-body`);
          if (body) {
            body.classList.remove(styles.chapterEnter);
            void body.offsetWidth;
            body.classList.add(styles.chapterEnter);
            window.setTimeout(() => body.classList.remove(styles.chapterEnter), 700);
          }
        }
      });
    });
  }

  function toggleChapter(chapter: PaidCompatibilityChapter) {
    if (openChapterKeys.includes(chapter.key)) {
      setOpenChapterKeys((current) =>
        current.filter((key) => key !== chapter.key),
      );
      return;
    }
    openChapter(chapter);
  }

  const navigateDockChapter = useCallback(
    (chapterId: string) => {
      const chapter = displaySnapshot.chapters.find((c) => c.key === chapterId);
      if (!chapter) return;
      // Accordion: open closed chapter, then scroll. Do not steal focus from dock opener.
      openChapter(chapter, { moveFocusToChapter: false });
    },
    // openChapter closes over fresh openChapterKeys; chapters are snapshot-stable.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [displaySnapshot.chapters, analyticsEnabled, openChapterKeys],
  );

  // Scope change: clear open chapters so prior report keys cannot bleed into the next.
  useEffect(() => {
    setOpenChapterKeys([]);
  }, [prefsScope]);

  const restoreOpenChapters = useCallback(
    (chapterIds: readonly string[]) => {
      // Replace (do not merge) — empty array clears; never inherit previous report keys.
      const allowed = chapterIds.filter((key) =>
        displaySnapshot.chapters.some((c) => c.key === key),
      );
      setOpenChapterKeys(allowed);
    },
    [displaySnapshot.chapters],
  );

  async function copyPhrase(chapter: PaidCompatibilityChapter) {
    try {
      if (!navigator.clipboard?.writeText) throw new Error('clipboard unavailable');
      await navigator.clipboard.writeText(chapter.usablePhrase);
      setCopyState({ chapterKey: chapter.key, status: 'success' });
      if (analyticsEnabled) {
        trackFunnelAction(
          M55_FUNNEL_EVENTS.compatibilityPhraseCopy,
          'compatibility_paid_report',
        );
      }
    } catch {
      setCopyState({ chapterKey: chapter.key, status: 'failure' });
    }
  }

  return (
    <article
      className={styles.reader}
      aria-labelledby="paid-report-title"
      data-m55-pair-premium-tone="night"
      data-m55-visual-subsystem="pair"
      data-m55-pair-scroll-root="true"
    >
      <div className={styles.pairCover} ref={coverRef} data-m55-reader-cover-light="true">
        <picture>
          <source media="(max-width: 820px)" srcSet="/m55-art/pair-cover-m.webp" />
          <img src="/m55-art/pair-cover.webp" alt="" />
        </picture>
        <p className={styles.pairCoverName} data-side="you">
          {displayIdentity.selfLabel}
        </p>
        <p className={styles.pairCoverName} data-side="partner">
          {displayIdentity.partnerLabel}
        </p>
        <div className={styles.pairCoverCopy} data-m55-cover-meta="true">
          <p className={styles.pairCoverKicker}>二人の関係を読み解く</p>
          <p className={styles.pairCoverTitle}>{displaySnapshot.reportTitle}</p>
          <p className={styles.pairCoverIdentity}>
            {displayIdentity.selfLabel} × {displayIdentity.partnerLabel}
            <span>{displayIdentity.relationLabel}</span>
          </p>
        </div>
      </div>
      <div className={styles.pairCoverTear} aria-hidden="true" />
      <div
        className={styles.relationalGrammar}
        aria-label="二人の関係"
        data-testid="m55-pair-relational-grammar"
      >
        <div
          className={styles.relNode}
          data-node="you"
          aria-label={displayIdentity.selfLabel === 'あなた' ? 'あなた' : `あなた ${displayIdentity.selfLabel}`}
        >
          {displayIdentity.selfLabel === 'あなた' ? null : (
            <span className={styles.relNodeLabel}>あなた</span>
          )}
          <strong>{displayIdentity.selfLabel}</strong>
        </div>
        <div className={styles.relBridge} aria-hidden>
          <span className={styles.relBridgeLine} />
          <span className={styles.relBridgeWord}>間</span>
          <span className={styles.relBridgeLine} />
        </div>
        <div
          className={styles.relNode}
          data-node="partner"
          aria-label={displayIdentity.partnerLabel === '相手' ? '相手' : `相手 ${displayIdentity.partnerLabel}`}
        >
          {displayIdentity.partnerLabel === '相手' ? null : (
            <span className={styles.relNodeLabel}>相手</span>
          )}
          <strong>{displayIdentity.partnerLabel}</strong>
        </div>
      </div>
      <header className={styles.reportHeader}>
        <p className={styles.ownedChip}>{owned ? '保存済みの二人の相性レポート' : '読み返せる二人の相性レポート'}</p>
        <h1 id="paid-report-title" className={styles.coverRepeated}>
          {displaySnapshot.reportTitle}
        </h1>
        <p className={`${styles.pairIdentity} ${styles.coverRepeated}`}>
          {displayIdentity.selfLabel} × {displayIdentity.partnerLabel}
          <span>{displayIdentity.relationLabel}</span>
        </p>
        <p className={styles.subtitle}>6つの場面から、関係の扱い方を読みます</p>
        <PairResultSignature
          tone="night"
          overlap={displaySnapshot.sharedFoundation}
          difference={displaySnapshot.differentFoundation}
        />
        <p className={styles.readingGuide}>
          {displaySnapshot.currentContext?.readingGuide
            ?? '最初から通して読む必要はありません。今気になる場面の章から開いてください。'}
        </p>
        {displayLimits.uncorrectableLegacyPerspective ? (
          <p className={styles.readingGuide} role="note">
            {LEGACY_FIELD_RECOVERY_GUIDANCE_LEAD}
            <Link className={styles.quietLink} href={LEGACY_FIELD_RECOVERY_SUPPORT_HREF}>
              サポート
            </Link>
            {LEGACY_FIELD_RECOVERY_GUIDANCE_TAIL}
          </p>
        ) : displayLimits.legacyFieldFallbackApplied ? (
          <p className={styles.readingGuide} role="note">
            {LEGACY_FIELD_RECOVERY_GUIDANCE_LEAD}
            <Link className={styles.quietLink} href={LEGACY_FIELD_RECOVERY_SUPPORT_HREF}>
              サポート
            </Link>
            {LEGACY_FIELD_RECOVERY_GUIDANCE_TAIL}
          </p>
        ) : null}
        <div className={styles.readingMoments} aria-label="レポートを使う場面">
          <span>会話の前に読む</span>
          <span>気になる章から読む</span>
          <span>間合いを整えるときに読む</span>
          <span>あとで振り返る</span>
        </div>
      </header>

      <section className={styles.overview} aria-labelledby="relationship-overview-title">
        <p className={styles.eyebrow}>はじめに</p>
        <h2 id="relationship-overview-title">二人の関係の全体像</h2>
        <div className={styles.roleThesis} data-visual-role="thesis">
          <p className={styles.summary}>{displaySnapshot.relationshipSummary}</p>
        </div>
        <div className={styles.foundationGrid} data-visual-role="recognition">
          <div>
            <h3>重なりやすい土台</h3>
            <p>{displaySnapshot.sharedFoundation}</p>
          </div>
          <div>
            <h3>違いが出やすい土台</h3>
            <p>{displaySnapshot.differentFoundation}</p>
          </div>
        </div>
        {leadChapter ? (
          <div className={styles.openingMoves} data-testid="paid-report-opening-moves" data-visual-role="recognition">
            <h3>その違いが、二人それぞれにどう出ているか</h3>
            <div className={styles.openingGrid}>
              <div data-pair-side="you" aria-label="あなた側">
                <p className={styles.blockLabel}>{displayIdentity.selfLabel}に出やすい動き</p>
                <p>{leadChapter.personAPerspective}</p>
              </div>
              <div data-pair-side="partner" aria-label="相手側">
                <p className={styles.blockLabel}>{displayIdentity.partnerLabel}に出やすい動き</p>
                <p>{leadChapter.personBPerspective}</p>
              </div>
            </div>
          </div>
        ) : null}

        <div className={`${styles.recurringLoop} ${styles.rolePrimaryRecognition}`} data-visual-role="primaryRecognition">
          <h3>
            {displaySnapshot.currentContext
              ? '今の回答から見える、続きやすい連鎖'
              : '二人の間で続きやすい連鎖'}
          </h3>
          <p>{displaySnapshot.recurringLoop}</p>
        </div>

        {leadChapter ? (
          <div className={styles.openingHandling} data-testid="paid-report-opening-handling" data-visual-role="action">
            <div>
              <p className={styles.blockLabel}>この連鎖の入口</p>
              <p>{leadChapter.resetSteps[0]}</p>
            </div>
            <div>
              <p className={styles.blockLabel}>
                {phraseSpeakerBlockLabel(leadChapter, inferredRelationStatus)}
              </p>
              <blockquote>{leadChapter.usablePhrase}</blockquote>
            </div>
          </div>
        ) : null}
        {displaySnapshot.currentContext ? (
          <div className={styles.contextProof}>
            <div>
              <h3>生年月日から見える土台</h3>
              <p>重なりやすい土台と、違いが出やすい土台として残しています。</p>
            </div>
            <div>
              <h3>今の回答から重なったこと</h3>
              <p>{displaySnapshot.currentContext.currentExpression}</p>
            </div>
          </div>
        ) : null}
        <div className={styles.highlighted}>
          <h3>
            {displaySnapshot.currentContext
              ? `「${displaySnapshot.currentContext.focusLabel}」から最初に読む2章`
              : '今の二人と直接つながる2章'}
          </h3>
          <div>
            {displaySnapshot.highlightedChapterKeys.map((key) => {
              const chapter = displaySnapshot.chapters.find((candidate) => candidate.key === key);
              const preview = displaySnapshot.currentContext?.chapterPreview.find(
                (candidate) => candidate.chapterKey === key,
              );
              if (!chapter) return null;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => openChapter(chapter, { moveFocusToChapter: true })}
                >
                  <img
                    className={styles.highlightedArt}
                    src={`/m55-art/pair-ch${chapter.number}.webp`}
                    alt=""
                    loading="lazy"
                    decoding="async"
                  />
                  <span>第{chapter.number}章</span>
                  <strong>{chapter.title}</strong>
                  {preview ? (
                    <>
                      <small>{preview.reason}</small>
                      <em>{preview.concreteValue}</em>
                    </>
                  ) : null}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      <nav
        className={styles.chapterIndex}
        id="paid-compatibility-chapter-index"
        aria-label="6章の一覧"
        data-m55-float-suppress="true"
      >
        <div className={styles.indexHeading}>
          <p className={styles.eyebrow}>章一覧</p>
          <h2>気になる場面から開く</h2>
        </div>
        <ol>
          {displaySnapshot.chapters.map((chapter) => (
            <li key={chapter.key}>
              <button
                type="button"
                onClick={() => openChapter(chapter, { moveFocusToChapter: true })}
              >
                <img
                  className={styles.chapterIndexArt}
                  src={`/m55-art/pair-ch${chapter.number}.webp`}
                  alt=""
                  loading="lazy"
                  decoding="async"
                />
                <span className={styles.chapterNumber}>
                  {String(chapter.number).padStart(2, '0')}
                </span>
                <span>
                  <strong>{chapter.title}</strong>
                  <small>{chapter.scene}</small>
                </span>
              </button>
            </li>
          ))}
        </ol>
      </nav>

      <div className={styles.chapterStack}>
        {displaySnapshot.chapters.map((chapter) => {
          const isOpen = openChapterKeys.includes(chapter.key);
          const feedback = copyState?.chapterKey === chapter.key ? copyState.status : null;
          return (
            <section
              className={styles.chapter}
              id={chapterAnchor(chapter)}
              key={chapter.key}
              aria-labelledby={`${chapterAnchor(chapter)}-title`}
            >
              <button
                id={`${chapterAnchor(chapter)}-toggle`}
                className={styles.chapterToggle}
                type="button"
                aria-expanded={isOpen}
                aria-controls={`${chapterAnchor(chapter)}-body`}
                onClick={() => toggleChapter(chapter)}
              >
                <img
                  className={styles.chapterPlateArt}
                  src={`/m55-art/pair-ch${chapter.number}.webp`}
                  alt=""
                  loading="lazy"
                  decoding="async"
                />
                <span>第{chapter.number}章</span>
                <strong id={`${chapterAnchor(chapter)}-title`}>{chapter.title}</strong>
                <small>{isOpen ? '章を閉じる' : '章を開く'}</small>
              </button>

              {isOpen ? (
                <div
                  className={styles.chapterBody}
                  id={`${chapterAnchor(chapter)}-body`}
                  data-m55-float-suppress="true"
                >
                  <section className={`${styles.sceneBlock} ${styles.roleThesis}`} data-visual-role="thesis">
                    <p className={styles.blockLabel}>場面</p>
                    <p>{chapter.scene}</p>
                  </section>

                  <div className={styles.perspectiveGrid} data-testid="paid-report-perspectives" data-visual-role="recognition">
                    <section data-pair-side="you" aria-label="あなた側">
                      <p className={styles.blockLabel}>
                        {perspectiveBlockLabel('self', displayIdentity)}
                      </p>
                      <p>{chapter.personAPerspective}</p>
                    </section>
                    <section data-pair-side="partner" aria-label="相手側">
                      <p className={styles.blockLabel}>
                        {perspectiveBlockLabel('partner', displayIdentity)}
                      </p>
                      <p>{chapter.personBPerspective}</p>
                    </section>
                  </div>

                  <section
                    className={`${styles.loopBlock} ${styles.rolePrimaryRecognition}`}
                    data-testid="paid-report-loop"
                    data-visual-role="primaryRecognition"
                  >
                    <p className={styles.blockLabel}>二人の間で起きる連鎖</p>
                    <ol>
                      {chapter.relationshipLoop.map((step) => (
                        <li key={step}>{step}</li>
                      ))}
                    </ol>
                  </section>

                  <section className={`${styles.resetBlock} ${styles.roleAction}`} data-testid="paid-report-reset" data-visual-role="action">
                    <p className={styles.blockLabel}>この場面を整えるために</p>
                    <ol>
                      {chapter.resetSteps.map((step) => (
                        <li key={step}>{step}</li>
                      ))}
                    </ol>
                  </section>

                  <section className={`${styles.phraseBlock} ${styles.roleAction}`} data-testid="paid-report-phrase" data-visual-role="action">
                    <p className={styles.blockLabel}>
                      {phraseSpeakerBlockLabel(chapter, inferredRelationStatus)}
                    </p>
                    <blockquote>{chapter.usablePhrase}</blockquote>
                    <button type="button" onClick={() => copyPhrase(chapter)}>
                      一言をコピー
                    </button>
                    <p className={styles.copyFeedback} aria-live="polite">
                      {feedback === 'success'
                        ? 'コピーしました'
                        : feedback === 'failure'
                          ? 'コピーできませんでした。文を選択してお使いください。'
                          : ''}
                    </p>
                  </section>

                  <PaidReportExperimentSection
                    chapter={chapter}
                    analyticsEnabled={analyticsEnabled}
                  />

                  <section className={`${styles.reflectionBlock} ${styles.roleTakeaway}`} data-visual-role="takeaway">
                    <p className={styles.blockLabel}>あとで振り返る一問</p>
                    <p>{chapter.reflectionQuestion}</p>
                  </section>

                  <a className={styles.indexReturn} href="#paid-compatibility-chapter-index">
                    章一覧を見る
                  </a>
                </div>
              ) : null}
            </section>
          );
        })}
      </div>

      {owned && ownedReportId ? (
        <CompatibilityIncludedReplyConsult reportId={ownedReportId} />
      ) : null}

      <footer className={styles.safetyNote}>
        <h2>このレポートについて</h2>
        <p>{displaySnapshot.safetyNote}</p>
      </footer>
      <CompatibilityPaidShareBlock snapshot={displaySnapshot} />
      <div className={styles.readerDockHost} data-m55-float-suppress="true">
        <ReaderExperienceDock
          family="pair"
          prefsScope={prefsScope}
          chapters={dockChapters}
          ariaLabel="二人の章"
          indexTitle="二人の章"
          scrollRootSelector='[data-m55-pair-scroll-root="true"]'
          coverMetaSelector='[data-m55-cover-meta="true"]'
          mode="accordion"
          openChapterIds={openChapterKeys}
          onNavigateChapter={navigateDockChapter}
          onRestoreOpenChapters={restoreOpenChapters}
        />
      </div>
    </article>
  );
}
