"""Basteltisch, Schuhkarton und alles, was darin und daneben liegt.

Weltmaße: Tischplatte z = 0. Der Karton ist innen 8 × 6 × 3,8 und steht um den Ursprung; sein Boden liegt auf z = BODEN.
"""
import numpy as np
from grund import *
from hand import fasern

BX, BY, BH, DICK, BODEN = 4.0, 3.0, 3.8, 0.17, 0.17
AUSSEN, INNEN = '#c2604f', '#dcb684'
LOCH_Z, LOCH_R, LOCH_AB = BH - 0.52, 0.15, 0.95
BETT = v(-0.35, 1.72, BODEN)  # Mitte am Boden; das Kopfende zeigt nach −x
BETTMASS = v(1.72, 1.02, 0.43)


def pappe(name, farbe, druck=False):
    s = Stoff(name, farbe, 0.82)
    c = np.array(lin(farbe))[:3]
    f = s.mix(s.spanne(s.rauschen(1.1, stufen=4), 0.3, 0.7), tuple(c * 0.84) + (1,), tuple(np.minimum(1, c * 1.08)) + (1,))
    f = s.mix(s.spanne(s.rauschen(30, mass=(1, 1, 0.35), stufen=4), 0.55, 0.78, 0, 0.35), f, tuple(c * 0.55) + (1,))
    if druck:
        # Abgegriffen: An manchen Stellen scheint die Pappe durch.
        f = s.mix(s.spanne(s.rauschen(3.2, stufen=6, rau=0.7), 0.64, 0.74, 0, 0.5), f, '#c9a273')
        s.p.inputs['Roughness'].default_value = 0.55
    s.farbe(f)
    # Die Wellen zeichnen sich unter dem Papier ab.
    w = s.k('ShaderNodeTexWave', wave_type='BANDS', bands_direction='X', Scale=2.6, Distortion=0.4, Detail=1)
    s.an(s.ort(), w.inputs['Vector'])
    s.relief(w.outputs['Fac'], 0.012, 0.35 if druck else 0.5)
    s.relief(s.rauschen(0.8, stufen=3), 0.16, 0.35)
    s.relief(s.rauschen(55, stufen=3), 0.006, 0.5)
    return s


def platte_mit_loechern(name, breite, hoch, loecher, dick, stoff, versatz=0.0):
    """Aufrechte Platte in x/z, mit runden Löchern; die Mitte unten liegt im Ursprung."""
    k = bpy.data.curves.new(name, 'CURVE')
    k.dimensions, k.fill_mode, k.extrude, k.resolution_u = '2D', 'BOTH', dick / 2, 1
    def ring(p):
        s = k.splines.new('POLY')
        s.points.add(len(p) - 1)
        for q, (x, y) in zip(s.points, p):
            q.co = (x, y, 0, 1)
        s.use_cyclic_u = True
    b = breite / 2
    rng = np.random.default_rng(len(loecher) + int(breite * 10))
    ring([(-b, 0), (b, 0), (b, hoch), (-b, hoch)])
    w = np.linspace(0, 2 * np.pi, 26, endpoint=False)
    for x, z, r in loecher:
        # Mit dem Bleistift durchgestochen und ausgeschnitten, nicht gestanzt.
        q = r * (1 + 0.05 * np.sin(2 * w + rng.uniform(0, 6)) + 0.03 * np.sin(5 * w + rng.uniform(0, 6)))
        ring(np.c_[x + np.cos(w) * q, z + np.sin(w) * q])
    o = bpy.data.objects.new(name, k)
    dg = bpy.context.evaluated_depsgraph_get()
    bpy.context.scene.collection.objects.link(o)
    dg.update()
    m = bpy.data.meshes.new_from_object(o.evaluated_get(dg))
    bpy.data.objects.remove(o)
    n = bpy.data.objects.new(name, m)
    bpy.context.scene.collection.objects.link(n)
    p = np.zeros(len(m.vertices) * 3, np.float32)
    m.vertices.foreach_get('co', p)
    p = p.reshape(-1, 3)[:, [0, 2, 1]] * (1, -1, 1) + (0, versatz, 0)
    setze(n, p)
    m.materials.clear()
    m.materials.append(stoff)
    merke(n, 'ruhe', p)
    return n


