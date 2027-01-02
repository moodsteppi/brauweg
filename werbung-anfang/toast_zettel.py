"""Schlussbild: der Zettel an der Kachelwand ganz nah, 1080 × 1920, mit leerem Platz für die Schrift.

python toast_zettel.py [breite] [proben]   → toast-zettel.png, druckt die vier Ecken des Zettels in Bildpunkten
"""
import os
import sys

HIER = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HIER)
import bpy  # noqa: E402
import numpy as np  # noqa: E402
from mathutils import Vector  # noqa: E402
from grund import *  # noqa: E402,F403
from kulisse import klebeband, bandstoff  # noqa: E402
import kueche  # noqa: E402

BREIT = int(sys.argv[1]) if len(sys.argv) > 1 else 1080
PROBEN = int(sys.argv[2]) if len(sys.argv) > 2 else 96
PB, PH = 3.0, 4.4
ORT = v(3.9, kueche.WAND - 0.16, 6.6)


def zeichnung():
    """Filzstift auf Papier: Farbe aus dem Abstand zum Strich, an den Enden satter, in der Mitte leicht streifig."""
    w, h = 1500, 2200
    x, y = np.meshgrid((np.arange(w) + 0.5) / w * PB - PB / 2, (np.arange(h) + 0.5) / h * PH - PH / 2)
    rng = np.random.default_rng(5)
    bild = np.ones((h, w, 3))
    a = np.linspace(0, 2 * np.pi * 1.03, 40)
    rund = lambda cx, cy, rx, ry, s=0.0: np.c_[cx + rx * np.cos(a + s) * (1 + 0.02 * np.sin(3 * a)), cy + ry * np.sin(a + s) * (1 + 0.025 * np.sin(2 * a + 1))]
    lila, blau, rot, braun, gelb, tuerkis = '#6b2f6e', '#33668c', '#bb4f3c', '#553326', '#d39a24', '#3f88a0'
    s = []
    z = lambda f, p, r=0.021: s.append((lin(f)[:3], bogen(np.c_[np.asarray(p, float), np.zeros(len(p))], 60)[:, :2], r))
    # Das Alien
    z(lila, rund(-0.42, 1.56, 0.37, 0.29, 1.2))
    z(lila, [(-0.57, 1.82), (-0.64, 1.96), (-0.75, 2.02)]), z(lila, [(-0.28, 1.83), (-0.2, 1.97), (-0.09, 2.01)])
    z(lila, [(-0.56, 1.29), (-0.58, 1.05), (-0.63, 0.82)]), z(lila, [(-0.3, 1.28), (-0.28, 1.05), (-0.25, 0.82)])
    z(lila, [(-0.56, 1.45), (-0.42, 1.38), (-0.27, 1.46)])
    for q in (-0.55, -0.29):
        z(blau, rund(q, 1.62, 0.04, 0.052), 0.016)
    # Beide Arme halten den Karton.
    z(lila, [(-0.07, 1.47), (0.1, 1.33), (0.28, 1.17)]), z(lila, [(-0.14, 1.36), (0.05, 1.0), (0.34, 0.83)])
    k = lambda p: (0.3 + p[0] * 0.74, 0.8 + p[1] * 0.42)
    for p, q in (((0, 0), (1, 0.03)), ((1, 0.03), (0.98, 1)), ((0.98, 1), (0.01, 0.97)), ((0.01, 0.97), (0, 0))):
        z(rot, [k(p), k((np.array(p) + q) / 2 + 0.012), k(q)])
    for q in (0.17, 0.39, 0.61, 0.83):
        z(rot, rund(*k((q, 0.72)), 0.022, 0.026), 0.013)
    # Der winzige Mensch mit der Tolle winkt heraus.
    z(tuerkis, [(0.66, 1.24), (0.665, 1.33), (0.665, 1.42)], 0.017)
    z(tuerkis, [(0.665, 1.35), (0.57, 1.31), (0.52, 1.25)], 0.015), z(tuerkis, [(0.665, 1.35), (0.79, 1.4), (0.85, 1.54)], 0.015)
    z(gelb, [(0.625, 1.415), (0.665, 1.4), (0.71, 1.418)], 0.016)
    z(braun, rund(0.665, 1.52, 0.088, 0.095), 0.014)
    z(braun, [(0.60, 1.59), (0.65, 1.66), (0.645, 1.76), (0.57, 1.8)], 0.022), z(braun, [(0.71, 1.60), (0.69, 1.68), (0.645, 1.77)], 0.02)
    for q in (0.635, 0.695):
        z(braun, [(q, 1.53), (q, 1.535), (q, 1.54)], 0.009)
    z(braun, [(0.635, 1.49), (0.665, 1.474), (0.697, 1.492)], 0.008)
    z(tuerkis, [(0.92, 1.6), (0.96, 1.64), (0.97, 1.7)], 0.01), z(tuerkis, [(0.92, 1.5), (0.99, 1.52), (1.04, 1.57)], 0.01)
    faser = (lambda q: (q - q.mean()) / q.std())(sum(np.roll(rng.normal(0, 1, (h, w)), (i, j), (0, 1)) for i in range(4) for j in range(4))).clip(-2, 2)
    for f, p, r in s:
        # Nur im Kasten um den Strich rechnen.
        x0, x1 = np.searchsorted(x[0], [p[:, 0].min() - 0.1, p[:, 0].max() + 0.1])
        y0, y1 = np.searchsorted(y[:, 0], [p[:, 1].min() - 0.1, p[:, 1].max() + 0.1])
        P = np.stack([x[y0:y1, x0:x1], y[y0:y1, x0:x1]], -1)
        d = np.full(P.shape[:2], 9.0)
        for i in range(len(p) - 1):
            dick = r * (1 + 0.1 * np.sin(i * 0.5 + rng.uniform(0, 0.3)))
            d = np.minimum(d, kapsel(P, p[i], p[i + 1], dick, dick))
        d = d + 0.0022 * faser[y0:y1, x0:x1]
        deck = np.clip(0.5 - d / 0.0045, 0, 1) * (0.95 + 0.03 * faser[y0:y1, x0:x1])
        b = bild[y0:y1, x0:x1]
        bild[y0:y1, x0:x1] = b * (1 - deck[..., None]) + b * np.array(f) ** 1.45 * deck[..., None]
    i = bpy.data.images.new('zeichnung', w, h, float_buffer=True)
    i.colorspace_settings.name = 'Linear Rec.709'
    i.pixels.foreach_set(np.concatenate([bild, np.ones((h, w, 1))], -1).astype(np.float32).ravel())
    i.pack()
    return i


