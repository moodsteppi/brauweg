"""Werkzeugkasten: Lagen, weiche Formen (Abstandsfelder), Schläuche und Werkstoffe für Blender.

Eine Einheit ist ein Mensch hoch. z zeigt nach oben, die Kamera schaut meist nach +y.
"""
import math
import numpy as np
import bpy

bpy.utils.expose_bundled_modules()
import openvdb  # noqa: E402  kommt mit bpy

R = math.radians


def v(*a):
    return np.array(a, float)


def eins(a):
    a = np.asarray(a, float)
    return a / max(1e-9, np.linalg.norm(a))


def mische(a, b, t):
    return a + (b - a) * t


def stufe(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def kurve(t, punkte):
    """Werte über die Zeit: [(zeit, wert), …], dazwischen weich an- und abgebremst."""
    if t <= punkte[0][0]:
        return np.asarray(punkte[0][1], float)
    for (t0, a), (t1, b) in zip(punkte, punkte[1:]):
        if t <= t1:
            return mische(np.asarray(a, float), np.asarray(b, float), stufe(t0, t1, t))
    return np.asarray(punkte[-1][1], float)


def drehung(achse, w):
    x, y, z = eins(achse)
    c, s = math.cos(w), math.sin(w)
    C = 1 - c
    return np.array([[c + x * x * C, x * y * C - z * s, x * z * C + y * s], [y * x * C + z * s, c + y * y * C, y * z * C - x * s], [z * x * C - y * s, z * y * C + x * s, c + z * z * C]])


def dreh(x=0, y=0, z=0):
    """Grad; erst x, dann y, dann z."""
    return drehung((0, 0, 1), R(z)) @ drehung((0, 1, 0), R(y)) @ drehung((1, 0, 0), R(x))


def lage(ort=(0, 0, 0), D=None, mass=1):
    m = np.eye(4)
    m[:3, :3] = (np.eye(3) if D is None else D) * mass
    m[:3, 3] = ort
    return m


def auf(M, p):
    p = np.asarray(p, float)
    return p @ M[:3, :3].T + M[:3, 3]


# ---------------------------------------------------------------- Abstandsfelder

def weich(a, b, k):
    """Vereinigung mit weicher Kehle, wie zusammengestrichene Knete."""
    h = np.clip(0.5 + 0.5 * (b - a) / k, 0, 1)
    return b + (a - b) * h - k * h * (1 - h)


def kugel(P, m, r):
    return np.linalg.norm(P - np.asarray(m), axis=-1) - r


def ellipsoid(P, m, r, D=None):
    q = P - np.asarray(m, float)
    if D is not None:
        q = q @ D
    r = np.asarray(r, float)
    k0 = np.linalg.norm(q / r, axis=-1)
    k1 = np.linalg.norm(q / (r * r), axis=-1)
    return k0 * (k0 - 1) / np.maximum(k1, 1e-6)


def kapsel(P, a, b, ra, rb):
    a, b = np.asarray(a, float), np.asarray(b, float)
    d = b - a
    t = np.clip((P - a) @ d / max(1e-9, d @ d), 0, 1)
    return np.linalg.norm(P - a - t[..., None] * d, axis=-1) - (ra + (rb - ra) * t)


def netz_aus_feld(feld, unten, oben, schritt):
    """Abstandsfeld → (Punkte, Vierecke)."""
    unten, oben = np.asarray(unten, float), np.asarray(oben, float)
    n = np.ceil((oben - unten) / schritt).astype(int) + 1
    g = np.stack(np.meshgrid(*[unten[i] + np.arange(n[i]) * schritt for i in range(3)], indexing='ij'), -1)
    d = np.concatenate([feld(s) for s in np.array_split(g, max(1, n[0] // 24))], 0).astype(np.float32)
    gr = openvdb.FloatGrid(float(schritt * 4))
    gr.copyFromArray(np.clip(d, -schritt * 4, schritt * 4))
    p, q = gr.convertToQuads(isovalue=0.0)
    return p.astype(float) * schritt + unten, q[:, ::-1].astype(int)


# ---------------------------------------------------------------- Netze in Blender

def netz(name, punkte, flaechen, stoff=None, glatt=True, verfeinern=0):
    m = bpy.data.meshes.new(name)
    m.from_pydata(np.asarray(punkte, float).tolist(), [], [list(map(int, f)) for f in flaechen])
    m.update()
    if glatt:
        m.polygons.foreach_set('use_smooth', np.ones(len(m.polygons), bool))
    o = bpy.data.objects.new(name, m)
    bpy.context.scene.collection.objects.link(o)
    if stoff is not None:
        m.materials.append(stoff)
    merke(o, 'ruhe', punkte)
    if verfeinern:
        s = o.modifiers.new('fein', 'SUBSURF')
        s.levels = s.render_levels = verfeinern
    return o


def merke(o, name, werte):
    w = np.asarray(werte, np.float32)
    if w.ndim == 1:
        a = o.data.attributes.new(name, 'FLOAT', 'POINT')
        a.data.foreach_set('value', w)
    else:
        a = o.data.attributes.new(name, 'FLOAT_VECTOR', 'POINT')
        a.data.foreach_set('vector', w.ravel())


def setze(o, punkte):
    o.data.vertices.foreach_set('co', np.asarray(punkte, np.float32).ravel())
    o.data.update()


def stelle(o, M):
    from mathutils import Matrix
    o.matrix_world = Matrix(np.asarray(M).tolist())


def zeige(o, an):
    o.hide_render = not an


def quader(name, groesse, stoff, rund=0.02, ort=(0, 0, 0), stufen=2):
    x, y, z = np.asarray(groesse, float) / 2
    p = [(-x, -y, -z), (x, -y, -z), (x, y, -z), (-x, y, -z), (-x, -y, z), (x, -y, z), (x, y, z), (-x, y, z)]
    o = netz(name, p, [(3, 2, 1, 0), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)], stoff, glatt=True)
    o.location = ort
    if rund:
        b = o.modifiers.new('rund', 'BEVEL')
        b.width, b.segments, b.harden_normals = rund, stufen, False
        w = o.modifiers.new('wn', 'WEIGHTED_NORMAL')
        w.keep_sharp = True
    return o


def zylinder(name, r, h, stoff, r2=None, ecken=64, rund=0.02, ort=(0, 0, 0), D=None):
    r2 = r if r2 is None else r2
    a = np.linspace(0, 2 * np.pi, ecken, endpoint=False)
    ring = np.c_[np.cos(a), np.sin(a)]
    p = np.r_[np.c_[ring * r, np.full(ecken, -h / 2)], np.c_[ring * r2, np.full(ecken, h / 2)]]
    f = [(i, (i + 1) % ecken, (i + 1) % ecken + ecken, i + ecken) for i in range(ecken)] + [tuple(range(ecken))[::-1], tuple(range(ecken, 2 * ecken))]
    o = netz(name, p, f, stoff)
    if rund:
        b = o.modifiers.new('rund', 'BEVEL')
        b.width, b.segments, b.limit_method = rund, 3, 'ANGLE'
    w = o.modifiers.new('wn', 'WEIGHTED_NORMAL')
    w.keep_sharp = True
    stelle(o, lage(ort, D))
    return o


def drehkoerper(name, profil, stoff, ecken=72, D=None, ort=(0, 0, 0)):
    """profil: [(r, z), …], geschlossen, wenn erster = letzter Punkt."""
    pr = np.asarray(profil, float)
    zu = np.allclose(pr[0], pr[-1])
    pr = pr[:-1] if zu else pr
    n = len(pr)
    a = np.linspace(0, 2 * np.pi, ecken, endpoint=False)
    p = np.concatenate([np.c_[np.cos(w) * pr[:, 0], np.sin(w) * pr[:, 0], pr[:, 1]] for w in a])
    f = []
    for i in range(ecken):
        j = (i + 1) % ecken
        for k in range(n if zu else n - 1):
            l = (k + 1) % n
            f.append((i * n + k, j * n + k, j * n + l, i * n + l))
    o = netz(name, p, f, stoff)
    stelle(o, lage(ort, D))
    return o


def bogen(punkte, n):
    """Weiche Linie durch alle Punkte (Catmull-Rom), n Stützstellen in gleichem Abstand."""
    p = np.asarray(punkte, float)
    e = np.vstack([2 * p[0] - p[1], p, 2 * p[-1] - p[-2]])
    aus = []
    for i in range(1, len(e) - 2):
        t = np.linspace(0, 1, 16, endpoint=False)[:, None]
        a, b, c, d = e[i - 1], e[i], e[i + 1], e[i + 2]
        aus.append(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t ** 2 + (3 * b - a - 3 * c + d) * t ** 3))
    q = np.vstack([*aus, p[-1:]])
    s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(q, axis=0), axis=1))]
    z = np.linspace(0, s[-1], n)
    return np.stack([np.interp(z, s, q[:, k]) for k in range(3)], 1)


