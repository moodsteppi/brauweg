"""Die Küche für das dritte Video: ein zufälliges Handybild, alles echt und langweilig, nur der Mensch ist winzig.

Eine Einheit sind 4,5 cm (der Mensch ist ohne Haar 1 hoch). Arbeitsplatte z = 0, das Fenster liegt links, die Kamera schaut nach +y.
"""
import numpy as np
import bpy
from grund import *
from hand import fasern, eins_reihe
from kulisse import linie, klebeband, bandstoff, merke_neu, merke_lage

TOASTER = v(-1.15, 0.7, 0)
TL, TT, TH = 5.0, 3.3, 3.9       # Länge, Tiefe, Höhe
SCHLITZ = (3.5, 0.62)
SCHLITZ_Y = (-0.66, 0.66)        # vorn, hinten, vom Toaster aus
SCHUESSEL = v(2.05, -2.45, 0)
RAND_R, RAND_Z = 1.68, 1.62
HINTEN = 6.2                     # hintere Kante der Arbeitsplatte: dahinter ist Platz für das Alien
WAND = 16.0


def rund_quader(a, b, r):
    return lambda P: np.linalg.norm(np.maximum(np.abs(P - np.asarray(a)) - (np.asarray(b) - r), 0), axis=-1) + np.minimum((np.abs(P - np.asarray(a)) - (np.asarray(b) - r)).max(-1), 0) - r


def leisten_holz():
    """Geölte Eiche aus verleimten Leisten, mit Flecken und einem alten Tassenrand."""
    s = Stoff('platte', '#a9794c', 0.4)
    t = s.k('ShaderNodeSeparateXYZ')
    s.an(s.ort(), t.inputs[0])
    reihe = s.rechne('FLOOR', s.rechne('DIVIDE', t.outputs['Y'], 0.92))
    z1 = s.k('ShaderNodeTexWhiteNoise', noise_dimensions='1D')
    s.an(reihe, z1.inputs['W'])
    stueck = s.rechne('FLOOR', s.rechne('ADD', s.rechne('DIVIDE', t.outputs['X'], 7.5), s.rechne('MULTIPLY', z1.outputs['Value'], 7.0)))
    z2 = s.k('ShaderNodeTexWhiteNoise', noise_dimensions='2D')
    c = s.k('ShaderNodeCombineXYZ')
    s.an(reihe, c.inputs[0]), s.an(stueck, c.inputs[1]), s.an(c.outputs[0], z2.inputs['Vector'])
    zufall = z2.outputs['Value']
    # Jede Leiste hat ihre eigene Maserung: der Ort wird je Leiste verschoben.
    ver = s.k('ShaderNodeCombineXYZ')
    s.an(s.rechne('MULTIPLY', t.outputs['X'], 0.055), ver.inputs[0]), s.an(s.rechne('ADD', t.outputs['Y'], s.rechne('MULTIPLY', zufall, 50.0)), ver.inputs[1]), s.an(s.rechne('MULTIPLY', zufall, 31.0), ver.inputs[2])
    n = s.rauschen(1.5, stufen=5, rau=0.6, wo=ver.outputs[0])
    w = s.k('ShaderNodeMath', operation='SINE')
    s.an(s.rechne('MULTIPLY', n, 30.0), w.inputs[0])
    f = s.mix(s.rechne('ADD', s.rechne('MULTIPLY', s.spanne(w.outputs[0], -1, 1), 0.45), s.rechne('MULTIPLY', n, 0.55)), '#8a623f', '#b48d64')
    por = s.k('ShaderNodeCombineXYZ')
    s.an(s.rechne('MULTIPLY', t.outputs['X'], 0.7), por.inputs[0]), s.an(s.rechne('ADD', s.rechne('MULTIPLY', t.outputs['Y'], 16.0), s.rechne('MULTIPLY', zufall, 90.0)), por.inputs[1])
    po = s.rauschen(2.2, stufen=3, wo=por.outputs[0])
    f = s.mix(s.spanne(po, 0.52, 0.72, 0, 0.5), f, '#64452b')
    ton = s.mix(zufall, '#c9b199', '#fff4e4')
    f = s.mix(0.85, f, ton, 'MULTIPLY')
    fuge = s.rechne('ABSOLUTE', s.rechne('SUBTRACT', s.rechne('FRACT', s.rechne('DIVIDE', t.outputs['Y'], 0.92)), 0.5))
    f = s.mix(s.spanne(fuge, 0.486, 0.499, 0, 0.7), f, '#3d2614')
    # Wasserflecken und der Ring einer Kaffeetasse.
    d = s.k('ShaderNodeVectorMath', operation='DISTANCE')
    s.an(s.ort(), d.inputs[0])
    d.inputs[1].default_value = (-2.5, -3.5, 0)
    ring = s.rechne('MULTIPLY', s.spanne(s.rechne('ABSOLUTE', s.rechne('SUBTRACT', d.outputs['Value'], 0.86)), 0.075, 0.01), s.spanne(s.rauschen(1.3), 0.38, 0.6))
    f = s.mix(s.rechne('MULTIPLY', ring, 0.6), f, '#4b2c16')
    fl = s.spanne(s.rauschen(0.55, stufen=4), 0.55, 0.68, 0, 0.3)
    f = s.mix(fl, f, '#6b4527')
    s.farbe(f)
    s.rau(s.rechne('ADD', s.spanne(s.rauschen(0.9, stufen=5), 0.3, 0.7, 0.27, 0.5), s.rechne('MULTIPLY', ring, 0.2)))
    s.relief(po, 0.012, 0.35), s.relief(s.rauschen(0.5, stufen=2), 0.05, 0.25)
    return s


