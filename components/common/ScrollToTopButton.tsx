'use client';

import { useEffect, useRef, useState } from 'react';
import styles from './ScrollToTopButton.module.css';

const SHOW_THRESHOLD = 600; // px from top
const PAID_BRIDGE_PRIMARY_SELECTOR = '[data-testid="m55-paid-bridge-primary"]';
const FLOAT_SUPPRESS_SELECTOR = '[data-m55-float-suppress="true"]';
/** Match CorePremiumStickyCta — suppress rail before CTA enters reading area. */
const PAID_BRIDGE_PRIMARY_IO: IntersectionObserverInit = {
  root: null,
  threshold: 0.08,
  rootMargin: '0px 0px -6% 0px',
};

function scrollToTopBehavior(): ScrollBehavior {
  if (
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  ) {
    return 'auto';
  }
  return 'smooth';
}

export function ScrollToTopButton() {
  const [scrollVisible, setScrollVisible] = useState(false);
  const [ctaIntersecting, setCtaIntersecting] = useState(false);
  /**
   * Track the element that last fired a scroll so we can scroll it back to 0.
   * null  → use window (document-level scroll)
   * other → inner overflow container (ShellLayout .main, etc.)
   */
  const scrollTargetRef = useRef<Element | null>(null);

  useEffect(() => {
    const onScroll = (e: Event) => {
      const target = e.target;
      let scrollTop: number;

      if (
        !target ||
        target === document ||
        target === document.documentElement ||
        target === document.body
      ) {
        // Window / document scroll
        scrollTop =
          window.scrollY ||
          document.documentElement.scrollTop ||
          document.body.scrollTop ||
          0;
        scrollTargetRef.current = null;
      } else {
        // Inner overflow container (ShellLayout .main, DTR wrapper, etc.)
        scrollTop = (target as Element).scrollTop;
        scrollTargetRef.current = target as Element;
      }

      setScrollVisible(scrollTop > SHOW_THRESHOLD);
    };

    /**
     * capture: true intercepts scroll events on ANY descendant element
     * (scroll does not bubble, but capture phase travels down to the target).
     * This covers both window scroll and inner-container scroll in one listener.
     */
    document.addEventListener('scroll', onScroll, { passive: true, capture: true });
    return () => document.removeEventListener('scroll', onScroll, { capture: true });
  }, []);

  useEffect(() => {
    let mounted = true;
    let observer: IntersectionObserver | null = null;
    let observedTargets: Element[] = [];

    const disconnectObserver = () => {
      observer?.disconnect();
      observer = null;
      observedTargets = [];
    };

    const intersecting = new Set<Element>();

    const attachObserver = (targets: Element[]) => {
      if (
        observedTargets.length === targets.length &&
        observedTargets.every((node, index) => node === targets[index])
      ) {
        return;
      }
      disconnectObserver();
      intersecting.clear();
      observedTargets = targets;
      observer = new IntersectionObserver(
        (entries) => {
          if (!mounted) return;
          for (const entry of entries) {
            if (entry.isIntersecting) intersecting.add(entry.target);
            else intersecting.delete(entry.target);
          }
          setCtaIntersecting(intersecting.size > 0);
        },
        PAID_BRIDGE_PRIMARY_IO,
      );
      for (const target of targets) observer.observe(target);
    };

    const syncTarget = () => {
      const paidBridge = document.querySelector(PAID_BRIDGE_PRIMARY_SELECTOR);
      const suppress = Array.from(document.querySelectorAll(FLOAT_SUPPRESS_SELECTOR)).filter(
        (node): node is Element => node instanceof Element,
      );
      const targets = [
        ...(paidBridge instanceof Element ? [paidBridge] : []),
        ...suppress,
      ];
      if (targets.length > 0) {
        attachObserver(targets);
        return;
      }
      disconnectObserver();
      intersecting.clear();
      if (mounted) setCtaIntersecting(false);
    };

    syncTarget();
    const mutationObserver = new MutationObserver(syncTarget);
    mutationObserver.observe(document.body, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ['data-testid', 'data-m55-float-suppress'],
    });

    return () => {
      mounted = false;
      mutationObserver.disconnect();
      disconnectObserver();
    };
  }, []);

  const visible = scrollVisible && !ctaIntersecting;

  const handleClick = () => {
    const behavior = scrollToTopBehavior();
    const target = scrollTargetRef.current;
    if (target) {
      target.scrollTo({ top: 0, behavior });
    } else {
      window.scrollTo({ top: 0, behavior });
    }
  };

  return (
    <button
      type="button"
      onClick={handleClick}
      className={`${styles.btn}${visible ? ` ${styles.btnVisible}` : ''}`}
      data-m55-print-hide
      data-testid="m55-scroll-to-top"
      aria-label="ページ上部へ戻る"
      aria-hidden={!visible}
      tabIndex={visible ? 0 : -1}
    >
      <svg
        viewBox="0 0 20 20"
        fill="none"
        aria-hidden="true"
        focusable="false"
        className={styles.icon}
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
