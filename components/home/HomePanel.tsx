'use client';

/**
 * HomePanel — 販売・導入の主舞台。無料説明・探索・プレミアム案内は消さない。
 * Home 上では個人結果（5軸個人図・今の焦点・今日/今週・要約カード等）を一切出さない。
 */

import Link from 'next/link';
import { PLAN_COMPARISON } from '../../lib/m55/commercialUx/planComparison';
import { useUser } from '@clerk/nextjs';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { TOP_FREE_ENTRY_PUBLIC_COPY } from '../../lib/m55/topFreeEntryPublicCopy';
import { HOME_FREE_PREVIEW_FIXTURE } from '../../lib/m55/homePreviewFixtures';
import {
  PAID_DTR_CHAPTERS,
  PAID_DTR_CONSULT_REPLY,
  PAID_DTR_LP,
  PAID_DTR_SAVED_REPORT_PRICING,
} from '../../lib/m55/paidDtrProductCopy';
import { SELF_PREMIUM_SAMPLE_PREVIEW_FIXTURE } from '../../lib/m55/selfPremiumSamplePreviewFixture';
import { PREMIUM_VISUAL_AUTHORITY_KEY } from '../../lib/m55/commercialUx/premiumExperience';
import { isHomePairReadingLivePublic } from '../../lib/m55/homePairReadingPublicContract';
import { readSelfFunnelStage } from '../../lib/m55/selfFunnel/selfFunnelClientStore';
import {
  isValidBasicInfo,
  resolveFreeCtaLabel,
  resolveHomeCtaHref,
  resolveHomeCtaShowsLoginFreeSupport,
  type SelfFunnelStage,
} from '../../lib/m55/selfFunnel/selfFunnelRuntimeState';
import { ProfileRepository } from '../../lib/soul/profile';
import CoreAnalysisLoading from '../core/CoreAnalysisLoading';
import BirthProfileIntakeLayer from '../profile/BirthProfileIntakeLayer';
import HomePairFreeSection from './HomePairFreeSection';
import HomePremiumValueBridge from './HomePremiumValueBridge';
import HomeEditorialHeadline from './HomeEditorialHeadline';
import HomeMethodModel from './HomeMethodModel';
import HomeProductMap from './HomeProductMap';
import HomeTenAssetTeaser from './HomeTenAssetTeaser';
import HomePrintSummary from './HomePrintSummary';
import { attachHomePosterLightField } from './homePosterLightField';
import styles from './HomePanel.module.css';

const homeCopy = TOP_FREE_ENTRY_PUBLIC_COPY.home;
const ctaCopy = TOP_FREE_ENTRY_PUBLIC_COPY.cta;

/**
 * Human-approved break: after 「…」 — never mid-phrase, never bare 「には、」.
 * The approved heading renders once; the quoted phrase is its own unit so a
 * narrow column can only wrap before 「, never inside it.
 */
const PREMIUM_SAMPLE = SELF_PREMIUM_SAMPLE_PREVIEW_FIXTURE;
const PREMIUM_CHAPTER_COUNT = PREMIUM_SAMPLE.chapters.length;

function HomeMeaningFlow() {
  return (
    <ul
      className={styles.meaningFlow}
      data-testid="m55-home-meaning-flow"
      aria-label={homeCopy.meaningFlowAriaJa}
    >
      {homeCopy.meaningFlowStepsJa.map((step) => (
        <li key={step.key} className={styles.meaningFlowStep} data-step={step.key}>
          <span className={styles.meaningFlowLabel}>{step.labelJa}</span>
          <span className={styles.meaningFlowBody}>{step.bodyJa}</span>
        </li>
      ))}
    </ul>
  );
}

function HomePremiumDigitalCover() {
  return (
    <aside
      className={styles.premiumDigitalCover}
      data-testid="m55-home-premium-digital-cover"
      aria-label="M55 プレミアムレポートのデジタル表紙"
    >
      <p className={styles.premiumCoverKicker}>M55 / PREMIUM</p>
      <p className={styles.premiumCoverTitle}>
        <span>M55</span>
        <span>プレミアム</span>
        <span>レポート</span>
      </p>
      <ul className={styles.premiumCoverIndex}>
        {PAID_DTR_CHAPTERS.map((chapter) => (
          <li key={chapter.roman}>
            <span className={styles.premiumCoverRoman} aria-hidden="true">
              {chapter.roman}
            </span>
            <span>{chapter.title}</span>
          </li>
        ))}
      </ul>
      <p className={styles.premiumCoverMeta}>
        <span>DIGITAL REPORT</span>
        <span>Ⅰ—Ⅳ</span>
      </p>
      <p className={styles.premiumCoverCaption}>表紙の構成イメージ · デジタル商品</p>
    </aside>
  );
}