def glasur(name, farbe, rau=0.09):
    s = Stoff(name, farbe, rau, Coat_Weight=0.6, Coat_Roughness=0.04)
    s.relief(s.rauschen(1.6, stufen=2), 0.03, 0.3)
    return s


def putz(name, farbe):
    s = Stoff(name, farbe, 0.9)
    s.relief(s.rauschen(3, stufen=5), 0.05, 0.4)
    return s


class Raum:
    def __init__(self):
        t = self.teile = []
        pl = quader('arbeitsplatte', (70, 16.5, 0.9), leisten_holz().m, 0.05, (0, HINTEN - 8.25, -0.45))
        merke_lage(pl, (0, HINTEN - 8.25, 0))
        t.append(pl)
        unter = putz('schrank', '#dfe3e0')
        t.append(quader('unterschrank', (70, 15.5, 18), unter.m, 0, (0, HINTEN - 8.6, -9.95)))
        # Kachelwand: jede Fliese sitzt eine Spur anders, daher bricht sich das Licht in jeder anders.
        fl = glasur('fliese', '#eef0ec', 0.1)
        fl.farbe(fl.mix(fl.rauschen(0.18), '#e6e8e3', '#f4f5f1'))
        rng = np.random.default_rng(1)
        pp, ff = [], []
        g = 3.3
        for i in range(-9, 10):
            for j in range(-3, 8):
                D = dreh(x=rng.normal(0, 0.35), z=rng.normal(0, 0.35))
                h, b = g / 2 - 0.045, 0.06
                q = np.array([(-h, 0, -h), (h, 0, -h), (h, 0, h), (-h, 0, h), (-h + b, -0.07, -h + b), (h - b, -0.07, -h + b), (h - b, -0.07, h - b), (-h + b, -0.07, h - b)]) @ D.T + (i * g, WAND, j * g + 0.9)
                o = len(pp) * 8
                pp.append(q)
                ff += [tuple(o + k for k in x) for x in ((4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7))]
        t.append(netz('fliesen', np.vstack(pp), ff, fl.m, glatt=False))
        fuge = putz('fuge', '#b9b6ac')
        t.append(quader('fugen', (70, 0.5, 46), fuge.m, 0, (0, WAND + 0.27, 10)))
        wand = putz('kuechenwand', '#e9e3d6')
        boden = putz('boden', '#8a7a68')
        t.append(quader('boden', (80, 90, 1), boden.m, 0, (0, -20, -19.5)))
        t.append(quader('decke', (80, 90, 1), wand.m, 0, (0, -20, 36)))
        t.append(quader('rechts', (1, 90, 60), wand.m, 0, (36, -20, 8)))
        t.append(quader('hinterderkamera', (80, 1, 60), wand.m, 0, (0, -46, 8)))
        # Linke Wand mit Fenster. Dahinter heller Himmel: Ihn sieht man nur im Chrom.
        for gr, o in (((1, 90, 20), (-22, -20, -9)), ((1, 90, 14), (-22, -20, 30)), ((1, 24, 30), (-22, 14, 12)), ((1, 40, 30), (-22, -40, 12))):
            t.append(quader('links', gr, wand.m, 0, o))
        himmel = Stoff('himmel', '#ffffff', 1.0, Emission_Color=(0.78, 0.89, 1, 1), Emission_Strength=3.2)
        h = quader('himmel', (0.2, 23, 23), himmel.m, 0, (-23.5, -9, 12))
        h.visible_diffuse = h.visible_shadow = False
        t.append(h)
        rahmen_ = glasur('fensterrahmen', '#f5f3ee', 0.3)
        for gr, o in (((0.8, 0.7, 23), (-21.6, -9, 12)), ((0.8, 23, 0.7), (-21.6, -9, 14)), ((0.9, 23, 0.9), (-21.5, -9, 1.3)), ((0.9, 0.9, 23), (-21.5, 2.2, 12)), ((0.9, 0.9, 23), (-21.5, -20.2, 12))):
            x = quader('rahmen', gr, rahmen_.m, 0.05, o)
            x.visible_shadow = False
            t.append(x)
        # Gegenüber, nur als Spiegelbild im Toaster: dunkle Schrankfronten mit Griffen und ein Kühlschrank.
        front = glasur('front', '#54666b', 0.35)
        griff = Stoff('griff', '#c8c8c4', 0.25, Metallic=1.0)
        for i in range(6):
            for z, hh in ((-9, 17), (23, 13)):
                t.append(quader('front', (8.7, 1, hh), front.m, 0.1, (-20 + i * 9, -44.5, z)))
                t.append(quader('griff', (0.3, 0.5, 3), griff.m, 0.1, (-17 + i * 9, -43.6, z + (5 if z < 0 else -3))))
        t.append(quader('kuehlschrank', (13, 8, 42), glasur('kuehl', '#eceeed', 0.25).m, 0.4, (28, -41, 2)))

        def licht(name, ort, ziel, gr, w, f):
            l = bpy.data.lights.new(name, 'AREA')
            l.shape, l.size, l.size_y, l.energy, l.color = 'RECTANGLE', gr[0], gr[1], w, f
            o = bpy.data.objects.new(name, l)
            bpy.context.scene.collection.objects.link(o)
            from mathutils import Vector
            o.location = ort
            o.rotation_mode = 'QUATERNION'
            o.rotation_quaternion = (Vector(ziel) - Vector(ort)).to_track_quat('-Z', 'Y')
            o.visible_camera = o.visible_glossy = False
            return o
        self.fenster = licht('fenster', (-21, -9, 12), (0, 0, 1), (21, 21), 15500, (0.86, 0.94, 1))
        self.lampe = licht('deckenlampe', (5, -6, 34), (0, 0, 0), (5, 5), 5200, (1, 0.8, 0.58))
        lk = Stoff('lampe', '#ffffff', 1, Emission_Color=(1, 0.82, 0.6, 1), Emission_Strength=7)
        x = zylinder('lampenschirm', 3, 0.8, lk.m, ort=(5, -6, 35), rund=0.1)
        x.visible_diffuse = x.visible_shadow = False
        t.append(x)

        self.zettel()
        self.kraempel()

    def zettel(self):
        """Der Zettel an der Wand: das Strichmännchen mit Fühlern, das auch im Karton hängt."""
        papier = Stoff('zettel', '#f4efdf', 0.9)
        papier.relief(papier.rauschen(1.5), 0.08, 0.5)
        B = lage((3.9, WAND - 0.16, 6.6), dreh(x=90) @ dreh(z=-4))
        n = 9
        x, y = np.meshgrid(np.linspace(-1.5, 1.5, n), np.linspace(-1.9, 1.9, n), indexing='ij')
        z = 0.05 + 0.10 * ((y < -1) * (-1 - y)) ** 1.5 + 0.02 * np.sin(x * 2)
        p = np.stack([x, y, z], -1).reshape(-1, 3)
        f = [(i * n + j, (i + 1) * n + j, (i + 1) * n + j + 1, i * n + j + 1) for i in range(n - 1) for j in range(n - 1)]
        o = netz('zettel', p, f, papier.m)
        stelle(o, B)
        w = np.linspace(0, 2 * np.pi, 24)
        stift = Stoff('filzstift', '#6b2f6e', 0.8)
        blau = Stoff('filzstift2', '#33668c', 0.8)
        def z_(s, q, r=0.035):
            q = np.asarray(q, float)
            linie('strich', auf(B, np.c_[q, np.full(len(q), 0.085)]), r, s.m)
        z_(stift, np.c_[0.78 * np.cos(w), 0.45 + 0.6 * np.sin(w)])
        z_(stift, [(-0.35, 0.98), (-0.5, 1.3), (-0.72, 1.45)]), z_(stift, [(0.35, 0.98), (0.5, 1.3), (0.72, 1.42)])
        z_(stift, [(-0.35, -0.1), (-0.4, -0.7), (-0.5, -1.2)]), z_(stift, [(0.3, -0.1), (0.36, -0.7), (0.44, -1.2)])
        z_(stift, [(-0.3, 0.2), (0, 0.08), (0.32, 0.22)])
        for a in (-0.28, 0.28):
            z_(blau, np.c_[a + 0.09 * np.cos(w), 0.58 + 0.11 * np.sin(w)])
        b = klebeband(bandstoff(), 1.1, 0.5, seed=3)
        stelle(b, B @ lage((0, 1.85, 0.1), dreh(z=7)))

    def kraempel(self):
        # Kaffeetasse, steingrau gesprenkelt.
        s = glasur('tasse', '#7f95a0', 0.16)
        s.farbe(s.mix(s.spanne(s.zellen(5), 0.07, 0.11, 1, 0), '#8399a3', '#2f3b42'))
        M = lage((2.75, 2.9, 0), dreh(z=-25))
        o = drehkoerper('tasse', [(0.001, 0.1), (0.8, 0.1), (0.83, 0), (0.93, 0.03), (1.0, 0.25), (1.03, 1.3), (1.04, 2.05), (1.02, 2.1), (0.97, 2.09), (0.94, 2.0), (0.92, 0.35), (0.8, 0.22), (0.001, 0.2)], s.m, 90)
        stelle(o, M)
        linie('henkel', auf(M, [(0.98, 0, 1.75), (1.42, 0, 1.78), (1.66, 0, 1.3), (1.5, 0, 0.72), (0.98, 0, 0.5)]), 0.13, s.m)
        k = Stoff('kaffee', '#24120a', 0.06)
        zylinder('kaffee', 0.925, 0.02, k.m, rund=0, ort=(2.75, 2.9, 1.72))
        # Küchenrolle auf dem Holzständer.
        kr = Stoff('kuechenrolle', '#f3f2ee', 0.95)
        kr.p.inputs['Subsurface Weight'].default_value = 0.15
        kr.p.inputs['Subsurface Radius'].default_value = (0.1, 0.1, 0.09)
        kr.relief(kr.zellen(5.5), 0.05, 0.5)
        R0 = v(-5.75, 4.4, 0)
        hz = Stoff('hell-holz', '#cfa878', 0.5)
        hz.farbe(hz.mix(hz.rauschen(1.4, mass=(4, 4, 0.3), stufen=4), '#b98f60', '#dcb98a'))
        zylinder('rollenfuss', 1.7, 0.3, hz.m, ort=R0 + (0, 0, 0.15), rund=0.06)
        zylinder('rollenstab', 0.22, 6.4, hz.m, ort=R0 + (0, 0, 3.2), rund=0.1)
        o = drehkoerper('rolle', [(0.48, 0.33), (1.32, 0.33), (1.36, 0.37), (1.36, 5.1), (1.32, 5.15), (0.48, 5.15), (0.46, 5.1), (0.46, 0.38), (0.48, 0.33)], kr.m, 120, ort=R0)
        # Das lose Blatt.
        n = 16
        a = np.linspace(-2.2, -1.0, n)
        r = 1.37 + 0.16 * np.linspace(1, 0, n) ** 2
        pp = np.array([(np.cos(q) * s_, np.sin(q) * s_, z) for q, s_ in zip(a, r) for z in (0.36, 5.12)])
        stelle(netz('blatt', pp, [(2 * i, 2 * i + 2, 2 * i + 3, 2 * i + 1) for i in range(n - 1)], kr.m), lage(R0))
        # Brotlaib mit Mehl und Einschnitten.
        br = Stoff('brot', '#a8662f', 0.75)
        m = br.spanne(br.rauschen(0.9, stufen=6, rau=0.65), 0.42, 0.66)
        f = br.mix(br.spanne(br.rauschen(1.5, stufen=5), 0.3, 0.7), '#7e4219', '#bb7a3c')
        f = br.mix(br.rechne('MULTIPLY', m, 0.55), f, '#ead9ba')
        f = br.mix(br.wert('schnitt'), f, '#dcb37a')
        br.farbe(f)
        br.relief(br.rauschen(2.4, stufen=6, rau=0.65), 0.14, 0.6), br.relief(br.rauschen(14, stufen=4), 0.03, 0.6)
        def brot(P):
            d = ellipsoid(P, (0, 0, 0.35), (2.5, 1.45, 1.5))
            for x in (-1.3, -0.4, 0.5, 1.4):
                q = P[..., 0] - x - 0.35 * P[..., 1]
                d = d + 0.16 * np.exp(-(q / 0.13) ** 2) * stufe(0.6, 1.3, P[..., 2])
            d = d + 0.04 * np.sin(P[..., 0] * 3.1 + 1) * np.sin(P[..., 1] * 4 + P[..., 2] * 3)
            return np.maximum(d, -P[..., 2] - 0.02)
        p, f = netz_aus_feld(brot, (-2.9, -1.9, -0.1), (2.9, 1.9, 2.3), 0.07)
        o = netz('brot', p, f, br.m, verfeinern=1)
        q = p[:, 0][:, None] - np.array([-1.3, -0.4, 0.5, 1.4]) - 0.35 * p[:, 1][:, None]
        merke(o, 'schnitt', np.exp(-(q / 0.15) ** 2).max(1) * stufe(0.9, 1.4, p[:, 2]))
        stelle(o, lage((1.5, 4.9, 0.02), dreh(z=8)))
        # Müslischachtel, Fantasiedruck ohne Schrift: Schüssel, Halbkreis, Kringel.
        pk = Stoff('muesli', '#e0922f', 0.4, Coat_Weight=0.25)
        t = pk.k('ShaderNodeSeparateXYZ')
        pk.an(pk.ort(), t.inputs[0])
        x, z = t.outputs['X'], t.outputs['Z']
        def scheibe(cx, cz, r, w=0.03):
            a, b = pk.rechne('SUBTRACT', x, cx), pk.rechne('SUBTRACT', z, cz)
            return pk.spanne(pk.rechne('SQRT', pk.rechne('ADD', pk.rechne('MULTIPLY', a, a), pk.rechne('MULTIPLY', b, b))), r, r - w)
        f = pk.mix(pk.spanne(z, -1, 3.2), '#d9772a', '#efb44a')
        f = pk.mix(scheibe(0.1, 1.1, 1.15), f, '#f9e3a6')
        unten = pk.spanne(z, -0.38, -0.42)
        f = pk.mix(pk.rechne('MULTIPLY', scheibe(0, -0.4, 1.25), unten), f, '#3f7f86')
        for cx, cz in ((-0.75, -0.22), (-0.3, -0.1), (0.2, -0.16), (0.7, -0.2), (-0.05, 0.25), (0.45, 0.3)):
            f = pk.mix(pk.rechne('SUBTRACT', scheibe(cx, cz, 0.27), scheibe(cx, cz, 0.1), klemme=True), f, '#b06a28')
        f = pk.mix(pk.spanne(z, -2.5, -2.55), f, '#7b2f2a')
        pk.farbe(f)
        pk.relief(pk.rauschen(0.7), 0.12, 0.3)
        o = quader('muesli', (3.3, 1.1, 6.4), pk.m, 0.04)
        stelle(o, lage((-2.75, 4.5, 3.2), dreh(z=9)))
        # Krümel. Die meisten liegen um den Toaster.
        rng = np.random.default_rng(6)
        ks = self.krumenstoff = Stoff('kruemel', '#a9692f', 0.85)
        ks.farbe(ks.mix(ks.rauschen(6), '#7a4218', '#d3a062'))
        pp, ff = [], []
        for i in range(330):
            nah = rng.random() < 0.72
            ort = v(*(TOASTER[:2] + rng.normal(0, 1, 2) * (2.6, 1.7)), 0) if nah else v(rng.uniform(-6, 6), rng.uniform(-5.5, 5.5), 0)
            if abs(ort[0] - TOASTER[0]) < TL / 2 and abs(ort[1] - TOASTER[1]) < TT / 2 - 0.1:
                ort[1] = TOASTER[1] - TT / 2 - rng.uniform(0.02, 1.5)
            g = min(0.14, rng.lognormal(-3.3, 0.55))
            self._krume(pp, ff, rng, ort + (0, 0, g * 0.45), g)
        netz('kruemel', np.vstack(pp), ff, ks.m, glatt=False)

    @staticmethod
    def _krume(pp, ff, rng, ort, g):
        ecken = np.array([(1, 0, 0), (-1, 0, 0), (0, 1, 0), (0, -1, 0), (0, 0, 1), (0, 0, -1), (0.7, 0.7, 0.5), (-0.6, 0.6, -0.5)]) * rng.uniform(0.5, 1, (8, 1)) * g * (1, 0.8, 0.6)
        o = sum(len(x) for x in pp)
        pp.append(ecken @ dreh(z=rng.uniform(0, 360)).T + ort)
        ff += [tuple(o + k for k in x) for x in ((0, 6, 4), (6, 2, 4), (2, 1, 4), (1, 3, 4), (3, 0, 4), (2, 0, 5), (1, 2, 7), (7, 2, 5), (1, 7, 5), (3, 1, 5), (0, 3, 5), (0, 2, 6))]


