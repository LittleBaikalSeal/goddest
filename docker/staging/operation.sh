# Sourced only by backup and release. Arguments are fixed operation names and validated image tags.
operation_start() {
  operation=$1
  version=${2:-}
  phase=setup
  started=$SECONDS
  metrics=
  operation_event started
  trap 'operation_finish "$?"' EXIT
}
operation_event() {
  local record
  printf -v record '{"event":"%s.%s","phase":"%s","durationMs":%d%s%s}' \
    "$operation" "$1" "$phase" "$(( (SECONDS-started)*1000 ))" "${version:+,\"version\":\"$version\"}" "$metrics"
  printf '%s\n' "$record" >&2
  # systemd already collects scheduled jobs. Manual runs also go to the journal.
  if [[ -z ${INVOCATION_ID:-} ]]; then
    logger -t goddess-operations -- "$record" 2>/dev/null || true
  fi
}
operation_finish() {
  local rc=$1
  if ((rc)); then operation_event failed; else operation_event completed; fi
}
