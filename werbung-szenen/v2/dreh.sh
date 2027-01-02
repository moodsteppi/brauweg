#!/bin/bash
# dreh.sh <name,name…>: nimmt Szenen von Video 2 auf → werbung-szenen/v2/roh/<name>.mp4 (1080×1920, 30 Bilder je Sekunde). Eine Bahn; mehrere gleichzeitig mit eigenem PORT.
O=$(cd "$(dirname "$0")" && pwd); export NODE_PATH=$(npm root -g) PORT=${PORT:-5260} MP4=1 DPR=2 ZIEL=$O/roh; mkdir -p "$O/roh"
node "$O/diene.mjs" "$PORT" & s=$!; trap 'kill "$s" 2>/dev/null' EXIT; sleep .5; cd "$O" && node film.cjs szenen.json "$1" 30 540x960