def brotscheibe(stoff, seed=0):
    """Toastscheibe: 3,0 breit, 3,1 hoch, 0,42 dick; Ursprung unten in der Mitte, steht in x/z."""
    rng = np.random.default_rng(seed)
    ph = rng.uniform(0, 6, 4)
    def feld(P):
        x, y, z = P[..., 0], P[..., 1], P[..., 2]
        b = np.maximum(np.abs(x) - 1.28, np.abs(z - 1.25) - 1.1) - 0.14
        q = np.linalg.norm(np.maximum(np.stack([np.abs(x) - 1.1, np.abs(z - 1.25) - 0.98], -1), 0), axis=-1) - 0.27
        dach = weich(kapsel(np.stack([x, 0 * x, z], -1), (-1.0, 0, 2.35), (1.0, 0, 2.35), 0.52, 0.52), q, 0.25)
        d = np.maximum(dach, np.abs(y) - 0.2 + 0.03 * np.sin(x * 2 + ph[0]) * np.sin(z * 2 + ph[1]))
        return d + 0.012 * np.sin(x * 21 + ph[2]) * np.sin(z * 19 + ph[3])
    p, f = netz_aus_feld(feld, (-1.9, -0.4, -0.3), (1.9, 0.4, 3.2), 0.045)
    o = netz('toast', p, f, stoff)
    q = np.stack([p[:, 0], 0 * p[:, 0], p[:, 2]], 1)
    innen = -np.array(weich(kapsel(q, (-1.0, 0, 2.35), (1.0, 0, 2.35), 0.52, 0.52), np.linalg.norm(np.maximum(np.stack([np.abs(p[:, 0]) - 1.1, np.abs(p[:, 2] - 1.25) - 0.98], -1), 0), axis=-1) - 0.27, 0.25))
    merke(o, 'rinde', stufe(0.13, 0.02, innen))
    return o


