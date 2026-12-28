#!/usr/bin/env bash
# Runs a command without showing its output, because this log is public.
# A ticket with "debug": true shows the end of it on failure (samples only, never real episodes).
set -uo pipefail
L="$RUNNER_TEMP/quiet.log"
if "$@" > "$L" 2>&1; then rm -f "$L"; exit 0; else code=$?; fi
echo "step failed with code $code (output hidden)"
[ "$(jq -r '.debug // false' "$RUNNER_TEMP/ticket.json")" = true ] && tail -n 60 "$L"
# With a one-time reply key in the ticket, the hidden output goes back locked, for the ticket's owner only.
jq -e .replyKey "$RUNNER_TEMP/ticket.json" >/dev/null && node tools/lock-reply.mjs "$L" "$RUNNER_TEMP/error.locked"
rm -f "$L"
exit "$code"
