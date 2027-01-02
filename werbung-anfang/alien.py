"""Kopf und Pullover des Alien nach modelle/alien/kopf.ts und kopfform.ts. Hier schaut das Gesicht nach −y, z ist oben; 7 breit vor der Verkleinerung."""
import numpy as np
from grund import *
from hand import fasern

A, B, C = 3.5, 2.4, 2.65
AUGE = 0.86
AUGENORT = (1.9, 0.42)


def kopffeld(P):
    x, z, y = P[..., 0], -P[..., 1], P[..., 2]
    huegel = 0.5 * np.exp(-((x / 1.55) ** 2) - ((y + 0.55) / 0.85) ** 2)
    zz = z - huegel * stufe(0, 1.4, z) + 0.1 * (y + 0.5)
    xx = x / (1 - 0.055 * (y / B) - 0.03 * (y / B) ** 2)
    yy = np.where(y < 0, y * 1.06, y)
    p = 2.35
    f = (np.abs(xx / A) ** p + np.abs(yy / B) ** p + np.abs(zz / C) ** p) ** (1 / p)
    return (f - 1) * 2.5


def haut(x, z):
    """Hautpunkt vorn über (x, z)."""
    a, b = 0.0, 5.0
    for _ in range(24):
        m = (a + b) / 2
        a, b = (m, b) if kopffeld(np.array([[x, -m, z]]))[0] < 0 else (a, m)
    return np.array([x, -a, z])