def toaststoff():
    s = Stoff('toast', '#c98c48', 0.85)
    f = s.mix(s.spanne(s.rauschen(0.9, stufen=4), 0.3, 0.7), '#d9a15a', '#9a5a22')
    f = s.mix(s.spanne(s.rauschen(6, stufen=4), 0.35, 0.7), f, '#e7bd7d')
    f = s.mix(s.wert('rinde'), f, '#6d3612')
    s.farbe(f)
    s.relief(s.zellen(8), 0.05, 0.6), s.relief(s.rauschen(15, stufen=4), 0.03, 0.7)
    return s.m


class Toaster:
    """Verchromt, zwei lange Schlitze, Hebel am rechten Ende. Ursprung am Boden in der Mitte."""

    def __init__(self):
        chrom = Stoff('chrom', '#dcdcda', 0.05, Metallic=1.0)
        # Fingerabdrücke und Wischspuren: nur in der Rauheit, so wie man sie wirklich sieht.
        wisch = chrom.spanne(chrom.rauschen(0.9, stufen=5, rau=0.65), 0.42, 0.72)
        chrom.rau(chrom.rechne('ADD', chrom.rechne('MULTIPLY', wisch, 0.13), chrom.spanne(chrom.rauschen(26, mass=(0.05, 1, 1), stufen=2), 0.3, 0.7, 0.025, 0.06)))
        chrom.relief(chrom.rauschen(0.55, stufen=2), 0.035, 0.25)
        innen = Stoff('toaster-innen', '#2a2624', 0.55, Metallic=0.7)
        schwarz = Stoff('toaster-plastik', '#131314', 0.34)
        schwarz.relief(schwarz.rauschen(40, stufen=2), 0.008, 0.5)
        r = 0.72
        def huelle(P):
            # Oben kräftig gerundet, unten fast eckig.
            y, z = np.abs(P[..., 1]) - TT / 2, P[..., 2]
            oben = np.hypot(np.maximum(y + r, 0), np.maximum(z - TH + r, 0)) - r
            a = np.maximum(oben, np.maximum(y, z - TH))
            a = np.maximum(a, 0.28 - z)
            k = np.abs(P[..., 0]) - TL / 2
            return -weich(-a, -k, 0.06)
        # Der Mantel aus einem sauberen Profil statt aus Würfelchen: In Chrom sähe man jede Delle.
        w = np.linspace(0, np.pi / 2, 20)
        prof = [(-TT / 2, 0.3), (-TT / 2, 1.2), (-TT / 2, 2.2)] + [(-TT / 2 + r - r * np.cos(a), TH - r + r * np.sin(a)) for a in w]
        prof += [(-0.45, TH + 0.012), (0, TH + 0.015), (0.45, TH + 0.012)]
        prof += [(-y, z) for y, z in prof[-4:-1 - len(prof[:-3]) - 3:-1]] if False else [(-y, z) for y, z in reversed(prof[:-3])]
        prof = np.array(prof)
        m = len(prof)
        xs = np.array([-TL / 2, -TL / 2 + 0.05, TL / 2 - 0.05, TL / 2])
        p = np.array([(x, y, z) for x in xs for y, z in prof])
        f = [(i * m + j, i * m + (j + 1) % m, (i + 1) * m + (j + 1) % m, (i + 1) * m + j)[::-1] for i in range(len(xs) - 1) for j in range(m)]
        f += [tuple(range(m)), tuple(range((len(xs) - 1) * m, len(xs) * m))[::-1]]
        koerper = netz('toaster', p, f, chrom.m)
        koerper.data.materials.append(innen.m)
        bm_normal(koerper)
        for y in SCHLITZ_Y:
            s = quader('schnitt', (SCHLITZ[0], SCHLITZ[1], 3.4), innen.m, 0.0, (0, y, TH - 1.5))
            s.modifiers.clear()
            bo = koerper.modifiers.new('b', 'BOOLEAN')
            bo.operation, bo.object, bo.solver, bo.material_mode = 'DIFFERENCE', s, 'EXACT', 'TRANSFER'
            s.hide_render = True
            s.hide_viewport = False
            self._weg = getattr(self, '_weg', []) + [s]
        bpy.context.view_layer.update()
        fest = bpy.data.meshes.new_from_object(koerper.evaluated_get(bpy.context.evaluated_depsgraph_get()))
        koerper.modifiers.clear()
        koerper.data = fest
        for s in self._weg:
            bpy.data.objects.remove(s)
        fest.polygons.foreach_set('use_smooth', np.ones(len(fest.polygons), bool))
        bpy.context.view_layer.objects.active = koerper
        fest.set_sharp_from_angle(angle=R(32))
        b = koerper.modifiers.new('kante', 'BEVEL')
        b.width, b.segments, b.limit_method, b.angle_limit = 0.03, 3, 'ANGLE', R(50)
        wn = koerper.modifiers.new('wn', 'WEIGHTED_NORMAL')
        wn.keep_sharp = True
        merke_neu(koerper)
        self.teile = [(koerper, np.eye(4))]
        d = lambda o, M=np.eye(4): self.teile.append((o, M))
        # Endkappen, Füße, Krümelblech.
        for s in (-1, 1):
            q = np.array([(y * 1.015, 0.16 + (z - 0.3) * 1.012) for y, z in prof])
            pk = np.array([(s * (TL / 2 + x), y * (1 - 0.05 * i), 2 + (z - 2) * (1 - 0.05 * i)) for i, x in enumerate((-0.05, 0.16, 0.26)) for y, z in q])
            fk = [(i * m + j, i * m + (j + 1) % m, (i + 1) * m + (j + 1) % m, (i + 1) * m + j) for i in range(2) for j in range(m)] + [tuple(range(2 * m, 3 * m))]
            o = netz('kappe', pk, fk, schwarz.m)
            bm_normal(o)
            o.data.set_sharp_from_angle(angle=R(40))
            d(o)
            for y in (-1.2, 1.2):
                d(zylinder('fuss', 0.22, 0.3, schwarz.m, rund=0.05), lage((s * (TL / 2 - 0.5), y, 0.15)))
        # Heizdrähte und Glimmerplatten in den Schlitzen.
        draht = Stoff('draht', '#8a7f76', 0.35, Metallic=1.0)
        for y in SCHLITZ_Y:
            for s in (-1, 1):
                for i in range(7):
                    z = TH - 0.35 - i * 0.42
                    d(zylinder('draht', 0.022, SCHLITZ[0] - 0.1, draht.m, ecken=8, rund=0), lage((0, y + s * 0.255, z), dreh(y=90)))
        # Zierlinie und Regler.
        regler = zylinder('regler', 0.36, 0.3, schwarz.m, r2=0.31, rund=0.04)
        d(regler, lage((TL / 2 + 0.4, 0.75, 1.1), dreh(y=90)))
        # Hebel: wandert zwischen unten (0) und oben (1).
        arm = quader('hebelarm', (0.5, 0.16, 0.13), chrom.m, 0.03)
        knauf = netz('hebelknauf', *netz_aus_feld(rund_quader((0, 0, 0), (0.24, 0.62, 0.2), 0.14), (-0.3, -0.7, -0.3), (0.3, 0.7, 0.3), 0.04), schwarz.m)
        rille = quader('hebelschlitz', (0.05, 0.2, 2.1), innen.m, 0.0)
        d(rille, lage((TL / 2 + 0.262, -0.5, 2.2)))
        self.hebel = [(arm, (TL / 2 + 0.42, -0.5)), (knauf, (TL / 2 + 0.76, -0.5))]

    def stelle(self, M, hebel=0.0):
        for o, L in self.teile:
            stelle(o, M @ L)
        for o, (x, y) in self.hebel:
            stelle(o, M @ lage((x, y, 1.3 + 1.75 * hebel)))


