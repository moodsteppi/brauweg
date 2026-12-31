"""
Riggt ein KI-Modell auf das feste Pinguin-Skelett und gibt ihm die fuenf
Bewegungen der Tafelrunde. Laeuft in Blender ohne Fenster:

  blender -b -P riggen.py -- --eingang mesh.obj --ausgang figur.glb \
      [--punkte punkte.json] [--vorschau ordner] [--drehen-x 90] [--drehen-z 0]

WARUM EIN EIGENES SKELETT UND KEIN AUTO-RIGGER: Die Rig-Vorlagen der
Anbieter (Tripo, Meshy, Mixamo) sind fuer Menschen gebaut - zwei lange Arme,
zwei lange Beine, ein Hals. Ein Pinguin hat Flossen, Stummelbeine und keinen
Hals. Ein Skelett fuer alle Pinguine heisst: Die fuenf Bewegungen werden EINMAL
gebaut und passen auf jede Figur, und jede neue Figur kostet nur Rechenzeit.

Koordinaten in Blender: Z oben, die Figur schaut nach -Y (der glTF-Export
macht daraus +Z, und genau so erwartet es bildfolgen-rendern.mjs).
Die rechte Flosse der Figur liegt also bei -X.
"""

import bpy
import bmesh
import json
import math
import sys
from mathutils import Matrix, Quaternion, Vector

# ---------------------------------------------------------------------------
# Aufruf
# ---------------------------------------------------------------------------

argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
opt = {}
i = 0
while i < len(argv):
    k = argv[i].lstrip("-")
    opt[k] = argv[i + 1]
    i += 2

EINGANG = opt["eingang"]
AUSGANG = opt["ausgang"]
VORSCHAU = opt.get("vorschau")
PUNKTE = json.load(open(opt["punkte"], encoding="utf-8")) if "punkte" in opt else {}

# Hoehe der fertigen Figur in Metern. Die KayKit-Figuren sind gut 1,8 hoch;
# derselbe Wert haelt den Ausschnitt des Renderers (PROBE_HALBE_HOEHE) passend.
HOEHE = 1.8
# Zielgroesse des Netzes. Marching Cubes liefert 100k+ Dreiecke; fuer ein
# Bild von 256 Pixeln reicht ein Bruchteil, und Bone Heat wird mit grossen
# Netzen langsam und scheitert oefter.
ZIEL_DREIECKE = 12000
FPS = 24

# ---------------------------------------------------------------------------
# Laden und ausrichten
# ---------------------------------------------------------------------------

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.scene.render.fps = FPS

if EINGANG.lower().endswith(".obj"):
    # Achsen roh uebernehmen: TripoSR hat schon Z oben. Die Vorgabe des
    # Importers (Y oben) legte die Figur auf die Seite.
    bpy.ops.wm.obj_import(filepath=EINGANG, forward_axis="Y", up_axis="Z")
else:
    bpy.ops.import_scene.gltf(filepath=EINGANG)

netze = [o for o in bpy.context.scene.objects if o.type == "MESH"]

# Feste Teile des modellierten Pinguins (pinguin-modell.py): Brille, Augen,
# Kappe, Flossen, Fuesse, Abzeichen sind eigene Koerper. Bone Heat scheitert
# an losen Inseln, und der Rueckfall „naechster Knochen“ gab den Flossen den
# Rumpf — sie bewegten sich nicht. Deshalb bekommen sie ihren Knochen hier
# nach dem Namen fest zugeteilt, bevor alles zusammengefuegt wird.
def fester_knochen(name):
    n = name.lower()
    if n.startswith(("augweiss", "iris", "pupille", "glanz", "schnabel", "brillenring", "buegel", "steg",
                     "kappe", "schirm", "knopf", "wange", "helm")):
        return "head"
    if n.startswith("flosse"):
        return "flipper.R" if "_r" in n else "flipper.L"
    if n.startswith(("fuss", "zeh")):
        return "foot.R" if "_r" in n else "foot.L"
    if n.startswith(("abzeichen", "schrift")):
        return "spine"
    return None


for o in netze:
    knochen = fester_knochen(o.name)
    if knochen:
        o.vertex_groups.new(name=f"starr:{knochen}").add(list(range(len(o.data.vertices))), 1.0, "REPLACE")
for o in bpy.context.scene.objects:
    o.select_set(o.type == "MESH")
bpy.context.view_layer.objects.active = netze[0]
if len(netze) > 1:
    bpy.ops.object.join()
figur = bpy.context.view_layer.objects.active
figur.name = "figur"
# Eltern und Drehungen des Imports in die Ecken einrechnen
bpy.ops.object.parent_clear(type="CLEAR_KEEP_TRANSFORM")
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

