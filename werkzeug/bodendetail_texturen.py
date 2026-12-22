#!/usr/bin/env python3
"""Oberfläche von Fahrbahn und Gehweg (packages/client/raid/client/bodendetail.ts): ein Graustufen-Streifen als WebP.

Aufruf: python3 werkzeug/bodendetail_texturen.py [--vorschau ordner]     braucht numpy, scipy und Pillow

Der Streifen enthält je Schicht N × N Pixel untereinander, nur Höhen und Tonwerte. Normalen rechnet der Client beim Laden daraus:
Farbkanäle speichert WebP nur halb so fein. Alles ist kachelbar (Nachbarsuche auf dem Ring), außer den Einsätzen: Die liegen einzeln
in vier Feldern und sind am Feldrand unversehrte Fahrbahn.
Schichten: 0 Splitt Höhe, 1 Splitt Ton (2 m), 2 lange Risse, 3 Netzrisse (6 m), 4 Einsätze Höhe, 5 Einsätze Ton (je Feld 2 m).
Höhe: 255 = Oberfläche, 0 = tiefste Stelle (Risse 2,5 cm, Einsätze 9 cm).
"""
import os, sys
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter
from scipy.spatial import cKDTree

N = 1024
ZIEL = os.path.join(os.path.dirname(__file__), '..', 'packages', 'client', 'public', 'raid', 'bodendetail', 'boden.webp')
J, I = np.meshgrid(np.arange(N), np.arange(N))
GX, GY = (J + 0.5) / N, (I + 0.5) / N


