'use client';

import { useMemo, useState } from 'react';
import {
  buildPaidCompatibilityReportV1,
  type PaidCompatibilityReportInput,
  type PaidCompatibilityReportSnapshot,
} from '../../../lib/m55/compatibility/buildPaidCompatibilityReportV1';
import { buildPairDisplayIdentity } from '../../../lib/m55/compatibility/pairDisplayIdentity';
import { preparePaidCompatibilityReportForDisplay } from '../../../lib/m55/compatibility/paidCompatibilityReportDisplayV1';
import type {
  PaidCompatibilityPreviewLegacyKey,
  PaidCompatibilityPreviewLegacySnapshots,
} from '../../../lib/m55/compatibility/paidCompatibilityPreviewLegacyV1';
import { IncludedReplyConsultFixtureFetchProvider } from '../CompatibilityIncludedReplyConsult';
import PaidCompatibilityReportReader from '../PaidCompatibilityReportReader';
import {
  createPairIncludedReplyDevFixtureFetch,
  isPairIncludedReplyPreviewSelectId,
  PAIR_INCLUDED_REPLY_DEV_FIXTURE_REPORT_ID,
  PAIR_INCLUDED_REPLY_PREVIEW_SCENARIOS,
} from './PairIncludedReplyPreviewClient';

export const PAID_COMPATIBILITY_PREVIEW_SYNTHETIC_REPORTS: readonly {
  id: string;
  label: string;
  input: PaidCompatibilityReportInput;
}[] = [
  {
    id: 'stage-r1',
    label: 'R1 no prior contact',
    input: {
      pairAxisId: 'A2',
      paidTopicId: 'T4',
      relationStatusId: 'R1',
      temperatureId: 'E2',
      personAUsesFirstPerspective: true,
      currentContextV2: {
        expressionPace: 'words_soon',
        approachIntent: 'wait_for_signal',
        focus: 'next_step_focus',
      },
    },
  },
  {
    id: 'stage-r2',
    label: 'R2 early contact',
    input: {
      pairAxisId: 'A1',
      paidTopicId: 'T3',
      relationStatusId: 'R2',
      temperatureId: 'E2',
      personAUsesFirstPerspective: true,
      currentContextV2: {
        expressionPace: 'words_later',
        contactPace: 'light_contact',
        focus: 'conversation_focus',
      },
    },
  },
  {
    id: 'stage-r3',
    label: 'R3 established',
    input: {
      pairAxisId: 'A3',
      paidTopicId: 'T2',
      relationStatusId: 'R3',
      temperatureId: 'E1',
      personAUsesFirstPerspective: true,
      currentContextV2: {
        decisionPace: 'decide_later',
        disagreement: 'talk_now',
        expressionPace: 'words_soon',
        returnPattern: 'someone_reaches',
        focus: 'conversation_focus',
      },
    },
  },
  {
    id: 'stage-r4',
    label: 'R4 distance exists',
    input: {
      pairAxisId: 'A4',
      paidTopicId: 'T1',
      relationStatusId: 'R4',
      temperatureId: 'E4',
      personAUsesFirstPerspective: true,
      currentContextV2: {
        distance: 'go_quiet',
        expressionPace: 'words_later',
        focus: 'distance_focus',
      },
    },
  },
  {
    id: 'stage-r5',
    label: 'R5 reapproach',
    input: {
      pairAxisId: 'A4',
      paidTopicId: 'T1',
      relationStatusId: 'R5',
      temperatureId: 'E4',
      personAUsesFirstPerspective: true,
      currentContextV2: {
        reapproachReadiness: 'small_step_first',
        distance: 'go_quiet',
        expressionPace: 'words_soon',
        focus: 'return_focus',
      },
    },
  },
  {
    id: 'stage-r6',
    label: 'R6 long-term',
    input: {
      pairAxisId: 'A3',
      paidTopicId: 'T5',
      relationStatusId: 'R6',
      temperatureId: 'E5',
      personAUsesFirstPerspective: true,
      currentContextV2: {
        decisionPace: 'decide_later',
        disagreement: 'take_space',
        expressionPace: 'words_later',
        returnPattern: 'return_is_hard',
        focus: 'return_focus',
      },
    },
  },
] as const;

