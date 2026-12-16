#!/usr/bin/env bash
# Source-only credential acquisition for Human-operated Production psql (TEMP_PGPASSFILE_0600_v1 pattern).
# Field order follows /private/tmp/m55-r8-production-readonly.4PvM05nn/inspect.sh; production pins are exact (fail-closed before clipboard).
if [[ "${BASH_SOURCE[0]}" == "${0}" ]]; then
  printf '%s\n' 'Source this file from step scripts; do not execute directly.' >&2
  exit 2
fi

M55_R8_APPROVED_IDENTITY='m55-soul / m55-soul-core / PRODUCTION / Primary Database'
M55_R8_APPROVED_HOST='aws-1-ap-northeast-1.pooler.supabase.com'
M55_R8_APPROVED_REF='hsdxixvoijuujhpyxgdo'
M55_R8_APPROVED_PORT='5432'
M55_R8_APPROVED_DB='postgres'
M55_R8_APPROVED_USER="postgres.${M55_R8_APPROVED_REF}"
M55_R8_APPROVED_CA_DER_SHA256='807025ad50d4ed219d2c9c7d299c004f824eb00cf7f65afef607d07b72e6cafa'

m55_r8_prod_connection_cleanup() {
  local rc=0 pf="${M55_R8_PASSFILE:-}"
  if [[ "${M55_R8_PASSFILE_OWNED:-0}" == 1 && -n "$pf" ]]; then
    if ! rm -f -- "$pf" 2>/dev/null; then
      printf 'HOLD_OWNED_PASSFILE_CLEANUP_FAILED\n' >&2
      printf 'M55_R8_PASSFILE_RECOVERY_PATH=%s\n' "$pf" >&2
      rc=1
    elif [[ -e "$pf" ]]; then
      printf 'HOLD_OWNED_PASSFILE_STILL_PRESENT\n' >&2
      printf 'M55_R8_PASSFILE_RECOVERY_PATH=%s\n' "$pf" >&2
      rc=1
    fi
  fi
  if [[ "$rc" -eq 0 ]]; then
    unset M55_R8_PASSFILE M55_R8_PASSFILE_OWNED M55_R8_CA_FILE M55_R8_PSQL_CONN_ARGS M55_R8_PGOPTIONS
  else
    unset M55_R8_PASSFILE_OWNED M55_R8_CA_FILE M55_R8_PSQL_CONN_ARGS M55_R8_PGOPTIONS
    M55_R8_PASSFILE="$pf"
  fi
  return "$rc"
}

m55_r8_prod_reject_inherited_connection_state() {
  if [[ -n "${M55_R8_CONNECTION_SYNTAX_PROBE:-}" ]]; then
    printf 'HOLD_INHERITED_STATE:M55_R8_CONNECTION_SYNTAX_PROBE\n' >&2
    return 1
  fi
  if [[ -n "${M55_R8_TEST_HARNESS:-}" ]]; then
    printf 'HOLD_INHERITED_STATE:M55_R8_TEST_HARNESS\n' >&2
    return 1
  fi
  if [[ -n "${M55_R8_PASSFILE_OWNED:-}" ]]; then
    printf 'HOLD_INHERITED_STATE:M55_R8_PASSFILE_OWNED\n' >&2
    return 1
  fi
  if [[ -n "${M55_R8_PASSFILE:-}" ]]; then
    printf 'HOLD_INHERITED_STATE:M55_R8_PASSFILE\n' >&2
    return 1
  fi
  if [[ -n "${M55_R8_CA_FILE:-}" ]]; then
    printf 'HOLD_INHERITED_STATE:M55_R8_CA_FILE\n' >&2
    return 1
  fi
  if [[ -n "${M55_R8_PSQL_CONN_ARGS:-}" ]]; then
    printf 'HOLD_INHERITED_STATE:M55_R8_PSQL_CONN_ARGS\n' >&2
    return 1
  fi
  return 0
}

m55_r8_prod_clipboard_clear_best_effort() {
  if /usr/bin/pbcopy </dev/null 2>/dev/null; then
    return 0
  fi
  printf 'HOLD_CLIPBOARD_CLEAR_FAILED\n' >&2
  return 1
}

m55_r8_prod_credential_trace_off() {
  case "$-" in
    *x*) M55_R8_CREDENTIAL_WAS_XTRACE=1; set +x ;;
    *) unset M55_R8_CREDENTIAL_WAS_XTRACE ;;
  esac
}