drehung = Matrix.Rotation(math.radians(float(opt.get("drehen-x", 0))), 4, "X")
drehung = Matrix.Rotation(math.radians(float(opt.get("drehen-z", 0))), 4, "Z") @ drehung
figur.data.transform(drehung)

ecken = [v.co for v in figur.data.vertices]
lo = Vector((min(c.x for c in ecken), min(c.y for c in ecken), min(c.z for c in ecken)))
hi = Vector((max(c.x for c in ecken), max(c.y for c in ecken), max(c.z for c in ecken)))
faktor = HOEHE / (hi.z - lo.z)
mitte = Vector(((lo.x + hi.x) / 2, (lo.y + hi.y) / 2, lo.z))
figur.data.transform(Matrix.Scale(faktor, 4) @ Matrix.Translation(-mitte))
figur.data.update()

# Alle Koerper gleich gross: Die Huelle schliesst einen Stab ueber dem Kopf
# ein, und eine Figur mit hohem Stab waere sonst kleiner als eine ohne.
# `koerperhoehe` kommt aus punkte.json (punkte_auto.py); fehlt sie, gilt
# die Huelle als Koerper (Figuren ohne etwas ueber dem Kopf).
KOERPER_ZIEL = 1.8
KOERPER = float(PUNKTE.get("koerperhoehe", HOEHE))
NACHSKALIERUNG = KOERPER_ZIEL / KOERPER
if abs(NACHSKALIERUNG - 1) > 0.01:
    figur.data.transform(Matrix.Scale(NACHSKALIERUNG, 4))
    figur.data.update()
print(f"[riggen] Koerper {KOERPER:.2f} m -> {KOERPER_ZIEL} m (x{NACHSKALIERUNG:.2f})")

# Proportionen-Varianten (Grundpinguin, Robin 29.11.2026: „Kopf kleiner bzw.
# Koerper laenger, damit die Flosse beim Winken frei vom Gesicht ist“).
# Statt eines neuen Konzeptbilds wird das fertige Netz verformt — die Textur
# geht mit, und die Skelett-Punkte laufen durch dieselbe Verformung (`punkt`).
#   --kopf 0.8    Kopf um den Hals skalieren (weich ueber 12 cm)
#   --rumpf 1.15  alles zwischen Knoecheln und Hals in die Hoehe strecken
#   --flosse 1.25 Flossen von der Schulter aus verlaengern
KOPF = float(opt.get("kopf", 1))
RUMPF = float(opt.get("rumpf", 1))
FLOSSE = float(opt.get("flosse", 1))


def _roh(name, vorgabe):
    return Vector(PUNKTE.get(name, vorgabe)) * NACHSKALIERUNG


HALS_Z = _roh("hals", (0, 0, 0.56 * HOEHE)).z
FUSS_Z = _roh("knoechel_r", (0, 0, 0.05 * HOEHE)).z
SCHULTERN = [_roh("schulter_r", (-0.17 * HOEHE, 0, 0.5 * HOEHE)), _roh("schulter_l", (0.17 * HOEHE, 0, 0.5 * HOEHE))]


def verformen(p):
    p = p.copy()
    if FLOSSE != 1:
        for sch in SCHULTERN:
            if (p.x < 0) != (sch.x < 0):
                continue
            # Erst ausserhalb des Rumpfs (ab 1,25-facher Schulterbreite) voll,
            # damit die Bauchseiten nicht mitgezogen werden.
            w = max(0.0, min(1.0, (abs(p.x) - abs(sch.x) * 1.25) / 0.12))
            if w > 0 and sch.z - 0.45 < p.z < sch.z + 0.25:
                p = p + (p - sch) * (FLOSSE - 1) * w
    if RUMPF != 1 and p.z > FUSS_Z:
        p.z += (min(p.z, HALS_Z) - FUSS_Z) * (RUMPF - 1)
    if KOPF != 1:
        hals = HALS_Z + (HALS_Z - FUSS_Z) * (RUMPF - 1)
        w = max(0.0, min(1.0, (p.z - (hals - 0.12)) / 0.12))
        if w > 0:
            zentrum = Vector((0, 0, hals - 0.06))
            p = zentrum + (p - zentrum) * (1 + (KOPF - 1) * w)
    return p


if (KOPF, RUMPF, FLOSSE) != (1, 1, 1):
    for v in figur.data.vertices:
        v.co = verformen(v.co)
    figur.data.update()
    print(f"[riggen] Proportionen: Kopf x{KOPF}, Rumpf x{RUMPF}, Flosse x{FLOSSE}")