def rahmen(linie, seite=(1, 0, 0)):
    """Je Stützstelle zwei Querrichtungen, ohne Verdrehen mitgeführt."""
    t = np.gradient(linie, axis=0)
    t /= np.maximum(1e-9, np.linalg.norm(t, axis=1))[:, None]
    u = np.zeros_like(t)
    s = np.asarray(seite, float)
    for i in range(len(t)):
        s = s - t[i] * (s @ t[i])
        if np.linalg.norm(s) < 1e-6:
            s = np.cross(t[i], (0.3, 0.5, 0.8))
        s = eins(s)
        u[i] = s
    return t, u, np.cross(t, u)


class Schlauch:
    """Ein Rohr mit runden Enden, das sich je Bild neu legen lässt. radius(t) und oval (quer, tief)."""

    def __init__(self, name, stoff, radius, ringe=28, ecken=20, oval=(1, 1), kappe=(True, True), seite=(1, 0, 0), teile=1):
        self.n, self.e, self.radius, self.oval, self.kappe, self.seite = ringe, ecken, radius, oval, kappe, seite
        k = 5
        self.k = k
        ganz = ringe + 2 * k
        f = [(i * ecken + j, i * ecken + (j + 1) % ecken, (i + 1) * ecken + (j + 1) % ecken, (i + 1) * ecken + j) for i in range(ganz - 1) for j in range(ecken)]
        f += [tuple(range(ecken))[::-1], tuple(range((ganz - 1) * ecken, ganz * ecken))]
        linie = np.c_[np.zeros(4), np.zeros(4), np.linspace(0, 1, 4)]
        self.o = netz(name, self.punkte(linie), f, stoff)
        self.neu = True
        self.uv = None

    def punkte(self, linie):
        L = bogen(linie, self.n) if len(linie) != self.n else np.asarray(linie, float)
        t, u, w = rahmen(L, self.seite)
        s = np.linspace(0, 1, self.n)
        r = np.array([self.radius(x) for x in s])
        k = self.k
        a = np.linspace(np.pi / 2 * 0.97, 0, k, endpoint=False)
        L2 = np.vstack([L[0] - t[0] * (np.sin(a) * r[0] * self.kappe[0])[:, None], L, L[-1] + t[-1] * (np.sin(a[::-1]) * r[-1] * self.kappe[1])[:, None]])
        r2 = np.r_[np.cos(a) * r[0], r, np.cos(a[::-1]) * r[-1]]
        u2, w2 = np.vstack([np.repeat(u[:1], k, 0), u, np.repeat(u[-1:], k, 0)]), np.vstack([np.repeat(w[:1], k, 0), w, np.repeat(w[-1:], k, 0)])
        b = np.linspace(0, 2 * np.pi, self.e, endpoint=False)
        c, d = np.cos(b) * self.oval[0], np.sin(b) * self.oval[1]
        return (L2[:, None] + r2[:, None, None] * (u2[:, None] * c[None, :, None] + w2[:, None] * d[None, :, None])).reshape(-1, 3)

    def lege(self, linie, M=None):
        p = self.punkte(np.asarray(linie, float))
        if M is not None:
            p = auf(M, p)
        setze(self.o, p)
        if self.neu:
            # Körnung und Muster hängen an der ersten Lage, sonst schwämmen sie über die Haut.
            self.o.data.attributes['ruhe'].data.foreach_set('vector', p.astype(np.float32).ravel())
            self.neu = False
        return p