class Karton:
    """Vier Wände aus zwei Papieren mit echter Welle dazwischen: Oben sieht man die offene Schnittkante."""

    def __init__(self):
        aussen, innen, welle = pappe('pappe-aussen', AUSSEN, True), pappe('pappe-innen', INNEN), pappe('pappe-welle', '#b98e5c')
        self.innen, self.aussen, self.welle = innen, aussen, welle
        self.teile, self.vorn = [], []
        for name, l, M in (('hinten', 2 * BX + 2 * DICK, lage((0, BY, 0))), ('vorn', 2 * BX + 2 * DICK, lage((0, -BY, 0), dreh(z=180))), ('links', 2 * BY, lage((-BX, 0, 0), dreh(z=90))), ('rechts', 2 * BY, lage((BX, 0, 0), dreh(z=-90)))):
            halb = (l - (2 * DICK if name in ('hinten', 'vorn') else 0)) / 2
            xs = np.arange(-halb + 0.7, halb - 0.4, LOCH_AB)
            loecher = [(x, LOCH_Z, LOCH_R) for x in xs]
            w = self.wand(name, l, BH, loecher, innen.m, aussen.m, welle.m)
            for o in w:
                stelle(o, M @ np.diag([1, 1, 1, 1.0]))
            (self.vorn if name == 'vorn' else self.teile).extend(w)
            if name == 'rechts':
                self.rechts = w
        b = quader('boden', (2 * BX + 2 * DICK, 2 * BY + 2 * DICK, BODEN - 0.02), innen.m, 0.01, (0, 0, (BODEN - 0.02) / 2 + 0.01))
        merke_neu(b)
        self.teile.append(b)
        # Klebeband über den Ecken innen hält alles zusammen.
        self.alle = self.teile + self.vorn
        self.ruhelage = {o.name: np.array(o.matrix_world) for o in self.alle}
        self.ruhelage[b.name] = lage((0, 0, (BODEN - 0.02) / 2 + 0.01))

    @staticmethod
    def wand(name, l, h, loecher, innen, aussen, welle):
        """Innenseite bei y = 0, außen bei y = DICK."""
        pap = 0.022
        a = platte_mit_loechern(name + '-i', l, h, loecher, pap, innen, pap / 2)
        b = platte_mit_loechern(name + '-a', l, h, loecher, pap, aussen, DICK - pap / 2)
        n = int(l / 0.021)
        x = np.linspace(-l / 2, l / 2, n)
        y = DICK / 2 + (DICK / 2 - pap) * np.sin(x * 2 * np.pi / 0.25)
        # Oben leicht eingedrückt, wo die Schere quetschte.
        zs = np.r_[0, 1.2, 2.4, np.linspace(LOCH_Z - 0.22, LOCH_Z + 0.22, 20) if loecher else [h * 0.5], h - 0.008]
        zs = zs[zs <= h]
        p = np.stack([np.repeat(x, len(zs)), np.repeat(y, len(zs)), np.tile(zs, n)], 1)
        m = len(zs)
        f = np.array([(i * m + j, i * m + j + 1, (i + 1) * m + j + 1, (i + 1) * m + j) for i in range(n - 1) for j in range(m - 1)])
        if loecher:
            mitte = p[f].mean(1)
            weg = np.zeros(len(f), bool)
            for lx, lz, r in loecher:
                weg |= np.hypot(mitte[:, 0] - lx, mitte[:, 2] - lz) < r * 1.02
            f = f[~weg]
        c = netz(name + '-w', p, f, welle)
        s = c.modifiers.new('dick', 'SOLIDIFY')
        s.thickness, s.offset = 0.014, 0
        return [a, b, c]

    def stelle(self, M):
        for o in self.alle:
            stelle(o, M @ self.ruhelage[o.name])

    def zeige(self, an, vorn=True):
        for o in self.teile:
            zeige(o, an)
        for o in self.vorn:
            zeige(o, an and vorn)


def merke_neu(o):
    """Die Körnung folgt den Netzpunkten, auch nach dem Verschieben."""
    p = np.zeros(len(o.data.vertices) * 3, np.float32)
    o.data.vertices.foreach_get('co', p)
    o.data.attributes['ruhe'].data.foreach_set('vector', p)


class Deckel:
    """Liegt mit dem Rand nach unten; Ursprung in der Mitte der Unterseite der Platte."""

    def __init__(self, k):
        lx, ly, r = 2 * BX + 2 * DICK + 0.5, 2 * BY + 2 * DICK + 0.5, 0.42  # kurzer Rand: Er darf die Luftlöcher nicht verdecken
        self.teile = []
        for o, M in [(quader('deckel-i', (lx, ly, 0.05), k.innen.m, 0), lage((0, 0, 0.025))), (quader('deckel-a', (lx, ly, 0.05), k.aussen.m, 0), lage((0, 0, 0.14)))]:
            merke_neu(o)
            self.teile.append((o, M))
        for l, M in ((lx, lage((0, ly / 2 - DICK, -r + 0.16))), (lx, lage((0, -ly / 2 + DICK, -r + 0.16), dreh(z=180))), (ly - 2 * DICK, lage((lx / 2 - DICK, 0, -r + 0.16), dreh(z=-90))), (ly - 2 * DICK, lage((-lx / 2 + DICK, 0, -r + 0.16), dreh(z=90)))):
            self.teile += [(o, M) for o in Karton.wand('deckelrand', l, r, [], k.innen.m, k.aussen.m, k.welle.m)]
        self.halb = (lx / 2, ly / 2)

    def stelle(self, M):
        for o, L in self.teile:
            stelle(o, M @ L)

    def zeige(self, an):
        for o, _ in self.teile:
            zeige(o, an)


def holz(name, hell='#b98652', dunkel='#7d4f2b', mass=(0.12, 1.6, 1.6), rau=0.42, gross=1.0):
    s = Stoff(name, hell, rau)
    n = s.rauschen(1.2 * gross, mass=mass, stufen=5, rau=0.6)
    ring = s.k('ShaderNodeMath', operation='SINE')
    s.an(s.rechne('MULTIPLY', n, 46.0), ring.inputs[0])
    f = s.mix(s.spanne(ring.outputs[0], -1, 1), dunkel, hell)
    f = s.mix(s.spanne(s.rauschen(9 * gross, mass=(mass[0] * 0.4, mass[1] * 2, mass[2] * 2), stufen=4), 0.5, 0.72, 0, 0.6), f, dunkel)
    s.farbe(f)
    s.relief(s.rauschen(9 * gross, mass=(mass[0] * 0.4, mass[1] * 2, mass[2] * 2), stufen=4), 0.02 / gross, 0.5)
    return s


def garnrolle(name, r, h, farbe, M, rand):
    """Holzrolle mit Faden, steht aufrecht; Ursprung am Boden."""
    hz = bpy.data.materials.get('rollenholz') or holz('rollenholz', '#d9b27c', '#c0935c', (0.25, 1.6, 0.5), 0.5, 1.6).m
    t = h * 0.14
    koerper = drehkoerper(name, [(0.001, 0), (r * 0.96, 0), (r, 0.02), (r, t * 0.6), (r * 0.72, t * 1.2), (r * 0.5, t * 1.4), (r * 0.5, h - t * 1.4), (r * 0.72, h - t * 1.2), (r, h - t * 0.6), (r, h - 0.02), (r * 0.96, h), (r * 0.17, h), (r * 0.16, h - 0.1), (0.001, h - 0.1)], hz)
    s = Stoff(name + '-faden', farbe, 0.75)
    s.p.inputs['Sheen Weight'].default_value = 0.3
    s.farbe(s.mix(s.rauschen(12), tuple(np.array(lin(farbe)[:3]) * 0.75) + (1,), farbe))
    # Jeder Faden ein eigener Wulst, jede dritte Lage etwas höher.
    n = int((h - 2.9 * t) / 0.021)
    rng = np.random.default_rng(int(r * 100))
    prof = [(r * 0.5, t * 1.4)]
    for i in range(n):
        z = t * 1.45 + i * 0.021
        q = r * 0.86 + rng.uniform(-0.01, 0.01) + 0.03 * np.sin(i / n * np.pi)
        prof += [(q, z + 0.001), (q + 0.008, z + 0.006), (q + 0.008, z + 0.014), (q, z + 0.02)]
    prof.append((r * 0.5, h - t * 1.4))
    faden = drehkoerper(name + '-f', prof, s.m, 80)
    for o in (koerper, faden):
        stelle(o, M)
        rand.append(o)