def bm_normal(o):
    import bmesh
    b = bmesh.new()
    b.from_mesh(o.data)
    bmesh.ops.recalc_face_normals(b, faces=b.faces)
    b.to_mesh(o.data)
    b.free()


def sahnestoff():
    s = Stoff('sahne', '#fbf6ea', 0.42)
    p = s.p.inputs
    p['Subsurface Weight'].default_value = 0.5
    p['Subsurface Radius'].default_value = (0.16, 0.13, 0.09)
    p['Subsurface Scale'].default_value = 1
    s.relief(s.rauschen(5, stufen=4), 0.04, 0.35)
    return s.m


class Schuessel:
    """Keramikschüssel mit Sahne; Ursprung am Boden."""

    def __init__(self, sahne):
        g = glasur('keramik', '#f2f1ec', 0.07)
        a = RAND_R
        prof = [(0.001, 0.12), (0.78, 0.12), (0.8, 0), (0.92, 0), (0.95, 0.12)]
        w = np.linspace(0.0, 1, 16)
        prof += [(0.95 + (a - 0.95) * np.sin(q * np.pi / 2) ** 0.9, 0.14 + (RAND_Z - 0.14) * (1 - np.cos(q * np.pi / 2)) ** 0.85) for q in w[1:]]
        prof += [(a + 0.01, RAND_Z + 0.05), (a - 0.04, RAND_Z + 0.09), (a - 0.1, RAND_Z + 0.05)]
        prof += [(0.85 + (a - 0.12 - 0.85) * np.sin(q * np.pi / 2) ** 0.9, 0.3 + (RAND_Z - 0.3) * (1 - np.cos(q * np.pi / 2)) ** 0.85) for q in w[:0:-1]]
        prof += [(0.001, 0.28)]
        self.schale = drehkoerper('schuessel', prof, g.m, 128)
        # Sahne: weiche Kämme vom Löffel, in der Mitte ein Gipfel.
        n, e = 90, 220
        self.r = np.linspace(0.001, a - 0.2, n)
        self.w = np.linspace(0, 2 * np.pi, e, endpoint=False)
        RR, WW = np.meshgrid(self.r, self.w, indexing='ij')
        self.x, self.y = RR * np.cos(WW), RR * np.sin(WW)
        self.RR = RR
        f = [(i * e + j, (i + 1) * e + j, (i + 1) * e + (j + 1) % e, i * e + (j + 1) % e) for i in range(n - 1) for j in range(e)]
        p = np.stack([self.x, self.y, self.hoehe()], -1).reshape(-1, 3)
        self.sahne = netz('sahne', p, f, sahne)
        self.form = self.hoehe()

    def hoehe(self):
        x, y, r = self.x, self.y, self.RR
        w = np.arctan2(y, x)
        t = 1.42 + 0.34 * np.exp(-(r / 0.75) ** 2)
        kamm = np.abs(np.sin(w * 1.5 + r * 3.6 + 0.5 * np.sin(w * 2))) ** 0.6
        t = t + 0.17 * kamm * stufe(0.0, 0.5, r) * stufe(1.5, 1.05, r)
        t = t + 0.05 * np.sin(x * 4.1 + 1) * np.sin(y * 3.7 + 2) + 0.02 * np.sin(x * 9 + y * 7)
        return t + 0.06 * stufe(1.25, 1.48, r)

    def lege(self, h):
        setze(self.sahne, np.stack([self.x, self.y, h], -1).reshape(-1, 3))

    def stelle(self, M):
        stelle(self.schale, M), stelle(self.sahne, M)


