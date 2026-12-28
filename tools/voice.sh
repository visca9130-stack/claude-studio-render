#!/usr/bin/env bash
# voice.sh setup|run <part> <parts>
set -euo pipefail
W="$RUNNER_TEMP/voice"; T="$RUNNER_TEMP/ticket.json"; D="content/projects/$(jq -r .episode "$T")/voice"; A="$(jq -r '.from // 0' "$T")"; B="$(jq -r '.first // 999' "$T")"; K="$(jq -r '.style // "clone"' "$T")"
if [ "$1" = setup ]; then
  mkdir -p "$W/out"
  python3 -m venv "$W/c"
  "$W/c/bin/pip" -q install 'setuptools<81' chatterbox-tts==0.1.7 soundfile faster-whisper --extra-index-url https://download.pytorch.org/whl/cpu &
  a=$!
  if [ "$K" = blend ]; then
    python3 -m venv "$W/k"; "$W/k/bin/pip" -q install kokoro-onnx soundfile numpy
    U=https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0
    curl -sSL --fail --retry 4 -o "$W/kokoro.onnx" $U/kokoro-v1.0.onnx; curl -sSL --fail --retry 4 -o "$W/voices.bin" $U/voices-v1.0.bin
  fi
  wait $a
else
  R="$D/ref.mp3"; [ -f "$R" ] || R=content/brand/lucien-vale/voice-ref.mp3
  ffmpeg -v error -i "$R" -af highpass=f=70,loudnorm=I=-20:TP=-2 -ac 1 -ar 24000 "$W/ref.wav"
  if [ "$K" = blend ]; then "$W/k/bin/python" tools/voice.py speak "$D" "$W" "$A" "$B" "$2" "$3"; fi
  "$W/c/bin/python" tools/voice.py "$K" "$D" "$W" "$A" "$B" "$2" "$3"
  tar -C "$W/out" -cf "$RUNNER_TEMP/voice.tar" .
fi