def garnknaeuel(r, farbe, ort, liste, seed=1):
    s = Stoff('garn%d' % seed, farbe, 0.9)
    s.p.inputs['Sheen Weight'].default_value = 0.4
    s.farbe(s.mix(s.rauschen(8), tuple(np.array(lin(farbe)[:3]) * 0.7) + (1,), farbe))
    rng = np.random.default_rng(seed)
    k = bpy.data.curves.new('garn', 'CURVE')
    k.dimensions, k.bevel_depth, k.bevel_resolution = '3D', r * 0.052, 2
    for lage_ in range(9):
        D = drehung(rng.normal(0, 1, 3), rng.uniform(0, 6))
        for j in range(13):
            w = np.linspace(0, 2 * np.pi, 40, endpoint=False)
            h = (j - 6) * r * 0.085
            q = np.sqrt(max(0.05, 1 - (h / r) ** 2)) * r * (0.93 + 0.012 * lage_)
            p = np.c_[np.cos(w) * q, np.sin(w) * q, np.full(40, h) + np.sin(w) * r * 0.05] @ D.T
            sp = k.splines.new('NURBS')
            sp.points.add(39)
            sp.use_cyclic_u = True
            for a, b in zip(sp.points, p):
                a.co = (*b, 1)
    k.materials.append(s.m)
    o = bpy.data.objects.new('garn', k)
    bpy.context.scene.collection.objects.link(o)
    o.location = ort
    liste.append(o)
    bpy.context.view_layer.update()
    linie('faden', [(ort[0] + r * 0.7, ort[1] - r * 0.6, 0.04), (ort[0] + r * 1.3, ort[1] - r * 1.1, 0.03), (ort[0] + r * 1.1, ort[1] - r * 1.9, 0.03), (ort[0] + r * 2.0, ort[1] - r * 2.1, 0.03), (ort[0] + r * 2.5, ort[1] - r * 1.5, 0.03)], r * 0.05, s.m, liste)


def linie(name, punkte, r, stoff, liste=None):
    k = bpy.data.curves.new(name, 'CURVE')
    k.dimensions, k.bevel_depth, k.bevel_resolution = '3D', r, 3
    p = bogen(punkte, 90)
    s = k.splines.new('POLY')
    s.points.add(len(p) - 1)
    for a, b in zip(s.points, p):
        a.co = (*b, 1)
    k.materials.append(stoff)
    o = bpy.data.objects.new(name, k)
    bpy.context.scene.collection.objects.link(o)
    if liste is not None:
        liste.append(o)
    return o


def knopf(r, farbe, M, liste):
    s = Stoff('knopf', farbe, 0.25, Coat_Weight=0.4)
    s.p.inputs['Subsurface Weight'].default_value = 0.1
    s.farbe(s.mix(s.rauschen(4), farbe, tuple(np.array(lin(farbe)[:3]) * 0.6) + (1,)))
    o = drehkoerper('knopf', [(0.001, 0), (r * 0.9, 0), (r, r * 0.1), (r, r * 0.22), (r * 0.9, r * 0.3), (r * 0.72, r * 0.27), (r * 0.66, r * 0.17), (0.001, r * 0.15)], s.m, 64)
    dunkel = bpy.data.materials.get('knopfloch') or Stoff('knopfloch', '#1a120f', 0.9).m
    stelle(o, M)
    liste.append(o)
    for x, y in ((1, 1), (1, -1), (-1, 1), (-1, -1)):
        l = zylinder('loch', r * 0.1, 0.012, dunkel, ecken=20, rund=0)
        stelle(l, M @ lage((x * r * 0.2, y * r * 0.2, r * 0.157)))
        liste.append(l)


def klebeband(stoff, lang, breit, name='tape', seed=0, wellig=0.01):
    """Streifen in x/y, leicht gewellt, an den Enden gezackt abgerissen."""
    rng = np.random.default_rng(seed)
    nx, ny = 40, 9
    x, y = np.meshgrid(np.linspace(-1, 1, nx), np.linspace(-1, 1, ny), indexing='ij')
    zack = 0.05 * np.abs(((np.arange(ny) * 0.5) % 1) - 0.5) * 2
    X = x * lang / 2 + np.where(x == 1, zack, 0) + np.where(x == -1, -zack[::-1], 0)
    Z = wellig * (np.sin(x * 5 + rng.uniform(0, 6)) + 0.6 * np.sin(y * 3 + x * 9 + rng.uniform(0, 6)))
    p = np.stack([X, y * breit / 2, Z], -1).reshape(-1, 3)
    f = [(i * ny + j, (i + 1) * ny + j, (i + 1) * ny + j + 1, i * ny + j + 1) for i in range(nx - 1) for j in range(ny - 1)]
    return netz(name, p, f, stoff)


def bandstoff():
    s = Stoff('klebeband', '#e9d9ae', 0.28)
    s.p.inputs['Transmission Weight'].default_value = 0.0
    s.p.inputs['Alpha'].default_value = 0.72
    s.an(s.spanne(s.rauschen(6, stufen=3), 0.35, 0.7, 0.62, 0.85), s.p.inputs['Alpha'])
    s.relief(s.rauschen(5, mass=(1, 3, 1), stufen=3), 0.03, 0.5)
    return s.m