# Textur: TripoSR legt texture.png neben eine OBJ ohne Materialdatei.
import os
textur = os.path.join(os.path.dirname(EINGANG), "texture.png")
if EINGANG.lower().endswith(".obj") and os.path.exists(textur):
    mat = bpy.data.materials.new("figur")
    mat.use_nodes = True
    knoten = mat.node_tree.nodes
    bsdf = knoten["Principled BSDF"]
    bild = knoten.new("ShaderNodeTexImage")
    bild.image = bpy.data.images.load(textur)
    mat.node_tree.links.new(bild.outputs["Color"], bsdf.inputs["Base Color"])
    # Eingebackenes Licht steckt schon in der Farbe; matt halten, damit der
    # Renderer nicht noch einen Glanz obendrauf setzt.
    bsdf.inputs["Roughness"].default_value = 0.75
    figur.data.materials.clear()
    figur.data.materials.append(mat)

# Zusammennaehen: xatlas verdoppelt jede Ecke auf einer UV-Naht. Fuer Bone
# Heat ist das Netz dann ein Haufen loser Inseln, und es scheitert an JEDER
# Ecke (gemessen: 20021 von 20021 ohne Gewicht). Die UVs haengen an den
# Schleifen, nicht an den Ecken, und ueberleben das Zusammenfuehren.
bm = bmesh.new()
bm.from_mesh(figur.data)
vorher = len(bm.verts)
bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
print(f"[riggen] zusammengenaeht: {vorher} -> {len(bm.verts)} Ecken")
bm.to_mesh(figur.data)
bm.free()

# Verkleinern - nur wenn ausdruecklich verlangt: Ueber die UV-Naehte hinweg
# zerreisst es die eingebackene Textur (weisse Splitter im Kontrollbild).
dreiecke = sum(len(p.vertices) - 2 for p in figur.data.polygons)
if "verkleinern" in opt and dreiecke > ZIEL_DREIECKE:
    mod = figur.modifiers.new("verkleinern", "DECIMATE")
    mod.ratio = ZIEL_DREIECKE / dreiecke
    bpy.ops.object.modifier_apply(modifier=mod.name)

# Glatt schattieren - Marching Cubes sieht flach schattiert facettiert aus
for p in figur.data.polygons:
    p.use_smooth = True

ecken = [v.co.copy() for v in figur.data.vertices]
breite = max(abs(c.x) for c in ecken)
print(f"[riggen] Netz: {len(figur.data.polygons)} Flaechen, Breite +-{breite:.2f}, Hoehe {HOEHE}")

# ---------------------------------------------------------------------------
# Skelett
# ---------------------------------------------------------------------------

H = HOEHE


def punkt(name, vorgabe):
    """Ein Ankerpunkt: aus punkte.json, sonst die Vorgabe — beides mit der
    Koerper-Nachskalierung, damit das Skelett zum Netz passt — und durch
    dieselbe Proportionen-Verformung wie das Netz (`verformen`)."""
    return verformen(Vector(PUNKTE.get(name, vorgabe)) * NACHSKALIERUNG)


# Vorgaben fuer einen Chibi-Pinguin in A-Haltung: grosser Kopf (obere 45 %),
# kurze Beine. Alles in Metern bei H = 1,8. Abweichende Figuren bekommen ihre
# Punkte ueber punkte.json, nicht ueber neue Zahlen hier.
P = {
    "boden": punkt("boden", (0, 0, 0)),
    "huefte": punkt("huefte", (0, 0, 0.26 * H)),
    "brust": punkt("brust", (0, 0, 0.50 * H)),
    "hals": punkt("hals", (0, 0, 0.56 * H)),
    "scheitel": punkt("scheitel", (0, 0, 1.0 * H)),
    "schulter_r": punkt("schulter_r", (-0.17 * H, 0, 0.50 * H)),
    "hand_r": punkt("hand_r", (-0.36 * H, 0, 0.36 * H)),
    "schulter_l": punkt("schulter_l", (0.17 * H, 0, 0.50 * H)),
    "hand_l": punkt("hand_l", (0.36 * H, 0, 0.36 * H)),
    "bein_r": punkt("bein_r", (-0.09 * H, 0, 0.20 * H)),
    "knoechel_r": punkt("knoechel_r", (-0.10 * H, 0, 0.05 * H)),
    "zeh_r": punkt("zeh_r", (-0.11 * H, -0.12 * H, 0.02 * H)),
    "bein_l": punkt("bein_l", (0.09 * H, 0, 0.20 * H)),
    "knoechel_l": punkt("knoechel_l", (0.10 * H, 0, 0.05 * H)),
    "zeh_l": punkt("zeh_l", (0.11 * H, -0.12 * H, 0.02 * H)),
}

