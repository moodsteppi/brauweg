"""Rechnet einen Bereich der 276 Bilder (12 je Sekunde, 23 Sekunden).

python render.py --von 0 --bis 91 --ziel bilder      # bis ist ausgeschlossen
python render.py --nur 6,54,80 --klein --ziel probe  # einzelne Bilder, halb so groß

Jedes Bild hängt nur von seiner Nummer ab, also dürfen mehrere Rechner sich die Nummern teilen. Was schon da ist, wird übersprungen.
Einrichten: uv venv --python python3.11 bl && VIRTUAL_ENV=$PWD/bl uv pip install bpy==4.5.18
"""
import argparse
import os
import sys
import time

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

p = argparse.ArgumentParser()
p.add_argument('--von', type=int, default=0)
p.add_argument('--bis', type=int, default=276)
p.add_argument('--nur', default='')
p.add_argument('--ziel', default='bilder')
p.add_argument('--klein', action='store_true')
p.add_argument('--breit', type=int, default=720, help='Bildbreite; die Höhe folgt 9:16')
p.add_argument('--proben', type=int, default=0)
p.add_argument('--neu', action='store_true', help='vorhandene Bilder überschreiben')
a = p.parse_args()

import bpy  # noqa: E402
from einstellungen import Szene  # noqa: E402

t0 = time.time()
s = Szene()
sc = bpy.context.scene
sc.render.engine = 'CYCLES'
c = sc.cycles
c.device = 'CPU'
c.samples = a.proben or 12
c.use_adaptive_sampling = False
c.use_denoising = True
c.denoiser = 'OPENIMAGEDENOISE'
c.denoising_input_passes = 'RGB_ALBEDO_NORMAL'
c.denoising_prefilter = 'FAST'
c.max_bounces, c.diffuse_bounces, c.glossy_bounces, c.transmission_bounces, c.transparent_max_bounces = 4, 2, 2, 1, 8
c.caustics_reflective = c.caustics_refractive = False
c.sample_clamp_indirect, c.sample_clamp_direct = 4, 0
c.blur_glossy = 1
c.seed = 7
sc.render.resolution_x, sc.render.resolution_y = (360, 640) if a.klein else (a.breit, a.breit * 16 // 9)
sc.render.resolution_percentage = 100
sc.render.use_persistent_data = True
sc.render.image_settings.file_format = 'PNG'
sc.view_settings.view_transform = 'AgX'
sc.view_settings.look = 'AgX - Medium High Contrast'
os.makedirs(a.ziel, exist_ok=True)
print('gebaut', round(time.time() - t0, 1), 's', flush=True)
nummern = [int(x) for x in a.nur.split(',')] if a.nur else range(a.von, a.bis)
for n in nummern:
    ziel = os.path.abspath(os.path.join(a.ziel, f'{n:04d}.png'))
    if os.path.exists(ziel) and not a.neu:
        continue
    t0 = time.time()
    s.bild_zurueck()
    e = s.bild(n)
    t1 = time.time()
    sc.render.filepath = ziel[:-4] + '-halb.png'
    bpy.ops.render.render(write_still=True)
    os.replace(ziel[:-4] + '-halb.png', ziel)
    print(f'Bild {n} E{e}: stellen {t1 - t0:.1f} s, rechnen {time.time() - t1:.1f} s', flush=True)
