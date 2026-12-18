#!/usr/bin/env python3
"""BroLegends: die acht Kartenbilder einbauen (docs/BROLEGENDS.md, „Kartenbild").

Aufruf:  python3 werkzeug/brolegends-kartenbilder.py ~/Desktop/brolegends-bilder/karte-higgsfield [zielordner]

Erwartet im Quellordner schnee.png, pflaster.png, eis.png, waldboden.png, eisfels.png (Kacheln, 2048 x 2048),
drachensiegel.png und basisplatte.png (Zeichen auf Schwarz) und panorama.png (3120 x 1328). Legt sie als WebP nach
packages/client/src/minispiele/brolegends/bilder/karte/ — das Spiel findet sie dort von selbst (bilder.ts).

Was hier passiert, und warum nicht einfach cwebp:
- Kacheln: Die Bilder aus dem Generator schließen an den Rändern nicht an. Jede Kachel wird erst waagrecht, dann
  senkrecht um die halbe Breite verschoben über sich selbst geblendet — am Rand steht danach die Bildmitte, die
  Naht der Verschiebung liegt unter dem Original. Der Übergang folgt einer Wellenlinie, damit kein gerader
  Streifen entsteht. Große Helligkeitswolken werden gedämpft, sonst sieht man die Wiederholung von oben.
- Zeichen: Das Schwarz wird weggeschnitten. Die Basisplatte ist hell auf Schwarz, da genügt Fluten von den Ecken;
  das Drachensiegel läuft weich ins Schwarz aus und bekommt eine runde Maske, außen nach Helligkeit.
- Panorama: oben in eine einzige Himmelsfarbe ausgeblendet (für die Kuppel darüber), unten in die Dunstfarbe.
  Das Skript druckt beide Farben; sie stehen in buehne/Himmel.tsx.

Braucht Pillow (mit WebP), numpy und scipy.
"""

import sys
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage

WURZEL = Path(__file__).resolve().parent.parent
ZIEL = WURZEL / 'packages/client/src/minispiele/brolegends/bilder/karte'


def lade(pfad: Path) -> np.ndarray:
    return np.asarray(Image.open(pfad).convert('RGB')).astype(np.float32) / 255.0


def weich(t: np.ndarray) -> np.ndarray:
    t = np.clip(t, 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)


def welle(n: int, saat: int) -> np.ndarray:
    """Eine Wellenlinie von 0 bis 1 über n Punkte, die an sich selbst anschließt (nur ganze Frequenzen)."""
    zufall = np.random.default_rng(saat)
    x = np.arange(n) / n
    w = np.zeros(n, dtype=np.float32)
    for frequenz in (2, 3, 5, 8, 13):
        w += np.sin(2 * np.pi * (frequenz * x + zufall.random())) / frequenz**0.6
    return (w - w.min()) / (w.max() - w.min())


def naht_weg(a: np.ndarray, achse: int, rand: float, saat: int) -> np.ndarray:
    """Eine Achse nahtlos machen: am Rand das halb verschobene Bild, innen das Original."""
    n = a.shape[achse]
    quer = a.shape[1 - achse]
    abstand = np.minimum(np.arange(n), n - 1 - np.arange(n)).astype(np.float32) / n
    start = welle(quer, saat) * rand
    if achse == 1:
        maske = weich((abstand[None, :] - start[:, None]) / (rand * 0.6))
    else:
        maske = weich((abstand[:, None] - start[None, :]) / (rand * 0.6))
    verschoben = np.roll(a, n // 2, axis=achse)
    return a * maske[..., None] + verschoben * (1.0 - maske[..., None])


def kachel(name: str, quelle: Path, groesse: int, guete: int, rand: float = 0.07, flach: float = 0.6) -> None:
    a = lade(quelle / f'{name}.png')
    # Helligkeitswolken dämpfen: das stark Geglättete abziehen, den Mittelwert behalten.
    # (Auf einem Sechzehntel gerechnet und wieder vergrößert — die Wolken sind ohnehin grob.)
    klein = ndimage.zoom(a, (1 / 16, 1 / 16, 1), order=1)
    klein = ndimage.gaussian_filter(klein, sigma=(klein.shape[0] / 5, klein.shape[1] / 5, 0), mode='wrap')
    wolke = ndimage.zoom(klein, (a.shape[0] / klein.shape[0], a.shape[1] / klein.shape[1], 1), order=1)
    a = a - (wolke - a.mean(axis=(0, 1))) * flach
    a = naht_weg(a, 1, rand, 11)
    a = naht_weg(a, 0, rand, 23)
    bild = Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8)).resize((groesse, groesse), Image.LANCZOS)
    sichere(bild, name, guete)
    mittel = np.asarray(bild).reshape(-1, 3).mean(axis=0)
    print(f'   Mittelfarbe {name}: #{int(mittel[0]):02x}{int(mittel[1]):02x}{int(mittel[2]):02x}')


