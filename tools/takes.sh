#!/usr/bin/env bash
# Collects the locked recordings of a finished voice run into the project on this machine.
set -euo pipefail
T="$RUNNER_TEMP/ticket.json"; V="$(jq -r '.voiceRun // empty' "$T")"; [ -n "$V" ] || exit 0
O="content/projects/$(jq -r .episode "$T")/voice/takes"; mkdir -p "$O"; W="$RUNNER_TEMP/takes"; mkdir "$W"
gh run download "$V" -R "$GITHUB_REPOSITORY" -p 'voice-*' -D "$W"
for f in "$W"/*/voice.locked; do node tools/padlock.mjs unlock "$f" "$W/v.tar"; tar -C "$O" -xf "$W/v.tar" --wildcards './clone_line*.wav'; done
rm -rf "$W"
