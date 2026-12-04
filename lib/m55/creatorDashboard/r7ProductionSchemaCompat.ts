/**
 * Production-safe source integration (R8 ahead of formal activation).
 *
 * Detects PostgREST/Postgres "object missing" errors so R7 commercial paths can
 * keep working until R8 migrations are applied. Real failures stay fail-closed.
 * Not a feature flag — schema presence is the activation boundary.
 */

export type SchemaObjectErrorLikeV1 = {
  code?: string | null;
  message?: string | null;
  details?: string | null;
  hint?: string | null;
};

export function isMissingSchemaObjectErrorV1(error: SchemaObjectErrorLikeV1 | null | undefined): boolean {
  if (!error) return false;
  const code = String(error.code ?? '').trim().toUpperCase();
  if (code === 'PGRST202' || code === 'PGRST205' || code === '42P01' || code === '42883') {
    return true;
  }
  const blob = `${error.message ?? ''} ${error.details ?? ''} ${error.hint ?? ''}`.toLowerCase();
  return (
    blob.includes('could not find the function') ||
    blob.includes('could not find the table') ||
    blob.includes('does not exist') ||
    blob.includes('schema cache')
  );
}