arm_daten = bpy.data.armatures.new("skelett")
skelett = bpy.data.objects.new("skelett", arm_daten)
bpy.context.scene.collection.objects.link(skelett)
bpy.context.view_layer.objects.active = skelett
bpy.ops.object.mode_set(mode="EDIT")

# Name, Kopf, Schwanz, Elter. "hips" heisst so, weil bildfolgen-rendern.mjs
# die Figur an genau diesem Knochen festhaelt (ANKERKNOCHEN).
KNOCHEN = [
    ("root", P["boden"], P["boden"] + Vector((0, 0, 0.1 * H)), None),
    ("hips", P["huefte"], P["brust"], "root"),
    ("spine", P["brust"], P["hals"], "hips"),
    ("head", P["hals"], P["scheitel"], "spine"),
    ("flipper.R", P["schulter_r"], P["hand_r"], "spine"),
    ("flipper.L", P["schulter_l"], P["hand_l"], "spine"),
    ("leg.R", P["bein_r"], P["knoechel_r"], "hips"),
    ("foot.R", P["knoechel_r"], P["zeh_r"], "leg.R"),
    ("leg.L", P["bein_l"], P["knoechel_l"], "hips"),
    ("foot.L", P["knoechel_l"], P["zeh_l"], "leg.L"),
]
for name, kopf, schwanz, elter in KNOCHEN:
    b = arm_daten.edit_bones.new(name)
    b.head, b.tail = kopf, schwanz
    if elter:
        b.parent = arm_daten.edit_bones[elter]
    # root ist reiner Traeger und soll keine Ecken an sich ziehen
    b.use_deform = name != "root"
bpy.ops.object.mode_set(mode="OBJECT")


def kontrollbild(pfad, blick):
    """Orthografische Ansicht mit roten Kugeln auf den Gelenken (Workbench)."""
    kugeln = []
    for name, kopf, schwanz, _ in KNOCHEN:
        for p in (kopf, schwanz):
            bpy.ops.mesh.primitive_uv_sphere_add(radius=0.03, location=p)
            k = bpy.context.active_object
            k.color = (1, 0, 0, 1)
            kugeln.append(k)
    szene = bpy.context.scene
    szene.render.engine = "BLENDER_WORKBENCH"
    szene.display.shading.color_type = "TEXTURE"
    szene.display.shading.show_xray = blick == "seite"
    szene.render.resolution_x = szene.render.resolution_y = 768
    szene.render.film_transparent = True
    cam_daten = bpy.data.cameras.new("kamera")
    cam_daten.type = "ORTHO"
    cam_daten.ortho_scale = HOEHE * 1.6
    cam = bpy.data.objects.new("kamera", cam_daten)
    szene.collection.objects.link(cam)
    if blick == "vorn":
        cam.location = (0, -6, HOEHE / 2)
        cam.rotation_euler = (math.radians(90), 0, 0)
    else:
        cam.location = (6, 0, HOEHE / 2)
        cam.rotation_euler = (math.radians(90), 0, math.radians(90))
    szene.camera = cam
    szene.render.filepath = pfad
    bpy.ops.render.render(write_still=True)
    for k in kugeln:
        bpy.data.objects.remove(k)
    bpy.data.objects.remove(cam)


if VORSCHAU:
    kontrollbild(f"{VORSCHAU}/kontrolle-vorn.png", "vorn")
    kontrollbild(f"{VORSCHAU}/kontrolle-seite.png", "seite")

# ---------------------------------------------------------------------------
# Gewichte
# ---------------------------------------------------------------------------

