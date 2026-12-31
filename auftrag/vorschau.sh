#!/bin/bash
# auftrag/vorschau.sh <Befehl …>: startet die Vorschau auf 5235 nur so lange, wie der Befehl läuft. Vorher einmal `npm ci` und den Kern bauen.
W="$(cd "$(dirname "$0")/.." && pwd)"; export NODE_PATH=$(npm root -g) PORT=5235
( cd "$W/packages/client" && exec node "$W/node_modules/vite/bin/vite.js" --port 5235 --strictPort --host 127.0.0.1 > /tmp/vite.log 2>&1 ) & server=$!
trap 'kill "$server" 2>/dev/null' EXIT
for i in $(seq 60); do curl -s -m 5 -o /dev/null http://127.0.0.1:5235/ && break; sleep 1; done
"$@"
