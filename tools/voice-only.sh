#!/usr/bin/env bash
# voice-only.sh <video> <voice> <out>: same pictures, sound replaced by the narration without music. Fails if the lengths differ.
set -euo pipefail
[ -f "$2" ] || { echo "no narration in the plan"; exit 1; }
len() { ffprobe -v error -select_streams "$2" -show_entries stream=duration -of csv=p=0 "$1" | head -1; }
ffmpeg -v error -y -i "$1" -i "$2" -map 0:v:0 -map 1:a:0 -c copy -movflags +faststart "$3"
awk -v a="$(len "$1" v:0)" -v b="$(len "$3" a:0)" 'BEGIN{d=a-b; if(d<0)d=-d; exit !(d<0.15)}' || { echo "sound and picture lengths differ"; exit 1; }