bpy.ops.object.select_all(action="DESELECT")
figur.select_set(True)
skelett.select_set(True)
bpy.context.view_layer.objects.active = skelett
if "stellvertreter" in opt:
    # Tripo-Netze (07.12.2026, Bro V2 und Skins): 400k Flaechen, offene UV-Naehte,
    # Zubehoer als lose Koerper — Bone Heat gab dort 0 von 200k Ecken ein Gewicht.
    # Deshalb die Gewichte auf einem geschlossenen Voxel-Abguss rechnen und per
    # Data Transfer aufs echte Netz legen; die Textur bleibt unberuehrt.
    #   --stellvertreter 0.02   Voxelgroesse in m
    bpy.ops.object.select_all(action="DESELECT")
    abguss = figur.copy()
    abguss.data = figur.data.copy()
    abguss.name = "abguss"
    bpy.context.scene.collection.objects.link(abguss)
    # Feste Teile (Helmring, Helmglas) nicht mit abgiessen: Die Kuppel umschliesst
    # den Kopf, und der Abguss waere sonst eine volle Kugel, deren Gewichte der
    # Kopf uebernaehme. Sie bekommen ihren Knochen ohnehin fest (starr:).
    starr_idx = {g.index for g in abguss.vertex_groups if g.name.startswith("starr:")}
    if starr_idx:
        bm2 = bmesh.new()
        bm2.from_mesh(abguss.data)
        dl = bm2.verts.layers.deform.verify()
        weg = [v for v in bm2.verts if any(i in starr_idx and w > 0.5 for i, w in v[dl].items())]
        bmesh.ops.delete(bm2, geom=weg, context="VERTS")
        bm2.to_mesh(abguss.data)
        bm2.free()
    for g in list(abguss.vertex_groups):
        abguss.vertex_groups.remove(g)
    bpy.context.view_layer.objects.active = abguss
    abguss.select_set(True)
    rm = abguss.modifiers.new("voxel", "REMESH")
    rm.mode = "VOXEL"
    rm.voxel_size = float(opt["stellvertreter"])
    bpy.ops.object.modifier_apply(modifier=rm.name)
    print(f"[riggen] Abguss: {len(abguss.data.polygons)} Flaechen")
    skelett.select_set(True)
    bpy.context.view_layer.objects.active = skelett
    bpy.ops.object.parent_set(type="ARMATURE_AUTO")
    bpy.ops.object.select_all(action="DESELECT")
    figur.select_set(True)
    skelett.select_set(True)
    bpy.context.view_layer.objects.active = skelett
    bpy.ops.object.parent_set(type="ARMATURE_NAME")
    dt = figur.modifiers.new("gewichte", "DATA_TRANSFER")
    dt.object = abguss
    dt.use_vert_data = True
    dt.data_types_verts = {"VGROUP_WEIGHTS"}
    dt.vert_mapping = "POLYINTERP_NEAREST"
    dt.layers_vgroup_select_src = "ALL"
    dt.layers_vgroup_select_dst = "NAME"
    bpy.context.view_layer.objects.active = figur
    # Data Transfer muss vor dem Armature-Modifier stehen
    while figur.modifiers.find("gewichte") > 0:
        bpy.ops.object.modifier_move_up(modifier="gewichte")
    bpy.ops.object.modifier_apply(modifier="gewichte")
    bpy.data.objects.remove(abguss)
else:
    bpy.ops.object.parent_set(type="ARMATURE_AUTO")

# Bone Heat scheitert lautlos: Ecken ohne Gewicht bleiben beim Bewegen im Raum
# stehen und reissen das Netz auf. Deshalb zaehlen und notfalls dem naechsten
# Knochen geben.
# Feste Teile: alles andere raus, nur ihr Knochen mit vollem Gewicht.
starr = {g.index: g.name.split(":", 1)[1] for g in figur.vertex_groups if g.name.startswith("starr:")}
if starr:
    knochen_gruppen = {g.name: g for g in figur.vertex_groups if not g.name.startswith("starr:")}
    fest = 0
    for v in figur.data.vertices:
        ziel = next((starr[g.group] for g in v.groups if g.group in starr and g.weight > 0.5), None)
        if not ziel:
            continue
        for g in list(v.groups):
            if g.group not in starr:
                figur.vertex_groups[g.group].remove([v.index])
        knochen_gruppen[ziel].add([v.index], 1.0, "REPLACE")
        fest += 1
    print(f"[riggen] feste Teile: {fest} Ecken")

ohne = [v for v in figur.data.vertices if not any(g.weight > 0.001 for g in v.groups if not figur.vertex_groups[g.group].name.startswith("starr:"))]
print(f"[riggen] Ecken ohne Gewicht nach Bone Heat: {len(ohne)} von {len(figur.data.vertices)}")
if ohne:
    def abstand(p, a, b):
        ab = b - a
        t = max(0.0, min(1.0, (p - a).dot(ab) / ab.length_squared))
        return (a + ab * t - p).length
    segmente = [(n, k, s) for n, k, s, _ in KNOCHEN if n != "root"]
    for v in ohne:
        n = min(segmente, key=lambda seg: abstand(v.co, seg[1], seg[2]))[0]
        figur.vertex_groups[n].add([v.index], 1.0, "REPLACE")

# Kopf frei von den Flossen: Bei grossen Chibi-Koepfen liegen die Schultern
# so nah am Kopf, dass Bone Heat Kopf-Ecken teils den Flossen gab — beim
# Jubeln zog die erhobene Flosse das Gesicht zur Roehre (30.11.2026).
# Ueber dem Hals zaehlen nur Kopf und Rumpf.
grenze = P["hals"].z + 0.08
flossen = [figur.vertex_groups[n] for n in ("flipper.R", "flipper.L") if n in figur.vertex_groups]
kopf_gruppe = figur.vertex_groups.get("head")
befreit = 0
for v in figur.data.vertices:
    if v.co.z <= grenze:
        continue
    weg = 0.0
    for g in v.groups:
        if any(g.group == f.index for f in flossen) and g.weight > 0:
            weg += g.weight
            figur.vertex_groups[g.group].remove([v.index])
    if weg > 0 and kopf_gruppe:
        alt = next((g.weight for g in v.groups if g.group == kopf_gruppe.index), 0.0)
        kopf_gruppe.add([v.index], alt + weg, "REPLACE")
        befreit += 1
