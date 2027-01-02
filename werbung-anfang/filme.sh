#!/bin/bash
# filme.sh <bilderordner> [1..9]: macht aus den fertigen Bildern E1.mp4 bis E9.mp4 (12 B/s, 1080 × 1920).
set -e
hier=$(cd "$(dirname "$0")" && pwd)
g=(0 36 72 91 113 131 163 210 233 276)
for e in ${2:-1 2 3 4 5 6 7 8 9}; do
  von=${g[$((e-1))]}; n=$((${g[$e]}-von))
  # Lanczos und ein Hauch Nachschärfen; das feine Korn verdeckt die Vergrößerung und wirkt wie eine echte Kamera.
  ffmpeg -v error -y -framerate 12 -start_number $von -i "$1/%04d.png" -frames:v $n \
    -vf "scale=1080:1920:flags=lanczos,unsharp=5:5:0.45:3:3:0,noise=alls=3:allf=t,format=yuv420p" \
    -c:v libx264 -preset slow -crf 14 -colorspace bt709 -color_primaries bt709 -color_trc bt709 -movflags +faststart "$hier/E$e.mp4"
done
