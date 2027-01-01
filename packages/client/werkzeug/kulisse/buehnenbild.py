"""Macht aus einer gerenderten Bühne das Bild der Startseite (docs/ASSETS-START-KULISSEN.md).

    python3 packages/client/werkzeug/kulisse/buehnenbild.py <render.png> <golf|schuhkarton> <hoch|quer>
"""
import sys
from pathlib import Path

from PIL import Image

quelle, spiel, form = sys.argv[1:]
# Gras und Blätter vertragen weniger Güte als flache Farben, an deren Kanten man Klötzchen sähe.
guete = {"golf": {"hoch": 74, "quer": 70}, "schuhkarton": {"hoch": 86, "quer": 82}}[spiel][form]
ziel = Path(__file__).resolve().parents[2] / f"public/start/gruppe/kulisse/{spiel}/{form}.webp"
Image.open(quelle).convert("RGB").save(ziel, quality=guete, method=6)
print(ziel, ziel.stat().st_size // 1024, "kB")
