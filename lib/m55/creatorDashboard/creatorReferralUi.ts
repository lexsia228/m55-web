import type { CreatorCommercialContractAuthorityV1 } from './creatorCommercialContractSurface';
import { isR8ProviderSurfaceAuthorityV1 } from './creatorCommercialContractSurface';

export function describeReferralIssueGateJa(input: {
  profileStatus: string;
  referralIssuePermitted: boolean;
  r7ReferralIssueEligible: boolean;
  hasExistingLink: boolean;
  commercialContractAuthority?: CreatorCommercialContractAuthorityV1;
}): string | null {
  const authority: CreatorCommercialContractAuthorityV1 =
    input.commercialContractAuthority ?? 'PRE_ACTIVATION_R7';

  if (input.profileStatus !== 'ACTIVE') {
    return null;
  }
  if (input.referralIssuePermitted) {
    return null;
  }
  if (authority === 'FAIL_CLOSED_INCONSISTENT') {
    return '紹介機能の状態を確認できません。時間をおいて再度お試しください。';
  }
  if (!input.r7ReferralIssueEligible) {
    return '紹介URLの新規発行には、有効なCreatorプロフィールとコンプライアンス条件の両方が必要です。';
  }
  if (isR8ProviderSurfaceAuthorityV1(authority)) {
    if (input.hasExistingLink) {
      return '既存の紹介URLはダッシュボードで参照できます。新規発行は税務プロフィールとStripe受取準備（直近同期が有効な状態）が揃うまでできません。';
    }
    return '紹介URLの新規発行は、税務プロフィールとStripe受取準備（直近同期が有効な状態）が揃うまでできません。銀行振込はまだ開始されていません。';
  }
  if (input.hasExistingLink) {
    return '既存の紹介URLはダッシュボードで参照できます。新規発行の条件を満たしていないため、発行できません。';
  }
  return '紹介URLの新規発行の条件を満たしていません。';
}

export function describeReferralNotIssuedJa(input: {
  canIssueNewReferral: boolean;
  commercialContractAuthority?: CreatorCommercialContractAuthorityV1;
}): string {
  if (input.canIssueNewReferral) {
    return '紹介URLはまだ発行されていません。下のボタンから新規発行できます。';
  }
  const authority: CreatorCommercialContractAuthorityV1 =
    input.commercialContractAuthority ?? 'PRE_ACTIVATION_R7';
  if (isR8ProviderSurfaceAuthorityV1(authority)) {
    return '紹介URLはまだ発行されていません。受取準備が揃うと新規発行できます。';
  }
  return '紹介URLはまだ発行されていません。条件を満たすと新規発行できます。';
}

export function describePortalActiveReferralGuidanceJa(
  authority: CreatorCommercialContractAuthorityV1,
): string {
  if (isR8ProviderSurfaceAuthorityV1(authority)) {
    return '紹介URLの新規発行は税務プロフィールとStripe受取準備（直近の同期が有効な状態）が揃うまでできません。既存URLの閲覧はダッシュボードから可能な場合があります。銀行振込は未開始です。';
  }
  return '紹介URLの新規発行は所定のコンプライアンス条件などを満たすまでできません。既存URLの閲覧はダッシュボードから可能な場合があります。銀行振込は未開始です。';
}