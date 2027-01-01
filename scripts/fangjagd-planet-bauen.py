#!/usr/bin/env python3
"""
Die Texturen vom kleinen Planeten im Terrarienraum (modelle/planet/). Alles ist selbst gerechnet, nichts stammt aus dem Netz.

Gerechnet wird auf der Kugel selbst (Rauschen in drei Dimensionen an jedem Punkt der Oberfläche) und erst zuletzt in eine Rechteckkarte gelegt: So gibt es weder eine Naht
noch zusammengequetschte Pole. Mit festem Startwert, also bei jedem Lauf dieselbe Welt.

    python3 scripts/fangjagd-planet-bauen.py     (braucht numpy und Pillow)

Ergebnis in packages/client/public/spiele/schuhkarton/planet/:
    farbe.webp    Land und Meer, wie sie bei Tag aussehen
    hoehe.webp    Höhe; unter 128 ist Wasser (je dunkler, desto tiefer)
    wolken.webp   Wolkendecke mit den Wirbelstürmen
    lichter.webp  Städte bei Nacht
"""
from pathlib import Path

import numpy as np
from PIL import Image

BREIT, HOCH = 2048, 1024  # Wolken und Lichter werden halb so groß gespeichert
ZIEL = Path(__file__).resolve().parent.parent / "packages/client/public/spiele/schuhkarton/planet"
MEER = 0.62  # Anteil der Oberfläche unter Wasser


def kugelpunkte(b, h):
    lon = (np.arange(b) + 0.5) / b * 2 * np.pi - np.pi
    lat = np.pi / 2 - (np.arange(h) + 0.5) / h * np.pi
    lon, lat = np.meshgrid(lon, lat)
    return np.stack([np.cos(lat) * np.cos(lon), np.sin(lat), np.cos(lat) * np.sin(lon)], axis=-1), lat


def streu(ix, iy, iz, saat):
    n = (ix * 374761393 + iy * 668265263 + iz * 1442695041 + saat * 69069) & 0xFFFFFFFF
    n = ((n ^ (n >> 13)) * 1274126177) & 0xFFFFFFFF
    return ((n ^ (n >> 16)) & 0xFFFFFF).astype(np.float32) / 0xFFFFFF


def rausch(p, saat):
    """Wertrauschen in 3D, 0 bis 1."""
    i = np.floor(p).astype(np.int64)
    f = (p - i).astype(np.float32)
    f = f * f * (3 - 2 * f)
    x, y, z = i[..., 0], i[..., 1], i[..., 2]
    fx, fy, fz = f[..., 0], f[..., 1], f[..., 2]
    def e(a, b, c):
        return streu(x + a, y + b, z + c, saat)
    u = e(0, 0, 0) * (1 - fx) + e(1, 0, 0) * fx
    v = e(0, 1, 0) * (1 - fx) + e(1, 1, 0) * fx
    w = e(0, 0, 1) * (1 - fx) + e(1, 0, 1) * fx
    s = e(0, 1, 1) * (1 - fx) + e(1, 1, 1) * fx
    return (u * (1 - fy) + v * fy) * (1 - fz) + (w * (1 - fy) + s * fy) * fz


def schichten(p, saat, okt, grund=1.0, abfall=0.55):
    s, a, f, g = 0.0, 1.0, grund, 0.0
    for o in range(okt):
        s = s + a * rausch(p * f + o * 17.31, saat + o)
        g += a
        a *= abfall
        f *= 2.03
    return s / g


def verzerrt(p, saat, staerke, grund):
    d = np.stack([schichten(p, saat + k * 11, 4, grund) - 0.5 for k in range(3)], axis=-1)
    return p + d * staerke


def glatt(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def mische(a, b, t):
    return a + (np.asarray(b, np.float32) - a) * t[..., None]


def farbton(h):
    return np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)], np.float32)


