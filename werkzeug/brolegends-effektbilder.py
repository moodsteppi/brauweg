#!/usr/bin/env python3
"""BroLegends: die Bilder der dreizehnten Runde einbauen (docs/BROLEGENDS.md, „Effektbilder").

Aufruf:  python3 werkzeug/brolegends-effektbilder.py ~/Desktop/brolegends-bilder/higgsfield-runde13

Am 19.12.2026 mit Higgsfield erzeugt (Seedream 5.5, je Bogen ein Bild von 2048 x 2048). Erwartet im Quellordner:

- bogen1.png, bogen2.png: je neun Bilder für Fähigkeiten im Raster 3 x 3 mit schwarzen Stegen. Sie werden
  ausgeschnitten und als bilder/faehigkeiten/<kennung>.webp (256 x 256) abgelegt, das Krabbennest unter
  bilder/gegenstaende/. Die Kennungen stehen unten in BOGEN.
- funken.png: 16 Leuchtteilchen auf Schwarz (4 x 4) — für additives Mischen, darum ohne Deckkraft.
- stuecke.png: 16 gemalte Brocken (4 x 4) auf Weiß. Das Weiß wird von den Rändern jedes Felds her weggeflutet.
  Weiße Motive auf Weiß (Schneewolke, Feder, Frostfleck, Schneeball) verlieren dabei Ränder; die Bühne nimmt
  sie nicht (siehe buehne/effektbilder.ts).
- siegel.png: neun Runensiegel auf Schwarz (3 x 3), eins je Element, eins für Beschwörungen, ein Warnring, ein Stern.
- wesen.png: neun kleine Wesen mit durchsichtigem Grund (3 x 3): Möwen, Fledermäuse, Wolke, Irrlichter, Kugelblitz.
- vasallen.png: 2 x 2 mit Stegen — Wappen Blau, Wappen Rot, Stahl, Rinde.

Die Bögen bleiben als Atlas zusammen (ein Bild, ein Zeichenaufruf je Mischart); welches Feld was zeigt, steht in
packages/client/src/minispiele/brolegends/buehne/effektbilder.ts. Braucht Pillow (mit WebP), numpy und scipy.
"""

import sys
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage

WURZEL = Path(__file__).resolve().parent.parent
BILDER = WURZEL / 'packages/client/src/minispiele/brolegends/bilder'

BOGEN = {
    'bogen1': ['auto-eis', 'auto-feuer', 'auto-blitz', 'auto-tier', 'auto-erde', 'auto-dunkel', 'wurzelbrut', 'golem', 'schneemann'],
    'bogen2': ['moewen', 'orca', 'irrlichter', 'vulkan', 'kugelblitz', 'gewitterwolke', 'zwilling', 'fledermaeuse', 'krabbennest'],
}
GEGENSTAENDE = {'krabbennest'}


def rinnen(profil: np.ndarray, teile: int) -> list[int]:
    """Die dunkelsten Stellen nahe den Teilungslinien — dort liegen die schwarzen Stege."""
    n = len(profil)
    glatt = np.convolve(profil, np.ones(7), mode='same')
    orte = []
    for k in range(1, teile):
        mitte = n * k // teile
        orte.append(mitte - 60 + int(np.argmin(glatt[mitte - 60 : mitte + 60])))
    return orte


