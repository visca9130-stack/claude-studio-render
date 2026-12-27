#!/usr/bin/env bash
# voice.sh setup|run <blend|clone>
set -euo pipefail
W="$RUNNER_TEMP/voice"; T="$RUNNER_TEMP/ticket.json"; D="content/projects/$(jq -r .episode "$T")/voice"; N="$(jq -r '.first // 999' "$T")"
if [ "$1" = setup ]; then
  mkdir -p "$W/out"
  python3 -m venv "$W/c"
  "$W/c/bin/pip" -q install 'setuptools<81' chatterbox-tts==0.1.7 soundfile faster-whisper --extra-index-url https://download.pytorch.org/whl/cpu &
  a=$!
  if [ "$2" = blend ]; then
    python3 -m venv "$W/k"; "$W/k/bin/pip" -q install kokoro-onnx soundfile numpy
    U=https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0
    curl -sSL --fail --retry 4 -o "$W/kokoro.onnx" $U/kokoro-v1.0.onnx; curl -sSL --fail --retry 4 -o "$W/voices.bin" $U/voices-v1.0.bin
  fi
  wait $a
else
  ffmpeg -v error -i "$D/ref.mp3" -af highpass=f=70,loudnorm=I=-20:TP=-2 -ac 1 -ar 24000 "$W/ref.wav"
  if [ "$2" = blend ]; then "$W/k/bin/python" tools/voice.py speak "$D" "$W" "$N"; fi
  "$W/c/bin/python" tools/voice.py "$2" "$D" "$W" "$N"
  tar -C "$W/out" -cf "$RUNNER_TEMP/voice.tar" .
fi
