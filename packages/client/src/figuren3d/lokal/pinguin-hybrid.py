"""
Grundpinguin als Mischform (Robin, 29.11.2026): die organische FORM von der
KI (TripoSG aus dem Konzeptbild), die FARBEN sauber selbst aufgetragen und
Augen, Brille, Kappe, Abzeichen als modellierte Teile.

  blender -b -P pinguin-hybrid.py -- --form mesh.obj --konzept konzept.png \
      --punkte konzept.punkte.json --ausgang basis.glb --punkte-aus basis.punkte.json \
      [--vorschau ordner] [--drehen-z -90] [--ohne-zubehoer 1]

WARUM SO: Die KI trifft Form und Silhouette gut, ihre Textur aber nicht —
weisse Flecken an den Fersen, verwaschene Augen, Punkte neben den Flossen.
Die Farbflaechen des Konzepts sind dagegen einfach (Dunkelblau, Creme,
Orange, Rosa). Sie werden hier Ecke fuer Ecke aus dem Konzeptbild gelesen,
auf eine feste Palette gerundet und als Eckfarbe gesetzt: klare Flaechen,
kein Rauschen. Was die KI am schlechtesten kann — runde Brillen, glaenzende
Augen, eine glatte Kappe — kommt als echte Form dazu.

Die Abbildung Bild -> Modell ist dieselbe wie in punkte_auto.py: Die
Alpha-Huelle des Konzepts ist 1,8 m hoch, x um ihre Mitte, z = 0 am Boden.
So liegt die KI-Form (ebenfalls auf 1,8 m gebracht) deckungsgleich ueber dem
Bild, von vorn gesehen.
"""

import bpy
import bmesh
import json
import math
import os
import sys

import numpy as np
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
opt = {}
i = 0
while i < len(argv):
    opt[argv[i].lstrip("-")] = argv[i + 1]
    i += 2

FORM = opt["form"]
KONZEPT = opt["konzept"]
PUNKTE_EIN = json.load(open(opt["punkte"], encoding="utf-8"))
AUSGANG = opt["ausgang"]
PUNKTE_AUS = opt["punkte-aus"]
VORSCHAU = opt.get("vorschau")
OHNE_ZUBEHOER = opt.get("ohne-zubehoer") == "1"
HOEHE = 1.8

bpy.ops.wm.read_factory_settings(use_empty=True)
szene = bpy.context.scene


def srgb(h):
    h = h.lstrip("#")
    def lin(c):
        c = int(c, 16) / 255
        return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
    return (lin(h[0:2]), lin(h[2:4]), lin(h[4:6]))


def material(name, farbe, rauh=0.5, metall=0.0, eckfarbe=False, leuchten=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = m.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Base Color"].default_value = (*farbe, 1.0)
    bsdf.inputs["Roughness"].default_value = rauh
    bsdf.inputs["Metallic"].default_value = metall
    if leuchten:
        bsdf.inputs["Emission Color"].default_value = (*farbe, 1.0)
        bsdf.inputs["Emission Strength"].default_value = leuchten
    if eckfarbe:
        k = m.node_tree.nodes.new("ShaderNodeVertexColor")
        k.layer_name = "farbe"
        m.node_tree.links.new(k.outputs["Color"], bsdf.inputs["Base Color"])
    return m


def kugel(name, mitte, radien, mat, seg=48, ringe=24):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=seg, ring_count=ringe, radius=1, location=(0, 0, 0))
    o = bpy.context.active_object
    o.name = name
    o.data.transform(Matrix.Diagonal((*radien, 1)))
    o.location = mitte
    for p in o.data.polygons:
        p.use_smooth = True
    o.data.materials.append(mat)
    return o


def anwenden(o):
    bpy.ops.object.select_all(action="DESELECT")
    o.select_set(True)
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)


# Palette — dieselbe Welt wie pinguin-modell.py, an das Konzept v5 angelehnt.
DUNKEL = srgb("#3e4560")
CREME = srgb("#f7efe6")
ORANGE = srgb("#f7931e")
ROSA = srgb("#f2a2a8")
SCHWARZ = srgb("#17171c")
WEISS = srgb("#ffffff")
GRUEN = srgb("#2f6a3b")
GRUEN_DUNKEL = srgb("#24532e")
GOLD = srgb("#f0b93a")
BRAUN = srgb("#6a3d12")

