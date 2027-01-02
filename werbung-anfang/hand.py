"""Die Hand des Alien: drei lange dünne Finger mit hellen Kuppen an einem runden Teller, wie im Spiel (modelle/alien/arm.ts), als Silikonpuppe mit Knochen.

Handmaße: Das Handgelenk liegt im Ursprung, die Finger zeigen nach +y, der Handrücken nach +z, der Daumen nach +x.
"""
import numpy as np
from grund import *

FINGER = {
    'daumen': dict(wurzel=(0.72, 0.95, -0.08), grund=-50, glieder=(1.02, 0.92, 0.7), r=(0.34, 0.29, 0.27, 0.31)),
    'zeige': dict(wurzel=(0.5, 1.95, 0.02), grund=-9, glieder=(1.3, 1.08, 0.86), r=(0.33, 0.28, 0.255, 0.3)),
    'ring': dict(wurzel=(-0.52, 1.85, 0.0), grund=13, glieder=(1.24, 1.04, 0.84), r=(0.33, 0.28, 0.255, 0.3)),
}
# Entspannt, leicht gekrümmt: Spreizung und drei Beugungen in Grad.
LOCKER = {'daumen': (0, 14, 16, 12), 'zeige': (0, 16, 22, 16), 'ring': (0, 20, 26, 18)}
KUPPENTIEFE = 0.27


def hautstoff():
    s = Stoff('alienhaut', '#6a3468', 0.5)
    p = s.p.inputs
    p['Subsurface Weight'].default_value = 0.35
    p['Subsurface Radius'].default_value = (0.16, 0.05, 0.08)
    p['Subsurface Scale'].default_value = 1
    p['Coat Weight'].default_value = 0.06
    p['Coat Roughness'].default_value = 0.35
    fleck = s.mix(s.spanne(s.rauschen(2.2, lebt=0.02), 0.3, 0.72), '#552653', '#7b4080')
    fleck = s.mix(s.spanne(s.rauschen(13, stufen=4), 0.5, 0.75, 0, 0.45), fleck, '#451d44')
    k = s.rechne('ADD', s.wert('kuppe'), s.rechne('MULTIPLY', s.rechne('SUBTRACT', s.rauschen(5), 0.5), 0.5))
    s.farbe(s.mix(s.spanne(k, 0.0, 1.05), fleck, '#b07fa9'))
    s.rau(s.spanne(s.rauschen(11, stufen=3), 0.25, 0.75, 0.38, 0.62))
    s.relief(s.rauschen(3.2, stufen=2, lebt=0.04), 0.045, 0.5)
    # Querfalten über den Gelenken, dazu Poren.
    welle = s.k('ShaderNodeMath', operation='SINE')
    s.an(s.rechne('ADD', s.rechne('MULTIPLY', s.wert('laengs'), 75.0), s.rechne('MULTIPLY', s.rauschen(3.5), 7.0)), welle.inputs[0])
    # Die zweiten Zahlen stellt die Szene je Bild (Hand.falten): In den Nahaufnahmen ist die Haut glatter.
    falte = s.rechne('MULTIPLY', s.rechne('MULTIPLY', welle.outputs[0], s.wert('gelenk')), 1.0)
    s.relief(falte, 0.016, 0.85)
    # Rillen auf den Kuppen, wie ein Fingerabdruck in Silikon.
    r = s.k('ShaderNodeTexWave', wave_type='RINGS', rings_direction='SPHERICAL', Scale=6.5, Distortion=5.0, Detail=1.5, Detail_Scale=0.8)
    s.an(s.ort(), r.inputs['Vector'])
    rille = s.rechne('MULTIPLY', s.rechne('MULTIPLY', r.outputs['Fac'], s.spanne(s.wert('kuppe'), 0.3, 0.8)), 1.0)
    s.relief(rille, 0.009, 0.5)
    s.relief(s.rechne('MULTIPLY', s.spanne(s.zellen(17), 0.0, 0.5), 1.0), 0.008, 0.55)
    s.relief(s.rauschen(42, stufen=3), 0.006, 0.5)
    Hand.falten = [falte.node.inputs[1], rille.node.inputs[1]]
    return s.m