def schere(M, liste):
    stahl = Stoff('stahl', '#c9c9c6', 0.28, Metallic=1.0)
    stahl.relief(stahl.rauschen(30, mass=(0.1, 3, 1)), 0.004, 0.5)
    griff = Stoff('griff', '#dba63c', 0.35, Coat_Weight=0.3)
    griff.farbe(griff.mix(griff.rauschen(3), '#dba63c', '#c08a24'))
    for s in (1, -1):
        D = lage((0, 0, 0.1 + 0.035 * s), dreh(z=s * 13))
        # Klinge: lang, spitz, mit Fase.
        p = [(0.0, -0.17, 0), (0.0, 0.17, 0), (2.9, 0.02 * s, 0), (1.5, -0.19 * s, 0)]
        kl = np.array([(-0.5, -0.16), (2.0, -0.19), (2.95, 0.05), (2.2, 0.14), (-0.5, 0.17)]) * (1, s)
        pp = np.r_[np.c_[kl, np.full(5, -0.03)], np.c_[kl, np.full(5, 0.03)]]
        ff = [tuple(range(5))[::-1], tuple(range(5, 10))] + [(i, (i + 1) % 5, (i + 1) % 5 + 5, i + 5) for i in range(5)]
        if s < 0:
            ff = [x[::-1] for x in ff]
        o = netz('klinge', pp, ff, stahl.m, glatt=False)
        b = o.modifiers.new('r', 'BEVEL')
        b.width, b.segments = 0.018, 2
        stelle(o, M @ D)
        liste.append(o)
        w = np.linspace(0, 2 * np.pi, 15)
        ring = np.c_[-1.75 + np.cos(w) * 0.72, -s * 0.42 + np.sin(w) * 0.46, 0 * w]
        liste.append(linie('griff', auf(M @ D, ring), 0.13, griff.m))
        liste.append(linie('steg', auf(M @ D, [(-1.06, -s * 0.3, 0), (-0.7, -s * 0.1, 0), (-0.25, 0, 0)]), 0.14, griff.m))
    sch = zylinder('schraube', 0.13, 0.12, stahl.m, ecken=32, rund=0.03)
    stelle(sch, M @ lage((0, 0, 0.17)))
    liste.append(sch)


class Bett:
    """Die Streichholzschachtel als Gestell, am Kopfende fünf Streichhölzer, darauf eine Filzmatratze und das Wattekissen."""

    def __init__(self):
        bx, by, bz = BETTMASS
        self.fest = []
        papier = Stoff('schachtel', '#3f6b78', 0.6)
        # Papierhülle mit gedrucktem Zickzack und Stern, ohne Schrift.
        t = papier.k('ShaderNodeSeparateXYZ')
        papier.an(papier.ort(), t.inputs[0])
        z = papier.rechne('ABSOLUTE', papier.rechne('SUBTRACT', papier.rechne('FRACT', papier.rechne('MULTIPLY', t.outputs['X'], 5.5)), 0.5))
        h = papier.rechne('ADD', t.outputs['Z'], papier.rechne('MULTIPLY', z, 0.14))
        streif = papier.rechne('MULTIPLY', papier.spanne(h, 0.055, 0.06), papier.spanne(h, 0.115, 0.11))
        f = papier.mix(streif, '#3f6b78', '#efe6d2')
        f = papier.mix(papier.spanne(papier.rauschen(5, stufen=6, rau=0.7), 0.62, 0.7, 0, 0.5), f, '#d8c39a')
        papier.farbe(f)
        papier.relief(papier.rauschen(3, stufen=3), 0.03, 0.4)
        huelle = quader('huelle', (bx, by, bz), papier.m, 0.018)
        reib = Stoff('reibe', '#5a3430', 0.95)
        reib.farbe(reib.mix(reib.spanne(reib.zellen(34), 0.1, 0.4), '#7a4a42', '#3f2423'))
        reib.relief(reib.zellen(34), 0.02, 0.9)
        rs = quader('reibe', (bx - 0.05, 0.012, bz * 0.45), reib.m, 0.004)
        self.teile = [(huelle, lage((0, 0, bz / 2))), (rs, lage((0, -by / 2 - 0.004, bz * 0.36)))]
        # Die Lade schaut am Fußende ein Stück heraus.
        ladestoff = pappe('lade', '#d8bd92')
        lade = quader('lade', (0.16, by - 0.07, bz - 0.07), ladestoff.m, 0.012)
        self.teile.append((lade, lage((bx / 2 + 0.05, 0, bz / 2))))
        hz = holz('hoelzchen', '#e8cf9c', '#c9a266', (2, 2, 0.2), 0.6, 4)
        rot = Stoff('zuendkopf', '#b8402f', 0.85)
        rot.relief(rot.rauschen(40), 0.02, 0.9)
        rng = np.random.default_rng(4)
        p, fl = netz_aus_feld(lambda P: ellipsoid(P, (0, 0, 0), (0.066, 0.066, 0.1)), (-0.1,) * 3, (0.1, 0.1, 0.13), 0.013)
        for i, y in enumerate(np.linspace(-0.4, 0.4, 6)):
            hoch = 0.98 + 0.1 * np.cos((i - 2.5) / 2.5 * 1.3) + rng.uniform(-0.02, 0.02)
            D = dreh(x=rng.uniform(-2, 2), y=rng.uniform(-3, 0))
            st = quader('holz', (0.075, 0.075, hoch), hz.m, 0.008)
            ko = netz('zuendkopf', p, fl, rot.m)
            self.teile += [(st, lage((-bx / 2 - 0.045, y, hoch / 2), D)), (ko, lage((-bx / 2 - 0.045, y, 0), D) @ lage((0, 0, hoch + 0.03)))]
        quer = quader('querholz', (0.07, 0.98, 0.07), hz.m, 0.008)
        self.teile.append((quer, lage((-bx / 2 - 0.115, 0, 0.66), dreh(x=2))))
        filz = Stoff('matratze', '#e9dcc0', 0.95)
        filz.p.inputs['Sheen Weight'].default_value = 0.4
        filz.farbe(filz.mix(filz.rauschen(14, stufen=5), '#d9c8a4', '#f3ead6'))
        filz.relief(filz.rauschen(32, stufen=5), 0.02, 0.8)
        pm, fm = netz_aus_feld(lambda P: np.linalg.norm(np.maximum(np.abs(P - v(0, 0, 0)) - v(bx / 2 - 0.09, by / 2 - 0.09, 0.0), 0), axis=-1) - 0.07 + 0.008 * np.sin(P[..., 0] * 9) * np.sin(P[..., 1] * 8), (-1, -0.65, -0.12), (1, 0.65, 0.12), 0.03)
        m = netz('matratze', pm, fm, filz.m)
        fe = fasern('matratzenflaum', pm, fm, 9000, 0.035, filz.m, seed=8, dick=0.0016, kraus=1)
        self.teile += [(m, lage((0, 0, bz + 0.065))), (fe, lage((0, 0, bz + 0.065)))]
        self.oben = bz + 0.135

    def stelle(self, M):
        for o, L in self.teile:
            stelle(o, M @ L)

    def zeige(self, an):
        for o, _ in self.teile:
            zeige(o, an)


