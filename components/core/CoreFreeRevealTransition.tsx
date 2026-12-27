'use client';

import { useEffect } from 'react';
import WaitScene from '../experience/WaitScene';
import styles from './CoreExperience.module.css';

type Props = {
  onComplete: () => void;
  /** Public trait name for branded reveal — never DOB/answers. */
  traitNameJa?: string;
};

/**
 * Free-result handoff. The answers are already complete, so the result opens
 * immediately. The scene plays only the finishing pose and never holds the page.
 */
export default function CoreFreeRevealTransition({ onComplete, traitNameJa }: Props) {
  const phases = [
    '5つの回答が揃いました',
    '生年月日の土台と、いまの5つの回答を重ねています。',
    traitNameJa ? `あなたの資質は『${traitNameJa}』` : '無料結果ができました',
  ] as const;

  useEffect(() => {
    onComplete();
    // Intentionally once on mount — parent handlers are flight-guarded.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const lead = phases[2];
  const sub = 'あなた向けの結果カードを開きます。';
  const reduced =
    typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  return (
    <section
      className={`${styles.section} ${styles.coreSectionSurface} ${styles.freeRevealTransition}`}
      aria-live="polite"
      aria-busy="false"
      data-testid="m55-free-reveal-transition"
      data-reduced-motion={reduced ? 'true' : 'false'}
    >
      <WaitScene kind="self-free" finished label={lead} />
      <p className={styles.freeRevealTransitionLead}>{lead}</p>
      <p className={styles.freeRevealTransitionSub}>{sub}</p>
      {traitNameJa ? (
        <p className={styles.freeRevealTraitMark} data-testid="m55-free-reveal-trait">
          {traitNameJa}
        </p>
      ) : null}
    </section>
  );
}