def kette(f, w):
    """Lage der drei Glieder und der Kuppe. Beugen dreht zur Handfläche (−z)."""
    F = FINGER[f]
    sp, *beuge = w
    M = lage(F['wurzel'], dreh(z=F['grund'] + sp))
    if f == 'daumen':
        M = M @ lage(D=dreh(y=34))  # Der Daumen steht den anderen gegenüber.
    aus = []
    for g, b in zip(F['glieder'], beuge):
        M = M @ lage(D=dreh(x=-b))
        aus.append(M)
        M = M @ lage((0, g, 0))
    return aus, M


def kuppe(f, w):
    """Die Stelle, mit der er berührt: Ballen der Fingerkuppe."""
    _, M = kette(f, w)
    return auf(M, (0, 0.02, -KUPPENTIEFE))


def spitze(f, w):
    _, M = kette(f, w)
    return auf(M, (0, KUPPENTIEFE, -0.08))


def loese(f, ziel, start, was=kuppe, zug=0.0006):
    """Gelenkwinkel, mit denen die Kuppe am Ziel liegt (Handmaße); bleibt so nah wie möglich an `start`."""
    q0 = np.array(start, float)
    q = q0.copy()
    unten, oben = np.array([-34, -18, -4, -4.0]), np.array([34, 88, 95, 70.0])
    for _ in range(24):
        e = was(f, q) - ziel
        J = np.stack([(was(f, q + d) - was(f, q)) / 0.5 for d in np.eye(4) * 0.5], 1)
        A = J.T @ J + np.eye(4) * (zug * 0.02 + 1e-6)
        q = np.clip(q - np.linalg.solve(A, J.T @ e + (q - q0) * zug * 0.02), unten, oben)
    return tuple(q)


def rohform(feiner=0.055):
    ruhe = {f: kette(f, (0, 0, 0, 0)) for f in FINGER}

    def feld(P):
        d = ellipsoid(P, (0, 1.12, 0), (1.0, 1.22, 0.56))
        d = weich(d, kapsel(P, (0, 0.5, 0), (0, -3.6, 0), 0.5, 0.56), 0.5)
        for f, (G, E) in ruhe.items():
            F = FINGER[f]
            r = F['r']
            ort = [g[:3, 3] for g in G] + [E[:3, 3]]
            e = None
            for i in range(3):
                k = kapsel(P, ort[i], ort[i + 1], r[i], r[i + 1])
                e = k if e is None else weich(e, k, 0.06)
                # Leicht verdickte Gelenke; ganz gerade Finger sähen nach Schlauch aus.
                if i:
                    e = weich(e, kugel(P, ort[i], r[i] * 1.06), 0.1)
            # Kuppe: runder Ballen, zur Handfläche hin voller.
            e = weich(e, ellipsoid(P, auf(E, (0, -0.03, -0.03)), (r[3] * 1.06, r[3] * 1.28, r[3] * 1.0), E[:3, :3]), 0.1)
            d = weich(d, e, 0.34 if f != 'daumen' else 0.42)
        # Sehnen auf dem Handrücken.
        for f in ('zeige', 'ring'):
            a = np.array(FINGER[f]['wurzel'])
            d = weich(d, kapsel(P, a + (0, 0, 0.3), (a[0] * 0.45, 0.4, 0.42), 0.1, 0.05), 0.2)
        return d
    return netz_aus_feld(feld, (-2.3, -4.3, -1.5), (3.5, 6.4, 1.3), feiner)


