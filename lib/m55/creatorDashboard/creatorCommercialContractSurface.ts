/** Client-safe commercial contract authority (resolved server-side only). */
export type CreatorCommercialContractAuthorityV1 =
  | 'PRE_ACTIVATION_R7'
  | 'ISOLATED_R8_STRUCTURAL'
  | 'FAIL_CLOSED_INCONSISTENT';

export function parseCreatorCommercialContractAuthorityV1(
  value: unknown,
): CreatorCommercialContractAuthorityV1 | null {
  if (
    value === 'PRE_ACTIVATION_R7' ||
    value === 'ISOLATED_R8_STRUCTURAL' ||
    value === 'FAIL_CLOSED_INCONSISTENT'
  ) {
    return value;
  }
  return null;
}

export function isR8ProviderSurfaceAuthorityV1(
  authority: CreatorCommercialContractAuthorityV1,
): boolean {
  return authority === 'ISOLATED_R8_STRUCTURAL';
}