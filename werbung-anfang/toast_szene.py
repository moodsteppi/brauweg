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
        sahne = sahnestoff()
        self.schuessel = Schuessel(sahne)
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

    def bild(self, n):
        t = n / FPS
        self.toaster.stelle(lage(TOASTER), 0)
        for o, y in zip(self.toast, SCHLITZ_Y):
            stelle(o, lage(TOASTER + (0.05, y, 0.72)))
        self.schuessel.stelle(lage(SCHUESSEL))
        stelle(self.loeffel, lage(SCHUESSEL + (0.95, -0.35, 1.62), dreh(z=-58) @ dreh(x=27)))
        self.menschlage(lage(TOASTER + (0.35, 0.02, TH + 0.02), dreh(z=18)), kopf=(8, -6, 0))
        bpy.context.view_layer.update()