def felder(bild: Image.Image, teile: int, rand: int) -> list[Image.Image]:
    """Ein Raster mit schwarzen Stegen in Quadrate schneiden (zeilenweise)."""
    grau = np.asarray(bild.convert('L')).astype(np.float32)
    xs = [0, *rinnen(grau.sum(axis=0), teile), bild.width]
    ys = [0, *rinnen(grau.sum(axis=1), teile), bild.height]
    aus = []
    for r in range(teile):
        for c in range(teile):
            x0, x1, y0, y1 = xs[c] + rand, xs[c + 1] - rand, ys[r] + rand, ys[r + 1] - rand
            s = min(x1 - x0, y1 - y0)
            mx, my = (x0 + x1) // 2, (y0 + y1) // 2
            aus.append(bild.crop((mx - s // 2, my - s // 2, mx - s // 2 + s, my - s // 2 + s)))
    return aus


def sichere(bild: Image.Image, pfad: Path, guete: int) -> None:
    pfad.parent.mkdir(parents=True, exist_ok=True)
    bild.save(pfad, 'WEBP', quality=guete, method=6)
    print(f'{pfad.relative_to(BILDER)}  {bild.width} x {bild.height}  {pfad.stat().st_size // 1024} kB')


def weiss_weg(bild: Image.Image, teile: int) -> Image.Image:
    """Das Weiß um die Brocken durchsichtig machen: je Feld von dessen Rand her, damit Weißes im Motiv bleibt."""
    a = np.asarray(bild.convert('RGB')).astype(np.float32) / 255.0
    hell = a.min(axis=2)
    deck = np.ones(hell.shape, dtype=np.float32)
    h, w = hell.shape
    for r in range(teile):
        for c in range(teile):
            y0, y1, x0, x1 = h * r // teile, h * (r + 1) // teile, w * c // teile, w * (c + 1) // teile
            feld = hell[y0:y1, x0:x1]
            marken, _ = ndimage.label(feld > 0.9)
            am_rand = np.unique(np.concatenate([marken[0], marken[-1], marken[:, 0], marken[:, -1]]))
            grund = np.isin(marken, am_rand[am_rand > 0])
            # Am Übergang weich: je weißer, desto durchsichtiger, aber nur neben dem weggefluteten Grund.
            nah = ndimage.binary_dilation(grund, iterations=3)
            weich = np.clip((1.0 - feld) / 0.25, 0.0, 1.0)
            d = np.ones(feld.shape, dtype=np.float32)
            d[nah] = weich[nah]
            d[grund] = 0.0
            deck[y0:y1, x0:x1] = d
    rgba = np.dstack([a, deck])
    return Image.fromarray((rgba * 255).astype(np.uint8), 'RGBA')


def main() -> None:
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    quelle = Path(sys.argv[1]).expanduser()

    for bogen, namen in BOGEN.items():
        bild = Image.open(quelle / f'{bogen}.png').convert('RGB')
        for name, feld in zip(namen, felder(bild, 3, 16)):
            gruppe = 'gegenstaende' if name in GEGENSTAENDE else 'faehigkeiten'
            sichere(feld.resize((256, 256), Image.LANCZOS), BILDER / gruppe / f'{name}.webp', 85)

    sichere(Image.open(quelle / 'funken.png').convert('RGB').resize((1024, 1024), Image.LANCZOS), BILDER / 'effekte/funken.webp', 82)
    sichere(weiss_weg(Image.open(quelle / 'stuecke.png'), 4).resize((1024, 1024), Image.LANCZOS), BILDER / 'effekte/stuecke.webp', 82)
    sichere(Image.open(quelle / 'siegel.png').convert('RGB').resize((1536, 1536), Image.LANCZOS), BILDER / 'effekte/siegel.webp', 80)
    sichere(Image.open(quelle / 'wesen.png').convert('RGBA').resize((1536, 1536), Image.LANCZOS), BILDER / 'effekte/wesen.webp', 84)

    wappen_blau, wappen_rot, stahl, rinde = felder(Image.open(quelle / 'vasallen.png').convert('RGB'), 2, 20)
    sichere(wappen_blau.resize((256, 256), Image.LANCZOS), BILDER / 'effekte/wappen-blau.webp', 84)
    sichere(wappen_rot.resize((256, 256), Image.LANCZOS), BILDER / 'effekte/wappen-rot.webp', 84)
    sichere(stahl.resize((256, 256), Image.LANCZOS), BILDER / 'effekte/stahl.webp', 82)
    sichere(rinde.resize((512, 512), Image.LANCZOS), BILDER / 'effekte/rinde.webp', 82)


if __name__ == '__main__':
    main()
