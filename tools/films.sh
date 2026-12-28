#!/usr/bin/env bash
# films.sh <episode dir>: downloads the clips named in clips.txt (name, archive.org item, start second, file name if different) onto this machine.
set -euo pipefail
cd "$1"; mkdir -p assets/video
one() {
  for k in 1 2 3 4; do
    timeout 240 ffmpeg -v error -y -ss "$3" -i "https://archive.org/download/$2/${4:-$2}.mp4" -t 12 -an -vf "yadif=deint=interlaced,scale=640:480,setsar=1" -r 30 -c:v libx264 -crf 14 -preset fast -pix_fmt yuv420p "assets/video/$1.mp4" </dev/null || true
    d=$(ffprobe -v error -show_entries format=duration -of csv=p=0 "assets/video/$1.mp4" 2>/dev/null || echo 0)
    if [ "${d%.*}" -ge 11 ]; then return 0; fi
    sleep $((k * 5))
  done
  echo "clip missing"; return 1
}
export -f one
xargs -P 5 -L 1 bash -c 'one "$@"' _ < clips.txt
