#!/usr/bin/env bash
# fit.sh <in> <out>: copies the video, or re-encodes it at the same resolution when it is larger than the agreed upload size.
set -euo pipefail
max="$(jq -r .reviewSize "$RUNNER_TEMP/ticket.json")"
if [ "$(stat -c %s "$1")" -lt $((max * 98 / 100)) ]; then exec ffmpeg -v error -y -i "$1" -c copy -movflags +faststart "$2"; fi
d="$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$1")"
k="$(awk -v m="$max" -v d="$d" 'BEGIN{printf "%d", m*8/d/1000*0.92-320}')"
ffmpeg -v error -y -i "$1" -c:v libx264 -preset fast -crf 17 -maxrate "${k}k" -bufsize "$((k * 2))k" -pix_fmt yuv420p -c:a copy -movflags +faststart "$2"