print(f"[riggen] Kopf von Flossen befreit: {befreit} Ecken")

# ---------------------------------------------------------------------------
# Schneeball (Robin, 29.11.2026: „beim Schneeball sieht man keinen Ball“)
# ---------------------------------------------------------------------------

# Ein eigener Knochen an der rechten Flosse und eine Kugel, die nur an ihm
# haengt. Erst NACH den Gewichten angelegt: Sonst verteilte Bone Heat Ecken
# der Figur auf ihn. Sichtbar ist der Ball nur im Schneeball — in jeder
# anderen Bewegung steht seine Skalierung auf fast null (siehe `bewegung`).
BALL_R = 0.07 * H
ball_mitte = P["hand_r"] + Vector((0, -0.04 * H, 0))
bpy.ops.object.select_all(action="DESELECT")
skelett.select_set(True)
bpy.context.view_layer.objects.active = skelett
bpy.ops.object.mode_set(mode="EDIT")
kb = arm_daten.edit_bones.new("ball")
kb.head, kb.tail = ball_mitte, ball_mitte + Vector((0, 0, BALL_R))
kb.parent = arm_daten.edit_bones["flipper.R"]
kb.use_deform = True
bpy.ops.object.mode_set(mode="OBJECT")

bpy.ops.mesh.primitive_uv_sphere_add(radius=BALL_R, location=ball_mitte, segments=24, ring_count=12)
ball = bpy.context.active_object
ball.name = "schneeball"
for poly in ball.data.polygons:
    poly.use_smooth = True
schnee = bpy.data.materials.new("schnee")
schnee.use_nodes = True
schnee_bsdf = schnee.node_tree.nodes["Principled BSDF"]
schnee_bsdf.inputs["Base Color"].default_value = (0.93, 0.96, 1.0, 1.0)
schnee_bsdf.inputs["Roughness"].default_value = 0.6
ball.data.materials.append(schnee)
ball.vertex_groups.new(name="ball").add(list(range(len(ball.data.vertices))), 1.0, "REPLACE")
ball.modifiers.new("skelett", "ARMATURE").object = skelett
ball.parent = skelett

# ---------------------------------------------------------------------------
# Bewegungen
# ---------------------------------------------------------------------------

# Weltachsen der Ruhehaltung. Vorzeichen geprueft (Rechte-Hand-Regel):
#   um +X positiv  -> oberes Ende kippt nach VORN (-Y)
#   um +Y positiv  -> rechte Flosse (bei -X) geht HOCH, linke runter
#   um +Z positiv  -> rechte Flosse schwingt nach VORN
X, Y, Z = Vector((1, 0, 0)), Vector((0, 1, 0)), Vector((0, 0, 1))

pose = skelett.pose
for pb in pose.bones:
    pb.rotation_mode = "QUATERNION"


def dreh(knochen, *teile):
    """Drehung eines Knochens aus Paaren (Weltachse, Grad), in Knochenachsen."""
    rest = skelett.data.bones[knochen].matrix_local.to_3x3().inverted()
    q = Quaternion()
    for achse, grad in teile:
        q = Quaternion(rest @ achse, math.radians(grad)) @ q
    return q


def schiebe(knochen, welt):
    rest = skelett.data.bones[knochen].matrix_local.to_3x3().inverted()
    return rest @ Vector(welt)


def bewegung(name, sekunden, bilder, schleife):
    """
    Legt eine Aktion aus Schluesselbildern an.
    bilder: {zeit_anteil: {knochen: {"r": [(achse, grad), ...], "t": (x,y,z)}}}
    Jeder Knochen, der irgendwo vorkommt, bekommt in jedem Schluesselbild einen
    Wert (fehlt er, gilt die Ruhe) - sonst haelt Blender den letzten Wert und
    die Bewegung haengt hinterher.
    """
    aktion = bpy.data.actions.new(name)
    skelett.animation_data_create()
    skelett.animation_data.action = aktion
    beteiligt = sorted({k for b in bilder.values() for k in b})
    for anteil, werte in sorted(bilder.items()):
        frame = 1 + round(anteil * sekunden * FPS)
        for k in beteiligt:
            pb = pose.bones[k]
            w = werte.get(k, {})
            pb.rotation_quaternion = dreh(k, *w.get("r", []))
            pb.location = schiebe(k, w.get("t", (0, 0, 0))) if "t" in w else Vector()
            pb.keyframe_insert("rotation_quaternion", frame=frame)
            pb.keyframe_insert("location", frame=frame)
        # Der Schneeball ist in JEDER Bewegung geschluesselt: ohne Schluessel
        # stuende er in Ruhegroesse an der Flosse, auch beim Winken.
        s = werte.get("ball", {}).get("s", 0.0)
        pose.bones["ball"].scale = Vector((max(s, 0.001),) * 3)
        pose.bones["ball"].keyframe_insert("scale", frame=frame)
    for kurve in aktion.fcurves:
        for kp in kurve.keyframe_points:
            kp.interpolation = "BEZIER"
            kp.easing = "AUTO"
    spur = skelett.animation_data.nla_tracks.new()
    spur.name = name
    spur.strips.new(name, 1, aktion)
    skelett.animation_data.action = None
    aktion.use_fake_user = True
    return aktion


