'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import WaitScene from '../experience/WaitScene';
import styles from './PaidDtrAnalysisLoading.module.css';

const SLOW_WAIT_COPY = '少しお時間をいただいています';

const CHAPTERS = [
  { num: 'Ⅰ', label: '輪郭' },
  { num: 'Ⅱ', label: '構造' },
  { num: 'Ⅲ', label: '無理' },
  { num: 'Ⅳ', label: '扱い方' },
] as const;

const PREVIEW_LINES = [
  '日常で出やすい傾向…',
  '構造と無理の整理…',
  '戻し方と使い方…',
] as const;

const SLOW_MSG_MS = 7200;

function stepCopy(nickname: string, processingComplete: boolean): string {
  const nick = nickname.trim() || 'あなた';
  const lines = [
    `${nick}さんのプレミアムレポートを準備しています`,
    '生年月日から輪郭を呼び出しています',
    '4つの章に構成しています',
    '日常の傾向をプレミアムレポートにまとめています',
  ] as const;
  if (processingComplete) {
    return `${nick}さんのプレミアムレポートが整いました`;
  }
  return lines[0];
}

type Props = {
  open: boolean;
  nickname: string;
  birthDate: string;
  processingComplete: boolean;
  supportUrl?: string;
  /** Masked support reference only — never a raw Checkout Session id. */
  recoveryRef?: string | null;
  onComplete: () => void;
};

export default function PaidDtrAnalysisLoading({
  open,
  nickname,
  birthDate,
  processingComplete,
  supportUrl,
  recoveryRef,
  onComplete,
}: Props) {
  const id = useId();
  const labelId = `${id}-label`;
  const [portalReady, setPortalReady] = useState(false);
  const [showSlowMsg, setShowSlowMsg] = useState(false);
  const onCompleteRef = useRef(onComplete);
  const finishedRef = useRef(false);

  useEffect(() => {
    onCompleteRef.current = onComplete;
  }, [onComplete]);

  useEffect(() => {
    setPortalReady(true);
  }, []);

  useEffect(() => {
    if (!open) {
      setShowSlowMsg(false);
      finishedRef.current = false;
      return;
    }
    const timer = window.setTimeout(() => setShowSlowMsg(true), SLOW_MSG_MS);
    return () => window.clearTimeout(timer);
  }, [open]);

  useEffect(() => {
    if (!open || !processingComplete || finishedRef.current) return;
    finishedRef.current = true;
    onCompleteRef.current();
  }, [open, processingComplete]);

  if (!portalReady || !open) return null;

  const statusLabel = stepCopy(nickname, processingComplete);
  const dateLabel = birthDate.trim().slice(0, 10);

  return createPortal(
    <div
      className={styles.root}
      role="region"
      aria-busy={processingComplete ? 'false' : 'true'}
      aria-labelledby={labelId}
      data-m55-brand="overlap"
      data-scene={processingComplete ? 4 : 0}
      data-testid="m55-paid-dtr-analysis-loading"
    >
      <div className={styles.panel}>
        <WaitScene
          kind="self-premium"
          finished={processingComplete}
          slow={showSlowMsg}
          label={statusLabel}
        />
        <p id={labelId} className={styles.stepText} aria-live="polite" aria-atomic="true">
          {statusLabel}
        </p>
        {nickname.trim() ? <p className={styles.nickLine}>{nickname.trim()}</p> : null}
        {dateLabel ? <p className={styles.dateReadable}>{dateLabel}</p> : null}
        <span hidden>
          {CHAPTERS.map((chapter) => chapter.label).join('')}
          {PREVIEW_LINES.join('')}
        </span>
        {showSlowMsg && !processingComplete ? (
          <p className={styles.slowMsg} aria-live="polite">
            {SLOW_WAIT_COPY}
            {supportUrl ? (
              <>
                {' '}
                <a href={supportUrl} style={{ color: '#6b5fa8', textDecoration: 'underline' }}>
                  サポート
                </a>
                からお問い合わせください。
              </>
            ) : null}
            {recoveryRef ? (
              <span style={{ display: 'block', marginTop: 4, fontSize: 11, overflowWrap: 'anywhere' }}>
                お控え: {recoveryRef}
              </span>
            ) : null}
          </p>
        ) : null}
      </div>
    </div>,
    document.body,
  );
}
