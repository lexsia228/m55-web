'use client';

import { useEffect, useRef } from 'react';
import {
  WAIT_SCENE_BEAT_MS,
  WAIT_SCENE_FACE_POINTS,
  WAIT_SCENE_LIGHT_PASS_CAP,
  WAIT_SCENE_SLOW_BEAT_MS,
  waitSceneKindIndex,
  type WaitSceneKind,
} from './waitSceneModel';
import styles from './WaitScene.module.css';

type Props = {
  kind: WaitSceneKind;
  finished: boolean;
  paused?: boolean;
  pay?: boolean;
  slow?: boolean;
  label: string;
};

function stillMotion(): boolean {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function cqh(n: number): string {
  return `${n.toFixed(2)}cqh`;
}

function rnd(i: number): number {
  const x = Math.sin(i * 127.1 + 11.7) * 43758.5453;
  return x - Math.floor(x);
}

function shot(root: HTMLElement, selector: string, frames: Keyframe[], duration: number, delay = 0) {
  if (stillMotion()) return;
  root.querySelectorAll<HTMLElement>(selector).forEach((node, i) => {
    node.animate(frames, { duration, delay: delay + i * 110, easing: 'ease-in-out' });
  });
}

function playPass(root: HTMLElement, ms: number, opacity: number, delay = 0) {
  shot(
    root,
    `.${styles.ray}`,
    [
      { transform: 'translateX(-45%)', opacity: 0 },
      { opacity, offset: 0.3 },
      { opacity, offset: 0.65 },
      { transform: 'translateX(45%)', opacity: 0 },
    ],
    ms,
    delay,
  );
}

function playGlow(root: HTMLElement, peak: number, ms: number, from: number, to: number, delay = 0) {
  shot(
    root,
    `.${styles.meet}`,
    [
      { opacity: 0, transform: `scale(${from})` },
      { opacity: peak, offset: 0.45 },
      { opacity: 0, transform: `scale(${to})` },
    ],
    ms,
    delay,
  );
}

/** One closing light when the real result is ready. */
function playFinish(root: HTMLElement, kindIndex: number) {
  if (kindIndex === 0) playPass(root, 1300, 1, 430);
  if (kindIndex === 1) playGlow(root, 0.5, 1000, 0.9, 1.5, 380);
  if (kindIndex === 2) playGlow(root, 1, 1500, 0.35, 1.5, 330);
  if (kindIndex === 3) playGlow(root, 0.6, 1200, 0.8, 1.7, 420);
  if (kindIndex === 4) {
    shot(root, `.${styles.gut}`, [{ opacity: 0 }, { opacity: 0.95, offset: 0.35 }, { opacity: 0 }], 1200, 620);
  }
}

/**
 * Material waiting scene. It follows real unfinished/finished state.
 * Completion is never delayed for the motion.
 */
export default function WaitScene({ kind, finished, paused = false, pay = false, slow = false, label }: Props) {
  const rootRef = useRef<HTMLDivElement>(null);
  const beatsRef = useRef(0);
  const slowRef = useRef(slow);
  const kindIndex = waitSceneKindIndex(kind);

  useEffect(() => {
    slowRef.current = slow;
  }, [slow]);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const timers: number[] = [];
    const later = (fn: () => void, ms: number) => {
      timers.push(window.setTimeout(fn, ms));
    };
    const stop = () => {
      timers.forEach((id) => window.clearTimeout(id));
    };

    // Every change starts from the current pose. The opening pose is used once, on first mount.
    const from = root.dataset.s ?? 'before';
    if (from === 'before') void root.offsetWidth;

    if (finished) {
      if (from !== 'done') {
        root.dataset.s = 'done';
        playFinish(root, kindIndex);
      }
      return stop;
    }
    if (pay || paused) {
      root.dataset.s = pay ? 'pay' : 'paused';
      return stop;
    }

    const beat = () => {
      if (root.dataset.s !== 'hold' || stillMotion()) return;
      if (!document.hidden) {
        beatsRef.current += 1;
        root.dataset.b = String(beatsRef.current % 2);
        playPass(root, kindIndex === 0 ? 2300 : 1900, kindIndex === 0 ? 0.55 : 0.5);
        if (kindIndex === 2) playGlow(root, 0.5, 2300, 0.5, 0.95);
      }
      if (beatsRef.current < WAIT_SCENE_LIGHT_PASS_CAP) {
        later(beat, slowRef.current ? WAIT_SCENE_SLOW_BEAT_MS : WAIT_SCENE_BEAT_MS);
      }
    };
    const hold = () => {
      root.dataset.s = 'hold';
      beat();
    };

    if (stillMotion() || from === 'paused' || from === 'hold') {
      hold();
    } else {
      root.dataset.s = 'gather';
      later(hold, kindIndex === 4 ? 3500 : 2700);
    }
    return stop;
  }, [finished, paused, pay, kindIndex]);

  return (
    <div
      ref={rootRef}
      className={styles.scene}
      data-m55-wait-scene={kind}
      data-s="before"
      data-b="0"
      role="status"
      aria-live="polite"
      aria-label={label}
    >
      <div className={styles.air} />
      <div className={styles.stage}>{renderScene(kind)}</div>
    </div>
  );
}

