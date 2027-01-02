"""Rechnet das Toaster-Video: 294 Bilder, 30 je Sekunde, 864 × 1536.

python toast_render.py --von 0 --bis 90 --ziel bilder     # bis ist ausgeschlossen, Vorhandenes wird übersprungen
python toast_render.py --platten                          # nur einmal: die stillen Kulissen nach toast_platten/
python toast_render.py --breit 216 --proben 6 --ziel vor  # Vorschau, ohne Kulissen und ohne Unschärfe

Die Kamera steht. Was sich nicht rührt, kommt aus einer sauber gerechneten Kulisse; neu gerechnet wird nur, was sich bewegt, samt Schatten und Spiegelbild.
Übernommen wird ein Bildpunkt erst, wenn er sich sichtbar von der Kulisse unterscheidet: So flimmert der stille Rest nicht.
"""
import argparse
import os
import sys
import time

HIER = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HIER)
p = argparse.ArgumentParser()
p.add_argument('--von', type=int, default=0)
p.add_argument('--bis', type=int, default=294)
p.add_argument('--nur', default='')
p.add_argument('--ziel', default='bilder')
p.add_argument('--breit', type=int, default=864)
p.add_argument('--proben', type=int, default=24)
p.add_argument('--platten', action='store_true')
p.add_argument('--neu', action='store_true')
a = p.parse_args()
import bpy  # noqa: E402
import numpy as np  # noqa: E402
from toast_szene import Kueche  # noqa: E402

B, H = a.breit, a.breit * 16 // 9
GANZ = (0, 0, 1, 1)
VERSCHLUSS = 0.45  # Anteil eines Bildes, den der Verschluss offen ist


def plan(n):
    """Kulisse, Ausschnitt (x0, y0, x1, y1 von oben links), Zwischenzeiten."""
    if n < 90:
        return 'A', (0.24, 0.29, 0.72, 0.56), 2
    if n < 104:
        return 'A', GANZ, 7 if n < 98 else 4
    if n < 142:
        return 'B', (0.03, 0.3, 0.72, 0.85), 2 if n < 112 else 1
    if n < 153:
        return 'B', None, 1
    if n < 179:
        return 'B', GANZ, 9 if n < 157 else 6 if n < 168 else 3
    if n < 218:
        return 'C', (0.05, 0.47, 1, 0.9), 3
    if n < 285:
        return 'C', GANZ, 4
    return 'D', None, 1


def lies(pfad):
    b = bpy.data.images.load(pfad)
    w, h = b.size
    x = np.empty(w * h * 4, np.float32)
    b.pixels.foreach_get(x)
    bpy.data.images.remove(b)
    return x.reshape(h, w, 4)[::-1, :, :3]


def schreibe(pfad, x):
    h, w = x.shape[:2]
    b = bpy.data.images.new('aus', w, h)
    y = np.ones((h, w, 4), np.float32)
    y[..., :3] = np.clip(x, 0, 1)
    b.pixels.foreach_set(y[::-1].ravel())
    b.filepath_raw, b.file_format = pfad + '.halb', 'PNG'
    b.save()
    bpy.data.images.remove(b)
    os.replace(pfad + '.halb', pfad)


def weichzeichnen(x, r):
    for achse in (0, 1):
        q = np.pad(x, [(r + 1, r) if i == achse else (0, 0) for i in range(2)], mode='edge').cumsum(achse)
        n = x.shape[achse]
        x = (np.take(q, range(2 * r + 1, n + 2 * r + 1), achse) - np.take(q, range(0, n), achse)) / (2 * r + 1)
    return x


t0 = time.time()
s = Kueche()
sc = s.sc
r = sc.render
r.engine = 'CYCLES'
c = sc.cycles
c.device, c.use_adaptive_sampling, c.use_denoising = 'CPU', False, True
c.denoising_prefilter = 'ACCURATE'
c.max_bounces, c.diffuse_bounces, c.glossy_bounces, c.transmission_bounces, c.transparent_max_bounces = 6, 3, 4, 2, 8
c.caustics_reflective = c.caustics_refractive = False
c.sample_clamp_indirect, c.blur_glossy, c.seed = 5, 0.5, 7
r.resolution_x, r.resolution_y = B, H
r.use_persistent_data = True
sc.view_settings.view_transform = 'AgX'
sc.view_settings.look = 'AgX - Medium High Contrast'
sc.view_settings.exposure = 0.1
print('gebaut', round(time.time() - t0, 1), flush=True)


def rechne(pfad, n, proben, kasten=GANZ, vorher=None):
    s.bild(n)
    if vorher:
        vorher()
    c.samples = proben
    x0, y0, x1, y1 = kasten
    r.use_border = r.use_crop_to_border = kasten != GANZ
    r.border_min_x, r.border_max_x, r.border_min_y, r.border_max_y = x0, x1, 1 - y1, 1 - y0
    r.filepath = pfad
    bpy.ops.render.render(write_still=True)


platten = os.path.join(HIER, 'toast_platten')
if a.platten:
    os.makedirs(platten, exist_ok=True)

    def leer():
        s.mensch.zeige(False)
        for o in (s.haar.o, s.schal.o, *[f.o for f in s.flaum]):
            o.hide_render = True
    for name, n in (('A', 0), ('B', 148), ('C', 216), ('D', 291)):
        ziel = os.path.join(platten, name + '.png')
        if a.neu or not os.path.exists(ziel):
            t0 = time.time()
            rechne(ziel, n, 72, vorher=leer if name == 'A' else None)
            print('Kulisse', name, round(time.time() - t0), 's', flush=True)
    sys.exit()

os.makedirs(a.ziel, exist_ok=True)
still = {}
for n in ([int(x) for x in a.nur.split(',')] if a.nur else range(a.von, a.bis)):
    ziel = os.path.abspath(f'{a.ziel}/{n:04d}.png')
    if os.path.exists(ziel) and not a.neu:
        continue
    t0 = time.time()
    if B != 864:
        rechne(ziel, n, a.proben)
        print(f'Bild {n}: {time.time() - t0:.1f} s', flush=True)
        continue
    name, kasten, teile = plan(n)
    if name not in still:
        still[name] = lies(os.path.join(platten, name + '.png'))
    bild = still[name].copy()
    if kasten:
        summe = 0
        for k in range(teile):
            zwischen = ziel[:-4] + '-teil.png'
            # Beim Abflug kürzer belichtet: Arme und Beine sollen zu erkennen sein.
            rechne(zwischen, n + (k + 0.5) / teile * (0.2 if 90 <= n < 98 else VERSCHLUSS) if teile > 1 else n, max(7, a.proben // teile), kasten)
            summe = summe + lies(zwischen) ** 2.2
            os.remove(zwischen)
        neu = (summe / teile) ** (1 / 2.2)
        y0, x0 = (int(round(kasten[1] * H)), int(round(kasten[0] * B))) if kasten != GANZ else (0, 0)
        h, w = neu.shape[:2]
        y0, x0 = min(y0, H - h), min(x0, B - w)
        alt = bild[y0:y0 + h, x0:x0 + w]
        d = np.abs(neu - alt).max(-1)
        m = np.clip((weichzeichnen(d, 3) - 0.010) / 0.016, 0, 1)
        m = weichzeichnen(np.maximum(m, weichzeichnen(m, 5)), 3)[..., None]
        bild[y0:y0 + h, x0:x0 + w] = alt + (neu - alt) * m
    schreibe(ziel, bild)
    print(f'Bild {n}: {time.time() - t0:.1f} s ({teile} Zwischenzeiten)', flush=True)