m55_r8_prod_verify_procedure_manifest() {
  local sql_base="${1:?}"
  local step_path="${2:-}"
  local manifest integrity_file expected actual want line
  m55_r8_prod_credential_trace_off
  manifest="$sql_base/m55_r8_prod_execution_procedure_manifest_v1.sha256"
  integrity_file="$sql_base/m55_r8_prod_execution_manifest_integrity_v1.txt"
  if [[ ! -f "$manifest" || ! -r "$manifest" ]]; then
    printf 'HOLD_MANIFEST_MISSING\n' >&2
    return 1
  fi
  if [[ ! -f "$integrity_file" || ! -r "$integrity_file" ]]; then
    printf 'HOLD_MANIFEST_INTEGRITY_FILE_MISSING\n' >&2
    return 1
  fi
  expected="$(grep -E '^[0-9a-fA-F]{64}[[:space:]]' "$integrity_file" 2>/dev/null | awk '{print $1}' | head -1)"
  actual="$(/usr/bin/shasum -a 256 "$manifest" 2>/dev/null | awk '{print $1}')"
  if [[ -z "$expected" || -z "$actual" || "$expected" != "$actual" ]]; then
    printf 'HOLD_MANIFEST_INTEGRITY_MISMATCH\n' >&2
    return 1
  fi
  if ! /usr/bin/shasum -a 256 -c "$manifest" >/dev/null 2>&1; then
    printf 'HOLD_PROCEDURE_MANIFEST_MISMATCH\n' >&2
    return 1
  fi
  if [[ -n "$step_path" ]]; then
    line="$(grep -F "$step_path" "$manifest" 2>/dev/null | head -1 || true)"
    if [[ -z "$line" ]]; then
      printf 'HOLD_STEP_NOT_IN_MANIFEST\n' >&2
      return 1
    fi
    want="$(printf '%s\n' "$line" | awk '{print $1}')"
    actual="$(/usr/bin/shasum -a 256 "$step_path" 2>/dev/null | awk '{print $1}')"
    if [[ -z "$actual" || "$actual" != "$want" ]]; then
      printf 'HOLD_STEP_MANIFEST_MISMATCH\n' >&2
      return 1
    fi
  fi
  return 0
}

m55_r8_prod_acquire_fail() {
  local reason="${1:-unknown}"
  printf 'HOLD_CREDENTIAL_ACQUIRE:%s\n' "$reason" >&2
  m55_r8_prod_connection_cleanup || true
  return 1
}

m55_r8_prod_preserve_step_ack_evidence() {
  local log="${1:-}" class="${2:-STOP}"
  local dest wrote=0
  dest="$(mktemp -t m55_r8_step_ack.XXXXXX)" || {
    printf 'HOLD_STEP_ACK_EVIDENCE_MKTEMP_FAILED\n' >&2
    return 1
  }
  if ! chmod 600 "$dest"; then
    rm -f -- "$dest"
    printf 'HOLD_STEP_ACK_EVIDENCE_CHMOD_FAILED\n' >&2
    return 1
  fi
  if [[ -n "$log" && -f "$log" && -r "$log" ]]; then
    if grep -E '^(COMMIT|ROLLBACK|BEGIN|M55_R8_POSTCHECK_VERDICT:)' "$log" >"$dest" 2>/dev/null && [[ -s "$dest" ]]; then
      wrote=1
    fi
  fi
  printf 'M55_R8_STEP_ACK_EVIDENCE_CLASS=%s\n' "$class" >&2
  if [[ "$wrote" -ne 1 ]]; then
    rm -f -- "$dest"
    printf 'HOLD_STEP_ACK_EVIDENCE_EXTRACT_FAILED\n' >&2
    return 1
  fi
  printf 'M55_R8_STEP_ACK_EVIDENCE_PATH=%s\n' "$dest" >&2
  return 0
}

m55_r8_prod_preserve_step_evidence() {
  m55_r8_prod_preserve_step_ack_evidence "$@"
}

m55_r8_prod_finalize_step_cleanup() {
  local cleanup_rc=0
  if ! m55_r8_prod_connection_cleanup; then
    cleanup_rc=1
    printf 'M55_R8_CLEANUP_DISPOSITION=FAILED\n' >&2
  else
    printf 'M55_R8_CLEANUP_DISPOSITION=OK\n' >&2
  fi
  if [[ -n "${M55_R8_COMMIT_DISPOSITION:-}" ]]; then
    printf 'M55_R8_COMMIT_DISPOSITION=%s\n' "$M55_R8_COMMIT_DISPOSITION" >&2
  fi
  return "$cleanup_rc"
}