# Rauheit 0,7 statt 0,45 (Robin, 30.11.2026, iPhone: "dunkelblauer Fleck auf
# der Flosse"): Die Eckfarben der Flosse sind einheitlich — der Ton kam vom
# Glanz, der die Flosse blaeulich aufhellte, waehrend die Flanke im Schatten lag.
m_haut = material("haut", (1, 1, 1), rauh=0.7, eckfarbe=True)
m_auge = material("pupille", SCHWARZ, rauh=0.06)
m_licht = material("glanzpunkt", WEISS, rauh=0.05, leuchten=1.5)
m_brille = material("brille", SCHWARZ, rauh=0.25, metall=0.2)
m_kappe = material("kappe", GRUEN, rauh=0.7)
m_schirm = material("schirm", GRUEN_DUNKEL, rauh=0.65)
m_gold = material("gold", GOLD, rauh=0.3, metall=0.3)
m_schrift = material("schrift", BRAUN, rauh=0.5)

# ---------------------------------------------------------------------------
# 1. KI-Form laden und so ausrichten wie riggen-lobby.py
# ---------------------------------------------------------------------------

bpy.ops.wm.obj_import(filepath=FORM, forward_axis="Y", up_axis="Z")
netze = [o for o in szene.objects if o.type == "MESH"]
bpy.ops.object.select_all(action="DESELECT")
for o in netze:
    o.select_set(True)
bpy.context.view_layer.objects.active = netze[0]
if len(netze) > 1:
    bpy.ops.object.join()
haut = bpy.context.active_object
haut.name = "haut"
bpy.ops.object.parent_clear(type="CLEAR_KEEP_TRANSFORM")
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
haut.data.transform(Matrix.Rotation(math.radians(float(opt.get("drehen-z", -90))), 4, "Z"))
ecken = [v.co for v in haut.data.vertices]
lo = Vector((min(c.x for c in ecken), min(c.y for c in ecken), min(c.z for c in ecken)))
hi = Vector((max(c.x for c in ecken), max(c.y for c in ecken), max(c.z for c in ecken)))
haut.data.transform(Matrix.Scale(HOEHE / (hi.z - lo.z), 4) @ Matrix.Translation(-Vector(((lo.x + hi.x) / 2, (lo.y + hi.y) / 2, lo.z))))
haut.data.materials.clear()
haut.data.materials.append(m_haut)

# Glaetten: Voxel-Neuvernetzung (gleichmaessig dicht — wichtig fuer saubere
# Farbkanten) und ein sanftes Glaetten gegen die KI-Beulen.
rem = haut.modifiers.new("dicht", "REMESH")
rem.mode = "VOXEL"
rem.voxel_size = 0.007
bpy.ops.object.modifier_apply(modifier=rem.name)
gl = haut.modifiers.new("glatt", "SMOOTH")
gl.factor = 0.7
gl.iterations = 14
bpy.ops.object.modifier_apply(modifier=gl.name)
for p in haut.data.polygons:
    p.use_smooth = True
haut.data.update()
print(f"[hybrid] Form: {len(haut.data.vertices)} Ecken")

# ---------------------------------------------------------------------------
# 2. Konzeptbild lesen: Huelle, Farbklassen, Augen
# ---------------------------------------------------------------------------

bild = bpy.data.images.load(KONZEPT)
B, Hh = bild.size
px = np.array(bild.pixels[:], dtype=np.float32).reshape(Hh, B, 4)[::-1]  # Zeile 0 = oben
alpha = px[..., 3] > 0.5
zeilen = np.where(alpha.any(axis=1))[0]
spalten = np.where(alpha.any(axis=0))[0]
oben, unten = zeilen[0], zeilen[-1]
mitte_x = (spalten[0] + spalten[-1]) / 2
k = HOEHE / (unten - oben)