function HomeFreePreviewExpandable({ previewLabelJa }: { previewLabelJa: string }) {
  const [expanded, setExpanded] = useState(false);
  const fixture = HOME_FREE_PREVIEW_FIXTURE;
  const headlineTeaser = useMemo(() => {
    const firstBreak = fixture.headlineJa.indexOf('。');
    return firstBreak >= 0 ? fixture.headlineJa.slice(0, firstBreak + 1) : fixture.headlineJa;
  }, [fixture.headlineJa]);

  return (
    <div className={styles.freePreviewFragment} data-testid="m55-home-free-preview-slice">
      <p className={styles.previewAnnotation}>{previewLabelJa}</p>
      <div className={styles.freeExhibition}><aside className={styles.qualityArtwork}><img src="/ten-views/planner.webp" alt="プランナー" width="470" height="588" loading="lazy" /><p>{fixture.personaNameJa}</p><p>{fixture.qualityLabelJa}</p></aside><article className={styles.freePreviewSheet}>
        <p className={styles.freePreviewPersona}>{fixture.personaNameJa}</p>
        <p className={styles.freePreviewQuality}>{fixture.qualityLabelJa}</p>
        <p className={styles.freePreviewHeadline}>
          {expanded ? fixture.headlineJa : headlineTeaser}
        </p>
        <div className={styles.freePreviewScene}>
          <p className={styles.freePreviewSceneLabel}>{fixture.sceneLabelJa}</p>
          {expanded ? (
            <p className={styles.freePreviewSummary}>{fixture.sceneBodyJa}</p>
          ) : null}
        </div>
        <div className={styles.freePreviewConditionGrid}>
          <div className={styles.freePreviewConditionBlock}>
            <p className={styles.freePreviewConditionTitle}>{fixture.strengthHeadingJa}</p>
            <ul className={styles.freePreviewConditionList}>
              {(expanded ? fixture.strengthConditionsJa : fixture.strengthConditionsJa.slice(0, 1)).map(
                (condition) => (
                  <li key={condition}>{condition}</li>
                ),
              )}
            </ul>
          </div>
          <div className={styles.freePreviewConditionBlock}>
            <p className={styles.freePreviewConditionTitle}>{fixture.loadHeadingJa}</p>
            <ul className={styles.freePreviewConditionList}>
              {(expanded ? fixture.loadConditionsJa : fixture.loadConditionsJa.slice(0, 1)).map(
                (condition) => (
                  <li key={condition}>{condition}</li>
                ),
              )}
            </ul>
          </div>
        </div>
        {expanded ? (
          <p className={styles.freePreviewSummary}>表示しているのは無料結果の一部です。</p>
        ) : null}
        <button
          type="button"
          className={styles.freePreviewExpandControl}
          aria-expanded={expanded}
          onClick={() => setExpanded((value) => !value)}
        >
          {expanded ? '見本をたたむ' : '見本の続きを読む'}
        </button>
      </article></div>
    </div>
  );
}

function HomePremiumChapterPreview({ previewLabelJa }: { previewLabelJa: string }) {
  /* Open on Ⅳ. Its catalog passages show fatigue, a concrete pause, and a restart. Ⅲ is one line. */
  const [activeIndex, setActiveIndex] = useState(3);
  const panelRef = useRef<HTMLDivElement>(null);
  const tablistId = useId();
  const chapter = PREMIUM_SAMPLE.chapters[activeIndex]!;
  const chapterMeta = PAID_DTR_CHAPTERS[activeIndex]!;

  const activateChapter = useCallback(
    (index: number, options?: { focusPanel?: boolean }) => {
      const clamped = Math.max(0, Math.min(PREMIUM_CHAPTER_COUNT - 1, index));
      setActiveIndex(clamped);
      if (options?.focusPanel) {
        requestAnimationFrame(() => {
          panelRef.current?.focus({ preventScroll: true });
          panelRef.current?.scrollIntoView({ block: 'nearest', behavior: 'auto' });
        });
      }
    },
    [],
  );

  const onTabKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    let next = activeIndex;
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
      next = (activeIndex + 1) % PREMIUM_CHAPTER_COUNT;
    } else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
      next = (activeIndex + PREMIUM_CHAPTER_COUNT - 1) % PREMIUM_CHAPTER_COUNT;
    } else if (event.key === 'Home') {
      next = 0;
    } else if (event.key === 'End') {
      next = PREMIUM_CHAPTER_COUNT - 1;
    } else {
      return;
    }
    event.preventDefault();
    activateChapter(next, { focusPanel: false });
    const tab = document.getElementById(`${tablistId}-tab-${next}`);
    tab?.focus({ preventScroll: true });
  };

  return (
    <div
      className={styles.premiumPreviewStage}
      data-testid="m55-home-premium-preview-slice"
      data-m55-experience-tier="PREMIUM"
      data-m55-visual-authority={PREMIUM_VISUAL_AUTHORITY_KEY}
      data-m55-premium-state="premium.home.editorial_sample"
    >
      <p className={styles.premiumPreviewAnnotation}>{previewLabelJa}</p>
      <article className={styles.premiumPreviewProductSheet}>
        <p className={styles.premiumPreviewProduct}>{PREMIUM_SAMPLE.productTitleJa}</p>
        <div
          id={tablistId}
          role="tablist"
          aria-label="プレミアムレポートの章"
          aria-orientation="horizontal"
          className={styles.premiumChapterRow}
          onKeyDown={onTabKeyDown}
        >
          {PREMIUM_SAMPLE.chapters.map((ch, index) => (
            <button
              key={ch.id}
              type="button"
              role="tab"
              id={`${tablistId}-tab-${index}`}
              aria-selected={index === activeIndex}
              aria-controls={`${tablistId}-panel-${index}`}
              tabIndex={index === activeIndex ? 0 : -1}
              className={`${styles.premiumChapterTab}${
                index === activeIndex ? ` ${styles.premiumChapterTabActive}` : ''
              }`}
              onClick={() => activateChapter(index)}
            >
              <span>{ch.roman} {ch.titleJa}</span>
              <small className={styles.chapterPurpose}>{PAID_DTR_CHAPTERS[index]!.helpsUnderstandJa}</small>
            </button>
          ))}
        </div>
        <div className={styles.premiumChapterToolbar}>
          <button
            type="button"
            className={styles.premiumChapterStep}
            disabled={activeIndex === 0}
            onClick={() => activateChapter(activeIndex - 1, { focusPanel: true })}
          >
            前の章
          </button>
          <span className={styles.premiumChapterPosition} aria-live="polite">
            {chapter.roman} / Ⅳ
          </span>
          <button
            type="button"
            className={styles.premiumChapterStep}
            disabled={activeIndex === PREMIUM_CHAPTER_COUNT - 1}
            onClick={() => activateChapter(activeIndex + 1, { focusPanel: true })}
          >
            次の章
          </button>
        </div>
        <div
          ref={panelRef}
          role="tabpanel"
          id={`${tablistId}-panel-${activeIndex}`}
          aria-labelledby={`${tablistId}-tab-${activeIndex}`}
          tabIndex={-1}
          className={styles.premiumChapterPanel}
        >
          <h3 className={styles.premiumChapterHeading} data-testid="m55-home-premium-headline">
            {chapter.roman} {chapter.titleJa}
          </h3>
          <p className={styles.premiumChapterHelps}>{chapterMeta.helpsUnderstandJa}</p>
          <div className={styles.premiumChapterBodyOpen}>
            {chapter.passagesJa.map((passage) => (
              <p key={`${chapter.id}-${passage.role}-${passage.textJa.slice(0, 24)}`} className={styles.premiumChapterBody}>
                {passage.textJa}
              </p>
            ))}
          </div>
        </div>
        <p className={styles.premiumSampleDisclaimer}>{PREMIUM_SAMPLE.disclaimerJa}</p>
      </article>
    </div>
  );
}