m55_r8_prod_acquire_pg_connection() {
  local mode="${1:?readonly|apply}"
  local app_name="${2:?application_name}"
  local identity host ref ca pin password escaped passfile der_sha rc
  m55_r8_prod_credential_trace_off
  set +e
  unset M55_R8_PASSFILE_OWNED
  if ! m55_r8_prod_reject_inherited_connection_state; then
    printf 'HOLD_CREDENTIAL_ACQUIRE:inherited_state\n' >&2
    return 1
  fi
  umask 077
  printf 'Confirm the fresh Supabase Dashboard identity (organization / project / environment / database).\n'
  if ! read -r -p 'Enter m55-soul / m55-soul-core / PRODUCTION / Primary Database: ' identity; then
    m55_r8_prod_acquire_fail 'identity_read_failed'
    return 1
  fi
  if [[ "$identity" != "$M55_R8_APPROVED_IDENTITY" ]]; then
    m55_r8_prod_acquire_fail 'identity_mismatch'
    return 1
  fi
  if ! read -r -p 'Approved Production Session pooler hostname: ' host; then
    m55_r8_prod_acquire_fail 'host_read_failed'
    return 1
  fi
  if [[ "$host" != "$M55_R8_APPROVED_HOST" ]]; then
    m55_r8_prod_acquire_fail 'host_pin_mismatch'
    return 1
  fi
  if ! read -r -p 'Production project ref from that dashboard: ' ref; then
    m55_r8_prod_acquire_fail 'ref_read_failed'
    return 1
  fi
  if [[ "$ref" != "$M55_R8_APPROVED_REF" ]]; then
    m55_r8_prod_acquire_fail 'ref_pin_mismatch'
    return 1
  fi
  if ! read -r -p 'Absolute path to the approved Supabase Root 2021 CA file: ' ca; then
    m55_r8_prod_acquire_fail 'ca_path_read_failed'
    return 1
  fi
  if [[ "$ca" != /* || ! -r "$ca" ]]; then
    m55_r8_prod_acquire_fail 'ca_path_invalid'
    return 1
  fi
  if ! read -r -p 'Previously approved CA DER SHA-256 (64 hex characters): ' pin; then
    m55_r8_prod_acquire_fail 'ca_pin_read_failed'
    return 1
  fi
  if [[ "$(printf '%s' "$pin" | tr 'A-F' 'a-f')" != "$M55_R8_APPROVED_CA_DER_SHA256" ]]; then
    m55_r8_prod_acquire_fail 'ca_pin_literal_mismatch'
    return 1
  fi
  der_sha="$(openssl x509 -in "$ca" -outform DER 2>/dev/null | shasum -a 256 2>/dev/null | cut -d ' ' -f 1)"
  rc=$?
  if [[ "$rc" -ne 0 || -z "$der_sha" ]]; then
    m55_r8_prod_acquire_fail 'ca_openssl_read_failed'
    return 1
  fi
  if [[ "$(printf '%s' "$der_sha" | tr 'A-F' 'a-f')" != "$M55_R8_APPROVED_CA_DER_SHA256" ]]; then
    m55_r8_prod_acquire_fail 'ca_der_pin_mismatch'
    return 1
  fi
  passfile="$(mktemp -t m55_r8_pgpass.XXXXXX)"
  if [[ -z "$passfile" || ! -e "$passfile" ]]; then
    m55_r8_prod_acquire_fail 'mktemp_failed'
    return 1
  fi
  if ! chmod 600 "$passfile"; then
    rm -f -- "$passfile"
    m55_r8_prod_acquire_fail 'chmod_failed'
    return 1
  fi
  M55_R8_PASSFILE="$passfile"
  M55_R8_PASSFILE_OWNED=1
  M55_R8_CA_FILE="$ca"
  printf 'Target confirmed: %s\nSession pooler: %s:%s / %s / %s\nTLS: verify-full, CA pin matched.\n' \
    "$identity" "$M55_R8_APPROVED_HOST" "$M55_R8_APPROVED_PORT" "$M55_R8_APPROVED_DB" "$M55_R8_APPROVED_USER"
  if ! read -r -p 'In Mac Passwords, use Copy Password on M55 Production Database Password. Then press Return here: ' _; then
    m55_r8_prod_acquire_fail 'clipboard_prompt_read_failed'
    return 1
  fi
  password="$(/usr/bin/pbpaste 2>/dev/null && printf '.')"
  rc=$?
  if [[ "$rc" -ne 0 ]]; then
    m55_r8_prod_acquire_fail 'pbpaste_failed'
    return 1
  fi
  password="${password%.}"
  if [[ -z "$password" || "$password" == *$'\n'* || "$password" == *$'\r'* ]]; then
    unset password
    if ! m55_r8_prod_clipboard_clear_best_effort; then
      m55_r8_prod_acquire_fail 'clipboard_clear_failed'
      return 1
    fi
    m55_r8_prod_acquire_fail 'clipboard_invalid'
    return 1
  fi
  if ! /usr/bin/pbcopy </dev/null 2>/dev/null; then
    unset password
    m55_r8_prod_acquire_fail 'clipboard_clear_failed'
    return 1
  fi
  escaped="${password//\\/\\\\}"
  escaped="${escaped//:/\\:}"
  unset password
  if ! printf '%s:%s:postgres:%s:%s\n' "$M55_R8_APPROVED_HOST" "$M55_R8_APPROVED_PORT" "$M55_R8_APPROVED_USER" "$escaped" > "$M55_R8_PASSFILE"; then
    unset escaped
    if ! m55_r8_prod_clipboard_clear_best_effort; then
      m55_r8_prod_acquire_fail 'clipboard_clear_failed'
      return 1
    fi
    m55_r8_prod_acquire_fail 'passfile_write_failed'
    return 1
  fi
  unset escaped
  M55_R8_PSQL_CONN_ARGS="host=$M55_R8_APPROVED_HOST port=$M55_R8_APPROVED_PORT user=$M55_R8_APPROVED_USER dbname=$M55_R8_APPROVED_DB sslmode=verify-full connect_timeout=12 application_name=$app_name"
  if [[ "$mode" == 'readonly' ]]; then
    M55_R8_PGOPTIONS='-c default_transaction_read_only=on'
  else
    unset M55_R8_PGOPTIONS
  fi
  set -e
  return 0
}