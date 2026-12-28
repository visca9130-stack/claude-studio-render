#!/usr/bin/env bash
# announce.sh <episode dir>: speaks the station loudspeaker lines named in voice/pauses.json with a stock open voice.
set -euo pipefail
C="$1/voice/pauses.json"; [ "$(jq '.announce // {} | length' "$C")" -gt 0 ] || exit 0
K="$RUNNER_TEMP/kokoro"; mkdir -p "$K" "$1/voice/takes"; python3 -m venv "$K/v"; "$K/v/bin/pip" -q install kokoro-onnx soundfile numpy
U=https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0
curl -sSL --fail --retry 4 -o "$K/m.onnx" $U/kokoro-v1.0.onnx; curl -sSL --fail --retry 4 -o "$K/v.bin" $U/voices-v1.0.bin
"$K/v/bin/python" - "$C" "$1/voice/takes" "$K" <<'P'
import json, sys, soundfile as sf
from kokoro_onnx import Kokoro
k = Kokoro(f'{sys.argv[3]}/m.onnx', f'{sys.argv[3]}/v.bin')
for i, a in json.load(open(sys.argv[1]))['announce'].items():
    x, sr = k.create(a['text'], voice=a['voice'], speed=a['speed'], lang='en-gb'); sf.write(f'{sys.argv[2]}/announce{int(i):02d}.wav', x, sr)
P