# Farbklassen ueber HSV (die Bildfarben sind sRGB 0..1).
r, g, b = px[..., 0], px[..., 1], px[..., 2]
mx = np.maximum(np.maximum(r, g), b)
mn = np.minimum(np.minimum(r, g), b)
sat = np.where(mx > 0, (mx - mn) / np.maximum(mx, 1e-6), 0)
hue = np.zeros_like(mx)
d = np.maximum(mx - mn, 1e-6)
hue = np.where(mx == r, ((g - b) / d) % 6, hue)
hue = np.where(mx == g, (b - r) / d + 2, hue)
hue = np.where(mx == b, (r - g) / d + 4, hue)
hue = hue * 60
KL_DUNKEL, KL_CREME, KL_ORANGE, KL_ROSA, KL_AUGE = 0, 1, 2, 3, 4
klasse = np.full(alpha.shape, KL_DUNKEL, dtype=np.int8)
klasse[(mx > 0.72) & (sat < 0.22)] = KL_CREME
klasse[(sat > 0.45) & (hue > 15) & (hue < 45) & (mx > 0.55)] = KL_ORANGE
klasse[(sat > 0.12) & (sat <= 0.45) & ((hue < 12) | (hue > 330)) & (mx > 0.7)] = KL_ROSA
# Augen: dunkel UND kaum gesaettigt (das Dunkelblau der Haut ist heller und blauer).
klasse[(mx < 0.30) & (sat < 0.45)] = KL_AUGE
klasse[~alpha] = KL_DUNKEL


def mehrheit(karte, radius, klassen=5):
    """Mehrheitsfilter: jedes Pixel bekommt die haeufigste Klasse im Fenster.
    Entfernt einzelne helle Pixel im Dunkeln und umgekehrt (Robin: „weisse
    Flecken in dem Dunkeln und andersrum“). Ueber Integralbilder, also schnell."""
    h, w = karte.shape
    zaehl = np.zeros((klassen, h, w), dtype=np.int32)
    for kl in range(klassen):
        ii = np.pad((karte == kl).astype(np.int32), ((1, 0), (1, 0))).cumsum(0).cumsum(1)
        y0 = np.clip(np.arange(h) - radius, 0, h)
        y1 = np.clip(np.arange(h) + radius + 1, 0, h)
        x0 = np.clip(np.arange(w) - radius, 0, w)
        x1 = np.clip(np.arange(w) + radius + 1, 0, w)
        zaehl[kl] = ii[y1][:, x1] - ii[y0][:, x1] - ii[y1][:, x0] + ii[y0][:, x0]
    return zaehl.argmax(axis=0).astype(np.int8)


# Fuer die Flaechenfarben: Augen gelten als Creme (sie sind eigene Teile), dann
# zweimal glaetten. `klasse` selbst bleibt fuer die Augensuche unveraendert.
flaechen = klasse.copy()
flaechen[flaechen == 4] = 1
flaechen = mehrheit(mehrheit(flaechen, 4), 4)


def bild_zu_modell(spalte, zeile):
    return Vector(((spalte - mitte_x) * k, 0.0, (unten - zeile) * k))


def klasse_bei(x, z, karte=None):
    karte = flaechen if karte is None else karte
    spalte = int(round(x / k + mitte_x))
    zeile = int(round(unten - z / k))
    if 0 <= zeile < Hh and 0 <= spalte < B:
        return int(karte[zeile, spalte])
    return KL_DUNKEL


# Augen: die zwei groessten schwarzen Flecken in der oberen Haelfte.
kopf_grenze = int(oben + (unten - oben) * 0.5)
augen_px = np.argwhere((klasse == KL_AUGE) & alpha)
augen_px = augen_px[augen_px[:, 0] < kopf_grenze]
augen = []
for seite in (-1, 1):
    teil = augen_px[(augen_px[:, 1] - mitte_x) * seite > 0]
    if len(teil) == 0:
        continue
    # Nur der Fleck um den dunkelsten Kern, nicht verstreute dunkle Pixel.
    zm, sm = np.median(teil, axis=0)
    nah = teil[(np.abs(teil[:, 0] - zm) < (unten - oben) * 0.06) & (np.abs(teil[:, 1] - sm) < (unten - oben) * 0.06)]
    zm, sm = nah.mean(axis=0)
    radius = (nah[:, 1].max() - nah[:, 1].min() + 1) / 2 * k
    augen.append((bild_zu_modell(sm, zm), radius))