class Kissen:
    """Wattebausch in Kissenform, lässt sich eindrücken."""
    HALB = v(0.28, 0.42, 0.17)

    def __init__(self):
        a, b, c = self.HALB
        self.feld = lambda P: (np.linalg.norm(np.stack([np.abs(P[..., 0] / a) ** 1.5, np.abs(P[..., 1] / b) ** 1.5, np.abs(P[..., 2] / c)], -1), axis=-1) - 1) * 0.12
        self.p, self.f = netz_aus_feld(self.feld, (-0.36, -0.5, -0.23), (0.36, 0.5, 0.23), 0.018)
        rng = np.random.default_rng(2)
        # Watte ist klumpig.
        q = self.p
        kl = sum(np.sin(q @ rng.normal(0, 14, 3) + rng.uniform(0, 6)) for _ in range(7)) / 7
        n = eins_(q / self.HALB ** 2)
        self.p = q + n * (kl * 0.03)[:, None]
        s = Stoff('watte', '#f7f3ea', 1.0)
        s.p.inputs['Subsurface Weight'].default_value = 0.4
        s.p.inputs['Subsurface Radius'].default_value = (0.08, 0.07, 0.06)
        s.p.inputs['Subsurface Scale'].default_value = 1
        s.relief(s.rauschen(18, stufen=5, rau=0.7), 0.05, 0.9)
        self.o = netz('kissen', self.p, self.f, s.m)
        self.fl = fasern('watteflaum', self.p, self.f, 22000, 0.05, self._flaum(), seed=3, dick=0.0011, kraus=1.6)
        k = np.zeros(len(self.fl.data.points) * 3, np.float32)
        self.fl.data.attributes['position'].data.foreach_get('vector', k)
        self.fp = k.reshape(-1, 3).astype(float)
        self.wurzel = self.fp.reshape(-1, 5, 3)[:, 0]

    @staticmethod
    def _flaum():
        """Einzelne Wattefasern lassen Licht durch; als gewöhnliche Haare sähen sie aus wie graues Fell."""
        s = Stoff('wattefaser', '#ffffff')
        a, b, m, d, g = s.k('ShaderNodeBsdfDiffuse'), s.k('ShaderNodeBsdfTranslucent'), s.k('ShaderNodeMixShader', Fac=0.5), s.k('ShaderNodeBsdfTransparent'), s.k('ShaderNodeMixShader', Fac=0.45)
        a.inputs['Color'].default_value = b.inputs['Color'].default_value = (1, 0.99, 0.97, 1)
        s.an(a.outputs[0], m.inputs[1]), s.an(b.outputs[0], m.inputs[2]), s.an(m.outputs[0], g.inputs[1]), s.an(d.outputs[0], g.inputs[2]), s.an(g.outputs[0], s.aus.inputs['Surface'])
        return s.m

    def druecke(self, p, ort, tief, weit):
        """Mulde unter der Kuppe; am Rand quillt die Watte auf."""
        d = np.hypot(p[:, 0] - ort[0], p[:, 1] - ort[1])
        oben = stufe(-self.HALB[2] * 0.9, self.HALB[2] * 0.6, p[:, 2])
        mulde = np.exp(-(d / weit) ** 2 * 1.1) - 0.22 * np.exp(-((d - weit * 1.65) / (weit * 0.6)) ** 2)
        q = p.copy()
        q[:, 2] -= tief * mulde * oben
        r = eins_(np.c_[p[:, :2] - np.asarray(ort)[:2], np.zeros(len(p))])
        q += r * (tief * 0.16 * stufe(0, weit * 2, d))[:, None]
        q[:, 2] = np.maximum(q[:, 2], -self.HALB[2])
        return q

    def stelle(self, M, ort=(0, 0), tief=0.0, weit=0.2):
        setze(self.o, self.druecke(self.p, ort, tief, weit))
        self.fl.data.attributes['position'].data.foreach_set('vector', (self.fp + np.repeat(self.druecke(self.wurzel, ort, tief, weit) - self.wurzel, 5, 0)).astype(np.float32).ravel())
        self.fl.data.update_tag()
        for o in (self.o, self.fl):
            stelle(o, M)

    def zeige(self, an):
        zeige(self.o, an), zeige(self.fl, an)


def eins_(a):
    return a / np.maximum(1e-9, np.linalg.norm(a, axis=-1, keepdims=True))


