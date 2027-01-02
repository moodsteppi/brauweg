"""Das Drehbuch: baut die Szene einmal und stellt sie für ein beliebiges Bild. Jedes Bild hängt nur von seiner Nummer ab.

E1 Karton hinstellen · E2 Bett · E3 Decke · E4 Kissen · E5 noch einmal · E6 Lichterkette · E7 Nacht · E8 wach · E9 Deckel
"""
import os
import numpy as np
import bpy
from mathutils import Vector
from grund import *
from hand import Hand, Aermel, hautstoff, strickstoff, handlage, zange, loese, kuppe, kette, LOCKER
from mensch import Mensch, sitzend
from alien import Alien
from kulisse import *
import bettszene as bs
import stoffrechner as sr

FPS = 12
GRENZEN = [0, 36, 72, 91, 113, 131, 163, 210, 233, 276]
HIER = os.path.dirname(os.path.abspath(__file__))


def einstellung(n):
    return max(i for i in range(9) if n >= GRENZEN[i]) + 1


def flaeche(name, ort, ziel, groesse, farbe):
    l = bpy.data.lights.new(name, 'AREA')
    l.shape, l.size, l.color = 'DISK', groesse, farbe
    o = bpy.data.objects.new(name, l)
    bpy.context.scene.collection.objects.link(o)
    richte(o, ort, ziel)
    return o


def richte(o, ort, ziel, roll=0.0):
    o.location = ort
    q = (Vector(ziel) - Vector(ort)).to_track_quat('-Z', 'Y')
    if roll:
        from mathutils import Quaternion
        q = q @ Quaternion((0, 0, 1), R(roll))
    o.rotation_mode = 'QUATERNION'
    o.rotation_quaternion = q


