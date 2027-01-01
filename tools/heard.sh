#!/usr/bin/env bash
# What the checker heard in every take of a voice run, as text, locked for the ticket's owner.
set -euo pipefail
T="$RUNNER_TEMP/ticket.json"; V="$(jq -er .voiceRun "$T")"; jq -e .replyKey "$T" >/dev/null
D="$(mktemp -d)"; gh run download "$V" -R "$GITHUB_REPOSITORY" -p 'voice-*' -D "$D/in"
for f in "$D"/in/*/voice.locked; do
  node tools/padlock.mjs unlock "$f" "$D/v.tar"; mkdir -p "$D/out"; tar -C "$D/out" -xf "$D/v.tar"; rm "$D/v.tar"
  find "$D/out" -name '*.json' -exec jq -c '.[]' {} + >> "$D/heard.txt"; rm -rf "$D/out"
done
node tools/lock-reply.mjs "$D/heard.txt" "$RUNNER_TEMP/heard.locked"; rm -rf "$D"