def stoffmuster(art):
    """Gewebter Flicken: kariert oder gepunktet. `ruhe` trägt die flache Lage des Tuchs."""
    s = Stoff('tuch-' + art, '#ffffff', 0.92)
    s.p.inputs['Sheen Weight'].default_value = 0.25
    t = s.k('ShaderNodeSeparateXYZ')
    s.an(s.ort(), t.inputs[0])
    x, y = t.outputs['X'], t.outputs['Y']
    if art == 'karo':
        def streif(a):
            return s.spanne(s.rechne('ABSOLUTE', s.rechne('SUBTRACT', s.rechne('FRACT', s.rechne('MULTIPLY', a, 3.6)), 0.5)), 0.255, 0.245)
        u, w = streif(x), streif(y)
        f = s.mix(s.rechne('MULTIPLY', s.rechne('ADD', u, w), 0.5), '#f2e6cf', '#b93f38')
    else:
        g = 3.3
        def nah(a, v_):
            return s.rechne('SUBTRACT', s.rechne('FRACT', s.rechne('ADD', s.rechne('MULTIPLY', a, g), v_)), 0.5)
        def punkt(v_):
            a, b = nah(x, v_), nah(y, v_)
            return s.spanne(s.rechne('SQRT', s.rechne('ADD', s.rechne('MULTIPLY', a, a), s.rechne('MULTIPLY', b, b))), 0.2, 0.18)
        f = s.mix(s.rechne('MAXIMUM', punkt(0.0), punkt(0.5)), '#4b8f86', '#f4ead2')
    # Faden über Faden.
    for r_, a in (('X', 1), ('Y', 1)):
        w = s.k('ShaderNodeTexWave', wave_type='BANDS', bands_direction=r_, Scale=13, Distortion=0.6, Detail=1)
        s.an(s.ort(), w.inputs['Vector'])
        f = s.mix(s.spanne(w.outputs['Fac'], 0, 0.6, 0.28, 0), f, '#6b5a4c', 'MULTIPLY')
        s.relief(w.outputs['Fac'], 0.008, 0.6)
    s.farbe(f)
    return s.m


class Tuch:
    """Zeigt die Lagen aus stoffrechner.py."""

    def __init__(self, name, stoff, form, halb):
        n, m = form
        x, y = np.meshgrid(np.linspace(-halb[0], halb[0], n), np.linspace(-halb[1], halb[1], m), indexing='ij')
        p = np.stack([x, y, 0 * x], -1).reshape(-1, 3)
        f = [(i * m + j, (i + 1) * m + j, (i + 1) * m + j + 1, i * m + j + 1) for i in range(n - 1) for j in range(m - 1)]
        self.o = netz(name, p, f, stoff)
        d = self.o.modifiers.new('dick', 'SOLIDIFY')
        d.thickness, d.offset = 0.022, 0
        s = self.o.modifiers.new('fein', 'SUBSURF')
        s.levels = s.render_levels = 2

    def lege(self, p):
        setze(self.o, p)


class Lichterkette:
    """Kupferdraht mit kleinen Lämpchen an der Rückwand."""
    HAKEN = [(-2.75, 2.5), (-1.25, 2.78), (0.35, 2.72), (1.95, 2.55)]

    def __init__(self, band):
        self.teile = []
        kupfer = Stoff('kupfer', '#8f5a35', 0.4, Metallic=0.7)
        y = BY - 0.07
        ganz = []
        h = self.HAKEN
        for (x0, z0), (x1, z1) in zip(h, h[1:]):
            t = np.linspace(0, 1, 9)[:-1]
            ganz += [(x0 + (x1 - x0) * a, y, z0 + (z1 - z0) * a - 0.46 * 4 * a * (1 - a) * (0.92 + 0.1 * np.sin(x0 * 5))) for a in t]
        ganz = [(-3.3, y, 1.7), (-3.0, y, 2.2)] + ganz + [(h[-1][0], y, h[-1][1]), (2.25, y, 2.3), (2.5, y, 1.8), (2.42, y, 1.2)]
        self.weg = bogen(ganz, 160)
        self.draht = linie('draht', self.weg, 0.014, kupfer.m, self.teile)
        self.glas = Stoff('laempchen', '#ffdf9e', 0.15, Coat_Weight=1.0)
        self.glas.p.inputs['Emission Color'].default_value = lin('#ffb04f')
        sockel = Stoff('sockel', '#3f5b46', 0.5)
        p, f = netz_aus_feld(lambda P: weich(ellipsoid(P, (0, 0, -0.1), (0.047, 0.047, 0.075)), kapsel(P, (0, 0, -0.16), (0, 0, -0.185), 0.016, 0.006), 0.02), (-0.06, -0.06, -0.2), (0.06, 0.06, 0.0), 0.011)
        self.lampen = []
        for i in np.linspace(22, 138, 13).astype(int):
            a = self.weg[i]
            self.lampen.append(a + (0, -0.05, -0.1))
            D = dreh(x=-8 + 9 * np.sin(i), y=12 * np.sin(i * 1.7))
            o = netz('laempchen', p, f, self.glas.m, verfeinern=1)
            stelle(o, lage(a, D))
            s = zylinder('sockel', 0.032, 0.06, sockel.m, ecken=20, rund=0.006)
            stelle(s, lage(a, D) @ lage((0, 0, -0.025)))
            self.teile += [o, s]
        self.baender = []
        for i, (x, z) in enumerate(h):
            b = klebeband(band, 0.62, 0.26, seed=i, wellig=0.008)
            M = lage((x, y - 0.035, z), dreh(x=90) @ dreh(z=(14, -9, 11, -16)[i]))
            stelle(b, M)
            self.baender.append((b, M))
            self.teile.append(b)
        self.lichter = []
        for a in self.lampen[::2]:
            l = bpy.data.lights.new('lampe', 'POINT')
            l.color, l.shadow_soft_size = (1, 0.6, 0.26), 0.08
            o = bpy.data.objects.new('lampe', l)
            o.location = a + (0, -0.12, 0)
            bpy.context.scene.collection.objects.link(o)
            self.lichter.append(o)

    def leuchte(self, w, kraft=1.0):
        self.glas.p.inputs['Emission Strength'].default_value = 0.02 + w * 9
        for o in self.lichter:
            o.data.energy = 3.2 * w * kraft
            zeige(o, w > 0.01)

    def zeige(self, an):
        for o in self.teile:
            zeige(o, an)
        for o in self.lichter:
            zeige(o, an)