def loeffel():
    """Löffel: Laffe im Ursprung, Stiel nach +y, offen nach +z."""
    st = Stoff('loeffelstahl', '#d5d3cf', 0.12, Metallic=1.0)
    st.rau(st.spanne(st.rauschen(3, stufen=4), 0.3, 0.7, 0.07, 0.2))
    n, e = 60, 15
    s = np.linspace(0, 1, n)
    y = -0.62 + s * 4.3
    breit = np.where(y < 0.75, 0.42 * np.sqrt(np.clip(1 - ((y - 0.02) / 0.68) ** 2, 0, 1)) ** 0.9, 0)
    stiel = 0.085 + 0.12 * stufe(2.0, 3.6, y)
    stiel = stiel * np.sqrt(np.clip((3.72 - y) / 0.2, 0, 1))
    b = np.maximum(breit, np.where(y > 0.4, stiel, 0))
    b = np.maximum(b, 0.004)
    tief = 0.2 * np.clip(1 - ((y - 0.02) / 0.68) ** 2, 0, 1) * (y < 0.72)
    hoch = 0.28 * stufe(0.5, 1.5, y) - 0.1 * stufe(1.6, 3.6, y)
    q = np.linspace(-1, 1, e)
    p = np.array([(a * b_, y_, h_ - t_ * (1 - a * a)) for y_, b_, t_, h_ in zip(y, b, tief, hoch) for a in q])
    f = [(i * e + j, i * e + j + 1, (i + 1) * e + j + 1, (i + 1) * e + j) for i in range(n - 1) for j in range(e - 1)]
    o = netz('loeffel', p, f, st.m, verfeinern=1)
    d = o.modifiers.new('d', 'SOLIDIFY')
    d.thickness, d.offset = 0.05, 0
    return o


