"""Kleine Kacheln für die Golf-Knöpfe der Startseiten-Kulisse (docs/ASSETS-START-KULISSEN.md).

    python3 packages/client/werkzeug/kulisse/texturen.py [freunde.png]

Die Bahn-Texturen unter public/golf/neu sind 1024 px und je rund 210 kB gross.
Für einen Knopf von 96 px Höhe wäre das auf jeder Startseite vergeudet; hier
entstehen daraus zwei kleine Kacheln.
"""
import sys
from pathlib import Path

from PIL import Image

public = Path(__file__).resolve().parents[2] / "public"
ziel = public / "start/gruppe/kulisse"


def mische(rgb: Image.Image, farbe: tuple[int, int, int], anteil: float) -> Image.Image:
    return Image.blend(rgb, Image.new("RGB", rgb.size, farbe), anteil)


holz = Image.open(public / "golf/neu/holz.webp").convert("RGB").resize((420, 420), Image.LANCZOS)
mische(holz, (255, 190, 110), 0.28).save(ziel / "golf/holz.webp", quality=80, method=6)
rasen = Image.open(public / "golf/neu/burgrasen.webp").convert("RGB").resize((240, 240), Image.LANCZOS)
mische(rasen, (108, 201, 60), 0.5).save(ziel / "golf/rasen.webp", quality=78, method=6)
if len(sys.argv) > 1:
    freunde = Image.open(sys.argv[1])
    freunde.resize((132, round(132 * freunde.height / freunde.width)), Image.LANCZOS).save(ziel / "schuhkarton/freunde.webp", quality=86, method=6)