function renderScene(kind: WaitSceneKind) {
  if (kind === 'self-free') return <SelfFreeScene />;
  if (kind === 'pair-free') return <PairFreeScene />;
  if (kind === 'self-premium') return <SelfBookScene />;
  if (kind === 'pair-premium') return <PairBookScene />;
  return <AddPageScene />;
}

function SelfFreeScene() {
  const id = 'translate3d(0,0,0)';
  return (
    <div className={styles.face}>
      <div
        className={`${styles.m} ${styles.f} ${styles.base}`}
        style={{ ['--a' as string]: id, ['--b' as string]: id, ['--d' as string]: id, ['--q' as string]: 0.13, ['--e' as string]: 1 }}
      />
      <div
        className={`${styles.m} ${styles.f} ${styles.washi}`}
        style={{
          ['--a' as string]: 'translate3d(17cqh,-4cqh,0) scale(1.12)',
          ['--b' as string]: 'translate3d(3.6cqh,-1.2cqh,0) scale(1.03)',
          ['--c' as string]: 'translate3d(1.5cqh,.4cqh,0) scale(1.015)',
          ['--d' as string]: id,
          ['--p' as string]: 'translate3d(7cqh,-2cqh,0) scale(1.04)',
          ['--q' as string]: 0.34,
          ['--e' as string]: 0,
          ['--w' as string]: '.15s',
        }}
      />
      <div
        className={`${styles.m} ${styles.f} ${styles.veil}`}
        style={{
          ['--a' as string]: 'translate3d(-18cqh,5cqh,0) scale(1.14)',
          ['--b' as string]: 'translate3d(-3.4cqh,1.8cqh,0) scale(1.05)',
          ['--c' as string]: 'translate3d(-1cqh,-1cqh,0) scale(1.03)',
          ['--d' as string]: id,
          ['--p' as string]: 'translate3d(-6cqh,3cqh,0) scale(1.05)',
          ['--q' as string]: 0.85,
          ['--e' as string]: 0,
          ['--w' as string]: '.3s',
        }}
      />
      <div
        className={`${styles.m} ${styles.f} ${styles.washi}`}
        style={{
          ['--a' as string]: 'translate3d(-13cqh,2cqh,0) scale(1.08)',
          ['--b' as string]: 'translate3d(-2cqh,.6cqh,0)',
          ['--c' as string]: 'translate3d(-1.1cqh,-.4cqh,0)',
          ['--d' as string]: id,
          ['--p' as string]: 'translate3d(-5cqh,1cqh,0)',
          ['--q' as string]: 0.46,
          ['--e' as string]: 0,
          ['--w' as string]: '.45s',
        }}
      />
      <div className={styles.sheen}>
        <div className={styles.ray} />
      </div>
      {WAIT_SCENE_FACE_POINTS.map(([x, y], i) => {
        const r = rnd(i);
        const q = rnd(i + 90);
        const t = rnd(i + 300);
        const big = i % 6 === 0;
        return (
          <div
            key={`${x}-${y}`}
            className={`${styles.m} ${styles.f} ${styles.dot}`}
            style={{
              left: `${x * 100}%`,
              top: `${y * 100}%`,
              ['--z' as string]: cqh(big ? 3.4 : 1.3 + t * 1.1),
              ['--a' as string]: `translate3d(${cqh(-26 + r * 92)},${cqh(-34 + q * 70)},0) scale(.5)`,
              ['--b' as string]: `translate3d(${cqh(-3.6 * r - 0.3)},${cqh((q - 0.5) * 4.4)},0)`,
              ['--c' as string]: `translate3d(${cqh(-1.4 * q)},${cqh((r - 0.5) * 2.6)},0)`,
              ['--d' as string]: 'translate3d(0,0,0) scale(.7)',
              ['--p' as string]: `translate3d(${cqh(-7 * r - 1)},${cqh((q - 0.5) * 11)},0)`,
              ['--q' as string]: (0.5 + 0.5 * t).toFixed(2),
              ['--e' as string]: 0,
              ['--w' as string]: `${(i / WAIT_SCENE_FACE_POINTS.length) * 0.75 + 0.1}s`,
            }}
          />
        );
      })}
    </div>
  );
}