def r(*teile):
    return {"r": list(teile)}


# LOBBY-SATZ (Startseite mit Gruppe, 29.11.2026): statt Kampfbewegungen die
# Emotes, die man in der Lobby abspielt. Alle Schleifen enden wie sie anfangen.

bewegung("stand", 1.6, {
    0.0: {"hips": {"t": (0, 0, 0)}, "head": r((X, 0)), "flipper.R": r((Y, 0)), "flipper.L": r((Y, 0))},
    0.5: {"hips": {"t": (0, 0, -0.015)}, "spine": r((X, 2)), "head": r((X, -3), (Y, 3)),
          "flipper.R": r((Y, 6)), "flipper.L": r((Y, -6))},
    1.0: {"hips": {"t": (0, 0, 0)}, "head": r((X, 0)), "flipper.R": r((Y, 0)), "flipper.L": r((Y, 0))},
}, True)

# winken: rechte Flosse hoch, wedelt zweimal, Kopf neigt sich freundlich.
# Nachgebessert (29.11.2026): Die Flosse ging bis 125 Grad und schwang nach
# hinten (Z negativ) — bei dem grossen Kopf klebte sie seitlich am Gesicht,
# und der Kopf neigte sich (Y negativ) auch noch zu ihr hin. Jetzt bleibt sie
# vor dem Koerper (Z positiv), und der Kopf weicht zur anderen Seite aus.
bewegung("winken", 1.2, {
    0.0: {},
    0.2: {"flipper.R": r((Y, 100), (Z, 38)), "head": r((Y, 7)), "spine": r((Y, 4))},
    0.4: {"flipper.R": r((Y, 110), (Z, 15)), "head": r((Y, 9)), "spine": r((Y, 4))},
    0.6: {"flipper.R": r((Y, 100), (Z, 40)), "head": r((Y, 7)), "spine": r((Y, 4))},
    0.8: {"flipper.R": r((Y, 110), (Z, 15)), "head": r((Y, 9)), "spine": r((Y, 4))},
    1.0: {},
}, False)

# tanzen: Huefte wiegt, Flossen schwingen gegengleich, kleine Huepfer.
tanz = {}
for anteil, seite in [(0.0, 1), (0.25, -1), (0.5, 1), (0.75, -1), (1.0, 1)]:
    tanz[anteil] = {
        "hips": {"r": [(Y, 12 * seite), (Z, 10 * seite)], "t": (0, 0, 0.03)},
        "spine": r((Y, -8 * seite)),
        "head": r((Y, 10 * seite), (X, -4)),
        "flipper.R": r((Y, 70 + 30 * seite), (Z, 15)),
        "flipper.L": r((Y, -70 + 30 * seite), (Z, 15)),
        "leg.R": r((X, -12 * max(seite, 0))),
        "leg.L": r((X, 12 * min(seite, 0))),
    }
for anteil in (0.125, 0.375, 0.625, 0.875):
    tanz[anteil] = {"hips": {"t": (0, 0, 0.09)}}
bewegung("tanzen", 1.6, tanz, True)

# jubeln: geht in die Knie, springt mit beiden Flossen hoch.
bewegung("jubeln", 1.0, {
    0.0: {},
    0.2: {"hips": {"t": (0, 0, -0.06)}, "spine": r((X, 8)), "flipper.R": r((Y, -10)), "flipper.L": r((Y, 10))},
    # Flossen als V nach vorn oben statt senkrecht (150 Grad): Senkrecht lagen
    # beide am Kopf an, und die Figur wurde zur Roehre (29.11.2026). Am 30.11.
    # noch flacher (100 Grad) und weiter vorn, weil grosse Chibi-Koepfe sonst
    # den Oberkoerper mitzogen.
    0.45: {"root": {"t": (0, 0, 0.28)}, "spine": r((X, -4)), "head": r((X, -6)),
           "flipper.R": r((Y, 100), (Z, 38)), "flipper.L": r((Y, -100), (Z, 38))},
    0.7: {"root": {"t": (0, 0, 0.05)}, "flipper.R": r((Y, 90), (Z, 32)), "flipper.L": r((Y, -90), (Z, 32)),
          "head": r((X, -4))},
    0.85: {"hips": {"t": (0, 0, -0.03)}},
    1.0: {},
}, False)

