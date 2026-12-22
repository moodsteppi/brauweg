#!/usr/bin/env python3
"""Oberflächen der aufgewerteten Häuser (packages/client/raid/client/hausdetail/wand.ts): ein Graustufen-Streifen als WebP.

Aufruf: python3 werkzeug/hausdetail_texturen.py [--vorschau ordner]     braucht numpy und Pillow

Der Streifen enthält nur Höhen und Masken, je Schicht N × N Pixel untereinander. Normale und Verdeckung rechnet der Client beim Laden
daraus: Farbkanäle sind in WebP nur halb so fein gespeichert, eine fertige Normale wäre deshalb matschig und dreimal so groß.
Alles ist kachelbar: Rauschen kommt aus der Fouriertransformation, Körner, Kiesel und Risse werden über den Rand hinweg gesetzt.
Reihenfolge der Schichten = SCHICHTEN, gleich wie in wand.ts.
"""
import os, sys
import numpy as np
from PIL import Image

N = 512
ZIEL = os.path.join(os.path.dirname(__file__), '..', 'packages', 'client', 'public', 'raid', 'hausdetail', 'wand.webp')


def rauschen(keim, lang, kurz, neigung=1.0, streck=(1.0, 1.0)):
    """Kachelbares Rauschen mit Wellenlängen von kurz bis lang (Pixel), Mittel 0, Streuung 1. streck > 1 zieht es in x bzw. y um den Faktor in die Länge"""
    z = np.random.default_rng(keim).standard_normal((N, N))
    fy, fx = np.meshgrid(np.fft.fftfreq(N) * streck[1], np.fft.fftfreq(N) * streck[0], indexing='ij')
    f = np.hypot(fx, fy)
    with np.errstate(divide='ignore'):
        a = np.where(f > 0, f, 1.0) ** -neigung
    a *= np.exp(-(1.0 / np.maximum(f * lang, 1e-9)) ** 4) * np.exp(-(f * kurz) ** 2)
    a[0, 0] = 0
    r = np.fft.ifft2(np.fft.fft2(z) * a).real
    return (r - r.mean()) / (r.std() + 1e-9)


def setzen(xs, ys, werte, radien, form, start=0.0, streck=None):
    """Setzt an jede Stelle einen kleinen Körper (über den Rand hinweg) und behält je Pixel den größten Wert. form(d) mit d = 0 Mitte, 1 Rand"""
    bild = np.full((N, N), start, dtype=np.float64)
    gruppen = np.ceil(radien).astype(int)
    for g in np.unique(gruppen):
        m = gruppen == g
        o = np.arange(-g - 1, g + 2)
        oy, ox = np.meshgrid(o, o, indexing='ij')
        x0, y0 = np.floor(xs[m]).astype(int), np.floor(ys[m]).astype(int)
        px, py = x0[:, None, None] + ox, y0[:, None, None] + oy
        dx, dy = px - xs[m][:, None, None], py - ys[m][:, None, None]
        if streck is not None:
            w, q = streck[0][m][:, None, None], streck[1][m][:, None, None]
            dx, dy = dx * np.cos(w) + dy * np.sin(w), (dy * np.cos(w) - dx * np.sin(w)) * q
        d = np.hypot(dx, dy) / radien[m][:, None, None]
        h = np.where(d < 1, form(np.minimum(d, 1)) * werte[m][:, None, None], start)
        np.maximum.at(bild, (py % N, px % N), h)
    return bild


def streuen(keim, zahl, rmin, rmax, form, flach=1.0, schief=0.0):
    """zahl zufällig verteilte Körper mit Radius rmin … rmax; flach < 1 = verschieden hoch, schief > 0 = länglich"""
    z = np.random.default_rng(keim)
    r = rmin + (rmax - rmin) * z.random(zahl) ** 2
    streck = (z.random(zahl) * np.pi, 1 + schief * z.random(zahl)) if schief else None
    return setzen(z.random(zahl) * N, z.random(zahl) * N, flach + (1 - flach) * z.random(zahl), r, form, 0.0, streck)


def striche(keim, zahl, laenge, breite, winkel, streu, bogen=0.0):
    """Werkzeugspuren: kurze Striche mit weichen Enden; bogen krümmt sie (Reibebrett)"""
    z = np.random.default_rng(keim)
    xs, ys, w, r = [], [], [], []
    for _ in range(zahl):
        l, a = laenge * (0.5 + z.random()), winkel + streu * (z.random() - 0.5)
        x, y, k, tief = z.random() * N, z.random() * N, bogen * (z.random() + 0.5), 0.35 + 0.65 * z.random()
        n = max(2, int(l / max(0.7, breite * 0.5)))
        for i in range(n):
            t = i / (n - 1)
            xs.append(x); ys.append(y); w.append(tief * np.sin(np.pi * t) ** 0.6); r.append(breite)
            x += np.cos(a) * l / n; y += np.sin(a) * l / n; a += k * l / n
    return setzen(np.array(xs) % N, np.array(ys) % N, np.array(w), np.array(r, dtype=float), lambda d: 1 - d * d)