function PairFreeScene() {
  return (
    <>
      <div className={styles.flat}>
        <PairSide side="l" />
        <PairSide side="r" />
      </div>
      <div className={styles.lens} />
      <div className={`${styles.glow} ${styles.meet}`} />
    </>
  );
}

function PairSide({ side }: { side: 'l' | 'r' }) {
  const a = side === 'l' ? -1 : 1;
  return (
    <div
      className={`${styles.pw} ${side === 'l' ? styles.pwL : styles.pwR} ${styles.m}`}
      style={{
        ['--a' as string]: `perspective(190cqh) translate3d(${cqh(a * 62)},3cqh,-46cqh) rotateY(${-a * 58}deg)`,
        ['--b' as string]: `perspective(190cqh) translate3d(${cqh(a * 15)},0,-4cqh) rotateY(${-a * 27}deg)`,
        ['--c' as string]: `perspective(190cqh) translate3d(${cqh(a * 11)},0,0) rotateY(${-a * 19}deg)`,
        ['--p' as string]: `perspective(190cqh) translate3d(${cqh(a * 23)},0,-10cqh) rotateY(${-a * 32}deg)`,
        ['--d' as string]: 'perspective(190cqh) translate3d(0,0,0) rotateY(0deg)',
      }}
    >
      {[0, 1, 2].map((i) => (
        <i
          key={i}
          className={`${styles.m} ${styles.f}`}
          style={{
            backgroundImage: `url(/m55-art/motion/p${side}${i}.webp)`,
            ['--a' as string]: `translate3d(${cqh(a * i * 7)},0,${cqh(i * 7)})`,
            ['--b' as string]: `translate3d(${cqh(a * (1.2 + i * 2.2))},0,${cqh(i * 3.2)})`,
            ['--c' as string]: `translate3d(${cqh(a * i * 0.9)},0,${cqh(i * 2)})`,
            ['--p' as string]: `translate3d(${cqh(a * (1.2 + i * 2.2))},0,0)`,
            ['--d' as string]: 'translate3d(0,0,0)',
            ['--q' as string]: side === 'r' && i === 0 ? 0.93 : 1,
            ['--e' as string]: side === 'r' && i === 0 ? 0.93 : 1,
            ['--w' as string]: `${i * 0.12}s`,
          }}
        />
      ))}
    </div>
  );
}