class Flaum:
    """Härchen, die an einem beweglichen Netz hängen: für Pulli, Hose und Schal des Menschen."""

    def __init__(self, traeger, anzahl, lang, stoff, seed=1, dick=0.0016, kraus=0.8, richtung=None):
        self.t = traeger
        rng = np.random.default_rng(seed)
        f = np.array([list(p.vertices)[:4] for p in traeger.data.polygons if len(p.vertices) == 4])
        p = self._punkte()
        a, b, c, d = (p[f[:, i]] for i in range(4))
        fl = np.linalg.norm(np.cross(c - a, d - b), axis=1)
        w = rng.choice(len(f), anzahl, p=fl / fl.sum())
        self.f = f[w]
        self.s, self.q = rng.random((2, anzahl, 1))
        self.k = 5
        self.l = lang * rng.uniform(0.4, 1, (anzahl, 1))
        self.zr, self.zb = rng.normal(0, kraus, (anzahl, 3)), rng.normal(0, kraus, (anzahl, 3))
        self.richtung = richtung
        h = bpy.data.hair_curves.new('flaum')
        h.add_curves([self.k] * anzahl)
        u = np.linspace(0, 1, self.k)
        ra = h.attributes.new('radius', 'FLOAT', 'POINT')
        ra.data.foreach_set('value', np.tile(dick * (1 - 0.65 * u), anzahl).astype(np.float32))
        h.materials.append(stoff)
        self.o = bpy.data.objects.new('flaum', h)
        bpy.context.scene.collection.objects.link(self.o)
        self.lege()

    def _punkte(self):
        p = np.zeros(len(self.t.data.vertices) * 3, np.float32)
        self.t.data.vertices.foreach_get('co', p)
        return p.reshape(-1, 3).astype(float)

    def lege(self):
        p = self._punkte()
        a, b, c, d = (p[self.f[:, i]] for i in range(4))
        n = eins_reihe(np.cross(c - a, d - b))
        t1 = eins_reihe(b - a + 1e-9)
        t2 = np.cross(n, t1)
        ort = (a * (1 - self.s) + b * self.s) * (1 - self.q) + (d * (1 - self.s) + c * self.s) * self.q
        lokal = lambda z: t1 * z[:, :1] + t2 * z[:, 1:2] + n * z[:, 2:]
        if self.richtung is None:
            r = eins_reihe(n * 0.8 + lokal(self.zr))
            z = lokal(self.zb)
        else:
            g = self.richtung(ort)
            g = eins_reihe(g - n * (g * n).sum(1)[:, None])
            r = eins_reihe(g + n * 0.13 + lokal(self.zr) * 0.16)
            z = -n * 0.12 + lokal(self.zb) * 0.1
        u = np.linspace(0, 1, self.k)
        q = np.stack([ort + r * self.l * x + z * self.l * x * x for x in u], 1).reshape(-1, 3)
        self.o.data.attributes['position'].data.foreach_set('vector', q.astype(np.float32).ravel())
        self.o.data.update_tag()

    def stelle(self, M):
        stelle(self.o, M)
