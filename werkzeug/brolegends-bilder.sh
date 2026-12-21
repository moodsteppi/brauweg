#!/bin/bash
# BroLegends: gelieferte Bilder einbauen (docs/brolegends-bildbestellung.md).
#
# Aufruf:  werkzeug/brolegends-bilder.sh ~/Desktop/brolegends-bilder
#
# Erwartet im Quellordner die Unterordner elemente/, faehigkeiten/, gegenstaende/, zustaende/ (und kunst/ für die
# großen Bilder von Start, Laden und Ende) mit Dateien wie eis.png oder schneeball.jpg. Jedes Bild wird auf
# 256 x 256 verkleinert (kunst/: längste Seite 1600, Seitenverhältnis bleibt) und als WebP (Qualität 85) nach
# packages/client/src/minispiele/brolegends/bilder/<gruppe>/<name>.webp gelegt. Das Spiel findet es dort von selbst
# (bilder.ts, import.meta.glob). Warum WebP und klein: ein PNG aus dem Generator hat 1-2 MB, das ginge an jedes
# Handy (docs/JETZT-AUSFUEHREN.md). Braucht sips (macOS) und cwebp (brew install webp).
set -euo pipefail

quelle="${1:?Ordner mit den Bildern angeben, z. B. ~/Desktop/brolegends-bilder}"
wurzel="$(cd "$(dirname "$0")/.." && pwd)"
ziel="$wurzel/packages/client/src/minispiele/brolegends/bilder"
command -v cwebp >/dev/null || { echo "cwebp fehlt: brew install webp"; exit 1; }
command -v sips >/dev/null || { echo "sips fehlt (nur auf dem Mac dabei)"; exit 1; }

tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
anzahl=0
for gruppe in elemente faehigkeiten gegenstaende zustaende kunst; do
  [ -d "$quelle/$gruppe" ] || continue
  mkdir -p "$ziel/$gruppe"
  for datei in "$quelle/$gruppe"/*; do
    [ -f "$datei" ] || continue
    name="$(basename "$datei")"
    name="${name%.*}"
    # Nur Kleinbuchstaben, Ziffern und Bindestrich: Der Name ist die Kennung im Code.
    if ! [[ "$name" =~ ^[a-z0-9-]+$ ]]; then
      echo "uebersprungen (Name): $datei"
      continue
    fi
    if [ "$gruppe" = kunst ]; then
      # Die großen Bilder für Start, Laden und Ende: Seitenverhältnis behalten, längste Seite 1600, etwas stärker gepackt.
      sips -s format png -Z 1600 "$datei" --out "$tmp/$name.png" >/dev/null
      cwebp -quiet -q 80 "$tmp/$name.png" -o "$ziel/$gruppe/$name.webp"
    else
      # Erst quadratisch auf 256 bringen (sips kann jedes Eingangsformat), dann WebP.
      sips -s format png -z 256 256 "$datei" --out "$tmp/$name.png" >/dev/null
      cwebp -quiet -q 85 "$tmp/$name.png" -o "$ziel/$gruppe/$name.webp"
    fi
    echo "$gruppe/$name.webp  $(($(stat -f%z "$ziel/$gruppe/$name.webp") / 1024)) kB"
    anzahl=$((anzahl + 1))
  done
done
echo "$anzahl Bilder eingebaut in $ziel"