function SelfBookScene() {
  return (
    <>
      <div className={styles.floor} />
      <div
        className={`${styles.rig} ${styles.m}`}
        style={{
          ['--a' as string]: 'rotateX(64deg) rotateZ(-46deg)',
          ['--b' as string]: 'rotateX(57deg) rotateZ(-33deg)',
          ['--c' as string]: 'rotateX(55deg) rotateZ(-27deg)',
          ['--d' as string]: 'rotateX(3deg) rotateY(-17deg) scale(1.3)',
        }}
      >
        {[0, 1, 2, 3].map((i) => {
          const z = 3 - i;
          const o = i - 1.5;
          return (
            <div
              key={i}
              className={`${styles.sh} ${styles.m} ${styles.f}`}
              style={{
                backgroundImage: `url(/m55-art/motion/s${i + 1}.webp)`,
                ['--a' as string]: `translate3d(${cqh(o * 9)},${cqh(4 + o * 4)},${cqh(z * 24 - 4)}) rotateZ(${(o * 7).toFixed(1)}deg)`,
                ['--b' as string]: `translate3d(${cqh(o * 1.5)},${cqh(-o * 1.1)},${cqh(z * 15.5 - 14)}) rotateZ(${(o * 2.6).toFixed(1)}deg)`,
                ['--c' as string]: `translate3d(${cqh(o * 0.5)},${cqh(-o * 0.4)},${cqh(z * 12 - 9)}) rotateZ(${(o * 0.8).toFixed(1)}deg)`,
                ['--p' as string]: `translate3d(${cqh(o * 3)},0,${cqh(z * 17 - 16)}) rotateZ(${(o * 5).toFixed(1)}deg)`,
                ['--d' as string]: `translate3d(0,0,${cqh(z * 0.5)})`,
                ['--q' as string]: 0.94,
                ['--w' as string]: `${(i * 0.09).toFixed(2)}s`,
              }}
            >
              <div className={styles.ray} />
            </div>
          );
        })}
        <div
          className={`${styles.sh} ${styles.cov} ${styles.cs} ${styles.m} ${styles.f}`}
          style={{
            ['--a' as string]: 'translate3d(0,0,52cqh) rotateY(-96deg)',
            ['--b' as string]: 'translate3d(0,0,52cqh) rotateY(-96deg)',
            ['--d' as string]: 'translate3d(0,0,2.6cqh)',
            ['--q' as string]: 0.004,
            ['--e' as string]: 1,
            ['--v' as string]: '.14s',
          }}
        >
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <span key={i} className={styles.st} style={{ ['--i' as string]: i, top: `${9 + i * 13.6}%` }} />
          ))}
        </div>
      </div>
      <div className={`${styles.glow} ${styles.meet}`} />
    </>
  );
}

function PairBookScene() {
  const left = ['paper', 'c1', 'c3', 'c4'];
  const right = ['teal', 'c5', 'c6', 'c2'];
  const sheets = [];
  for (let i = 0; i < 4; i += 1) {
    for (const [name, a] of [
      [left[i], -1],
      [right[i], 1],
    ] as const) {
      const o = 3 - i;
      const z = i * 2 + (a < 0 ? 0 : 1);
      const plain = name === 'paper' || name === 'teal';
      sheets.push(
        <div
          key={`${name}-${a}`}
          className={`${styles.sh} ${styles.m} ${styles.f} ${plain ? (name === 'paper' ? styles.paper : styles.teal) : ''}`}
          style={{
            ...(plain ? {} : { backgroundImage: `url(/m55-art/motion/${name}.webp)` }),
            ['--a' as string]: `translate3d(${cqh(a * (46 + o * 16))},${cqh(o * 3)},${cqh(z * 7 - 30)}) rotateY(${-a * 66}deg) rotateZ(${a * 9}deg)`,
            ['--b' as string]: `translate3d(${cqh(a * (11.5 + o * 7.2))},${cqh(o * 1.1)},${cqh(z * 3.6 - 12)}) rotateY(${-a * (26 + o * 5)}deg) rotateZ(${(a * (1.5 + o * 1.7)).toFixed(1)}deg)`,
            ['--c' as string]: `translate3d(${cqh(a * (7.6 + o * 5.8))},${cqh(o * 0.6)},${cqh(z * 2.8 - 9)}) rotateY(${-a * (17 + o * 4)}deg) rotateZ(${(a * (0.6 + o * 1.1)).toFixed(1)}deg)`,
            ['--p' as string]: `translate3d(${cqh(a * (17 + o * 7))},${cqh(o * 1.4)},${cqh(z * 3.6 - 14)}) rotateY(${-a * (30 + o * 4)}deg) rotateZ(${(a * (2 + o * 2)).toFixed(1)}deg)`,
            ['--d' as string]: `translate3d(0,0,${cqh(z * 0.3)})`,
            ['--q' as string]: 1,
            ['--w' as string]: `${(o * 0.1).toFixed(2)}s`,
          }}
        >
          {!plain
            ? [16, 38, 62, 84].map((y) => (
                <span
                  key={y}
                  className={styles.hole}
                  style={{ top: `${y}%`, ...(a < 0 ? { right: '3%' } : { left: '3%' }) }}
                />
              ))
            : null}
          <div className={styles.ray} />
        </div>,
      );
    }
  }
  return (
    <>
      <div className={styles.floor} />
      <div
        className={`${styles.rig} ${styles.m}`}
        style={{
          ['--a' as string]: 'rotateX(20deg)',
          ['--b' as string]: 'rotateX(13deg)',
          ['--c' as string]: 'rotateX(9deg)',
          ['--d' as string]: 'rotateX(3deg) rotateY(-15deg) scale(1.32)',
        }}
      >
        {sheets}
        <div
          className={`${styles.sh} ${styles.cov} ${styles.cp} ${styles.m} ${styles.f}`}
          style={{
            ['--a' as string]: 'translate3d(0,0,3.4cqh) rotateY(-128deg)',
            ['--b' as string]: 'translate3d(0,0,3.4cqh) rotateY(-128deg)',
            ['--d' as string]: 'translate3d(0,0,3.4cqh)',
            ['--q' as string]: 0.004,
            ['--e' as string]: 1,
            ['--v' as string]: '.16s',
          }}
        >
          <svg className={styles.thread} viewBox="0 0 12 112" preserveAspectRatio="none">
            <path
              pathLength={1}
              d="M5 2 V18 L0 21 M5 18 V40 L0 43 M5 40 V62 L0 65 M5 62 V84 L0 87 M5 84 V104 C5 109 8 110 7 116"
            />
          </svg>
        </div>
      </div>
      <div className={`${styles.glow} ${styles.meet}`} />
    </>
  );
}

