#!/bin/sh
# Rebuilds the hero animation frames in public/image-sequence/{wide,tall}/ from the source frames in image-sequence/.
#
# 1. Upscale the 1280x714 source 4x with Real-ESRGAN (https://github.com/xinntao/Real-ESRGAN, ncnn-vulkan build,
#    model realesrgan-x4plus; needs a Vulkan GPU, ~3.7 GB of PNGs):
#      realesrgan-ncnn-vulkan -i image-sequence -o ~/hero-hd/x4 -n realesrgan-x4plus -f png
# 2. Then run this script:  sh scripts/build-hero-frames.sh ~/hero-hd/x4   (JOBS=N limits parallel conversions; default nproc)
#
# Output (WebP q80):
#   wide/001..161.webp  1920x1071  landscape screens            (~97 KB each)
#   tall/001..161.webp   886x1428  centre crop for portrait phones (~76 KB each)
# Frames are cached for a year (public/_headers), so if they ever change, rename the folders and update
# FRAME_SETS in components/SequenceScroll.tsx.
set -eu
SRC=${1:?usage: build-hero-frames.sh <folder with ezgif-frame-NNN.png>}
OUT=$(dirname "$0")/../public/image-sequence
mkdir -p "$OUT/wide" "$OUT/tall"
for f in "$SRC"/ezgif-frame-*.png; do
  num=$(basename "$f" .png | sed 's/ezgif-frame-//')
  echo "$f $num"
done | xargs -P "${JOBS:-$(nproc)}" -n 2 sh -c '
  magick "$0" -filter Lanczos -resize 1920x -quality 80 -define webp:method=6 "'"$OUT"'/wide/$1.webp"
  magick "$0" -filter Lanczos -resize x1428 -gravity center -crop 886x1428+0+0 +repage -quality 80 -define webp:method=6 "'"$OUT"'/tall/$1.webp"'
echo "wide: $(ls "$OUT/wide" | wc -l) frames, $(du -sh "$OUT/wide" | cut -f1); tall: $(ls "$OUT/tall" | wc -l) frames, $(du -sh "$OUT/tall" | cut -f1)"
