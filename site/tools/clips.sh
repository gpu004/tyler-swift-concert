#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/.."
film="${1:?Usage: tools/clips.sh <folder with 1.mkv to 5.mkv from tools/film.ts>}"

cut() {
  local name="$1" inputs=() joined="" count=0
  shift
  for shot in "$@"; do
    IFS=: read -r level start length <<<"$shot"
    inputs+=(-ss "$start" -t "$length" -i "$film/$level.mkv")
    joined+="[$count:v]"
    count=$((count + 1))
  done
  ffmpeg -y -loglevel error "${inputs[@]}" \
    -filter_complex "${joined}concat=n=$count,scale=960:600:flags=neighbor,format=yuv420p" \
    -c:v libx264 -preset veryslow -crf 31 -movflags +faststart "public/clips/$name.mp4"
  ffmpeg -y -loglevel error -i "public/clips/$name.mp4" -frames:v 1 -q:v 4 "public/clips/$name.jpg"
}

cut trailer 1:6.0:2.4 2:6.8:1.8 3:5.2:2.0 4:8.0:1.8 5:4.8:1.6 5:17.4:2.6
cut 42 1:2.6:7.4
cut 33 2:1.3:8.0
cut 21 3:2.0:8.0
cut 13 4:3.0:8.4
cut lobby 5:4.6:3.4 5:12.4:1.8 5:17.0:3.0
