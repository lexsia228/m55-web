'use client';

import type React from 'react';
import { useEffect, useRef } from 'react';
import { usePathname } from 'next/navigation';
import { PublicHeaderContainer } from '../../components/shell/PublicHeaderContainer';
import { PublicFooter } from './PublicFooter';
import styles from './PublicShell.module.css';
import typography from './PublicTypography.module.css';
import '../../lib/m55/commercialUx/publicPrint.css';
import '../../lib/m55/commercialUx/experience/experienceControlPlane.css';
import '../../lib/m55/commercialUx/premiumExperience/premiumExperience.css';
import {
  experienceArchetypeContract,
  resolveExperienceArchetype,
} from '../../lib/m55/commercialUx/experience';
import { resolveBrandExperienceScope } from '../../lib/m55/commercialUx/experience/experienceTokens';

export function PublicShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() ?? '/';
  const archetype = resolveExperienceArchetype({ pathname });
  const contract = experienceArchetypeContract(archetype);
  const brand = resolveBrandExperienceScope(pathname);
  const pageRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (pathname !== '/dtr/lp') return;
    const page = pageRef.current;
    const nodes = Array.from(document.querySelectorAll<HTMLElement>('[data-m55-rv]'));
    const litNodes = Array.from(document.querySelectorAll<HTMLElement>('[data-m55-lit]'));
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const canHover = window.matchMedia('(hover: hover)').matches;
    const reveal = (node: HTMLElement) => node.classList.add('m55-rv-in');

    // Sales bands must stay readable without waiting for scroll/intersection.
    nodes.forEach((node) => {
      if (node.dataset.m55RvCritical === 'true') reveal(node);
    });

    if (calm || typeof IntersectionObserver === 'undefined') {
      nodes.forEach(reveal);
    }

    // Arm hiding only after JS is alive, so first paint and failed hydration keep sales copy visible.
    if (page) page.dataset.m55RvArmed = 'true';

    let io: IntersectionObserver | null = null;
    if (!calm && typeof IntersectionObserver !== 'undefined' && nodes.length > 0) {
      io = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (!entry.isIntersecting) return;
            reveal(entry.target as HTMLElement);
            io?.unobserve(entry.target);
          });
        },
        { threshold: 0.08, rootMargin: '12% 0px 12% 0px' },
      );
      nodes.forEach((node) => {
        if (node.classList.contains('m55-rv-in')) return;
        io?.observe(node);
      });
    }

    // Failsafe is backup only — never the sole path for sales copy.
    const failsafe = window.setTimeout(() => {
      nodes.forEach(reveal);
    }, 900);

    const litCleanups: Array<() => void> = [];
    // Original m55.js: pointer updates CSS vars on .lit without React re-render.
    if (!calm && canHover) {
      litNodes.forEach((el) => {
        const onMove = (event: PointerEvent) => {
          const box = el.getBoundingClientRect();
          el.dataset.m55LitOn = 'true';
          el.style.setProperty('--mx', `${event.clientX - box.left}px`);
          el.style.setProperty('--my', `${event.clientY - box.top}px`);
        };
        const onLeave = () => {
          delete el.dataset.m55LitOn;
        };
        el.addEventListener('pointermove', onMove);
        el.addEventListener('pointerleave', onLeave);
        litCleanups.push(() => {
          el.removeEventListener('pointermove', onMove);
          el.removeEventListener('pointerleave', onLeave);
          delete el.dataset.m55LitOn;
          el.style.removeProperty('--mx');
          el.style.removeProperty('--my');
        });
      });
    }

    return () => {
      window.clearTimeout(failsafe);
      io?.disconnect();
      litCleanups.forEach((fn) => fn());
      if (page) delete page.dataset.m55RvArmed;
    };
  }, [pathname]);

  return (
    <div
      ref={pageRef}
      className={`${styles.page} ${typography.root}`}
      data-m55-public-shell
      data-m55-pathname={pathname}
      data-m55-archetype={archetype}
      data-m55-print-mode={contract.printMode}
      data-m55-ecp="v2"
      {...(brand ? { 'data-m55-brand': brand } : {})}
    >
      <PublicHeaderContainer />
      <main className={styles.main}>
        <div className={`${styles.inner} m55-exp-inner`}>{children}</div>
        <PublicFooter />
      </main>
    </div>
  );
}