augen.sort(key=lambda a: a[0].x)
print(f"[hybrid] Augen: {[(round(a[0].x, 3), round(a[0].z, 3), round(a[1], 3)) for a in augen]}")

# Creme nur in den zwei grossen Flaechen: Bauch und Gesicht. Jede andere
# helle Insel (Glanzlicht im Konzept an der Flossenwurzel) wird dunkel —
# sie gab sonst den hellen Fleck unter der Flosse (Robin).
def wachsen(saat, maske):
    """Geodaetisches Wachsen: die Saat waechst nur innerhalb der Maske."""
    while True:
        neu = saat.copy()
        neu[1:] |= saat[:-1]
        neu[:-1] |= saat[1:]
        neu[:, 1:] |= saat[:, :-1]
        neu[:, :-1] |= saat[:, 1:]
        neu &= maske
        if (neu == saat).all():
            return saat
        saat = neu


hell = (flaechen == KL_CREME) | (flaechen == KL_ROSA)
saat = np.zeros_like(hell)
bauch_zeile = int(unten - PUNKTE_EIN["huefte"][2] * 1.3 / k)
saat[bauch_zeile, int(mitte_x)] = True
if len(augen) == 2:
    gesicht_zeile = int(unten - (augen[0][0].z - augen[0][1] * 2.5) / k)
    saat[gesicht_zeile, int(mitte_x + (augen[0][0].x + augen[1][0].x) / 2 / k)] = True
    for a_ in augen:  # auch rund um die Augen (der Steg zwischen ihnen kann dunkel sein)
        saat[int(unten - (a_[0].z + a_[1] * 1.8) / k), int(mitte_x + a_[0].x / k)] = True
saat &= hell
zusammen = wachsen(saat, hell)
weg = hell & ~zusammen
flaechen[weg] = KL_DUNKEL
print(f"[hybrid] helle Inseln entfernt: {int(weg.sum())} Pixel")

# Obergrenze der Fuesse: das hoechste Orange unterhalb der Bildmitte.
orange_px = np.argwhere(klasse == KL_ORANGE)
fuss_px = orange_px[orange_px[:, 0] > oben + (unten - oben) * 0.6]
FUSS_OBEN = (unten - fuss_px[:, 0].min()) * k + 0.01 if len(fuss_px) else 0.12

# ---------------------------------------------------------------------------
# 3. Eckfarben
# ---------------------------------------------------------------------------

FLOSSE_X = abs(PUNKTE_EIN["schulter_r"][0]) * 0.98
FLOSSE_Z = (PUNKTE_EIN["hand_r"][2] - 0.25, PUNKTE_EIN["schulter_r"][2] + 0.12)
PALETTE = {KL_DUNKEL: DUNKEL, KL_CREME: CREME, KL_ORANGE: ORANGE, KL_ROSA: ROSA, KL_AUGE: CREME}
farben = haut.data.color_attributes.new("farbe", "FLOAT_COLOR", "POINT")
# Konzeptfarbe bekommt nur, was man von vorn WIRKLICH sieht: Ein Strahl von
# vorn muss genau diese Ecke treffen. Die Normale allein war zu unruhig — auf
# KI-Beulen kippte sie und machte Flecken. Die Sichtbarkeit wird danach weich
# gemittelt und als Mischung genutzt, sonst zeichnete die harte Grenze eine
# Treppe an die Bauchseite.
n_ecken = len(haut.data.vertices)
pos = np.array([v.co[:] for v in haut.data.vertices])
kanten = np.array([e.vertices[:] for e in haut.data.edges])


def nachbar_mittel(werte, runden, eigen=2.0):
    for _ in range(runden):
        summe = werte * eigen
        anzahl = np.full(n_ecken, eigen)
        np.add.at(summe, kanten[:, 0], werte[kanten[:, 1]])
        np.add.at(summe, kanten[:, 1], werte[kanten[:, 0]])
        np.add.at(anzahl, kanten[:, 0], 1)
        np.add.at(anzahl, kanten[:, 1], 1)
        werte = summe / (anzahl[:, None] if werte.ndim == 2 else anzahl)
    return werte