/** Contract names preserved for HOME story tests and premium visual authority paths. */
const HomeFreePreviewSlice = HomeFreePreviewExpandable;
const HomePremiumPreviewSlice = HomePremiumChapterPreview;

function heroTitleUnits(line1: string, line2: string) {
  const quoteOpen = line1.indexOf('「');
  const quoteClose = line1.indexOf('」');
  if (quoteOpen < 0 || quoteClose < quoteOpen) {
    return { lead: '', phrase: line1, close: line2 };
  }
  return {
    lead: line1.slice(0, quoteOpen),
    phrase: line1.slice(quoteOpen, quoteClose + 1),
    close: `${line1.slice(quoteClose + 1)}${line2}`,
  };
}

function FreeCtaButton({
  stage,
  hydrationReady,
  className,
  testIdLoading,
  testIdIntake,
  testIdCore,
  label,
  onOpenIntake,
  markHomeContextualCta,
}: {
  stage: SelfFunnelStage;
  hydrationReady: boolean;
  className: string;
  testIdLoading: string;
  testIdIntake: string;
  testIdCore: string;
  label: string;
  onOpenIntake: () => void;
  markHomeContextualCta?: boolean;
}) {
  const contextual = markHomeContextualCta ? { 'data-m55-home-contextual-cta': 'true' as const } : {};
  if (!hydrationReady) {
    return (
      <button
        type="button"
        className={className}
        data-testid={testIdIntake}
        onClick={onOpenIntake}
        {...contextual}
      >
        {label}
      </button>
    );
  }
  if (stage === 'EMPTY') {
    return (
      <button
        type="button"
        className={className}
        data-testid={testIdIntake}
        onClick={onOpenIntake}
        {...contextual}
      >
        {label}
      </button>
    );
  }
  const href = resolveHomeCtaHref(stage);
  return (
    <Link href={href} className={className} data-testid={testIdCore} {...contextual}>
      {label}
    </Link>
  );
}

