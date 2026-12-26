#!/usr/bin/env bash
# Synthetic framing layout using bundled real PLOS S1 CC BY 4.0 video.
# Left placement tests the app (not a new independent or side-view shot).
set -euo pipefail
cd "$(dirname "$0")/.."
ffmpeg -hide_banner -loglevel error -y -i public/samples/above-head-shot.webm -vf 'crop=288:378:336:108,pad=960:540:120:80:color=black' -an -c:v libvpx-vp9 -b:v 0 -crf 28 /tmp/shotgrade-left-demo.webm