def main():
    p, lat = kugelpunkte(BREIT, HOCH)
    breite = np.abs(lat) / (np.pi / 2)

    # Kontinente: verzogenes Rauschen, damit die Küsten Buchten und Landzungen bekommen.
    q = verzerrt(p, 5, 0.85, 1.7)
    roh = schichten(q, 101, 9, 1.35, 0.56)
    pegel = np.quantile(roh, MEER)
    ueber = roh - pegel
    land = ueber > 0

    # Gebirge: scharfe Grate, nur an Land und in langen Zügen.
    grat = 1 - np.abs(schichten(verzerrt(p, 40, 0.5, 2.5), 201, 7, 3.2) * 2 - 1)
    zuege = glatt(0.46, 0.66, schichten(q, 301, 4, 2.1))
    berg = np.where(land, glatt(0.72, 0.99, grat) * zuege * glatt(0.0, 0.035, ueber), 0)

    feuchte = schichten(verzerrt(p, 60, 0.7, 2.0), 401, 6, 2.4)
    fein = schichten(p, 501, 6, 22.0)
    # Wüsten in den beiden trockenen Gürteln und tief im Inneren.
    wueste = glatt(0.50, 0.40, feuchte + (fein - 0.5) * 0.12) * np.exp(-((breite - 0.28) / 0.17) ** 2)
    wueste = np.clip(wueste * 1.7, 0, 1)
    waerme = 1 - breite - berg * 0.35 + (feuchte - 0.5) * 0.15

    f = np.zeros((HOCH, BREIT, 3), np.float32) + farbton("#5d7a37")
    f = mische(f, farbton("#1f4a24"), glatt(0.46, 0.62, feuchte + (fein - 0.5) * 0.25))  # dichter Wald
    f = mische(f, farbton("#8a8448"), glatt(0.50, 0.38, feuchte))  # Steppe
    f = mische(f, farbton("#274c36"), glatt(0.50, 0.38, waerme) * glatt(0.40, 0.55, feuchte))  # Nadelwald
    f = mische(f, farbton("#8d8468"), glatt(0.36, 0.25, waerme))  # Tundra
    sand = mische(np.zeros_like(f) + farbton("#c9a66b"), farbton("#a9683c"), glatt(0.45, 0.7, fein))
    sand = mische(sand, farbton("#e0c58f"), glatt(0.55, 0.75, schichten(q, 601, 5, 7.0)))
    f = f + (sand - f) * wueste[..., None]
    f = mische(f, farbton("#6d5c4b"), glatt(0.08, 0.45, berg))
    f = mische(f, farbton("#f2f4f8"), glatt(0.52, 0.8, berg + (fein - 0.5) * 0.35) * glatt(0.25, 0.7, berg))  # Schnee auf den Gipfeln
    f *= (0.86 + fein * 0.28)[..., None]

    # Meer: flache Schelfe türkis, dann rasch ins Tiefblaue; darunter Rücken und Gräben.
    tiefe = np.clip(-ueber / max(1e-6, (pegel - roh.min())), 0, 1)
    meer = mische(np.zeros_like(f) + farbton("#06163a"), farbton("#0b2d5e"), glatt(0.55, 0.12, tiefe))
    meer = mische(meer, farbton("#14608a"), glatt(0.10, 0.025, tiefe))
    meer = mische(meer, farbton("#3aa7a6"), glatt(0.028, 0.0, tiefe))
    meer *= (0.9 + 0.2 * schichten(verzerrt(p, 70, 0.4, 3.0), 701, 6, 5.0))[..., None]
    f = np.where(land[..., None], f, meer)

    # Eiskappen mit ausgefranstem Rand, auf dem Meer als Treibeis.
    rand = breite + (schichten(p, 801, 7, 5.0) - 0.5) * 0.24
    eis = glatt(0.79, 0.83, rand)
    f = mische(f, farbton("#e9eff6"), np.where(land, eis, eis * glatt(0.35, 0.62, schichten(p, 901, 6, 16.0) + (rand - 0.84) * 3)))
    schelf = glatt(0.74, 0.80, rand) * (1 - eis) * land
    f = mische(f, farbton("#c7cfd2"), schelf * 0.6)

    # Überall an Land Hügelketten und Täler: Erst mit dem Streiflicht der Schattierung sieht es nach Gelände aus.
    huegel = (1 - np.abs(schichten(verzerrt(p, 90, 0.25, 6.0), 1401, 6, 11.0, 0.6) * 2 - 1)) ** 3 * glatt(0.0, 0.03, ueber)
    f_relief = np.where(land, 0.9 + 0.2 * huegel, 1.0)
    f *= f_relief[..., None]
    hoehe = np.where(land, 134 + np.clip(ueber / (roh.max() - pegel), 0, 1) * 34 + berg * 74 + huegel * (1 - wueste * 0.6) * 22, 118 - glatt(0, 0.6, tiefe) * 110)
    hoehe = np.where(~land & (eis > 0.5), 130, hoehe)

    # Wolken: Bänder nach Breite, zerrissen, dazu vier Wirbelstürme.
    wp = p.copy()
    augen = []
    for (blat, blon, weit, dreh) in [(17, -40, 0.30, 5.5), (-21, 65, 0.24, -5.0), (44, 140, 0.34, 4.0), (-48, -125, 0.30, -4.2)]:
        a, o = np.radians(blat), np.radians(blon)
        m = np.array([np.cos(a) * np.cos(o), np.sin(a), np.cos(a) * np.sin(o)])
        d = np.linalg.norm(wp - m, axis=-1)
        w = dreh * np.exp(-((d / weit) ** 1.5))
        c, s = np.cos(w)[..., None], np.sin(w)[..., None]
        wp = wp * c + np.cross(m, wp) * s + m * (wp @ m)[..., None] * (1 - c)
        augen.append((m, weit))
    cq = verzerrt(wp, 80, 0.55, 2.2)
    cq = cq * np.array([1.0, 2.1, 1.0])  # in Ost-West-Richtung gestreckt
    decke = schichten(cq, 1001, 8, 2.1, 0.6)
    band = 0.08 * np.exp(-(lat / 0.14) ** 2) + 0.07 * np.exp(-((breite - 0.55) / 0.15) ** 2) - 0.07 * np.exp(-((breite - 0.27) / 0.1) ** 2)
    wolken = glatt(0.50, 0.72, decke + band) * (0.55 + 0.45 * glatt(0.3, 0.7, schichten(wp, 1101, 6, 11.0)))
    for m, weit in augen:
        # Dichter Schirm um ein offenes Auge, mit Armen.
        d = np.linalg.norm(p - m, axis=-1)
        t = np.linalg.norm(wp - m, axis=-1)
        u = np.cross([0.0, 1.0, 0.0], m)
        u /= np.linalg.norm(u)
        v = np.cross(m, u)
        winkel = np.arctan2((wp - m) @ v, (wp - m) @ u)
        # Eingerollte Bänder: auf einer logarithmischen Spirale, vom Rauschen zerfasert, nach außen dünner.
        riss = schichten(wp, 1201, 7, 20.0, 0.65)
        spirale = winkel * 2 + np.log(t / weit + 0.04) * 7.5 + (schichten(wp, 1251, 5, 9.0) - 0.5) * 5.0
        arme = glatt(0.15, 0.95, 0.5 + 0.5 * np.sin(spirale)) * (0.35 + 1.3 * glatt(0.3, 0.72, riss))
        schirm = 0.92 * np.exp(-((d / (weit * 0.42)) ** 2.2)) * (0.8 + 0.4 * riss) + 0.85 * arme * np.exp(-((d / (weit * 1.05)) ** 2))
        wolken = np.clip(wolken * (1 - 0.6 * np.exp(-((d / weit) ** 2))) + schirm, 0, 1)
        wolken *= 1 - 0.75 * np.exp(-((d / (weit * 0.05)) ** 2))

    # Städte: Haufen an den Küsten und Flussebenen, nicht in Eis, Wüste oder Gebirge.
    zufall = np.random.default_rng(7)
    kueste = np.exp(-np.clip(ueber, 0, None) / 0.022)
    wohnlich = land * (1 - wueste * 0.8) * (1 - eis) * (berg < 0.2) * (0.15 + kueste) * glatt(0.48, 0.66, schichten(p, 1301, 5, 6.0))
    wohnlich *= np.cos(lat)
    wohnlich, an_land = wohnlich[::2, ::2], land[::2, ::2]
    b, h = BREIT // 2, HOCH // 2
    gewicht = wohnlich.ravel() / wohnlich.sum()
    lichter = np.zeros(b * h, np.float32)
    for mitte in zufall.choice(b * h, 240, p=gewicht):
        y, x = divmod(int(mitte), b)
        n = int(zufall.integers(6, 60))
        streu_x = (x + zufall.normal(0, 1 + n / 16, n)).astype(int) % b
        streu_y = np.clip((y + zufall.normal(0, 1 + n / 22, n)).astype(int), 0, h - 1)
        for sx, sy in zip(streu_x, streu_y):
            if an_land[sy, sx]:
                lichter[sy * b + sx] = min(1.0, lichter[sy * b + sx] + zufall.uniform(0.25, 0.85))
        if an_land[y, x]:
            lichter[y * b + x] = 1.0
    lichter = lichter.reshape(h, b)

    ZIEL.mkdir(parents=True, exist_ok=True)
    def sichere(name, feld, guete, halb=False):
        bild = Image.fromarray(np.clip(feld, 0, 255).astype(np.uint8))
        if halb:
            bild = bild.resize((BREIT // 2, HOCH // 2), Image.LANCZOS)
        bild.save(ZIEL / name, "WEBP", quality=guete, method=6)
        print(f"{name:14s} {(ZIEL / name).stat().st_size / 1024:6.0f} KB")
    sichere("farbe.webp", f, 80)
    sichere("hoehe.webp", hoehe, 72)
    sichere("wolken.webp", wolken * 255, 72, halb=True)
    sichere("lichter.webp", lichter * 255, 75)

    # Fünf Liegeplätze auf offener See für die Schiffe (das Bild setzt sie dorthin).
    frei = np.argwhere((~land) & (tiefe > 0.08) & (breite < 0.55) & (eis < 0.1))
    wahl = []
    for i in zufall.permutation(len(frei)):
        v = p[tuple(frei[i])]
        if all(np.linalg.norm(v - w) > 0.9 for w in wahl):
            wahl.append(v)
        if len(wahl) == 5:
            break
    print("Liegeplätze:", ", ".join("[%.3f, %.3f, %.3f]" % tuple(w) for w in wahl))


if __name__ == "__main__":
    main()