export default function HomePanel() {
  const posterRef = useRef<HTMLElement>(null);
  useEffect(() => {
    const hero = posterRef.current;
    if (!hero) return;
    // V4.1 visual parity on V4.2/V4.4 attach API (Canvas2D scene.js optics).
    const handle = attachHomePosterLightField(hero);
    return () => handle?.destroy();
  }, []);
  const [selectedLifeScene, setSelectedLifeScene] = useState<(typeof homeCopy.lifeValueScenesJa)[number]['key']>('relationships');
  const { user, isLoaded } = useUser();
  const router = useRouter();
  const ownerId = user?.id ?? null;
  const [profileEpoch, setProfileEpoch] = useState(0);
  const [clientHydrated, setClientHydrated] = useState(false);
  const [birthIntakeOpen, setBirthIntakeOpen] = useState(false);
  const [coreAnalyzing, setCoreAnalyzing] = useState(false);
  const [coreAnalyzeError, setCoreAnalyzeError] = useState<string | null>(null);
  const [freeFollowOn, setFreeFollowOn] = useState(false);

  useEffect(() => {
    setClientHydrated(true);
  }, []);

  useEffect(() => {
    const bump = () => setProfileEpoch((n) => n + 1);
    window.addEventListener('m55:profile_updated', bump);
    window.addEventListener('pageshow', bump);
    window.addEventListener('focus', bump);
    return () => {
      window.removeEventListener('m55:profile_updated', bump);
      window.removeEventListener('pageshow', bump);
      window.removeEventListener('focus', bump);
    };
  }, []);

  const view = useMemo(() => {
    if (!clientHydrated) {
      return { kind: 'no_profile' as const, stage: 'EMPTY' as SelfFunnelStage };
    }
    const profile = ProfileRepository.get(ownerId);
    if (!isValidBasicInfo(profile)) {
      return { kind: 'no_profile' as const, stage: 'EMPTY' as SelfFunnelStage };
    }
    const stage = readSelfFunnelStage(ownerId);
    return { kind: 'has_profile' as const, stage };
  }, [clientHydrated, isLoaded, ownerId, profileEpoch]);

  const hydrationReady = clientHydrated && isLoaded;
  const hasProfile = view.kind === 'has_profile';
  const funnelStage = view.stage;
  const freeCtaLabel = resolveFreeCtaLabel(funnelStage);
  const homeCtaHref = resolveHomeCtaHref(funnelStage);
  const showLoginFreeSupport =
    hydrationReady && resolveHomeCtaShowsLoginFreeSupport(funnelStage);
  const pairLive = isHomePairReadingLivePublic();
  const openIntake = () => setBirthIntakeOpen(true);
  const nicknameHint = (user?.firstName || user?.username || '').trim();
  const heroTitle = heroTitleUnits(homeCopy.heroTitleLine1Ja, homeCopy.heroTitleLine2Ja);

  useEffect(() => {
    const tick = () => {
      if (birthIntakeOpen || coreAnalyzing) {
        setFreeFollowOn(false);
        return;
      }
      const menuBtn = document.querySelector<HTMLElement>(
        'button[aria-controls="m55-public-mobile-menu"]',
      );
      const menuPanel = document.getElementById('m55-public-mobile-menu');
      const menuOpen =
        menuBtn?.getAttribute('aria-expanded') === 'true' ||
        (menuPanel != null &&
          getComputedStyle(menuPanel).visibility === 'visible' &&
          menuPanel.getBoundingClientRect().height > 8);
      if (menuOpen) {
        setFreeFollowOn(false);
        return;
      }
      const heroCta = document.querySelector<HTMLElement>('[data-m55-hero-cta=true]');
      // Avoid quoted data-testid=... strings here — audit_gate scans source order by exact token.
      const finalStage = document.querySelector<HTMLElement>('[data-testid=m55-home-final-cta]');
      if (!heroCta || !finalStage) {
        setFreeFollowOn(false);
        return;
      }
      const heroBottom = heroCta.getBoundingClientRect().bottom;
      /* Show only after the first hero CTA has scrolled above the viewport — not when it sits below the fold. */
      const passedHero = heroBottom < 0;
      const finalTop = finalStage.getBoundingClientRect().top;
      const nearFinal = finalTop < window.innerHeight - 60;
      const visualViewport = window.visualViewport;
      const active = document.activeElement;
      const typing =
        active instanceof HTMLElement &&
        (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA' || active.isContentEditable);
      const keyboardOpen =
        typing ||
        (visualViewport != null && visualViewport.height < window.innerHeight * 0.72);
      const samePurpose = document.querySelectorAll<HTMLElement>(
        '[data-m55-hero-cta=true], [data-m55-home-contextual-cta=true], [data-testid=m55-home-product-map-self-intake], [data-testid=m55-home-product-map-self-core], [data-testid=m55-home-product-map-self-loading]',
      );
      const samePurposeVisible = [...samePurpose].some((el) => {
        const r = el.getBoundingClientRect();
        return r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < window.innerHeight;
      });
      const on = passedHero && !nearFinal && !keyboardOpen && !samePurposeVisible;
      setFreeFollowOn(on);
      document.documentElement.dataset.m55HomeFollowDock = on ? 'on' : 'off';
      const dockEl = document.querySelector<HTMLElement>('[data-testid=m55-home-free-follow-dock]');
      if (dockEl) {
        dockEl.dataset.m55DockCompact = dockEl.clientWidth > 0 && dockEl.clientWidth <= 280 ? 'true' : 'false';
      }
    };
    tick();
    window.addEventListener('scroll', tick, { passive: true });
    window.addEventListener('resize', tick);
    document.addEventListener('click', tick, true);
    document.addEventListener('keyup', tick, true);
    document.addEventListener('focusin', tick);
    document.addEventListener('focusout', tick);
    const onVV = () => tick();
    window.visualViewport?.addEventListener('resize', onVV);
    window.visualViewport?.addEventListener('scroll', onVV);
    const menuMo = new MutationObserver(() => tick());
    const menuBtnEl = document.querySelector('button[aria-controls="m55-public-mobile-menu"]');
    const menuPanelEl = document.getElementById('m55-public-mobile-menu');
    if (menuBtnEl) menuMo.observe(menuBtnEl, { attributes: true, attributeFilter: ['aria-expanded'] });
    if (menuPanelEl) menuMo.observe(menuPanelEl, { attributes: true, attributeFilter: ['class'] });
    return () => {
      window.removeEventListener('scroll', tick);
      window.removeEventListener('resize', tick);
      document.removeEventListener('click', tick, true);
      document.removeEventListener('keyup', tick, true);
      document.removeEventListener('focusin', tick);
      document.removeEventListener('focusout', tick);
      window.visualViewport?.removeEventListener('resize', onVV);
      window.visualViewport?.removeEventListener('scroll', onVV);
      menuMo.disconnect();
      delete document.documentElement.dataset.m55HomeFollowDock;
      const dockEl = document.querySelector<HTMLElement>('[data-testid=m55-home-free-follow-dock]');
      if (dockEl) delete dockEl.dataset.m55DockCompact;
    };
  }, [birthIntakeOpen, coreAnalyzing, hydrationReady, hasProfile, freeCtaLabel]);

  return (
    <div className={styles.wrap}>

      {/* §2 — FROZEN POSTER (no changes) */}
      <section
        className={`${styles.heroSection} ${styles.posterHeroApprovedRoot}`}
        ref={posterRef}
        data-testid="m55-home-hero"
        data-m55-visual-subsystem="home"
        data-m55-home-spatial="v4.1"
      >
        <div className={styles.posterStack}>
          <div className={styles.posterMainVisual} data-testid="m55-home-poster-main-visual">
            <div className={styles.posterMainVisualStack} aria-hidden>
              <div className={styles.posterHeroBaseLayer}>
                <picture className={styles.posterHeroPicture}>
                  <source media="(max-width: 700px)" srcSet="/home/m55-b2c-r3-hero-mobile.avif" type="image/avif" />
                  <source media="(max-width: 700px)" srcSet="/home/m55-b2c-r3-hero-mobile.webp" type="image/webp" />
                  <source media="(max-width: 700px)" srcSet="/home/m55-b2c-r3-hero-mobile.jpg" type="image/jpeg" />
                  <source media="(min-width: 701px)" srcSet="/home/m55-b2c-r3-hero-desktop.avif" type="image/avif" />
                  <source media="(min-width: 701px)" srcSet="/home/m55-b2c-r3-hero-desktop.webp" type="image/webp" />
                  <img
                    src="/home/m55-b2c-r3-hero-desktop.jpg"
                    alt=""
                    width="1440"
                    height="1000"
                    sizes="100vw"
                    loading="eager"
                    fetchPriority="high"
                    decoding="async"
                    className={styles.posterHeroBaseImage}
                  />
                </picture>
              </div>
              <div className={styles.posterAtmosphere} data-m55-home-atmosphere="true">
                <span className={styles.posterDust} />
                <span className={styles.posterDust} />
                <span className={styles.posterDust} />
              </div>
              <div className={styles.posterHeroReadabilityVeil} />
            </div>
            <div className={styles.posterHeroOverlay}>
              <div className={styles.posterHeroFoot}>
                <div className={styles.posterHeroCopy}>
                  <div className={styles.posterHeroMessage}>
                    <div className={styles.posterHeroLabelGroup}>
                      <p className={styles.posterHeroBrandM55}>M55</p>
                      <p className={styles.posterHeroProductTitle}>{homeCopy.heroEyebrowJa}</p>
                    </div>
                    <h1 className={styles.posterHeroTitleBlite} data-testid="m55-home-hero-title">
                      <span className={styles.posterHeroTitleLine}>
                        {heroTitle.lead ? (
                          <span className={styles.posterHeroTitleUnit}>{heroTitle.lead}</span>
                        ) : null}
                        <span className={styles.posterHeroTitleUnit}>{heroTitle.phrase}</span>
                      </span>
                      <span className={styles.posterHeroTitleLine}>
                        <span className={styles.posterHeroTitleUnit}>{heroTitle.close}</span>
                      </span>
                    </h1>
                  </div>
                  <div className={styles.posterHeroBottomStack}>
                    <p className={styles.posterHeroSupport} data-testid="m55-home-hero-support">
                      {homeCopy.heroPosterSupportJa}
                    </p>

                    {/*
                      The hero CTA is the primary commercial action, so it must
                      occupy its slot from first paint. Before the auth state
                      settles it renders as a disabled placeholder, matching the
                      loading behaviour of the lower free CTAs.
                    */}
                    {(!hydrationReady || !hasProfile) && (
                      <button
                        type="button"
                        className={styles.posterHeroCta}
                        data-testid="m55-home-open-birth-intake"
                        data-m55-hero-cta="true"
                        onClick={openIntake}
                      >
                        {freeCtaLabel}
                      </button>
                    )}
                    {hydrationReady && hasProfile && (
                      <Link
                        href={homeCtaHref}
                        className={styles.posterHeroCta}
                        data-testid="m55-home-has-profile-hero"
                        data-m55-hero-cta="true"
                      >
                        {freeCtaLabel}
                      </Link>
                    )}
                    {showLoginFreeSupport ? (
                      <p className={styles.posterHeroTrust} data-testid="m55-home-hero-trust">
                        {homeCopy.heroTrustJa}
                      </p>
                    ) : null}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <div className={styles.lowerWrap} data-testid="m55-home-lower">

        {/* §2 — Product map (below hero, before free detail) */}
        <section
          className={`${styles.lowerSection} ${styles.productMapStage}`}
          data-testid="m55-home-product-map"
          aria-labelledby="m55-home-product-map-title"
        >
          <HomeProductMap
            pairDetail={<>
        <HomePairFreeSection
          eyebrowJa={homeCopy.pairFreeEyebrowJa}
          headlineJa={homeCopy.pairFreeHeadlineJa}
          bodyJa={homeCopy.pairFreeBodyJa}
          statusJa={homeCopy.pairFreeStatusJa}
          preparingStatusJa={homeCopy.pairFreePreparingStatusJa}
          ctaJa={homeCopy.pairFreeCtaJa}
          pairLive={pairLive}
        />
            </>}
            eyebrowJa={homeCopy.productMapEyebrowJa}
            headlineJa={homeCopy.productMapHeadlineJa}
            selfTitleJa={homeCopy.productMapSelfTitleJa}
            selfBodyJa={homeCopy.productMapSelfBodyJa}
            selfStatusJa={homeCopy.productMapSelfStatusJa}
            selfCtaJa={homeCopy.productMapSelfCtaJa}
            pairTitleJa={homeCopy.productMapPairTitleJa}
            pairBodyJa={homeCopy.productMapPairBodyJa}
            pairStatusJa={homeCopy.productMapPairStatusJa}
            pairCtaJa={homeCopy.productMapPairCtaJa}
            pairPreparingTitleJa={homeCopy.productMapPairPreparingTitleJa}
            pairPreparingBodyJa={homeCopy.productMapPairPreparingBodyJa}
            pairPreparingStatusJa={homeCopy.productMapPairPreparingStatusJa}
            premiumTitleJa={homeCopy.productMapPremiumTitleJa}
            premiumBodyJa={homeCopy.productMapPremiumBodyJa}
            premiumLinkJa={homeCopy.productMapPremiumLinkJa}
            pairPremiumTitleJa={homeCopy.productMapPairPremiumTitleJa}
            pairPremiumBodyJa={homeCopy.productMapPairPremiumBodyJa}
            pairPremiumStatusJa={homeCopy.productMapPairPremiumStatusJa}
            pairPremiumCtaJa={homeCopy.productMapPairPremiumCtaJa}
            freeCta={{
              hasProfile,
              isLoaded,
              label: freeCtaLabel,
              href: homeCtaHref,
              onOpenIntake: openIntake,
            }}
          />
          <p
            className={styles.productMapBrandValue}
            data-testid="m55-home-brand-value"
          >
            {homeCopy.brandBenefitJa}
          </p>
          <HomeMeaningFlow />
        </section>

        {/* §3 — Free (outcome + preview merged) */}
        <section
          className={`${styles.lowerSection} ${styles.freeStage}`}
          data-testid="m55-home-free-preview"
          aria-labelledby="m55-home-free-preview-title"
        >
          <p className={styles.sectionEyebrow}>{homeCopy.outcomeBridgeEyebrowJa}</p>
          <HomeEditorialHeadline
            id="m55-home-free-preview-title"
            className={styles.sectionHeadline}
            textJa={homeCopy.freeResultHeadlineJa}
          />

          <p className={styles.sectionLead}>{homeCopy.freeResultBodyJa}</p>
          <div className={styles.integratedPreviewBlock}>
            <HomeFreePreviewSlice previewLabelJa={homeCopy.freeResultPreviewLabelJa} />
          </div>
          <details className={styles.resultDetails}><summary>{homeCopy.outcomeBridgeEyebrowJa}</summary>          <ul className={styles.outcomeEditorial}>
            {homeCopy.outcomeBridgeItemsJa.map((item, index) => (
              <li key={item.titleJa} className={styles.outcomeEditorialItem}>
                <p className={styles.outcomeIndex}>{String(index + 1).padStart(2, '0')}</p>
                <p className={styles.outcomeEditorialTitle}>{item.titleJa}</p>
                <p className={styles.outcomeEditorialBody}>{item.bodyJa}</p>
              </li>
            ))}
          </ul></details>
          <HomeTenAssetTeaser
            eyebrowJa={homeCopy.tenAssetTeaserEyebrowJa}
            headlineJa={homeCopy.tenAssetTeaserHeadlineJa}
            bodyJa={homeCopy.tenAssetTeaserBodyJa}
            linkJa={homeCopy.tenAssetTeaserLinkJa}
          />
          <div className={styles.integratedActions}>
            <FreeCtaButton
              stage={funnelStage}
              hydrationReady={hydrationReady}
              className={styles.ctaFree}
              testIdLoading="m55-home-free-preview-cta-loading"
              testIdIntake="m55-home-free-preview-intake"
              testIdCore="m55-home-free-preview-core"
              label={freeCtaLabel}
              onOpenIntake={openIntake}
              markHomeContextualCta
            />
            {showLoginFreeSupport ? (
              <p className={styles.ctaSupport}>{homeCopy.freeResultSupportJa}</p>
            ) : null}
          </div>
        </section>

        {/* §3a — Pair free (compact dedicated section) */}


        {/* §4 — Premium (product comprehension before mechanism depth) */}
        <section
          className={`${styles.lowerSection} ${styles.premiumDarkStage}`}
          data-testid="m55-home-premium-preview"
          aria-labelledby="m55-home-premium-preview-title"
          id="m55-home-premium-preview"
        >

          <HomeEditorialHeadline
            id="m55-home-premium-preview-title"
            className={styles.premiumProductName}
            textJa={homeCopy.premiumEyebrowJa}
          />
          <p
            className={styles.premiumValueHeadline}
            data-testid="m55-home-premium-value-line"
          >
            {homeCopy.premiumHeadlineJa}
          </p>
          <p className={styles.sectionLead}>{homeCopy.premiumBodyJa}</p>
          <p className={styles.premiumDigitalCue}>{homeCopy.premiumDigitalCueJa}</p>
          <details className={styles.valueDetails} open>
            <summary>{homeCopy.premiumValueBridgeLeadJa}</summary>
            <HomePremiumValueBridge
              eyebrowJa={homeCopy.premiumValueBridgeEyebrowJa}
              leadJa={homeCopy.premiumValueBridgeLeadJa}
              freeHeadingJa={homeCopy.premiumValueBridgeFreeHeadingJa}
              freeItemsJa={homeCopy.premiumValueBridgeFreeItemsJa}
              premiumHeadingJa={homeCopy.premiumValueBridgePremiumHeadingJa}
              premiumItemsJa={homeCopy.premiumValueBridgePremiumItemsJa}
            />
          </details>
          <p className={styles.sectionBody}>{PAID_DTR_LP.authorityNote.bodyParagraphsJa[1]}</p>
          {/* Interest areas are editorial lenses, never separate diagnoses or report variants. */}
          <section
            className={styles.homeLifeValue}
            data-testid="m55-home-life-value"
            aria-labelledby="m55-home-life-value-heading"
          >
            <div className={styles.homeLifeValueIntro}>
              <p className={styles.homeLifeValueEyebrow}>{homeCopy.lifeValueEyebrowJa}</p>
              <h3 id="m55-home-life-value-heading" className={styles.homeLifeValueHeadline}>
                {homeCopy.lifeValueHeadlineJa}
              </h3>
              <p className={styles.homeLifeValueLead}>{homeCopy.lifeValueLeadJa}</p>
              {/* Interest topics are entry points to one existing report, not new products. */}
              <div className={styles.homeLifeInterestAtlas} data-testid="m55-home-interest-topics">
                <p className={styles.homeLifeInterestAtlasLead}>気になる自分の一面から、読み解く。</p>
                <ul className={styles.homeLifeInterestAtlasList} aria-label="プレミアムレポートで見つめられるテーマ">
                  {homeCopy.lifeInterestTopicsJa.map((topic, index) => (
                    <li key={topic.key} className={styles.homeLifeInterestAtlasItem} data-priority={index < 2 ? 'self' : 'scene'}>
                      <span className={styles.homeLifeInterestAtlasTitle}>{topic.titleJa}</span>
                      <span className={styles.homeLifeInterestAtlasBody}>{topic.bodyJa}</span>
                    </li>
                  ))}
                </ul>
                <p className={styles.homeLifeInterestAtlasNote}>テーマは同じM55 プレミアムレポートの活用例です。恋愛専用・適職判定などの個別診断を追加するものではありません。</p>
              </div>
            </div>
            <div className={styles.homeLifeValueTabs} role="tablist" aria-label="身近な場面から考える">
              {homeCopy.lifeValueScenesJa.map((scene, index) => (
                <button
                  key={scene.key}
                  type="button"
                  id={`m55-home-life-tab-${scene.key}`}
                  role="tab"
                  aria-label={`${scene.tabCategoryJa}、${scene.tabSceneJa}`}
                  aria-selected={selectedLifeScene === scene.key}
                  aria-controls={`m55-home-life-panel-${scene.key}`}
                  tabIndex={selectedLifeScene === scene.key ? 0 : -1}
                  className={styles.homeLifeValueTab}
                  onClick={() => setSelectedLifeScene(scene.key)}
                  onKeyDown={(event) => {
                    let next = -1;
                    const n = homeCopy.lifeValueScenesJa.length;
                    if (event.key === 'ArrowRight') next = (index + 1) % n;
                    if (event.key === 'ArrowLeft') next = (index + n - 1) % n;
                    if (event.key === 'Home') next = 0;
                    if (event.key === 'End') next = n - 1;
                    if (next === -1) return;
                    event.preventDefault();
                    const nextScene = homeCopy.lifeValueScenesJa[next];
                    if (!nextScene) return;
                    setSelectedLifeScene(nextScene.key);
                    const buttons = event.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>('[role="tab"]');
                    buttons?.[next]?.focus();
                  }}
                >
                  <span className={styles.homeLifeValueTabStack} aria-hidden="true">
                    <span className={styles.homeLifeValueTabCategory}>{scene.tabCategoryJa}</span>
                    <span className={styles.homeLifeValueTabScene}>{scene.tabSceneJa}</span>
                  </span>
                </button>
              ))}
            </div>
            {homeCopy.lifeValueScenesJa.map((scene) => (
              <div
                key={scene.key}
                id={`m55-home-life-panel-${scene.key}`}
                role="tabpanel"
                aria-labelledby={`m55-home-life-tab-${scene.key}`}
                tabIndex={0}
                hidden={selectedLifeScene !== scene.key}
                className={styles.homeLifeValuePanel}
                data-scene={scene.key}
              >
                <div className={styles.homeLifeValueSituation}>
                  <p className={styles.homeLifeValueKicker}>{scene.eyebrowJa}</p>
                  <h4 className={styles.homeLifeValueQuestion}>{scene.questionJa}</h4>
                  <p className={styles.homeLifeValueContext}>{scene.contextJa}</p>
                </div>
                <div className={styles.homeLifeValueTakeaway}>
                  <p className={styles.homeLifeValueKicker}>M55を通して、考えられること</p>
                  <p className={styles.homeLifeValueAnswer}>{scene.valueJa}</p>
                  <p className={styles.homeLifeValuePrompt}>{scene.promptJa}</p>
                  <p className={styles.homeLifeValueSource}>{scene.sourceJa}</p>
                </div>
              </div>
            ))}
            <div className={styles.homeLifeValueFoot}>
              <p>{homeCopy.lifeValueNoteJa}</p>
              <a className={styles.homeLifeValueSampleLink} href="#m55-home-premium-sample-reading">
                {homeCopy.lifeValueSampleLinkJa}<span aria-hidden="true"> ↗</span>
              </a>
            </div>
          </section>
          <div
            className={styles.premiumProductUnit}
            data-testid="m55-home-premium-product-unit"
          >
            <div id="m55-home-premium-sample-reading" className={`${styles.integratedPreviewBlock} ${styles.premiumExhibitRow}`}>
              <HomePremiumDigitalCover />
              <HomePremiumPreviewSlice previewLabelJa={homeCopy.premiumPreviewLabelJa} />
            </div>
            <div
              className={styles.planComparisonSurface}
              data-testid="m55-home-plan-comparison"
              aria-labelledby="m55-home-plan-comparison-intro"
            >
            <p id="m55-home-plan-comparison-intro" className={styles.planComparisonLead}>
              {homeCopy.planComparisonIntroJa}
            </p>
            <p className={styles.planSharedChapters}>
              <span className={styles.planSharedMark}>両プラン共通</span>
              <span className={styles.planSharedList}>
                {PLAN_COMPARISON.chapterTitlesJa.join('　／　')}
              </span>
            </p>
            <div className={styles.planComparisonRow}>
              <article className={styles.planComparisonCol} data-testid="m55-home-plan-light">
                <p className={styles.planComparisonName}>{homeCopy.planLightNameJa}</p>
                <p className={styles.planComparisonFit}>{homeCopy.planLightFitJa}</p>
                <p className={styles.planComparisonPrice}>
                  {homeCopy.planLightPriceJa.split('（')[0]}
                  <small>（税込）</small>
                </p>
                <p className={styles.planComparisonSpec}>{homeCopy.planLightSpecJa}</p>
              </article>
              <div className={styles.planComparisonDivider} aria-hidden="true" />
              <article className={styles.planComparisonCol} data-testid="m55-home-plan-full">
                <p className={styles.planComparisonName}>{homeCopy.planFullNameJa}</p>
                <p className={styles.planComparisonFit}>{homeCopy.planFullFitJa}</p>
                <p className={styles.planComparisonPrice}>
                  {homeCopy.planFullPriceJa.split('（')[0]}
                  <small>（税込）</small>
                </p>
                <p className={styles.planComparisonSpec}>{homeCopy.planFullSpecJa}</p>
              </article>
            </div>
            <p className={styles.planDelta}>{PLAN_COMPARISON.fullDeltaNoteJa}</p>
            <p className={styles.planUpgradeNote}>{PLAN_COMPARISON.upgradeNoteJa}</p>
            <ul className={styles.planFactsList}>
              {homeCopy.planCommonFactsJa.map((fact) => (
                <li key={fact}>{fact}</li>
              ))}
            </ul>
            <div className={styles.planPurchaseCta}>
              <Link
                href={ctaCopy.viewSavedPlansHref}
                className={styles.ctaPaidSolid}
                data-testid="m55-home-premium-preview-cta"
                data-m55-home-contextual-cta="true"
              >
                {homeCopy.planComparisonCtaJa}
              </Link>
            </div>
            </div>
          </div>
          <div className={styles.reading_showcase}>
            <div className={styles.reading_copy}>
              <p className={styles.eyebrow}>追加読み解き</p>
              <h3>追加読み解きで見られること</h3>
              <p>
                追加読み解きでは、プレミアムレポートに今回入力した一つの読み解きテーマを重ねて読み直します。
              </p>
              <p>
                {`ライトの追加読み解きは${PAID_DTR_SAVED_REPORT_PRICING.light.includedReplyCount}件です。フルは合計${PAID_DTR_SAVED_REPORT_PRICING.full.totalReplyCap}件です。1回の送信では、自分で選んだ1つのテーマを整理します。同じ文を繰り返すものではありません。`}
              </p>
              <p>
                <span className={styles.readingExampleLabel}>入力テーマの例</span>
                {PAID_DTR_CONSULT_REPLY.goodQuestionExamplesJa[1]}
              </p>
              <p className={styles.small}>送る文章の例です。返ってきた読み解きではありません。会話を続ける形式ではありません。</p>
            </div>
            <div className={styles.reading_structure}>
              <ol>
                <li>
                  <span className={styles.step_number}>01</span>
                  <h4>今の1テーマを書く</h4>
                </li>
                <li>
                  <span className={styles.step_number}>02</span>
                  <h4>プレミアムレポートをもとに</h4>
                </li>
                <li>
                  <span className={styles.step_number}>03</span>
                  <h4>今の場面をいったん言葉にする</h4>
                </li>
              </ol>
              <details className={styles.structure_detail}>
                <summary>追加読み解きで見られること</summary>
                <p>1回の追加読み解きは1テーマに絞ります。短文でも始められます。長い場合は1テーマに絞ってください。</p>
                <p>一般的なアドバイスではなく、このプレミアムレポートをもとに、追加読み解きを作ります。</p>
                <p>Ⅰ「輪郭を見る」は、どのテーマでも土台として参照されます。</p>
                <ul>
                  <li>今の場面をいったん言葉にする</li>
                  <li>プレミアムレポートから見た、あなたに出やすい流れを見る</li>
                  <li>少し楽に見るための別の見方を出す</li>
                  <li>今日できる小さな一歩を考える</li>
                </ul>
              </details>
              <details className={styles.reading_boundary}>
                <summary>なんでも答えるAIではありません。</summary>
                <p>新しい診断ではなく、今の迷いを言葉にして整えていきます。</p>
                <p>送信するまで追加読み解きは使いません。</p>
                <p>
                  購入したプレミアムレポートに紐づく読み解きです。汎用チャットではなく、無制限の読み解きでもありません。いまの1テーマを、章に沿って整理します。
                </p>
              </details>
              <p className={styles.small}>
                プレミアムレポートをもとにした追加読み解きです。結果や未来を保証するものではありません。
              </p>
            </div>
          </div>
        </section>

        {/* §5 — Mechanism + method (progressive disclosure after product comprehension) */}
        <section className={`${styles.lowerSection} ${styles.methodIntroduction}`}><p className={styles.sectionEyebrow}>{homeCopy.mechanismEyebrowJa}</p><HomeEditorialHeadline className={styles.sectionHeadline} textJa={homeCopy.mechanismHeadlineJa} />          <p className={styles.sectionBody}>{homeCopy.mechanismBodyJa}</p>
          <div className={styles.mechanismDiagram} aria-hidden="true">
            <div className={styles.mechanismDiagramSources}>
              <p className={styles.mechanismDiagramLabel}>{homeCopy.mechanismDiagramSource1Ja}</p>
              <span className={styles.mechanismDiagramPlus}>+</span>
              <p className={styles.mechanismDiagramLabel}>{homeCopy.mechanismDiagramSource2Ja}</p>
            </div>
            <div className={styles.mechanismDiagramFlow} />
            <p className={styles.mechanismDiagramOutput}>{homeCopy.mechanismDiagramOutputJa}</p>
          </div>
<details
          className={styles.mechanismDisclosure}
          data-testid="m55-home-mechanism"
        >
          <summary className={styles.mechanismSummary}>{homeCopy.mechanismHowLinkJa}</summary>
          <div className={styles.mechanismDisclosureBody}>
          <p className={styles.sectionSupporting}>{homeCopy.mechanismEthicsJa}</p>
          <nav className={styles.mechanismLinks} aria-label="M55の読み方リンク">
            <Link href="/how-m55-works" className={styles.textLink} data-testid="m55-home-mechanism-link">
              {homeCopy.mechanismHowLinkJa}
            </Link>
            <Link href="/self-understanding" className={styles.textLink}>
              自己理解について読む
            </Link>
          </nav>
          <div className={styles.methodModelStage}>
            <HomeMethodModel />
          </div>
          </div>
        </details>
        </section>

        {/* §6 — Final CTA */}
        <section
          className={`${styles.lowerSection} ${styles.finalLightStage}`}
          data-testid="m55-home-final-cta"
          aria-labelledby="m55-home-final-cta-title"
        >
          <HomeEditorialHeadline
            id="m55-home-final-cta-title"
            className={styles.sectionHeadline}
            textJa={homeCopy.finalCtaHeadlineJa}
          />
          <p className={styles.sectionLead}>{homeCopy.finalCtaBodyJa}</p>
          <div className={styles.finalCtaGroup}>
            <FreeCtaButton
              stage={funnelStage}
              hydrationReady={hydrationReady}
              className={styles.ctaFree}
              testIdLoading="m55-home-final-cta-loading"
              testIdIntake="m55-home-final-cta-intake"
              testIdCore="m55-home-final-cta-core"
              label={freeCtaLabel}
              onOpenIntake={openIntake}
              markHomeContextualCta
            />
            <Link
              href={ctaCopy.viewSavedPlansHref}
              className={styles.finalCtaSecondaryLink}
              data-testid="m55-home-final-cta-plans"
            >
              {homeCopy.finalCtaSecondaryJa}
            </Link>
          </div>
        </section>

      </div>

      <div
        className={`${styles.freeFollowDock}${freeFollowOn ? ` ${styles.freeFollowDockOn}` : ''}`}
        data-testid="m55-home-free-follow-dock"
        data-m55-float-suppress={freeFollowOn ? 'true' : undefined}
        inert={!freeFollowOn ? true : undefined}
        aria-hidden={!freeFollowOn}
      >
        {showLoginFreeSupport ? <b>ログイン不要</b> : null}
        {(!hydrationReady || !hasProfile) ? (
          <button
            type="button"
            className={styles.freeFollowDockCta}
            aria-label={freeCtaLabel}
            onClick={openIntake}
          >
            {freeCtaLabel}
          </button>
        ) : (
          <Link href={homeCtaHref} className={styles.freeFollowDockCta} aria-label={freeCtaLabel}>
            {freeCtaLabel}
          </Link>
        )}
      </div>

      <BirthProfileIntakeLayer
        open={birthIntakeOpen}
        ownerId={ownerId}
        nicknameHint={nicknameHint}
        onClose={() => setBirthIntakeOpen(false)}
        onSaved={() => setCoreAnalyzing(true)}
        dataTestId="m55-home-birth-intake-layer"
      />

      {coreAnalyzeError ? (
        <div className={styles.coreAnalyzeError} role="alert">
          {coreAnalyzeError}
        </div>
      ) : null}

      <CoreAnalysisLoading
        open={coreAnalyzing}
        ownerId={ownerId}
        onComplete={() => {
          setCoreAnalyzing(false);
          try {
            sessionStorage.setItem('m55:core_fresh_reveal', '1');
          } catch {
            /* no-op */
          }
          router.push('/core');
        }}
        onError={(message) => {
          setCoreAnalyzing(false);
          setCoreAnalyzeError(message);
        }}
      />

      <HomePrintSummary />
    </div>
  );
}
