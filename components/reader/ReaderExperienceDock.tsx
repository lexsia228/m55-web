'use client';

import { useEffect, useId, useRef, useState } from 'react';
import styles from './ReaderExperienceDock.module.css';

const TYPE_STEPS = ['inherit', '19px', '21px'] as const;
const TYPE_LABELS = ['標準', '大', '特大'] as const;

export type ReaderDockChapter = {
  /** Stable id used for bookmark / prefs (opaque product chapter key). */
  id: string;
  no: string;
  title: string;
  img?: string;
  /** DOM element id for scroll target. */
  elementId: string;
};

type ReaderPrefs = {
  night: boolean;
  typeStep: 0 | 1 | 2;
  bookmarkId: string | null;
  scrollY: number;
  /** Accordion: chapters left open (PAIR). */
  openChapterIds: string[];
};

export type ReaderExperienceDockProps = {
  /** Storage namespace — SELF and PAIR stay isolated. */
  family: 'self' | 'pair';
  /**
   * Opaque prefs scope (ownedReportId / fixture id).
   * null → session-only (no localStorage).
   */
  prefsScope: string | null;
  chapters: readonly ReaderDockChapter[];
  ariaLabel: string;
  indexTitle: string;
  /** Root that receives night / type CSS vars. */
  scrollRootSelector: string;
  /** Optional cover meta selector — dock hides while overlapping. */
  coverMetaSelector?: string;
  /**
   * continuous: scroll-only (SELF-like).
   * accordion: navigate may need open-then-scroll (PAIR).
   */
  mode: 'continuous' | 'accordion';
  /** Called when TOC / next / keyboard asks to move to a chapter. */
  onNavigateChapter: (chapterId: string) => void;
  /** Optional: currently open accordion keys for progress sensing + persist. */
  openChapterIds?: readonly string[];
  /** Accordion restore: open saved chapter set before scroll. */
  onRestoreOpenChapters?: (chapterIds: readonly string[]) => void;
};

function storageKey(family: 'self' | 'pair', scope: string) {
  return `m55.reader.${family}.prefs.v1:${scope}`;
}

function readPrefs(family: 'self' | 'pair', scope: string | null, chapterIds: readonly string[]): ReaderPrefs {
  if (!scope) return { night: false, typeStep: 0, bookmarkId: null, scrollY: 0, openChapterIds: [] };
  try {
    const raw = window.localStorage.getItem(storageKey(family, scope));
    if (!raw) return { night: false, typeStep: 0, bookmarkId: null, scrollY: 0, openChapterIds: [] };
    const parsed = JSON.parse(raw) as Partial<ReaderPrefs>;
    const typeStep = parsed.typeStep === 1 || parsed.typeStep === 2 ? parsed.typeStep : 0;
    const bookmarkId =
      typeof parsed.bookmarkId === 'string' && chapterIds.includes(parsed.bookmarkId)
        ? parsed.bookmarkId
        : null;
    const scrollY = typeof parsed.scrollY === 'number' && parsed.scrollY > 0 ? parsed.scrollY : 0;
    const openChapterIds = Array.isArray(parsed.openChapterIds)
      ? parsed.openChapterIds.filter((id): id is string => typeof id === 'string' && chapterIds.includes(id))
      : [];
    return { night: parsed.night === true, typeStep, bookmarkId, scrollY, openChapterIds };
  } catch {
    return { night: false, typeStep: 0, bookmarkId: null, scrollY: 0, openChapterIds: [] };
  }
}

function writePrefs(family: 'self' | 'pair', scope: string | null, next: ReaderPrefs) {
  if (!scope) return;
  try {
    window.localStorage.setItem(storageKey(family, scope), JSON.stringify(next));
  } catch {
    /* session-only if storage blocked */
  }
}

function applyVisualPrefs(rootSelector: string, prefs: Pick<ReaderPrefs, 'night' | 'typeStep'>) {
  const root = document.querySelector<HTMLElement>(rootSelector);
  if (!root) return;
  root.dataset.m55Night = prefs.night ? 'true' : 'false';
  root.style.setProperty('--m55-reader-body', TYPE_STEPS[prefs.typeStep]);
}

function scrollBehavior(): ScrollBehavior {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
}

function scrollToId(elementId: string) {
  const el = document.getElementById(elementId);
  if (!el) return false;
  const header = document.querySelector('header[aria-label="ナビゲーション"]');
  const offset =
    header instanceof HTMLElement ? Math.ceil(header.getBoundingClientRect().bottom) + 12 : 104;
  const y = el.getBoundingClientRect().top + window.scrollY - offset;
  window.scrollTo({ top: Math.max(0, y), behavior: scrollBehavior() });
  return true;
}