const LONG_NAME_JA_24 = '東'.repeat(24);
const LONG_NAME_HW_24 = 'ABCDEFGHIJKLMNOPQRSTUVWX';

const LONG_NAME_PREVIEW_SCENARIOS: readonly {
  id: string;
  label: string;
  input: PaidCompatibilityReportInput;
}[] = [
  {
    id: 'long-name-ja-24',
    label: 'Display: partner label 24 chars (Japanese)',
    input: {
      pairAxisId: 'A3',
      paidTopicId: 'T2',
      relationStatusId: 'R3',
      temperatureId: 'E2',
      personAUsesFirstPerspective: true,
      displayIdentity: buildPairDisplayIdentity(LONG_NAME_JA_24, 'R3'),
      currentContextV2: {
        decisionPace: 'decide_later',
        expressionPace: 'words_soon',
        focus: 'conversation_focus',
      },
    },
  },
  {
    id: 'long-name-hw-24',
    label: 'Display: partner label 24 chars (half-width)',
    input: {
      pairAxisId: 'A3',
      paidTopicId: 'T2',
      relationStatusId: 'R3',
      temperatureId: 'E2',
      personAUsesFirstPerspective: true,
      displayIdentity: buildPairDisplayIdentity(LONG_NAME_HW_24, 'R3'),
      currentContextV2: {
        decisionPace: 'decide_later',
        expressionPace: 'words_soon',
        focus: 'conversation_focus',
      },
    },
  },
] as const;

const BASE_LEGACY_PREVIEW_SCENARIOS = [
  {
    id: 'legacy-r2-false',
    label: 'Base legacy owned R2_false (feeffe33, no generationContract)',
    snapshotKey: 'R2_false' satisfies PaidCompatibilityPreviewLegacyKey,
  },
  {
    id: 'legacy-r4-false',
    label: 'Base legacy owned R4_false (feeffe33, no generationContract)',
    snapshotKey: 'R4_false' satisfies PaidCompatibilityPreviewLegacyKey,
  },
] as const;

/** Shared snapshot for included-reply dev fixtures (same surface as owned R3 reader). */
const INCLUDED_REPLY_FIXTURE_REPORT_INPUT: PaidCompatibilityReportInput =
  PAID_COMPATIBILITY_PREVIEW_SYNTHETIC_REPORTS.find((entry) => entry.id === 'stage-r3')!.input;

type SelectOption =
  | { kind: 'report'; id: string; label: string }
  | { kind: 'included'; id: string; label: string }
  | { kind: 'legacy'; id: string; label: string }
  | { kind: 'long-name'; id: string; label: string };

const PREVIEW_SELECT_OPTIONS: readonly SelectOption[] = [
  ...PAID_COMPATIBILITY_PREVIEW_SYNTHETIC_REPORTS.map((entry) => ({
    kind: 'report' as const,
    id: entry.id,
    label: entry.label,
  })),
  ...BASE_LEGACY_PREVIEW_SCENARIOS.map((entry) => ({
    kind: 'legacy' as const,
    id: entry.id,
    label: entry.label,
  })),
  ...LONG_NAME_PREVIEW_SCENARIOS.map((entry) => ({
    kind: 'long-name' as const,
    id: entry.id,
    label: entry.label,
  })),
  ...PAIR_INCLUDED_REPLY_PREVIEW_SCENARIOS.map((entry) => ({
    kind: 'included' as const,
    id: entry.selectId,
    label: entry.label,
  })),
];

const DEFAULT_SELECT_ID = PAID_COMPATIBILITY_PREVIEW_SYNTHETIC_REPORTS[0]!.id;