def rand_fuellen(rgb: np.ndarray, alpha: np.ndarray) -> np.ndarray:
    """Unter dem Durchsichtigen die Farbe des Rands weiterführen — sonst zieht der Filter Schwarz in die Kante."""
    fest = alpha > 0.5
    _, (iy, ix) = ndimage.distance_transform_edt(~fest, return_indices=True)
    return rgb[iy, ix]


def basisplatte(quelle: Path, groesse: int, guete: int) -> None:
    a = lade(quelle / 'basisplatte.png')
    hell = a.max(axis=2)
    # Der Grund ist das Schwarz, das mit dem Bildrand zusammenhängt; dunkle Fugen in der Platte bleiben.
    marken, _ = ndimage.label(hell < 0.09)
    am_rand = np.unique(np.concatenate([marken[0], marken[-1], marken[:, 0], marken[:, -1]]))
    grund = np.isin(marken, am_rand[am_rand > 0])
    grund = ndimage.binary_dilation(grund, iterations=3)
    alpha = ndimage.gaussian_filter((~grund).astype(np.float32), 2.0)
    alpha = weich((alpha - 0.5) / 0.45)
    zeichen(a, alpha, 'basisplatte', groesse, guete)


def drachensiegel(quelle: Path, groesse: int, guete: int) -> None:
    a = lade(quelle / 'drachensiegel.png')
    h, w, _ = a.shape
    y, x = np.mgrid[0:h, 0:w]
    r = np.hypot(x - w / 2, y - h / 2) / (w / 2)
    hell = ndimage.gaussian_filter(a.max(axis=2), 3.0)
    # Innen ganz da (die Runenscheibe), außen nur, was leuchtet oder Fels ist; ganz außen nichts.
    scheibe = 1.0 - weich((r - 0.80) / 0.10)
    fels = weich((hell - 0.07) / 0.16)
    alpha = np.maximum(scheibe, fels) * (1.0 - weich((r - 0.90) / 0.09))
    zeichen(a, alpha, 'drachensiegel', groesse, guete)


def zeichen(a: np.ndarray, alpha: np.ndarray, name: str, groesse: int, guete: int) -> None:
    rgb = rand_fuellen(a, alpha)
    rgba = np.dstack([rgb, alpha])
    bild = Image.fromarray((np.clip(rgba, 0, 1) * 255 + 0.5).astype(np.uint8), 'RGBA').resize((groesse, groesse), Image.LANCZOS)
    sichere(bild, name, guete)


def panorama(quelle: Path, breite: int, guete: int) -> None:
    a = lade(quelle / 'panorama.png')
    h = a.shape[0]
    # Oben: die Farbe des dunklen Himmels zwischen den Lichtern (der dunkelste Teil der obersten Zeilen).
    oben_zeilen = a[: h // 12].reshape(-1, 3)
    dunkel = oben_zeilen[np.argsort(oben_zeilen.sum(axis=1))[: len(oben_zeilen) // 5]]
    zenit = dunkel.mean(axis=0)
    dunst = a[-h // 20 :].reshape(-1, 3).mean(axis=0)
    zeile = np.arange(h, dtype=np.float32) / (h - 1)
    nach_oben = (1.0 - weich(zeile / 0.2))[:, None, None]
    nach_unten = weich((zeile - 0.80) / 0.14)[:, None, None]
    a = a * (1 - nach_oben) + zenit * nach_oben
    a = a * (1 - nach_unten) + dunst * nach_unten
    hoch = round(a.shape[0] * breite / a.shape[1] / 2) * 2
    bild = Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8)).resize((breite, hoch), Image.LANCZOS)
    sichere(bild, 'panorama', guete)
    farbe = lambda f: '#' + ''.join(f'{int(v * 255 + 0.5):02x}' for v in f)
    print(f'   Zenit {farbe(zenit)}  Dunst {farbe(dunst)}  ({breite} x {hoch})')


def sichere(bild: Image.Image, name: str, guete: int) -> None:
    pfad = ZIEL / f'{name}.webp'
    bild.save(pfad, 'WEBP', quality=guete, method=6, exact=True)
    print(f'{name}.webp  {bild.width} x {bild.height}  {pfad.stat().st_size // 1024} kB')


def main() -> None:
    global ZIEL
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    quelle = Path(sys.argv[1]).expanduser()
    if len(sys.argv) > 2:
        ZIEL = Path(sys.argv[2]).expanduser()
    ZIEL.mkdir(parents=True, exist_ok=True)
    kachel('schnee', quelle, 1024, 78, rand=0.10, flach=0.35)
    kachel('pflaster', quelle, 1024, 72, rand=0.05, flach=0.7)
    kachel('eis', quelle, 1024, 76, rand=0.08, flach=0.7)
    kachel('waldboden', quelle, 1024, 72, rand=0.06, flach=0.6)
    kachel('eisfels', quelle, 768, 76, rand=0.06, flach=0.6)
    drachensiegel(quelle, 1024, 80)
    basisplatte(quelle, 1024, 80)
    panorama(quelle, 2048, 80)
    gesamt = sum(p.stat().st_size for p in ZIEL.glob('*.webp'))
    print(f'zusammen {gesamt / 1024:.0f} kB')


if __name__ == '__main__':
    main()