# ---------------------------------------------------------------- Werkstoffe

def lin(h):
    """#rrggbb → lineares RGBA."""
    if not isinstance(h, str):
        return tuple(h) if len(h) == 4 else (*h, 1)
    c = np.array([int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)])
    c = np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)
    return (*c, 1)


class Stoff:
    """Kurzschrift für Knotenbäume. Jede Körnung hat einen Takt (`W`), der je Bild ein Haar weiterrückt: das Leben der Stop-Motion."""
    takte = []
    alle = []

    @staticmethod
    def vereinfachen(spiegel=False):
        """Nur was die Kamera unmittelbar sieht, bekommt Poren und Fäden. Für Licht, das von dort weiterspringt, genügt die Grundfarbe: Das rechnet mehr als doppelt so schnell."""
        for s in Stoff.alle:
            an = s.aus.inputs['Surface'].links
            if not an or an[0].from_node != s.p or s.p.inputs['Alpha'].links or s.p.inputs['Alpha'].default_value < 1:
                continue
            d = s.k('ShaderNodeBsdfDiffuse')
            d.inputs['Color'].default_value = lin(s.grund)
            m = s.k('ShaderNodeMixShader')
            weg = s.k('ShaderNodeLightPath').outputs
            # Mit `spiegel` bleibt auch im Chrom alles ausführlich; nur das gestreute Licht rechnet einfach.
            s.an(s.rechne('SUBTRACT', 1.0, weg['Is Diffuse Ray']) if spiegel else weg['Is Camera Ray'], m.inputs[0])
            if s.leuchtet:
                continue
            s.an(d.outputs[0], m.inputs[1]), s.an(s.p.outputs[0], m.inputs[2]), s.an(m.outputs[0], s.aus.inputs['Surface'])

    def __init__(self, name, farbe='#ffffff', rau=0.6, **werte):
        Stoff.alle.append(self)
        self.grund, self.leuchtet = farbe, 'Emission_Strength' in werte
        self.m = bpy.data.materials.new(name)
        self.m.use_nodes = True
        self.b = self.m.node_tree
        self.p = self.b.nodes['Principled BSDF']
        self.aus = self.b.nodes['Material Output']
        self.p.inputs['Base Color'].default_value = lin(farbe)
        self.p.inputs['Roughness'].default_value = rau
        for k, w in werte.items():
            self.p.inputs[k.replace('_', ' ')].default_value = w
        self.hoehe = None

    def k(self, art, **w):
        n = self.b.nodes.new(art)
        for k, x in w.items():
            if hasattr(n, k) and not k[0].isupper():
                setattr(n, k, x)
            else:
                n.inputs[k.replace('_', ' ')].default_value = x
        return n

    def an(self, a, b):
        self.b.links.new(a, b)

    def ort(self, name='ruhe', mass=(1, 1, 1)):
        a = self.k('ShaderNodeAttribute', attribute_name=name)
        if mass == (1, 1, 1):
            return a.outputs['Vector']
        m = self.k('ShaderNodeVectorMath', operation='MULTIPLY')
        self.an(a.outputs['Vector'], m.inputs[0])
        m.inputs[1].default_value = mass
        return m.outputs[0]

    def wert(self, name):
        return self.k('ShaderNodeAttribute', attribute_name=name).outputs['Fac']

    def rauschen(self, gross, mass=(1, 1, 1), stufen=3, rau=0.55, lebt=0.0, wo=None):
        n = self.k('ShaderNodeTexNoise', noise_dimensions='4D' if lebt else '3D', Scale=gross, Detail=stufen, Roughness=rau)
        self.an(wo if wo is not None else self.ort(mass=mass), n.inputs['Vector'])
        if lebt:
            Stoff.takte.append((n.inputs['W'], lebt))
        return n.outputs['Fac']

    def zellen(self, gross, mass=(1, 1, 1), art='F1'):
        n = self.k('ShaderNodeTexVoronoi', feature=art, Scale=gross)
        self.an(self.ort(mass=mass), n.inputs['Vector'])
        return n.outputs['Distance']

    def rechne(self, art, a, b=None, c=None, klemme=False):
        n = self.k('ShaderNodeMath', operation=art, use_clamp=klemme)
        for i, x in enumerate((a, b, c)):
            if x is None:
                continue
            if isinstance(x, (int, float)):
                n.inputs[i].default_value = x
            else:
                self.an(x, n.inputs[i])
        return n.outputs[0]

    def spanne(self, x, a, b, c=0.0, d=1.0):
        n = self.k('ShaderNodeMapRange', interpolation_type='SMOOTHSTEP')
        self.an(x, n.inputs['Value'])
        for i, w in zip(('From Min', 'From Max', 'To Min', 'To Max'), (a, b, c, d)):
            n.inputs[i].default_value = w
        return n.outputs['Result']

    def mix(self, f, a, b, art='MIX'):
        n = self.k('ShaderNodeMix', data_type='RGBA', blend_type=art)
        for s, x in ((n.inputs[0], f), (n.inputs[6], a), (n.inputs[7], b)):
            if isinstance(x, (str, tuple)):
                s.default_value = lin(x)
            elif isinstance(x, (int, float)):
                s.default_value = x
            else:
                self.an(x, s)
        return n.outputs[2]

    def farbe(self, x):
        self.an(x, self.p.inputs['Base Color'])
        return self

    def rau(self, x):
        self.an(x, self.p.inputs['Roughness'])
        return self

    def relief(self, x, tiefe, stark=1.0):
        """Höhe in Einheiten; mehrere Aufrufe stapeln sich."""
        n = self.k('ShaderNodeBump', Strength=stark, Distance=tiefe)
        self.an(x, n.inputs['Height'])
        if self.hoehe is not None:
            self.an(self.hoehe, n.inputs['Normal'])
        self.hoehe = n.outputs['Normal']
        self.an(self.hoehe, self.p.inputs['Normal'])
        return self


def knete(name, farbe, koern=1.0, glanz=0.55, durch=0.12, fleck=0.1):
    """Modelliermasse: feine Poren, flache Fingerabdrücke, etwas Durchscheinen."""
    s = Stoff(name, farbe, glanz)
    s.p.inputs['Subsurface Weight'].default_value = durch
    s.p.inputs['Subsurface Radius'].default_value = (0.06, 0.03, 0.02)
    s.p.inputs['Subsurface Scale'].default_value = 1
    c = np.array(lin(farbe))
    dunkel = tuple(np.clip(c[:3] * (1 - fleck * 2.2), 0, 1)) + (1,)
    hell = tuple(np.clip(c[:3] * (1 + fleck), 0, 1)) + (1,)
    s.farbe(s.mix(s.spanne(s.rauschen(7 * koern, lebt=0.05), 0.3, 0.7), dunkel, hell))
    s.relief(s.rauschen(9 * koern, stufen=2, lebt=0.06), 0.022 / koern, 0.6)
    s.relief(s.rauschen(70 * koern, stufen=2), 0.003 / koern, 0.6)
    return s