export default function PaidCompatibilityReportPreviewClient({
  legacySnapshots,
}: {
  legacySnapshots: PaidCompatibilityPreviewLegacySnapshots;
}) {
  const [selectId, setSelectId] = useState(DEFAULT_SELECT_ID);

  const reportFixture = PAID_COMPATIBILITY_PREVIEW_SYNTHETIC_REPORTS.find(
    (candidate) => candidate.id === selectId,
  );
  const legacyScenario = BASE_LEGACY_PREVIEW_SCENARIOS.find(
    (candidate) => candidate.id === selectId,
  );
  const longNameFixture = LONG_NAME_PREVIEW_SCENARIOS.find(
    (candidate) => candidate.id === selectId,
  );
  const includedScenario = PAIR_INCLUDED_REPLY_PREVIEW_SCENARIOS.find(
    (candidate) => candidate.selectId === selectId,
  );

  const reportSnapshot = useMemo(() => {
    if (legacyScenario) {
      const raw = legacySnapshots[legacyScenario.snapshotKey];
      return raw ? preparePaidCompatibilityReportForDisplay(raw) : null;
    }
    if (longNameFixture) {
      return buildPaidCompatibilityReportV1(longNameFixture.input);
    }
    if (reportFixture) {
      return buildPaidCompatibilityReportV1(reportFixture.input);
    }
    return buildPaidCompatibilityReportV1(INCLUDED_REPLY_FIXTURE_REPORT_INPUT);
  }, [legacyScenario, longNameFixture, reportFixture, legacySnapshots]);

  const includedFixture = useMemo(() => {
    if (!includedScenario) return null;
    return createPairIncludedReplyDevFixtureFetch(
      PAIR_INCLUDED_REPLY_DEV_FIXTURE_REPORT_ID,
      includedScenario.scenarioId,
    );
  }, [includedScenario]);

  const reader = !reportSnapshot ? null : isPairIncludedReplyPreviewSelectId(selectId) &&
    includedFixture ? (
    <IncludedReplyConsultFixtureFetchProvider key={selectId} fetchImpl={includedFixture.fetchImpl}>
      <PaidCompatibilityReportReader
        snapshot={reportSnapshot}
        owned
        ownedReportId={PAIR_INCLUDED_REPLY_DEV_FIXTURE_REPORT_ID}
        analyticsEnabled={false}
      />
    </IncludedReplyConsultFixtureFetchProvider>
  ) : legacyScenario ? (
    <PaidCompatibilityReportReader
      key={selectId}
      snapshot={reportSnapshot}
      owned
      ownedReportId="dev-base-legacy-feeffe33-fixture"
      analyticsEnabled={false}
    />
  ) : (
    <PaidCompatibilityReportReader
      key={selectId}
      snapshot={reportSnapshot}
      analyticsEnabled={false}
    />
  );

  return (
    <>
      <div
        data-testid="paid-compatibility-preview-controls"
        style={{
          width: 'min(calc(100% - 36px), 960px)',
          margin: '20px auto 0',
          padding: 14,
          boxSizing: 'border-box',
          border: '1px solid rgba(55, 45, 70, 0.14)',
          borderRadius: 12,
          background: 'rgba(255, 255, 255, 0.86)',
        }}
      >
        <label style={{ display: 'grid', gap: 7, fontSize: 13, color: '#4b3b60' }}>
          Synthetic report / base legacy / long-name / included-reply fixture (dev only)
          <select
            value={selectId}
            onChange={(event) => setSelectId(event.target.value)}
            style={{ minHeight: 44, padding: '8px 10px', font: 'inherit' }}
            data-testid="paid-compatibility-preview-scenario-select"
          >
            {PREVIEW_SELECT_OPTIONS.map((option) => (
              <option key={option.id} value={option.id}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
      </div>
      {reader}
    </>
  );
}