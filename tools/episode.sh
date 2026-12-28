#!/usr/bin/env bash
# Builds an episode's sound, captions and film track from the private project, on this machine.
set -euo pipefail
E="content/projects/$(jq -r .episode "$RUNNER_TEMP/ticket.json")"
[ -f "$E/shots.json" ] || { echo "nothing to build"; exit 0; }
P="$RUNNER_TEMP/venv/bin/python"
bash tools/films.sh "$E" & F=$!
bash tools/announce.sh "$E"
"$P" -m pip -q install faster-whisper
"$P" content/tools/sound.py "$E" "$E/voice/takes" | tee "$RUNNER_TEMP/sound.txt"
wait $F
"$P" content/tools/picture.py "$E"
