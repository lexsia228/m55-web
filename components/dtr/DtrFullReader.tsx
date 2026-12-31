'use client';

import { useUser } from '@clerk/nextjs';
import { usePathname } from 'next/navigation';
import { Fragment, useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { promoteGuestProfileToClerkUser } from '../../lib/soul/profile';
import { promoteGuestCoreSnapshotToClerkUser } from '../../lib/m55/coreResult/store';
import {
  type DtrEnvelope,
  type DtrSection,
  type StructureAxisJa,
  type StructureAxisRole,
  identityDesignVizForStem,
  compositionStructureVizForStem,
  essenceStabilityVizForStem,
} from '../../lib/m55/dtrEngine';
import {
  LABEL_PRODUCT_JP,
  LABEL_STATE_OWNED,
} from '../../lib/m55/dtrProductLabels';
import { normalizePaidReportPublicDisplayText } from '../../lib/m55/paidReportPublicDisplayTerminology';
import { parseReportBodyBlocks } from '../../lib/m55/paidResult/reportBodyBlocks';
import { STEM_LANE_TEN_VIEWS_IMAGE } from '../../lib/m55/publicStemDisplay';
import { TEN_STEM_DISPLAY, type TenStemDisplay } from '../../lib/m55/tenStemCatalog';
import {
  AXIS_DATA,
  AXIS_LABELS,
  AXIS_COLORS,
  AXIS_DESCS,
  INTERACTION_NOTE,
  axisVizSummaryDisplay,
  parseBlockItems,
  extractAfterLabel,
  firstSentence,
  dtrDisplayOrFallback,
  pickUniqueDisplaySentence,
  normalizeDisplaySentenceForDedupe,
  DTR_DISPLAY_FALLBACK_NEUTRAL,
  DTR_DISPLAY_FALLBACK_SOFT,
  DTR_DISPLAY_FALLBACK_CONSULT,
  DTR_DISPLAY_FALLBACK_UNWORDED,
  DTR_DISPLAY_FALLBACK_STRENGTH,
  DTR_DISPLAY_FALLBACK_LOAD,
  DTR_DISPLAY_FALLBACK_RECOVERY,
  DTR_DISPLAY_FALLBACK_TIMING,
} from '../../lib/m55/dtrPaidModules';
import {
  PAID_DTR_BENEFITS_HEADING,
  PAID_DTR_CHAPTER1_PILOT_GUIDE,
  PAID_DTR_CHAPTER_BRIDGE_COPY,
  PAID_DTR_CHAPTER_CONSULT_CTA_LABEL_JA,
  PAID_DTR_CHAPTER_CONSULT_TRUTH_NOTE_JA,
  PAID_DTR_CHAPTER_DRAWER_INTRO,
  PAID_DTR_CHAPTER_GRAPH_CAPTION_LEAD_JA,
  PAID_DTR_CHAPTER_GRAPH_CAPTIONS,
  PAID_DTR_CONSULT_ENTRY_LAYOUT,
  PAID_DTR_CONSULT_GROUNDING_COPY,
  PAID_DTR_INTRO_CONSULT_NOTE,
  formatConsultAvailableCountLine,
  formatConsultAvailableWithGrantedLine,
  formatConsultUsedCountLine,
  drawerSectionDisplayTitleJa,
  PAID_DTR_INTRO_PANEL_01,
  PAID_DTR_IDENTITY_LAYER_LABELS_JA,
  PAID_DTR_OPENING_POINT_LABELS_JA,
  PAID_DTR_OPENING_SUMMARY_HEADING_SUFFIX_JA,
  PAID_DTR_READER_HERO_READ_BACK_PREFIX_JA,
  PAID_DTR_REPORT_PARTS,
  type PaidDtrChapterGraphCaptionId,
  type PaidDtrReportPartId,
} from '../../lib/m55/paidDtrProductCopy';
import ConsultRoom from './ConsultRoom';
import SavedSnapshotNotice from './SavedSnapshotNotice';
import PremiumNarrativeClose from '../narrative/PremiumNarrativeClose';
import type { PremiumPurchasedSemanticProjectionV1 } from '../../lib/m55/narrative/buildPremiumPurchasedSemanticProjectionV1';
import type { ExpressionAxisId } from '../../lib/m55/individualization/types';
import {
  projectPaidQuestionFirstGuideV1,
  type PaidQuestionFirstGuideV1,
} from '../../lib/m55/paidResult/projectPaidQuestionFirstGuideV1';
import type { ConsultRoomPreviewRoomData } from '../../lib/m55/fixtures/consultRoomPreviewFixture';
import { PREMIUM_DEV_FIXTURE_READY_PROP } from '../../lib/m55/commercialUx/premiumExperience/premiumExperienceMountContract';
import type { ConsultWalletDisplaySnapshot } from '../../lib/m55/reply/consultWalletDisplaySnapshot';
import {
  hasValidConsultWalletDenominator,
  isConsultWalletDisplaySnapshotUsable,
} from '../../lib/m55/reply/consultWalletDisplaySnapshot';
import {
  PremiumDrawerHub,
  type DrawerHubOpenPanel,
  type DrawerHubPanelId,
} from './PremiumDrawerHub';
import type { DisplayedEnvelopeReadMode } from '../../lib/m55/compositeStem/resolveDisplayedDtrEnvelope';
import { hybridAiChapter3PrimaryEligible } from '../../lib/m55/dtrHybridAiChapterSemanticGuard';
import {
  SAVED_SNAPSHOT_NOTICE_LEGACY_MODE,
  shouldShowLegacySnapshotNotice,
} from '../../lib/m55/dtrSavedReportCopy';
import { CONSULT_COMPOSE_PANEL_ID } from '../../lib/m55/consult/consultRoomScrollAnchors';
import {
  M55_FUNNEL_EVENTS,
  trackFunnelImpressionOnce,
} from '../../lib/m55/privacySafeFunnelAnalytics';
import DtrMethodReportNote from './DtrMethodReportNote';
import { attachReaderLightField } from '../reader/ReaderLightField';
import styles from './DtrFullReader.module.css';

const M55_DTR_CHAPTER_MAP_SELECTOR = '[data-m55-dtr-chapter-map="true"]';

/** Existing product vocab — mirrors `buildPaidSavedReportChapterBodiesV1` AXIS_LABEL_JA. */
const INSIGHT_AXIS_LABEL_JA: Readonly<Record<ExpressionAxisId, string>> = {
  start: '始め方',
  decision: '決め方',
  recovery: '回復の仕方',
  distance: '距離の取り方',
  change: '変化への向き合い方',
};

type InsightCompareCue = {
  axisId: ExpressionAxisId;
  labelJa: string;
  relationJa: '重なりやすい' | '少しずれる';
  kind: 'align' | 'diverge';
};

function isInsightAxisId(id: unknown): id is ExpressionAxisId {
  return typeof id === 'string' && Object.prototype.hasOwnProperty.call(INSIGHT_AXIS_LABEL_JA, id);
}

/**
 * Dual-circle cues from purchase fingerprint via projection display fields.
 * No Reader-local axis equality / meaning judgment.
 * Fail-closed when either display axis is missing (old / incomplete purchase).
 */
function insightCompareFromProjection(
  projection: PremiumPurchasedSemanticProjectionV1 | null | undefined,
): { align: InsightCompareCue; diverge: InsightCompareCue } | null {
  if (!projection) return null;
  const alignAxis = projection.insightAlignAxisId;
  const divergeAxis = projection.insightDivergeAxisId;
  if (!isInsightAxisId(alignAxis) || !isInsightAxisId(divergeAxis)) return null;
  return {
    align: {
      axisId: alignAxis,
      labelJa: INSIGHT_AXIS_LABEL_JA[alignAxis],
      relationJa: '重なりやすい',
      kind: 'align',
    },
    diverge: {
      axisId: divergeAxis,
      labelJa: INSIGHT_AXIS_LABEL_JA[divergeAxis],
      relationJa: '少しずれる',
      kind: 'diverge',
    },
  };
}

function m55DtrDrawerPanelSelector(panel: DrawerHubPanelId): string {
  return `[data-m55-dtr-drawer-panel="${panel}"]`;
}

function m55DtrScrollBehavior(): ScrollBehavior {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
}

/** PublicHeader bottom + gap; falls back to --m55-dtr-scroll-offset on .reportRoot. */
function m55DtrScrollOffsetPx(): number {
  const header = document.querySelector('header[aria-label="ナビゲーション"]');
  if (header instanceof HTMLElement) {
    return Math.ceil(header.getBoundingClientRect().bottom) + 12;
  }
  return 104;
}

function m55DtrScrollToElement(el: HTMLElement): void {
  const target = el.closest<HTMLElement>('[data-m55-chart-optics], [data-m55-foundation-answer-insight]') ?? el;
  const offset = Math.max(m55DtrScrollOffsetPx(), parseFloat(getComputedStyle(target).scrollMarginTop) || 0);
  const y = target.getBoundingClientRect().top + window.scrollY - offset;
  window.scrollTo({ top: Math.max(0, y), behavior: m55DtrScrollBehavior() });
}

function m55DtrChapterReadingLine(): number {
  const first = document.getElementById('dtr-read-chapter-1');
  const margin = first ? parseFloat(getComputedStyle(first).scrollMarginTop) || 0 : 0;
  return Math.max(m55DtrScrollOffsetPx(), margin) + 2;
}

function m55DtrScrollToChapterMap(): void {
  const chapterMap = document.querySelector(M55_DTR_CHAPTER_MAP_SELECTOR);
  if (chapterMap instanceof HTMLElement) m55DtrScrollToElement(chapterMap);
}

function m55DtrScrollToDrawerPanel(panel: DrawerHubPanelId): void {
  if (panel === 'consult') {
    const compose = document.getElementById(CONSULT_COMPOSE_PANEL_ID);
    if (compose instanceof HTMLElement) {
      m55DtrScrollToElement(compose);
      return;
    }
  }
  const el = document.querySelector(m55DtrDrawerPanelSelector(panel));
  if (el instanceof HTMLElement) m55DtrScrollToElement(el);
}

function runAfterDrawerPanelPaint(fn: () => void): void {
  requestAnimationFrame(() => {
    requestAnimationFrame(fn);
  });
}

const DRAWER_HUB_SCROLL_FAB_THRESHOLD_PX = 400;

const READER_PREFS_KEY = 'm55.dtr.reader.prefs.v1';

function readerPrefsStorageKey(scope: string) {
  return `${READER_PREFS_KEY}:${scope}`;
}

/** Opaque non-PII scope token. Never put nickname / birthDate / report body in the key. */
function opaqueReaderScopeToken(material: string): string {
  let hash = 2166136261;
  for (let i = 0; i < material.length; i += 1) {
    hash ^= material.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36);
}

/**
 * Stable reading-prefs scope.
 * - fixture: isolated by stem lane only
 * - owned: opaque hash of ownerId + envelope generatedAt + engineVersion
 * - missing safe id: null → session memory only (no localStorage)
 */
function resolveReaderPrefsScope(input: {
  fixtureMode: boolean;
  ownerId: string | null;
  generatedAt: string | null | undefined;
  engineVersion: string | null | undefined;
  stemLaneIndex: number;
}): string | null {
  if (input.fixtureMode) {
    return `fx:${Math.max(0, Math.min(9, Math.floor(input.stemLaneIndex)))}`;
  }
  const owner = input.ownerId?.trim() ?? '';
  const generatedAt = input.generatedAt?.trim() ?? '';
  const engineVersion = input.engineVersion?.trim() ?? '';
  if (!owner || !generatedAt) return null;
  return `o:${opaqueReaderScopeToken(`${owner}|${generatedAt}|${engineVersion}`)}`;
}

const READER_TYPE_STEPS = ['inherit', '19px', '21px'] as const;
const READER_TYPE_LABELS = ['標準', '大', '特大'] as const;

type ReaderPrefs = {
  night: boolean;
  typeStep: 0 | 1 | 2;
  bookmarkPanel: DrawerHubOpenPanel | null;
  scrollY: number;
};

function readReaderPrefs(scope: string | null): ReaderPrefs {
  if (!scope) return { night: false, typeStep: 0, bookmarkPanel: null, scrollY: 0 };
  try {
    const raw = window.localStorage.getItem(readerPrefsStorageKey(scope));
    if (!raw) return { night: false, typeStep: 0, bookmarkPanel: null, scrollY: 0 };
    const parsed = JSON.parse(raw) as Partial<ReaderPrefs>;
    const typeStep = parsed.typeStep === 1 || parsed.typeStep === 2 ? parsed.typeStep : 0;
    const bookmarkPanel =
      parsed.bookmarkPanel === 'chapter-1' ||
      parsed.bookmarkPanel === 'chapter-2' ||
      parsed.bookmarkPanel === 'chapter-3' ||
      parsed.bookmarkPanel === 'chapter-4'
        ? parsed.bookmarkPanel
        : null;
    const scrollY = typeof parsed.scrollY === 'number' && parsed.scrollY > 0 ? parsed.scrollY : 0;
    return { night: parsed.night === true, typeStep, bookmarkPanel, scrollY };
  } catch {
    return { night: false, typeStep: 0, bookmarkPanel: null, scrollY: 0 };
  }
}

function writeReaderPrefs(scope: string | null, next: ReaderPrefs) {
  if (!scope) return;
  try {
    window.localStorage.setItem(readerPrefsStorageKey(scope), JSON.stringify(next));
  } catch {
    /* session-only if storage is blocked */
  }
}

function ReaderThreadDock({
  openPanel,
  onSelectPanel,
  prefsScope,
  stickySheet = false,
  layersOpen = false,
  artPage = 0,
}: {
  openPanel: DrawerHubOpenPanel;
  onSelectPanel: (panel: DrawerHubOpenPanel) => void;
  prefsScope: string | null;
  /** V4.3: sticky top sheet tools (no bottom occlusion). */
  stickySheet?: boolean;
  /** V4.1 peel: dock names the layer page while planes are open. */
  layersOpen?: boolean;
  artPage?: number;
}) {
  const chapters = [
    { panel: 'chapter-1' as const, no: 'Ⅰ', title: PAID_DTR_CHAPTER_DRAWER_INTRO['1'].hubLabelJa, img: '/m55-art/self-1.webp' },
    { panel: 'chapter-2' as const, no: 'Ⅱ', title: PAID_DTR_CHAPTER_DRAWER_INTRO['2'].hubLabelJa, img: '/m55-art/self-2.webp' },
    { panel: 'chapter-3' as const, no: 'Ⅲ', title: PAID_DTR_CHAPTER_DRAWER_INTRO['3'].hubLabelJa, img: '/m55-art/self-3.webp' },
    { panel: 'chapter-4' as const, no: 'Ⅳ', title: PAID_DTR_CHAPTER_DRAWER_INTRO['4'].hubLabelJa, img: '/m55-art/self-4.webp' },
  ];
  const [visible, setVisible] = useState(false);
  const [indexOpen, setIndexOpen] = useState(false);
  const [scrollPanel, setActivePanel] = useState<DrawerHubOpenPanel>(openPanel);
  const activePanel = stickySheet ? chapters[artPage - 1]?.panel ?? null : scrollPanel;
  const [progress, setProgress] = useState(0);
  const [sections, setSections] = useState<{ id: string; label: string; chapter: string }[]>([]);
  const [prefs, setPrefs] = useState<ReaderPrefs>({ night: false, typeStep: 0, bookmarkPanel: null, scrollY: 0 });
  const [prefsReady, setPrefsReady] = useState(false);
  const prefsOwnerRef = useRef<string | null>(null);
  const indexBtnRef = useRef<HTMLButtonElement>(null);
  const currentIndex = chapters.findIndex((chapter) => chapter.panel === activePanel);
  const current = currentIndex >= 0 ? chapters[currentIndex] : null;
  const nextChapter = chapters[currentIndex + 1];

  useEffect(() => {
    let cancelled = false;
    let retryTimer = 0;
    let raf = 0;
    let readyTimer = 0;
    const scope = prefsScope;
    setPrefsReady(false);
    prefsOwnerRef.current = null;
    const initial = readReaderPrefs(scope);
    setPrefs(initial);
    const root = document.querySelector<HTMLElement>('[data-m55-dtr-scroll-root="true"]');
    if (root) {
      root.dataset.m55Night = initial.night ? 'true' : 'false';
      root.style.setProperty('--m55-reader-body', READER_TYPE_STEPS[initial.typeStep]);
    }
    // Defer ownership so a same-flush save effect cannot write the previous
    // report's prefs into the newly selected scope.
    readyTimer = window.setTimeout(() => {
      if (cancelled) return;
      prefsOwnerRef.current = scope;
      setPrefsReady(true);
    }, 0);
    const restore = (tries = 0) => {
      if (cancelled) return;
      if (initial.bookmarkPanel) {
        const target = document.getElementById(`dtr-read-${initial.bookmarkPanel}`);
        if (target) {
          m55DtrScrollToElement(target);
          return;
        }
      } else if (initial.scrollY > 0) {
        window.scrollTo({ top: initial.scrollY, behavior: 'auto' });
        return;
      } else {
        return;
      }
      if (tries < 40) {
        retryTimer = window.setTimeout(() => restore(tries + 1), 50);
        return;
      }
      if (initial.scrollY > 0) {
        window.scrollTo({ top: initial.scrollY, behavior: 'auto' });
      }
    };
    raf = requestAnimationFrame(() => restore());
    return () => {
      cancelled = true;
      window.clearTimeout(retryTimer);
      window.clearTimeout(readyTimer);
      cancelAnimationFrame(raf);
    };
  }, [prefsScope]);

  useEffect(() => {
    if (!prefsReady) return;
    if (prefsOwnerRef.current !== prefsScope) return;
    writeReaderPrefs(prefsScope, prefs);
    const root = document.querySelector<HTMLElement>('[data-m55-dtr-scroll-root="true"]');
    if (!root) return;
    root.dataset.m55Night = prefs.night ? 'true' : 'false';
    root.style.setProperty('--m55-reader-body', READER_TYPE_STEPS[prefs.typeStep]);
  }, [prefs, prefsReady, prefsScope]);

  useEffect(() => {
    if (!prefsReady) return;
    const scopeAtBind = prefsScope;
    let timer = 0;
    const writeScroll = (y: number) => {
      if (prefsOwnerRef.current !== scopeAtBind) return;
      const currentPrefs = readReaderPrefs(scopeAtBind);
      writeReaderPrefs(scopeAtBind, { ...currentPrefs, scrollY: y });
      setPrefs((prev) => (prev.scrollY === y ? prev : { ...prev, scrollY: y }));
    };
    const persist = () => {
      const y = Math.max(0, Math.round(window.scrollY));
      writeScroll(y);
    };
    const onScroll = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(persist, 400);
    };
    const persistNow = () => {
      window.clearTimeout(timer);
      persist();
    };
    const onHide = () => {
      if (document.hidden) persistNow();
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('pagehide', persistNow);
    document.addEventListener('visibilitychange', onHide);
    return () => {
      window.clearTimeout(timer);
      // Ownership guard only — never write prior report scrollY into a new scope on cleanup.
      if (prefsOwnerRef.current === scopeAtBind) {
        const y = Math.max(0, Math.round(window.scrollY));
        const currentPrefs = readReaderPrefs(scopeAtBind);
        writeReaderPrefs(scopeAtBind, { ...currentPrefs, scrollY: y });
      }
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('pagehide', persistNow);
      document.removeEventListener('visibilitychange', onHide);
    };
  }, [prefsReady, prefsScope]);

  useEffect(() => {
    const collect = () => {
      const next: { id: string; label: string; chapter: string }[] = [];
      document.querySelectorAll<HTMLElement>('[data-m55-read-chapter]').forEach((chapter) => {
        const chapterId = chapter.id;
        chapter.querySelectorAll<HTMLElement>('h3').forEach((node, index) => {
          const label = (node.textContent ?? '').trim();
          if (!label) return;
          if (!node.id) node.id = `${chapterId}-sec-${index}`;
          next.push({ id: node.id, label, chapter: chapterId });
        });
      });
      setSections(next);
    };
    collect();
    const collectTimer = window.setTimeout(collect, 80);
    const onScroll = () => {
      const mid = stickySheet ? m55DtrChapterReadingLine() : window.innerHeight * 0.4;
      let foundIndex = -1;
      chapters.forEach((chapter, index) => {
        const el = document.getElementById(`dtr-read-${chapter.panel}`);
        if (el && el.getBoundingClientRect().top < mid) foundIndex = index;
      });
      const found = foundIndex >= 0 ? chapters[foundIndex]!.panel : null;
      if (!stickySheet) setActivePanel(found);
      let fraction = 0;
      if (foundIndex >= 0) {
        const startEl = document.getElementById(`dtr-read-${chapters[foundIndex]!.panel}`);
        const endEl =
          foundIndex < chapters.length - 1
            ? document.getElementById(`dtr-read-${chapters[foundIndex + 1]!.panel}`)
            : document.querySelector<HTMLElement>('footer');
        if (startEl) {
          const a = startEl.getBoundingClientRect().top;
          const b = endEl?.getBoundingClientRect().top ?? document.documentElement.scrollHeight;
          fraction = Math.max(0, Math.min(1, (mid - a) / Math.max(1, b - a)));
        }
      }
      setProgress(foundIndex < 0 ? 0 : ((foundIndex + fraction) * 100) / chapters.length);
      if (stickySheet) {
        // Sticky sheet header stays visible like V4.1 `#sheet header`.
        setVisible(true);
        return;
      }
      // Keep cover meta readable: hide fixed dock while it would cover heroCoverMeta.
      const coverMeta = document.querySelector<HTMLElement>('[data-m55-cover-meta="true"]');
      let coverBlocked = false;
      if (coverMeta) {
        const r = coverMeta.getBoundingClientRect();
        const dockReserve = 148;
        coverBlocked =
          r.bottom > window.innerHeight - dockReserve &&
          r.top < window.innerHeight &&
          r.bottom > 0;
      }
      setVisible(!coverBlocked && (foundIndex >= 0 || window.scrollY > 24));
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => {
      window.clearTimeout(collectTimer);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, [stickySheet, layersOpen]);

  useEffect(() => {
    if (!indexOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setIndexOpen(false);
      indexBtnRef.current?.focus({ preventScroll: true });
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [indexOpen]);

  return (
    <>
      <nav
        className={`${styles.readerThreadDock}${stickySheet ? ` ${styles.readerThreadDockSticky}` : ''}${
          visible || stickySheet ? ` ${styles.readerThreadDockOn}` : ''
        }`}
        aria-label="あなただけの章"
        data-m55-reader-sheet-tools="true"
      >
        <button
          type="button"
          ref={indexBtnRef}
          className={styles.readerThreadIndexBtn}
          aria-label="目次を開く"
          aria-haspopup="dialog"
          aria-expanded={indexOpen}
          onClick={() => setIndexOpen(true)}
        >
          <span className={styles.readerThreadIndexIcon} aria-hidden>
            ☰
          </span>
          <span className={styles.readerThreadIndexLabel}>
            <span className={styles.readerThreadIndexLabelWide}>あなただけの章</span>
            <span className={styles.readerThreadIndexLabelCompact}>目次</span>
          </span>
        </button>
        <div className={styles.readerThreadNow}>
          <span
            className={styles.readerThreadNowLabel}
            data-m55-reader-now={current ? current.panel : layersOpen ? 'layers' : 'cover'}
          >
            {current ? (
              <>
                <span className={styles.readerThreadNowRoman}>{current.no}</span>
                <span className={styles.readerThreadNowTitle}>&nbsp;{current.title}</span>
              </>
            ) : (
              <span className={styles.readerThreadNowTitle}>{layersOpen ? '重ねて、透かす' : '表紙'}</span>
            )}
          </span>
          <svg className={styles.readerThreadPos} viewBox="0 0 100 12" preserveAspectRatio="none" aria-hidden>
            <path d="M0 6H100" />
            {chapters.map((chapter, index) => (
              <path key={chapter.panel} d={`M${((index + 0.5) * 100) / chapters.length} 1V11`} />
            ))}
            <path className={styles.readerThreadGone} d={`M0 6H${progress.toFixed(1)}`} />
          </svg>
        </div>
        <button
          type="button"
          className={styles.readerThreadNext}
          aria-label="次の章へ"
          disabled={!nextChapter}
          onClick={() => {
            if (!nextChapter) return;
            if (!stickySheet) setActivePanel(nextChapter.panel);
            onSelectPanel(nextChapter.panel);
          }}
        >
          →
        </button>
        <div className={styles.readerThreadTools} role="group" aria-label="読書の表示">
          <button
            type="button"
            className={styles.readerThreadTool}
            aria-pressed={prefs.night}
            aria-label="夜の表示"
            onClick={() => setPrefs((prev) => ({ ...prev, night: !prev.night }))}
          >
            夜
          </button>
          <button
            type="button"
            className={styles.readerThreadTool}
            aria-label={`文字サイズ ${READER_TYPE_LABELS[prefs.typeStep]}`}
            onClick={() =>
              setPrefs((prev) => ({
                ...prev,
                typeStep: (((prev.typeStep + 1) % 3) as 0 | 1 | 2),
              }))
            }
          >
            文字
          </button>
          <button
            type="button"
            className={styles.readerThreadTool}
            aria-pressed={
              typeof activePanel === 'string' &&
              activePanel.startsWith('chapter-') &&
              prefs.bookmarkPanel === activePanel
            }
            aria-label={
              typeof activePanel === 'string' &&
              activePanel.startsWith('chapter-') &&
              prefs.bookmarkPanel === activePanel
                ? 'しおりを外す'
                : 'しおりを挟む'
            }
            onClick={() => {
              const fromState =
                typeof activePanel === 'string' && activePanel.startsWith('chapter-') ? activePanel : null;
              const fromScroll = chapters.find((chapter) => {
                const el = document.getElementById(`dtr-read-${chapter.panel}`);
                if (!el) return false;
                const top = el.getBoundingClientRect().top;
                return top < window.innerHeight * 0.55 && top + el.getBoundingClientRect().height > 80;
              })?.panel;
              const panel = fromState ?? fromScroll ?? null;
              if (!panel) return;
              setPrefs((prev) => ({
                ...prev,
                bookmarkPanel: prev.bookmarkPanel === panel ? null : panel,
                scrollY: Math.max(0, Math.round(window.scrollY)),
              }));
            }}
          >
            しおり
          </button>
        </div>
      </nav>
      {indexOpen ? (
        <div
          className={styles.readerIndexScrim}
          role="presentation"
          onClick={() => setIndexOpen(false)}
        >
          <dialog
            className={styles.readerIndexDialog}
            open
            aria-label="あなただけの章"
            onClick={(event) => event.stopPropagation()}
          >
            <div className={styles.readerIndexTop}>
              <h2>あなただけの章</h2>
              <button
                type="button"
                className={styles.readerIndexClose}
                onClick={() => {
                  setIndexOpen(false);
                  indexBtnRef.current?.focus({ preventScroll: true });
                }}
              >
                閉じる
              </button>
            </div>
            <ol className={styles.readerIndexList}>
              {chapters.map((chapter) => (
                <li key={chapter.panel}>
                  <button
                    type="button"
                    className={styles.readerIndexItem}
                    aria-current={activePanel === chapter.panel ? 'location' : undefined}
                    onClick={() => {
                      setIndexOpen(false);
                      if (!stickySheet) setActivePanel(chapter.panel);
                      onSelectPanel(chapter.panel);
                      indexBtnRef.current?.focus({ preventScroll: true });
                    }}
                  >
                    <img src={chapter.img} alt="" />
                    <b>
                      <em>{chapter.no}</em>
                      {chapter.title}
                    </b>
                  </button>
                  <ul className={styles.readerIndexSections}>
                    {sections
                      .filter((section) => section.chapter === `dtr-read-${chapter.panel}`)
                      .map((section) => (
                        <li key={section.id}>
                          <button
                            type="button"
                            className={styles.readerIndexSection}
                            onClick={() => {
                              setIndexOpen(false);
                              indexBtnRef.current?.focus({ preventScroll: true });
                              runAfterDrawerPanelPaint(() => {
                                const el = document.getElementById(section.id);
                                if (el) m55DtrScrollToElement(el);
                              });
                            }}
                          >
                            {section.label}
                          </button>
                        </li>
                      ))}
                  </ul>
                </li>
              ))}
            </ol>
          </dialog>
        </div>
      ) : null}
    </>
  );
}

function DrawerHubScrollFab({
  hidden = false,
  suppressOnNarrowChapter = false,
}: {
  hidden?: boolean;
  suppressOnNarrowChapter?: boolean;
}) {
  const [visible, setVisible] = useState(false);
  const [narrow, setNarrow] = useState(false);

  useEffect(() => {
    document.body.dataset.m55DtrCoreReader = '1';
    const onScroll = () => {
      const y =
        window.scrollY ||
        document.documentElement.scrollTop ||
        document.body.scrollTop ||
        0;
      setVisible(y > DRAWER_HUB_SCROLL_FAB_THRESHOLD_PX);
    };
    const mq = window.matchMedia('(max-width: 430px)');
    const syncNarrow = () => setNarrow(mq.matches);
    onScroll();
    syncNarrow();
    window.addEventListener('scroll', onScroll, { passive: true });
    mq.addEventListener('change', syncNarrow);
    return () => {
      delete document.body.dataset.m55DtrCoreReader;
      window.removeEventListener('scroll', onScroll);
      mq.removeEventListener('change', syncNarrow);
    };
  }, []);

  const suppressed = hidden || (suppressOnNarrowChapter && narrow);

  return (
    <button
      type="button"
      className={`${styles.readingGuideFab}${visible && !suppressed ? ` ${styles.readingGuideFabVisible}` : ''}`}
      onClick={() => m55DtrScrollToChapterMap()}
      aria-label="あなただけの4章へ戻る"
      aria-hidden={!visible || suppressed}
      tabIndex={visible && !suppressed ? 0 : -1}
    >
      <svg
        className={styles.readingGuideFabIcon}
        viewBox="0 0 20 20"
        fill="none"
        aria-hidden
        focusable="false"
      >
        <path
          d="M10 14.5V5.5M6 9l4-4 4 4"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </button>
  );
}

/** Module 01: map engine level (0–3) to purchaser-facing role labels (no scores). */
function axisRoleFromLevel(level: number): { badge: string; badgeClass: string } {
  switch (level) {
    case 3:
      return { badge: '中心', badgeClass: styles.axisRolePrimary };
    case 2:
      return { badge: '支えになる力', badgeClass: styles.axisRoleSecondary };
    case 1:
      return { badge: '響き合う', badgeClass: styles.axisRoleSupport };
    default:
      return { badge: '控えめに支える', badgeClass: styles.axisRoleQuiet };
  }
}

function axisRoleInterpretLine(label: string, level: number): string {
  switch (level) {
    case 3:
      return `${label}が、この形の中心に立ちやすいです。`;
    case 2:
      return `${label}が全体を支え、バランスをまとめやすくなります。`;
    case 1:
      return `${label}が重なり合い、動きに厚みを足します。`;
    default:
      return `${label}は前に出すより、控えめに支える場面が多いです。`;
  }
}

/** V4.1 pair copy uses phrase spans so mobile wrap stays on punctuation, not mid-word. */
function coverConditionPhrases(text: string): string[] {
  const raw = text.trim();
  if (!raw) return [];
  const parts = raw.split(/(?<=[、。])/u).map((part) => part.trim()).filter(Boolean);
  return parts.length ? parts : [raw];
}

/** Text after first 。 — for compact secondary lines in domain tiles. */
function afterFirstSentence(text: string): string {
  const t = text.trim();
  const i = t.indexOf('。');
  if (i === -1 || i >= t.length - 1) return '';
  const rest = t.slice(i + 1).trim();
  return rest ? firstSentence(rest) : '';
}

function pickSentenceWithKeyword(text: string, re: RegExp): string {
  for (const chunk of text.split('。')) {
    const s = chunk.trim();
    if (s && re.test(s)) return s + '。';
  }
  return '';
}

function stripDtrTokens(body: string): string {
  return body.replace(/\{\{[^}]+\}\}/g, '');
}

function domainSocialReceiveLoad(receiveWay: string): string {
  return (
    pickSentenceWithKeyword(receiveWay, /受け取りすぎ|深く受け取|疲れる|後回しにして|読み続けること/) ||
    afterFirstSentence(receiveWay) ||
    firstSentence(receiveWay)
  );
}

function domainSocialRecovery(convRhythm: string): string {
  return (
    pickSentenceWithKeyword(convRhythm, /言葉に|戻りやす|感じたこと|一つだけ/) ||
    afterFirstSentence(convRhythm) ||
    firstSentence(convRhythm)
  );
}

function domainCloseLoad(withdrawWay: string): string {
  return (
    pickSentenceWithKeyword(withdrawWay, /考え続けて疲れ|言葉にできないまま|疲れやすく/) ||
    pickSentenceWithKeyword(withdrawWay, /疲れ|考え続け|言葉にできない|距離を置|説明を/) ||
    afterFirstSentence(withdrawWay) ||
    firstSentence(withdrawWay)
  );
}

function domainJudgmentStrength(essenceBody: string): string {
  const stripped = stripDtrTokens(essenceBody);
  // Strip leading 【内部見出し】 individualization prefix block (format: 【...】\n<note>\n)
  const withoutPrefix = stripped.replace(/^【[^】]+】\n[^\n]*\n/, '').trim();
  const content = withoutPrefix || stripped;
  const blocks = content.split(/\n\n/).map((p) => p.trim()).filter(Boolean);
  const pick =
    blocks.find((p) => /集中し続け|集中できる|ひとつのこと/.test(p)) ??
    blocks[0] ??
    content;
  return firstSentence(pick);
}

function domainJudgmentLoad(essenceBody: string, workStuck: string): string {
  const stripped = stripDtrTokens(essenceBody);
  const stuck = stripDtrTokens(workStuck);
  return (
    pickSentenceWithKeyword(stripped, /自由が大きすぎ|口を出され|ほどけにくく/) ||
    pickSentenceWithKeyword(stripped, /削られ|集中|決め|迷い|負担|重く/) ||
    pickSentenceWithKeyword(stuck, /細切れ|区切り|切り替え|妥協|詰ま/) ||
    firstSentence(stuck)
  );
}

function domainJudgmentRecoveryCandidates(
  compositionBody: string | undefined,
  workHint: string,
): string[] {
  const comp = compositionBody ? stripDtrTokens(compositionBody) : '';
  const hint = stripDtrTokens(workHint);
  return [
    pickSentenceWithKeyword(comp, /ここまで|一度出す|決めておく|区切り|範囲を小さく/),
    pickSentenceWithKeyword(hint, /ための時間|区切り|ここまで|休み|静か|何もしない/),
    '確かめたい点を一つに絞り、今日決める範囲を小さくすると判断へ戻りやすくなります。',
  ];
}

function domainLifeRecoveryCandidates(workHint: string): string[] {
  const hint = stripDtrTokens(workHint);
  return [
    pickSentenceWithKeyword(hint, /何もしない|静か|深く向き合う|固定|区切り|ここまで/),
    pickSentenceWithKeyword(hint, /ための時間|休み/),
  ];
}

function domainRecoveryLoad(workStuck: string): string {
  const oneLine = workStuck.replace(/\s+/g, '');
  if (/細切れ|仕上げる前|妥協/.test(oneLine)) {
    return '細かく区切られた時間や切り替えが続くと、休める余白が減りやすいです。';
  }
  const actionableLoad =
    pickSentenceWithKeyword(workStuck, /切り替わり|休め|疲れ|余白が減|頭が/) ||
    afterFirstSentence(workStuck);
  if (actionableLoad && !/繰り返す場面/.test(actionableLoad)) {
    return actionableLoad;
  }
  return firstSentence(workStuck);
}

function domainRecoveryStrengthCandidates(workCond: string, workHint: string): string[] {
  return [
    firstSentence(workCond),
    pickSentenceWithKeyword(workHint, /手ごたえ|続く|整える/),
    '小さな手ごたえが見えると、少しずつ動きを戻しやすいです。',
  ];
}

function domainRecoveryRecoveryCandidates(
  workHint: string,
  essenceBody: string,
): string[] {
  const hint = stripDtrTokens(workHint);
  const essence = stripDtrTokens(essenceBody);
  return [
    ...domainLifeRecoveryCandidates(hint),
    pickSentenceWithKeyword(essence, /止め|確保|戻りやす|余白|切り替え/),
    '短い即答をいったん止め、見直す時間を先に確保すると戻りやすくなります。',
  ];
}

type DomainDisplaySlot = 'strength' | 'load' | 'recovery';

function domainSlotFallback(kind: DomainDisplaySlot): string {
  switch (kind) {
    case 'strength':
      return DTR_DISPLAY_FALLBACK_STRENGTH;
    case 'load':
      return DTR_DISPLAY_FALLBACK_LOAD;
    case 'recovery':
      return DTR_DISPLAY_FALLBACK_RECOVERY;
  }
}

function resolveDomainSlot(
  kind: DomainDisplaySlot,
  candidates: readonly string[],
  used: Set<string>,
  blockLifeMisplacement = false,
): string {
  return pickUniqueDisplaySentence(
    candidates,
    used,
    domainSlotFallback(kind),
    blockLifeMisplacement ? { blockLifeMisplacement: true } : undefined,
  );
}

/** Premium module 04: soften DRAFT phrasing in bridge 2nd paragraph (stem 3 copy). */
function premiumBridgeRecoveryHint(raw: string): string {
  if (raw.includes('DRAFT')) {
    return '戻し方としては、最初に「今日はここまで」と決めておき、完成前でも一度だけ途中の形を誰かに見せるところから始めると、負担が下がりやすいです。';
  }
  return raw;
}

/** Ten-views image mapping by stem index (shared SSOT: publicStemDisplay). */
const DTR_TYPE_IMAGE = STEM_LANE_TEN_VIEWS_IMAGE;

/** Birth date for First Record line — e.g. 1983.Feb.28 */
function formatBirthDateFirstRecordLine(iso: string): string {
  const t = iso.trim().slice(0, 10);
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(t);
  if (!m) return iso.trim() || '—';
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const;
  const monthIdx = parseInt(m[2], 10) - 1;
  if (monthIdx < 0 || monthIdx > 11) return iso.trim() || '—';
  return `${m[1]}.${months[monthIdx]}.${Number(m[3])}`;
}

type Props = {
  ownershipType: string;
  aiConsultIncluded: boolean;
  expiresAt: string | null;
  /** From resolveDisplayedDtrEnvelope — legacy notice hidden after v2 rebuild. */
  displayedEnvelopeReadMode?: DisplayedEnvelopeReadMode;
  /** Immutable paid body from dtr_report_snapshots (required; server gate ensures presence). */
  purchasedSnapshot: {
    envelope: DtrEnvelope;
    profile: { nickname: string; birthDate: string };
  };
  /** Typed semantic projection from frozen purchase input (share / manual / close). */
  premiumProjection?: PremiumPurchasedSemanticProjectionV1 | null;
  /** Dev-only (/dev/dtr-drawer-preview): inject consult UI without /api/room/core. */
  consultDevPreviewRoomData?: ConsultRoomPreviewRoomData;
  /** Server read-only wallet snapshot for saved-report info (display only). */
  consultWalletSnapshot?: ConsultWalletDisplaySnapshot | null;
  /** Dev-only: skip Clerk isLoaded gate for fixture rendering (/dev/dtr-drawer-preview). */
  [PREMIUM_DEV_FIXTURE_READY_PROP]?: boolean;
  /** Dev-only: open a hub panel on mount without a click (Clerk keyless-safe). */
  initialOpenPanel?: 'chapter-1' | 'summary' | 'consult';
};

function HeroIconCheck({ className }: { className?: string }) {
  return (
    <svg className={className} width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path d="M20 6L9 17l-5-5" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function HeroIconShield({ className }: { className?: string }) {
  return (
    <svg className={className} width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path
        d="M12 3l7 3v6c0 5-3.5 9-7 10-3.5-1-7-5-7-10V6l7-3z"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/* ─────────────────────────────────────────────────────────────────────────────
   Premium included-features band — under poster, before ownership meta.
   ───────────────────────────────────────────────────────────────────────────── */

/** Chapter bands + legacy intro TOC — from paidDtrProductCopy PAID_DTR_CHAPTERS. */
const REPORT_PARTS = PAID_DTR_REPORT_PARTS;

/** Intro panels 01 + 02 — between hero poster and drawer hub (no 03 TOC). */
/**
 * Opening value band. Panel 02 carries this reader's own four lines so the
 * report reads as personal before any chapter is opened — the chapter map
 * itself is already covered by the drawer rows below.
 */
function PremiumIntroValueBand({
  stemIdx,
  nickname,
  relationBody,
}: {
  stemIdx: number;
  nickname?: string;
  relationBody?: string;
}) {
  const viz = identityDesignVizForStem(stemIdx);
  const nick = nickname?.trim();
  const displayName = nick ? clampDisplayNick(stripTrailingHonorific(nick) || nick, 20) : 'あなた';
  const openingPoints: { key: string; label: string; text: string }[] = [
    { key: 'core', label: PAID_DTR_OPENING_POINT_LABELS_JA.core, text: viz.blueprint.core },
    { key: 'grow', label: PAID_DTR_OPENING_POINT_LABELS_JA.grow, text: viz.growth.grow },
    { key: 'break', label: PAID_DTR_OPENING_POINT_LABELS_JA.break, text: viz.growth.break },
    { key: 'restore', label: PAID_DTR_OPENING_POINT_LABELS_JA.restore, text: viz.growth.restore },
  ];
  // How the same tendency shows up in human distance — lifted from this reader's
  // own Chapter III body so the opening is not identity-only.
  const distanceLine = relationBody ? openingDistanceLine(relationBody) : '';
  if (distanceLine) {
    openingPoints.push({
      key: 'distance',
      label: PAID_DTR_OPENING_POINT_LABELS_JA.distance,
      text: distanceLine,
    });
  }

  return (
    <div
      className={styles.premiumIntroValueBand}
      aria-label={`${PAID_DTR_INTRO_PANEL_01.overlineJa}の説明`}
      data-m55-visual-subsystem="self"
    >
      <div className={styles.premiumIntroPanelSection}>
        <span className={styles.premiumIntroPanelStep} aria-hidden>
          {PAID_DTR_INTRO_PANEL_01.stepLabel}
        </span>
        <p className={styles.premiumIntroOverline}>{PAID_DTR_INTRO_PANEL_01.overlineJa}</p>
        <p className={styles.premiumIntroLead}>
          {PAID_DTR_INTRO_PANEL_01.leadLinesJa[0]}
          <br />
          {PAID_DTR_INTRO_PANEL_01.leadLinesJa[1]}
        </p>
        <p className={styles.premiumIntroBody}>{PAID_DTR_INTRO_PANEL_01.bodyJa}</p>
      </div>
      <div className={styles.premiumIntroPanelSection}>
        <span className={styles.premiumIntroPanelStep} aria-hidden>
          02
        </span>
        <p className={styles.premiumIntroSectionLabel}>
          {displayName}
          {PAID_DTR_OPENING_SUMMARY_HEADING_SUFFIX_JA}
        </p>
        <ul
          className={styles.premiumIntroPointList}
          aria-label={PAID_DTR_BENEFITS_HEADING}
          data-testid="m55-premium-opening-points"
        >
          {openingPoints.map((point) => (
            <li key={point.key} className={styles.premiumIntroPointItem}>
              <span className={styles.premiumIntroPointLabel}>
                <HeroIconCheck className={styles.benefitCheckIcon} />
                {point.label}
              </span>
              <p className={styles.premiumIntroPointText}>{point.text}</p>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

/**
 * Pull the distance/withdrawal block out of the Chapter III relation body.
 * Stems label it 【距離の取り方】 or 【引き方】; first sentence keeps the opening scannable.
 */
function openingDistanceLine(relationBody: string): string {
  const items = parseBlockItems(relationBody);
  const block =
    items.find((i) => i.header.includes('距離')) ?? items.find((i) => i.header.includes('引き方'));
  if (!block) return '';
  // Trailing 。 dropped so the line matches the other opening points.
  return firstSentence(block.content.trim()).replace(/。$/, '');
}

/** 各章の空気感を差別化する小モチーフ SVG */
function ReportPartMotif({ partId }: { partId: '1' | '2' | '3' | '4' }) {
  const base = { width: 40, height: 36, viewBox: '0 0 40 36', 'aria-hidden': true as const };
  if (partId === '1') {
    return (
      <svg {...base} className={styles.reportPartMotif}>
        <circle cx="20" cy="18" r="14.5" fill="none" stroke="currentColor" strokeWidth="0.8" opacity="0.55" />
        <circle cx="20" cy="18" r="8.5"  fill="none" stroke="currentColor" strokeWidth="0.7" strokeDasharray="2.5 2" opacity="0.4" />
        <circle cx="20" cy="18" r="2.5"  fill="currentColor" opacity="0.45" />
      </svg>
    );
  }
  if (partId === '2') {
    return (
      <svg {...base} className={styles.reportPartMotif}>
        <line x1="6"  y1="11" x2="34" y2="11" stroke="currentColor" strokeWidth="0.9" opacity="0.6" />
        <line x1="6"  y1="18" x2="34" y2="18" stroke="currentColor" strokeWidth="0.7" opacity="0.4" />
        <line x1="6"  y1="25" x2="34" y2="25" stroke="currentColor" strokeWidth="0.5" opacity="0.25" />
        <circle cx="13" cy="11" r="2" fill="currentColor" opacity="0.6" />
        <circle cx="27" cy="18" r="2" fill="currentColor" opacity="0.4" />
      </svg>
    );
  }
  if (partId === '3') {
    return (
      <svg {...base} className={`${styles.reportPartMotif} ${styles.reportPartMotifAmber}`}>
        <path d="M4 9 C 16 9, 16 15, 20 15 C 24 15, 24 9, 36 10" fill="none" stroke="currentColor" strokeWidth="1.25" strokeLinecap="round" opacity="0.7" />
        <path d="M4 27 C 16 27, 16 21, 20 21 C 24 21, 24 27, 36 26" fill="none" stroke="currentColor" strokeWidth="1.25" strokeLinecap="round" opacity="0.55" />
      </svg>
    );
  }
  return (
    <svg {...base} className={styles.reportPartMotif}>
      <path d="M10 24 A12 12 0 0 1 30 24" fill="none" stroke="currentColor" strokeWidth="1" strokeLinecap="round" opacity="0.6" />
      <path d="M14 28 A8 8 0 0 1 26 28"  fill="none" stroke="currentColor" strokeWidth="0.8" strokeLinecap="round" opacity="0.4" />
      <circle cx="20" cy="18" r="2" fill="currentColor" opacity="0.5" />
    </svg>
  );
}

function drawerSectionTitle(section: DtrSection): string {
  return drawerSectionDisplayTitleJa(section);
}

function sectionOpeningLede(body: string): string | null {
  const lede = body.split('\n\n').map((p) => p.trim()).find(Boolean);
  return lede ?? null;
}

function stripTrailingHonorific(raw: string): string {
  return raw.replace(/\s+/g, '').replace(/(さん|様)+$/u, '');
}

function chapter1SoftTone(text: string): string {
  return text
    .replaceAll('差分を証拠に積む', '小さな変化を丁寧に見る')
    .replaceAll('感受の解像度', '感じ取る細やかさ')
    .replaceAll('観測蓄積型', '深掘り集中型')
    .replaceAll('速報より蓄積', '急ぐより積み重ね')
    .replaceAll('長期記憶として保持', '長く覚えて活かす')
    .replaceAll('意思決定', '判断')
    .replaceAll('検証', '見直し')
    .replaceAll('観測', '見取り')
    .replaceAll('構成', '重なり')
    .replaceAll('処理', '受け止め');
}

function VisualRole({
  role,
  semanticRole,
  children,
  className,
}: {
  role:
    | 'thesis'
    | 'recognition'
    | 'primaryRecognition'
    | 'secondaryRecognition'
    | 'risk'
    | 'action'
    | 'takeaway'
    | 'visualSummary'
    | 'bridge';
  semanticRole?:
    | 'foundation'
    | 'current_paid_analysis'
    | 'personalized_insight'
    | 'recap'
    | 'action';
  children: ReactNode;
  className?: string;
}) {
  const roleClass =
    role === 'thesis'
      ? styles.roleThesis
      : role === 'recognition'
        ? styles.roleRecognition
        : role === 'primaryRecognition'
          ? styles.rolePrimaryRecognition
          : role === 'secondaryRecognition'
            ? styles.roleSecondaryRecognition
            : role === 'risk'
              ? styles.roleRisk
              : role === 'action'
                ? styles.roleAction
                : role === 'takeaway'
                  ? styles.roleTakeaway
                  : role === 'visualSummary'
                    ? styles.roleVisualSummary
                    : styles.roleBridge;
  const resolvedSemanticRole =
    semanticRole ??
    (role === 'primaryRecognition' || role === 'recognition'
      ? 'personalized_insight'
      : role === 'secondaryRecognition' || role === 'visualSummary' || role === 'bridge' || role === 'takeaway'
        ? 'recap'
        : role === 'action'
          ? 'action'
          : role === 'risk'
            ? 'current_paid_analysis'
            : undefined);
  return (
    <div
      className={className ? `${roleClass} ${className}` : roleClass}
      data-visual-role={role}
      data-m55-semantic-role={resolvedSemanticRole}
    >
      {children}
    </div>
  );
}

function GraphCaption({ id }: { id: PaidDtrChapterGraphCaptionId }) {
  return (
    <div className={styles.graphCaptionBlock} role="note">
      <span className={styles.graphCaptionLabel}>{PAID_DTR_CHAPTER_GRAPH_CAPTION_LEAD_JA}</span>
      <p className={styles.graphCaption}>{PAID_DTR_CHAPTER_GRAPH_CAPTIONS[id]}</p>
    </div>
  );
}

/** Drawer chapter band — canonical title primary; legacy title in aria only when distinct. */
function ReportPartBand({ partId }: { partId: PaidDtrReportPartId }) {
  const part = REPORT_PARTS.find((p) => p.partId === partId);
  const intro = PAID_DTR_CHAPTER_DRAWER_INTRO[partId];
  const roman = part?.roman ?? '';
  const legacyTitle = intro.legacyChapterTitleJa.trim();
  const a11yLabel =
    legacyTitle && legacyTitle !== intro.hubLabelJa
      ? `第${partId}章 ${intro.hubLabelJa}。${legacyTitle}`
      : `第${partId}章 ${intro.hubLabelJa}`;
  const bandClass = `${styles.reportPartBand} ${styles.reportPartBandChapterPlate}`;

  return (
    <div
      id={part?.anchor}
      data-part={partId}
      className={bandClass}
      aria-label={a11yLabel}
    >
      <img
        className={styles.reportPartBandArt}
        src={`/m55-art/self-${partId}.webp`}
        alt=""
        decoding="async"
      />
      <div className={styles.reportPartBandHeader}>
        <ReportPartMotif partId={partId} />
        <div className={styles.reportPartBandMeta}>
          <div className={styles.reportPartBandRow}>
            <span className={styles.reportPartBandNum} aria-hidden>
              {roman}
            </span>
            <span className={styles.reportPartBandTitle}>{intro.hubLabelJa}</span>
          </div>
          <p className={styles.reportPartBandSublabel}>{intro.hubSublabelJa}</p>
        </div>
      </div>
    </div>
  );
}

function ChapterConsultNextAction({
  partId,
  nickname,
  onOpenConsult,
}: {
  partId: PaidDtrReportPartId;
  nickname?: string;
  onOpenConsult: () => void;
}) {
  const copy = PAID_DTR_CHAPTER_BRIDGE_COPY[partId];
  const nick = nickname?.trim();
  const consultNick = nick ? clampDisplayNick(stripTrailingHonorific(nick) || nick, 20) : 'あなた';
  const tendencyLine = copy.tendencyJa.replace('{nickname}', consultNick);
  return (
    <VisualRole role="bridge">
    <div className={styles.chapterConsultAction} aria-label="この章を追加読み解きで深める入口">
      <p className={styles.chapterConsultReinforcement}>{tendencyLine}</p>
      <p className={styles.chapterConsultReinforcement}>{copy.lifeJa}</p>
      <p className={styles.chapterConsultReinforcement}>{copy.actionJa}</p>
      <p className={styles.chapterConsultQuestionLabel}>追加読み解きで深めるなら、この問い</p>
      <p className={styles.chapterConsultQuestion}>{copy.consultQuestionJa}</p>
      <button
        type="button"
        className={styles.chapterConsultButton}
        onClick={onOpenConsult}
      >
        {PAID_DTR_CHAPTER_CONSULT_CTA_LABEL_JA}
      </button>
      <p className={styles.chapterConsultTruthNote}>{PAID_DTR_CHAPTER_CONSULT_TRUTH_NOTE_JA}</p>
    </div>
    </VisualRole>
  );
}

/** Four-part depth ladder — personal reading map before drawer hub opens. */
function PersonalReadingDepthMap({
  nickname,
  openPanel,
  onSelectPart,
}: {
  nickname: string;
  openPanel: DrawerHubOpenPanel;
  onSelectPart: (panel: DrawerHubOpenPanel) => void;
}) {
  const displayName = nickname.trim() || 'あなた';
  const roman: Record<PaidDtrReportPartId, string> = { '1': 'Ⅰ', '2': 'Ⅱ', '3': 'Ⅲ', '4': 'Ⅳ' };
  const partIds: PaidDtrReportPartId[] = ['1', '2', '3', '4'];

  return (
    <nav
      className={styles.personalReadingDepthMap}
      aria-label={`${displayName}の読みの地図`}
      data-testid="m55-personal-reading-depth-map"
      data-m55-dtr-chapter-map="true"
      data-m55-visual-subsystem="self"
    >
      <p className={styles.personalReadingDepthOverline}>あなただけの4章</p>
      <p className={styles.personalReadingDepthLead}>
        {displayName}の出方を、4章の流れで読み返せます。
      </p>
      <ol className={styles.personalReadingDepthList}>
        {partIds.map((partId) => {
          const intro = PAID_DTR_CHAPTER_DRAWER_INTRO[partId];
          const panel = `chapter-${partId}` as DrawerHubPanelId;
          const isActive = openPanel === panel;
          return (
            <li key={partId}>
              <button
                type="button"
                className={`${styles.personalReadingDepthStep}${isActive ? ` ${styles.personalReadingDepthStepActive}` : ''}`}
                onClick={() => onSelectPart(isActive ? null : panel)}
                aria-expanded={isActive}
                aria-controls={`drawer-hub-body-${panel}`}
              >
                <img
                  className={styles.personalReadingDepthArt}
                  src={`/m55-art/self-${partId}.webp`}
                  alt=""
                  loading="lazy"
                  decoding="async"
                />
                <span className={styles.personalReadingDepthRoman} aria-hidden>
                  {roman[partId]}
                </span>
                <span className={styles.personalReadingDepthCopy}>
                  <span className={styles.personalReadingDepthLabel}>{intro.hubLabelJa}</span>
                  <span className={styles.personalReadingDepthSublabel}>{intro.hubSublabelJa}</span>
                </span>
                <ReportPartMotif partId={partId} />
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

/** Thematic front door into existing chapter panels. Display projection only. */
function QuestionFirstPaidRevealGuide({
  guide,
  openPanel,
  onSelectPanel,
}: {
  guide: PaidQuestionFirstGuideV1;
  openPanel: DrawerHubOpenPanel;
  onSelectPanel: (panel: DrawerHubOpenPanel) => void;
}) {
  return (
    <section
      className={styles.questionFirstGuide}
      aria-label={guide.titleJa}
      data-testid="m55-question-first-paid-reveal"
      data-m55-question-first-reveal={guide.reveal}
      data-m55-visual-subsystem="self"
    >
      <p className={styles.questionFirstOverline}>{guide.overlineJa}</p>
      <h2 className={styles.questionFirstTitle}>{guide.titleJa}</h2>
      <p className={styles.questionFirstLead}>{guide.leadJa}</p>
      {guide.revealNoteJa ? (
        <p className={styles.questionFirstReveal}>{guide.revealNoteJa}</p>
      ) : null}
      <ol className={styles.questionFirstList}>
        {guide.entries.map((entry) => {
          const isActive = openPanel === entry.panel;
          return (
            <li key={entry.id}>
              <button
                type="button"
                className={`${styles.questionFirstEntry}${isActive ? ` ${styles.questionFirstEntryActive}` : ''}`}
                onClick={() => onSelectPanel(entry.panel)}
                aria-current={isActive ? 'true' : undefined}
                aria-controls={`drawer-hub-body-${entry.panel}`}
              >
                <span className={styles.questionFirstHeading}>
                  <span className={styles.questionFirstTopic}>{entry.labelJa}</span>
                  <span className={styles.questionFirstDestination}>{entry.chapterLabelJa}</span>
                </span>
                <span className={styles.questionFirstSublabel}>{entry.sublabelJa}</span>
                {entry.personalizedFocusLinesJa.length > 0 ? (
                  <span className={styles.questionFirstFocusList}>
                    {entry.personalizedFocusLinesJa.map((line, index) => (
                      <span key={`${entry.id}-${index}`} className={styles.questionFirstFocusLine}>
                        {line}
                      </span>
                    ))}
                  </span>
                ) : null}
              </button>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

/* Display-only wrap units. publicTitle strings stay unchanged.
   Only natural compounds may break; katakana loanwords stay intact. */
const TRAIT_TITLE_WRAP_UNITS: Record<string, readonly string[]> = {
  グローバルリーダー: ['グローバル', 'リーダー'],
};

/* ─────────────────────────────────────────────────────────────────────────────
   A. Premium hero — two-column feel: left copy stack + right type image (absolute).
   v0-inspired: brand line, badge row, Blueprint h1, inset type card, dense meta grid.
   ───────────────────────────────────────────────────────────────────────────── */

const READER_ART_ROMAN = ['', 'I', 'II', 'III', 'IV'] as const;

function PremiumHero({
  stem,
  stemIdx,
  aiConsultIncluded,
  expiresAt,
  nickname,
  birthDate,
  relationBody,
  workBody,
  premiumProjection,
  openPanel,
  onSelectPanel,
  renderPanelBody,
  artPage = 0,
  reading = false,
  layersOpen,
  onLayersOpenChange,
}: {
  stem: TenStemDisplay;
  stemIdx: number;
  aiConsultIncluded: boolean;
  expiresAt: string | null;
  nickname: string;
  birthDate: string;
  relationBody?: string;
  workBody?: string;
  premiumProjection: PremiumPurchasedSemanticProjectionV1 | null;
  openPanel: DrawerHubOpenPanel;
  onSelectPanel: (panel: DrawerHubOpenPanel) => void;
  renderPanelBody: (panel: DrawerHubPanelId) => ReactNode;
  /** 0 = cover face; 1–4 = chapter-synced self art. */
  artPage?: 0 | 1 | 2 | 3 | 4;
  reading?: boolean;
  layersOpen: boolean;
  onLayersOpenChange: (open: boolean | ((prev: boolean) => boolean)) => void;
}) {
  const questionFirstGuide = useMemo(
    () => projectPaidQuestionFirstGuideV1(premiumProjection),
    [premiumProjection],
  );
  const typeImage = DTR_TYPE_IMAGE[stemIdx]?.replace('/ten-views/', '/ten-views/display/');
  const nick = nickname.trim();
  const blueprintName = nick || 'You';
  const traitTitleRef = useRef<HTMLParagraphElement | null>(null);
  const heroRef = useRef<HTMLElement | null>(null);
  const traitWrapUnits = TRAIT_TITLE_WRAP_UNITS[stem.publicTitle];
  const setLayersOpen = onLayersOpenChange;
  const [layerFocus, setLayerFocus] = useState<0 | 1 | 2>(0);
  const layerPicks = [
    {
      label: '暦に基づく土台',
      note: '生年月日から置く基調を、今の回答と分けて見ます。',
    },
    {
      label: '今の回答',
      note: '今の回答から、今表れている反応を見ます。',
    },
    {
      label: '重なりとずれ',
      // Common explanation only — not sample-specific individual judgment.
      note: '土台と今の回答が重なるところと、ずれやすいところを並べて見ます。',
    },
  ] as const;
  const workItems = workBody ? parseBlockItems(workBody) : [];
  const powerCondition = workItems.find((item) => item.header === '力が出る条件')?.content ?? '';
  const stuckCondition = workItems.find((item) => item.header === '詰まりやすい条件')?.content ?? '';

  useLayoutEffect(() => {
    const el = traitTitleRef.current;
    if (!el) return;
    const parent = el.parentElement;
    if (!parent) return;
    const continuity = Boolean(document.querySelector('[data-m55-continuity="true"]'));
    const mobile = window.matchMedia('(max-width: 820px)').matches;
    // Continuity cover: keep V4.1 nowrap size. Span the identity row before any wrap.
    if (continuity) {
      const layoutScale = () => {
        const rect = parent.getBoundingClientRect();
        return parent.clientWidth > 0 && rect.width > 0 ? rect.width / parent.clientWidth : 1;
      };
      const identity = parent.parentElement;
      const availableWidth = () => {
        const row = identity;
        const card = row?.querySelector<HTMLElement>('[class*="stemPrint"]');
        const gap = 16;
        if (!row || !card) return parent.clientWidth;
        const rowW = row.clientWidth;
        const cardW = card.getBoundingClientRect().width / layoutScale();
        return Math.max(48, Math.min(parent.clientWidth, rowW - cardW - gap));
      };
      const textWidth = () => {
        const range = document.createRange();
        range.selectNodeContents(el);
        const rects = [...range.getClientRects()].filter((r) => r.width && r.height);
        if (!rects.length) return el.scrollWidth;
        return (Math.max(...rects.map((r) => r.right)) - Math.min(...rects.map((r) => r.left))) / layoutScale();
      };
      const fitContinuity = () => {
        el.style.removeProperty('font-size');
        el.style.removeProperty('letter-spacing');
        if (mobile) el.style.letterSpacing = '0';
        el.style.whiteSpace = 'nowrap';
        el.style.textWrap = 'nowrap';
        el.style.display = 'block';
        el.style.flexWrap = 'nowrap';
        el.dataset.m55TraitFit = 'nowrap';
        const keepSpan = (el.textContent || '').replace(/\s/g, '').length >= 8;
        if (!keepSpan) identity?.removeAttribute('data-m55-trait-span');
        else identity?.setAttribute('data-m55-trait-span', 'true');
        for (const unit of el.querySelectorAll<HTMLElement>('[data-m55-trait-unit]')) {
          unit.style.whiteSpace = 'nowrap';
          unit.style.removeProperty('display');
          unit.style.removeProperty('flex-wrap');
          unit.style.removeProperty('overflow-wrap');
        }
        void el.offsetWidth;
        const columnW = availableWidth();
        if (columnW <= 0) return;
        if (textWidth() <= columnW + 0.5) return;
        identity?.setAttribute('data-m55-trait-span', 'true');
        void el.offsetWidth;
        const spanW = identity?.clientWidth || columnW;
        if (textWidth() <= spanW + 0.5) return;
        if (el.querySelector('[data-m55-trait-unit]')) {
          el.style.whiteSpace = 'normal';
          el.style.textWrap = 'wrap';
          el.style.display = 'flex';
          el.style.flexWrap = 'wrap';
          el.dataset.m55TraitFit = 'compound';
        }
      };
      let cancelled = false;
      let fitting = false;
      const run = () => {
        if (cancelled || fitting) return;
        fitting = true;
        try {
          fitContinuity();
        } finally {
          fitting = false;
        }
      };
      void document.fonts.ready.then(run);
      run();
      const retryA = window.setTimeout(run, 120);
      const retryB = window.setTimeout(run, 480);
      const retryC = window.setTimeout(run, 900);
      const retryD = window.setTimeout(run, 1500);
      const retryE = window.setTimeout(run, 2400);
      const ro = new ResizeObserver(run);
      ro.observe(parent);
      ro.observe(document.documentElement);
      const row = parent.parentElement;
      const card = row?.querySelector<HTMLElement>('[class*="stemPrint"]');
      if (card) ro.observe(card);
      const img = card?.querySelector('img');
      img?.addEventListener('load', run);
      window.addEventListener('resize', run);
      window.visualViewport?.addEventListener('resize', run);
      return () => {
        cancelled = true;
        window.clearTimeout(retryA);
        window.clearTimeout(retryB);
        window.clearTimeout(retryC);
        window.clearTimeout(retryD);
        window.clearTimeout(retryE);
        ro.disconnect();
        img?.removeEventListener('load', run);
        window.removeEventListener('resize', run);
        window.visualViewport?.removeEventListener('resize', run);
      };
    }

    const layoutScale = () => {
      const rect = parent.getBoundingClientRect();
      return parent.clientWidth > 0 && rect.width > 0 ? rect.width / parent.clientWidth : 1;
    };

    const textWidth = () => {
      const range = document.createRange();
      range.selectNodeContents(el);
      const rects = [...range.getClientRects()].filter((r) => r.width && r.height);
      if (!rects.length) return el.scrollWidth;
      return (Math.max(...rects.map((r) => r.right)) - Math.min(...rects.map((r) => r.left))) / layoutScale();
    };

    const unitsOverflow = (maxW: number) =>
      [...el.querySelectorAll<HTMLElement>('[data-m55-trait-unit]')].some(
        (unit) => unit.getBoundingClientRect().width / layoutScale() > maxW + 0.5,
      );

    const availableWidth = () => {
      const row = parent.parentElement;
      const card = row?.querySelector<HTMLElement>('[class*="stemPrint"]');
      const gap = 16;
      if (!row || !card) return parent.clientWidth;
      const rowW = row.clientWidth;
      const cardW = card.getBoundingClientRect().width / layoutScale();
      return Math.max(48, Math.min(parent.clientWidth, rowW - cardW - gap));
    };

    const fit = () => {
      const maxW = availableWidth();
      if (maxW <= 0) return;
      el.style.removeProperty('font-size');
      el.style.whiteSpace = 'nowrap';
      el.style.textWrap = 'nowrap';
      el.dataset.m55TraitFit = 'nowrap';
      const mobileGuess = window.matchMedia('(max-width: 820px)').matches;
      if (mobileGuess) el.style.letterSpacing = '0';
      else el.style.removeProperty('letter-spacing');
      for (const unit of el.querySelectorAll<HTMLElement>('[data-m55-trait-unit]')) {
        unit.style.removeProperty('white-space');
        unit.style.removeProperty('display');
        unit.style.removeProperty('flex-wrap');
        unit.style.removeProperty('overflow-wrap');
      }
      const computed = Number.parseFloat(getComputedStyle(el).fontSize) || 56;
      const nowrapFloor = mobileGuess ? 28 : 40;
      const wrapFloor = 24;
      let size = computed;
      el.style.fontSize = `${size}px`;
      while (size > nowrapFloor && textWidth() > maxW + 0.5) {
        size -= 0.5;
        el.style.fontSize = `${size}px`;
      }
      if (textWidth() > maxW + 0.5) {
        el.style.whiteSpace = 'normal';
        el.style.textWrap = 'wrap';
        el.dataset.m55TraitFit = 'wrap';
        if (mobileGuess) el.style.letterSpacing = '0';
        size = Math.min(computed, mobileGuess ? 44 : computed);
        el.style.fontSize = `${size}px`;
        const hasUnits = Boolean(el.querySelector('[data-m55-trait-unit]'));
        while (
          size > wrapFloor &&
          (unitsOverflow(maxW) || (!hasUnits && textWidth() > maxW + 0.5))
        ) {
          size -= 0.5;
          el.style.fontSize = `${size}px`;
        }
        for (const unit of el.querySelectorAll<HTMLElement>('[data-m55-trait-unit]')) {
          const unitW = unit.getBoundingClientRect().width / layoutScale();
          if (unitW > maxW + 0.5) {
            if (unit.style.whiteSpace !== 'normal') unit.style.whiteSpace = 'normal';
            if (unit.style.display !== 'inline-flex') unit.style.display = 'inline-flex';
            if (unit.style.flexWrap !== 'wrap') unit.style.flexWrap = 'wrap';
          } else if (unit.style.whiteSpace || unit.style.display || unit.style.flexWrap) {
            unit.style.removeProperty('white-space');
            unit.style.removeProperty('display');
            unit.style.removeProperty('flex-wrap');
            unit.style.removeProperty('overflow-wrap');
          }
        }
      } else {
        for (const unit of el.querySelectorAll<HTMLElement>('[data-m55-trait-unit]')) {
          if (unit.style.whiteSpace || unit.style.display || unit.style.flexWrap || unit.style.overflowWrap) {
            unit.style.removeProperty('white-space');
            unit.style.removeProperty('display');
            unit.style.removeProperty('flex-wrap');
            unit.style.removeProperty('overflow-wrap');
          }
        }
      }
    };

    let cancelled = false;
    let fitting = false;
    const run = () => {
      if (cancelled || fitting) return;
      fitting = true;
      try {
        fit();
      } finally {
        fitting = false;
      }
    };
    void document.fonts.ready.then(run);
    run();
    const ro = new ResizeObserver(run);
    ro.observe(parent);
    ro.observe(document.documentElement);
    window.addEventListener('resize', run);
    window.visualViewport?.addEventListener('resize', run);
    return () => {
      cancelled = true;
      ro.disconnect();
      window.removeEventListener('resize', run);
      window.visualViewport?.removeEventListener('resize', run);
    };
  }, [stem.publicTitle]);

  useEffect(() => {
    const el = heroRef.current;
    if (!el) return;
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const canPoint = window.matchMedia('(hover: hover), (pointer: coarse)').matches;
    if (calm || !canPoint) return;
    let visible = true;
    const io = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (!visible) delete el.dataset.m55LitOn;
    });
    io.observe(el);
    const onMove = (event: PointerEvent) => {
      if (!visible || document.hidden) return;
      const box = el.getBoundingClientRect();
      el.dataset.m55LitOn = 'true';
      el.style.setProperty('--mx', `${((event.clientX - box.left) / box.width) * 100}%`);
      el.style.setProperty('--my', `${((event.clientY - box.top) / box.height) * 100}%`);
    };
    const onLeave = () => {
      delete el.dataset.m55LitOn;
    };
    const onHide = () => {
      if (document.hidden) onLeave();
    };
    el.addEventListener('pointermove', onMove);
    el.addEventListener('pointerleave', onLeave);
    document.addEventListener('visibilitychange', onHide);
    return () => {
      io.disconnect();
      el.removeEventListener('pointermove', onMove);
      el.removeEventListener('pointerleave', onLeave);
      document.removeEventListener('visibilitychange', onHide);
      onLeave();
      el.style.removeProperty('--mx');
      el.style.removeProperty('--my');
    };
  }, []);

  const artSrc =
    artPage >= 1 && artPage <= 4 ? `/m55-art/self-${artPage}.webp` : '/m55-art/self-face.webp';
  const doorIntro =
    artPage >= 1 && artPage <= 4 ? PAID_DTR_CHAPTER_DRAWER_INTRO[String(artPage) as '1' | '2' | '3' | '4'] : null;
  const lightHandleRef = useRef<ReturnType<typeof attachReaderLightField> | null>(null);

  // Shared Reader light field on cover face only — not HOME DOM wiring; not body prose.
  useEffect(() => {
    const el = heroRef.current?.querySelector<HTMLElement>('[data-m55-reader-cover-light="true"]');
    if (!el) return;
    const handle = attachReaderLightField(el, {
      seed: 55 + stemIdx,
      gains: 0.78,
      preferSceneOptics: true,
    });
    handle.setPage(artPage);
    lightHandleRef.current = handle;
    return () => {
      handle.destroy();
      lightHandleRef.current = null;
    };
    // artPage synced via setPage below — attach once per stem.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- intentional attach boundary
  }, [stemIdx]);

  useEffect(() => {
    const el = heroRef.current?.querySelector<HTMLElement>('[data-m55-reader-cover-light="true"]');
    if (el) el.dataset.m55ReaderLightPage = String(artPage);
    lightHandleRef.current?.setPage(artPage);
  }, [artPage]);

  // Imperative unfold binding — survives cases where React onClick is dropped by overlay/host remount races.
  useEffect(() => {
    const root = heroRef.current;
    if (!root) return;
    const onUnfoldClick = (event: Event) => {
      const target = event.target;
      if (!(target instanceof Element)) return;
      if (!target.closest('[data-m55-layer-unfold="true"]')) return;
      event.preventDefault();
      onLayersOpenChange((open) => {
        if (!open) setLayerFocus(0);
        return !open;
      });
    };
    root.addEventListener('click', onUnfoldClick);
    return () => root.removeEventListener('click', onUnfoldClick);
  }, [onLayersOpenChange]);

  return (
    <header ref={heroRef} className={styles.premiumHero} aria-label="保存済みレポート">
      <div
        className={`${styles.heroFace}${layersOpen ? ` ${styles.heroFacePeeled}` : ''}`}
        data-m55-reader-cover-light="true"
        data-m55-art-page={String(artPage)}
        data-m55-reading={reading ? 'true' : 'false'}
        data-m55-reader-light-page={String(artPage)}
        data-m55-layers-open={layersOpen ? 'true' : 'false'}
      >
        <div
          className={styles.heroBackdrop}
          style={{ backgroundImage: `url(${artSrc})` }}
          aria-hidden="true"
        />
        <div className={styles.heroShade} aria-hidden="true" />
        <img className={styles.heroFaceBase} src={artSrc} alt="" />
        <svg className={styles.heroOrbit} viewBox="0 0 320 420" aria-hidden="true">
          <ellipse cx="168" cy="188" rx="118" ry="156" />
          <circle cx="78" cy="92" r="2.2" />
          <circle cx="246" cy="128" r="1.6" />
          <circle cx="214" cy="292" r="2" />
          <circle cx="102" cy="318" r="1.4" />
        </svg>
        <span className={styles.heroDust} aria-hidden="true" />
        {doorIntro ? (
          <div className={styles.heroDoor} aria-hidden="true" data-m55-reader-door="true">
            <div className={styles.heroDoorRoman}>{READER_ART_ROMAN[artPage]}</div>
            <div className={styles.heroDoorTitle}>{doorIntro.hubLabelJa}</div>
            <div className={styles.heroDoorSub}>{doorIntro.hubSublabelJa}</div>
          </div>
        ) : null}
        <div
          className={styles.heroPlanes}
          data-m55-layer-step={layersOpen ? String(layerFocus) : undefined}
          aria-hidden="true"
        >
          {/* V4.1 #planes .rig — 3D tilt + spread live on the inner rig, not a flat overlay. */}
          <div className={styles.heroPlanesRig}>
            <div
              className={`${styles.heroPlane} ${styles.heroPlaneBase}${layersOpen && layerFocus === 0 ? ` ${styles.heroPlaneOn}` : ''}`}
              style={{ ['--surface' as string]: 'url(/m55-art/motion/f-base.webp)' }}
            />
            <div
              className={`${styles.heroPlane} ${styles.heroPlaneVeil}${layersOpen && layerFocus === 1 ? ` ${styles.heroPlaneOn}` : ''}`}
              style={{ ['--surface' as string]: 'url(/m55-art/motion/f-veil.webp)' }}
            />
            <div
              className={`${styles.heroPlane} ${styles.heroPlaneWashi}${layersOpen && layerFocus === 2 ? ` ${styles.heroPlaneOn}` : ''}`}
              style={{ ['--surface' as string]: 'url(/m55-art/motion/f-washi.webp)' }}
            />
          </div>
        </div>
        <button
          type="button"
          className={styles.heroUnfold}
          aria-pressed={layersOpen}
          data-m55-layer-unfold="true"
        >
          {layersOpen ? '層をとじる' : '層をひらく'}
        </button>
      </div>
      {/* Sheet column wrapper: keeps cover + intro on the right when art is left-fixed. */}
      <div className={styles.heroSheet} data-m55-reader-sheet="true">
        {layersOpen ? (
          <div className={styles.heroLayerLegend} data-m55-layer-legend="true">
            <p className={styles.heroLayerKicker}>読み解きの仕組み</p>
            <h2 className={styles.heroLayerTitle}>重ねて、透かす。</h2>
            <div className={styles.heroLayerPicks} role="group" aria-label="層の見方">
              {layerPicks.map((pick, index) => (
                <button
                  key={pick.label}
                  type="button"
                  className={styles.heroLayerPick}
                  data-m55-layer-pick={String(index)}
                  aria-pressed={layerFocus === index}
                  onClick={() => setLayerFocus(index as 0 | 1 | 2)}
                >
                  <b>{`0${index + 1}`}</b>
                  <span>{pick.label}</span>
                </button>
              ))}
            </div>
            <p className={styles.heroLayerNote} aria-live="polite">
              {layerPicks[layerFocus].note}
            </p>
            <div className={styles.heroLayerActions}>
              <button
                type="button"
                className={styles.heroCoverCta}
                onClick={() => setLayersOpen(false)}
              >
                元のページに戻る
              </button>
              <button
                type="button"
                className={styles.heroCoverLink}
                onClick={() => onSelectPanel('chapter-1')}
              >
                第1章で読む
              </button>
            </div>
          </div>
        ) : null}
        {layersOpen ? null : (
        <div className={styles.heroPoster}>
          <div className={styles.heroPosterOverlay}>
            <div className={`${styles.heroPosterMain} ${styles.heroCoverSurface}`}>
              <h1 className={styles.heroCoverKicker}>M55 プレミアムレポート</h1>
              <div
                className={styles.heroIdentity}
                data-m55-trait-span={stem.publicTitle.replace(/\s/g, '').length >= 8 ? 'true' : undefined}
              >
                <div className={styles.heroIdentityCopy}>
                  <p className={styles.heroTypeCardLabel}>資質</p>
                  <p ref={traitTitleRef} className={styles.heroTypeCardType}>
                    {traitWrapUnits
                      ? traitWrapUnits.map((unit) => (
                          <span key={unit} className={styles.heroTypeCardTypeUnit} data-m55-trait-unit={unit}>
                            {unit}
                          </span>
                        ))
                      : stem.publicTitle}
                  </p>
                  <p className={styles.heroTypeCardEssence}>{stem.displayOneLine}</p>
                </div>
                {typeImage ? (
                  <figure className={styles.stemPrint}>
                    <img
                      src={typeImage}
                      width={470}
                      height={588}
                      alt={`${stem.publicTitle}の資質カード`}
                      decoding="async"
                    />
                  </figure>
                ) : null}
              </div>
              {powerCondition || stuckCondition ? (
                <div className={styles.heroConditionPair}>
                  {powerCondition ? (
                    <section>
                      <p className={styles.heroConditionKicker}>力が出る条件</p>
                      <p>
                        {coverConditionPhrases(firstSentence(powerCondition)).map((phrase) => (
                          <span key={phrase}>{phrase}</span>
                        ))}
                      </p>
                    </section>
                  ) : null}
                  {stuckCondition ? (
                    <section>
                      <p className={styles.heroConditionKicker}>詰まりやすい条件</p>
                      <p>
                        {coverConditionPhrases(firstSentence(stuckCondition)).map((phrase) => (
                          <span key={phrase}>{phrase}</span>
                        ))}
                      </p>
                    </section>
                  ) : null}
                </div>
              ) : null}
              <div className={styles.heroCoverActions}>
                <button
                  type="button"
                  className={styles.heroCoverCta}
                  onClick={() => onSelectPanel('chapter-1')}
                >
                  レポートを読む
                </button>
                <button
                  type="button"
                  className={styles.heroCoverLink}
                  aria-pressed={layersOpen}
                  onClick={() =>
                    setLayersOpen((open) => {
                      if (!open) setLayerFocus(0);
                      return !open;
                    })
                  }
                >
                  読み解きの仕組み
                </button>
              </div>
              <dl className={styles.heroCoverMeta} data-m55-cover-meta="true">
                <div>
                  <dt className={styles.heroFirstRecordLabel}>購入時プロフィール</dt>
                  <dd className={styles.heroFirstRecordDate}>{formatBirthDateFirstRecordLine(birthDate)}</dd>
                </div>
                <div>
                  <dt className={styles.heroBlueprintPrefix}>{LABEL_STATE_OWNED}</dt>
                  <dd>
                    <span className={styles.heroBlueprintTitle}>
                      <span className={styles.heroBlueprintName}>{blueprintName}</span>
                    </span>
                    <span>{PAID_DTR_READER_HERO_READ_BACK_PREFIX_JA}</span>
                  </dd>
                </div>
              </dl>
            </div>
          </div>
        </div>
        )}

        {layersOpen ? null : (
          <>
        <PremiumIntroValueBand stemIdx={stemIdx} nickname={nickname} relationBody={relationBody} />

        <QuestionFirstPaidRevealGuide
          guide={questionFirstGuide}
          openPanel={openPanel}
          onSelectPanel={onSelectPanel}
        />

        <PersonalReadingDepthMap
          nickname={nickname}
          openPanel={openPanel}
          onSelectPart={onSelectPanel}
        />

        <PremiumDrawerHub
          openPanel={openPanel}
          onSelectPanel={onSelectPanel}
          aiConsultIncluded={aiConsultIncluded}
          renderPanelBody={renderPanelBody}
        />
          </>
        )}
      </div>
    </header>
  );
}

function ReportFooterMetaCard({
  aiConsultIncluded,
  expiresAt,
  stemTitle,
  displayedEnvelopeReadMode,
  consultWalletSnapshot,
}: {
  aiConsultIncluded: boolean;
  expiresAt: string | null;
  stemTitle: string;
  displayedEnvelopeReadMode?: DisplayedEnvelopeReadMode;
  consultWalletSnapshot?: ConsultWalletDisplaySnapshot | null;
}) {
  const walletUsable =
    aiConsultIncluded && isConsultWalletDisplaySnapshotUsable(consultWalletSnapshot);
  const wallet = walletUsable ? consultWalletSnapshot : null;

  return (
    <section className={styles.reportMetaCard} aria-label="プレミアムレポートの情報" data-m55-semantic-role="metadata">
      <p className={styles.reportMetaHeading}>プレミアムレポートの情報</p>
      <p className={styles.reportMetaLead}>
        {aiConsultIncluded ? PAID_DTR_INTRO_CONSULT_NOTE.lineJa : 'このプレミアムレポートには、追加読み解きは付いていません。'}
      </p>
      {aiConsultIncluded && wallet ? (
        <>
          <p className={styles.reportMetaWalletAvailable}>
            {hasValidConsultWalletDenominator(wallet)
              ? formatConsultAvailableWithGrantedLine(
                  wallet.availableCount,
                  wallet.totalGrantedCount,
                )
              : formatConsultAvailableCountLine(wallet.availableCount)}
          </p>
          <p className={styles.reportMetaWalletUsed}>
            {formatConsultUsedCountLine(wallet.consumedCount)}
          </p>
        </>
      ) : aiConsultIncluded ? (
        <p className={styles.reportMetaNote}>{PAID_DTR_INTRO_CONSULT_NOTE.balanceFallbackJa}</p>
      ) : null}
      <div className={styles.reportMetaGrid} role="list">
        <p className={styles.reportMetaItem} role="listitem">
          <span className={styles.reportMetaItemLabel}>有効期限</span>
          <span className={styles.reportMetaItemValue}>{expiresAt ?? '無期限'}</span>
        </p>
        {aiConsultIncluded && !wallet ? (
          <p className={styles.reportMetaItem} role="listitem">
            <span className={styles.reportMetaItemLabel}>{PAID_DTR_INTRO_CONSULT_NOTE.metaLabelJa}</span>
            <span className={styles.reportMetaItemValue}>
              {PAID_DTR_INTRO_CONSULT_NOTE.metaIncludedValueJa}
            </span>
          </p>
        ) : null}
        <p className={styles.reportMetaItem} role="listitem">
          <span className={styles.reportMetaItemLabel}>傾向名</span>
          <span className={styles.reportMetaItemValue}>{stemTitle}</span>
        </p>
      </div>
      {shouldShowLegacySnapshotNotice(displayedEnvelopeReadMode) ? (
        <p className={styles.reportMetaNote}>{SAVED_SNAPSHOT_NOTICE_LEGACY_MODE}</p>
      ) : null}
    </section>
  );
}

/* ─────────────────────────────────────────────────────────────────────────────
   Structural divider — mirrors premium-report SectionDivider (label chip + rules).
   ───────────────────────────────────────────────────────────────────────────── */

function SectionDivider({ label, premium }: { label: string; premium?: boolean }) {
  return (
    <div
      className={styles.prSectionDivider}
      role="separator"
      aria-label={label}
    >
      <span className={styles.prDividerRule} aria-hidden />
      <span
        className={
          premium ? styles.prDividerChipPremium : styles.prDividerChip
        }
      >
        {label}
      </span>
      <span className={styles.prDividerRule} aria-hidden />
    </div>
  );
}

function PremiumModuleLead({
  n,
  tierJa,
  tierClass,
}: {
  n: number;
  tierJa: string;
  tierClass: string;
}) {
  const num = String(n).padStart(2, '0');
  return (
    <div className={styles.prModuleBadgeRow}>
      <span className={styles.prModuleBadgeMain}>
        <span className={styles.prModuleBadgeDot} aria-hidden />
        第{n}章
      </span>
      <span className={`${styles.prModuleBadgeTier} ${tierClass}`}>{tierJa}</span>
    </div>
  );
}

/* ─────────────────────────────────────────────────────────────────────────────
   B. Saved report narrative — wide articles + optional compact grid cards.
   Parent layout follows premium-report Layer 2 (overview + 3-col band).
   ───────────────────────────────────────────────────────────────────────────── */

/** Paragraphs that start with 【〜】 are rendered as a labelled block: heading + body. */
/** The lede is the body's first paragraph, so it carries the same single-newline sub-units. */
function SectionLede({ text }: { text: string }) {
  const units = parseReportBodyBlocks(text).flatMap((block) => block.units);
  if (units.length < 2) return <p className={styles.sectionLede}>{text}</p>;
  return (
    <div className={styles.sectionLedeUnits}>
      {units.map((unit, i) => (
        <p key={i} className={styles.sectionLede}>
          {unit}
        </p>
      ))}
    </div>
  );
}

function BodyParaUnits({ units, paraClass }: { units: string[]; paraClass: string }) {
  if (units.length === 1) return <p className={paraClass}>{units[0]}</p>;
  return (
    <div className={styles.bodyParaUnits}>
      {units.map((unit, i) => (
        <p key={i} className={paraClass}>
          {unit}
        </p>
      ))}
    </div>
  );
}

function BodyPara({
  para,
  compact,
}: {
  para: string;
  compact: boolean;
}) {
  const paraClass = compact ? styles.savedGridPara : styles.savedWidePara;
  const blocks = parseReportBodyBlocks(para);
  if (blocks.length === 0) return <p className={paraClass}>{para}</p>;
  return (
    <>
      {blocks.map((block, i) =>
        block.label != null ? (
          <div key={i} className={styles.sectionBlockGroup}>
            <p className={styles.sectionBlockLabel}>{block.label}</p>
            {block.units.length > 0 ? (
              <BodyParaUnits units={block.units} paraClass={paraClass} />
            ) : null}
          </div>
        ) : (
          <BodyParaUnits key={i} units={block.units} paraClass={paraClass} />
        ),
      )}
    </>
  );
}

function SectionBlock({
  section,
  density = 'comfortable',
}: {
  section: DtrSection;
  density?: 'comfortable' | 'compact';
}) {
  const compact = density === 'compact';
  return (
    <article
      className={compact ? styles.savedGridArticle : styles.savedWideArticle}
      aria-label={drawerSectionTitle(section)}
    >
      {compact ? (
        <h3 className={styles.savedGridTitle}>{drawerSectionTitle(section)}</h3>
      ) : (
        <h2 className={styles.savedWideTitle}>{drawerSectionTitle(section)}</h2>
      )}
      <div className={compact ? styles.savedGridBody : styles.savedWideBody}>
        {section.body.split('\n\n').map((para, i) => (
          <BodyPara key={i} para={para} compact={compact} />
        ))}
      </div>
    </article>
  );
}

/** Minimum paragraph count for snapshot body to be displayed preferentially over hardcoded fallback. */
const SNAPSHOT_BODY_MIN_PARAS = 2;
/** Single-paragraph hybrid/AI bodies still qualify when substantial (quality min ≈120 chars). */
const SNAPSHOT_BODY_MIN_CHARS = 120;

/** Parse snapshot section body into display paragraphs, preserving 【〜】 block format for BodyPara. */
function snapshotBodyParas(body: string): string[] {
  return normalizePaidReportPublicDisplayText(body)
    .split('\n\n')
    .map((p) => p.trim())
    .filter(Boolean);
}

/** True when a snapshot paragraph is a catalog 【header】 block, not an individualization prefix. */
function isCatalogBlockPara(para: string): boolean {
  const trimmed = para.trim();
  if (!trimmed.startsWith('【')) return false;
  return !/^【(このプレミアムレポートだけ|判断が安定しやすい条件)/.test(trimmed);
}

/** True when snapshot body has enough content to display preferentially over hardcoded fallback. */
function hasSnapshotBody(body: string): boolean {
  const trimmed = body.trim();
  if (!trimmed) return false;
  const paras = snapshotBodyParas(body);
  if (paras.length >= SNAPSHOT_BODY_MIN_PARAS) return true;
  return trimmed.length >= SNAPSHOT_BODY_MIN_CHARS;
}

function isHybridAiDisplayedSnapshot(mode?: DisplayedEnvelopeReadMode): boolean {
  return mode === 'stored_v2_hybrid_ai';
}

function hybridAiChapter3UsesPrimaryBody(body: string): boolean {
  return hasSnapshotBody(body) && hybridAiChapter3PrimaryEligible(body);
}

function hybridAiPrimarySectionBody(
  mode: DisplayedEnvelopeReadMode | undefined,
  body: string,
): boolean {
  return isHybridAiDisplayedSnapshot(mode) && hasSnapshotBody(body);
}

/** Extract individualization prefix blocks (【このプレミアムレポートだけ〜】) from a section body for separate display. */
function extractDobV2IndividualizationBlocks(body: string): string[] {
  return snapshotBodyParas(body).filter((p) => /^【このプレミアムレポートだけ/.test(p));
}

function clampTensionBias(n: number): number {
  if (Number.isNaN(n)) return 0;
  return Math.max(-1, Math.min(1, n));
}

/**
 * Describe the two tension markers in words. Derived from the same bias values
 * the markers use, so the prose cannot contradict the figure beside it.
 */
function tensionNarrativeJa(
  deepenBroaden: number,
  guardExpress: number,
): { leadJa: string; guardJa: string } {
  const leadJa =
    deepenBroaden > 0.1
      ? 'は、ひとつに絞り込むより、範囲を広げながら動くほど力が出やすい形です。'
      : deepenBroaden < -0.1
        ? 'は、急いで広げるより、ひとつのことを深めながら整えるほど力が出やすい形です。'
        : 'は、深めることと広げることを行き来しながら進めるほど力が出やすい形です。';
  const guardJa =
    guardExpress > 0.1
      ? 'そのぶん、外に出す機会が続かないと、内側に熱が溜まりやすくなります。'
      : guardExpress < -0.1
        ? 'そのぶん、整う前に出すことを求められると、自分のペースを失いやすくなります。'
        : 'そのぶん、守る側と出す側のどちらかに偏りすぎると、疲れが残りやすくなります。';
  return { leadJa, guardJa };
}

/** Paid-only: visual self-design figure for 「あなたという人物」 (body text unchanged). */
function IdentityDesignFigures({ stemIdx, nickname }: { stemIdx: number; nickname?: string }) {
  const viz = identityDesignVizForStem(stemIdx);
  const nick = nickname?.trim();
  const displayName = nick ? `${clampDisplayNick(stripTrailingHonorific(nick) || nick, 20)}さん` : 'あなた';
  const db = clampTensionBias(viz.tension.deepenBroaden);
  const ge = clampTensionBias(viz.tension.guardExpress);
  const tensionLines = tensionNarrativeJa(db, ge);

  return (
    <div className={styles.idDesignShell} aria-label="形をもう一段見る（本質を見つめ直す）">
      <p className={styles.idDesignOverline}>深読み · 形をもう一段見る</p>

      <div className={styles.idDesignBlock}>
        <h3 className={styles.idDesignBlockTitle}>どちらに動きやすいか</h3>
        <div className={styles.idDesignHintBlock}>
          <p className={styles.idDesignHint}>
            {displayName}
            {tensionLines.leadJa}
          </p>
          <p className={styles.idDesignHint}>{tensionLines.guardJa}</p>
        </div>
        <div className={styles.idTensionGrid}>
          <div className={styles.idTensionAxis}>
            <span className={styles.idTensionPole}>深める</span>
            <div className={styles.idTensionTrack}>
              <span className={styles.idTensionBar} aria-hidden />
              <span
                className={styles.idTensionMarkWrap}
                style={{ left: `${50 + db * 44}%` }}
              >
                <span
                  className={`${styles.idTensionMark} ${styles.idTensionMarkReveal}`}
                  style={{ animationDelay: '0.32s' }}
                  aria-hidden
                />
              </span>
            </div>
            <span className={styles.idTensionPole}>広げる</span>
          </div>
          <div className={styles.idTensionAxis}>
            <span className={styles.idTensionPole}>守る</span>
            <div className={styles.idTensionTrack}>
              <span className={styles.idTensionBar} aria-hidden />
              <span
                className={styles.idTensionMarkWrap}
                style={{ left: `${50 + ge * 44}%` }}
              >
                <span
                  className={`${styles.idTensionMark} ${styles.idTensionMarkReveal}`}
                  style={{ animationDelay: '0.42s' }}
                  aria-hidden
                />
              </span>
            </div>
            <span className={styles.idTensionPole}>出す</span>
          </div>
        </div>
      </div>

      <div className={styles.idDesignBlock}>
        <h3 className={styles.idDesignBlockTitle}>{displayName}の形を、もう一段見る</h3>
        <div className={styles.idGrowthFlow}>
          <div
            className={`${styles.idGrowthCard} ${styles.idGrowthReveal}`}
            style={{ animationDelay: '0.12s' }}
          >
            <span className={styles.idGrowthTag}>
              {PAID_DTR_IDENTITY_LAYER_LABELS_JA.natural}
            </span>
            <p className={styles.idGrowthText}>{viz.blueprint.natural}</p>
          </div>
          <div className={styles.idGrowthBetween} aria-hidden>
            <svg className={styles.idGrowthConnH} viewBox="0 0 64 12" preserveAspectRatio="none">
              <path className={styles.idGrowthPath} d="M2 6 L62 6" />
            </svg>
            <svg className={styles.idGrowthConnV} viewBox="0 0 12 64" preserveAspectRatio="none">
              <path className={styles.idGrowthPath} d="M6 2 L6 62" />
            </svg>
          </div>
          <div
            className={`${styles.idGrowthCard} ${styles.idGrowthReveal}`}
            style={{ animationDelay: '0.2s' }}
          >
            <span className={`${styles.idGrowthTag} ${styles.idGrowthTagMid}`}>
              {PAID_DTR_IDENTITY_LAYER_LABELS_JA.fragile}
            </span>
            <p className={styles.idGrowthText}>{viz.blueprint.fragile}</p>
          </div>
          <div className={styles.idGrowthBetween} aria-hidden>
            <svg className={styles.idGrowthConnH} viewBox="0 0 64 12" preserveAspectRatio="none">
              <path className={`${styles.idGrowthPath} ${styles.idGrowthPath2}`} d="M2 6 L62 6" />
            </svg>
            <svg className={styles.idGrowthConnV} viewBox="0 0 12 64" preserveAspectRatio="none">
              <path className={`${styles.idGrowthPath} ${styles.idGrowthPath2}`} d="M6 2 L6 62" />
            </svg>
          </div>
          <div
            className={`${styles.idGrowthCard} ${styles.idGrowthReveal}`}
            style={{ animationDelay: '0.28s' }}
          >
            <span className={`${styles.idGrowthTag} ${styles.idGrowthTagEnd}`}>
              {PAID_DTR_IDENTITY_LAYER_LABELS_JA.maximize}
            </span>
            <p className={styles.idGrowthText}>{viz.blueprint.maximize}</p>
          </div>
        </div>
      </div>
    </div>
  );
}

/** V4.1 figure.insight recovery — purchase axes only; hide when projection cues missing. */
function FoundationAnswerInsightFigure({
  align,
  diverge,
}: {
  align: InsightCompareCue;
  diverge: InsightCompareCue;
}) {
  const [focus, setFocus] = useState<'align' | 'diverge' | null>(null);
  const titleId = 'm55-foundation-answer-insight-title';
  const alignDescId = 'm55-foundation-answer-insight-align';
  const divergeDescId = 'm55-foundation-answer-insight-diverge';

  return (
    <figure
      className={styles.foundationAnswerInsight}
      aria-labelledby={titleId}
      data-m55-foundation-answer-insight="true"
      data-m55-insight-align-axis={align.axisId}
      data-m55-insight-diverge-axis={diverge.axisId}
      data-m55-insight-focus={focus ?? undefined}
    >
      <h3 className={styles.foundationAnswerInsightTitle} id={titleId}>
        <span data-m55-insight-title-side="align" data-on={focus === 'align' ? 'true' : undefined}>
          {align.labelJa}
        </span>
        <span>と</span>
        <span data-m55-insight-title-side="diverge" data-on={focus === 'diverge' ? 'true' : undefined}>
          {diverge.labelJa}
        </span>
        <span>、どこが違う？</span>
      </h3>
      <div className={styles.foundationAnswerInsightGrid} role="group" aria-label="暦の土台と今の回答を重ねる">
        <button
          type="button"
          className={`${styles.foundationAnswerInsightCol}${
            focus === 'align' ? ` ${styles.foundationAnswerInsightColOn}` : ''
          }`}
          aria-pressed={focus === 'align'}
          aria-describedby={alignDescId}
          data-m55-insight-side="align"
          onClick={() => setFocus((prev) => (prev === 'align' ? null : 'align'))}
        >
          <span className={`${styles.foundationAnswerInsightDisc} ${styles.foundationAnswerInsightDiscJoin}`} aria-hidden>
            <b />
          </span>
          <span className={styles.foundationAnswerInsightCopy}>
            <span className={styles.foundationAnswerInsightAxis}>{align.labelJa}</span>
            <strong id={alignDescId}>{align.relationJa}</strong>
          </span>
        </button>
        <button
          type="button"
          className={`${styles.foundationAnswerInsightCol}${
            focus === 'diverge' ? ` ${styles.foundationAnswerInsightColOn}` : ''
          }`}
          aria-pressed={focus === 'diverge'}
          aria-describedby={divergeDescId}
          data-m55-insight-side="diverge"
          onClick={() => setFocus((prev) => (prev === 'diverge' ? null : 'diverge'))}
        >
          <span className={`${styles.foundationAnswerInsightDisc} ${styles.foundationAnswerInsightDiscApart}`} aria-hidden>
            <b />
          </span>
          <span className={styles.foundationAnswerInsightCopy}>
            <span className={styles.foundationAnswerInsightAxis}>{diverge.labelJa}</span>
            <strong id={divergeDescId}>{diverge.relationJa}</strong>
          </span>
        </button>
      </div>
      <figcaption className={styles.foundationAnswerInsightCaption}>
        <span data-tone="foundation" data-on={focus ? 'true' : undefined}>
          暦に基づく土台
        </span>
        <span data-tone="answer" data-on={focus ? 'true' : undefined}>
          今の回答
        </span>
      </figcaption>
    </figure>
  );
}

function IdentityArticleWithBlueprint({
  section,
  stemIdx,
  nickname,
  premiumProjection = null,
  openingLedeShown = false,
  hybridAiPrimaryBody = false,
}: {
  section: DtrSection;
  stemIdx: number;
  nickname?: string;
  premiumProjection?: PremiumPurchasedSemanticProjectionV1 | null;
  openingLedeShown?: boolean;
  hybridAiPrimaryBody?: boolean;
}) {
  const paras = snapshotBodyParas(section.body);
  const useSnapshot = hasSnapshotBody(section.body);
  const nick = nickname?.trim();
  const displayName = nick ? clampDisplayNick(stripTrailingHonorific(nick) || nick, 20) : 'あなた';
  const hardcodedBodyParas = [
    `${displayName}さんは、ひとつのことにじっくり向き合うほど、力が出やすくなります。いろいろなことを一気に広げるより、同じことを少しずつ良くしていく中で、自分らしさがはっきりしていきます。`,
    'やりがいを感じやすいのは、「前より良くなった」と実感できるときです。完成した瞬間だけでなく、直しながら良くなっていく過程にも手応えがあります。',
    `${displayName}さん自身が納得できる形まで向き合えることが、いちばん大切です。雑に済ませたくない気持ちは、弱さではなく、納得できる形まで向き合おうとする力です。ただし、細かい割り込みが続いたり、急かされる流れが続くと、自分のペースを失いやすくなります。`,
  ];
  const displayBodyParas = useSnapshot ? paras : hardcodedBodyParas;
  const showSectionTitle = hybridAiPrimaryBody || !openingLedeShown;
  const inlineLede = (hybridAiPrimaryBody || openingLedeShown) ? null : (paras[0] ?? null);
  const insight = insightCompareFromProjection(premiumProjection);
  return (
    <article className={styles.savedWideArticle} aria-label={drawerSectionTitle(section)}>
      <VisualRole role="thesis">
        {showSectionTitle ? (
          <h2 className={styles.savedWideTitle}>{drawerSectionTitle(section)}</h2>
        ) : null}
        {inlineLede ? <SectionLede text={inlineLede} /> : null}
        {insight ? (
          <VisualRole role="visualSummary">
            <FoundationAnswerInsightFigure align={insight.align} diverge={insight.diverge} />
          </VisualRole>
        ) : null}
        {displayBodyParas.length > 0 ? (
          <div className={`${styles.savedWideBody} ${styles.dtrNarrativeBody}`}>
            {displayBodyParas.map((para, i) => (
              <BodyPara key={i} para={para} compact={false} />
            ))}
          </div>
        ) : null}
      </VisualRole>
      <p className={styles.chapterPilotGuideText}>{PAID_DTR_CHAPTER1_PILOT_GUIDE.beforeIdentityGraphJa}</p>
      <VisualRole role="visualSummary">
        <GraphCaption id="ch1-identity-design" />
        <IdentityDesignFigures stemIdx={stemIdx} nickname={nickname} />
      </VisualRole>
    </article>
  );
}

const STRUCTURE_AXIS_ORDER: readonly StructureAxisJa[] = [
  '思考',
  '推進',
  '感受',
  '精度',
  '安定',
] as const;

const V41_CHART_WASHI_RINGS: ReadonlyArray<{ d: string; fill: string }> = [
  { fill: '#1a4c5b', d: 'M423.6 220.0L421.8 241.2L418.6 262.2L407.0 280.8L399.4 299.9L389.7 318.0L377.6 334.5L363.0 348.8L350.8 365.3L335.4 378.9L317.0 388.0L298.9 397.1L280.1 405.0L260.0 408.3L239.7 407.4L220.0 411.0L200.0 410.0L180.1 407.7L160.3 403.6L138.3 403.4L119.4 394.2L100.0 385.1L82.7 372.4L65.2 359.4L56.8 338.6L46.3 320.3L40.2 300.0L35.1 280.1L37.0 258.9L31.8 239.8L31.6 220.0L31.9 200.2L35.1 180.7L34.2 159.6L41.3 140.5L50.2 122.0L60.4 104.1L71.7 86.5L88.5 74.0L105.0 61.7L121.0 48.5L139.4 39.0L159.0 32.2L178.5 24.9L198.7 17.6L220.0 19.0L241.0 20.2L261.6 24.3L281.5 30.8L297.8 45.3L315.4 54.7L330.5 68.0L345.0 81.1L356.5 97.1L374.0 108.1L385.7 124.3L398.3 140.6L407.9 159.0L420.4 177.4L421.7 198.8Z' },
  { fill: '#2f6d78', d: 'M366.1 220.0L365.2 235.3L365.4 250.9L358.4 265.0L354.5 279.9L347.1 293.4L338.7 306.2L325.4 314.9L315.8 326.4L302.9 334.1L290.1 341.4L276.4 346.7L264.3 356.3L249.9 360.6L235.3 365.4L220.0 369.2L203.9 372.7L188.3 369.2L172.8 365.3L157.8 359.7L144.6 350.6L134.0 338.4L123.2 327.5L112.9 316.5L105.9 302.9L98.1 290.4L90.1 277.9L82.9 264.5L80.7 249.6L75.4 235.2L74.1 220.0L74.8 204.7L79.8 190.2L80.7 174.7L87.7 161.1L94.2 147.4L102.5 134.6L108.4 119.5L120.4 109.4L131.3 97.9L144.1 88.5L157.6 79.9L174.0 78.6L189.2 75.0L204.8 75.0L220.0 77.2L234.5 82.3L249.0 83.5L263.0 87.5L276.6 92.9L290.6 97.7L305.6 102.2L318.6 110.5L329.9 121.1L342.2 131.2L351.0 144.4L356.8 159.1L360.6 174.3L366.3 188.9L365.8 204.7Z' },
  { fill: '#6d9c9b', d: 'M315.6 220.0L315.1 230.0L310.8 239.3L306.8 248.2L303.6 257.2L299.7 266.0L294.4 274.0L289.6 282.7L284.9 292.1L277.5 299.1L269.5 305.7L260.8 311.6L251.3 316.4L240.5 316.6L230.3 318.0L220.0 317.4L209.9 316.0L200.5 311.6L190.6 310.6L181.5 306.4L172.6 302.1L164.7 296.1L155.4 291.7L149.5 283.5L143.4 275.6L138.6 267.0L133.2 258.7L131.8 248.7L128.3 239.5L125.6 229.9L123.6 220.0L124.1 209.9L123.0 199.4L124.2 188.9L128.2 179.1L133.5 170.0L139.0 161.2L146.9 154.2L156.4 149.4L164.6 143.8L173.5 139.5L182.7 136.2L192.0 133.8L200.6 128.8L210.2 127.1L220.0 125.4L230.0 125.0L240.4 123.8L249.9 128.0L259.6 131.0L268.6 135.9L277.6 140.7L283.9 149.1L292.2 155.0L298.8 162.8L304.9 171.0L308.6 180.6L314.4 189.3L316.1 199.6L316.6 209.9Z' },
  { fill: '#dfe3cf', d: 'M261.9 220.0L263.0 224.5L262.1 228.9L262.2 233.7L261.2 238.3L259.6 242.9L256.4 246.4L254.0 250.6L250.2 253.6L246.3 256.1L241.9 258.0L238.1 260.7L233.6 261.7L229.1 262.9L224.6 263.8L220.0 264.6L215.4 263.6L210.9 262.7L206.5 261.6L202.5 259.4L198.9 256.6L195.1 254.2L191.4 251.8L188.4 248.4L185.0 245.4L181.6 242.2L178.5 238.5L177.0 234.0L174.6 229.6L173.9 224.8L173.9 220.0L175.5 215.3L176.0 210.6L178.5 206.5L180.8 202.5L183.4 198.9L185.2 194.7L188.6 191.7L191.3 188.2L194.5 184.9L197.9 181.8L202.3 180.3L206.4 178.1L210.8 176.8L215.4 176.3L220.0 176.6L224.6 176.0L229.2 176.6L233.7 177.9L238.3 179.0L242.9 180.4L246.9 183.0L250.2 186.4L253.8 189.5L256.2 193.7L257.8 198.2L258.9 202.7L260.7 206.8L260.7 211.4L261.4 215.6Z' },
] as const;

/** V4.1 map rim directions (center 220,220) — geometry only; radii from live axisRoles. */
const V41_CHART_RIM: ReadonlyArray<{ axis: StructureAxisJa; label: string; x: number; y: number; tx: number; ty: number }> = [
  { axis: '思考', label: '考える', x: 220, y: 108, tx: 220, ty: 81 },
  { axis: '推進', label: '進める', x: 279, y: 200.8, tx: 311.3, ty: 177.3 },
  { axis: '感受', label: '感じる', x: 314, y: 349.4, tx: 334, ty: 384.9 },
  { axis: '精度', label: '仕上げる', x: 126, y: 349.4, tx: 106, ty: 384.9 },
  { axis: '安定', label: '整える', x: 67.8, y: 170.6, tx: 35.5, ty: 145.1 },
] as const;


const V41_CHART_CX = 220;
const V41_CHART_CY = 220;

function structureRoleWeight(role: StructureAxisRole): number {
  if (role === 'core') return 1;
  if (role === 'strong') return 0.72;
  if (role === 'bridge') return 0.45;
  return 0.2;
}

function v41ChartPointForRole(
  rim: { x: number; y: number },
  role: StructureAxisRole,
): [number, number] {
  const w = structureRoleWeight(role);
  return [V41_CHART_CX + (rim.x - V41_CHART_CX) * w, V41_CHART_CY + (rim.y - V41_CHART_CY) * w];
}

/** Closed Catmull-Rom → cubic path (smooth gold curve, V4.1 feel). */
function v41SmoothClosedPath(pts: ReadonlyArray<readonly [number, number]>): string {
  const n = pts.length;
  if (n < 2) return '';
  let d = `M${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`;
  for (let i = 0; i < n; i += 1) {
    const p0 = pts[(i - 1 + n) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = pts[(i + 2) % n];
    const c1x = p1[0] + (p2[0] - p0[0]) / 6;
    const c1y = p1[1] + (p2[1] - p0[1]) / 6;
    const c2x = p2[0] - (p3[0] - p1[0]) / 6;
    const c2y = p2[1] - (p3[1] - p1[1]) / 6;
    d += `C${c1x.toFixed(1)} ${c1y.toFixed(1)} ${c2x.toFixed(1)} ${c2y.toFixed(1)} ${p2[0].toFixed(1)} ${p2[1].toFixed(1)}`;
  }
  return d;
}


// Display names for chart axis labels — plain language (V4.1 map text)
const STRUCTURE_AXIS_DISPLAY: Record<StructureAxisJa, string> = {
  思考: '考える',
  推進: '進める',
  感受: '感じる',
  精度: '仕上げる',
  安定: '整える',
};

/** 構成と傾向 — V4.1 washi-layer map + live axisRoles gold curve (no scores). */
function StructureInteractionMapFigures({ stemIdx }: { stemIdx: number }) {
  const viz = compositionStructureVizForStem(stemIdx);
  const [activeKey, setActiveKey] = useState<number | null>(null);
  const reactId = useId();
  const shadowId = `m55ChartSh${reactId.replace(/:/g, '')}`;

  const dataPts = V41_CHART_RIM.map((rim) =>
    v41ChartPointForRole(rim, viz.axisRoles[rim.axis]),
  );
  const goldPath = v41SmoothClosedPath(dataPts);

  const keyRows: { label: string; axes: StructureAxisJa[] }[] = [
    {
      label: '強く出やすい',
      axes: STRUCTURE_AXIS_ORDER.filter((a) => viz.axisRoles[a] === 'core' || viz.axisRoles[a] === 'strong'),
    },
    {
      label: '支えになる',
      axes: STRUCTURE_AXIS_ORDER.filter((a) => viz.axisRoles[a] === 'bridge'),
    },
    {
      label: '整えると開く',
      axes: STRUCTURE_AXIS_ORDER.filter((a) => viz.axisRoles[a] === 'quiet'),
    },
  ].filter((r) => r.axes.length > 0);

  const litAxes =
    activeKey != null && keyRows[activeKey]
      ? new Set(keyRows[activeKey].axes)
      : null;

  return (
    <div className={styles.idDesignShell} aria-label="傾向のバランス">
      <div className={styles.idDesignBlock}>
        <div className={styles.strMapFig} data-m55-chart-brand="deep" data-m55-chart-optics="v4.1-washi">
          <h3 className={styles.strMapChartTitle}>傾向のバランス</h3>
          <p className={styles.strMapChartLead}>下の項目を選ぶと、図の対応する点が光ります。</p>
          <p className={styles.strMapPattern}>
            <span className={styles.strMapPatternLabel}>{viz.patternLabel}</span>
          </p>

          <svg
            className={styles.strMapSvg}
            viewBox="0 0 440 440"
            role="img"
            aria-label={`傾向のバランス。${keyRows.map((r) => `${r.label}：${r.axes.map((a) => STRUCTURE_AXIS_DISPLAY[a]).join('・')}`).join('。')}`}
          >
            <defs>
              <filter id={shadowId} x="-20%" y="-20%" width="140%" height="140%">
                <feDropShadow dx="0" dy="5" stdDeviation="7" floodColor="#041221" floodOpacity="0.5" />
              </filter>
            </defs>
            {V41_CHART_WASHI_RINGS.map((ring) => (
              <path key={ring.fill} d={ring.d} fill={ring.fill} filter={`url(#${shadowId})`} />
            ))}
            <path d={goldPath} fill="none" stroke="#263c3d" strokeWidth={3.6} strokeOpacity={0.84} strokeLinejoin="round" />
            <path
              d={goldPath}
              fill="rgba(255,240,205,.14)"
              stroke="#f0d9aa"
              strokeWidth={1.8}
              className={styles.strMapGoldCurve}
            />
            {V41_CHART_RIM.map((rim, i) => {
              const [vx, vy] = dataPts[i];
              const focused = litAxes ? litAxes.has(rim.axis) : false;
              return (
                <g
                  key={rim.axis}
                  className={styles.strMapVertex}
                  data-m55-chart-axis={rim.axis}
                  data-m55-chart-lit={focused ? 'true' : litAxes ? 'dim' : 'idle'}
                >
                  <circle
                    cx={vx}
                    cy={vy}
                    r={12}
                    fill="none"
                    stroke={focused ? '#fff1bd' : '#f0d9aa'}
                    strokeOpacity={focused ? 1 : litAxes ? 0.22 : 0.6}
                    strokeWidth={focused ? 3 : 1}
                    className={styles.strMapVertexHalo}
                  />
                  <circle cx={vx} cy={vy} r={5.5} fill="#fff6e2" stroke="#354344" strokeWidth={1.6} />
                  <text
                    x={rim.tx}
                    y={rim.ty}
                    textAnchor="middle"
                    className={styles.strMapVertexLabel}
                    style={focused ? { fill: '#ffdb96' } : undefined}
                  >
                    {rim.label}
                  </text>
                </g>
              );
            })}
          </svg>

          <div className={styles.strMapKey} role="group" aria-label="傾向の読み取り">
            {keyRows.map((row, i) => {
              const pressed = activeKey === i;
              return (
                <button
                  key={row.label}
                  type="button"
                  className={styles.strMapKeyBtn}
                  aria-pressed={pressed}
                  data-m55-chart-key={String(i)}
                  onClick={() => setActiveKey((cur) => (cur === i ? null : i))}
                >
                  <span className={styles.strMapKeyAxes}>{row.axes.map((a) => STRUCTURE_AXIS_DISPLAY[a]).join('・')}</span>
                  {row.label}
                </button>
              );
            })}
          </div>

          <p className={styles.strMapLinksCaption}>{viz.patternCaption}</p>
          <p className={styles.strMapChartNote}>
            この図は、良い・悪いの点数ではありません。外側に近いほどふだん出やすく、中心に近いほど必要な場面でゆっくり出やすい傾向として見ます。
          </p>
        </div>

        <div className={styles.strMapCallouts}>
          <div className={`${styles.strMapCallout} ${styles.idBpReveal}`} style={{ animationDelay: '0.35s' }}>
            <span className={styles.strMapCalloutLabel}>力が出やすい流れ</span>
            <p className={styles.strMapCalloutText}>{viz.strengthEmergence}</p>
          </div>
          <div
            className={`${styles.strMapCallout} ${styles.strMapCalloutFlip} ${styles.idBpReveal}`}
            style={{ animationDelay: '0.42s' }}
          >
            <span className={styles.strMapCalloutLabel}>つまずきやすいところ</span>
            <p className={styles.strMapCalloutText}>{viz.flipRisk}</p>
          </div>
        </div>
      </div>
    </div>
  );
}

function CompositionArticleWithViz({
  section,
  stemIdx,
  hybridAiPrimaryBody = false,
}: {
  section: DtrSection;
  stemIdx: number;
  hybridAiPrimaryBody?: boolean;
}) {
  const paras = section.body.split('\n\n').filter((p) => p.trim());
  if (hybridAiPrimaryBody && hasSnapshotBody(section.body)) {
    return (
      <article className={styles.savedWideArticle} aria-label={drawerSectionTitle(section)}>
        <VisualRole role="thesis">
          <h3 className={styles.savedWideTitleSub}>{drawerSectionTitle(section)}</h3>
          {paras.length > 0 ? (
            <div className={`${styles.savedWideBody} ${styles.dtrNarrativeBody}`}>
              {paras.map((para, i) => (
                <BodyPara key={i} para={para} compact={false} />
              ))}
            </div>
          ) : null}
        </VisualRole>
        <VisualRole role="visualSummary">
          <GraphCaption id="ch1-structure-radar" />
          <StructureInteractionMapFigures stemIdx={stemIdx} />
        </VisualRole>
      </article>
    );
  }
  const [lede, ...rest] = paras;
  return (
    <article className={styles.savedWideArticle} aria-label={drawerSectionTitle(section)}>
      <VisualRole role="thesis">
        <h3 className={styles.savedWideTitleSub}>{drawerSectionTitle(section)}</h3>
        {lede ? <SectionLede text={lede} /> : null}
        {rest.length > 0 ? (
          <div className={`${styles.savedWideBody} ${styles.dtrNarrativeBody}`}>
            {rest.map((para, i) => (
              <BodyPara key={i} para={para} compact={false} />
            ))}
          </div>
        ) : null}
      </VisualRole>
      <VisualRole role="visualSummary">
        <GraphCaption id="ch1-structure-radar" />
        <StructureInteractionMapFigures stemIdx={stemIdx} />
      </VisualRole>
    </article>
  );
}

/** 本質と安定 — 4領域パネル（数値なし） */
function StabilityConditionsPanelFigures({ stemIdx }: { stemIdx: number }) {
  const viz = essenceStabilityVizForStem(stemIdx);
  const cells: { key: string; label: string; text: string; mod: string }[] = [
    { key: 'st', label: '安定する条件', text: viz.stabilize, mod: styles.stabCellCalm },
    { key: 'mx', label: '力が出やすい条件', text: viz.maximize, mod: styles.stabCellGrow },
    { key: 'cl', label: '崩れやすい条件', text: viz.collapse, mod: styles.stabCellRisk },
    { key: 'gd', label: '守る条件', text: viz.guard, mod: styles.stabCellGuard },
  ];

  return (
    <div className={styles.idDesignShell} aria-label="安定条件パネル（本質を見つめ直す）">
      <p className={styles.idDesignOverline}>深読み · 安定条件</p>
      <div className={styles.idDesignBlock}>
        <h3 className={styles.idDesignBlockTitle}>安定しやすい4つの条件</h3>
        <p className={styles.idDesignHint}>
          集中しやすい環境と、人との関わり方をひとつずつ見ています。
        </p>
        <div className={styles.stabGrid}>
          {cells.map((c, i) => (
            <div
              key={c.key}
              className={`${styles.stabCell} ${c.mod} ${styles.idBpReveal}`}
              data-visual-role={c.key === 'cl' ? 'risk' : c.key === 'gd' ? 'action' : 'recognition'}
              style={{ animationDelay: `${0.04 + i * 0.06}s` }}
            >
              <span className={styles.stabCellLabel}>{c.label}</span>
              <p className={styles.stabCellText}>{c.text}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function EssenceArticleWithViz({
  section,
  stemIdx,
  nickname,
  openingLedeShown = false,
  hybridAiPrimaryBody = false,
}: {
  section: DtrSection;
  stemIdx: number;
  nickname?: string;
  openingLedeShown?: boolean;
  hybridAiPrimaryBody?: boolean;
}) {
  const paras = snapshotBodyParas(section.body);
  const useSnapshot = hasSnapshotBody(section.body);
  const nick = nickname?.trim();
  const displayName = nick ? clampDisplayNick(stripTrailingHonorific(nick) || nick, 20) : 'あなた';
  const hardcodedBodyParas = [
    `${displayName}さんは、確認が足りないまま進むより、根拠が見えてから動くほうが力を使いやすい形です。`,
    '急かされて同時に抱えるほど、確認が長くなり、仕事が前に進みにくくなります。',
    'この章では、進みやすい条件と、後回しにすると楽になる作業の分かれ方を見ます。',
  ];
  const displayBodyParas = useSnapshot ? paras : hardcodedBodyParas;
  const inlineLede = (hybridAiPrimaryBody || !useSnapshot || openingLedeShown) ? null : (paras[0] ?? null);
  return (
    <article className={styles.savedWideArticle} aria-label={drawerSectionTitle(section)}>
      <VisualRole role="thesis">
        <h3 className={styles.savedWideTitleSub}>{drawerSectionTitle(section)}</h3>
        {inlineLede ? <SectionLede text={inlineLede} /> : null}
        {displayBodyParas.length > 0 ? (
          <div className={`${styles.savedWideBody} ${styles.dtrNarrativeBody}`}>
            {displayBodyParas.map((para, i) => (
              <BodyPara key={i} para={para} compact={false} />
            ))}
          </div>
        ) : null}
      </VisualRole>
      <p className={styles.chapterPilotGuideText}>
        この図では、{displayName}さんがどんな条件で進みやすく、どんな流れで止まりやすいかを見ます。
      </p>
      <VisualRole role="primaryRecognition">
        <GraphCaption id="ch2-stability-panel" />
        <StabilityConditionsPanelFigures stemIdx={stemIdx} />
      </VisualRole>
    </article>
  );
}

function commFlowShortLabel(header: string): string {
  if (header.includes('受け取り')) return '受け取り';
  if (header === '伝え方' || header.includes('渡し')) return '渡し';
  if (header === '距離の取り方' || header.includes('引き')) return '引き';
  if (header.includes('会話') || header.includes('リズム')) return 'リズム';
  return header.slice(0, 3);
}

function clampDisplayNick(raw: string, _max: number): string {
  return raw.trim();
}

/** 自分の出やすい面 — 出やすさの鍵 + 合流線（本文は親でそのまま表示） */
function StrengthsLiftFigures({ body, nickname }: { body: string; nickname?: string }) {
  const items = parseBlockItems(body).slice(0, 3);
  if (items.length === 0) return null;

  const nick = nickname?.trim();
  const displayNick = nick ? clampDisplayNick(stripTrailingHonorific(nick) || nick, 20) : null;
  const merge3Caption = displayNick
    ? `この三つが重なると、仕事や日常の中で、${displayNick}さんの力が伝わりやすくなります。`
    : 'この三つが重なると、仕事や日常の中で、見えている力が伝わりやすくなります。';

  return (
    <div className={`${styles.idDesignShell} ${styles.gridInsertShell}`} aria-label="出方の可視化">
      <p className={styles.idDesignOverline}>深読み · 出やすさの鍵</p>
      <div className={styles.idDesignBlock}>
        <h3 className={`${styles.idDesignBlockTitle} ${styles.gridInsertBlockTitle}`}>
          人に届きやすい力
        </h3>
        <div className={styles.liftStack}>
          {items.map((it, i) => (
            <div
              key={it.header}
              className={`${styles.liftCard} ${styles.idBpReveal}`}
              style={{ animationDelay: `${0.04 + i * 0.07}s` }}
            >
              <div className={styles.liftCardTop}>
                <span className={styles.liftIndex}>{String(i + 1).padStart(2, '0')}</span>
                <span className={styles.liftName}>{it.header}</span>
              </div>
              <p className={styles.liftLead}>{firstSentence(it.content)}</p>
            </div>
          ))}
        </div>
        {items.length >= 2 ? (
          <>
            <svg className={styles.liftMergeSvg} viewBox="0 0 120 40" aria-hidden focusable="false">
              {items.length >= 3 ? (
                <>
                  <path
                    pathLength={100}
                    d="M 18 6 L 60 32"
                    className={styles.liftMergePath}
                    style={{ animationDelay: '0.26s' }}
                  />
                  <path
                    pathLength={100}
                    d="M 60 6 L 60 32"
                    className={styles.liftMergePath}
                    style={{ animationDelay: '0.33s' }}
                  />
                  <path
                    pathLength={100}
                    d="M 102 6 L 60 32"
                    className={styles.liftMergePath}
                    style={{ animationDelay: '0.4s' }}
                  />
                </>
              ) : (
                <>
                  <path
                    pathLength={100}
                    d="M 32 6 L 60 30"
                    className={styles.liftMergePath}
                    style={{ animationDelay: '0.28s' }}
                  />
                  <path
                    pathLength={100}
                    d="M 88 6 L 60 30"
                    className={styles.liftMergePath}
                    style={{ animationDelay: '0.36s' }}
                  />
                </>
              )}
            </svg>
            <p className={styles.liftMergeCaption}>
              {items.length >= 3
                ? merge3Caption
                : '複数の傾向が重なると、仕事や日常の中で力として出やすくなります。'}
            </p>
          </>
        ) : null}
      </div>
    </div>
  );
}

/** 無理が出やすいところ — warning カード列（認識用。本文の【】ブロックはここでは繰り返さない） */
function FrictionWarningFigures({ body }: { body: string }) {
  const items = parseBlockItems(body);
  if (items.length === 0) return null;

  return (
    <div className={`${styles.idDesignShell} ${styles.gridInsertShell}`} aria-label="注意の可視化">
      <p className={styles.idDesignOverline}>深読み · つまずき方をひとつずつ見る</p>
      <div className={styles.idDesignBlock}>
        <h3 className={`${styles.idDesignBlockTitle} ${styles.gridInsertBlockTitle}`}>
          つまずきやすい場面
        </h3>
        <p className={styles.gridInsertHint}>
          名前だけ先に見て、本文と同じ説明はここでは繰り返しません。
        </p>
        <div className={styles.warnList}>
          {items.map((it, i) => (
            <div
              key={it.header}
              className={`${styles.warnCard} ${styles.idBpReveal}`}
              style={{ animationDelay: `${0.05 + i * 0.07}s` }}
            >
              <span className={styles.warnStripe} aria-hidden />
              <div className={styles.warnInner}>
                <span className={styles.warnTitle}>{it.header}</span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/** コミュニケーションの形 — 縦のフロー（グリッド幅でも破綻しにくい） */
function CommFlowFigures({ body }: { body: string }) {
  const items = parseBlockItems(body);
  if (items.length === 0) return null;

  return (
    <div className={`${styles.idDesignShell} ${styles.gridInsertShell}`} aria-label="対話の流れ">
      <p className={styles.idDesignOverline}>深読み · 受け取り方と伝え方</p>
      <div className={styles.idDesignBlock}>
        <h3 className={`${styles.idDesignBlockTitle} ${styles.gridInsertBlockTitle}`}>
          やりとりで起きやすい流れ
        </h3>
        <div className={styles.commFlowCol}>
          {items.map((it, i) => (
            <div key={it.header} className={styles.commFlowStep}>
              <div
                className={`${styles.commNode} ${styles.idBpReveal}`}
                style={{ animationDelay: `${0.04 + i * 0.07}s` }}
              >
                <span className={styles.commTag}>{commFlowShortLabel(it.header)}</span>
                <span className={styles.commHead}>{it.header}</span>
                <p className={styles.commLead}>{firstSentence(it.content)}</p>
              </div>
              {i < items.length - 1 ? (
                <div className={styles.commBetweenV} aria-hidden>
                  <svg className={styles.commBetweenSvg} viewBox="0 0 16 40" preserveAspectRatio="none">
                    <path
                      pathLength={100}
                      d="M8 4 L8 36"
                      className={styles.commPath}
                      style={{ animationDelay: `${0.1 + i * 0.08}s` }}
                    />
                  </svg>
                </div>
              ) : null}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function HybridAiRelationshipNarrativeArticle({ section }: { section: DtrSection }) {
  const paras = snapshotBodyParas(section.body);
  return (
    <article className={styles.savedWideArticle} aria-label={drawerSectionTitle(section)}>
      <h3 className={styles.savedWideTitleSub}>{drawerSectionTitle(section)}</h3>
      {paras.length > 0 ? (
        <div className={`${styles.savedWideBody} ${styles.dtrNarrativeBody}`}>
          {paras.map((para, i) => (
            <BodyPara key={i} para={para} compact={false} />
          ))}
        </div>
      ) : null}
    </article>
  );
}

function GridArticleStrengthsViz({
  section,
  nickname,
  hybridAiPrimaryBody = false,
}: {
  section: DtrSection;
  nickname?: string;
  hybridAiPrimaryBody?: boolean;
}) {
  if (hybridAiPrimaryBody && hasSnapshotBody(section.body)) {
    const paras = snapshotBodyParas(section.body);
    return (
      <article className={styles.savedGridArticle} aria-label={drawerSectionTitle(section)}>
        <h3 className={styles.savedGridTitle}>{drawerSectionTitle(section)}</h3>
        {paras.length > 0 ? (
          <div className={`${styles.savedGridBody} ${styles.dtrNarrativeBody}`}>
            {paras.map((para, i) => (
              <BodyPara key={i} para={para} compact={false} />
            ))}
          </div>
        ) : null}
      </article>
    );
  }

  const strengthItems = parseBlockItems(section.body);
  const remainingItems = strengthItems.slice(3);

  return (
    <VisualRole role="secondaryRecognition">
    <article className={styles.savedGridArticle} aria-label={drawerSectionTitle(section)}>
      <h3 className={styles.savedGridTitle}>{drawerSectionTitle(section)}</h3>
      <GraphCaption id="ch2-strengths-lift" />
      <StrengthsLiftFigures body={section.body} nickname={nickname} />
      {remainingItems.length > 0 ? (
        <div className={`${styles.savedGridBody} ${styles.dtrNarrativeBody}`}>
          {remainingItems.map((it) => (
            <p key={it.header} className={styles.savedGridPara}>
              {it.header} {firstSentence(it.content)}
            </p>
          ))}
        </div>
      ) : null}
    </article>
    </VisualRole>
  );
}

function GridArticleFrictionViz({
  section,
  nickname,
  openingLedeShown = false,
}: {
  section: DtrSection;
  nickname?: string;
  openingLedeShown?: boolean;
}) {
  const paras = snapshotBodyParas(section.body);
  const useSnapshot = hasSnapshotBody(section.body);
  const nick = nickname?.trim();
  const displayName = nick ? clampDisplayNick(stripTrailingHonorific(nick) || nick, 20) : 'あなた';
  const hardcodedBodyParas = [
    `${displayName}さんは、大切な人との関係ほど、雑に済ませず丁寧に向き合おうとします。相手の言葉や表情、少しの変化にも気づきやすく、関係を大事にしようとする力があります。`,
    'ただし、近い人とのやりとりでは、分かってほしい気持ちが強くなるほど、言葉を選びすぎたり、逆に強く出てしまうことがあります。相手の反応を気にしすぎると、自分の中で抱え込みやすくなります。',
    '近い人との場面では、相手を変えようとする前に、いまの距離と言葉だけを見ます。',
  ];
  const displayBodyParas = (useSnapshot ? paras : hardcodedBodyParas).filter(
    (para) => !isCatalogBlockPara(para),
  );
  const inlineLede = (!useSnapshot && !openingLedeShown) ? (paras[0] ?? null) : null;
  return (
    <article className={styles.savedGridArticle} aria-label={drawerSectionTitle(section)}>
      <h3 className={styles.savedGridTitle}>{drawerSectionTitle(section)}</h3>
      {inlineLede ? <SectionLede text={inlineLede} /> : null}
      {displayBodyParas.length > 0 ? (
        <div className={`${styles.savedGridBody} ${styles.dtrNarrativeBody}`}>
          {displayBodyParas.map((para, i) => (
            <BodyPara key={i} para={para} compact={false} />
          ))}
        </div>
      ) : null}
      <p className={styles.chapterPilotGuideText}>
        近い人との場面では、無理の出方を先に名前で見てから、やりとりの流れへ進みます。
      </p>
      <VisualRole role="risk">
        <GraphCaption id="ch3-friction-warning" />
        <FrictionWarningFigures body={section.body} />
      </VisualRole>
    </article>
  );
}

function GridArticleCommViz({ section }: { section: DtrSection }) {
  return (
    <article className={styles.savedGridArticle} aria-label={drawerSectionTitle(section)}>
      <h3 className={styles.savedGridTitle}>{drawerSectionTitle(section)}</h3>
      <VisualRole role="recognition">
        <GraphCaption id="ch3-comm-flow" />
        <CommFlowFigures body={section.body} />
      </VisualRole>
    </article>
  );
}

/* ─────────────────────────────────────────────────────────────────────────────
   C. Deep Analysis — paid-only modules.
   Each module is a native M55 section: overline + serif title + coreSurface.
   Not a "report insert box" — same family as /core sections, elevated tint.
   ───────────────────────────────────────────────────────────────────────────── */

/* ─────────────────────────────────────────────────────────────────────────────
   Accordion shell — shared wrapper for all paid deep-read modules.
   Each module function now returns pure content; PaidModuleShell owns the
   section chrome, header, open/close state, and smooth grid transition.
   ───────────────────────────────────────────────────────────────────────────── */

function PaidModuleShell({
  n,
  tierJa,
  tierClass,
  overline,
  title,
  ariaLabel,
  summary,
  defaultOpen,
  inDrawer,
  density,
  children,
}: {
  n: number;
  tierJa: string;
  tierClass: string;
  overline: string;
  title: string;
  ariaLabel: string;
  summary: string;
  defaultOpen: boolean;
  inDrawer?: boolean;
  density?: 'secondary';
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const bodyId = `pm-body-${n}`;

  function toggle() {
    setOpen((o) => !o);
  }
  function handleKey(e: React.KeyboardEvent) {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      toggle();
    }
  }

  return (
    <section
      className={`${styles.module} ${styles.modulePaid} ${styles.prModuleShell}${inDrawer ? ` ${styles.pmInDrawer}` : ''}${density === 'secondary' ? ` ${styles.pmSecondary}` : ''}`}
      aria-label={ariaLabel}
    >
      {/* Accordion trigger — the whole header area is interactive */}
      <div
        role="button"
        tabIndex={0}
        className={styles.pmAccordionTrigger}
        onClick={toggle}
        onKeyDown={handleKey}
        aria-expanded={open}
        aria-controls={bodyId}
      >
        <PremiumModuleLead n={n} tierJa={tierJa} tierClass={tierClass} />
        {overline !== title ? <span className={styles.moduleOverline}>{overline}</span> : null}
        <div className={styles.pmTitleRow}>
          <h3 className={styles.moduleTitle}>{title}</h3>
          <svg
            viewBox="0 0 16 16"
            fill="none"
            aria-hidden="true"
            focusable="false"
            className={`${styles.pmChevron}${open ? ` ${styles.pmChevronOpen}` : ''}`}
          >
            <path
              d="M4 6 L8 10 L12 6"
              stroke="currentColor"
              strokeWidth="1.4"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </div>
        {!open && (
          <>
            <p className={styles.pmSummary}>{summary}</p>
            <span className={styles.pmExpandChip} aria-hidden="true">開いて読む</span>
          </>
        )}
      </div>

      {/* Animated body — grid-template-rows 0fr → 1fr */}
      <div
        id={bodyId}
        className={`${styles.pmBody}${open ? ` ${styles.pmBodyOpen}` : ''}`}
      >
        <div className={styles.pmBodyInner}>{children}</div>
      </div>
    </section>
  );
}

function FiveAxisModule({ stemIdx }: { stemIdx: number }) {
  const data = AXIS_DATA[stemIdx] ?? AXIS_DATA[0]!;
  const summary = axisVizSummaryDisplay(data.balance);

  const summaryRows: { key: string; label: string; val: string }[] = [
    { key: 'primary', label: summary.primaryLabel, val: chapter1SoftTone(summary.primaryVal) },
    { key: 'assist', label: summary.assistLabel, val: chapter1SoftTone(summary.assistVal) },
    { key: 'grow', label: summary.growLabel, val: chapter1SoftTone(summary.growVal) },
  ];

  return (
    <>
      <p className={styles.chapterPilotGuideText}>
        5つの力は、点数ではありません。今の自分に出やすい力と、整うと使いやすくなる力を分けて見ると、今の悩みを読み直しやすくなります。
      </p>
      <GraphCaption id="ch1-five-axis" />
      <div className={styles.axisVizSummary} aria-label="力のバランスの要約">
        {summaryRows.map((row) => (
          <div key={row.key} className={styles.axisVizSummaryRow}>
            <span className={styles.axisVizSummaryKeyWide}>{row.label}</span>
            <span className={styles.axisVizSummaryVal}>{row.val}</span>
          </div>
        ))}
      </div>

      <div className={styles.axisVizList}>
        {AXIS_LABELS.map((label, i) => {
          const level = data.balance[i] ?? 0;
          const color = AXIS_COLORS[i] ?? '#6f521f';
          const desc = AXIS_DESCS[i] ?? '';
          const role = axisRoleFromLevel(level);

          return (
            <div
              key={label}
              className={`${styles.axisVizRow} ${styles.vizReveal}`}
              style={{ animationDelay: `${0.04 + i * 0.05}s` }}
            >
              <div className={styles.axisVizRowTop}>
                <span
                  className={styles.axisVizDot}
                  style={{ background: color }}
                  aria-hidden
                />
                <div className={styles.axisVizTextCol}>
                  <span className={styles.axisVizName}>{label}</span>
                  <span className={styles.axisVizDesc}>{desc}</span>
                </div>
                <span className={`${styles.axisRoleBadge} ${role.badgeClass}`}>
                  {role.badge}
                </span>
              </div>
              <p className={styles.axisVizInterpret}>
                {chapter1SoftTone(axisRoleInterpretLine(label, level))}
              </p>
            </div>
          );
        })}
      </div>
      <p className={`${styles.moduleNote} ${styles.prModuleInsight}`}>
        この見え方は、そのまま答えにするものではありません。
      </p>
      <p className={styles.chapterPilotGuideText}>
        次は「進め方」「近い人」「整え方」のうち、今いちばん重い場面で使います。
      </p>
    </>
  );
}

function TraitInteractionModule({
  strengthsSection,
  frictionSection,
  stemIdx,
}: {
  strengthsSection: DtrSection;
  frictionSection: DtrSection;
  stemIdx: number;
}) {
  const strengths = parseBlockItems(strengthsSection.body);
  const frictions = parseBlockItems(frictionSection.body);
  const note = INTERACTION_NOTE[stemIdx] ?? '';

  return (
    <>
      <GraphCaption id="ch2-trait-interaction" />
      {note && <p className={`${styles.moduleNote} ${styles.prModuleInsight}`}>{note}</p>}
      <div className={styles.interactionGrid}>
        <div className={styles.interactionCol}>
          <div className={styles.interactionColTitle}>力が出やすい組み合わせ</div>
          <div className={styles.traitList}>
            {strengths.map((s) => (
              <div key={s.header} className={styles.traitCard}>
                {s.header}
              </div>
            ))}
          </div>
        </div>
        <div className={styles.interactionCol}>
          <div className={styles.interactionColTitle}>無理が出やすい組み合わせ</div>
          <div className={styles.traitList}>
            {frictions.map((f) => (
              <div key={f.header} className={styles.traitCardFriction}>
                {f.header}
              </div>
            ))}
          </div>
        </div>
      </div>
    </>
  );
}

/* ─────────────────────────────────────────────────────────────────────────────
   Domain matrix — redesigned as card grid for instant readability.
   Each domain is a card with overline label + prominent value sentence.
   Replaces the old 2-column table that required decoding.
   ───────────────────────────────────────────────────────────────────────────── */

function DomainMatrixModule({
  essenceSection,
  relationSection,
  workSection,
  compositionSection,
  priorDisplayedKeys,
}: {
  essenceSection: DtrSection;
  relationSection: DtrSection;
  workSection: DtrSection;
  compositionSection?: DtrSection;
  priorDisplayedKeys?: readonly string[];
}) {
  const workItems = parseBlockItems(workSection.body);
  const relationItems = parseBlockItems(relationSection.body);

  const workCond = workItems.find((i) => i.header === '力が出る条件')?.content ?? '';
  const workStuck = workItems.find((i) => i.header === '詰まりやすい条件')?.content ?? '';
  const workHint = workItems.find((i) => i.header === '生活のヒント')?.content ?? '';
  const receiveWay = relationItems.find((i) => i.header === '受け取り方')?.content ?? '';
  const withdrawWay =
    relationItems.find((i) => i.header === '引き方' || i.header === '距離の取り方')?.content ??
    '';
  const convRhythm = relationItems.find((i) => i.header === '会話のリズム')?.content ?? '';

  const usedDisplay = new Set<string>(priorDisplayedKeys ?? []);

  const domainTiles = [
    {
      key: 'work',
      title: '仕事',
      strength: resolveDomainSlot('strength', [firstSentence(workCond)], usedDisplay),
      load: resolveDomainSlot('load', [firstSentence(workStuck)], usedDisplay),
      recovery: resolveDomainSlot(
        'recovery',
        domainLifeRecoveryCandidates(workHint),
        usedDisplay,
        true,
      ),
    },
    {
      key: 'social',
      title: '人間関係',
      strength: resolveDomainSlot('strength', [firstSentence(receiveWay)], usedDisplay),
      load: resolveDomainSlot('load', [domainSocialReceiveLoad(receiveWay)], usedDisplay),
      recovery: resolveDomainSlot('recovery', [domainSocialRecovery(convRhythm)], usedDisplay),
    },
    {
      key: 'close',
      title: '近い関係',
      strength: resolveDomainSlot('strength', [firstSentence(convRhythm)], usedDisplay),
      load: resolveDomainSlot('load', [domainCloseLoad(withdrawWay)], usedDisplay),
      recovery: resolveDomainSlot(
        'recovery',
        [
          pickSentenceWithKeyword(withdrawWay, /急かされない時間|整理する時間|外に出す|言葉にして/),
          firstSentence(withdrawWay),
        ],
        usedDisplay,
        true,
      ),
    },
    {
      key: 'judgment',
      title: '判断',
      strength: resolveDomainSlot(
        'strength',
        [domainJudgmentStrength(essenceSection.body)],
        usedDisplay,
      ),
      load: resolveDomainSlot(
        'load',
        [domainJudgmentLoad(essenceSection.body, workStuck)],
        usedDisplay,
      ),
      recovery: resolveDomainSlot(
        'recovery',
        domainJudgmentRecoveryCandidates(compositionSection?.body, workHint),
        usedDisplay,
        true,
      ),
    },
    {
      key: 'recovery',
      title: '回復',
      strength: resolveDomainSlot(
        'strength',
        domainRecoveryStrengthCandidates(workCond, workHint),
        usedDisplay,
        true,
      ),
      load: resolveDomainSlot('load', [domainRecoveryLoad(workStuck), afterFirstSentence(workStuck)], usedDisplay),
      recovery: resolveDomainSlot(
        'recovery',
        domainRecoveryRecoveryCandidates(workHint, essenceSection.body),
        usedDisplay,
        true,
      ),
    },
  ];

  return (
    <>
      <GraphCaption id="ch3-domain-scenes" />
      <div className={styles.domainMatrix}>
        {domainTiles.map((d, di) => (
          <div
            key={d.key}
            className={`${styles.domainTile} ${styles.vizReveal}`}
            style={{ animationDelay: `${0.05 + di * 0.06}s` }}
          >
            <div className={styles.domainTileTitle}>{d.title}</div>
            <div className={styles.domainTileRows}>
              <div className={styles.domainTileBand}>
                <span className={`${styles.domainTileGlyph} ${styles.domainTileGlyphPlus}`} aria-hidden>
                  出
                </span>
                <div className={styles.domainTileCell}>
                  <span className={styles.domainTileMicro}>出方</span>
                  <p className={styles.domainTileText}>
                    {dtrDisplayOrFallback(d.strength, DTR_DISPLAY_FALLBACK_STRENGTH)}
                  </p>
                </div>
              </div>
              <div className={styles.domainTileBand}>
                <span className={`${styles.domainTileGlyph} ${styles.domainTileGlyphMinus}`} aria-hidden>
                  負
                </span>
                <div className={styles.domainTileCell}>
                  <span className={styles.domainTileMicro}>負荷</span>
                  <p className={styles.domainTileText}>
                    {dtrDisplayOrFallback(d.load, DTR_DISPLAY_FALLBACK_LOAD)}
                  </p>
                </div>
              </div>
              <div className={`${styles.domainTileBand} ${styles.domainTileBandRecovery}`}>
                <span className={`${styles.domainTileGlyph} ${styles.domainTileGlyphLoop}`} aria-hidden>
                  戻
                </span>
                <div className={styles.domainTileCell}>
                  <span className={styles.domainTileMicro}>戻し方</span>
                  <p className={styles.domainTileText}>
                    {dtrDisplayOrFallback(d.recovery, DTR_DISPLAY_FALLBACK_RECOVERY)}
                  </p>
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>
    </>
  );
}

/** Ⅳ章・つまずきから戻る流れ：生活・余白向け固定表示（s5/s8 engine 見出しは使わない） */
const CH4_FRICTION_RECOVERY_FLOW: {
  stage: string;
  title: string;
  body: string;
}[] = [
  {
    stage: '入口・トリガー',
    title: '不安や予定が重なる',
    body: 'お金、予定、やること、疲れが重なるほど、何から手をつけるか分からなくなりやすいです。',
  },
  {
    stage: 'つまずきの型',
    title: '全部を一度に決めようとする',
    body: '一気に答えを出そうとすると、考えることが増え、判断がさらに重くなりやすくなります。',
  },
  {
    stage: '消耗が寄りやすい点',
    title: '休む前に片付けようとする',
    body: '疲れているのに先に全部片付けようとすると、余白が戻る前に力を使い切りやすくなります。',
  },
  {
    stage: '回復の方向',
    title: '負担を一つ軽くする',
    body: '今日決めなくていいことを一つ横に置き、休める時間を先に作ると、戻る場所が見えやすくなります。',
  },
];

function FrictionRecoveryModule({
  frictionSection,
  bridgeSection,
  lifeTopicRecovery = false,
}: {
  frictionSection: DtrSection;
  bridgeSection: DtrSection;
  /** Ⅳ章：お金・生活・疲れ向け固定文（engine 摩擦見出しフォールバックを使わない） */
  lifeTopicRecovery?: boolean;
}) {
  const flowNodes: { key: string; stage: string; title: string; body: string }[] = (() => {
    if (lifeTopicRecovery) {
      return CH4_FRICTION_RECOVERY_FLOW.map((node, i) => ({
        key: `ch4-recovery-${i}`,
        stage: node.stage,
        title: node.title,
        body: node.body,
      }));
    }

    const frictions = parseBlockItems(frictionSection.body);
    const bridgeParts = bridgeSection.body
      .split('\n\n')
      .map((p) => p.trim())
      .filter(Boolean);
    /** 2段落目 = 戻し方・運用（1段落目はまとめで使用） */
    const bridgeText = premiumBridgeRecoveryHint(
      bridgeParts.length >= 2 ? bridgeParts[1]! : bridgeParts[0] ?? bridgeSection.body
    );

    const stageLabels = ['入口・トリガー', 'つまずきの型', '消耗が寄りやすい点'];
    const nodes = frictions.slice(0, 3).map((f, i) => ({
      key: `f-${i}-${f.header}`,
      stage: stageLabels[Math.min(i, 2)] ?? stageLabels[2]!,
      title: f.header,
      body: firstSentence(f.content),
    }));
    nodes.push({
      key: 'recovery',
      stage: '回復の方向',
      title: '戻し方のヒント',
      body: bridgeText,
    });
    return nodes;
  })();

  return (
    <>
      <GraphCaption id="ch4-friction-recovery" />
      <div className={styles.flowTrack} role="list">
        {flowNodes.map((node, i) => (
          <div
            className={`${styles.flowTrackUnit} ${styles.vizReveal}`}
            key={node.key}
            role="listitem"
            style={{ animationDelay: `${0.06 + i * 0.08}s` }}
          >
            <div className={styles.flowCard}>
              <span className={styles.flowStage}>{node.stage}</span>
              <h4 className={styles.flowTitle}>{node.title}</h4>
              <p className={styles.flowBody}>{node.body}</p>
            </div>
            {i < flowNodes.length - 1 ? (
              <div className={styles.flowConnector} aria-hidden>
                <span className={styles.flowArrowLine} />
                <span className={styles.flowArrowHead} />
              </div>
            ) : null}
          </div>
        ))}
      </div>
    </>
  );
}

/* ─────────────────────────────────────────────────────────────────────────────
   D. Practical Guidance
   ───────────────────────────────────────────────────────────────────────────── */

/** Ⅳ章・実践ガイド：生活・余白向け固定表示（stemLaneIndex 非依存） */
const CH4_PRACTICAL_GUIDANCE_CATEGORIES: {
  title: string;
  icon: 'work' | 'relationship' | 'recovery';
  rows: { action: string; why: string; when: string }[];
}[] = [
  {
    title: '今日の一手',
    icon: 'recovery',
    rows: [
      {
        action: '今日決めなくていいことを一つ横に置く。',
        why: '全部を一度に決めようとすると、判断がさらに重くなります。',
        when: '不安・予定・疲れが重なっているとき。',
      },
    ],
  },
];

function PracticalGuidanceSection({
  workSection,
  relationSection,
  stemIdx,
  lifeTopicGuidance = false,
}: {
  workSection: DtrSection;
  relationSection: DtrSection;
  stemIdx: number;
  /** Ⅳ章：お金・生活・疲れ向け固定文（engine 抜粋フォールバックを使わない） */
  lifeTopicGuidance?: boolean;
}) {
  const workItems = parseBlockItems(workSection.body);
  const relationItems = parseBlockItems(relationSection.body);

  const workPower = workItems.find((i) => i.header === '力が出る条件')?.content ?? '';
  const workStuck = workItems.find((i) => i.header === '詰まりやすい条件')?.content ?? '';
  const lifeHint = workItems.find((i) => i.header === '生活のヒント')?.content ?? '';
  const receiveWay = relationItems.find((i) => i.header === '受け取り方')?.content ?? '';
  const withdrawWay =
    relationItems.find((i) => i.header === '引き方' || i.header === '距離の取り方')?.content ??
    '';

  const categories: {
    title: string;
    icon: 'work' | 'relationship' | 'recovery';
    rows: { action: string; why: string; when: string }[];
  }[] = (() => {
    if (lifeTopicGuidance) return CH4_PRACTICAL_GUIDANCE_CATEGORIES;

    const used = new Set<string>();
    return [
      {
        title: '日々の判断と距離',
        icon: 'work' as const,
        rows: [
          {
            action: pickUniqueDisplaySentence(
              [firstSentence(workPower)],
              used,
              DTR_DISPLAY_FALLBACK_STRENGTH,
            ),
            why: pickUniqueDisplaySentence(
              [firstSentence(workStuck)],
              used,
              DTR_DISPLAY_FALLBACK_LOAD,
            ),
            when: pickUniqueDisplaySentence(
              [
                pickSentenceWithKeyword(lifeHint, /ための時間|区切り|ここまで|休み/),
                afterFirstSentence(lifeHint),
                firstSentence(lifeHint),
              ],
              used,
              DTR_DISPLAY_FALLBACK_TIMING,
              { blockLifeMisplacement: true },
            ),
          },
        ],
      },
      {
        title: '人間関係の境界線',
        icon: 'relationship' as const,
        rows: [
          {
            action: pickUniqueDisplaySentence(
              [firstSentence(withdrawWay)],
              used,
              DTR_DISPLAY_FALLBACK_NEUTRAL,
            ),
            why: pickUniqueDisplaySentence(
              [firstSentence(receiveWay), afterFirstSentence(receiveWay)],
              used,
              DTR_DISPLAY_FALLBACK_SOFT,
            ),
            when: pickUniqueDisplaySentence(
              [afterFirstSentence(withdrawWay)],
              used,
              DTR_DISPLAY_FALLBACK_UNWORDED,
            ),
          },
        ],
      },
      {
        title: '疲労と回復',
        icon: 'recovery' as const,
        rows: [
          {
            action: pickUniqueDisplaySentence(
              [firstSentence(lifeHint)],
              used,
              DTR_DISPLAY_FALLBACK_NEUTRAL,
            ),
            why: pickUniqueDisplaySentence(
              [domainRecoveryLoad(workStuck), afterFirstSentence(workStuck), afterFirstSentence(lifeHint)],
              used,
              DTR_DISPLAY_FALLBACK_SOFT,
            ),
            when: pickUniqueDisplaySentence(
              [
                pickSentenceWithKeyword(lifeHint, /ための時間|区切り|ここまで|休み|静か/),
                afterFirstSentence(lifeHint),
                firstSentence(lifeHint),
              ],
              used,
              DTR_DISPLAY_FALLBACK_TIMING,
              { blockLifeMisplacement: true },
            ),
          },
        ],
      },
    ];
  })();

  const ch4Intro = lifeTopicGuidance
    ? {
        title: 'この章で試すこと',
        sub: '理由は上で見ました。ここでやることは、一つだけです。',
      }
    : null;

  return (
    <div className={styles.practicalStack}>
      {lifeTopicGuidance ? null : <GraphCaption id="ch4-practical-guidance" />}
      <div className={styles.practicalIntro}>
        <h2 className={styles.practicalIntroTitle}>
          {ch4Intro?.title ?? 'このレポートの使い方'}
        </h2>
        <p className={styles.practicalIntroSub}>
          {ch4Intro?.sub ?? '今日から少し楽に扱うための実践ガイド'}
        </p>
      </div>
      {categories.map((cat) => (
        <div key={cat.title} className={styles.practicalCategory}>
          <div className={styles.practicalCategoryHead}>
            {cat.icon === 'work' && (
              <svg className={styles.practicalCategoryIcon} viewBox="0 0 24 24" fill="none" aria-hidden>
                <path
                  d="M20.25 14.15v4.25c0 1.094-.787 2.036-1.872 2.18-2.087.277-4.216.42-6.378.42s-4.291-.143-6.378-.42c-1.085-.144-1.872-1.086-1.872-2.18v-4.25m16.5 0a2.18 2.18 0 00.75-1.661V8.706c0-1.081-.768-2.015-1.837-2.175a48.114 48.114 0 00-3.413-.387m4.5 8.006c-.194.165-.42.295-.673.38A23.978 23.978 0 0112 15.75c-2.648 0-5.195-.429-7.577-1.22a2.016 2.016 0 01-.673-.38m0 0A2.18 2.18 0 013 12.489V8.706c0-1.081.768-2.015 1.837-2.175a48.111 48.111 0 013.413-.387m7.5 0V5.25A2.25 2.25 0 0013.5 3h-3a2.25 2.25 0 00-2.25 2.25v.894m7.5 0a48.667 48.667 0 00-7.5 0M12 12.75h.008v.008H12v-.008z"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            )}
            {cat.icon === 'relationship' && (
              <svg className={styles.practicalCategoryIcon} viewBox="0 0 24 24" fill="none" aria-hidden>
                <path
                  d="M15 19.128a9.38 9.38 0 002.625.372 9.337 9.337 0 004.121-.952 4.125 4.125 0 00-7.533-2.493M15 19.128v-.003c0-1.113-.285-2.16-.786-3.07M15 19.128v.106A12.318 12.318 0 018.624 21c-2.331 0-4.512-.645-6.374-1.766l-.001-.109a6.375 6.375 0 0111.964-3.07M12 6.375a3.375 3.375 0 11-6.75 0 3.375 3.375 0 016.75 0zm8.25 2.25a2.625 2.625 0 11-5.25 0 2.625 2.625 0 015.25 0z"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            )}
            {cat.icon === 'recovery' && (
              <svg className={styles.practicalCategoryIcon} viewBox="0 0 24 24" fill="none" aria-hidden>
                <path
                  d="M21 8.25c0-2.485-2.099-4.5-4.688-4.5-1.935 0-3.597 1.126-4.312 2.733-.715-1.607-2.377-2.733-4.313-2.733C5.1 3.75 3 5.765 3 8.25c0 7.22 9 12 9 12s9-4.78 9-12z"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            )}
            <h3 className={styles.practicalCategoryTitle}>{cat.title}</h3>
          </div>
          <div className={styles.practicalCategoryBody}>
            {cat.rows.map((row, idx) => (
              <div key={idx} className={styles.practicalActionRow}>
                <div className={styles.practicalActionCell}>
                  <p className={styles.practicalMicroLabel}>行動</p>
                  <p className={styles.practicalActionValue}>
                    {dtrDisplayOrFallback(row.action, DTR_DISPLAY_FALLBACK_NEUTRAL)}
                  </p>
                </div>
                <div className={styles.practicalActionCell}>
                  <p className={styles.practicalMicroLabel}>理由</p>
                  <p className={styles.practicalWhyWhen}>
                    {dtrDisplayOrFallback(row.why, DTR_DISPLAY_FALLBACK_SOFT)}
                  </p>
                </div>
                <div className={styles.practicalActionCell}>
                  <p className={styles.practicalMicroLabel}>タイミング</p>
                  <p className={styles.practicalWhyWhen}>
                    {dtrDisplayOrFallback(row.when, DTR_DISPLAY_FALLBACK_CONSULT)}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

/* ─────────────────────────────────────────────────────────────────────────────
   D2. Work Guide Cards — S7 本文の4ブロックを読みやすい4枚カードで先出し。
   PracticalGuidanceSection（日常要約版）の手前に置き、本質を見つめ直す具体本文へ誘導。
   ───────────────────────────────────────────────────────────────────────────── */

const WORK_CARD_META: {
  key: string;
  icon: string;
  color: string;
}[] = [
  { key: '力が出る条件',      icon: '⚡', color: 'var(--dtr-accent)' },
  { key: '詰まりやすい条件',  icon: '⚠', color: '#6f521f' },
  { key: '環境のヒント',      icon: '◎', color: '#1f5361' },
  { key: '生活のヒント',      icon: '●', color: '#0f3448' },
];

/** Ⅳ章 ch4-work-guide — カード見出し（engine キーはそのまま） */
const CH4_WORK_GUIDE_LABEL_JA: Record<string, string> = {
  '力が出る条件': '本来の力が出るとき',
};

/** Ⅳ章 ch4-work-guide — engine 本文は表示せず、生活・余白の読み解けだけ出す（engine 不変） */
const CH4_WORK_GUIDE_BODY_JA: Record<string, string> = {
  '力が出る条件': '休める時間があるとき。',
  '詰まりやすい条件': '全部を一度に決めようとするとき。',
  '環境のヒント': '決めることが少ない隙間。',
  '生活のヒント': '余白を先に置く。',
};

function ChapterFourWorkLead({
  workSection,
  nickname,
}: {
  workSection: DtrSection;
  nickname?: string;
}) {
  const nick = nickname?.trim();
  const displayName = nick ? clampDisplayNick(stripTrailingHonorific(nick) || nick, 20) : 'あなた';
  const bodyParas = [
    `${displayName}さんは、生活の小さな変化や疲れのサインに気づきやすいところがあります。乱れたまま無理に進むより、少しずつ整え直すことで、自分の動きやすさを取り戻しやすくなります。`,
    'ただし、お金の不安、予定、やること、疲れが重なると、何から手をつけるか分からなくなりやすいです。一気に決めようとすると、考えることが増え、さらに疲れが残りやすくなります。余白が戻ると、身につけてきたことも、日々の中で使いやすい形に置き直せます。',
  ];

  const indBlocks = extractDobV2IndividualizationBlocks(workSection.body);
  return (
    <>
      <div className={`${styles.savedWideBody} ${styles.dtrNarrativeBody}`}>
        {bodyParas.map((para, i) => (
          <BodyPara key={i} para={para} compact={false} />
        ))}
      </div>
      {indBlocks.length > 0 ? (
        <div className={`${styles.savedWideBody} ${styles.dtrNarrativeBody}`}>
          {indBlocks.map((para, i) => (
            <BodyPara key={`ind-${i}`} para={para} compact={false} />
          ))}
        </div>
      ) : null}
      <p className={styles.chapterPilotGuideText}>
        下の図は、疲れが出やすい条件の名前だけを見ます。試す一手は、このあとに一つ置きます。
      </p>
      <WorkGuideCards workSection={workSection} lifeTopicBodies />
    </>
  );
}

function WorkGuideCards({
  workSection,
  lifeTopicBodies = false,
}: {
  workSection: DtrSection;
  lifeTopicBodies?: boolean;
}) {
  const items = parseBlockItems(workSection.body);
  if (items.length === 0) return null;
  return (
    <>
      <GraphCaption id="ch4-work-guide" />
      <div className={styles.wgGrid} aria-label="生活の余白と扱いやすさ">
      {WORK_CARD_META.map(({ key, icon, color }) => {
        const item = items.find((it) => it.header === key);
        if (!item) return null;
        const body = lifeTopicBodies
          ? (CH4_WORK_GUIDE_BODY_JA[key] ?? item.content.trim())
          : item.content.trim();
        const label = lifeTopicBodies ? (CH4_WORK_GUIDE_LABEL_JA[key] ?? key) : key;
        return (
          <div key={key} className={styles.wgCard}>
            <div className={styles.wgCardTop}>
              <span className={styles.wgIcon} style={{ color }} aria-hidden>{icon}</span>
              <span className={styles.wgLabel} style={{ color }}>{label}</span>
            </div>
            <p className={styles.wgBody}>{body}</p>
          </div>
        );
      })}
      </div>
    </>
  );
}

/* ─────────────────────────────────────────────────────────────────────────────
   E. Summary
   ───────────────────────────────────────────────────────────────────────────── */

/* ─────────────────────────────────────────────────────────────────────────────
   F. 状況が変わったときの使い方 — single-person repeat path only
   ───────────────────────────────────────────────────────────────────────────── */

function ConsultSavedReportAboutBody({ readerDisplayName }: { readerDisplayName: string }) {
  const nick = readerDisplayName.trim();
  const savedLead =
    nick.length > 0
      ? PAID_DTR_CONSULT_ENTRY_LAYOUT.savedReportIntroTemplateJa.replace('{nickname}', `${nick}さん`)
      : PAID_DTR_CONSULT_ENTRY_LAYOUT.savedReportIntroFallbackJa;
  return (
    <div className={styles.consultAboutBody}>
      <p className={styles.consultAboutLead}>{savedLead}</p>
      <p className={styles.consultAboutLead}>{PAID_DTR_CONSULT_ENTRY_LAYOUT.savedReportConsultLeadJa}</p>
      <ul className={styles.consultAboutBullets}>
        {PAID_DTR_CONSULT_ENTRY_LAYOUT.fixedReportBulletsJa.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
    </div>
  );
}

function ContinuousSupportCompact() {
  return (
    <div className={styles.supportRepeatCompact}>
      <p className={`${styles.supportRepeatText} ${styles.supportRepeatScopeNote}`}>
        {PAID_DTR_CONSULT_GROUNDING_COPY.continuousSupportScopeJa}
      </p>
    </div>
  );
}

function ContinuousSupportSurface() {
  return (
    <div className={styles.consultContinuousSupportSurface} role="note">
      <p className={styles.consultContinuousSupportText}>
        {PAID_DTR_CONSULT_GROUNDING_COPY.continuousSupportBodyJa}
      </p>
    </div>
  );
}

/* ─────────────────────────────────────────────────────────────────────────────
   G. Grounding panel — ties consultation room to saved report
   ───────────────────────────────────────────────────────────────────────────── */

/** Grounding の見出し用。エンジン payload.title の表記を画面命名に寄せる（SSOT 本文は未変更）。 */
function groundingDisplayReportTitle(engineTitle: string): string {
  const t = engineTitle.trim();
  const m = /^Entry Report — (.+?)さんの取り扱い説明書$/.exec(t);
  if (m) return `${LABEL_PRODUCT_JP} — ${m[1]}さんの形を読み直す`;
  return t
    .replace(/^Entry Report — /, `${LABEL_PRODUCT_JP} — `)
    .replace(/取り扱い説明書/g, '形を読み直す');
}

function GroundingDocIcon() {
  return (
    <svg className={styles.groundingDocIcon} viewBox="0 0 32 32" fill="none" aria-hidden>
      <rect x="6" y="4" width="20" height="24" rx="2" fill="#fbf5e9" stroke="#6f521f" strokeWidth="1.5" />
      <line x1="10" y1="10" x2="22" y2="10" stroke="#6f521f" strokeWidth="1.5" strokeLinecap="round" />
      <line x1="10" y1="14" x2="18" y2="14" stroke="#b79a63" strokeWidth="1.5" strokeLinecap="round" />
      <line x1="10" y1="18" x2="20" y2="18" stroke="#b79a63" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

function GroundingPanel({
  reportTitle,
  stemOneLine,
  readerDisplayName,
  supplement = false,
}: {
  reportTitle: string;
  stemOneLine: string;
  readerDisplayName: string;
  supplement?: boolean;
}) {
  const nick = readerDisplayName.trim();
  const groundingNoteText =
    nick.length > 0
      ? PAID_DTR_CONSULT_ENTRY_LAYOUT.groundingNoteTemplateJa.replace('{nickname}', `${nick}さん`)
      : PAID_DTR_CONSULT_ENTRY_LAYOUT.groundingNoteFallbackJa;
  return (
    <div className={styles.groundingBandInner}>
      {supplement ? null : (
        <div className={styles.groundingDividerBar} role="presentation">
          <span className={styles.groundingDividerFade} aria-hidden />
          <span className={styles.groundingDividerChip}>
            {PAID_DTR_CONSULT_GROUNDING_COPY.dividerChipJa}
          </span>
          <span className={styles.groundingDividerFade} aria-hidden />
        </div>
      )}

      <div
        className={supplement ? `${styles.groundingPanel} ${styles.groundingPanelSupplement}` : styles.groundingPanel}
        role="complementary"
        aria-label={PAID_DTR_CONSULT_GROUNDING_COPY.entryContextAriaJa}
      >
        {supplement ? (
          <p className={styles.groundingReportTitleCompact}>{reportTitle}</p>
        ) : (
          <div className={styles.groundingHeader}>
            <GroundingDocIcon />
            <div className={styles.groundingHeaderText}>
              <h3 className={styles.groundingTitle}>
                {PAID_DTR_CONSULT_GROUNDING_COPY.titleLine2Ja}。
              </h3>
              <p className={styles.groundingReportTitle}>{reportTitle}</p>
              <p className={styles.groundingSubline}>{stemOneLine}</p>
            </div>
          </div>
        )}

        <div className={styles.groundingPillarGrid}>
          <div className={styles.groundingPillar}>
            <div className={styles.groundingPillarHead}>
              <span className={`${styles.groundingPillarDot} ${styles.groundingPillarDotMint}`} aria-hidden />
              <span className={styles.groundingPillarLabel}>
                {PAID_DTR_CONSULT_GROUNDING_COPY.pillarFlowRefJa}
              </span>
            </div>
            <p className={styles.groundingPillarText}>
              {PAID_DTR_CONSULT_GROUNDING_COPY.pillarFlowTextJa}
            </p>
          </div>
          <div className={styles.groundingPillar}>
            <div className={styles.groundingPillarHead}>
              <span className={`${styles.groundingPillarDot} ${styles.groundingPillarDotAmber}`} aria-hidden />
              <span className={styles.groundingPillarLabel}>
                {PAID_DTR_CONSULT_GROUNDING_COPY.pillarOverlapLabelJa}
              </span>
            </div>
            <p className={styles.groundingPillarText}>
              {PAID_DTR_CONSULT_GROUNDING_COPY.pillarOverlapTextJa}
            </p>
          </div>
          <div className={styles.groundingPillar}>
            <div className={styles.groundingPillarHead}>
              <span className={`${styles.groundingPillarDot} ${styles.groundingPillarDotRose}`} aria-hidden />
              <span className={styles.groundingPillarLabel}>
                {PAID_DTR_CONSULT_GROUNDING_COPY.pillarRecoveryLabelJa}
              </span>
            </div>
            <p className={styles.groundingPillarText}>
              {PAID_DTR_CONSULT_GROUNDING_COPY.pillarRecoveryTextJa}
            </p>
          </div>
        </div>

        <div className={styles.groundingMeta}>
          <span className={styles.groundingMetaLabel}>
            {PAID_DTR_CONSULT_GROUNDING_COPY.groundingMetaLabelJa}
          </span>
          <span className={styles.groundingMetaValue}>
            {PAID_DTR_CONSULT_GROUNDING_COPY.metaReadAxesJa}
          </span>
        </div>
        <p className={styles.groundingNote}>{groundingNoteText}</p>
      </div>
    </div>
  );
}

/* ─────────────────────────────────────────────────────────────────────────────
   Main component
   ───────────────────────────────────────────────────────────────────────────── */

type ReaderAuthContext = {
  authLoaded: boolean;
  ownerId: string | null;
  fixtureMode: boolean;
};

function DtrFullReaderCore({
  ownershipType,
  aiConsultIncluded,
  expiresAt,
  displayedEnvelopeReadMode,
  purchasedSnapshot,
  premiumProjection = null,
  consultDevPreviewRoomData,
  consultWalletSnapshot = null,
  devPreviewFixtureReady = false,
  initialOpenPanel,
  authLoaded,
  ownerId,
  fixtureMode,
}: Props & ReaderAuthContext) {
  const [openPanel, setOpenPanel] = useState<DrawerHubOpenPanel>(
    fixtureMode && initialOpenPanel ? initialOpenPanel : null,
  );
  const [footerWalletSnapshot, setFooterWalletSnapshot] = useState(consultWalletSnapshot);
  const [artPage, setArtPage] = useState<0 | 1 | 2 | 3 | 4>(0);
  const [layersOpen, setLayersOpen] = useState(false);
  const scrollRootRef = useRef<HTMLDivElement>(null);
  const pathname = usePathname();

  // V4.3: chapter-synced left art page (cover=0, chapters 1–4).
  useEffect(() => {
    const onScroll = () => {
      const mid = m55DtrChapterReadingLine();
      let next: 0 | 1 | 2 | 3 | 4 = 0;
      for (let i = 4; i >= 1; i -= 1) {
        const el = document.getElementById(`dtr-read-chapter-${i}`);
        if (el && el.getBoundingClientRect().top < mid) {
          next = i as 1 | 2 | 3 | 4;
          break;
        }
      }
      setArtPage((prev) => (prev === next ? prev : next));
    };
    const root = scrollRootRef.current;
    const dock = root?.querySelector<HTMLElement>('[data-m55-reader-sheet-tools]');
    const measureDock = () => {
      if (root && dock) root.style.setProperty('--reader-dock-height', `${dock.getBoundingClientRect().height}px`);
      onScroll();
    };
    const observer = new ResizeObserver(measureDock);
    if (dock) observer.observe(dock);
    measureDock();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => {
      observer.disconnect();
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, []);

  const selectPanel = useCallback((panel: DrawerHubOpenPanel) => {
    setLayersOpen(false);
    if (panel === 'consult') {
      trackFunnelImpressionOnce(
        M55_FUNNEL_EVENTS.additionalReadingEntryView,
        'dtr_additional_reading',
        'dtr-additional-reading-entry-view',
      );
    }
    if (panel && panel.startsWith('chapter-')) {
      setOpenPanel(null);
      runAfterDrawerPanelPaint(() => {
        const chapter = document.getElementById(`dtr-read-${panel}`);
        if (chapter instanceof HTMLElement) {
          m55DtrScrollToElement(chapter);
          // V4.1 sample `main.enter` page-turn — chapter arrival only; Reduced Motion disables.
          chapter.classList.remove(styles.readerChapterEnter);
          void chapter.offsetWidth;
          chapter.classList.add(styles.readerChapterEnter);
          window.setTimeout(() => chapter.classList.remove(styles.readerChapterEnter), 700);
          const band = chapter.querySelector('[id^="section-"]');
          if (band instanceof HTMLElement && REPORT_PARTS.some((p) => p.anchor === band.id)) {
            band.classList.add(styles.reportPartBandLanding);
            window.setTimeout(() => band.classList.remove(styles.reportPartBandLanding), 1400);
          }
        }
      });
      return;
    }
    setOpenPanel(panel);
    runAfterDrawerPanelPaint(() => {
      if (panel === null) {
        m55DtrScrollToChapterMap();
        return;
      }
      m55DtrScrollToDrawerPanel(panel);
    });
  }, []);

  useEffect(() => {
    if (!initialOpenPanel || !initialOpenPanel.startsWith('chapter-')) return;
    setOpenPanel(null);
    let tries = 0;
    const tick = () => {
      const chapter = document.getElementById(`dtr-read-${initialOpenPanel}`);
      if (chapter instanceof HTMLElement) {
        m55DtrScrollToElement(chapter);
        return;
      }
      if (tries < 24) {
        tries += 1;
        window.setTimeout(tick, 50);
      }
    };
    runAfterDrawerPanelPaint(tick);
  }, [initialOpenPanel]);

  /** Checkout / processing 経由後も、device-local → Clerk へ寄せる。 */
  useEffect(() => {
    if (fixtureMode) return;
    if (!authLoaded || !ownerId) return;
    try {
      const sp = new URLSearchParams(window.location.search);
      if (sp.get('post_purchase') !== '1') return;
      promoteGuestProfileToClerkUser(ownerId);
      promoteGuestCoreSnapshotToClerkUser(ownerId);
      window.dispatchEvent(new Event('m55:profile_updated'));
    } catch {
      /* no-op */
    }
  }, [authLoaded, fixtureMode, ownerId]);

  const view = useMemo(() => {
    const readerReady = authLoaded || devPreviewFixtureReady === true;
    if (!readerReady) return { kind: 'loading' as const };

    const env = purchasedSnapshot.envelope;
    const idx = env.auditMeta.stemLaneIndex;
    const stem = TEN_STEM_DISPLAY[idx];
    if (!stem) return { kind: 'loading' as const };
    return {
      kind: 'ready' as const,
      stemIdx: idx,
      stem,
      payload: env.payload,
      birthDate: purchasedSnapshot.profile.birthDate,
      nickname: purchasedSnapshot.profile.nickname,
    };
  }, [authLoaded, devPreviewFixtureReady, purchasedSnapshot]);

  useEffect(() => {
    if (view.kind !== 'ready') return;
    // Canonical Wave 1 value-open. Legacy m55_saved_report_open constant remains
    // defined for compatibility; do not dual-emit that alias on this open action.
    trackFunnelImpressionOnce(
      M55_FUNNEL_EVENTS.premiumReportOpened,
      'dtr_saved_report',
      'dtr-premium-report-opened',
    );
  }, [view.kind]);
  useEffect(() => {
    if (view.kind !== 'ready') return;
    if (fixtureMode && initialOpenPanel) {
      selectPanel(initialOpenPanel);
      return;
    }
    if (window.location.hash !== '#consultation-room') return;
    selectPanel('consult');
  }, [fixtureMode, initialOpenPanel, selectPanel, view.kind]);

  if (view.kind === 'loading') {
    return (
      <div className={styles.reportRoot}>
        <div className={styles.reportMain}>
          <p className={styles.stateMsg}>読み込み中…</p>
        </div>
      </div>
    );
  }

  const { stemIdx, stem, payload } = view;

  const sec = (id: string) => payload.fullSections.find((s) => s.id === id);

  const coreNarrativeSections = payload.fullSections.filter(
    (s) => !['s7_work', 's8_bridge'].includes(s.id)
  );

  const narrativeGridIds = new Set(['s4_strengths', 's5_friction', 's6_relation']);
  const gridSections = (['s4_strengths', 's5_friction', 's6_relation'] as const)
    .map((id) => coreNarrativeSections.find((s) => s.id === id))
    .filter((s): s is DtrSection => Boolean(s));
  const gridS4 = gridSections.find((s) => s.id === 's4_strengths');
  const gridS5 = gridSections.find((s) => s.id === 's5_friction');
  const gridS6 = gridSections.find((s) => s.id === 's6_relation');

  const s1 = sec('s1_identity');
  const s2 = sec('s2_composition');
  const s3 = sec('s3_essence');
  const hybridAiVisible = isHybridAiDisplayedSnapshot(displayedEnvelopeReadMode);

  const renderDrawerPanelBody = (panel: DrawerHubPanelId): ReactNode => {
    switch (panel) {
      case 'chapter-1':
        return (
          <>
            <section
              id="dtr-core-analysis"
              className={`${styles.savedReportShell} ${styles.savedReportShellInDrawer} ${styles.coreAnalysisScrollAnchor}`}
              aria-label={PAID_DTR_CHAPTER_DRAWER_INTRO['1'].hubLabelJa}
              data-m55-premium-state="purchased.report.body"
              data-testid="m55-purchased-report-body"
            >
              <div className={styles.savedWideStack}>
                <DtrMethodReportNote />
                <ReportPartBand partId="1" />
                {s1 ? (
                  <IdentityArticleWithBlueprint
                    section={s1}
                    stemIdx={stemIdx}
                    nickname={view.nickname}
                    premiumProjection={premiumProjection}
                    hybridAiPrimaryBody={hybridAiPrimarySectionBody(displayedEnvelopeReadMode, s1.body)}
                    openingLedeShown={
                      !hybridAiPrimarySectionBody(displayedEnvelopeReadMode, s1.body) &&
                      Boolean(sectionOpeningLede(s1.body))
                    }
                  />
                ) : null}
                {!hybridAiVisible && s2 ? (
                  <>
                    <CompositionArticleWithViz
                      section={s2}
                      stemIdx={stemIdx}
                      hybridAiPrimaryBody={hybridAiPrimarySectionBody(displayedEnvelopeReadMode, s2.body)}
                    />
                    <div className={styles.chapterPilotBranchGuide} aria-label="次に読む章の目安">
                      <p className={styles.chapterPilotBranchLead}>
                        {PAID_DTR_CHAPTER1_PILOT_GUIDE.branchLeadJa}
                      </p>
                      <ul className={styles.chapterPilotBranchList}>
                        {PAID_DTR_CHAPTER1_PILOT_GUIDE.branchItemsJa.map((item) => (
                          <li key={item} className={styles.chapterPilotBranchItem}>
                            {item}
                          </li>
                        ))}
                      </ul>
                    </div>
                  </>
                ) : null}
              </div>
            </section>
            <div className={styles.drawerDeepReadBlock}>
              <div className={`${styles.paidModules} ${styles.paidModulesInDrawer}`}>
                <PaidModuleShell
                  n={1}
                  tierJa="力の中心を読む"
                  tierClass={styles.prTierMint}
                  overline="5つの力のバランス"
                  title={PAID_DTR_CHAPTER_GRAPH_CAPTIONS['ch1-five-axis']}
                  ariaLabel="5つの力の分布"
                  summary="5つの力は点数ではなく、今出やすい傾向として見ます。"
                  defaultOpen={true}
                  inDrawer
                >
                  <FiveAxisModule stemIdx={stemIdx} />
                </PaidModuleShell>
              </div>
            </div>
            {!hybridAiVisible && s2 ? (
              <ChapterConsultNextAction
                partId="1"
                nickname={view.nickname}
                onOpenConsult={() => selectPanel('consult')}
              />
            ) : null}
            {hybridAiVisible && s1 ? (
              <ChapterConsultNextAction
                partId="1"
                nickname={view.nickname}
                onOpenConsult={() => selectPanel('consult')}
              />
            ) : null}
          </>
        );
      case 'chapter-2':
        return (
          <>
            <section
              className={`${styles.savedReportShell} ${styles.savedReportShellInDrawer}`}
              aria-label={PAID_DTR_CHAPTER_DRAWER_INTRO['2'].hubLabelJa}
            >
              <div className={styles.savedWideStack}>
                <ReportPartBand partId="2" />
                {hybridAiVisible && s2 ? (
                  <CompositionArticleWithViz
                    section={s2}
                    stemIdx={stemIdx}
                    hybridAiPrimaryBody={hybridAiPrimarySectionBody(displayedEnvelopeReadMode, s2.body)}
                  />
                ) : null}
                {!hybridAiVisible && s3 ? (
                  <EssenceArticleWithViz
                    section={s3}
                    stemIdx={stemIdx}
                    nickname={view.nickname}
                    hybridAiPrimaryBody={hybridAiPrimarySectionBody(displayedEnvelopeReadMode, s3.body)}
                    openingLedeShown={
                      !hybridAiPrimarySectionBody(displayedEnvelopeReadMode, s3.body) &&
                      Boolean(sectionOpeningLede(s3.body))
                    }
                  />
                ) : null}
              </div>
              {!hybridAiVisible && gridS4 ? (
                <div className={styles.savedWideStack}>
                  <GridArticleStrengthsViz key={gridS4.id} section={gridS4} nickname={view.nickname} />
                </div>
              ) : null}
            </section>
            <div className={styles.drawerDeepReadBlock}>
              <div className={`${styles.paidModules} ${styles.paidModulesInDrawer}`}>
                {sec('s4_strengths') && sec('s5_friction') ? (
                  <PaidModuleShell
                    n={2}
                    tierJa="重なりを見る"
                    tierClass={styles.prTierAmber}
                    overline="出やすい力と無理の重なり"
                    title={PAID_DTR_CHAPTER_GRAPH_CAPTIONS['ch2-trait-interaction']}
                    ariaLabel="傾向と負荷"
                    summary="力が出やすい場面と、無理が重なりやすい場面を並べて見ます。"
                    defaultOpen={true}
                    inDrawer
                    density="secondary"
                  >
                    <TraitInteractionModule
                      strengthsSection={sec('s4_strengths')!}
                      frictionSection={sec('s5_friction')!}
                      stemIdx={stemIdx}
                    />
                  </PaidModuleShell>
                ) : null}
              </div>
            </div>
            {(hybridAiVisible && s2) || (!hybridAiVisible && s3) ? (
              <ChapterConsultNextAction
                partId="2"
                nickname={view.nickname}
                onOpenConsult={() => selectPanel('consult')}
              />
            ) : null}
          </>
        );
      case 'chapter-3': {
        const ch3PriorDisplayedKeys = gridS5
          ? [
              ...snapshotBodyParas(gridS5.body),
              ...parseBlockItems(gridS5.body).flatMap((item) => [
                item.content,
                firstSentence(item.content),
              ]),
            ]
              .map((text) => normalizeDisplaySentenceForDedupe(text))
              .filter((key) => key.length > 0)
          : [];
        return (
          <>
            <section
              className={`${styles.savedReportShell} ${styles.savedReportShellInDrawer}`}
              aria-label={PAID_DTR_CHAPTER_DRAWER_INTRO['3'].hubLabelJa}
            >
              <ReportPartBand partId="3" />
              {hybridAiVisible && s3 && hybridAiChapter3UsesPrimaryBody(s3.body) ? (
                <HybridAiRelationshipNarrativeArticle section={s3} />
              ) : null}
              {gridSections.length > 0 ? (
                <div className={styles.savedGridThree}>
                  {gridS5 ? (
                    <GridArticleFrictionViz
                      key={gridS5.id}
                      section={gridS5}
                      nickname={view.nickname}
                      openingLedeShown={Boolean(sectionOpeningLede(gridS5.body))}
                    />
                  ) : null}
                  {gridS6 ? <GridArticleCommViz key={gridS6.id} section={gridS6} /> : null}
                </div>
              ) : null}
            </section>
            <div className={styles.drawerDeepReadBlock}>
              <div className={`${styles.paidModules} ${styles.paidModulesInDrawer}`}>
                {sec('s3_essence') && sec('s6_relation') && sec('s7_work') ? (
                  <PaidModuleShell
                    n={3}
                    tierJa="場面で見る"
                    tierClass={styles.prTierBlue}
                    overline="近い人を中心にした場面"
                    title={PAID_DTR_CHAPTER_GRAPH_CAPTIONS['ch3-domain-scenes']}
                    ariaLabel="生活での出方"
                    summary="仕事・人間関係・近い関係など、場面ごとの出方を見ます。"
                    defaultOpen={true}
                    inDrawer
                  >
                    <DomainMatrixModule
                      essenceSection={sec('s3_essence')!}
                      relationSection={sec('s6_relation')!}
                      workSection={sec('s7_work')!}
                      compositionSection={sec('s2_composition')}
                      priorDisplayedKeys={ch3PriorDisplayedKeys}
                    />
                  </PaidModuleShell>
                ) : null}
              </div>
            </div>
            {gridSections.length > 0 ? (
              <ChapterConsultNextAction
                partId="3"
                nickname={view.nickname}
                onOpenConsult={() => selectPanel('consult')}
              />
            ) : null}
          </>
        );
      }
      case 'summary':
        return (
          <div className={styles.drawerSummaryPanel} data-testid="m55-drawer-summary-panel">
            <SavedSnapshotNotice />
            <PremiumNarrativeClose
              payload={payload}
              nickname={view.nickname}
              stemLaneIndex={stemIdx}
              projection={premiumProjection}
              consultWalletSnapshot={footerWalletSnapshot}
              onOpenConsult={() => selectPanel('consult')}
            />
            <ReportFooterMetaCard
              aiConsultIncluded={aiConsultIncluded}
              expiresAt={expiresAt}
              stemTitle={stem.publicTitle}
              displayedEnvelopeReadMode={displayedEnvelopeReadMode}
              consultWalletSnapshot={footerWalletSnapshot}
            />
          </div>
        );
      case 'chapter-4': {
        const hybridCh4 = hybridAiVisible && gridS4 && hasSnapshotBody(gridS4.body);
        const legacyCh4 = Boolean(sec('s7_work') && sec('s6_relation'));
        if (!hybridCh4 && !legacyCh4) return null;
        return (
          <>
            <div className={styles.drawerChapterLead}>
              <ReportPartBand partId="4" />
              {hybridCh4 && gridS4 ? (
                <GridArticleStrengthsViz
                  section={gridS4}
                  nickname={view.nickname}
                  hybridAiPrimaryBody
                />
              ) : null}
              {!hybridAiVisible && sec('s7_work') ? (
                <VisualRole role="secondaryRecognition">
                  <ChapterFourWorkLead
                    workSection={sec('s7_work')!}
                    nickname={view.nickname}
                  />
                </VisualRole>
              ) : null}
              {legacyCh4 && sec('s5_friction') && sec('s8_bridge') ? (
                <VisualRole role="primaryRecognition">
                  <FrictionRecoveryModule
                    frictionSection={sec('s5_friction')!}
                    bridgeSection={sec('s8_bridge')!}
                    lifeTopicRecovery
                  />
                </VisualRole>
              ) : null}
              {legacyCh4 ? (
                <VisualRole role="action">
                  <section
                    className={styles.practicalShell}
                    aria-label="お金・生活・疲れを軽くする一手"
                  >
                    <PracticalGuidanceSection
                      workSection={sec('s7_work')!}
                      relationSection={sec('s6_relation')!}
                      stemIdx={stemIdx}
                      lifeTopicGuidance
                    />
                  </section>
                </VisualRole>
              ) : null}
            </div>
            <ChapterConsultNextAction
              partId="4"
              nickname={view.nickname}
              onOpenConsult={() => selectPanel('consult')}
            />
          </>
        );
      }
      case 'consult':
        return (
          <div className={styles.drawerConsultPanel}>
            {aiConsultIncluded ? (
              <div className={styles.consultLayer} id="consultation-room">
                <ContinuousSupportSurface />
                <div className={styles.consultRoomBand}>
                  <ConsultRoom
                    birthDate={view.birthDate}
                    nickname={view.nickname}
                    stemIdx={stemIdx}
                    devPreviewRoomData={consultDevPreviewRoomData}
                    onWalletSnapshotChange={setFooterWalletSnapshot}
                  />
                </div>
                <div className={styles.consultSupplementStack}>
                  <details className={styles.consultEntryDetails}>
                    <summary className={styles.consultEntryDetailsSummary}>
                      {PAID_DTR_CONSULT_ENTRY_LAYOUT.savedReportAboutSummaryJa}
                    </summary>
                    <ConsultSavedReportAboutBody readerDisplayName={view.nickname} />
                    <GroundingPanel
                      supplement
                      reportTitle={groundingDisplayReportTitle(payload.title)}
                      stemOneLine={stem.displayOneLine}
                      readerDisplayName={view.nickname}
                    />
                  </details>
                  <details className={styles.consultEntryDetails}>
                    <summary className={styles.consultEntryDetailsSummary}>
                      {PAID_DTR_CONSULT_GROUNDING_COPY.continuousSupportOverlineJa}
                    </summary>
                    <ContinuousSupportCompact />
                  </details>
                </div>
              </div>
            ) : null}
          </div>
        );
      default:
        return null;
    }
  };

  const reading = artPage > 0;

  const typeImageSrc = DTR_TYPE_IMAGE[stemIdx]?.replace('/ten-views/', '/ten-views/display/') ?? '';

  return (
    <div
      ref={scrollRootRef}
      className={styles.reportRoot}
      data-m55-dtr-scroll-root="true"
      data-m55-continuity="true"
      data-m55-reading={reading ? 'true' : 'false'}
      data-m55-art-page={String(artPage)}
      data-m55-stem-resolved={String(stemIdx)}
      data-m55-stem-title={stem.publicTitle}
      data-m55-stem-image={typeImageSrc}
    >
      {/* Preview uses real PublicHeaderContainer via DtrDrawerPreviewClient shell. */}
      {/* Continuity mode: sticky sheet tools replace bottom FAB occlusion. */}
      <DrawerHubScrollFab hidden suppressOnNarrowChapter={false} />
      <div className={styles.reportMain}>
        <ReaderThreadDock
          stickySheet
          openPanel={openPanel}
          onSelectPanel={selectPanel}
          layersOpen={layersOpen}
          artPage={artPage}
          prefsScope={resolveReaderPrefsScope({
            fixtureMode,
            ownerId,
            generatedAt: purchasedSnapshot.envelope.generatedAt,
            engineVersion: purchasedSnapshot.envelope.engineVersion,
            stemLaneIndex: purchasedSnapshot.envelope.auditMeta.stemLaneIndex,
          })}
        />
        <PremiumHero
          stem={stem}
          stemIdx={stemIdx}
          aiConsultIncluded={aiConsultIncluded}
          expiresAt={expiresAt}
          nickname={view.nickname}
          birthDate={view.birthDate}
          relationBody={sec('s6_relation')?.body}
          workBody={sec('s7_work')?.body}
          premiumProjection={premiumProjection}
          openPanel={openPanel}
          onSelectPanel={selectPanel}
          renderPanelBody={renderDrawerPanelBody}
          artPage={artPage}
          reading={reading}
          layersOpen={layersOpen}
          onLayersOpenChange={setLayersOpen}
        />
        {layersOpen ? null : (
        <div className={styles.readerContinuous} data-m55-continuous-read="true">
          {(['chapter-1', 'chapter-2', 'chapter-3', 'chapter-4'] as const).map((panel) => (
            <section
              key={panel}
              id={`dtr-read-${panel}`}
              className={styles.readerContinuousChapter}
              data-m55-read-chapter={panel}
            >
              {renderDrawerPanelBody(panel)}
            </section>
          ))}
        </div>
        )}
      </div>
    </div>
  );
}

function DtrFullReaderAuthenticated(props: Props) {
  const { user, isLoaded } = useUser();
  return (
    <DtrFullReaderCore
      {...props}
      authLoaded={isLoaded}
      ownerId={user?.id ?? null}
      fixtureMode={false}
    />
  );
}

export default function DtrFullReader(props: Props) {
  if (props.devPreviewFixtureReady === true) {
    return (
      <DtrFullReaderCore
        {...props}
        authLoaded
        ownerId={null}
        fixtureMode
      />
    );
  }
  return <DtrFullReaderAuthenticated {...props} />;
}