class Hand:
    _form = None
    falten = []

    def __init__(self, name, stoff, rechts=True):
        if Hand._form is None:
            Hand._form = rohform()
        p, q = Hand._form
        self.spiegel = np.array([1 if rechts else -1, 1, 1.0])
        self.p = p
        self.o = netz(name, p * self.spiegel, q if rechts else q[:, ::-1], stoff, verfeinern=1)
        self._gewichte()
        # Die Körnung liegt an der Ruhelage fest.

    def _gewichte(self):
        p = self.p
        n = len(p)
        self.ruhe = {f: kette(f, (0, 0, 0, 0))[0] for f in FINGER}
        namen = [('hand',)] + [(f, i) for f in FINGER for i in range(3)]
        W = np.zeros((n, len(namen)))
        laengs, gelenk, kup = np.zeros(n), np.zeros(n), np.zeros(n)
        # Zu welchem Finger gehört der Punkt, und wie weit vorn liegt er?
        naehe = {}
        for f in FINGER:
            G, E = kette(f, (0, 0, 0, 0))
            d = np.array([kapsel(p, a, b, 0, 0) for a, b in zip([g[:3, 3] for g in G], [g[:3, 3] for g in G[1:]] + [E[:3, 3]])])
            naehe[f] = d.min(0)
        nah = np.array([naehe[f] for f in FINGER])
        welcher = nah.argmin(0)
        for i, f in enumerate(FINGER):
            a = FINGER[f]
            G = self.ruhe[f]
            s = (p - G[0][:3, 3]) @ G[0][:3, 1]  # Weg entlang des Fingers, 0 an der Wurzel
            dran = (welcher == i) * stufe(0.62, 0.42, nah[i])
            j1, j2 = a['glieder'][0], a['glieder'][0] + a['glieder'][1]
            w0, w1, w2 = stufe(-0.38, 0.34, s), stufe(j1 - 0.3, j1 + 0.3, s), stufe(j2 - 0.27, j2 + 0.27, s)
            k = 1 + 3 * i
            W[:, k] += dran * w0 * (1 - w1)
            W[:, k + 1] += dran * w1 * (1 - w2)
            W[:, k + 2] += dran * w2
            laengs += dran * s
            ganz = sum(a['glieder'])
            kup = np.maximum(kup, dran * stufe(ganz - 1.25, ganz + 0.1, s))
            for j in (j1, j2):
                gelenk = np.maximum(gelenk, dran * np.exp(-((s - j) / 0.17) ** 2) * stufe(-0.25, 0.15, (p - G[0][:3, 3]) @ G[0][:3, 2]))
        gelenk = np.maximum(gelenk, 0.22 * np.exp(-((p[:, 1] + 0.1) / 0.3) ** 2))
        # Dieselbe Hand mit schlankeren Fingern: jeder Punkt rückt auf die Mitte seines Fingers zu.
        duenn = p.copy()
        for i, f in enumerate(FINGER):
            G = self.ruhe[f][0]
            achse = G[:3, 3] + ((p - G[:3, 3]) @ G[:3, 1])[:, None] * G[:3, 1]
            duenn += (achse - p) * 0.2 * W[:, 1 + 3 * i:4 + 3 * i].sum(1)[:, None]
        self.duenn = duenn
        laengs = np.where(W[:, 1:].sum(1) > 0.01, laengs, p[:, 1])
        W[:, 0] = 1 - W[:, 1:].sum(1)
        self.W = W
        self.arm = stufe(0.35, -0.75, p[:, 1])  # Anteil, der dem Unterarm folgt
        for k, w in (('laengs', laengs), ('gelenk', gelenk), ('kuppe', kup)):
            merke(self.o, k, w)

    def stelle(self, M, finger, ellbogen, schlank=False):
        """M: Lage der Hand. finger: Winkel je Finger. ellbogen: Weltpunkt, zu dem der Unterarm läuft."""
        p = self.duenn if schlank else self.p
        h = np.c_[p, np.ones(len(p))]
        aus = self.W[:, :1] * p
        for i, f in enumerate(FINGER):
            G, _ = kette(f, finger.get(f, LOCKER[f]))
            for j in range(3):
                T = G[j] @ np.linalg.inv(self.ruhe[f][j])
                aus = aus + self.W[:, 1 + 3 * i + j:2 + 3 * i + j] * (h @ T[:3].T)
        q = aus * self.spiegel
        welt = auf(M, q)
        # Unterarm: dreht sich am Handgelenk weich zum Ellbogen hin.
        g = M[:3, 3]
        alt, neu = -M[:3, 1] / np.linalg.norm(M[:3, 1]), eins(np.asarray(ellbogen, float) - g)
        achse, w = np.cross(alt, neu), np.arccos(np.clip(alt @ neu, -1, 1))
        if w > 1e-4:
            D = drehung(achse, w)
            halb = drehung(achse, w / 2)
            a = self.arm[:, None]
            r = welt - g
            # Über die halbe Drehung geführt, damit das Gelenk nicht einschnürt.
            b1, b2 = np.clip(a * 2, 0, 1), np.clip(a * 2 - 1, 0, 1)
            welt = g + r * (1 - b1) + (r @ halb.T) * (b1 - b2) + (r @ D.T) * b2
        setze(self.o, welt)
        self.unterarm = lage(g, self._richtung(neu, M[:3, 2]))
        return welt

    @staticmethod
    def _richtung(y, z):
        y = eins(y)
        x = eins(np.cross(y, z))
        return np.stack([x, y, np.cross(x, y)], 1)


