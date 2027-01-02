"""python toast_render.py --von 0 --bis 294 --ziel bilder"""
import argparse
import os
import sys
import time

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
p = argparse.ArgumentParser()
p.add_argument('--von', type=int, default=0)
p.add_argument('--bis', type=int, default=294)
p.add_argument('--nur', default='')
p.add_argument('--ziel', default='bilder')
p.add_argument('--breit', type=int, default=864)
p.add_argument('--proben', type=int, default=24)
p.add_argument('--neu', action='store_true')
a = p.parse_args()
import bpy  # noqa: E402
from toast_szene import Kueche  # noqa: E402

t0 = time.time()
s = Kueche()
sc = s.sc
sc.render.engine = 'CYCLES'
c = sc.cycles
c.device, c.samples, c.use_adaptive_sampling, c.use_denoising = 'CPU', a.proben, False, True
c.denoising_prefilter = 'ACCURATE'
c.max_bounces, c.diffuse_bounces, c.glossy_bounces, c.transmission_bounces, c.transparent_max_bounces = 6, 3, 4, 2, 8
c.caustics_reflective = c.caustics_refractive = False
c.sample_clamp_indirect, c.blur_glossy, c.seed = 5, 0.5, 7
sc.render.resolution_x, sc.render.resolution_y = a.breit, a.breit * 16 // 9
sc.render.use_persistent_data = True
sc.view_settings.view_transform = 'AgX'
sc.view_settings.look = 'AgX - Medium High Contrast'
os.makedirs(a.ziel, exist_ok=True)
print('gebaut', round(time.time() - t0, 1), flush=True)
for n in ([int(x) for x in a.nur.split(',')] if a.nur else range(a.von, a.bis)):
    ziel = os.path.abspath(f'{a.ziel}/{n:04d}.png')
    if os.path.exists(ziel) and not a.neu:
        continue
    t0 = time.time()
    s.bild(n)
    sc.render.filepath = ziel
    bpy.ops.render.render(write_still=True)
    print(f'Bild {n}: {time.time() - t0:.1f} s', flush=True)