def glatt(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def rauschen(keim, wellen, n=N, stufen=3):
    """Kachelbares Rauschen: wellen Schwingungen über das Bild, Mittel 0, Streuung 1"""
    z = np.random.default_rng(keim).standard_normal((n, n))
    aus = np.zeros((n, n))
    for s in range(stufen):
        b = gaussian_filter(z, n / (wellen * 2 ** s) / 3.2, mode='wrap')
        aus += b / b.std() * 0.55 ** s
    return aus / aus.std()


def punkte(keim, zahl, streu=0.9):
    """zahl × zahl Punkte auf einem Raster mit Streuung: gleichmäßig verteilt, ohne Löcher und Klumpen"""
    z = np.random.default_rng(keim)
    j, i = np.meshgrid(np.arange(zahl), np.arange(zahl))
    p = np.stack([j.ravel(), i.ravel()], 1) + 0.5 + (z.random((zahl * zahl, 2)) - 0.5) * streu
    return (p / zahl) % 1.0


def zellen(p, x, y):
    """Abstand zur Grenze der nächsten Zelle (Anteil der Bildbreite), Nummer der Zelle und der Nachbarzelle"""
    q = np.stack([x.ravel() % 1.0, y.ravel() % 1.0], 1)
    _, n = cKDTree(p, boxsize=1.0).query(q, k=2, workers=-1)
    r = (p[n] - q[:, None] + 0.5) % 1.0 - 0.5  # kürzester Weg über den Ring
    a, b = r[:, 0], r[:, 1]
    ab = b - a
    d = np.abs(((a + b) * 0.5 * ab).sum(1)) / np.maximum(np.hypot(ab[:, 0], ab[:, 1]), 1e-9)
    return d.reshape(x.shape), n[:, 0].reshape(x.shape), n[:, 1].reshape(x.shape)


def splitt():
    """Asphaltdeckschicht 0/8: dicht gepackte gebrochene Steine in dunklem Bitumen, einzelne ausgebrochen"""
    zahl = 235
    p = punkte(1, zahl, 0.95)
    d, nr, _ = zellen(p, GX + rauschen(2, 260, stufen=1) * 0.0006, GY + rauschen(3, 260, stufen=1) * 0.0006)
    z = np.random.default_rng(4)
    hoch, ton, weg = 0.62 + 0.38 * z.random(zahl ** 2), z.random(zahl ** 2), z.random(zahl ** 2) < 0.035
    hoch[weg] = 0.12
    stein = glatt(0.0002, 0.0014, d)
    hoehe = 0.25 + (hoch[nr] - 0.25) * stein
    hoehe += rauschen(5, 14) * 0.03
    farbe = 0.40 + 0.26 * ton
    farbe[ton > 0.93] = 0.95
    farbe[(ton > 0.86) & (ton <= 0.93)] = 0.74
    farbe[ton < 0.08] = 0.2
    farbe[weg] = 0.12
    t = 0.2 + (farbe[nr] - 0.2) * glatt(0.0, 0.0011, d)
    return np.clip(hoehe, 0, 1), np.clip(t, 0, 1)


def lange_risse():
    """Wenige lange Risse: ausgewählte Zellgrenzen mit verbogenem Verlauf, dazu feinere Seitenrisse"""
    wx, wy = rauschen(11, 5, stufen=5) * 0.016, rauschen(12, 5, stufen=5) * 0.016
    breit = rauschen(13, 22)
    h = np.ones((N, N))
    for keim, zahl, anteil, b in ((14, 3, 0.62, 0.0021), (15, 7, 0.2, 0.0013)):
        d, a, c = zellen(punkte(keim, zahl, 1.0), GX + wx, GY + wy)
        lo, hi = np.minimum(a, c), np.maximum(a, c)
        z = np.random.default_rng(keim + 100).random((zahl ** 2, zahl ** 2))
        da = z[lo, hi] < anteil
        w = b * np.clip(0.75 + 0.55 * breit, 0.12, 1.9)
        spalt = 1 - glatt(w * 0.35, w * 1.15, d)
        rand = (1 - glatt(w, w + 0.0035, d)) * 0.28 * np.clip(0.4 + breit * 0.6, 0, 1)  # ausgebrochene Kanten
        h = np.minimum(h, np.where(da, 1 - np.maximum(spalt, rand), 1))
    return h


def netzrisse():
    """Krokodilhaut: Schollen von einer Handbreit, unterschiedlich weit abgesackt"""
    wx, wy = rauschen(21, 30, stufen=3) * 0.0035, rauschen(22, 30, stufen=3) * 0.0035
    zahl = 40
    d, a, _ = zellen(punkte(23, zahl, 0.9), GX + wx, GY + wy)
    sack = np.random.default_rng(24).random(zahl ** 2) ** 3 * 0.3
    w = 0.0012 * np.clip(1 + 0.5 * rauschen(25, 26), 0.25, 2.2)
    return np.clip(1 - np.maximum(1 - glatt(w * 0.3, w * 1.2, d), sack[a] + (1 - glatt(w, w + 0.002, d)) * 0.25), 0, 1)


def einsaetze():
    """Vier Felder je 2 × 2 m: drei Schlaglöcher und ein Kanaldeckel. Ton: helles Schotterbett bzw. Gusseisen"""
    n = N // 2
    j, i = np.meshgrid(np.arange(n), np.arange(n))
    x, y = ((j + 0.5) / n - 0.5) * 2, ((i + 0.5) / n - 0.5) * 2
    hoehe, ton = np.ones((N, N)), np.full((N, N), 0.5)
    schotter_d, schotter_n, _ = zellen(punkte(31, 58, 0.95), (x + 1) / 2, (y + 1) / 2)
    z = np.random.default_rng(32)
    s_h, s_t = z.random(58 ** 2), z.random(58 ** 2)
    kies = glatt(0.0, 0.006, schotter_d) * (0.35 + 0.65 * s_h[schotter_n])
    kieston = (0.42 + 0.4 * s_t[schotter_n]) * (0.55 + 0.45 * glatt(0.0, 0.004, schotter_d))
    loecher = [[(0, 0, 0.44, 0.34)], [(-0.2, 0.1, 0.42, 0.55), (0.36, -0.2, 0.3, 0.22)], [(-0.35, -0.2, 0.2, 0.17), (0.12, 0.22, 0.27, 0.2), (0.4, -0.3, 0.13, 0.12)]]
    for nr, liste in enumerate(loecher):
        rau, fein = rauschen(40 + nr, 9, n, 4), rauschen(50 + nr, 40, n, 2)
        g = np.full((n, n), 9.0)
        for cx, cy, rx, ry in liste:
            q = np.hypot((x - cx) / rx, (y - cy) / ry)
            g = np.minimum(g, (q - 1) * min(rx, ry))
        g = g + rau * 0.035 + fein * 0.006  # Abstand zum Rand in m, innen negativ
        kante = glatt(0.0, -0.018, g) * 0.42                       # obere Decke, 4 cm senkrecht gebrochen
        stufe = glatt(-0.055, -0.085, g + fein * 0.008) * 0.36     # darunter die Tragschicht
        tief = kante + stufe + glatt(-0.06, -0.2, g) * 0.1
        tief = tief - kies * 0.17 * glatt(0.0, -0.05, g)
        # Rissring um das Loch, nach außen auslaufend
        rd, ra, rb = zellen(punkte(60 + nr, 15, 0.9), (x + 1) / 2 + rau * 0.006, (y + 1) / 2 + fein * 0.002)
        ring = (1 - glatt(0.0009, 0.003, rd)) * 0.26 * glatt(0.26, 0.05, g) * (g > 0)
        t = np.clip(np.maximum(tief, ring), 0, 1)
        rahmen = glatt(1.0, 0.93, np.maximum(np.abs(x), np.abs(y)))
        zy, zx = (nr // 2) * n, (nr % 2) * n
        hoehe[zy:zy + n, zx:zx + n] = 1 - t * rahmen
        ton[zy:zy + n, zx:zx + n] = np.where(g < 0, kieston, 0.5)
    r, w = np.hypot(x, y), np.arctan2(y, x)
    deckel, rahmen = r < 0.315, (r >= 0.327) & (r < 0.395)
    # Waffelmuster mit glattem Rand, zwei Hebelöcher, Fuge zwischen Deckel und Rahmen
    qx, qy = np.abs((x / 0.052) % 1 - 0.5), np.abs((y / 0.052) % 1 - 0.5)
    noppe = glatt(0.44, 0.33, np.maximum(qx, qy))
    muster = np.where(r < 0.27, 0.93 + 0.07 * noppe, 1.0)
    h = np.ones((n, n))
    h[deckel] = muster[deckel]
    h[(r >= 0.315) & (r < 0.327)] = 0.45
    for s in (-1, 1):
        h[np.hypot((x - s * 0.215) / 1.6, y) < 0.016] = 0.3
    h = np.where((r >= 0.395) & (r < 0.41), 0.9, h)
    fleck = rauschen(70, 12, n, 4)
    hoehe[n:, n:] = gaussian_filter(h, 0.6)
    ton[n:, n:] = np.where(r < 0.395, np.clip(0.42 + 0.1 * fleck + np.where(r < 0.27, 0.14 * noppe, 0.1), 0, 1), 0.5)
    return hoehe, ton


if __name__ == '__main__':
    s_h, s_t = splitt()
    e_h, e_t = einsaetze()
    schichten = [s_h, s_t, lange_risse(), netzrisse(), e_h, e_t]
    streifen = Image.fromarray((np.concatenate(schichten) * 255 + 0.5).astype(np.uint8))
    os.makedirs(os.path.dirname(ZIEL), exist_ok=True)
    streifen.save(ZIEL, quality=82, method=6)
    print(os.path.normpath(ZIEL), os.path.getsize(ZIEL) // 1024, 'KB')
    if '--vorschau' in sys.argv:
        o = sys.argv[sys.argv.index('--vorschau') + 1]
        os.makedirs(o, exist_ok=True)
        b = np.concatenate([np.concatenate([schichten[k][:512, :512] if k < 2 else schichten[k] [::2, ::2] for k in r], 1) for r in ((0, 2, 4), (1, 3, 5))])
        Image.fromarray((b * 255).astype(np.uint8)).save(os.path.join(o, 'schichten.jpg'), quality=90)