class Alien:
    def __init__(self, stoff, strick):
        augen = [haut(s * AUGENORT[0], AUGENORT[1]) + (0, 0.3, 0) for s in (1, -1)]
        self.augenort = augen

        def feld(P):
            d = kopffeld(P)
            for m in augen:
                # Augenhöhle, damit die Kugeln sitzen statt zu kleben.
                d = weich(d, kugel(P, m + (0, 0.42, 0), AUGE * 1.3), 0.3)
                d = -weich(-d, kugel(P, m, AUGE * 1.1), 0.07)
            for s in (1, -1):
                d = -weich(-d, kugel(P, haut(s * 0.27, -0.42) + (0, 0.02, 0), 0.1), 0.06)
            return d
        p, f = netz_aus_feld(feld, (-4.2, -3.9, -3), (4.2, 3.3, 3), 0.1)
        # Nur die Vorderseite der Höhlen offen lassen: Die Lider sind eigene Kappen.
        self.kopf = netz('a-kopf', p, f, stoff, verfeinern=1)
        for k, w in (('laengs', np.zeros(len(p))), ('gelenk', np.zeros(len(p)))):
            merke(self.kopf, k, w)
        # Tupfen auf dem Scheitel benutzen die Farbe der Fingerkuppen.
        tupfen = [(-0.28, 0.16, 0.36), (0.16, 0.42, 0.25), (0.5, -0.05, 0.42), (-0.72, -0.2, 0.3), (0.02, 0.62, 0.3), (0.92, 0.42, 0.24), (-0.62, 0.72, 0.34), (-1.15, 0.5, 0.24), (1.2, 0.8, 0.26)]
        r = p / np.linalg.norm(p, axis=1)[:, None]
        k = np.zeros(len(p))
        for x, vorn, g in tupfen:
            m = eins((x, -vorn, 0.95))
            k = np.maximum(k, stufe(g * 0.45, g * 0.3, np.linalg.norm(r - m, axis=1)) * 1.0)
        # Helle Schnauze wie im Spiel, damit der Mund lesbar bleibt.
        maul = stufe(0.1, -0.9, p[:, 2]) * stufe(0.6, 1.8, -p[:, 1]) * stufe(2.4, 1.0, np.abs(p[:, 0]))
        merke(self.kopf, 'kuppe', np.maximum(k * 0.95, maul * 0.62))

        weiss = Stoff('a-auge', '#f4ecd8', 0.12, Coat_Weight=1.0, Coat_Roughness=0.04)
        n = weiss.k('ShaderNodeSeparateXYZ')
        weiss.an(weiss.ort(), n.inputs[0])
        y = weiss.rechne('MULTIPLY', n.outputs['Y'], -1.0)  # Kosinus zur Blickrichtung
        iris = weiss.mix(weiss.rauschen(5, mass=(1, 0.2, 1), stufen=3), '#b9801f', '#eebd55')
        c = weiss.mix(weiss.spanne(y, np.cos(R(34)), np.cos(R(32))), '#f4ecd8', '#8a5a1c')
        c = weiss.mix(weiss.spanne(y, np.cos(R(32)), np.cos(R(30))), c, iris)
        c = weiss.mix(weiss.spanne(y, np.cos(R(25)), np.cos(R(23.5))), c, '#0e0a12')
        weiss.farbe(c)
        glanz = Stoff('a-glanz', '#fffaf0', 0.2, Emission_Color=lin('#fff3dc'), Emission_Strength=0.5)
        a, w = np.linspace(0, 2 * np.pi, 48, endpoint=False), np.linspace(0.01, np.pi - 0.01, 32)
        pk = np.array([(np.sin(x) * np.cos(b), -np.cos(x), np.sin(x) * np.sin(b)) for x in w for b in a])
        fk = [(i * 48 + j, i * 48 + (j + 1) % 48, (i + 1) * 48 + (j + 1) % 48, (i + 1) * 48 + j) for i in range(31) for j in range(48)]
        self.augen = [netz('a-auge', pk, fk, weiss.m) for _ in 'LR']
        self.glanz = [[netz('a-glanz', pk * (0.13, 0.03, 0.15), fk, glanz.m), netz('a-glanz', pk * (0.065, 0.02, 0.07), fk, glanz.m)] for _ in 'LR']
        # Lidkappen: Pol oben, Kante bei 92 Grad, dicker runder Rand.
        zeilen = [(1, 1.1), (12, 1.1), (25, 1.1), (40, 1.1), (55, 1.1), (70, 1.105), (80, 1.12), (87, 1.135), (92, 1.13), (95, 1.1), (96, 1.06), (94, 1.02)]
        pl = np.array([(np.sin(R(q)) * np.cos(b) * g, np.sin(R(q)) * np.sin(b) * g, np.cos(R(q)) * g) for q, g in zeilen for b in a])
        fl = [(i * 48 + j, i * 48 + (j + 1) % 48, (i + 1) * 48 + (j + 1) % 48, (i + 1) * 48 + j)[::-1] for i in range(len(zeilen) - 1) for j in range(48)]
        self.lider = []
        for _ in 'LR':
            paar = []
            for oben in (1, 0):
                o = netz('a-lid', pl, fl, stoff, verfeinern=1)
                merke(o, 'laengs', np.repeat([z[0] / 90 for z in zeilen], 48))
                merke(o, 'gelenk', np.full(len(pl), 0.1))
                merke(o, 'kuppe', np.full(len(pl), -0.4 if oben else 0.1))
                paar.append(o)
            self.lider.append(paar)
        mundstoff = knete('a-mund', '#3b1830', 2, 0.5, 0.05)
        self.mund = Schlauch('a-mund', mundstoff.m, lambda t: 0.06 + 0.05 * np.sin(np.pi * t), 30, 14)
        wange = Stoff('a-wange', '#d0707a', 0.6)
        wange.p.inputs['Alpha'].default_value = 1
        fad = wange.spanne(wange.wert('rand'), 0.25, 1.0, 0.75, 0.0)
        wange.an(wange.rechne('MULTIPLY', fad, wange.spanne(wange.rauschen(6), 0.2, 0.7, 0.7, 1)), wange.p.inputs['Alpha'])
        self.wangen = []
        for s in (1, -1):
            pp, rr = [], []
            for q in np.linspace(0, 1, 9):
                for b in np.linspace(0, 2 * np.pi, 32, endpoint=False):
                    h = haut(s * 1.78 + np.cos(b) * q * 0.62, -0.86 + np.sin(b) * q * 0.4)
                    pp.append(h * 1.008), rr.append(q)
            o = netz('a-wange', pp, [(i * 32 + j, i * 32 + (j + 1) % 32, (i + 1) * 32 + (j + 1) % 32, (i + 1) * 32 + j) for i in range(8) for j in range(32)], wange.m)
            merke(o, 'rand', rr)
            self.wangen.append(o)
        self.fuehler = [Schlauch('a-fuehler', stoff, lambda t: 0.22 - 0.1 * t, 26, 16) for _ in 'LR']
        for s in self.fuehler:
            n = len(s.o.data.vertices)
            for k in ('laengs', 'gelenk', 'kuppe'):
                merke(s.o, k, np.zeros(n))
        knopf = knete('a-knospe', '#dba63c', 2, 0.5, 0.3)
        knopf.p.inputs['Emission Color'].default_value = lin('#dba63c')
        knopf.p.inputs['Emission Strength'].default_value = 0.12
        self.knospen = [netz('a-knospe', pk * (0.36, 0.36, 0.44), fk, knopf.m) for _ in 'LR']
        # Rollkragen und Schultern: nur ein weicher Strickberg, der unter dem Kopf ins Bild ragt.
        prof = [(1.5, 0.35), (1.72, 0.2), (1.8, -0.1), (1.72, -0.42), (1.6, -0.6), (2.1, -0.95), (2.9, -1.5), (3.5, -2.4), (3.75, -3.6), (3.8, -6), (3.8, -9)]
        L = bogen(np.array([(r, 0, z) for r, z in prof]), 260)
        nu = 420
        a2 = np.linspace(0, 2 * np.pi, nu, endpoint=False)
        ln = np.r_[0, np.cumsum(np.linalg.norm(np.diff(L, axis=0), axis=1))]
        pp = []
        creme, masche = [], []
        T = np.gradient(L, axis=0)
        for i, (q, l) in enumerate(zip(L, ln)):
            nrm = eins((-T[i][2], 0, T[i][0]))
            x = (a2 / (2 * np.pi) * 90) % 1
            se = np.abs(x - 0.5) * 2
            h = np.sin(np.pi * se) ** 0.6 * (0.55 + 0.45 * np.abs(np.sin(np.pi * (l / 0.15 + se * 0.9))) ** 0.7)
            kr = l < 1.5
            r = q[0] + nrm[0] * 0.07 * h
            pp.append(np.stack([np.cos(a2) * r * 1.08, np.sin(a2) * r * 0.86, np.full(nu, q[2]) + nrm[2] * 0.07 * h + (0.05 * np.sin(3 * a2 + l))], 1))
            creme.append(np.full(nu, 1.0 if kr or 5.0 < l < 5.7 or 6.2 < l < 6.5 else 0.0)), masche.append(h)
        pp = np.vstack(pp)
        ff = [(i * nu + j, (i + 1) * nu + j, (i + 1) * nu + (j + 1) % nu, i * nu + (j + 1) % nu) for i in range(len(L) - 1) for j in range(nu)]
        self.rumpf = netz('a-rumpf', pp, ff, strick)
        merke(self.rumpf, 'creme', np.concatenate(creme)), merke(self.rumpf, 'masche', np.concatenate(masche))
        self.fell = fasern('a-flaum', pp, ff, 18000, 0.09, strick, self.rumpf, 7, 0.003, 0.9)
        halsp = Schlauch('a-hals', stoff, lambda t: 1.1, 10, 32)
        for k in ('laengs', 'gelenk', 'kuppe'):
            merke(halsp.o, k, np.zeros(len(halsp.o.data.vertices)))
        self.hals = halsp
        self.kopfteile = [self.kopf, *self.augen, *[g for p_ in self.glanz for g in p_], *[l for p_ in self.lider for l in p_], self.mund.o, *self.wangen, *[f_.o for f_ in self.fuehler], *self.knospen, self.hals.o]
        self.leib = [self.rumpf, self.fell]

    def zeige(self, kopf, leib):
        for o in self.kopfteile:
            zeige(o, kopf)
        for o in self.leib:
            zeige(o, leib)

    def leibort(self, M):
        for o in self.leib:
            stelle(o, M)

    def stelle(self, M, blick=(0, 0), lid=0.5, mund=(0.9, 0.24), wippen=0.0, nacken=None):
        """blick: Grad (rechts, hoch). lid: 0 offen, 1 zu."""
        for o in (self.kopf, *self.wangen):
            stelle(o, M)
        for i, s in enumerate((1, -1)):
            B_ = dreh(z=blick[0]) @ dreh(x=-blick[1])
            m = self.augenort[i]
            stelle(self.augen[i], M @ lage(m, B_, AUGE))
            # Der Glanz klebt nicht an der Pupille, sondern am Licht: links oben.
            stelle(self.glanz[i][0], M @ lage(m + B_ @ dreh(z=-10) @ dreh(x=-13) @ v(0, -AUGE * 1.0, 0), B_))
            stelle(self.glanz[i][1], M @ lage(m + B_ @ dreh(z=9) @ dreh(x=11) @ v(0, -AUGE * 1.0, 0), B_))
            oben = mische(48, -24, lid)
            stelle(self.lider[i][0], M @ lage(m, dreh(y=s * 11) @ dreh(x=-(oben + 4)), AUGE))
            unten = mische(-50, -18, lid)
            stelle(self.lider[i][1], M @ lage(m, dreh(y=s * 5) @ dreh(x=185 - unten), AUGE))
        b, rund = mund
        self.mund.lege([haut(u * b, -1.32 + rund * (u * u - 0.4)) * (1, 1.012, 1) for u in np.linspace(-1, 1, 9)], M)
        for i, s in enumerate((1, -1)):
            w = haut(0, 0) * 0
            r = eins((s * 0.42, 0.0, 0.9))
            a, c = 0.0, 5.0
            for _ in range(20):
                k = (a + c) / 2
                a, c = (k, c) if kopffeld((r * k)[None])[0] < 0 else (a, k)
            pkt = [r * a * 0.97]
            n = 6
            for j in range(1, n + 1):
                t = (j - 0.5) / n
                q = s * (0.35 + 0.75 * t) + wippen * (0.3 + t) * 0.5
                h = 0.12 + wippen * 0.3 * t * s
                pkt.append(pkt[-1] + v(np.sin(q) * np.cos(h), -np.sin(h), np.cos(q) * np.cos(h)) * (2.9 if s > 0 else 2.6) / n)
            self.fuehler[i].lege(pkt, M)
            stelle(self.knospen[i], M @ lage(pkt[-1] + eins(pkt[-1] - pkt[-2]) * 0.25, dreh(y=s * 50)))
        zeige(self.hals.o, nacken is not None and not self.kopf.hide_render)
        if nacken is not None:
            o = auf(M, (0, 0.2, -1.2))
            self.hals.lege([np.asarray(nacken, float), (np.asarray(nacken) + o) / 2, o])
