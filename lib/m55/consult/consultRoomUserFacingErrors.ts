import { PAID_DTR_CONSULT_ROOM_UI } from '../paidDtrProductCopy';

const ENGLISH_SEND_ERROR_MAP: Record<string, string> = {
  'Ticket consumption failed. Please reload and try again.':
    '保存に失敗しました。ページを再読み込みしてもう一度お試しください。',
  'AI service error. Please try again.':
    '追加読み解きの準備に失敗しました。時間をおいてもう一度お試しください。',
  'Invalid commit response. Please reload and try again.':
    '保存に失敗しました。ページを再読み込みしてもう一度お試しください。',
  Unauthorized: 'サインインの状態を確認してください。',
  'Report context missing. Reload and try again.':
    'レポートの読み込みに失敗しました。ページを再読み込みしてお試しください。',
  'Reply wallet not found. Reload and try again.':
  '追加読み解きの利用情報を確認できませんでした。ページを再読み込みしてお試しください。',
  'Thread not found. Reload and try again.':
  '追加読み解きの読み込みに失敗しました。ページを再読み込みしてお試しください。',
  'AI service is not configured.':
    '追加読み解きの準備に失敗しました。時間をおいてもう一度お試しください。',
};

export function mapConsultRoomSendErrorToUserMessage(
  safeMessage: string | null | undefined,
  apiError: string | null | undefined,
): string {
  const safe = safeMessage?.trim();
  if (safe) return safe;

  const raw = apiError?.trim() ?? '';
  if (!raw) return '送信に失敗しました。時間をおいてもう一度お試しください。';
  if (ENGLISH_SEND_ERROR_MAP[raw]) return ENGLISH_SEND_ERROR_MAP[raw];
  if (/利用枠|追加読み解きの残り|メッセージは|文字|この内容は/.test(raw)) return raw;
  if (/[\u3040-\u30ff\u4e00-\u9fff]/.test(raw)) return raw;
  return '時間をおいてもう一度お試しください。';
}

export function mapConsultRoomLoadErrorToUserMessage(
  apiError: string | null | undefined,
  status: number,
): string {
  if (status === 404) return PAID_DTR_CONSULT_ROOM_UI.loadErrorJa;

  const raw = apiError?.trim() ?? '';
  if (raw === 'Not owned') {
    return 'このプレミアムレポートを開く権限を確認できませんでした。マイページからプレミアムレポートをご確認ください。';
  }
  if (raw === 'Unauthorized') return 'サインインの状態を確認してください。';
  if (raw && /[\u3040-\u30ff\u4e00-\u9fff]/.test(raw)) return raw;

  return PAID_DTR_CONSULT_ROOM_UI.loadErrorJa;
}

export type ConsultSendMarker = {
  idempotencyKey: string;
  reportInstanceId: string | null;
  sentAt: number;
  assistantCount: number;
  consumedCount: number;
};

export type ConsultSendResponseClass = 'accepted' | 'rejected' | 'unresolved';

/** Rejections the server returns before it can save or use a reading. */
const PRE_COMMIT_CONFLICTS = new Set([
  'Report context missing. Reload and try again.',
  'Reply wallet not found. Reload and try again.',
]);

export function classifyConsultSendResponse(
  status: number | null,
  apiError: string | null,
): ConsultSendResponseClass {
  if (status === null) return 'unresolved';
  if (status >= 200 && status < 300) return 'accepted';
  if (status === 409) {
    return apiError && PRE_COMMIT_CONFLICTS.has(apiError) ? 'rejected' : 'unresolved';
  }
  if (status >= 400 && status < 500) return 'rejected';
  return 'unresolved';
}

function countAssistantReplies(messages: ReadonlyArray<{ role: string }>): number {
  return messages.filter((message) => message.role === 'assistant').length;
}

export function isConsultSendCommitted(
  marker: Pick<ConsultSendMarker, 'assistantCount' | 'consumedCount'>,
  room: {
    messages: ReadonlyArray<{ role: string }>;
    wallet?: { consumed_count?: number } | null;
  },
): boolean {
  return (
    countAssistantReplies(room.messages) > marker.assistantCount ||
    (room.wallet?.consumed_count ?? 0) > marker.consumedCount
  );
}

/** Parses the tab-local marker. It never contains the consultation or the reply. */
export function parseConsultSendMarker(raw: string | null): ConsultSendMarker | null {
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as Partial<ConsultSendMarker> | null;
    if (
      !value ||
      typeof value.idempotencyKey !== 'string' ||
      value.idempotencyKey.length < 8 ||
      typeof value.sentAt !== 'number' ||
      typeof value.assistantCount !== 'number' ||
      typeof value.consumedCount !== 'number'
    ) {
      return null;
    }
    return {
      idempotencyKey: value.idempotencyKey,
      reportInstanceId: typeof value.reportInstanceId === 'string' ? value.reportInstanceId : null,
      sentAt: value.sentAt,
      assistantCount: value.assistantCount,
      consumedCount: value.consumedCount,
    };
  } catch {
    return null;
  }
}