class Zimmer:
    """Was sonst noch liebevoll im Karton steht: Filzteppich, Knopftisch, Papierbild, Wimpel."""

    def __init__(self, band):
        self.teile = t = []
        filz = Stoff('teppich', '#a9cf8f', 1.0)
        filz.p.inputs['Sheen Weight'].default_value = 0.5
        r = filz.k('ShaderNodeVectorMath', operation='LENGTH')
        filz.an(filz.ort(), r.inputs[0])
        filz.farbe(filz.mix(filz.spanne(filz.rechne('ABSOLUTE', filz.rechne('SUBTRACT', r.outputs['Value'], 0.92)), 0.075, 0.065), filz.mix(filz.rauschen(16, stufen=5), '#7fae7a', '#a6cd94'), '#efe6d2'))
        filz.relief(filz.rauschen(30, stufen=5), 0.03, 0.8)
        o = drehkoerper('teppich', [(0.001, 0), (1.2, 0), (1.215, 0.02), (1.2, 0.045), (0.001, 0.05)], filz.m, 90)
        p = np.zeros(len(o.data.vertices) * 3, np.float32)
        o.data.vertices.foreach_get('co', p)
        fl = fasern('teppichflaum', p.reshape(-1, 3), [list(q.vertices) for q in o.data.polygons], 14000, 0.05, filz.m, seed=11, dick=0.002, kraus=1)
        for x in (o, fl):
            stelle(x, lage((0.5, 0.0, BODEN)))
            t.append(x)
        # Nachttisch: Fingerhutgroße Rolle mit Knopfplatte.
        garnrolle('nachttisch', 0.2, 0.42, '#c2604f', lage((-2.2, 2.3, BODEN)), t)
        knopf(0.32, '#dba63c', lage((-2.2, 2.3, BODEN + 0.42)), t)
        papier = Stoff('bildpapier', '#f6efdc', 0.9)
        papier.farbe(papier.mix(papier.rauschen(20, stufen=4), '#efe4c8', '#fbf6ea'))
        papier.relief(papier.rauschen(6), 0.02, 0.4)
        kreide = {f: self._kreide(f) for f in ('#c2604f', '#dba63c', '#5f97a8', '#7a3358')}
        # Ein Wachsmalbild: großes lila Wesen, kleiner Mensch, Sonne.
        B = lage((2.35, BY - 0.03, 1.15), dreh(x=90) @ dreh(z=-5))
        bl = netz('bild', [(-0.62, -0.5, 0), (0.62, -0.5, 0.02), (0.6, 0.5, 0), (-0.6, 0.5, 0.03)], [(0, 1, 2, 3)], papier.m)
        stelle(bl, B)
        t.append(bl)
        w = np.linspace(0, 2 * np.pi, 20)
        def z(f, p, r=0.016):
            p = np.asarray(p, float)
            t.append(linie('kreide', auf(B, np.c_[p, np.full(len(p), 0.03)]), r, kreide[f]))
        z('#7a3358', np.c_[-0.15 + 0.24 * np.cos(w), 0.12 + 0.19 * np.sin(w)])
        z('#7a3358', [(-0.28, -0.08), (-0.34, -0.25), (-0.33, -0.42)]), z('#7a3358', [(-0.03, -0.08), (0.02, -0.25), (0.02, -0.42)])
        z('#7a3358', [(-0.24, 0.29), (-0.28, 0.38), (-0.36, 0.42)]), z('#7a3358', [(-0.06, 0.29), (-0.02, 0.38), (0.06, 0.42)])
        for x in (-0.22, -0.08):
            z('#5f97a8', np.c_[x + 0.025 * np.cos(w), 0.15 + 0.03 * np.sin(w)])
        z('#c2604f', [(-0.23, 0.04), (-0.15, 0.0), (-0.07, 0.04)])
        z('#c2604f', np.c_[0.3 + 0.06 * np.cos(w), -0.17 + 0.07 * np.sin(w)]), z('#5f97a8', [(0.3, -0.25), (0.3, -0.34), (0.27, -0.44)]), z('#5f97a8', [(0.02, -0.28), (0.16, -0.25), (0.3, -0.29), (0.4, -0.33)])
        z('#dba63c', np.c_[0.42 + 0.08 * np.cos(w), 0.34 + 0.08 * np.sin(w)])
        for i, (x, y) in enumerate(((-0.52, 0.44), (0.54, 0.43))):
            b = klebeband(band, 0.36, 0.17, seed=20 + i)
            stelle(b, B @ lage((x, y, 0.045), dreh(z=(40, -42)[i])))
            t.append(b)

    @staticmethod
    def _kreide(f):
        s = Stoff('kreide', f, 0.7)
        s.relief(s.rauschen(50, stufen=3), 0.02, 1)
        return s.m

    def zeige(self, an):
        for o in self.teile:
            zeige(o, an)