class Nah(kueche.Raum):
    def zettel(self):
        s = Stoff('zettel', '#f5f0e1', 0.9)
        t = s.k('ShaderNodeTexImage', image=zeichnung(), interpolation='Cubic', extension='EXTEND')
        m = s.k('ShaderNodeVectorMath', operation='MULTIPLY_ADD')
        s.an(s.ort(), m.inputs[0])
        m.inputs[1].default_value, m.inputs[2].default_value = (1 / PB, 1 / PH, 0), (0.5, 0.5, 0)
        s.an(m.outputs[0], t.inputs['Vector'])
        papier = s.mix(s.rauschen(3.5, stufen=5), '#ecdfc0', '#f7ecd3')
        s.farbe(s.mix(1.0, papier, t.outputs['Color'], 'MULTIPLY'))
        s.p.inputs['Subsurface Weight'].default_value = 0.1
        s.relief(s.rauschen(0.9, stufen=3), 0.10, 0.35), s.relief(s.rauschen(34, stufen=4), 0.006, 0.5)
        nx, ny = 61, 89
        x, y = np.meshgrid(np.linspace(-PB / 2, PB / 2, nx), np.linspace(-PH / 2, PH / 2, ny), indexing='ij')
        # Einmal gefaltet gewesen, unten löst es sich leicht von der Wand.
        knick = 0.035 * np.exp(-np.abs(y + 0.05) / 0.35)
        z = 0.04 + knick + 0.16 * np.clip((-1.2 - y), 0, 1) ** 1.7 + 0.07 * np.clip((x - 0.9) * (-1.0 - y), 0, 2) + 0.012 * np.sin(x * 2.3 + y)
        p = np.stack([x, y, z], -1).reshape(-1, 3)
        f = [(i * ny + j, (i + 1) * ny + j, (i + 1) * ny + j + 1, i * ny + j + 1) for i in range(nx - 1) for j in range(ny - 1)]
        o = netz('zettel', p, f, s.m)
        merke_flach = np.stack([x, y, 0 * x], -1).reshape(-1, 3)
        o.data.attributes['ruhe'].data.foreach_set('vector', merke_flach.astype(np.float32).ravel())
        d = o.modifiers.new('d', 'SOLIDIFY')
        d.thickness, d.offset = 0.008, -1
        self.B = lage(ORT, dreh(x=90) @ dreh(z=-1.6))
        stelle(o, self.B)
        self.ecken = [auf(self.B, p[i * ny + j]) for i, j in ((0, ny - 1), (nx - 1, ny - 1), (nx - 1, 0), (0, 0))]
        # Ein paar Sahnespritzer vom Platsch, nur am Rand: Die Mitte bleibt frei für die Schrift.
        sahne = kueche.sahnestoff()
        rng = np.random.default_rng(8)
        for x0, y0, g in ((1.44, -0.72, 0.085), (1.3, -2.02, 0.12), (-1.47, -1.35, 0.07), (1.62, 0.55, 0.1), (-1.72, 0.9, 0.06), (-0.95, -2.42, 0.09)):
            teile = [(0, 0, 1)] + [(*(rng.normal(0, 1.1, 2)), rng.uniform(0.25, 0.6)) for _ in range(4)]

            def feld(P, teile=teile):
                d = None
                for a_, b_, r_ in teile:
                    e = ellipsoid(P, (a_, b_, 0), (r_, r_ * 1.08, r_ * 0.42))
                    d = e if d is None else weich(d, e, 0.3)
                return d
            q, f = netz_aus_feld(feld, (-4, -4, -0.6), (4, 4, 0.6), 0.12)
            auf_papier = abs(x0) < PB / 2 + 0.05 and abs(y0) < PH / 2
            i, j = np.clip([int((x0 / PB + 0.5) * (nx - 1)), int((y0 / PH + 0.5) * (ny - 1))], 0, [nx - 1, ny - 1])
            stelle(netz('klecks', q, f, sahne, verfeinern=1), self.B @ lage((x0, y0, p[i * ny + j][2] + 0.01 if auf_papier else -0.02), None, g))
        b = klebeband(bandstoff(), 1.15, 0.42, seed=3)
        stelle(b, self.B @ lage((0.04, PH / 2 + 0.02, 0.075), dreh(z=4)))


bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
sc.world = bpy.data.worlds.new('welt')
sc.world.use_nodes = True
w = sc.world.node_tree.nodes['Background'].inputs
w[0].default_value, w[1].default_value = (0.75, 0.85, 1, 1), 0.05
Stoff.takte.clear(), Stoff.alle.clear()
raum = Nah()
raum.lampe.data.energy *= 0.55
raum.fenster.data.energy *= 1.25
Stoff.vereinfachen(spiegel=True)
for m in bpy.data.materials:
    m.cycles.emission_sampling = 'NONE'
k = bpy.data.cameras.new('handy')
k.sensor_fit, k.sensor_height, k.lens = 'VERTICAL', 36, 38
o = bpy.data.objects.new('handy', k)
sc.collection.objects.link(o)
sc.camera = o
ort, ziel = Vector(ORT + (-0.75, -7.05, -0.55)), Vector(ORT + (0.03, 0, -0.17))
o.location = ort
o.rotation_mode = 'QUATERNION'
from mathutils import Quaternion  # noqa: E402
o.rotation_quaternion = (ziel - ort).to_track_quat('-Z', 'Y') @ Quaternion((0, 0, 1), R(1.2))
r = sc.render
r.engine = 'CYCLES'
c = sc.cycles
c.samples, c.use_adaptive_sampling, c.use_denoising, c.max_bounces = PROBEN, False, True, 6
c.denoising_prefilter = 'ACCURATE'
c.caustics_reflective = c.caustics_refractive = False
r.resolution_x, r.resolution_y = BREIT, BREIT * 16 // 9
sc.view_settings.view_transform, sc.view_settings.look, sc.view_settings.exposure = 'AgX', 'AgX - High Contrast', 0.35
bpy.context.view_layer.update()
from bpy_extras.object_utils import world_to_camera_view  # noqa: E402
for name, e in zip(('oben links', 'oben rechts', 'unten rechts', 'unten links'), raum.ecken):
    q = world_to_camera_view(sc, o, Vector(e))
    print('Ecke', name, round(q.x * 1080), round((1 - q.y) * 1920), flush=True)
r.filepath = os.path.join(HIER, 'toast-zettel.png') if BREIT == 1080 else '/tmp/claude-0/s/220538036318/scratchpad/z.png'
bpy.ops.render.render(write_still=True)