def handlage(vor, ruecken, anker, ziel, mass=1.0, rechts=True):
    """Lage, bei der `vor` die Fingerrichtung ist, `ruecken` der Handrücken, und der Punkt `anker` (Handmaße) auf `ziel` liegt."""
    y = eins(vor)
    z = np.asarray(ruecken, float)
    z = eins(z - y * (z @ y))
    D = np.stack([np.cross(y, z), y, z], 1)
    a = np.asarray(anker, float) * (1, 1, 1) if rechts else np.asarray(anker, float) * (-1, 1, 1)
    return lage(np.asarray(ziel, float) - D @ a * mass, D, mass)


def zange(weite=0.3, tief=3.75, hoch=-0.75, quer=0.55, ring=None):
    """Daumen und Zeigefinger fassen etwas: Zwischen den Ballen bleibt `weite`. Liefert Winkel und die Mitte (Handmaße)."""
    m = np.array([quer, tief, hoch])
    r = eins((0.8, -0.1, -0.35))
    z = loese('zeige', m - r * weite / 2, (4, 28, 34, 22))
    d = loese('daumen', m + r * weite / 2, (8, 18, 20, 12))
    return {'zeige': z, 'daumen': d, 'ring': ring or (0, 26, 34, 24)}, m


class Aermel:
    """Strickärmel aus echten Maschen: je Masche zwei schräge Garnwülste im Netz, dazu abstehende Fasern."""

    def __init__(self, name, stoff, lang=9.0, r0=0.74, r1=1.25, maschen=46, streifen=True):
        reihen = int(lang / 0.125)
        nu, nv = maschen * 8, reihen * 6
        u = np.linspace(0, 1, nu, endpoint=False)
        w = np.linspace(0, 1, nv)
        U, V = np.meshgrid(u, w, indexing='ij')
        mu, mv = U * maschen, V * reihen
        # V-Maschen: zwei Schenkel, die sich nach unten treffen.
        x = mu % 1
        seite = np.abs(x - 0.5) * 2
        ph = mv + seite * 0.9
        quer = np.abs(np.sin(np.pi * np.clip(seite, 0, 1)))  # Wulst je Schenkel
        h = (quer ** 0.6) * (0.55 + 0.45 * np.abs(np.sin(np.pi * ph)) ** 0.7)
        rng = np.random.default_rng(3)
        beule = sum(np.sin(2 * np.pi * (a * U + b * V) + c) * d for a, b, c, d in zip((1, 2, 3, 1, 2), rng.uniform(0.6, 3, 5), rng.uniform(0, 6, 5), (0.05, 0.05, 0.03, 0.04, 0.03)))
        L = V * lang
        # Umgeschlagener Bund mit Rippen.
        bund = stufe(1.28, 1.16, L)
        rippe = np.abs(np.sin(np.pi * U * maschen / 2)) ** 0.7
        r = r0 + (r1 - r0) * stufe(0, 1, V) + beule * (1 - 0.7 * bund)
        r = r + h * 0.07 * (1 - bund) + bund * (0.15 + 0.1 * rippe + 0.02 * np.sin(mv * np.pi * 2)) * np.sqrt(np.clip(1 - ((L - 0.58) / 0.68) ** 2, 0, 1)) + bund * 0.0
        a = U * 2 * np.pi
        p = np.stack([np.cos(a) * r, L, np.sin(a) * r * 0.96], -1).reshape(-1, 3)
        i, j = np.meshgrid(np.arange(nu), np.arange(nv - 1), indexing='ij')
        k = (i + 1) % nu
        f = np.stack([i * nv + j, i * nv + j + 1, k * nv + j + 1, k * nv + j], -1).reshape(-1, 4)
        self.o = netz(name, p, f, stoff)
        # Innenseite am Bund: Man soll nicht durch das Loch ins Leere sehen.
        s = self.o.modifiers.new('dick', 'SOLIDIFY')
        s.thickness, s.offset = 0.1, -1
        if streifen:
            creme = np.maximum(bund, ((L > 2.5) & (L < 3.0)) * 1.0 + ((L > 3.35) & (L < 3.55)) * 1.0)
        else:
            creme = bund
        merke(self.o, 'creme', creme.reshape(-1))
        merke(self.o, 'masche', h.reshape(-1))
        self.fell = fasern(name + '-flaum', p, f, 26000, 0.07, stoff, self.o, seed=5)

    def stelle(self, unterarm, ab=1.55, mass=1.0):
        M = unterarm @ lage((0, ab, 0), mass=mass)
        for o in (self.o, self.fell):
            stelle(o, M)


