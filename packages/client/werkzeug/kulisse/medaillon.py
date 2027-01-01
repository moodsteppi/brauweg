"""Das runde Spielbild im „Spielen“-Knopf des Schuhkartons: ein Ausschnitt der
Kulisse mit dem Grundpinguin darin (docs/ASSETS-START-KULISSEN.md).

    python3 packages/client/werkzeug/kulisse/medaillon.py <hoch.png von szene.cjs>
"""
import sys
from pathlib import Path

from PIL import Image

ordner = Path(__file__).resolve().parents[2] / "public/start/gruppe/kulisse/schuhkarton"
szene = Image.open(sys.argv[1]).convert("RGB")
blatt = Image.open(ordner / "figuren/basis/stand.webp").convert("RGBA")
k = blatt.height
figur = blatt.crop((0, 0, k, k))
# Wie auf der Bühne: Füße auf der Podestlinie (rund 104 cqw unter der Szenenoberkante), Figur gut eine Bühnenbreite hoch.
b = szene.width
hoehe = round(b * 1.0)
figur = figur.resize((round(figur.width * hoehe / figur.height), hoehe), Image.LANCZOS)
fuss = round(b * 1.34)
szene.paste(figur, ((b - figur.width) // 2, fuss - round(hoehe * 0.951)), figur)
oben = figur.getbbox()[1]
kante = round(b * 0.62)
y0 = fuss - round(hoehe * 0.951) + oben - round(kante * 0.16)
szene.crop(((b - kante) // 2, y0, (b + kante) // 2, y0 + kante)).resize((192, 192), Image.LANCZOS).save(ordner / "medaillon.webp", quality=84, method=6)
