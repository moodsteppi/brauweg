"""Drittes Video „Toaster“: eine feste Kamera, 294 Bilder bei 30 je Sekunde. Jedes Bild hängt nur von seiner Nummer ab."""
import os
import numpy as np
import bpy
from mathutils import Vector
from grund import *
from hand import Hand, Aermel, hautstoff, strickstoff, handlage, zange, loese, kuppe, LOCKER
from mensch import Mensch
from alien import Alien
from kueche import *

FPS, BILDER = 30, 294
GROSS = 1.22  # der Mensch ist auf dem Toaster etwas größer: Auf dem Handy wäre er sonst nur ein Punkt
RAND = 1.2  # ringsum mehr Bild für das nachträgliche Handywackeln


class Kueche:
    def __init__(self):
        bpy.ops.wm.read_factory_settings(use_empty=True)
        sc = self.sc = bpy.context.scene
        sc.world = bpy.data.worlds.new('welt')
        sc.world.use_nodes = True
        w = sc.world.node_tree.nodes['Background'].inputs
        w[0].default_value, w[1].default_value = (0.75, 0.85, 1, 1), 0.05
        Stoff.takte.clear(), Stoff.alle.clear()
        self.raum = Raum()
        self.toaster = Toaster()
        ts = toaststoff()
        self.toast = [brotscheibe(ts, 1), brotscheibe(ts, 2)]
        sahne = self.sahnestoff = sahnestoff()
        self.schuessel = Schuessel(sahne)
        haut, strick = hautstoff(), strickstoff()
        # Im Küchenlicht ist die Haut echt und ein wenig feucht.
        hp = haut.node_tree.nodes['Principled BSDF'].inputs
        hp['Coat Weight'].default_value, hp['Coat Roughness'].default_value = 0.35, 0.16
        self.hand, self.aermel, self.alien = Hand('hand', haut, True), Aermel('aermel', strick, lang=15.0), Alien(haut, strick)
        self._requisiten()
        self.krone = netz('krone', [(0, 0, 0), (0.01, 0, 0), (0, 0.01, 0)], [(0, 1, 2)], sahne)
        faust = lambda P: weich(weich(ellipsoid(P, (0, 0, 0), (0.05, 0.043, 0.047)), kapsel(P, (0.012, -0.02, 0.03), (0.018, -0.022, 0.118), 0.021, 0.019), 0.012), kapsel(P, (-0.03, -0.035, -0.015), (0.03, -0.04, -0.015), 0.02, 0.02), 0.01)
        pf, ff = netz_aus_feld(faust, (-0.09, -0.1, -0.08), (0.09, 0.08, 0.17), 0.0075)
        self.daumen = netz('daumenhoch', pf, ff, None, verfeinern=1)
        self.loeffel = loeffel()
        self.mensch = m = Mensch()
        # Echter wirken Haar und Stoff erst mit Fasern.
        haar = Stoff('haarfaser', '#4a2c1e', 0.42)
        haar.p.inputs['Coat Weight'].default_value = 0.2
        wolle = {k: Stoff('faser-' + k, f, 0.95).m for k, f in (('pulli', '#5f97a8'), ('hose', '#33404f'), ('tuch', '#dba63c'))}
        ziel = v(0, -0.06, 0.47)
        def hoch(p):
            r = np.array([0, -0.1, 1.0]) * 1.0 + (ziel - p) * 1.2
            return eins_reihe(r)
        self.haar = Flaum(m.haar, 15000, 0.085, haar.m, 2, 0.0019, 1.0, hoch)
        self.flaum = [Flaum(m.rumpf.o, 3500, 0.02, wolle['pulli'], 3), *[Flaum(a.o, 1800, 0.02, wolle['pulli'], 4 + i) for i, a in enumerate(m.arme)], *[Flaum(b.o, 1200, 0.011, wolle['hose'], 7 + i) for i, b in enumerate(m.beine)], ]
        self.schal = Flaum(m.tuch, 4200, 0.022, wolle['tuch'], 11)
        self.daumen.data.materials.clear()
        self.daumen.data.materials.append(bpy.data.materials['m-haut'])
        k = bpy.data.cameras.new('handy')
        k.sensor_fit, k.sensor_height, k.lens = 'VERTICAL', 36 * RAND, 26
        k.clip_start, k.clip_end = 0.1, 300
        k.dof.use_dof = True
        k.dof.focus_distance = 10.6
        k.dof.aperture_fstop = 26 / 1000 / (2 * 0.022)
        o = self.kam = bpy.data.objects.new('handy', k)
        sc.collection.objects.link(o)
        sc.camera = o
        ort, auf_ = (0.25, -9.3, 8.7), (0.05, 0.6, 2.75)
        o.location = ort
        o.rotation_mode = 'QUATERNION'
        o.rotation_quaternion = (Vector(auf_) - Vector(ort)).to_track_quat('-Z', 'Y')
        Stoff.vereinfachen(spiegel=True)
        for x in bpy.data.materials:
            x.cycles.emission_sampling = 'NONE'

    def menschlage(self, M, **w):
        self.mensch.stelle(M, **w)
        KM = self.mensch.kopfmatrix
        self.haar.stelle(KM)
        for f in self.flaum:
            f.lege()
        stelle(self.schal.o, np.array(self.mensch.tuch.matrix_world))

    # ------------------------------------------------------------ Bewegliches

    def _requisiten(self):
        """Fliegende Krümel, Sahnetropfen und die Schleifspur. Alle Bahnen stehen nach dem Aufbau fest."""
        g, e = 9, 7
        a = np.linspace(0, 2 * np.pi, g, endpoint=False)
        w = np.linspace(0.05, np.pi - 0.05, e)
        self.ball = np.array([(np.sin(q) * np.cos(b), np.sin(q) * np.sin(b), np.cos(q)) for q in w for b in a])
        self.ballf = [(i * g + j, (i + 1) * g + j, (i + 1) * g + (j + 1) % g, i * g + (j + 1) % g) for i in range(e - 1) for j in range(g)] + [tuple(range(g))[::-1] if False else tuple(range(g)), tuple(range((e - 1) * g, e * g))[::-1]]
        rng = np.random.default_rng(12)
        # Krümel aus dem Toaster
        n = 64
        y = np.where(rng.random(n) < 0.55, SCHLITZ_Y[0], SCHLITZ_Y[1])
        self.kr0 = np.stack([TOASTER[0] + rng.uniform(-1.5, 1.6, n), TOASTER[1] + y + rng.uniform(-0.2, 0.2, n), np.full(n, TH)], 1)
        self.krv = np.stack([rng.normal(0, 3.4, n), rng.normal(-1.5, 4.0, n), rng.uniform(7, 24, n)], 1)
        self.krr = np.clip(rng.lognormal(-3.0, 0.4, n), 0.025, 0.11)
        self.krbahn = [self._fall(p, q, 62, hopp=0.28) for p, q in zip(self.kr0, self.krv)]
        # Einer rollt noch aus.
        self.krr[0] = 0.1
        self.krumen = self._kugelnetz('flugkruemel', n, self.raum.krumenstoff.m, rng, 0.35)
        # Sahne
        n = self.nt = 380
        w = rng.uniform(0, 2 * np.pi, n)
        weit = rng.gamma(2.2, 2.0, n)
        r0 = rng.uniform(0.25, 0.75, n)
        self.sp0 = np.stack([SCHUESSEL[0] + np.cos(w) * r0, SCHUESSEL[1] + np.sin(w) * r0, np.full(n, 1.75)], 1)
        self.spv = np.stack([np.cos(w) * weit, np.sin(w) * weit, rng.uniform(9, 27, n)], 1)
        # Einige weit nach hinten, damit auch Toaster und Fliesen etwas abbekommen.
        for i in range(60):
            self.spv[i] = (rng.uniform(-9, 2), rng.uniform(7, 24), rng.uniform(13, 25))
        self.spr = np.clip(rng.lognormal(-3.15, 0.62, n), 0.018, 0.17)
        # Große Kleckse haben kleine Trabanten; einzelne glatte Ovale sähen aus wie Bohnen.
        gross = np.argsort(-self.spr)[:45]
        for j, i in enumerate(np.argsort(self.spr)[:180]):
            k = gross[j % 45]
            self.sp0[i], self.spv[i] = self.sp0[k], self.spv[k] + rng.normal(0, 0.22, 3) * (1 + self.spr[k] * 4)
            self.spr[i] = self.spr[k] * rng.uniform(0.25, 0.75)
        self.spbahn = [self._fall(p, q, 62) for p, q in zip(self.sp0, self.spv)]
        self.tropfen = self._kugelnetz('tropfen', n, self.sahnestoff, rng, 0.17)
        # Schleifspur
        m = self.nspur = 46
        s = np.sort(rng.uniform(0, 1, m))
        self.spurs = s
        quer = eins((-5.2, 8.3, 0))
        self.spurort = SCHUESSEL + np.outer(s, self.ZIEHEN) + np.outer(rng.normal(0, 0.55, m), quer)
        self.spurr = rng.uniform(0.05, 0.17, m) * (1.15 - 0.6 * s)
        self.spur = self._kugelnetz('spur', m, self.sahnestoff, rng, 0.15)

    ZIEHEN = v(8.3, 5.2, 0)

    def _kugelnetz(self, name, n, stoff, rng, beule):
        k = len(self.ball)
        f = [tuple(i * k + j for j in q) for i in range(n) for q in self.ballf]
        form = self.ball[None] * (1 + beule * rng.normal(0, 1, (n, k, 1)).clip(-1.6, 1.6) * 0.6)
        o = netz(name, form.reshape(-1, 3) * 0.01, f, stoff, verfeinern=1 if beule < 0.3 else 0)
        o['n'] = n
        self.formen = getattr(self, 'formen', {})
        self.formen[name] = form
        return o

    def _lege(self, o, name, ort, masse, D=None):
        p = self.formen[name] * masse[:, None]
        if D is not None:
            p = np.einsum('nij,nkj->nki', D, p)
        setze(o, (p + ort[:, None]).reshape(-1, 3))

    def _fall(self, p0, v0, g, hopp=0.0):
        """Flugbahn bis zum ersten Treffer: (Zeit, Ort, Richtung der getroffenen Fläche)."""
        dt = 1 / 400
        p, u = p0.copy(), v0.copy()
        tx0, tx1 = TOASTER[0] - TL / 2 - 0.2, TOASTER[0] + TL / 2 + 0.2
        ty0, ty1 = TOASTER[1] - TT / 2, TOASTER[1] + TT / 2
        for i in range(1, 900):
            alt = p.copy()
            p = p + u * dt
            u[2] -= g * dt
            if p[2] <= 0 and p[1] < HINTEN:
                return i * dt, v(p[0], p[1], 0), v(0, 0, 1)
            if tx0 < p[0] < tx1 and ty0 < p[1] < ty1 and p[2] < TH:
                if alt[1] <= ty0:
                    return i * dt, v(p[0], ty0, min(p[2], TH - 0.75)), v(0, -1, 0)
                if alt[2] >= TH:
                    return i * dt, v(p[0], np.clip(p[1], ty0 + 0.5, ty1 - 0.5), TH), v(0, 0, 1)
                return i * dt, p, None
            if -4.4 < p[0] < -1.1 and 3.9 < p[1] < 5.3 and p[2] < 6.4:
                return i * dt, v(p[0], 3.92 + 0.158 * (p[0] + 2.75), p[2]), v(0, -1, 0)
            if p[1] >= WAND - 0.1:
                return i * dt, v(p[0], WAND - 0.08, p[2]), v(0, -1, 0)
            if p[1] > HINTEN and p[2] < -2:
                return i * dt, p, None
        return 9.0, p, None

    def _krumenflug(self, t):
        s = t - 3.0
        zeige(self.krumen, s > 0)
        if s <= 0:
            return
        ort, m = [], []
        for i, ((te, pe, nr), p0, v0, r) in enumerate(zip(self.krbahn, self.kr0, self.krv, self.krr)):
            if s < te:
                p = p0 + v0 * s - v(0, 0, 31 * s * s)
            elif nr is None:
                p, r = pe, 1e-4
            else:
                # Ein kleiner Hüpfer, dann liegt er.
                u = s - te
                hz = eins((v0[0], v0[1], 0)) * min(1, np.hypot(*v0[:2]) / 5) * 0.35
                p = pe + hz * (1 - np.exp(-u * 9)) + v(0, 0, r * 0.5 + 0.22 * np.exp(-u * 14) * abs(np.sin(u * 30)))
            if i == 0:
                # Der Nachzügler kullert vom Toaster weg über die Platte aus.
                u = np.clip(s - 0.42, 0, 1.25)
                p = mische(p0 + v(0.5, -1.5, 0), v(-2.1, -2.6, 0), 1 - (1 - u / 1.25) ** 2) if s > 0.42 else v(0, 0, -5)
                p[2] = r * 0.6 if s > 0.42 else -5
            ort.append(p), m.append((r, r * 0.8, r * 0.65))
        D = np.stack([dreh(x=min(s, self.krbahn[i][0] if i else 1.7) * 900 * (1 - 0.3 * min(s, 1.7)), z=i * 47) for i in range(len(ort))])
        self._lege(self.krumen, 'flugkruemel', np.array(ort), np.array(m), D)

    def _tropfenflug(self, t):
        s = t - self.PLATSCH
        zeige(self.tropfen, s > 0)
        if s <= 0:
            return
        ort, m, D = [], [], []
        for i, ((te, pe, nr), p0, v0, r) in enumerate(zip(self.spbahn, self.sp0, self.spv, self.spr)):
            d = np.eye(3)
            if s < te:
                p = p0 + v0 * s - v(0, 0, 31 * s * s)
                u = v0 - v(0, 0, 62 * s)
                lang = 1 + min(1.8, np.linalg.norm(u) * 0.06) * (0.4 + (i * 0.618) % 1)
                z = eins(u)
                x = eins(np.cross(z, (0.3, 1, 0.1)))
                d = np.stack([x, np.cross(z, x), z], 1)
                k = (r / lang ** 0.5, r / lang ** 0.5, r * lang)
            elif nr is None:
                p, k = pe, (1e-4,) * 3
            else:
                u = s - te
                breit = 1 + 0.75 * (1 - np.exp(-u * 30))
                p, k = pe.copy(), (r * breit, r * breit * 0.9, r * 0.42)
                if nr[1] < 0:
                    d = dreh(x=90)
                    # An Chrom und Fliesen kriecht es langsam herunter und zieht eine Nase.
                    weg = min(0.9, r * 3.0) * (1 - np.exp(-u * 0.5)) * (r > 0.08)
                    p[2] = max(0.35, p[2] - weg)
                    k = (r * breit * 0.9, r * (breit + 2.2 * weg), r * 0.4)
                else:
                    d = dreh(z=i * 61)
                # Was im Weg der Schüssel liegt oder unter ihr, sieht man nicht.
                if nr[2] > 0 and np.hypot(*(p[:2] - SCHUESSEL[:2])) < 0.9:
                    k = (1e-4,) * 3
            ort.append(p), m.append(k), D.append(d)
        self._lege(self.tropfen, 'tropfen', np.array(ort), np.array(m), np.array(D))

    PLATSCH = 5.2

    def _krone(self, t):
        """Der Sahnekranz im ersten Augenblick: zusammenhängende Zungen, die aus der Schüssel schlagen."""
        s = t - self.PLATSCH
        an = 0.004 < s < 0.46
        zeige(self.krone, an)
        if not an:
            return
        rng = np.random.default_rng(31)
        teile = []
        for i in range(19):
            w = i / 19 * 2 * np.pi + rng.uniform(-0.13, 0.13)
            weit, hoch = rng.uniform(2.2, 4.6), rng.uniform(9.5, 17)
            basis = v(np.cos(w) * (0.5 + 0.9 * min(s, 0.3)), np.sin(w) * (0.5 + 0.9 * min(s, 0.3)), 1.5)
            r0 = rng.uniform(0.13, 0.2) * (1 - 0.75 * stufe(0.1, 0.44, s))
            vor = None
            for k in range(7):
                # Je höher auf der Zunge, desto früher losgeflogen.
                q = s * (k / 6) ** 0.9
                p = basis + v(np.cos(w) * weit * q, np.sin(w) * weit * q, hoch * q - 36 * q * q)
                p[2] = max(p[2], 1.32)
                r = r0 * (1 - 0.55 * k / 6) + (0.045 if k == 6 else 0)
                if vor is not None:
                    teile.append((vor[0], p, vor[1], r))
                vor = (p, r)

        def feld(P):
            d = np.full(P.shape[:-1], 9.0)
            for a, b, ra, rb in teile:
                d = weich(d, kapsel(P, a, b, ra, rb), 0.12)
            return d
        p, f = netz_aus_feld(feld, (-2.9, -2.9, 1.1), (2.9, 2.9, 4.2), 0.062)
        m = self.krone.data
        m.clear_geometry()
        m.from_pydata(p.tolist(), [], f.tolist())
        m.polygons.foreach_set('use_smooth', np.ones(len(m.polygons), bool))
        m.update()
        merke(self.krone, 'ruhe', p)

    # ------------------------------------------------------------ ein Bild

    def _mensch(self, t):
        oben = TOASTER + (0, -0.13, TH + 0.015)
        zeige_ = True
        daumen = False
        if t < 3.0:
            x = float(kurve(t, [(0, 1.3), (0.6, 0.35)])) if t < 0.6 else 0.35
            x = 1.25 - 0.9 * min(1, t / 0.6)
            gang = 1 - float(stufe(0.5, 0.62, t))
            ph = t / 0.4 * 2 * np.pi
            gier = float(kurve(t, [(0.42, -72), (0.72, -42), (1.5, -42), (1.85, -4), (2.45, -4), (2.7, -40)]))
            p = dict(fuss_l=(0.06, -0.13 * np.sin(ph) * gang, 0.07 * max(0, np.cos(ph)) * gang), fuss_r=(-0.06, 0.13 * np.sin(ph) * gang, 0.07 * max(0, -np.cos(ph)) * gang))
            hz = 0.45 + 0.012 * np.cos(2 * ph) * gang
            # Wie weit vorgebeugt: erst neugierig, dann ganz tief.
            b = float(kurve(t, [(0.6, 0), (0.95, 0.74), (1.5, 0.76), (1.85, 0)])) + float(kurve(t, [(2.55, 0), (2.9, 1.05)]))
            ruf = float(kurve(t, [(0.82, 0), (0.98, 1), (1.45, 1), (1.65, 0)]))
            zuck = float(kurve(t, [(1.95, 0), (2.12, 1), (2.36, 1), (2.52, 0)]))
            kam = float(kurve(t, [(1.75, 0), (1.95, 1), (2.45, 1), (2.6, 0)]))
            w = R(66 * b)
            r = v(0, -np.sin(w), np.cos(w))
            hf = v(0, 0.17 * b, hz - 0.03 * b)
            kopfmitte = hf + r * 0.3 + v(0, -0.06 * b, 0.19 * (1 - 0.25 * b))
            schw = 0.13 * np.sin(ph) * gang
            hl, hr = v(0.17, schw, 0.37), v(-0.17, -schw, 0.37)
            # An die Oberschenkel gestützt, wenn er sich beugt; beim Rufen als Trichter vor dem Mund.
            hl, hr = mische(hl, v(0.12, -0.11, 0.36), min(1, b * 1.3)), mische(hr, v(-0.12, -0.11, 0.36), min(1, b * 1.3))
            m = kopfmitte + v(0, -0.17, -0.13)
            hl, hr = mische(hl, m + (0.1, 0, 0.0), ruf), mische(hr, m + (-0.1, 0, 0.0), ruf)
            hl, hr = mische(hl, v(0.33, -0.13, 0.66), zuck), mische(hr, v(-0.33, -0.13, 0.66), zuck)
            p.update(huefte=hf + (0, 0, 0.015 * zuck), rumpf=r, hand_l=hl, hand_r=hr, kopf=(kam * 9 + 10 * (1 - min(1, t / 0.5)) * -1, -26 * b + 24 * kam + 6, 9 * zuck), auge=1.05 + 0.15 * zuck - (0.95 if 2.28 < t < 2.36 else 0), blick=(0, -0.7 * b + 0.4 * kam), braue=0.3 + 1.0 * zuck, sorge=0.4 * zuck, mund=(mische(1.0, 0.7, max(ruf, zuck)), mische(0.6, -0.15, zuck), 0.95 * ruf * (0.75 + 0.25 * np.sin(t * 38))))
            M = lage(oben + (x, 0, 0), dreh(z=gier), GROSS)
        elif t < self.PLATSCH:
            s = t - 3.0
            # Die Scheibe trifft ihn nach einem Wimpernschlag von unten; oben hinaus bis 3,25.
            hoch = max(0, s - 0.012) * 36 - 24 * s * s
            auf_ = float(stufe(0, 0.07, s))
            w = R(66 * (1 - auf_) - 8 * auf_)
            ru = s * 52
            p = dict(huefte=(0, 0.1 * (1 - auf_), 0.45), rumpf=(0, -np.sin(w), np.cos(w)), hand_l=(0.42, 0.08 * np.sin(ru), 0.74 + 0.16 * np.cos(ru)), hand_r=(-0.42, 0.08 * np.sin(ru + 2), 0.74 + 0.16 * np.cos(ru + 2)), fuss_l=(0.24, -0.06 + 0.05 * np.sin(ru * 0.7), 0.06), fuss_r=(-0.24, -0.02 - 0.05 * np.sin(ru * 0.7), 0.04), kopf=(4, -26 * (1 - auf_) + 20 * auf_, 0), auge=1.4, braue=1.4, sorge=0.8, mund=(0.85, 0, 1.25), fuss_kipp=(25, 25))
            M = lage(oben + (0.35, 0, hoch), dreh(z=-40 + 36 * auf_) @ dreh(x=-7 * auf_, y=5 * auf_), GROSS)
            if s > 0.34:
                # Fällt kopfüber und senkrecht, kurz vor dem Platsch im Bild.
                u = self.PLATSCH - t
                M = lage(SCHUESSEL + (0.02, 0.0, 2.8 + 62 * u), dreh(z=-20) @ dreh(x=180), 1.85)
                zeige_ = u < 0.2
        else:
            s = t - self.PLATSCH
            tief = 3.0 - 0.42 * np.exp(-s * 7) * np.cos(s * 15)
            zieh = float(stufe(8.75, 9.0, t))
            kraft = np.exp(-max(0, s - 0.25) * 2.6) * (1 - float(stufe(0.95, 1.15, s))) + 0.75 * zieh
            ph = 2 * np.pi * (5.2 * s - 1.3 * min(s, 1.1) ** 2)
            p = dict(huefte=(0, 0, 0.45), hand_l=(0.3, -0.1, 0.9), hand_r=(-0.3, -0.05, 0.9), knie=(0, -1, 0.15),
                     fuss_l=(0.1, -0.08 - 0.17 * kraft * np.sin(ph), 0.05 + 0.15 * kraft * (0.5 + 0.5 * np.cos(ph))), fuss_r=(-0.1, 0.02 + 0.17 * kraft * np.sin(ph + 0.4), 0.03 + 0.15 * kraft * (0.5 - 0.5 * np.cos(ph))), fuss_kipp=(-28, -18))
            arm = float(kurve(t, [(6.45, 0), (6.62, 1.12), (6.72, 1.0)]))
            daumen = arm > 0.02
            if daumen:
                p['hand_l'] = mische(v(0.26, -0.24, 0.92), v(0.33, -0.32, 0.415), arm)
                p['ell_l'] = (1, -0.4, 0.6)
            M = self.schuessellage @ lage((0.02, 0, tief), dreh(z=-20 + 4 * np.sin(ph) * kraft) @ dreh(x=180), 1.85)  # in der Sahne größer als auf dem Toaster, sonst sind es nur Striche
        self.mensch.zeige(True)
        self.menschlage(M, **p)
        alles = [*self.mensch.alle, self.haar.o, self.schal.o, *[f.o for f in self.flaum]]
        if not zeige_:
            for o in alles:
                zeige(o, False)
        else:
            for o in (self.haar.o, self.schal.o, *[f.o for f in self.flaum]):
                zeige(o, True)
        zeige(self.daumen, daumen)
        if daumen:
            zeige(self.mensch.haende[0], False)
            o = np.array(self.mensch.haende[0].matrix_world)[:3, 3]
            stelle(self.daumen, lage(o + (0, 0, 0.055), dreh(z=12, y=4 * np.sin(t * 5)), 2.35))

    def _sahne(self, t):
        s = t - self.PLATSCH
        h = self.schuessel.form.copy()
        if s > 0:
            r = np.hypot(self.schuessel.x - 0.02, self.schuessel.y)
            auf_ = float(stufe(0, 0.06, s))
            welle = 0.22 * np.exp(-s * 5.5) * np.sin((r - s * 3.2) * 7.5) * np.exp(-r * 0.4)
            trichter = np.exp(-(r / 0.36) ** 2) * (0.24 - 0.75 * np.exp(-s * 6))
            wulst = 0.13 * np.exp(-((r - 0.55) / 0.2) ** 2)
            x, y = self.schuessel.x, self.schuessel.y
            unruhe = 0.07 * np.sin(x * 6 + y * 3) * np.sin(y * 7 - x * 2)
            h = h * 1 + auf_ * (welle + trichter + wulst + unruhe - 0.05)
            arm = float(stufe(6.43, 6.6, t))
            if arm:
                a = np.array(self.mensch.haende[0].matrix_world)[:3, 3] - self.schuessellage[:3, 3]
                h += arm * 0.1 * np.exp(-(np.hypot(x - a[0], y - a[1]) / 0.13) ** 2)
        self.schuessel.lege(h)

    def _loeffel(self, t):
        from mathutils import Matrix
        A = lage(SCHUESSEL + (0.72, -0.5, 1.58), dreh(z=-62) @ dreh(x=23))
        B = lage(SCHUESSEL + (1.75, -1.55, 0.25), dreh(z=-55) @ dreh(x=-3.2))
        u = np.clip((t - 5.86) / 0.24, 0, 1)
        hopp = 0.1 * np.exp(-max(0, t - 5.2) * 9) * abs(np.sin((t - 5.2) * 22)) * (t > 5.2) * (u == 0)
        if u <= 0:
            M = A.copy()
            M[2, 3] += hopp
        else:
            qa, qb = Matrix(A.tolist()).to_quaternion(), Matrix(B.tolist()).to_quaternion()
            D = np.array(qa.slerp(qb, float(u ** 0.8)).to_matrix())
            p = mische(A[:3, 3], B[:3, 3], u)
            p[2] = A[2, 3] + 0.5 * u * 1.0 - (A[2, 3] + 0.5 - B[2, 3]) * u * u
            nach = t - 6.1
            if nach > 0:
                p[2] += 0.13 * np.exp(-nach * 11) * abs(np.sin(nach * 26))
                D = dreh(x=3.5 * np.exp(-nach * 10) * np.sin(nach * 40)) @ D
            M = lage(p, D)
        stelle(self.loeffel, M)

    def _alien(self, t):
        an = 7.25 < t < 9.48
        self.alien.zeige(an, an)
        for o in (self.hand.o, self.aermel.o, self.aermel.fell):
            zeige(o, 8.25 < t < 9.47)
        if not an:
            return
        hoch = float(kurve(t, [(7.28, -4.9), (8.0, 3.35), (8.85, 3.45), (9.46, -5.2)]))
        fort = float(stufe(8.8, 9.45, t))
        auge = float(kurve(t, [(8.13, 0), (8.2, 1), (8.4, 1), (8.5, 0)]))
        nei = float(kurve(t, [(7.7, 0), (8.05, 1)])) - 1.3 * float(kurve(t, [(8.1, 0), (8.24, 1), (8.4, 1), (8.6, 0)]))
        x = 3.0 + 2.0 * fort
        M = lage((x, 10.6 - 0.5 * nei, hoch), dreh(z=-3 + 5 * fort) @ dreh(x=3 + 6 * nei) @ dreh(y=3 - 2 * nei), 1.1)
        lid = 0.02 + 0.98 * np.exp(-((t - 8.1) / 0.055) ** 2)
        # Der Blick hängt an der Schüssel.
        sch = mische(self.schuessellage[:3, 3] + (0, 0, 2), np.array(self.kam.location), auge)
        r = eins(np.linalg.inv(M[:3, :3]) @ (sch - M[:3, 3]))
        bl = (np.degrees(np.arctan2(r[0], -r[1])), np.degrees(np.arcsin(r[2])))
        self.alien.leibort(lage((x, 11.9, hoch - 3.5)))
        self.alien.stelle(M, blick=(float(np.clip(bl[0], -28, 28)), float(np.clip(bl[1], -17, 20))), lid=float(np.clip(lid, 0, 1)), mund=(mische(0.55, 0.9, stufe(8.2, 8.6, t)), mische(0.12, 0.34, stufe(8.2, 8.6, t))), wippen=0.25 * np.sin(t * 7), nacken=(x, 11.8, hoch - 2.6))
        if t <= 8.25:
            return
        # Die ganze Hand legt sich von rechts um die Schüssel: Finger außen, Daumen über den Rand.
        S = self.schuessellage
        an_ = float(stufe(8.28, 8.72, t))
        weg = (1 - an_)
        ziel = auf(S, (1.5, 1.05, 1.22)) + v(2.6, 4.2, 3.4) * weg
        G = handlage((-0.22, -0.95, -0.2), (0.93, -0.2, 0.3), (0, 1.35, -0.55), ziel, 0.86, True)
        inv = np.linalg.inv(G)
        f = {}
        offen = {'zeige': (4, 10, 14, 10), 'ring': (-4, 12, 16, 12), 'daumen': (0, 8, 12, 10)}
        for k, q in (('zeige', (1.3, -0.98, 1.3)), ('ring', (1.2, -0.72, 0.78)), ('daumen', (0.98, 0.55, 1.62))):
            zu = loese(k, auf(inv, auf(S, q)), (0, 24, 28, 20))
            f[k] = tuple(mische(np.array(offen[k], float), np.array(zu), float(stufe(8.55, 8.74, t))))
        self.hand.stelle(G, f, auf(S, (6.6, 13.0, 2.0)) + v(0, 0, 1.5) * weg, True)
        self.aermel.stelle(self.hand.unterarm, 1.55 * 0.86, 0.86)

    def bild(self, n):
        """n darf krumm sein: Für die Bewegungsunschärfe werden Zwischenzeiten gerechnet."""
        t = n / FPS
        for s, _ in Stoff.takte:
            s.default_value = 3.0
        for w in Hand.falten:
            w.default_value = 0.3
        # Toaster: ruckt beim Auslösen und wackelt aus.
        s = t - 3.0
        wa = np.exp(-max(0, s) * 8) * (s > 0)
        T = lage(TOASTER + (0.03 * wa * np.sin(s * 70), 0, 0.09 * wa * abs(np.sin(s * 30))), dreh(x=1.5 * wa * np.sin(s * 55), y=1.2 * wa * np.sin(s * 47)))
        he = float(stufe(0, 0.03, s)) + 0.12 * wa * np.sin(s * 80)
        self.toaster.stelle(T, he)
        # Scheiben: hinaus, scheinbar schwerelos, zurück. Die hintere bleibt schief hängen.
        for i, (o, y) in enumerate(zip(self.toast, SCHLITZ_Y)):
            dauer, hoch = (0.45, 2.75) if i == 0 else (0.4, 2.2)
            u = np.clip(s / dauer, 0, 1)
            z = 0.72 + hoch * 4 * u * (1 - u) * (s > 0) + (0.3 if i == 0 else 0.95) * u
            wi = (5 if i == 0 else -13) * u + (7 * np.sin(u * np.pi) if i == 0 else 0)
            nach = max(0, s - dauer)
            z += 0.12 * np.exp(-nach * 16) * abs(np.sin(nach * 34)) * (nach > 0)
            stelle(o, T @ lage((0.05, y, z + 1.2), dreh(y=wi) @ dreh(x=(3 if i else -2) * u)) @ lage((0, 0, -1.2)))
        zug = float(stufe(8.72, 9.46, t)) ** 1.6
        self.schuessellage = lage(SCHUESSEL + self.ZIEHEN * zug + (0, 0, 0.05 * np.exp(-max(0, t - 5.2) * 12) * abs(np.sin((t - 5.2) * 30)) * (t > 5.2)))
        da = t < 9.47
        self.schuessel.stelle(self.schuessellage)
        for o in (self.schuessel.schale, self.schuessel.sahne):
            zeige(o, da)
        self._mensch(t)
        if not da:
            self.mensch.zeige(False)
            for o in (self.haar.o, self.schal.o, self.daumen, *[f.o for f in self.flaum]):
                zeige(o, False)
        self._sahne(t)
        self._loeffel(t)
        self._krumenflug(t), self._tropfenflug(t), self._krone(t)
        stelle(self.krone, lage(SCHUESSEL))
        # Spur: Kleckse bleiben zurück, sobald die Schüssel über sie weggerutscht ist.
        zeige(self.spur, zug > 0.02)
        frei = stufe(0.0, 0.05, zug - self.spurs - 0.17)
        m = self.spurr[:, None] * frei[:, None] * np.array([[2.1, 0.75, 0.25]])
        self._lege(self.spur, 'spur', self.spurort, np.maximum(m, 1e-4), np.repeat(dreh(z=32)[None], self.nspur, 0))
        self._alien(t)
        bpy.context.view_layer.update()