sicht = BVHTree.FromObject(haut, bpy.context.evaluated_depsgraph_get())
sichtbar = np.zeros(n_ecken)
konzept = np.zeros((n_ecken, 3))
for idx in range(n_ecken):
    x, y, z = pos[idx]
    t = sicht.ray_cast(Vector((x, -5.0, z)), Vector((0, 1, 0)))
    sichtbar[idx] = 1.0 if (t[0] is not None and abs(t[0].y - y) < 0.025) else 0.0
    konzept[idx] = PALETTE[klasse_bei(x, z)]
sichtbar = nachbar_mittel(sichtbar, 8)
mischung = np.clip((sichtbar - 0.3) / 0.4, 0, 1)
mischung = mischung * mischung * (3 - 2 * mischung)


def abstand_strecke(p, a, b):
    ab = b - a
    t = np.clip(((p - a) @ ab) / (ab @ ab), 0, 1)
    return np.linalg.norm(a + t[:, None] * ab - p, axis=1)


# Flossen per Lage zum Flossenknochen (Schulter -> Hand, etwas verlaengert):
# Die KI-Flosse liegt nie genau auf der Bildflosse, das Bild traf dort sonst
# den Bauch und machte helle Flecken an der Flossenwurzel.
flosse = np.zeros(n_ecken, dtype=bool)
for seite in ("r", "l"):
    sch = np.array(PUNKTE_EIN[f"schulter_{seite}"])
    hand = np.array(PUNKTE_EIN[f"hand_{seite}"])
    hand = hand + (hand - sch) * 0.3
    # Auch die Innenseite zum Koerper hin: dort blieben helle Reste (Robin).
    nah = abstand_strecke(pos, sch, hand) < 0.14
    aussen = np.abs(pos[:, 0]) > abs(sch[0]) * 0.80
    flosse |= nah & aussen

werte = np.zeros((n_ecken, 3))
for idx in range(n_ecken):
    x, y, z = pos[idx]
    if (z < FUSS_OBEN and klasse_bei(x, max(z, 0.01)) == KL_ORANGE) or z < FUSS_OBEN * 0.7:
        werte[idx] = ORANGE  # Fuesse, auch hinten
    elif flosse[idx]:
        werte[idx] = DUNKEL
    else:
        m = mischung[idx]
        werte[idx] = np.array(DUNKEL) * (1 - m) + konzept[idx] * m
werte = nachbar_mittel(werte, 3)
for i in range(n_ecken):
    farben.data[i].color = (*werte[i], 1.0)
haut.data.color_attributes.active_color = farben

# ---------------------------------------------------------------------------
# 4. Modellierte Teile
# ---------------------------------------------------------------------------

bvh = BVHTree.FromObject(haut, bpy.context.evaluated_depsgraph_get())


def vorn(x, z):
    """Oberflaeche der Form von vorn gesehen bei (x, z)."""
    treffer = bvh.ray_cast(Vector((x, -5.0, z)), Vector((0, 1, 0)))
    return treffer[0] if treffer[0] is not None else Vector((x, -0.4, z))


teile = []
kopf_ecken = [v.co for v in haut.data.vertices if v.co.z > (augen[0][0].z - 0.25 if augen else 1.1)]
SCHEITEL = max(c.z for c in kopf_ecken)
KOPF_R = max(abs(c.x) for c in kopf_ecken if abs(c.z - (augen[0][0].z if augen else 1.3)) < 0.08)
KOPF_Y = (min(c.y for c in kopf_ecken) + max(c.y for c in kopf_ecken)) / 2
KOPF_M = Vector((0, KOPF_Y, SCHEITEL - KOPF_R))
print(f"[hybrid] Kopf: Mitte z {KOPF_M.z:.3f}, Radius {KOPF_R:.3f}, Scheitel {SCHEITEL:.3f}")