class Szene:
    def __init__(self):
        bpy.ops.wm.read_factory_settings(use_empty=True)
        sc = bpy.context.scene
        self.sc = sc
        sc.world = bpy.data.worlds.new('welt')
        sc.world.use_nodes = True
        self.himmel = sc.world.node_tree.nodes['Background']
        Stoff.takte.clear(), Stoff.alle.clear()
        self.haut, self.strick = hautstoff(), strickstoff()
        # Von vorn gesehen: L links im Bild, R rechts. Das Alien steht hinter dem Tisch.
        self.hand = {'R': Hand('hand-R', self.haut, True), 'L': Hand('hand-L', self.haut, False)}
        self.aermel = {'R': Aermel('aermel-R', self.strick), 'L': Aermel('aermel-L', self.strick)}
        self.mensch = Mensch()
        self.alien = Alien(self.haut, self.strick)
        self.band = bandstoff()
        self.karton = Karton()
        self.deckel = Deckel(self.karton)
        self.bett = Bett()
        self.kissen = Kissen()
        self.kette = Lichterkette(self.band)
        self.zimmer = Zimmer(self.band)
        self.tisch = Tisch(self.band)
        d = np.load(os.path.join(HIER, 'stoff.npz'))
        self.stoff = {k: d[k].astype(float) for k in d.files}
        self.karo = Tuch('karo', stoffmuster('karo'), sr.FORM, sr.HALB)
        self.punkt = Tuch('punkt', stoffmuster('punkt'), sr.FORM, sr.HALB)
        self.strahlen = self._strahlen()

        self.haupt = flaeche('haupt', (-9, -8, 13), (0, 0, 1), 4.5, (1, 0.8, 0.58))
        self.kante = flaeche('kante', (9, 10, 11), (0, 0, 1), 5, (1, 0.72, 0.45))
        self.fuell = flaeche('fuell', (8, -10, 7), (0, 0, 1), 8, (0.72, 0.83, 1))
        s = bpy.data.lights.new('sonne', 'SUN')
        s.angle = R(0.7)
        self.sonne = bpy.data.objects.new('sonne', s)
        sc.collection.objects.link(self.sonne)
        k = bpy.data.cameras.new('kamera')
        k.sensor_fit, k.sensor_height = 'VERTICAL', 36
        k.dof.use_dof = True
        k.dof.aperture_blades = 7
        self.kam = bpy.data.objects.new('kamera', k)
        sc.collection.objects.link(self.kam)
        sc.camera = self.kam
        self.kette.glas.leuchtet = True
        for s, g in (('tuch-karo', '#d99a88'), ('tuch-punkt', '#76a89d'), ('alienhaut', '#6b3a70')):
            for x in Stoff.alle:
                if x.m.name == s:
                    x.grund = g
        Stoff.vereinfachen()
        for m in bpy.data.materials:
            m.cycles.emission_sampling = 'NONE'

    # ------------------------------------------------------------ Helfer

    def kamera(self, ort, ziel, linse, scharf, offen=0.05, roll=0.0):
        z = self.zittern.normal(0, 1, 6)
        ort = np.asarray(ort, float) + z[:3] * 0.0022
        richte(self.kam, ort, np.asarray(ziel, float) + z[3:] * 0.0022, roll)
        k = self.kam.data
        k.lens = linse
        # Abstand entlang der Blickachse, offen = Halbmesser der Blende in Einheiten.
        a = eins(np.asarray(ziel, float) - ort)
        k.dof.focus_distance = float((np.asarray(scharf, float) - ort) @ a)
        k.dof.aperture_fstop = linse / 1000 / (2 * offen)
        k.clip_start, k.clip_end = 0.05, 200

    def licht(self, haupt=5200, kante=1500, fuell=900, himmel=0.22, farbe=(0.55, 0.62, 0.8)):
        f = 1 + self.zittern.normal(0, 0.006)
        self.haupt.data.energy, self.kante.data.energy, self.fuell.data.energy = haupt * f, kante, fuell
        for o, w in ((self.haupt, haupt), (self.kante, kante), (self.fuell, fuell)):
            zeige(o, w > 0)
        self.himmel.inputs[0].default_value = (*farbe, 1)
        self.himmel.inputs[1].default_value = himmel
        zeige(self.sonne, False)

    def greif(self, s, M, finger, ellbogen, ab=1.55, nah=False):
        """Stellt eine Hand samt Ärmel. Das Zittern kommt vom Animator, der sie zwischen zwei Bildern anfasst."""
        M = M.copy()
        M[:3, 3] += self.zittern.normal(0, 0.006, 3)
        finger = {f: tuple(np.add(w, self.zittern.normal(0, 0.5, 4))) for f, w in {**LOCKER, **finger}.items()}
        self.hand[s].stelle(M, finger, ellbogen, nah)
        g = float(np.linalg.norm(M[:3, 1]))
        self.aermel[s].stelle(self.hand[s].unterarm, ab * g, g)
        if nah:
            for w in Hand.falten:
                w.default_value = 0.22
        for o in (self.hand[s].o, self.aermel[s].o, self.aermel[s].fell):
            zeige(o, True)

    def bettort(self, M=None):
        self.bett.stelle(lage(BETT) if M is None else M)

    def kissenlage(self, M=None):
        return (lage(BETT) if M is None else M) @ lage((-0.55, 0, self.bett.oben + Kissen.HALB[2] * 0.8), dreh(y=-7))

    def _strahlen(self):
        """Lichtbahnen hinter den Luftlöchern der linken Wand: leuchtende Hüllen, die nach unten verblassen."""
        self.strahlrichtung = eins((3.6, 1.15, -1.95))
        s = Stoff('strahl', '#000000')
        b = s.b
        kl = s.k('ShaderNodeEmission')
        du = s.k('ShaderNodeBsdfTransparent')
        add = s.k('ShaderNodeAddShader')
        lw = s.k('ShaderNodeLayerWeight', Blend=0.5)
        dicht = s.rechne('POWER', s.rechne('SUBTRACT', 1.0, lw.outputs['Facing']), 2.6)
        fall = s.rechne('MULTIPLY', s.spanne(s.wert('weit'), 0.0, 1.0, 1.0, 0.5), s.spanne(s.wert('weit'), 0.86, 1.0, 1.0, 0.0))
        staub = s.spanne(s.rauschen(1.6, stufen=4, lebt=0.35), 0.25, 0.8, 0.55, 1.25)
        self.strahlkraft = s.k('ShaderNodeMath', operation='MULTIPLY')
        b.links.new(s.rechne('MULTIPLY', s.rechne('MULTIPLY', dicht, fall), staub), self.strahlkraft.inputs[0])
        kl.inputs['Color'].default_value = (0.62, 0.8, 1, 1)
        b.links.new(self.strahlkraft.outputs[0], kl.inputs['Strength'])
        b.links.new(kl.outputs[0], add.inputs[0]), b.links.new(du.outputs[0], add.inputs[1])
        b.links.new(add.outputs[0], s.aus.inputs['Surface'])
        aus = []
        for y in np.arange(-BY + 0.7, BY - 0.4, LOCH_AB)[3:]:  # die vorderen liefen der Kamera durchs Bild
            a = v(-BX, y, LOCH_Z)
            lang = (LOCH_Z - BODEN) / -self.strahlrichtung[2]
            if 0.3 < y < 1:  # dieser trifft sein Gesicht und endet dort
                lang = (LOCH_Z - 1.15) / -self.strahlrichtung[2]
            lang = min(lang, (BY - 0.03 - y) / self.strahlrichtung[1])
            n, e = 24, 28
            L = a + self.strahlrichtung * np.linspace(0, lang, n)[:, None]
            _, u, w = rahmen(L, (0, 1, 0))
            c = np.linspace(0, 2 * np.pi, e, endpoint=False)
            p = (L[:, None] + LOCH_R * 0.96 * (u[:, None] * np.cos(c)[None, :, None] + w[:, None] * np.sin(c)[None, :, None])).reshape(-1, 3)
            f = [(i * e + j, i * e + (j + 1) % e, (i + 1) * e + (j + 1) % e, (i + 1) * e + j) for i in range(n - 1) for j in range(e)]
            o = netz('strahl', p, f, s.m)
            merke(o, 'weit', np.repeat(np.linspace(0, 1, n), e))
            o.visible_shadow = o.visible_diffuse = o.visible_glossy = False
            aus.append(o)
        return aus

    # ------------------------------------------------------------ ein Bild

    def bild(self, n):
        t = n / FPS
        self.zittern = np.random.default_rng(1000 + n)
        for w in Hand.falten:
            w.default_value = 1.0
        for o in self.karton.rechts:
            o.visible_camera = True
        for s, lebt in Stoff.takte:
            s.default_value = float(3 + self.zittern.uniform(-1, 1) * lebt)
        # Grundzustand: alles fort, jede Einstellung holt sich, was sie braucht.
        for s in 'LR':
            for o in (self.hand[s].o, self.aermel[s].o, self.aermel[s].fell):
                zeige(o, False)
        self.alien.zeige(False, False)
        self.karton.zeige(True)
        self.karton.stelle(np.eye(4))
        for x in (self.deckel, self.bett, self.kissen, self.kette, self.zimmer):
            x.zeige(False)
        self.mensch.zeige(True)
        self.tisch.zeige(True, True)
        self.tisch.gl.p.inputs['Emission Strength'].default_value = 9
        for o in (self.karo.o, self.punkt.o, *self.strahlen):
            zeige(o, False)
        self.kette.leuchte(0)
        for o in self.kette.lichter:
            zeige(o, False)
        self.sc.view_settings.exposure = 0
        self.licht()
        e = einstellung(n)
        getattr(self, f'e{e}')(t)
        bpy.context.view_layer.update()
        return e

    def e1(self, t):
        """Zwei riesige Hände stellen den leeren Karton auf den Tisch; der Mensch sitzt auf der Garnrolle und schaut hoch."""
        hoch = float(kurve(t, [(0, 0.95), (0.25, 0.9), (1.15, 0.03), (1.25, 0)]))
        kipp = float(kurve(t, [(0, 4.5), (0.9, 2.5), (1.25, 0)]))
        gier = float(kurve(t, [(0, 66), (1.2, 70), (1.9, 70), (2.5, 72.5)]))
        K = lage((0.25, 3.3, hoch), dreh(z=gier) @ dreh(x=kipp * 0.4, y=-kipp))
        self.karton.stelle(K)
        weg = stufe(2.3, 3.1, t)
        tapp = 0.10 * np.sin(np.clip((t - 1.45) / 0.22, 0, 2) * np.pi) ** 2 * (1.45 < t < 1.89)
        for s, q in (('L', 1), ('R', -1)):
            rechts = s == 'R'
            x0 = -2.1 if s == 'L' else -1.7
            an = K[:3, :3] @ v(0, q, 0)
            vor = K[:3, :3] @ eins((-1, 0, -0.34 + 0.2 * weg))
            ziel = auf(K, (x0, q * (BY + DICK), BH - 1.25)) + an * (0.02 + 0.85 * weg + tapp) + v(0, 0.5, 1.0) * weg * 1.2
            M = handlage(vor, an, (0, 1.15, -0.55), ziel, 1, rechts)
            # Der Daumen liegt über dem Rand, die Finger an der Wand.
            inv = np.linalg.inv(M)
            rand = auf(inv, auf(K, (x0 - 0.55, q * (BY + DICK * 0.5), BH + 0.03)))
            if not rechts:
                rand = rand * (-1, 1, 1)
            d = np.array(loese('daumen', rand, (0, 18, 24, 20)))
            f = {'daumen': tuple(mische(d, np.array(LOCKER['daumen'], float), weg)), 'zeige': (2, 5 + 12 * weg, 7 + 12 * weg, 5 + 9 * weg), 'ring': (-3, 7 + 14 * weg, 8 + 12 * weg, 6 + 9 * weg)}
            self.greif(s, M, f, (-3.6 if s == 'L' else 4.4, 15, 6.4))
        self.alien.leibort(lage((0.3, 16.0, 9.6), mass=1.25))
        self.alien.zeige(False, True)
        # Zuckt beim Aufsetzen zusammen, dann lehnt er sich vor.
        ruck = np.exp(-max(0, t - 1.2) * 5) * (t > 1.2)
        huepf = 0.05 * ruck * abs(np.sin((t - 1.2) * 16))
        nick = float(kurve(t, [(0, 30), (1.1, 20), (1.5, 17), (2.3, 21), (3, 30)])) + 8 * ruck
        gierk = float(kurve(t, [(0, 8), (1.2, 2), (2.2, 14), (3, 24)]))
        M = lage(self.tisch.sitz + (0.11, -0.28, 0.79 + huepf), dreh(z=20))
        self.mensch.stelle(M, **sitzend(0, baumeln=t * 4, kopf=(gierk, nick, 5 * np.sin(t * 1.3)), rumpf=(0.05, 0.06 - 0.1 * ruck, 1), auge=1.12 + 0.2 * ruck, blick=(0.5, 0.7), braue=0.7 + ruck, sorge=0.35, mund=(0.55, 0.2, 0.45 + 0.4 * ruck)))
        c = stufe(0, 3, t)
        self.licht(6400, 2600, 2600, 0.24)
        self.kamera((-1.4 + 0.35 * c, -11.9 + 0.35 * c, 3.3 - 0.1 * c), (-0.85, -4.0, 1.75), 23.5, self.tisch.sitz + (0.1, 0, 1.3), 0.05)

    def e2(self, t):
        """Blick in den Karton: Das Bett kommt von oben, dann schiebt ein Finger es an die Wand."""
        self.zimmer.zeige(True)
        runter = float(kurve(t, [(3.0, 3.1), (3.15, 2.9), (4.05, 0.0)]))
        quer = float(kurve(t, [(3.0, 1.3), (4.05, 0.62), (4.75, 0.62), (5.35, 0.0)]))
        gier = float(kurve(t, [(3.0, -14), (4.05, -7), (4.75, -7), (5.35, 0)]))
        B = lage(BETT + (quer, -0.25 * quer, runter), dreh(z=gier) @ dreh(y=3 * min(1, runter)))
        self.bett.zeige(True)
        self.bettort(B)
        gr = {'zeige': None}
        weit = 1.0
        f, m = zange(BETTMASS[1] + 0.03, 3.05, -1.15, 0.45, ring=(6, 80, 92, 64))
        los = stufe(4.12, 4.4, t)
        ellb = v(4.6, 9.5, 12.5)
        # Anfassen an den Längsseiten, der Daumen zur Kamera.
        M1 = handlage(eins(B[:3, :3] @ v(-0.25, 0.0, -1)), B[:3, :3] @ v(1, 0.0, -0.2), m, auf(B, (0.28, 0, BETTMASS[2] * 0.62)) + (0.25 * los, 0.1 * los, 1.35 * los), 1, True)
        auf_ = {k: tuple(mische(np.array(f[k], float), np.array(f[k], float) * (1, 0.55, 0.6, 0.7), los)) for k in f}
        # Danach ein ausgestreckter Zeigefinger am Fußende.
        zf = {'zeige': (0, 22, 20, 14), 'daumen': (0, 30, 34, 22), 'ring': (0, 58, 70, 44)}
        p = kuppe('zeige', zf['zeige'])
        raus = stufe(5.45, 6.0, t)
        an = stufe(4.4, 4.75, t)
        fuss = auf(B, (BETTMASS[0] / 2 + 0.15, 0.05, BETTMASS[2] * 0.72)) + v(0.5, -0.1, 0.5) * (1 - an) * 1.0 + v(1.5, 0.4, 1.9) * raus
        M2 = handlage((-0.62, -0.28, -0.72), (-0.62, 0.35, 0.72), p, fuss, 1, True)
        u = stufe(4.38, 4.7, t)
        if u <= 0:
            M, fi = M1, auf_
        elif u >= 1:
            M, fi = M2, zf
        else:
            M = mische(M1, M2, u)
            q, _ = np.linalg.qr(M[:3, :3])
            M[:3, :3] = q * np.sign(np.sum(q * M[:3, :3], 0))
            fi = {k: tuple(mische(np.array(auf_[k], float), np.array(zf[k], float), u)) for k in zf}
        self.greif('R', M, fi, ellb)
        # Er weicht zurück, dann geht er neugierig näher.
        ru = float(kurve(t, [(3.0, 0.0), (3.6, 0.12), (4.1, 0.3), (4.9, 0.25), (5.8, -0.1)]))
        ge = np.sin(t * 11) * (stufe(4.9, 5.1, t) - stufe(5.6, 5.8, t))
        hop = 0.05 * np.exp(-max(0, t - 4.08) * 7) * (t > 4.08)
        self.mensch.stelle(lage((-1.65 - ru, -0.35 - ru * 0.4, BODEN + hop), dreh(z=55)), kopf=(float(kurve(t, [(3, -8), (4, -12), (5.3, 4)])), float(kurve(t, [(3, 36), (4.05, 6), (5, 2)])), 4), fuss_l=(0.07, -0.06 * ge, 0.03 * max(0, ge)), fuss_r=(-0.07, 0.06 * ge, 0.03 * max(0, -ge)), hand_l=(0.17, -0.13, 0.5), hand_r=(-0.17, -0.13, 0.5), auge=1.15, braue=0.8, mund=(0.7, 0.4, 0.3))
        c = stufe(3, 6, t)
        self.licht(6400, 900, 800, 0.2)
        self.kamera((-1.7 + 0.35 * c, -5.2, 8.9 - 0.35 * c), (-0.75, 0.6, 0.75), 40, BETT + (0, -0.4, 0.6), 0.06)

    def _tuchhand(self, s, ort, rechts, auf_=0.0, ein=0.0):
        f, m = zange(0.07 + 0.5 * auf_, 3.55, -0.85, 0.5, ring=(8 - 12 * ein, 18 + 48 * ein, 24 + 52 * ein, 20 + 26 * ein))
        q = 1 if rechts else -1
        M = handlage((-0.35 * q, -0.3, -0.9), (0.35 * q, -0.9, 0.2), m, ort, 1, rechts)
        self.greif(s, M, f, (5.5 * q, 9, 11))

    def e3(self, t):
        """Kariert oder gepunktet? Der karierte Flicken wird es und legt sich über das Bett."""
        u = t - 6.0
        b = min(19, int(round(u * FPS)))
        self.karton.zeige(True, vorn=False)
        self.bett.zeige(True), self.bettort(), self.zimmer.zeige(True)
        self.kissen.zeige(True), self.kissen.stelle(self.kissenlage())
        for tuch, k in ((self.karo, 'karo'), (self.punkt, 'punkt')):
            zeige(tuch.o, True)
            tuch.lege(self.stoff[k][b] + BETT)
        pk, pp = sr.weg(sr.WEG_KARO, min(u, 1.5)) + BETT, sr.weg(sr.WEG_PUNKT, u) + BETT
        los = stufe(1.48, 1.6, u)
        self._tuchhand('R', pk + (0, 0.03, 0.0 + 0.25 * los), True, los, float(stufe(0.6, 1.1, u)))
        self._tuchhand('L', pp + (0, 0.03, 0.0), False)
        self.mensch.stelle(lage((-1.5, 0.0, BODEN), dreh(z=70)), kopf=(float(kurve(u, [(0, 30), (0.5, 48), (0.9, 30), (1.5, 50)])), 22, 0), hand_l=(0.15, -0.16, 0.52), hand_r=(-0.15, -0.16, 0.52), auge=1.1, braue=0.6, mund=(0.9, 0.7, 0))
        c = stufe(0, 1.6, u)
        self.licht(4500, 900, 500, 0.18)
        self.kamera((0.05, -6.6 + 0.3 * c, 2.9 + 0.1 * c), (-0.05, 1.2, mische(1.85, 1.4, stufe(0.7, 1.45, u))), 34, (0, mische(-0.35, 1.1, stufe(0.8, 1.4, u)), 1.8), 0.075)

    def _decke(self, p=None):
        zeige(self.karo.o, True)
        self.karo.lege((self.stoff['liegt'] if p is None else p) + BETT)

    def _klopf(self, K, hoch, ort, vor, ruecken, ellb):
        """Die flache Hand über dem Kissen: zwei Finger nebeneinander und der Daumen, der Handrücken im Bild. Nie ein Finger allein."""
        f = {'zeige': (13, 9, 12, 9), 'ring': (-17, 11, 13, 9), 'daumen': (2, 14, 18, 12)}
        p = (kuppe('zeige', f['zeige']) + kuppe('ring', f['ring'])) / 2 + (0, -0.05, 0.05)
        z = auf(K, (ort[0], ort[1], Kissen.HALB[2] + hoch))
        self.greif('L', handlage(vor, ruecken, p, z, 0.8, False), f, ellb, nah=True)

    def e4(self, t):
        """Die flache Hand klopft das Kissen zurecht, es geht langsam wieder auf."""
        self.karton.zeige(True, vorn=False)
        self.bett.zeige(True), self.bettort(), self.zimmer.zeige(True), self._decke()
        K = self.kissenlage()
        hoch = float(kurve(t, [(7.58, 0.42), (7.75, 0.34), (8.25, -0.21), (8.5, -0.21), (8.95, 0.34), (9.4, 0.5)]))
        tief = max(0.0, -hoch) + 0.02 * (hoch < 0.02)
        if t > 8.5:
            tief = max(tief, 0.23 * np.exp(-(t - 8.5) * 2.3))
        self.kissen.zeige(True), self.kissen.stelle(K, (0.08, 0.04), tief, 0.3)
        self._klopf(K, hoch, (0.3, 0.14), (-0.72, -0.08, -0.69), (-0.69, -0.1, 0.72), (4.2, 5, 11))
        self.mensch.zeige(False)
        c = stufe(7.58, 9.4, t)
        self.licht(4600, 1300, 450, 0.17)
        z = auf(K, (0, 0, 0))
        self.kamera(z + (1.5 - 0.15 * c, -5.0 + 0.15 * c, 3.3), z + (0.95, 0, 0.75), 30, z + (0.3, -0.16, 0.2), 0.045)

    def e5(self, t):
        """Noch einmal, ganz vorsichtig; der Mensch schaut vom Bettrand zu."""
        self.karton.zeige(True, vorn=False)
        self.bett.zeige(True), self.bettort(), self.zimmer.zeige(True), self._decke()
        K = self.kissenlage()
        hoch = float(kurve(t, [(9.4, 0.3), (9.55, 0.24), (10.05, -0.07), (10.3, -0.075), (10.65, 0.14), (10.9, 0.2)]))
        tief = max(0.0, -hoch) + 0.015 * (hoch < 0.02)
        if t > 10.3:
            tief = max(tief, 0.09 * np.exp(-(t - 10.3) * 3))
        self.kissen.zeige(True), self.kissen.stelle(K, (0.0, 0.05), tief, 0.28)
        self._klopf(K, hoch, (0.25, 0.2), (-0.62, -0.3, -0.72), (-0.72, -0.1, 0.66), (4.0, 7, 11))
        nei = float(kurve(t, [(9.4, 0), (10.1, 1), (10.9, 0.8)]))
        self.mensch.stelle(lage(BETT + (0.3, -0.42, self.bett.oben + 0.045), dreh(z=-38)), **sitzend(0, baumeln=t * 3, kopf=(-26 - 6 * nei, 2 - 7 * nei, -7 * nei), rumpf=(-0.13 * nei, -0.1, 1), auge=1.08, blick=(-0.5, -0.3), braue=0.5 * nei, mund=(0.9, 0.9, 0), hand_l=(0.2, 0.05, 0.05), hand_r=(-0.2, -0.05, 0.05)))
        c = stufe(9.4, 10.9, t)
        self.licht(4600, 1400, 450, 0.17)
        self.kamera((-3.3 + 0.12 * c, -3.0, 2.7 - 0.1 * c), (-0.1, 1.6, 1.62), 33, (-0.5, 1.45, 1.1), 0.045)

    def e6(self, t):
        """Der letzte Streifen Klebeband hält die Lichterkette; sie geht an, der Mensch staunt."""
        self.karton.zeige(True, vorn=False)
        self.bett.zeige(True), self.bettort(), self.zimmer.zeige(True), self._decke()
        self.kissen.zeige(True), self.kissen.stelle(self.kissenlage())
        self.kette.zeige(True)
        an = float(np.interp(t, [12.16, 12.17, 12.25, 12.26, 12.33, 12.34, 12.42, 12.7], [0, 0.75, 0.75, 0.1, 0.1, 0.9, 0.8, 1]))
        self.kette.leuchte(an)
        x, z = Lichterkette.HAKEN[2]
        # Streicht den Streifen zweimal glatt.
        sx = float(kurve(t, [(10.9, -0.2), (11.35, 0.24), (11.5, 0.22), (11.95, -0.22), (12.1, -0.2)]))
        ab = float(kurve(t, [(10.9, 0.09), (11.0, 0.0), (11.38, 0.0), (11.45, 0.06), (11.55, 0.0), (11.92, 0), (12.5, 1.5)]))
        # Daumen und Zeigefinger drücken den Streifen gemeinsam an, der dritte Finger steht locker daneben.
        for o in self.karton.rechts:
            o.visible_camera = False
        zi = v(x + sx * 0.6, BY - 0.1 - ab * 0.55, z - sx * 0.15 + ab * 1.5)
        G = handlage((-0.1, 0.55, -0.83), (0, -0.83, -0.55), (0, 2.75, -0.95), zi, 0.8, False)
        inv = np.linalg.inv(G)
        f = {'ring': (-4, 22, 30, 22)}
        for k, q, start in (('zeige', -0.15, (4, 24, 32, 22)), ('daumen', 0.17, (8, 16, 20, 12))):
            f[k] = loese(k, auf(inv, zi + v(q, 0, 0)) * (-1, 1, 1), start)
        self.greif('L', G, f, (1.6, 2.6, 12), nah=True)
        b, M = self.kette.baender[2]
        lose = float(kurve(t, [(10.9, 1), (11.9, 0)]))
        stelle(b, M @ lage((0, 0, 0.03 * lose), dreh(y=-9 * lose)))
        st = stufe(12.2, 12.7, t)
        self.mensch.stelle(lage((0.95, 1.2, BODEN + 0.03 * abs(np.sin((t - 12.2) * 7)) * st * (t < 13)), dreh(z=mische(128, 112, st))), kopf=(mische(22, 4, st) + 9 * np.sin((t - 12.4) * 2.2) * st, mische(26, 24, st), 3 * np.sin(t * 2)), rumpf=(0, 0.06 * st, 1), hand_l=mische(v(0.17, -0.1, 0.4), v(0.13, -0.17, 0.62), st), hand_r=mische(v(-0.17, -0.1, 0.4), v(-0.13, -0.17, 0.62), st), auge=1.05 + 0.28 * st, braue=0.3 + 0.9 * st, sorge=0.3 * st, blick=(0, 0.6), mund=(mische(0.8, 0.75, st), 0.6, 0.75 * st))
        dim = 1 - 0.5 * an
        self.licht(3300 * dim, 500 * dim, 1000 * dim, 0.24 * dim)
        c = stufe(10.9, 13.6, t)
        w = 1 - float(stufe(11.5, 12.2, t))  # ab Bild 147 steht die Kamera wie zuvor
        self.kamera((3.6 - 0.25 * c + 1.9 * w, 1.0 + 0.05 * c - 0.5 * w, 1.25 + 0.5 * w), (0.2, 2.0, 1.62 + 0.6 * w), 25, mische(v(0.5, 2.8, 2.5), v(0.95, 1.2, 1.15), stufe(11.9, 12.5, t)), 0.035)

    def _nacht(self, t, kette=1.0):
        self.bett.zeige(True), self.bettort(), self.zimmer.zeige(True), self.kette.zeige(True)
        self.kette.leuchte(kette, 0.55)
        K = self.kissenlage()
        w = bs.winkel(t)
        self.kissen.zeige(True), self.kissen.stelle(K, (0.02, 0), 0.15 * float(stufe(50, 10, w)) + 0.02, 0.26)
        b = int(np.clip(round(t * FPS) - 163, 0, 112))
        self._decke(self.stoff['nacht'][b])

    def _bettmensch(self, t, **w):
        """Liegt oder sitzt im Bett. Sein Gesicht zeigt im Liegen nach oben; der Körper blickt zum Fußende (+x)."""
        r = bs.rumpf(t)
        # Der Mensch blickt nach −y; im Bett liegt er mit dem Blick nach +x, also um 90 Grad gedreht.
        G = lage(BETT + bs.HUEFTE, dreh(z=90))
        inv = np.linalg.inv(G[:3, :3])
        l, h = bs.haende(t)
        zu = lambda p: inv @ (p - bs.HUEFTE)
        a = w.pop('kopf', (0, 0, 0))
        nick = 90 - bs.winkel(t)
        p = dict(huefte=(0, 0, 0), rumpf=inv @ r, hand_l=zu(l), hand_r=zu(h), ell_l=(1, 0, -0.5), ell_r=(-1, 0, -0.5), zugedeckt=True, fuss_l=(0.07, -0.33, 0.02), fuss_r=(-0.07, -0.33, 0.02), fuss_kipp=(-70, -70), knie=(0, 0, 1))
        # Der Kopf folgt dem Rumpf fast ganz, im Liegen hebt ihn das Kissen an.
        p['kopf'] = (a[0], nick * 0.8 + a[1], a[2])
        return self.mensch.stelle(G, **{**p, **w})

    def e7(self, t):
        """Nacht. Nur die Lichterkette glimmt; über dem Rand wiegt sich das große Gesicht und summt."""
        self.karton.zeige(True, vorn=False)
        self.tisch.zeige(False, True)
        self.tisch.gl.p.inputs['Emission Strength'].default_value = 0.5
        self._nacht(t)
        zu = float(kurve(t, [(13.6, 0.55), (14.6, 0.55), (15.4, 0.25), (17.5, 0.2)]))
        self._bettmensch(t, kopf=(float(kurve(t, [(13.6, -30), (15.5, -52), (17.5, -46)])), -22, 0), auge=zu if zu > 0.3 else 0, zu=-0.8, mund=(0.8, 0.8, 0), sorge=0.3)
        takt = np.sin((t - 13.6) * 2 * np.pi / 2.0)
        M = lage((0.1 + 0.32 * takt, 5.75, 5.9 + 0.06 * np.cos((t - 13.6) * 2 * np.pi)), dreh(z=3 * takt) @ dreh(x=8) @ dreh(y=5.5 * takt), 0.84)
        self.alien.zeige(True, True)
        self.alien.leibort(lage((0, 7.1, 2.4), dreh(y=2 * takt), 0.95))
        summt = float(stufe(15.4, 15.7, t))
        self.alien.stelle(M, blick=(0, -25), lid=float(np.clip(0.46 + 0.08 * np.sin(t * 1.7) + 0.5 * np.exp(-((t - 14.9) / 0.12) ** 2), 0, 1)), mund=(mische(0.95, 0.78, summt) + 0.05 * summt * np.sin(t * 9), mische(0.42, 0.46, summt)), wippen=0.35 * np.sin((t - 13.9) * np.pi), nacken=(0, 7.0, 3.6))
        for s, x in (('L', -3.2), ('R', 3.2)):
            re = s == 'R'
            q = 1 if re else -1
            p = kuppe('zeige', (0, 42, 48, 26))
            tip = 0.05 * max(0, np.sin((t - 13.6) * 2 * np.pi + (0 if re else 2)))
            Mh = handlage((-0.1 * q, -0.97, 0.05), (0, 0.1, 1), (0, 1.85, -0.5), (x * 1.06 + 0.02 * takt, BY + 0.75, BH + 0.3), 1, re)
            self.greif(s, Mh, {'zeige': (0, 34 - tip * 200, 52, 30), 'ring': (0, 36, 52, 30), 'daumen': (20, 24, 28, 18)}, (x * 1.55, 9.5, 2.2))
        self.licht(0, 0, 0, 0.10, (0.28, 0.42, 1.0))
        # Mondlicht von rechts oben, ein Hauch warmes Licht von unten ins Gesicht.
        self._mond(2300)
        zeige(self.kante, True)
        richte(self.kante, (-1.5, -2.5, 5.2), (0, 5, 5.4))
        self.kante.data.energy, self.kante.data.size = 70, 2
        c = stufe(13.6, 17.5, t)
        self.kamera((0.35 - 0.3 * c, -5.9 + 0.7 * c, 2.75), (-0.2, 3.0, 2.68), 29.5, (-0.3, 3.2, 2.5), 0.04)

    def _mond(self, kraft, ort=(7, -5, 12), ziel=(0, 3, 3)):
        zeige(self.fuell, True)
        richte(self.fuell, ort, ziel)
        self.fuell.data.energy, self.fuell.data.color = kraft, (0.42, 0.58, 1)

    def bild_zurueck(self):
        """E7 bis E9 verstellen das Fülllicht; am Tag steht es wieder vorn rechts."""
        richte(self.fuell, (8, -10, 7), (0, 0, 1))
        self.fuell.data.color = (0.72, 0.83, 1)
        richte(self.kante, (9, 10, 11), (0, 0, 1))
        self.kante.data.size, self.kante.data.color = 5, (1, 0.72, 0.45)

    def e8(self, t):
        """Er liegt wach, setzt sich auf und schaut nach oben."""
        self.karton.zeige(True, vorn=False)
        self._nacht(t, 0.85)
        s = float(stufe(bs.AUF, bs.SITZ, t))
        oben = float(stufe(18.7, 19.0, t))
        bl = 1.0 - 0.95 * np.exp(-((t - 18.0) / 0.07) ** 2) - 0.95 * np.exp(-((t - 18.72) / 0.05) ** 2)
        KM = self._bettmensch(t, kopf=(mische(-46, -40, s), mische(-38, -12 + 30 * oben, s), mische(0, 5, s)), auge=max(0.05, 1.1 * bl + 0.12 * oben), blick=(-0.1, mische(0, 0.9, oben)), braue=0.3 + 0.7 * oben, sorge=0.5 + 0.5 * oben, mund=(0.62, mische(-0.1, -0.55, s), 0))
        k = KM[:3, 3]
        # Die Kamera hängt mit etwas Verzug am Kopf.
        r = mische(v(-0.84, 1.72, 0.95), v(-0.43, 1.72, 1.33), float(stufe(bs.AUF + 0.05, bs.SITZ + 0.15, t)))
        self.licht(0, 0, 0, 0.10, (0.28, 0.42, 1.0))
        self._mond(900, (5, -5, 11), (0, 1.5, 1))
        c = stufe(17.5, 19.4, t)
        self.kamera(r + (1.45 - 0.12 * c, -1.62 + 0.15 * c, 0.22), r + (0.05, 0, -0.02), 50, k + (0.1, -0.14, 0.02), 0.032)

    def e9(self, t):
        """Von innen nach oben: Der Deckel schiebt sich über den Karton. Danach nur noch Licht durch die Luftlöcher."""
        zu = 21.3
        aus = float(np.interp(t, [zu, zu + 0.1, zu + 0.35], [1, 0.25, 0]))
        self._nacht(t, 0.8 * aus + 0.0)
        schub = float(kurve(t, [(19.4, 7.9), (19.6, 7.6), (20.9, 0.12), (zu - 0.06, 0.0)]))
        hoehe = float(kurve(t, [(19.4, 1.1), (20.85, 0.62), (zu - 0.14, 0.5), (zu, 0.0)]))
        ruck = 0.035 * np.exp(-max(0, t - zu) * 9) * np.sin(max(0, t - zu) * 40) * (t > zu)
        D = lage((0, schub, BH + 0.01 + hoehe + ruck), dreh(x=-5 * min(1, hoehe)))
        self.deckel.zeige(True)
        self.deckel.stelle(D)
        lx, ly = self.deckel.halb
        weg = stufe(zu + 0.1, zu + 0.5, t)
        if t < zu + 0.3:
            for s, q in (('L', -1), ('R', 1)):
                re = q > 0
                f, m = zange(0.5, 3.3, -0.95, 0.35, ring=(-4, 34, 36, 24))
                # Daumen oben, Finger unter dem Rand.
                ort = auf(D, (q * (lx - 0.05), -ly * 0.35, -0.2))
                M = handlage((-q * 0.55, -0.83, 0.05), (0.15 * q, 0.1, 1), (0, 2.5, 0.32), ort + (0, 0, -0.32 + 1.2 * weg), 1, re)
                self.greif(s, M, {'zeige': (0, 6, 12, 10), 'ring': (0, 8, 14, 12), 'daumen': (20, 4, 8, 8)}, (q * 8.5, 11, 8))
            # Über der Öffnung sieht man noch kurz das Gesicht.
            self.alien.zeige(True, False)
            Ma = lage((0.3, 7.4, 8.9), dreh(z=-4) @ dreh(x=38) @ dreh(y=3 * np.sin(t * 2)), 0.84)
            self.alien.stelle(Ma, blick=(0, -14), lid=0.3, mund=(1.0, 0.42), wippen=0.2 * np.sin(t * 3))
        schreck = np.exp(-max(0, t - zu) * 4) * (t > zu)
        ge = float(stufe(22.0, 22.6, t))
        self._bettmensch(t, kopf=(mische(-50, -64, ge) + 5 * np.sin(t * 1.1), mische(20, -2, ge) - 14 * schreck, mische(4, -4, ge)), auge=(1.2 + 0.2 * schreck) * (1 - 0.95 * np.exp(-((t - 22.25) / 0.07) ** 2)), blick=(0.2 * (1 - ge), mische(0.9, 0.0, ge)), braue=0.9, sorge=1.0, mund=(0.6, -0.4, 0.5 * schreck))
        # Licht: Mond über der offenen Kiste; mit dem Deckel bleibt nur die Sonne hinter den Löchern.
        self.licht(0, 0, 0, mische(0.03, 0.10, aus), (0.28, 0.42, 1.0))
        self._mond(1900, (3, -3, 13), (0, 1, 1))
        st = float(stufe(zu + 0.12, zu + 0.75, t))
        if st > 0:
            zeige(self.sonne, True)
            self.sonne.data.energy, self.sonne.data.color = 26 * st, (0.66, 0.82, 1)
            richte(self.sonne, (0, 0, 20), v(0, 0, 20) + self.strahlrichtung)
            self.strahlkraft.inputs[1].default_value = 0.2 * st
            for o in self.strahlen:
                zeige(o, True)
        # Ein Rest Helligkeit, der von den Lichtflecken zurückkommt; ohne ihn verschwände das Zimmer ganz.
            zeige(self.kante, True)
            richte(self.kante, (1.8, -2.0, 3.3), BETT + (0, 0, 0.6))
            self.kante.data.energy, self.kante.data.size, self.kante.data.color = 26 * st, 2.5, (0.45, 0.6, 1)
        self.sc.view_settings.exposure = mische(0.25, 0.7, st)
        c = stufe(19.4, 23, t)
        self.kamera((1.25 - 0.1 * c, -2.35 + 0.35 * c, 0.75), (-0.3, 2.4, mische(3.1, 2.55, stufe(20.8, 22.2, t))), 19.5, BETT + (-0.3, 0, 1.1), 0.02)
