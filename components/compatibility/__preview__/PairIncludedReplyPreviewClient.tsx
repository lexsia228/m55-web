/**
 * Dev-only in-memory fixtures for Pair included-reply visual acceptance.
 * Used only from /dev/synastry-paid-report-preview — no API, DB, or Provider.
 */
import {
  pairIncludedReplyStoredSelectionLabels,
  type PairIncludedReplySelection,
} from '../../../lib/m55/compatibility/compatibilityConsultPrompt';
import type { IncludedReplyRoom } from '../CompatibilityIncludedReplyConsult';

/** Synthetic dev-only id — not a purchaser report id. */
export const PAIR_INCLUDED_REPLY_DEV_FIXTURE_REPORT_ID =
  'a1000000-0000-4000-8000-000000000101';

export type PairIncludedReplyPreviewScenarioId =
  | 'writable'
  | 'used_delivery'
  | 'used_legacy_leak';

export const PAIR_INCLUDED_REPLY_PREVIEW_SCENARIOS: readonly {
  selectId: string;
  scenarioId: PairIncludedReplyPreviewScenarioId;
  label: string;
}[] = [
  {
    selectId: 'included-writable',
    scenarioId: 'writable',
    label: '追加読み解き · 未使用 1/1（Step 1–3）',
  },
  {
    selectId: 'included-used',
    scenarioId: 'used_delivery',
    label: '追加読み解き · 使用済み 0/1（合成納品履歴）',
  },
  {
    selectId: 'included-legacy',
    scenarioId: 'used_legacy_leak',
    label: '追加読み解き · legacy 章ID履歴（表示正規化）',
  },
] as const;

const DEFAULT_SELECTION: PairIncludedReplySelection = {
  replyThemeId: 'relation',
  replyQuestionId: 'relation.distance',
};

const LEGACY_LEAK_RAW =
  '主章であるch_pair_gapでは、相手の意図を確認することが重要であるとされています。';

type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function writableRoom(reportId: string): IncludedReplyRoom {
  return {
    reportId,
    creditsRemaining: 1,
    creditsTotal: 1,
    state: 'writable',
    messages: [],
  };
}

function syntheticCleanAssistantBody(): string {
  const paragraphs = [
    '二人の距離に出やすいズレがいまの論点です。あなた側の反応とペースと、お相手側のペースを分けて見ます。',
    '二人のレポートから見ると、距離の取り方と言葉の選び方が連なって見えます。',
    '少し違う見方では、急に詰めず短い一行を整えてから送る余白もあります。',
    '整理の補助として、言葉と距離を分けて書き留められます。',
    '今日やることは1つだけです。短い一行を試し、自分のペースだけをメモに残してください。',
  ];
  return paragraphs.join('\n\n');
}

function legacyLeakAssistantBody(): string {
  const paragraphs = [
    LEGACY_LEAK_RAW,
    '二人のレポートから見ると、距離と言葉のズレが連なって見えます。',
    '少し違う見方では、急がず余白を置けます。',
    '整理の補助として、言葉と距離を分けて書き留められます。',
    '今日やることは1つだけです。短い一行を整えてから送ってください。',
  ];
  return paragraphs.join('\n\n');
}

function parseSendSelection(init?: RequestInit): PairIncludedReplySelection {
  if (!init?.body) return DEFAULT_SELECTION;
  try {
    const body = JSON.parse(String(init.body)) as {
      reply_theme_id?: string;
      reply_question_id?: string;
    };
    if (
      (body.reply_theme_id === 'relation' || body.reply_theme_id === 'report') &&
      typeof body.reply_question_id === 'string' &&
      body.reply_question_id
    ) {
      return {
        replyThemeId: body.reply_theme_id,
        replyQuestionId: body.reply_question_id,
      };
    }
  } catch {
    /* fall through */
  }
  return DEFAULT_SELECTION;
}

function usedRoom(
  reportId: string,
  assistantRaw: string,
  selection: PairIncludedReplySelection = DEFAULT_SELECTION,
): IncludedReplyRoom {
  const labels = pairIncludedReplyStoredSelectionLabels(selection);
  if (!labels) throw new Error('dev fixture: catalog labels missing');
  return {
    reportId,
    creditsRemaining: 0,
    creditsTotal: 1,
    state: 'read_only',
    messages: [
      {
        id: 'dev_fixture_user_1',
        role: 'user',
        content: labels.composedUserMessage,
        createdAt: '2026-12-01T00:00:00.000Z',
      },
      {
        id: 'dev_fixture_asst_1',
        role: 'assistant',
        content: assistantRaw,
        createdAt: '2026-12-01T00:00:01.000Z',
      },
    ],
  };
}

function initialRoom(
  reportId: string,
  scenarioId: PairIncludedReplyPreviewScenarioId,
): IncludedReplyRoom {
  if (scenarioId === 'writable') return writableRoom(reportId);
  if (scenarioId === 'used_delivery') {
    return usedRoom(reportId, syntheticCleanAssistantBody(), DEFAULT_SELECTION);
  }
  return usedRoom(reportId, legacyLeakAssistantBody(), DEFAULT_SELECTION);
}

function consultBase(reportId: string): string {
  return `/api/compatibility/reports/${encodeURIComponent(reportId)}/consult`;
}

export function createPairIncludedReplyDevFixtureFetch(
  reportId: string,
  scenarioId: PairIncludedReplyPreviewScenarioId,
): { fetchImpl: FetchLike; getRoom: () => IncludedReplyRoom } {
  let room = initialRoom(reportId, scenarioId);
  const base = consultBase(reportId);

  const fetchImpl: FetchLike = async (url, init) => {
    if (url !== base && url !== `${base}/send`) {
      throw new Error(`dev fixture fetch refused: ${url}`);
    }
    if (url === base && (!init?.method || init.method === 'GET')) {
      return jsonResponse(200, room);
    }
    if (url === `${base}/send` && init?.method === 'POST') {
      if (room.state === 'read_only' || room.creditsRemaining < 1) {
        return jsonResponse(403, { error: 'not_available', safeMessage: '使用済みです。' });
      }
      const selection = parseSendSelection(init);
      const assistantRaw = syntheticCleanAssistantBody();
      room = usedRoom(reportId, assistantRaw, selection);
      return jsonResponse(200, {
        ok: true,
        mode: 'commit',
        assistantContent: assistantRaw,
      });
    }
    throw new Error(`dev fixture fetch refused: ${url} ${init?.method ?? 'GET'}`);
  };

  return { fetchImpl, getRoom: () => room };
}

export function isPairIncludedReplyPreviewSelectId(selectId: string): boolean {
  return selectId.startsWith('included-');
}