for nr, (mitte, rad) in enumerate(augen):
    sx = -1 if nr == 0 else 1
    o = vorn(mitte.x, mitte.z)
    teile.append(kugel(f"pupille{sx}", o + Vector((0, -rad * 0.12, 0)), (rad, rad * 0.45, rad * 1.08), m_auge))
    teile.append(kugel(f"glanz{sx}", o + Vector((rad * 0.32, -rad * 0.5, rad * 0.38)), (rad * 0.28, rad * 0.12, rad * 0.28), m_licht, 16, 8))

if not OHNE_ZUBEHOER and len(augen) == 2:
    # Brille: Ringe um die Augen, Steg, Buegel zum Kopf
    GLAS_R = max(a[1] for a in augen) * 2.0
    for nr, (mitte, rad) in enumerate(augen):
        sx = -1 if nr == 0 else 1
        ort = vorn(mitte.x, mitte.z) + Vector((0, -0.05, 0))
        bpy.ops.mesh.primitive_torus_add(major_radius=GLAS_R, minor_radius=0.011, major_segments=64, minor_segments=12,
                                         location=ort, rotation=(math.radians(90), 0, 0))
        ring = bpy.context.active_object
        ring.name = f"brillenring{sx}"
        for p in ring.data.polygons:
            p.use_smooth = True
        ring.data.materials.append(m_brille)
        teile.append(ring)
        aussen = ort + Vector((sx * GLAS_R, 0, 0))
        ziel = Vector((sx * KOPF_R * 0.97, KOPF_M.y - KOPF_R * 0.1, mitte.z + 0.01))
        bpy.ops.mesh.primitive_cylinder_add(radius=0.009, depth=(ziel - aussen).length, vertices=12, location=(aussen + ziel) / 2)
        buegel = bpy.context.active_object
        buegel.name = f"buegel{sx}"
        buegel.rotation_mode = "QUATERNION"
        buegel.rotation_quaternion = Vector((0, 0, 1)).rotation_difference(ziel - aussen)
        buegel.data.materials.append(m_brille)
        teile.append(buegel)
    l = vorn(augen[0][0].x + GLAS_R, augen[0][0].z + 0.02) + Vector((0, -0.05, 0))
    r_ = vorn(augen[1][0].x - GLAS_R, augen[1][0].z + 0.02) + Vector((0, -0.05, 0))
    bpy.ops.mesh.primitive_cylinder_add(radius=0.009, depth=max(0.01, (r_ - l).length), vertices=12, location=(l + r_) / 2,
                                        rotation=(0, math.radians(90), 0))
    steg = bpy.context.active_object
    steg.name = "steg"
    steg.data.materials.append(m_brille)
    teile.append(steg)

    # Kappe (Robin, 29.11.2026: richtige Baseballkappe statt Schuessel):
    # Kuppel eng am Kopf, vorn auf Stirnhoehe, hinten nur wenig tiefer — mit
    # dem steilen Schnitt von vorher sass sie wie ein Helm. Sechs Bahnen mit
    # Naehten, ein langer, flacher Schirm, der auch von schraeg oben zu sehen
    # ist, und der Knopf obenauf.
    AUGE_Z = augen[0][0].z
    # Kleiner und hoeher (30.11.2026, nach Robins Blick am iPhone): Die Kappe
    # wirkte gross, flach und tief ins Gesicht gezogen. Jetzt sitzt sie wie eine
    # kleine Muetze obenauf; die Kuppel hat an der Schnittkante noch gut 4 cm
    # Luft zum Kopf (nachgerechnet mit Kopfradius 0,56), nichts sticht durch.
    KAPPE_UNTEN = AUGE_Z + GLAS_R + 0.15
    SCHNITT_NO = (0, 0.12, 1)
    # Etwas flacher und knapper (30.11.2026): Mit voller Hoehe wirkte die Kappe
    # neben dem Gesicht zu wuchtig.
    KR = Vector((KOPF_R * 0.93, KOPF_R * 0.91, KOPF_R * 0.72))
    KM = KOPF_M + Vector((0, 0.01, 0.22))

    def kappe_schnitt(o):
        anwenden(o)
        bm = bmesh.new()
        bm.from_mesh(o.data)
        bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:],
                               plane_co=(0, KOPF_M.y - KOPF_R, KAPPE_UNTEN), plane_no=SCHNITT_NO, clear_inner=True)
        bm.to_mesh(o.data)
        bm.free()

    kuppel = kugel("kappe", KM, KR, m_kappe, 64, 32)
    kappe_schnitt(kuppel)
    teile.append(kuppel)
    for nr, winkel in enumerate((0, 60, 120)):
        bpy.ops.mesh.primitive_torus_add(major_radius=1.0, minor_radius=0.022, major_segments=96, minor_segments=8,
                                         location=(0, 0, 0), rotation=(math.radians(90), 0, math.radians(winkel)))
        naht = bpy.context.active_object
        naht.name = f"kappe_naht{nr}"
        anwenden(naht)
        naht.data.transform(Matrix.Translation(KM) @ Matrix.Diagonal((KR.x * 1.004, KR.y * 1.004, KR.z * 1.004, 1)))
        kappe_schnitt(naht)
        for p in naht.data.polygons:
            p.use_smooth = True
        naht.data.materials.append(m_schirm)
        teile.append(naht)

    schirm = bpy.data.objects.new("schirm", bpy.data.meshes.new("schirm"))
    szene.collection.objects.link(schirm)
    bm = bmesh.new()
    bogen = [bm.verts.new((math.cos(math.pi + math.pi * t / 48), math.sin(math.pi + math.pi * t / 48), 0.0)) for t in range(49)]
    deckel = bm.faces.new(bogen)
    erg = bmesh.ops.extrude_face_region(bm, geom=[deckel])
    for v in (g for g in erg["geom"] if isinstance(g, bmesh.types.BMVert)):
        v.co.z -= 0.035
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    for v in bm.verts:
        v.co.z -= 0.04 * v.co.x * v.co.x  # Seiten leicht gebogen
    bm.to_mesh(schirm.data)
    bm.free()
    schirm.data.transform(Matrix.Diagonal((KOPF_R * 0.74, KOPF_R * 0.85, 1.0, 1)))
    schirm.location = (0, KOPF_M.y - KR.y * 0.78, KAPPE_UNTEN + 0.03)
    schirm.rotation_euler = (math.radians(-22), 0, 0)  # von Augenhoehe sonst nur als Kante zu sehen
    schirm.data.materials.append(m_schirm)
    for p in schirm.data.polygons:
        p.use_smooth = True
    teile.append(schirm)
    bpy.context.view_layer.update()
    top = max((kuppel.matrix_world @ v.co).z for v in kuppel.data.vertices)
    teile.append(kugel("knopf", (0, KM.y, top), (0.05, 0.05, 0.032), m_schirm, 24, 12))

    # Abzeichen auf dem Bauch: an der Flaechennormale ausgerichtet und ganz
    # davor gesetzt. Senkrecht eingesteckt verschwand es halb im gewoelbten
    # Bauch und wirkte nicht rund (Robin). Mit Rand (Wulst) wie eine Muenze.
    ABZ_Z = PUNKTE_EIN["brust"][2] * 0.92
    treffer = bvh.ray_cast(Vector((0, -5.0, ABZ_Z)), Vector((0, 1, 0)))
    ort, normale = (treffer[0], treffer[1]) if treffer[0] is not None else (vorn(0, ABZ_Z), Vector((0, -1, 0)))
    normale = Vector((0, normale.y, normale.z)).normalized()  # nicht seitlich kippen
    dreh = Vector((0, 0, 1)).rotation_difference(normale)
    MR = 0.105
    bpy.ops.mesh.primitive_cylinder_add(radius=MR, depth=0.022, vertices=96, location=(0, 0, 0))
    muenze = bpy.context.active_object
    muenze.name = "abzeichen"
    bev = muenze.modifiers.new("rund", "BEVEL")
    bev.width = 0.006
    bev.segments = 3
    bpy.ops.object.modifier_apply(modifier=bev.name)
    bpy.ops.mesh.primitive_torus_add(major_radius=MR - 0.008, minor_radius=0.008, major_segments=96, minor_segments=10, location=(0, 0, 0.011))
    rand = bpy.context.active_object
    rand.name = "abzeichen_rand"
    bpy.ops.object.text_add(location=(0, 0, 0.014))
    schrift = bpy.context.active_object
    schrift.data.body = "BG"
    schrift.data.align_x = "CENTER"
    schrift.data.align_y = "CENTER"
    schrift.data.size = 0.105
    schrift.data.extrude = 0.004
    schrift.data.bevel_depth = 0.0015
    bpy.ops.object.convert(target="MESH")
    schrift = bpy.context.active_object
    schrift.name = "schrift"
    for o, m in ((muenze, m_gold), (rand, m_gold), (schrift, m_schrift)):
        # Flach liegend gebaut (Blick nach +Z), dann auf die Bauchflaeche gedreht.
        anwenden(o)  # Ort (Rand, Schrift liegen 1,1 cm ueber der Muenzmitte) erst einrechnen
        o.data.transform(Matrix.Translation(ort + normale * 0.014) @ dreh.to_matrix().to_4x4())
        for poly in o.data.polygons:
            poly.use_smooth = o is not schrift
        o.data.materials.append(m)
        teile.append(o)

