#!/bin/sh
# Baut die Raid-Autos neu: modell.js in Headless Blender (Baku), dann packen.mjs → packages/client/public/raid/modelle/autos.glb
#   sh werkzeug/autos/bauen.sh            alle sechs Formen in drei Stufen (gleiches Skript = gleiche Datei)
#   sh werkzeug/autos/bauen.sh nur-packen  nur Normalen/Verdeckung/GLB aus den letzten rohen Netzen
# Umgebung: BA (Pfad zu ba, sonst ~/.local/bin/ba), ROH (Ordner für Zwischendateien), MESHOPT (meshopt_encoder.js, falls das Paket fehlt), ZIEL
set -e
H=$(cd "$(dirname "$0")" && pwd); BA=${BA:-$HOME/.local/bin/ba}; ROH=${ROH:-$H/../../node_modules/.cache/autos}; ZIEL=${ZIEL:-$H/../../packages/client/public/raid/modelle/autos.glb}
mkdir -p "$ROH"
if [ "$1" != nur-packen ]; then "$BA" --session auto script.run --path "$H/modell.js" --root "$ROH" > "$ROH/baku.json"; tail -c 700 "$ROH/baku.json"; echo; fi
node "$H/packen.mjs" "$ROH" "$ZIEL"