def rang(b):
    """gleichmäßige Verteilung 0 … 1: eine Schwelle entspricht damit genau einem Flächenanteil"""
    o = np.argsort(b, axis=None); r = np.empty(N * N); r[o] = np.linspace(0, 1, N * N)
    return r.reshape(N, N)


def auf(b, unten=0.4, oben=99.6):
    """auf 0 … 1 strecken, einzelne Ausreißer abschneiden"""
    a, c = np.percentile(b, [unten, oben])
    return np.clip((b - a) / (c - a), 0, 1)


weich = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
KUPPEL = lambda d: np.sqrt(np.maximum(0, 1 - d * d))
GLOCKE = lambda d: (1 - d * d) ** 2


def rauputz():
    # gescheibter Rauputz: dicht gepackte Körner, dazwischen beim Abreiben ausgerissene kurze Rillen
    korn = streuen(11, 26000, 1.6, 4.2, KUPPEL, 0.45, 0.6)
    rillen = striche(12, 900, 15, 1.7, 0.0, 2 * np.pi, 0.02)
    return auf(korn + 0.16 * rauschen(13, 60, 9) + 0.06 * rauschen(14, 5, 1.2, 0) - 0.55 * rillen)


def feinputz():
    # gefilzter Putz: feiner Sand, flache Bögen vom Reibebrett, einzelne Poren
    sand = 0.6 * rauschen(21, 7, 1.6, 0.2) + 0.5 * rauschen(22, 40, 7)
    boegen = striche(23, 420, 75, 2.6, 0.0, 2 * np.pi, 0.028)
    return auf(sand - 0.8 * boegen - 3.0 * streuen(24, 260, 1.2, 2.6, GLOCKE, 0.4))


def ziegelkorn():
    # Strangpress- und Handstrichziegel: sandige Haut, Quetschfalten, Löcher, kleine Steinchen
    return auf(0.7 * rauschen(31, 6, 1.4, 0.2) + 0.8 * rauschen(32, 70, 8, 1, (3, 1)) - 3.0 * streuen(33, 650, 1.3, 5, GLOCKE, 0.3, 1.5)
               - 1.4 * striche(34, 260, 26, 1.3, 0.0, 0.6) + 1.2 * streuen(35, 500, 1.2, 3, KUPPEL, 0.4))


def naturstein():
    # Buntsandstein: körnig, schwach gebändert, schräg scharriert, ausgewitterte Löcher
    band = rauschen(41, 130, 9, 1.2, (4, 1))
    hieb = striche(42, 1300, 24, 1.9, 1.1, 0.7)
    return auf(0.42 * band + 0.6 * rauschen(43, 6, 1.3, 0.1) + 0.75 * rauschen(44, 60, 9) - 1.15 * hieb - 2.6 * streuen(45, 420, 1.5, 7, GLOCKE, 0.3, 1.2))


def holz():
    # gestrichenes Holz, Fasern senkrecht, feine Trockenrisse
    faser = rauschen(51, 26, 2.2, 0.5, (1, 30))
    risse = striche(52, 150, 95, 1.2, np.pi / 2, 0.05)
    return auf(faser + 0.35 * rauschen(53, 9, 1.8, 0.2, (1, 8)) - 2.4 * risse)


def beton():
    # Fertigteil: glatte Schalhaut, Luftporen, schwache Wolken
    poren = streuen(61, 900, 1.1, 4.5, GLOCKE, 0.3)
    return auf(0.34 * rauschen(62, 5, 1.4, 0.2) + 0.5 * rauschen(63, 110, 18) - 3.2 * poren, 0.1, 99.9)


def blech():
    # Zink und lackiertes Blech: feine Walzspur, flache Dellen
    return auf(0.5 * rauschen(71, 8, 1.6, 0.3, (12, 1)) + 0.8 * rauschen(72, 200, 45) - 1.5 * streuen(73, 40, 5, 16, GLOCKE, 0.3))


def waschbeton():
    # freigewaschene Kiesel, dicht an dicht im Zementbett
    r = np.random.default_rng(81)
    zahl = 4200; radien = 5 + 9 * r.random(zahl) ** 1.6
    kiesel = setzen(r.random(zahl) * N, r.random(zahl) * N, radien / 14, radien, KUPPEL, 0.0, (r.random(zahl) * np.pi, 1 + 0.5 * r.random(zahl)))
    return auf(kiesel + 0.05 * rauschen(82, 6, 1.5, 0.2) + 0.03 * rauschen(83, 40, 9), 0.4, 99.9)


