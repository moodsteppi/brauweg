"""Der kleine Mensch: die Figur skin 0 aus dem Spiel (lange Tolle, blauer Pulli, gelbes Halstuch), als Knetfigur nachmodelliert.

Ursprung zwischen den Füßen, Blick nach −y, 1 hoch. Der Kopf ist etwas größer als im Spiel: Er soll auch klein im Bild noch schauen können.
"""
import numpy as np
from grund import *

HAUT, WANGE, HAAR, PULLI, HOSE, SCHUH, TUCH = '#f2cda6', '#e79a83', '#5b3a2c', '#5f97a8', '#2d3a4a', '#fbf7ec', '#dba63c'
KOPF = np.array([0.185, 0.178, 0.212])
BEIN, RUMPF = 0.36, 0.25
ARM, BEINLANG = (0.165, 0.15), (0.175, 0.17)

# hüfte: Ort des Beckens; brust: Richtung des Rumpfs; kopf: Gier, Nicken, Neigen in Grad (Nicken + = hoch)
RUHE = dict(huefte=(0, 0, BEIN + 0.09), rumpf=(0, 0, 1), rumpfgier=0, kopf=(0, 0, 0), hand_l=(0.19, -0.03, 0.37), hand_r=(-0.19, -0.03, 0.37), ell_l=(1, 0.6, -0.4), ell_r=(-1, 0.6, -0.4),
            fuss_l=(0.06, 0, 0), fuss_r=(-0.06, 0, 0), fuss_kipp=(0, 0), knie=(0, -1, 0.1), auge=1.0, blick=(0, 0), braue=0.0, sorge=0.0, mund=(1.0, 0.5, 0.0), zu=-0.6, zugedeckt=False)


def zweiglied(a, c, l1, l2, hin):
    """Ellbogen oder Knie zwischen a und c."""
    a, c = np.asarray(a, float), np.asarray(c, float)
    d = c - a
    w = np.linalg.norm(d)
    g = (l1 + l2) * 0.995
    if w > g:
        c = a + d / w * g
        d, w = c - a, g
    x = (l1 * l1 - l2 * l2 + w * w) / (2 * w)
    h = np.sqrt(max(0, l1 * l1 - x * x))
    e = d / w
    q = np.asarray(hin, float)
    q = eins(q - e * (q @ e))
    return a + e * x + q * h, c