def strickstoff(farbe='#5f97a8', creme='#fbf7ec'):
    s = Stoff('strick', farbe, 0.95)
    s.p.inputs['Sheen Weight'].default_value = 0.35
    s.p.inputs['Sheen Roughness'].default_value = 0.5
    f = s.mix(s.spanne(s.wert('creme'), 0.4, 0.6), farbe, '#e9dfc8')
    f = s.mix(s.spanne(s.rauschen(9), 0.3, 0.7, 0, 0.35), f, '#39606e', 'MULTIPLY')
    f = s.mix(s.spanne(s.wert('masche'), 0.0, 0.75, 0.75, 0.0), f, '#3b3a44', 'MULTIPLY')
    s.farbe(f)
    s.relief(s.rauschen(60, stufen=3), 0.012, 0.8)
    return s.m


def fasern(name, p, f, anzahl, lang, stoff, traeger=None, seed=1, dick=0.0024, kraus=0.9):
    """Abstehende Härchen auf einem Netz."""
    rng = np.random.default_rng(seed)
    p, f = np.asarray(p, float), np.asarray(f, int)
    a, b, c, d = (p[f[:, i]] for i in range(4))
    n = np.cross(c - a, d - b)
    fl = np.linalg.norm(n, axis=1)
    n = n / np.maximum(1e-9, fl)[:, None]
    w = rng.choice(len(f), anzahl, p=fl / fl.sum())
    s, t = rng.random((2, anzahl, 1))
    ort = (a[w] * (1 - s) + b[w] * s) * (1 - t) + (d[w] * (1 - s) + c[w] * s) * t
    k = 5
    r = eins_reihe(n[w] * 0.7 + rng.normal(0, kraus, (anzahl, 3)))
    bieg = rng.normal(0, 1, (anzahl, 3)) * kraus
    l = lang * rng.uniform(0.35, 1, (anzahl, 1))
    u = np.linspace(0, 1, k)
    pk = np.stack([ort + r * l * x + bieg * l * x * x for x in u], 1).reshape(-1, 3)
    h = bpy.data.hair_curves.new(name)
    h.add_curves([k] * anzahl)
    h.attributes['position'].data.foreach_set('vector', pk.astype(np.float32).ravel())
    ra = h.attributes.new('radius', 'FLOAT', 'POINT')
    ra.data.foreach_set('value', np.tile(dick * (1 - 0.6 * u), anzahl).astype(np.float32))
    o = bpy.data.objects.new(name, h)
    bpy.context.scene.collection.objects.link(o)
    h.materials.append(stoff)
    for att in ('creme',):
        if traeger is not None and att in traeger.data.attributes:
            w_ = np.zeros(len(traeger.data.vertices), np.float32)
            traeger.data.attributes[att].data.foreach_get('value', w_)
            x = h.attributes.new(att, 'FLOAT', 'POINT')
            x.data.foreach_set('value', np.repeat(w_[f[w, 0]], k))
            x = h.attributes.new('masche', 'FLOAT', 'POINT')
            x.data.foreach_set('value', np.ones(anzahl * k, np.float32))
    o['bau'] = 1
    return o


def eins_reihe(a):
    return a / np.maximum(1e-9, np.linalg.norm(a, axis=-1, keepdims=True))
