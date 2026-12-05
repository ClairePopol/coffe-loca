#!/bin/sh
# Rebuilds the hero animation frames in public/image-sequence/<prefix>wide and <prefix>tall from a folder of PNG frames.
#
# 1. Frames: from a video, e.g. 16 fps →  ffmpeg -i video.mp4 -vf fps=16 -start_number 1 ~/hero-hd/v2/src/frame-%03d.png
# 2. Upscale 4x with Real-ESRGAN (https://github.com/xinntao/Real-ESRGAN, ncnn-vulkan build, needs a Vulkan GPU):
#      realesrgan-ncnn-vulkan -i ~/hero-hd/v2/src -o ~/hero-hd/v2/x4 -n realesrgan-x4plus -f png
# 3. Then:  sh scripts/build-hero-frames.sh ~/hero-hd/v2/x4 v2-     (JOBS=N limits parallel conversions; default nproc)
#    Without the upscale, keep the files near the source size instead of blowing them up (same look, far smaller):
#      WIDE_W=1280 TALL_H=928 sh scripts/build-hero-frames.sh ~/hero-hd/v2/src v2-
#
# Output (WebP q80), numbered 001.. in file-name order:
#   <prefix>wide/NNN.webp  WIDE_W wide (default 1920)                          landscape screens
#   <prefix>tall/NNN.webp  TALL_H high (default 1428), centre crop at 886:1428  portrait phones
# Frames are cached for a year (public/_headers), so new frames go to a NEW prefix; then point HERO_FRAMES in
# components/SequenceScroll.tsx at it (and set the frame count).
set -eu
SRC=${1:?usage: build-hero-frames.sh <folder with PNG frames> [output prefix, e.g. v2-]}
PREFIX=${2:-}
WIDE_W=${WIDE_W:-1920}
TALL_H=${TALL_H:-1428}
TALL_W=$(( (TALL_H * 886 + 714) / 1428 ))
OUT=$(dirname "$0")/../public/image-sequence
mkdir -p "$OUT/${PREFIX}wide" "$OUT/${PREFIX}tall"
i=0
for f in "$SRC"/*.png; do
  i=$((i + 1))
  printf '%s %03d\n' "$f" "$i"
done | xargs -P "${JOBS:-$(nproc)}" -n 2 sh -c '
  magick "$0" -filter Lanczos -resize '"$WIDE_W"'x -quality 80 -define webp:method=6 "'"$OUT/${PREFIX}"'wide/$1.webp"
  magick "$0" -filter Lanczos -resize x'"$TALL_H"' -gravity center -crop '"$TALL_W"'x'"$TALL_H"'+0+0 +repage -quality 80 -define webp:method=6 "'"$OUT/${PREFIX}"'tall/$1.webp"'
echo "${PREFIX}wide: $(ls "$OUT/${PREFIX}wide" | wc -l) frames, $(du -sh "$OUT/${PREFIX}wide" | cut -f1); ${PREFIX}tall: $(ls "$OUT/${PREFIX}tall" | wc -l) frames, $(du -sh "$OUT/${PREFIX}tall" | cut -f1)"