def grossform():
    # Unebenheit handgeputzter Wände über mehrere Dezimeter, waagerecht gezogene Kellenbahnen
    return auf(rauschen(91, 230, 26, 1.4) + 0.45 * rauschen(92, 90, 14, 1, (3.5, 1)))


def abplatzung():
    # oberste 12 % der Fläche bekommen 60 % des Wertebereichs: nur dort liegen Abplatzungen, die Kante bleibt fein
    q = rang(rauschen(101, 190, 16, 1.9) + 0.07 * rauschen(103, 30, 5, 0.8) + 0.035 * rauschen(102, 9, 2, 0.4))
    return np.where(q < 0.88, q / 0.88 * 0.4, 0.4 + (q - 0.88) / 0.12 * 0.6)


def risse():
    # Haarrisse als Abstandsfeld: 1 auf dem Riss, 0 ab 12 Pixeln Abstand. So bleibt die Linie auch aus 1 m Nähe scharf
    z = np.random.default_rng(111); xs, ys, w = [], [], []

    def lauf(x, y, a, l, kraft, tiefe):
        n = int(l); a0 = a
        for i in range(n):
            t = i / n
            xs.append(x); ys.append(y); w.append(kraft * (1 - 0.75 * t ** 2))
            a += (z.random() - 0.5) * 0.75 + (a0 - a) * 0.09
            if z.random() < 0.05: a += (z.random() - 0.5) * 1.6
            x += np.cos(a); y += np.sin(a)
            if tiefe < 2 and z.random() < 0.012: lauf(x, y, a + (0.6 + 0.6 * z.random()) * (1 if z.random() < 0.5 else -1), l * 0.4 * (0.5 + z.random()), kraft * (1 - 0.5 * t) * 0.75, tiefe + 1)

    for _ in range(9): lauf(z.random() * N, z.random() * N, z.choice([0.2, 1.4, 1.75, 2.9]) + 0.5 * (z.random() - 0.5), 120 + 220 * z.random(), 0.7 + 0.3 * z.random(), 0)
    xs, ys, w = np.array(xs) % N, np.array(ys) % N, 0.89 + 0.11 * np.array(w) # die Kraft macht den Riss nur schmaler, nicht unsichtbar
    return setzen(xs, ys, w, np.full(len(xs), 12.0), lambda d: 1 - d)


def laeufe():
    # Schmutzfahnen: senkrechte Bahnen verschiedener Breite, die unregelmäßig abreißen
    s = rauschen(121, 60, 3.0, 0.7, (1, 22)) + 0.6 * rauschen(122, 18, 2.2, 0.4, (1, 30)) + 0.35 * rauschen(123, 120, 10, 1, (1, 3))
    return weich(0.2, 1.0, rang(s))


def flecken():
    return rang(rauschen(131, 260, 7, 1.5))


def spritzer():
    # Tropfen und Sprenkel, unten am Sockel dicht gesetzt
    return np.clip(streuen(141, 5200, 1.0, 4.5, lambda d: weich(1, 0.45, d), 0.25, 0.5) * (0.55 + 0.45 * rang(rauschen(142, 70, 12))) + 0.0, 0, 1)


def moos():
    # Polster und Krusten: klumpig, mit freien Stellen
    p = streuen(151, 5200, 2.5, 11, GLOCKE, 0.3, 0.4)
    return auf(0.9 * p + 0.55 * rauschen(152, 120, 9, 1.2) + 0.12 * rauschen(153, 5, 1.5, 0.2))


SCHICHTEN = [rauputz, feinputz, ziegelkorn, naturstein, holz, beton, blech, waschbeton, grossform, abplatzung, risse, laeufe, flecken, spritzer, moos]

if __name__ == '__main__':
    bilder = [np.round(np.clip(f(), 0, 1) * 255).astype(np.uint8) for f in SCHICHTEN]
    os.makedirs(os.path.dirname(ZIEL), exist_ok=True)
    Image.fromarray(np.concatenate(bilder), 'L').save(ZIEL, 'WEBP', quality=int(os.environ.get('GUETE', 74)), method=6)
    print(os.path.relpath(ZIEL), len(bilder), 'Schichten', os.path.getsize(ZIEL) // 1024, 'KB')
    if '--vorschau' in sys.argv:
        o = sys.argv[sys.argv.index('--vorschau') + 1]; sp = 5
        blatt = Image.new('L', (N * sp, N * -(-len(bilder) // sp)))
        for i, b in enumerate(bilder): blatt.paste(Image.fromarray(np.roll(b, (N // 2, N // 2), (0, 1)), 'L'), (i % sp * N, i // sp * N))
        blatt.save(os.path.join(o, 'wand-schichten.jpg'), quality=90)