function AddPageScene() {
  const open = 'scale(.95) rotateX(47deg) translate3d(0,2cqh,0)';
  const lines = (widths: number[], top: number) =>
    widths.map((w, i) => (
      <span key={`${top}-${i}`} className={styles.ln} style={{ ['--i' as string]: i, top: `${top + i * 6.6}%`, width: `${w}%` }} />
    ));
  return (
    <div
      className={`${styles.rig} ${styles.m}`}
      style={{
        ['--a' as string]: 'scale(.95) rotateX(38deg) translate3d(-22cqh,3cqh,0)',
        ['--b' as string]: open,
        ['--c' as string]: `${open} rotateZ(-1.4deg)`,
        ['--d' as string]: 'scale(.95) rotateX(34deg) translate3d(0,1cqh,3cqh)',
      }}
    >
      <div className={`${styles.pg} ${styles.under}`}>
        {lines([58, 66, 62, 66, 40], 16)}
        {lines([66, 60, 66, 48], 56)}
      </div>
      <div
        className={`${styles.turn} ${styles.m}`}
        style={{
          ['--a' as string]: 'translate3d(0,0,.8cqh) rotateY(0deg)',
          ['--b' as string]: 'translate3d(0,0,.8cqh) rotateY(-176deg)',
          ['--c' as string]: 'translate3d(0,0,.8cqh) rotateY(-173deg)',
          ['--d' as string]: 'translate3d(0,0,.6cqh) rotateY(-179deg)',
          ['--w' as string]: '.25s',
        }}
      >
        <b className={styles.cs} />
        <b className={styles.turnIn} />
      </div>
      <div
        className={`${styles.pg} ${styles.newpage} ${styles.m} ${styles.f}`}
        style={{
          ['--a' as string]: 'translate3d(6cqh,-20cqh,46cqh) rotateX(-24deg) rotateZ(8deg)',
          ['--b' as string]: 'translate3d(0,-3cqh,25cqh) rotateX(-9deg) rotateY(-14deg) rotateZ(2deg)',
          ['--c' as string]: 'translate3d(0,-1cqh,17cqh) rotateX(-5deg) rotateY(-20deg)',
          ['--p' as string]: 'translate3d(1cqh,-5cqh,30cqh) rotateX(-15deg) rotateZ(5deg)',
          ['--d' as string]: 'translate3d(0,0,1cqh)',
          ['--q' as string]: 1,
          ['--w' as string]: '1.1s',
        }}
      >
        <div className={styles.newpageBody} />
        <div className={styles.pic} />
        {lines([66, 66, 58, 66, 44], 51)}
        <div className={styles.ray} />
      </div>
      <div className={styles.gut} />
    </div>
  );
}