class Mensch:
    def __init__(self):
        haut, haar = knete('m-haut', HAUT, 9, 0.55, 0.25, 0.05), knete('m-haar', HAAR, 8, 0.5, 0.05, 0.14)
        haar.relief(haar.rauschen(34, mass=(1, 1, 0.16), stufen=2), 0.012, 0.8)
        pulli, hose = knete('m-pulli', PULLI, 9, 0.85, 0.03, 0.08), knete('m-hose', HOSE, 9, 0.8, 0.03, 0.1)
        for s, a in ((pulli, 90), (hose, 120)):
            w = s.k('ShaderNodeTexWave', wave_type='BANDS', bands_direction='Z', Scale=a / 6, Distortion=1.5, Detail=1)
            s.an(s.ort(), w.inputs['Vector'])
            s.relief(w.outputs['Fac'], 0.004, 0.5)
        schuh, tuch = knete('m-schuh', '#efe7d6', 9, 0.6, 0.1, 0.05), knete('m-tuch', TUCH, 10, 0.85, 0.05, 0.1)
        wange = knete('m-wange', WANGE, 9, 0.6, 0.2, 0.05)
        tinte = Stoff('m-auge', '#0d0b10', 0.08, Coat_Weight=1.0, Coat_Roughness=0.03)
        glanz = Stoff('m-glanz', '#fffaf0', 0.2, Emission_Color=lin('#fff6e6'), Emission_Strength=0.35)
        dunkel = knete('m-mund', '#3a1d22', 9, 0.5, 0.0, 0.05)
        zunge = knete('m-zunge', '#c9605a', 9, 0.4, 0.2, 0.05)
        self.glanz = glanz
        rx, ry, rz = KOPF

        # Kopf: Ei mit Ohren und Nase, in einem Stück geknetet.
        def kopf(P):
            d = ellipsoid(P, (0, 0, 0), KOPF)
            d = weich(d, ellipsoid(P, (0, -0.02, -0.06), (rx * 0.9, ry * 0.93, 0.14)), 0.05)
            for s in (-1, 1):
                o = ellipsoid(P, (s * (rx + 0.006), 0.012, -0.022), (0.024, 0.036, 0.05))
                o = -weich(-o, kugel(P, (s * (rx + 0.03), -0.008, -0.02), 0.02), 0.012)
                d = weich(d, o, 0.018)
            return weich(d, ellipsoid(P, (0, -ry * 1.01, -0.03), (0.027, 0.026, 0.024)), 0.014)
        p, f = netz_aus_feld(kopf, (-0.26, -0.24, -0.26), (0.26, 0.24, 0.26), 0.0085)
        self.kopf = netz('m-kopf', p, f, haut.m, verfeinern=1)

        def haar_(P):
            schale = ellipsoid(P, (0, 0.012, 0.012), KOPF * 1.09)
            y, z = P[..., 1] / ry, P[..., 2]
            grenze = -(z - rz * (-0.02 - 0.5 * y + 0.10 * np.cos(P[..., 0] / rx * 2.2))) * 0.8
            d = -weich(-schale, -grenze, 0.03)
            # Die Tolle steigt vorn auf und kippt nach vorn über.
            weg = [(0, -0.05, rz * 0.8), (0, -0.05, rz * 1.18), (0, -0.045, rz * 1.5), (0.0, -0.075, rz * 1.78), (0, -0.15, rz * 1.92), (0.0, -0.235, rz * 1.84)]
            dick = [0.095, 0.08, 0.071, 0.06, 0.043, 0.016]
            t = None
            for a, b, ra, rb in zip(weg, weg[1:], dick, dick[1:]):
                k = kapsel(P, a, b, ra, rb)
                t = k if t is None else weich(t, k, 0.03)
            return weich(d, t, 0.035)
        p, f = netz_aus_feld(haar_, (-0.26, -0.32, -0.26), (0.26, 0.28, 0.5), 0.0095)
        self.haar = netz('m-haar', p, f, haar.m, verfeinern=1)

        def knopf(name, m, s=(1, 1, 1)):
            a, n = np.linspace(0, 2 * np.pi, 28, endpoint=False), 9
            pp = [(np.cos(x) * np.sin(w) * s[0], -np.cos(w) * s[1], np.sin(x) * np.sin(w) * s[2]) for w in np.linspace(0.02, np.pi * 0.98, n) for x in a]
            ff = [(i * 28 + j, i * 28 + (j + 1) % 28, (i + 1) * 28 + (j + 1) % 28, (i + 1) * 28 + j) for i in range(n - 1) for j in range(28)]
            ff += [tuple(range(28))[::-1], tuple(range((n - 1) * 28, n * 28))]
            return netz(name, pp, ff, m.m)
        self.augen = [knopf('m-auge', tinte, (0.034, 0.014, 0.049)) for _ in 'LR']
        self.punkt = [knopf('m-glanz', glanz, (0.0105, 0.004, 0.0125)) for _ in 'LR']
        self.punkt2 = [knopf('m-glanz2', glanz, (0.005, 0.003, 0.0055)) for _ in 'LR']
        self.wangen = [knopf('m-wange', wange, (0.027, 0.0055, 0.02)) for _ in 'LR']
        self.brauen = [Schlauch('m-braue', haar.m, lambda t: 0.0075 + 0.004 * np.sin(np.pi * t), 10, 12) for _ in 'LR']
        self.lider = [Schlauch('m-lid', dunkel.m, lambda t: 0.0045 + 0.002 * np.sin(np.pi * t), 12, 10) for _ in 'LR']
        self.mund = Schlauch('m-mund', dunkel.m, lambda t: 0.0055 + 0.0035 * np.sin(np.pi * t), 16, 10)
        self.offen = knopf('m-offen', dunkel, (1, 1, 1))
        self.zunge = knopf('m-zunge', zunge, (1, 1, 1))

        self.rumpf = Schlauch('m-rumpf', pulli.m, lambda t: np.interp(t, [0, 0.3, 0.72, 0.92, 1], [0.106, 0.1, 0.104, 0.075, 0.05]), 26, 28, (1, 0.82))
        self.becken = Schlauch('m-becken', hose.m, lambda t: np.interp(t, [0, 0.5, 1], [0.07, 0.09, 0.092]), 12, 28, (1, 0.84))
        self.hals = Schlauch('m-hals', haut.m, lambda t: 0.045, 8, 16)
        self.arme = [Schlauch('m-arm', pulli.m, lambda t: np.interp(t, [0, 0.3, 0.93, 0.94, 1], [0.045, 0.039, 0.038, 0.043, 0.043]), 30, 16) for _ in 'LR']
        self.beine = [Schlauch('m-bein', hose.m, lambda t: np.interp(t, [0, 0.45, 0.9, 0.91, 1], [0.054, 0.044, 0.041, 0.047, 0.047]), 30, 16) for _ in 'LR']
        self.socken = [Schlauch('m-socke', tuch.m, lambda t: 0.031, 6, 14) for _ in 'LR']
        kragen = lambda P: np.minimum(9, weich(self._ring(P), weich(ellipsoid(P, (0.03, -0.1, -0.035), (0.034, 0.026, 0.04)), ellipsoid(P, (0.045, -0.112, -0.1), (0.034, 0.017, 0.075), dreh(y=-10)), 0.02), 0.02))
        p, f = netz_aus_feld(kragen, (-0.17, -0.17, -0.2), (0.17, 0.15, 0.1), 0.0075)
        self.tuch = netz('m-tuch', p, f, tuch.m, verfeinern=1)
        hand = lambda P: weich(ellipsoid(P, (0, 0, -0.035), (0.032, 0.026, 0.046)), kapsel(P, (0.0, -0.02, -0.02), (0.0, -0.043, -0.045), 0.014, 0.012), 0.014)
        p, f = netz_aus_feld(hand, (-0.06, -0.08, -0.1), (0.06, 0.05, 0.03), 0.006)
        self.haende = [netz('m-hand', p, f, haut.m, verfeinern=1) for _ in 'LR']
        sch = lambda P: np.maximum(weich(ellipsoid(P, (0, -0.045, 0.036), (0.05, 0.085, 0.045)), ellipsoid(P, (0, 0.0, 0.05), (0.042, 0.048, 0.045)), 0.03), -P[..., 2] + 0.002)
        p, f = netz_aus_feld(sch, (-0.08, -0.16, -0.02), (0.08, 0.08, 0.12), 0.0065)
        self.schuhe = [netz('m-schuh', p, f, schuh.m, verfeinern=1) for _ in 'LR']
        self.alle = [self.kopf, self.haar, *self.augen, *self.punkt, *self.punkt2, *self.wangen, self.offen, self.zunge, self.tuch, *self.haende, *self.schuhe] + [s.o for s in (*self.brauen, *self.lider, self.mund, self.rumpf, self.becken, self.hals, *self.arme, *self.beine, *self.socken)]

    @staticmethod
    def _ring(P):
        q = np.hypot(P[..., 0], P[..., 1] * 1.08)
        return np.hypot(q - 0.078, (P[..., 2] - 0.005) * 0.85) - 0.034

    def zeige(self, an):
        for o in self.alle:
            zeige(o, an)

    def aufkopf(self, u, w, hebe=1.0):
        rx, ry, rz = KOPF
        x, z = u * rx, w * rz
        innen, aussen = 0.0, 0.3
        for _ in range(16):
            m = (innen + aussen) / 2
            p = np.array([[x, -m, z]])
            d = weich(ellipsoid(p, (0, 0, 0), KOPF), ellipsoid(p, (0, -0.02, -0.06), (rx * 0.9, ry * 0.93, 0.14)), 0.05)[0]
            innen, aussen = (m, aussen) if d < 0 else (innen, m)
        return np.array([x, -innen, z]) * hebe

    def _platte(self, u, w, hebe=1.0):
        rx, ry, rz = KOPF
        p = self.aufkopf(u, w, hebe)
        e = 0.03
        n = eins(np.cross(self.aufkopf(u + e, w) - self.aufkopf(u - e, w), self.aufkopf(u, w + e) - self.aufkopf(u, w - e)))
        x = eins(np.cross(n, (0, 0, 1)))
        x = -x if x[0] < 0 else x
        z = np.cross(x, -n)
        return p, np.stack([x, -n, z], 1)

    def stelle(self, M, **w):
        p = {**RUHE, **w}
        zeige_ = lambda o, an: zeige(o, an)
        h = np.array(p['huefte'], float)
        auf_ = eins(p['rumpf'])
        G = drehung((0, 0, 1), R(p['rumpfgier']))
        quer = eins(G @ v(1, 0, 0) - auf_ * (auf_ @ (G @ v(1, 0, 0))))
        vorn = -np.cross(auf_, quer)  # zeigt nach −y
        oben = h + auf_ * RUMPF
        mitte = h + auf_ * RUMPF * 0.5 - vorn * 0.012
        self.rumpf.seite = self.becken.seite = quer
        self.rumpf.lege([h + auf_ * 0.0, mitte, oben], M)
        self.becken.lege([h - auf_ * 0.05, h - auf_ * 0.02, h + auf_ * 0.005], M)
        hals = oben + auf_ * 0.01
        g, n, k = p['kopf']
        K = G @ dreh(z=g) @ dreh(x=-n) @ dreh(y=k)
        kopfort = hals + auf_ * 0.035 + K @ v(0, -0.008, KOPF[2] * 0.86)
        self.hals.lege([oben - auf_ * 0.03, hals, kopfort - K @ v(0, 0, 0.13)], M)
        T = M @ lage(hals + auf_ * 0.0, np.stack([quer, -vorn, auf_], 1))
        stelle(self.tuch, T)
        KM = M @ lage(kopfort, K)
        self.kopfmatrix = KM
        for o in (self.kopf, self.haar):
            stelle(o, KM)
        bx, bz = p['blick']
        auge = p['auge']
        ab, hoch = 0.4, 0.06
        for i, s in enumerate((1, -1)):
            u, w_ = s * ab + bx * 0.09, hoch + bz * 0.09
            ort, D = self._platte(u, w_, 1.0)
            sicht = auge > 0.12
            zeige_(self.augen[i], sicht), zeige_(self.punkt[i], sicht), zeige_(self.punkt2[i], sicht)
            gr = 0.94 + 0.08 * min(auge, 1.3)
            S = np.diag([gr, 1, max(0.05, auge) * 1.0])
            A = KM @ lage(ort, D @ S)
            stelle(self.augen[i], A)
            stelle(self.punkt[i], KM @ lage(ort + D @ v(-0.010 + bx * 0.008, -0.0125, (0.018 + bz * 0.008) * auge), D))
            stelle(self.punkt2[i], KM @ lage(ort + D @ v(0.011 + bx * 0.008, -0.0125, (-0.019 + bz * 0.008) * auge), D))
            zeige_(self.lider[i].o, not sicht)
            x = np.linspace(-1, 1, 7)
            self.lider[i].lege([self.aufkopf(s * ab + q * 0.19, hoch + p['zu'] * 0.07 * (1 - q * q) - 0.02, 1.004) for q in x], KM)
            bu, bw = s * (ab + 0.02), hoch + 0.36 + p['braue'] * 0.13 + bz * 0.03
            # sorge 1: innen oben
            self.brauen[i].lege([self.aufkopf(bu + s * q * 0.17, bw + 0.035 * (1 - q * q) - p['sorge'] * 0.085 * q, 1.03) for q in (-1, -0.5, 0, 0.5, 1)], KM)
            ort, D = self._platte(s * 0.63, -0.24, 0.995)
            stelle(self.wangen[i], KM @ lage(ort, D))
        breit, rund, auf__ = p['mund']
        mz = -0.45
        zeige_(self.offen, auf__ > 0.05), zeige_(self.zunge, auf__ > 0.05), zeige_(self.mund.o, auf__ <= 0.05)
        self.mund.lege([self.aufkopf(q * 0.25 * breit, mz + rund * 0.17 * (q * q - 0.4), 1.0) for q in np.linspace(-1, 1, 7)], KM)
        ort, D = self._platte(0, mz - 0.04 * auf__, 0.985)
        stelle(self.offen, KM @ lage(ort, D @ np.diag([0.036 * breit, 0.011, 0.04 * max(0.06, auf__)])))
        stelle(self.zunge, KM @ lage(ort + D @ v(0, -0.006, -0.018 * auf__), D @ np.diag([0.022 * breit, 0.0075, 0.016 * max(0.06, auf__)])))
        for o in (*self.schuhe, *[x.o for x in (*self.beine, *self.socken, self.becken)]):
            o.hide_render = o.hide_render or p['zugedeckt']
        for i, s in enumerate((1, -1)):
            sch = oben - auf_ * 0.035 + quer * s * 0.088
            e, hnd = zweiglied(sch, p['hand_l' if s > 0 else 'hand_r'], *ARM, p['ell_l' if s > 0 else 'ell_r'])
            self.arme[i].lege([sch - quer * s * 0.02, mische(sch, e, 0.55), e + (e - (sch + hnd) / 2) * 0.08, mische(e, hnd, 0.55), hnd], M)
            r = eins(e - hnd)
            x = eins(np.cross(vorn, r) * -1 + quer * 1e-3)
            stelle(self.haende[i], M @ lage(hnd, np.stack([x, np.cross(r, x), r], 1)))
            hf = h + quer * s * 0.055 - auf_ * 0.03
            fs = np.array(p['fuss_l' if s > 0 else 'fuss_r'], float)
            kn, kno = zweiglied(hf, fs + (0, 0, 0.085), *BEINLANG, p['knie'])
            ende = mische(kno, kn, 0.18)
            self.beine[i].lege([hf, mische(hf, kn, 0.55), kn + (kn - (hf + kno) / 2) * 0.06, mische(kn, ende, 0.6), ende], M)
            self.socken[i].lege([mische(kno, kn, 0.25), kno, fs + (0, 0, 0.05)], M)
            stelle(self.schuhe[i], M @ lage(fs, dreh(z=s * 9) @ dreh(x=p['fuss_kipp'][i])))
        return KM


def sitzend(sitzhoehe=0.0, weit=0.3, baumeln=0.0, **w):
    """Sitzt auf etwas, die Beine hängen vorn herunter. sitzhoehe: Höhe der Sitzfläche über dem Ursprung."""
    h = sitzhoehe + 0.085
    p = dict(huefte=(0, 0.02, h), fuss_l=(0.085, -0.25, h - 0.3 + 0.03 * np.sin(baumeln)), fuss_r=(-0.085, -0.25, h - 0.3 + 0.03 * np.sin(baumeln + 2)), knie=(0, -1, 1), hand_l=(0.17, 0.0, h - 0.05), hand_r=(-0.17, 0.0, h - 0.05))
    return {**p, **w}