export default function ReaderExperienceDock({
  family,
  prefsScope,
  chapters,
  ariaLabel,
  indexTitle,
  scrollRootSelector,
  coverMetaSelector,
  mode,
  onNavigateChapter,
  openChapterIds,
  onRestoreOpenChapters,
}: ReaderExperienceDockProps) {
  const chapterIds = chapters.map((c) => c.id);
  const dialogTitleId = useId();
  const [visible, setVisible] = useState(false);
  const [indexOpen, setIndexOpen] = useState(false);
  const [activeId, setActiveId] = useState<string | null>(chapters[0]?.id ?? null);
  const [progress, setProgress] = useState(0);
  const [prefs, setPrefs] = useState<ReaderPrefs>({
    night: false,
    typeStep: 0,
    bookmarkId: null,
    scrollY: 0,
    openChapterIds: [],
  });
  const [prefsReady, setPrefsReady] = useState(false);
  const prefsOwnerRef = useRef<string | null>(null);
  const indexBtnRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const firstItemRef = useRef<HTMLButtonElement>(null);
  const currentIndex = chapters.findIndex((c) => c.id === activeId);
  const current = currentIndex >= 0 ? chapters[currentIndex] : null;
  const nextChapter = chapters[currentIndex + 1];
  const prevChapter = chapters[currentIndex - 1];

  useEffect(() => {
    let cancelled = false;
    let retryTimer = 0;
    let raf = 0;
    let readyTimer = 0;
    let restoreScrollTimer = 0;
    const scope = prefsScope;
    setPrefsReady(false);
    prefsOwnerRef.current = null;
    const initial = readPrefs(family, scope, chapterIds);
    setPrefs(initial);
    // Visual prefs apply immediately (session night/type even when scope is null).
    applyVisualPrefs(scrollRootSelector, initial);
    readyTimer = window.setTimeout(() => {
      if (cancelled) return;
      prefsOwnerRef.current = scope;
      setPrefsReady(true);
    }, 0);

    const restore = (tries = 0) => {
      if (cancelled) return;
      // Always replace open-set for this scope (including empty) so prior report keys cannot linger.
      if (onRestoreOpenChapters) {
        onRestoreOpenChapters(initial.openChapterIds);
      }
      if (initial.bookmarkId) {
        const chapter = chapters.find((c) => c.id === initial.bookmarkId);
        if (chapter) {
          onNavigateChapter(chapter.id);
          // Accordion: wait for chapter body paint before scroll (scope-change safe).
          const delay = mode === 'accordion' ? 120 + Math.min(tries, 8) * 40 : 0;
          restoreScrollTimer = window.setTimeout(() => {
            if (cancelled) return;
            if (!scrollToId(chapter.elementId) && tries < 40) {
              retryTimer = window.setTimeout(() => restore(tries + 1), 50);
            }
          }, delay);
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
      window.clearTimeout(restoreScrollTimer);
      cancelAnimationFrame(raf);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [family, prefsScope, scrollRootSelector, mode]);

  useEffect(() => {
    if (!prefsReady) return;
    if (prefsOwnerRef.current !== prefsScope) return;
    const next: ReaderPrefs = {
      ...prefs,
      openChapterIds:
        mode === 'accordion' && openChapterIds
          ? openChapterIds.filter((id) => chapterIds.includes(id))
          : prefs.openChapterIds,
    };
    writePrefs(family, prefsScope, next);
    applyVisualPrefs(scrollRootSelector, next);
  }, [prefs, prefsReady, prefsScope, family, scrollRootSelector, mode, openChapterIds, chapterIds]);

  // Apply night/type immediately on toggle (do not wait for ownership).
  useEffect(() => {
    applyVisualPrefs(scrollRootSelector, prefs);
  }, [prefs.night, prefs.typeStep, scrollRootSelector]);

  useEffect(() => {
    if (!prefsReady) return;
    const scopeAtBind = prefsScope;
    let timer = 0;
    const writeScroll = (y: number) => {
      if (prefsOwnerRef.current !== scopeAtBind) return;
      const currentPrefs = readPrefs(family, scopeAtBind, chapterIds);
      writePrefs(family, scopeAtBind, { ...currentPrefs, scrollY: y });
      setPrefs((prev) => (prev.scrollY === y ? prev : { ...prev, scrollY: y }));
    };
    const persist = () => {
      writeScroll(Math.max(0, Math.round(window.scrollY)));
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
      if (prefsOwnerRef.current === scopeAtBind) {
        const y = Math.max(0, Math.round(window.scrollY));
        const currentPrefs = readPrefs(family, scopeAtBind, chapterIds);
        writePrefs(family, scopeAtBind, { ...currentPrefs, scrollY: y });
      }
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('pagehide', persistNow);
      document.removeEventListener('visibilitychange', onHide);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prefsReady, prefsScope, family]);

  useEffect(() => {
    const onScroll = () => {
      const mid = window.innerHeight * 0.4;
      let foundIndex = -1;
      chapters.forEach((chapter, index) => {
        const el = document.getElementById(chapter.elementId);
        if (!el) return;
        if (mode === 'accordion' && openChapterIds && !openChapterIds.includes(chapter.id)) {
          return;
        }
        if (el.getBoundingClientRect().top < mid) foundIndex = index;
      });
      if (foundIndex < 0 && mode === 'accordion') {
        for (let i = 0; i < chapters.length; i += 1) {
          const chapter = chapters[i]!;
          if (openChapterIds && !openChapterIds.includes(chapter.id)) continue;
          const el = document.getElementById(chapter.elementId);
          if (el && el.getBoundingClientRect().bottom > 80) {
            foundIndex = i;
            break;
          }
        }
      }
      const found = foundIndex >= 0 ? chapters[foundIndex]!.id : null;
      setActiveId(found);
      let fraction = 0;
      if (foundIndex >= 0) {
        const startEl = document.getElementById(chapters[foundIndex]!.elementId);
        const endEl =
          foundIndex < chapters.length - 1
            ? document.getElementById(chapters[foundIndex + 1]!.elementId)
            : document.querySelector<HTMLElement>('footer');
        if (startEl) {
          const a = startEl.getBoundingClientRect().top;
          const b = endEl?.getBoundingClientRect().top ?? document.documentElement.scrollHeight;
          fraction = Math.max(0, Math.min(1, (mid - a) / Math.max(1, b - a)));
        }
      }
      setProgress(foundIndex < 0 ? 0 : ((foundIndex + fraction) * 100) / chapters.length);

      let coverBlocked = false;
      if (coverMetaSelector) {
        const coverMeta = document.querySelector<HTMLElement>(coverMetaSelector);
        if (coverMeta) {
          const r = coverMeta.getBoundingClientRect();
          const dockReserve = 148;
          coverBlocked =
            r.bottom > window.innerHeight - dockReserve && r.top < window.innerHeight && r.bottom > 0;
        }
      }
      // Accordion readers often start above chapters — still show dock after modest scroll.
      setVisible(!coverBlocked && (foundIndex >= 0 || window.scrollY > 24 || mode === 'accordion'));
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, [chapters, coverMetaSelector, mode, openChapterIds]);

  // TOC dialog: focus first item, Escape, focus trap, body scroll lock.
  // Opener is always the index button — do not rebind return target when chapter deps change.
  useEffect(() => {
    if (!indexOpen) return;
    const opener = indexBtnRef.current;
    const body = document.body;
    const prevOverflow = body.style.overflow;
    body.style.overflow = 'hidden';
    window.requestAnimationFrame(() => {
      firstItemRef.current?.focus({ preventScroll: true });
    });

    const closeToOpener = () => {
      setIndexOpen(false);
      window.requestAnimationFrame(() => {
        opener?.focus({ preventScroll: true });
      });
    };

    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        closeToOpener();
        return;
      }
      if (event.key === 'Tab' && dialogRef.current) {
        const focusables = [
          ...dialogRef.current.querySelectorAll<HTMLElement>(
            'button:not([disabled]), [href], input, select, textarea, [tabindex]:not([tabindex="-1"])',
          ),
        ].filter((el) => !el.hasAttribute('disabled') && el.tabIndex !== -1);
        if (!focusables.length) return;
        const first = focusables[0]!;
        const last = focusables[focusables.length - 1]!;
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKey);
    };
  }, [indexOpen]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (indexOpen) return;
      if (event.target instanceof HTMLElement) {
        const tag = event.target.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA' || event.target.isContentEditable) return;
      }
      if (event.key === 'j' || event.key === 'J') {
        if (nextChapter) onNavigateChapter(nextChapter.id);
      }
      if (event.key === 'k' || event.key === 'K') {
        if (prevChapter) onNavigateChapter(prevChapter.id);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [nextChapter, prevChapter, onNavigateChapter, indexOpen]);

  return (
    <>
      <nav
        className={`${styles.dock}${visible ? ` ${styles.dockOn}` : ''}`}
        aria-label={ariaLabel}
        data-m55-reader-dock="true"
      >
        <button
          type="button"
          ref={indexBtnRef}
          className={styles.indexBtn}
          aria-label="目次を開く"
          aria-haspopup="dialog"
          aria-expanded={indexOpen}
          onClick={() => setIndexOpen(true)}
        >
          <span className={styles.indexIcon} aria-hidden>
            ☰
          </span>
          <span className={styles.indexLabel}>{indexTitle}</span>
        </button>
        <button
          type="button"
          className={styles.nextBtn}
          aria-label="前の章へ"
          disabled={!prevChapter}
          onClick={() => {
            if (prevChapter) onNavigateChapter(prevChapter.id);
          }}
        >
          ←
        </button>
        <div className={styles.now}>
          <span>{current ? `${current.no} ${current.title}` : indexTitle}</span>
          <svg className={styles.pos} viewBox="0 0 100 12" preserveAspectRatio="none" aria-hidden>
            <path d="M0 6H100" />
            {chapters.map((chapter, index) => (
              <path key={chapter.id} d={`M${((index + 0.5) * 100) / chapters.length} 1V11`} />
            ))}
            <path className={styles.gone} d={`M0 6H${progress.toFixed(1)}`} />
          </svg>
        </div>
        <button
          type="button"
          className={styles.nextBtn}
          aria-label="次の章へ"
          disabled={!nextChapter}
          onClick={() => {
            if (nextChapter) onNavigateChapter(nextChapter.id);
          }}
        >
          →
        </button>
        <div className={styles.tools} role="group" aria-label="読書の表示">
          <button
            type="button"
            className={styles.tool}
            aria-pressed={prefs.night}
            aria-label="夜の表示"
            onClick={() => setPrefs((prev) => ({ ...prev, night: !prev.night }))}
          >
            夜
          </button>
          <button
            type="button"
            className={styles.tool}
            aria-label={`文字サイズ ${TYPE_LABELS[prefs.typeStep]}`}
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
            className={styles.tool}
            aria-pressed={Boolean(activeId && prefs.bookmarkId === activeId)}
            aria-label={activeId && prefs.bookmarkId === activeId ? 'しおりを外す' : 'しおりを挟む'}
            onClick={() => {
              if (!activeId) return;
              setPrefs((prev) => ({
                ...prev,
                bookmarkId: prev.bookmarkId === activeId ? null : activeId,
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
          className={styles.scrim}
          role="presentation"
          onClick={() => {
            setIndexOpen(false);
            window.requestAnimationFrame(() => {
              indexBtnRef.current?.focus({ preventScroll: true });
            });
          }}
        >
          <dialog
            ref={dialogRef}
            className={styles.dialog}
            open
            aria-labelledby={dialogTitleId}
            onClick={(event) => event.stopPropagation()}
          >
            <div className={styles.dialogTop}>
              <h2 id={dialogTitleId}>{indexTitle}</h2>
              <button
                type="button"
                className={styles.closeBtn}
                onClick={() => {
                  setIndexOpen(false);
                  window.requestAnimationFrame(() => {
                    indexBtnRef.current?.focus({ preventScroll: true });
                  });
                }}
              >
                閉じる
              </button>
            </div>
            <ol className={styles.list}>
              {chapters.map((chapter, index) => (
                <li key={chapter.id}>
                  <button
                    type="button"
                    ref={index === 0 ? firstItemRef : undefined}
                    className={styles.item}
                    aria-current={activeId === chapter.id ? 'location' : undefined}
                    onClick={() => {
                      setIndexOpen(false);
                      onNavigateChapter(chapter.id);
                      // Navigate may focus the chapter on a later frame — restore opener after that.
                      window.setTimeout(() => {
                        indexBtnRef.current?.focus({ preventScroll: true });
                      }, 60);
                    }}
                  >
                    {chapter.img ? <img src={chapter.img} alt="" /> : <span />}
                    <b>
                      <em>{chapter.no}</em>
                      {chapter.title}
                    </b>
                  </button>
                </li>
              ))}
            </ol>
          </dialog>
        </div>
      ) : null}
    </>
  );
}