# ---------------------------------------------------------------------------
# 5. Gesamthoehe 1,8 m, Punkte umrechnen, ausgeben
# ---------------------------------------------------------------------------

alle = [haut] + teile
for o in alle:
    anwenden(o)
unten_z = min((o.matrix_world @ v.co).z for o in alle for v in o.data.vertices)
oben_z = max((o.matrix_world @ v.co).z for o in alle for v in o.data.vertices)
faktor = HOEHE / (oben_z - unten_z)
for o in alle:
    o.data.transform(Matrix.Scale(faktor, 4) @ Matrix.Translation((0, 0, -unten_z)))
    o.data.update()
punkte = {"_quelle": "pinguin-hybrid.py", "koerperhoehe": round(HOEHE * (SCHEITEL - unten_z) * faktor / HOEHE, 4)}
for name, wert in PUNKTE_EIN.items():
    if isinstance(wert, list):
        punkte[name] = [round(wert[0] * faktor, 4), round(wert[1] * faktor, 4), round((wert[2] - unten_z) * faktor, 4)]
# Die Koerperhoehe soll beim Riggen NICHT nachskaliert werden: alles ist schon 1,8.
punkte["koerperhoehe"] = 1.8
with open(PUNKTE_AUS, "w", encoding="utf-8") as f:
    json.dump(punkte, f, indent=1)