# lachen: Kopf in den Nacken, Bauch bebt, Flosse vor den Bauch.
lach = {0.0: {}, 1.0: {}}
for i, anteil in enumerate((0.15, 0.3, 0.45, 0.6, 0.75)):
    w = 1 if i % 2 == 0 else -1
    lach[anteil] = {"head": r((X, -14 - 3 * w)), "spine": r((X, -5 + 3 * w)),
                    "hips": {"t": (0, 0, -0.01 * (1 + w))},
                    "flipper.R": r((Y, 20), (Z, 55)), "flipper.L": r((Y, -20), (Z, 55))}
bewegung("lachen", 1.2, lach, False)

# verbeugen: Verbeugung, eine Flosse vor dem Bauch, die andere zur Seite.
# Flacher als zuerst (65 statt 35 Grad gesamt): Von vorn sah man bei der
# tiefen Verbeugung nur noch die Muetze (29.11.2026).
bewegung("verbeugen", 1.4, {
    0.0: {},
    0.35: {"spine": r((X, 22)), "head": r((X, 8)), "hips": {"r": [(X, 5)]},
           "flipper.R": r((Y, 10), (Z, 60)), "flipper.L": r((Y, -45))},
    0.65: {"spine": r((X, 22)), "head": r((X, 8)), "hips": {"r": [(X, 5)]},
           "flipper.R": r((Y, 10), (Z, 60)), "flipper.L": r((Y, -45))},
    1.0: {},
}, False)

# daumen: Flosse nach vorn gestreckt, kurzer Nicker - "Daumen hoch".
bewegung("daumen", 1.0, {
    0.0: {},
    0.3: {"flipper.R": r((Y, 60), (Z, 60)), "head": r((X, 6), (Y, -5)), "spine": r((Z, -6))},
    0.5: {"flipper.R": r((Y, 70), (Z, 60)), "head": r((X, -6), (Y, -5)), "spine": r((Z, -6))},
    0.75: {"flipper.R": r((Y, 60), (Z, 60)), "head": r((X, 4), (Y, -5)), "spine": r((Z, -6))},
    1.0: {},
}, False)

# schneeball: formt den Ball vor dem Bauch, holt hinter dem Kopf aus und
# wirft nach vorn — der Ball fliegt aus der Flosse und verschwindet.
bewegung("schneeball", 0.9, {
    0.0: {},
    0.15: {"flipper.R": r((Y, 35), (Z, 40)), "flipper.L": r((Y, -35), (Z, 40)), "ball": {"s": 1.0}},
    0.38: {"spine": r((Z, -15), (X, -8)), "flipper.R": r((Y, 105), (Z, -25)), "flipper.L": r((Y, -20), (Z, 20)),
           "hips": {"r": [(Z, -6)]}, "ball": {"s": 1.0}},
    0.56: {"spine": r((Z, 18), (X, 12)), "flipper.R": r((Y, 40), (Z, 80)), "hips": {"r": [(Z, 8)]},
           "ball": {"s": 1.0}},
    0.68: {"spine": r((Z, 14), (X, 8)), "flipper.R": r((Y, 35), (Z, 75)), "hips": {"r": [(Z, 6)]},
           "ball": {"s": 0.9, "t": (0, -0.30 * H, 0.08 * H)}},
    0.8: {"spine": r((Z, 6)), "flipper.R": r((Y, 20), (Z, 40)),
          "ball": {"s": 0.0, "t": (0, -0.60 * H, 0.12 * H)}},
    1.0: {},
}, False)

# ---------------------------------------------------------------------------
# Ausgabe
# ---------------------------------------------------------------------------

bpy.ops.object.select_all(action="SELECT")
bpy.ops.export_scene.gltf(
    filepath=AUSGANG,
    export_format="GLB",
    use_selection=False,
    export_animation_mode="NLA_TRACKS",
    export_force_sampling=True,
    # Alle Knochen mit: root verformt nichts, traegt aber den Sturz beim Tod.
    export_def_bones=False,
    export_yup=True,
)
print(f"[riggen] geschrieben: {AUSGANG}")

if VORSCHAU:
    bpy.ops.wm.save_as_mainfile(filepath=f"{VORSCHAU}/figur.blend")
