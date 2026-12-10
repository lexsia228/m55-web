import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  describePortalActiveReferralGuidanceJa,
  describeReferralIssueGateJa,
  describeReferralNotIssuedJa,
} from './creatorReferralUi';

describe('creator commercial contract surface — referral copy', () => {
  it('uses R7 copy by default when eligible but issue blocked', () => {
    const message = describeReferralIssueGateJa({
      profileStatus: 'ACTIVE',
      referralIssuePermitted: false,
      r7ReferralIssueEligible: true,
      hasExistingLink: false,
    });
    assert.ok(message);
    assert.doesNotMatch(message, /Stripe|税務プロフィール/);
    assert.match(message, /条件/);
  });

  it('uses R8 OM copy only under isolated structural authority', () => {
    const message = describeReferralIssueGateJa({
      profileStatus: 'ACTIVE',
      referralIssuePermitted: false,
      r7ReferralIssueEligible: true,
      hasExistingLink: false,
      commercialContractAuthority: 'ISOLATED_R8_STRUCTURAL',
    });
    assert.ok(message?.includes('Stripe'));
    assert.ok(message?.includes('税務プロフィール'));
  });

  it('fail-closed inconsistent authority surfaces neutral referral gate copy', () => {
    const message = describeReferralIssueGateJa({
      profileStatus: 'ACTIVE',
      referralIssuePermitted: false,
      r7ReferralIssueEligible: true,
      hasExistingLink: false,
      commercialContractAuthority: 'FAIL_CLOSED_INCONSISTENT',
    });
    assert.match(message ?? '', /確認できません/);
  });

  it('not-issued helper avoids R8 payout prerequisite wording pre-activation', () => {
    const r7 = describeReferralNotIssuedJa({
      canIssueNewReferral: false,
      commercialContractAuthority: 'PRE_ACTIVATION_R7',
    });
    assert.doesNotMatch(r7, /受取準備/);

    const r8 = describeReferralNotIssuedJa({
      canIssueNewReferral: false,
      commercialContractAuthority: 'ISOLATED_R8_STRUCTURAL',
    });
    assert.match(r8, /受取準備/);
  });

  it('portal guidance branches on authority without mixing R7/R8 claims', () => {
    const r7 = describePortalActiveReferralGuidanceJa('PRE_ACTIVATION_R7');
    const r8 = describePortalActiveReferralGuidanceJa('ISOLATED_R8_STRUCTURAL');
    assert.doesNotMatch(r7, /Stripe/);
    assert.match(r8, /Stripe/);
  });
});