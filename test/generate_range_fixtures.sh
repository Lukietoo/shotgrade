#!/usr/bin/env bash
# Local test fixtures only: synthetic black video and a composite of the bundled
# CC BY 4.0 S1 with synthetic black frames. S1 attribution in public/samples/ATTRIBUTION.txt.
set -euo pipefail
cd "$(dirname "$0")/.."
ffmpeg -hide_banner -loglevel error -y -f lavfi -i 'color=black:s=960x540:r=15:d=1.5' -i public/samples/above-head-shot.webm -f lavfi -i 'color=black:s=960x540:r=15:d=1.5' -filter_complex '[0:v]setsar=1[p];[1:v]fps=15,setsar=1[m];[2:v]setsar=1[s];[p][m][s]concat=n=3:v=1:a=0[out]' -map '[out]' -an -c:v libvpx-vp9 -b:v 0 -crf 30 /tmp/shotgrade-range-composite.webm
ffmpeg -hide_banner -loglevel error -y -f lavfi -i 'color=black:s=160x90:r=15:d=65' -an -c:v libvpx-vp9 -b:v 0 -crf 35 /tmp/shotgrade-long-black.webm