class Tisch:
    """Werkbank mit Bastelkram, dahinter ein unscharfes Zimmer."""

    def __init__(self, band):
        self.platte, self.kram, self.ferne = [], [], []
        h = holz('tischholz', '#a06c3e', '#7c4f2c', (0.07, 1.5, 1), 0.45, 1.7)
        for i in range(9):
            b = quader('bohle', (60, 3.6, 0.9), h.m, 0.035, (0, (i - 2.6) * 3.62, -0.45))
            merke_lage(b, (i * 7.3, i * 11.1, 0))
            self.platte.append(b)
        k = self.kram
        # Auf dieser Rolle sitzt der Mensch.
        self.sitz = v(-1.75, -7.5, 0)
        garnrolle('sitzrolle', 0.46, 0.8, '#c2604f', lage(self.sitz), k)
        garnrolle('rolle2', 0.42, 0.95, '#5f97a8', lage((-5.6, -4.0, 0)), k)
        garnrolle('rolle3', 0.38, 0.8, '#a9cf8f', lage((1.6, -6.9, 0.38), dreh(z=35) @ dreh(x=90)), k)
        garnknaeuel(1.05, '#c9747d', (5.9, -2.4, 1.0), k, 3)
        garnknaeuel(0.8, '#dba63c', (6.6, -4.6, 0.77), k, 5)
        schere(lage((2.9, -5.6, 0.02), dreh(z=205)), k)
        knopf(0.34, '#5f97a8', lage((-0.55, -8.3, 0.0), dreh(z=20)), k)
        knopf(0.26, '#dba63c', lage((-0.35, -7.0, 0.0), dreh(z=50)), k)
        knopf(0.3, '#fbf7ec', lage((0.7, -7.7, 0.0), dreh(z=70)), k)
        knopf(0.24, '#7a3358', lage((-0.18, -8.42, 0.09), dreh(y=-17)), k)
        # Klebebandrolle, flach.
        bs = Stoff('bandrolle', '#d9bd84', 0.3, Coat_Weight=0.5)
        bs.relief(bs.rauschen(60, mass=(0.02, 0.02, 1)), 0.01, 0.6)
        kern = pappe('kern', '#c9a273')
        k.append(drehkoerper('bandrolle', [(0.74, 0), (1.08, 0), (1.1, 0.02), (1.1, 0.5), (1.08, 0.52), (0.74, 0.52), (0.74, 0)], bs.m, 96, ort=(-4.2, -6.1, 0)))
        k.append(drehkoerper('kern', [(0.66, -0.0), (0.74, 0), (0.74, 0.53), (0.66, 0.53), (0.66, 0)], kern.m, 96, ort=(-4.2, -6.1, 0)))
        # Papierschnipsel und ein Stift.
        rng = np.random.default_rng(9)
        for i in range(9):
            s = Stoff('schnipsel', ('#efe6d2', '#c2604f', '#a9cf8f', '#dcb684')[i % 4], 0.9)
            g = rng.uniform(0.12, 0.3)
            o = netz('schnipsel', [(-g, -g * 0.6, 0), (g, -g * 0.5, 0.01), (g * 0.5, g * 0.8, 0.05)], [(0, 1, 2)], s.m)
            d = o.modifiers.new('d', 'SOLIDIFY')
            d.thickness = 0.012
            stelle(o, lage((rng.uniform(-4.5, 4.5), rng.uniform(-7.5, -4.2), 0.012), dreh(z=rng.uniform(0, 360))))
            k.append(o)
        stift = Stoff('stift', '#5f97a8', 0.35)
        o = zylinder('stift', 0.15, 5.0, stift.m, ecken=6, rund=0.02)
        stelle(o, lage((-6.6, -0.8, 0.15), dreh(z=12) @ dreh(x=90)))
        k.append(o)
        # Ferne: Wand, Regal, Gläser. Alles nur Farbe in der Unschärfe.
        wand = Stoff('wand', '#3c4f57', 0.95)
        wand.farbe(wand.mix(wand.rauschen(0.12), '#33454d', '#4d6269'))
        self.ferne.append(quader('wand', (120, 1, 70), wand.m, 0, (0, 34, 20)))
        merke_neu(self.ferne[-1])
        # Seiten und Decke des Zimmers: nur für die Kamera, das weiche Umgebungslicht geht hindurch.
        for g, o in (((1, 90, 80), (-36, 0, 20)), ((1, 90, 80), (38, 0, 20)), ((120, 90, 1), (0, 0, 48))):
            w = quader('zimmerwand', g, wand.m, 0, o)
            w.visible_shadow = w.visible_diffuse = w.visible_glossy = False
            self.ferne.append(w)
        brett = holz('regal', '#8a5a34', '#5d3a20', (0.1, 1, 1), 0.6, 0.3)
        for z in (9.5, 20):
            self.ferne.append(quader('regal', (60, 5, 0.9), brett.m, 0.05, (0, 30.5, z)))
        for i in range(16):
            x = -24 + i * 3.3 + rng.uniform(-0.6, 0.6)
            f = ('#c2604f', '#dba63c', '#a9cf8f', '#5f97a8', '#efe6d2', '#7a3358')[i % 6]
            s = Stoff('glas', f, 0.3, Coat_Weight=0.5)
            z = (9.95, 20.45)[i % 2]
            g = rng.uniform(1.1, 1.6)
            self.ferne.append(zylinder('glas', g, rng.uniform(2.5, 4.5), s.m, ecken=40, rund=0.2, ort=(x, 29.5, z + 1.6)))
        gl = Stoff('ferne-lampe', '#ffcf8a', 0.5, Emission_Color=lin('#ffb35c'), Emission_Strength=9)
        for z in (11, 21):
            self.ferne.append(quader('regal', (5, 40, 0.9), brett.m, 0.05, (-33, 4, z)))
            for i in range(8):
                f = ('#dba63c', '#5f97a8', '#c2604f', '#efe6d2', '#a9cf8f')[(i + z) % 5]
                self.ferne.append(zylinder('glas', rng.uniform(1.1, 1.6), rng.uniform(2.5, 4.5), Stoff('glas', f, 0.3).m, ecken=40, rund=0.2, ort=(-32, -12 + i * 4.3, z + 2)))
        for y, z in ((-8, 19), (-3, 18.2), (2, 19.2), (7, 18), (12, 19)):
            q, f = netz_aus_feld(lambda P: kugel(P, (0, 0, 0), 0.38), (-0.5,) * 3, (0.5,) * 3, 0.14)
            o = netz('ferne-lampe', q, f, gl.m)
            stelle(o, lage((-29, y, z)))
            self.ferne.append(o)
        for x, z in ((-13, 16), (-9.5, 17.2), (-6, 16.6), (-2, 17.6), (2.5, 16.8), (7, 17.4), (11, 16.2), (15, 17.4)):
            q, f = netz_aus_feld(lambda P: kugel(P, (0, 0, 0), 0.38), (-0.5,) * 3, (0.5,) * 3, 0.14)
            o = netz('ferne-lampe', q, f, gl.m)
            stelle(o, lage((x, 27, z)))
            self.ferne.append(o)
        self.gl = gl

    def zeige(self, kram=True, ferne=True):
        for o in self.kram:
            zeige(o, kram)
        for o in self.ferne:
            zeige(o, ferne)


def merke_lage(o, d):
    p = np.zeros(len(o.data.vertices) * 3, np.float32)
    o.data.vertices.foreach_get('co', p)
    o.data.attributes['ruhe'].data.foreach_set('vector', (p.reshape(-1, 3) + np.asarray(d)).astype(np.float32).ravel())