print(f"[hybrid] Hoehe -> 1.8 (x{faktor:.3f})")

if VORSCHAU:
    os.makedirs(VORSCHAU, exist_ok=True)
    szene.render.engine = "BLENDER_EEVEE_NEXT"
    szene.render.resolution_x = szene.render.resolution_y = 900
    szene.render.film_transparent = True
    welt = bpy.data.worlds.new("welt")
    welt.use_nodes = True
    welt.node_tree.nodes["Background"].inputs["Strength"].default_value = 0.9
    szene.world = welt
    cam = bpy.data.objects.new("kamera", bpy.data.cameras.new("kamera"))
    cam.data.type = "ORTHO"
    cam.data.ortho_scale = 2.2
    szene.collection.objects.link(cam)
    licht = bpy.data.objects.new("licht", bpy.data.lights.new("licht", "SUN"))
    licht.data.energy = 3.5
    licht.rotation_euler = (math.radians(50), math.radians(-20), math.radians(-30))
    szene.collection.objects.link(licht)
    szene.camera = cam
    for name, ort, dreh in (("vorn", (0, -6, 0.95), (90, 0, 0)), ("schraeg", (4.2, -4.2, 1.1), (88, 0, 45))):
        cam.location = ort
        cam.rotation_euler = tuple(math.radians(gr) for gr in dreh)
        szene.render.filepath = os.path.join(VORSCHAU, f"hybrid-{name}.png")
        bpy.ops.render.render(write_still=True)
    bpy.data.objects.remove(cam)
    bpy.data.objects.remove(licht)

bpy.ops.object.select_all(action="SELECT")
bpy.ops.export_scene.gltf(filepath=AUSGANG, export_format="GLB", use_selection=False, export_yup=True)
print(f"[hybrid] geschrieben: {AUSGANG}")
