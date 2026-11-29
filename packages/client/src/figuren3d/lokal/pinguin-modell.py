"""
Baut den Grundpinguin aus sauberen Formen — ohne KI-Netz (Robin, 29.11.2026:
„man merkt, dass es KI hochgerendert ist … die Brillen sehen verbuggt aus,
die Mütze ist nicht ganz clean, rund“).

  blender -b -P pinguin-modell.py -- --ausgang basis.glb --punkte basis.punkte.json \
      [--vorschau ordner] [--kopf 0.44]

WARUM MODELLIERT STATT AUS EINEM BILD: Ein Bild-zu-3D-Netz (TripoSG) ist
eine Klumpenform, auf die das Konzeptbild projiziert wird. Dünne, runde
Dinge — Brillenränder, Mützenschirm, Pupillen — werden dabei weich und
krumm, und hinten rät die Textur. Hier ist jede Form eine echte Form: Die
Brille ist ein Torus, die Augen sind glänzende Kugeln, Bauch und Gesicht
sind Farbe auf derselben glatten Haut (Eckfarben mit weicher Kante).

Ergebnis: eine GLB in Ruhehaltung (A-Pose, Blick nach -Y, 1,8 m) plus die
Gelenkpunkte für `riggen-lobby.py` (`--drehen-z 0`).
"""

import bpy
import bmesh
import json
import math
import os
import sys
from mathutils import Matrix, Vector

argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
opt = {}
i = 0
while i < len(argv):
    opt[argv[i].lstrip("-")] = argv[i + 1]
    i += 2

AUSGANG = opt["ausgang"]
PUNKTE_AUS = opt["punkte"]
VORSCHAU = opt.get("vorschau")
# Kopfradius. Robins Variante B (etwas kleiner als der alte Chibi) war 0,44;
# beim modellierten Pinguin wirkte das Gesicht damit zu klein, daher 0,50
# bei etwas schlankerem Rumpf.
KOPF_R = float(opt.get("kopf", 0.62))
# Rumpf-Massstab. Robin (29.11.2026): "mehr Chibi" - grosser Kopf, kleiner
# Koerper. Alle Rumpfteile (Flossen, Fuesse, Abzeichen) laufen mit.
RUMPF = float(opt.get("rumpf", 0.82))
# Gesichts-Massstab: Augen, Brille, Schnabel, Wangen wachsen mit dem Kopf.
F = KOPF_R / 0.50

bpy.ops.wm.read_factory_settings(use_empty=True)
szene = bpy.context.scene

# ---------------------------------------------------------------------------
# Werkzeuge
# ---------------------------------------------------------------------------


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
        # Die Farbe kommt aus den Ecken (Bauch, Gesicht) — glTF nimmt sie als
        # COLOR_0 mit, wenn das Material sie wirklich benutzt.
        knoten = m.node_tree.nodes.new("ShaderNodeVertexColor")
        knoten.layer_name = "farbe"
        m.node_tree.links.new(knoten.outputs["Color"], bsdf.inputs["Base Color"])
    return m


def srgb(hexwert):
    """Hex in lineares RGB (Blender rechnet linear, glTF speichert linear)."""
    h = hexwert.lstrip("#")
    def lin(c):
        c = int(c, 16) / 255
        return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
    return (lin(h[0:2]), lin(h[2:4]), lin(h[4:6]))


def kugel(name, mitte, radien, mat, segmente=48, ringe=24, glatt=True):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=segmente, ring_count=ringe, radius=1, location=(0, 0, 0))
    o = bpy.context.active_object
    o.name = name
    o.data.transform(Matrix.Diagonal((*radien, 1)))
    o.location = mitte
    if glatt:
        for p in o.data.polygons:
            p.use_smooth = True
    o.data.materials.append(mat)
    return o


def anwenden(o):
    bpy.ops.object.select_all(action="DESELECT")
    o.select_set(True)
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)


def drehe(o, achse, grad, um=None):
    """Dreht ein Objekt um eine Weltachse durch `um` (Vorgabe: seinen Ort)."""
    # Erst aktualisieren: Sonst ist matrix_world noch die alte (ohne den eben
    # gesetzten Ort), und das Teil landet nach dem Drehen am Ursprung.
    bpy.context.view_layer.update()
    um = Vector(um) if um is not None else o.location.copy()
    m = Matrix.Translation(um) @ Matrix.Rotation(math.radians(grad), 4, achse) @ Matrix.Translation(-um)
    o.matrix_world = m @ o.matrix_world


def glaetten(o, stufen=2):
    mod = o.modifiers.new("glatt", "SUBSURF")
    mod.levels = stufen
    mod.render_levels = stufen
    bpy.ops.object.select_all(action="DESELECT")
    o.select_set(True)
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.modifier_apply(modifier=mod.name)


def smoothstep(a, b, x):
    t = max(0.0, min(1.0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)


# ---------------------------------------------------------------------------
# Farben (gemalt wie der Hub: satt, freundlich, kein Grau)
# ---------------------------------------------------------------------------

DUNKEL = srgb("#2b3550")      # Ruecken, Kopf, Flossen: tiefes Schieferblau
CREME = srgb("#f6f1e7")       # Bauch und Gesichtsmaske
ORANGE = srgb("#f4952a")
GRUEN = srgb("#2f6a3b")       # Kappe
GRUEN_DUNKEL = srgb("#24532e")
GOLD = srgb("#f0b93a")
BRAUN = srgb("#6a3d12")
SCHWARZ = srgb("#16181d")
IRIS = srgb("#2a5db8")
WEISS = srgb("#ffffff")

m_haut = material("haut", DUNKEL, rauh=0.55, eckfarbe=True)
m_orange = material("orange", ORANGE, rauh=0.4)
m_augweiss = material("augweiss", WEISS, rauh=0.12)
m_iris = material("iris", IRIS, rauh=0.1)
m_pupille = material("pupille", SCHWARZ, rauh=0.08)
m_licht = material("glanzpunkt", WEISS, rauh=0.05, leuchten=1.5)
m_wange = material("wange", srgb("#f3a3a3"), rauh=0.6)
m_brille = material("brille", SCHWARZ, rauh=0.25, metall=0.2)
m_kappe = material("kappe", GRUEN, rauh=0.75)
m_schirm = material("schirm", GRUEN_DUNKEL, rauh=0.7)
# Wenig Metall: Der Renderer hat keine Umgebung, volles Metall wird dort braun.
m_gold = material("gold", GOLD, rauh=0.3, metall=0.3)
m_schrift = material("schrift", BRAUN, rauh=0.5)

# ---------------------------------------------------------------------------
# Koerper und Kopf: eine glatte Haut
# ---------------------------------------------------------------------------

KOERPER_M = Vector((0, 0, 0.60 * RUMPF))
KOERPER_R = Vector((0.49, 0.44, 0.57)) * RUMPF
# Der Kopf sitzt tief im Rumpf (kein Schneemann): Mitte nur 0,35 Kopfradien
# ueber dem Rumpfscheitel.
KOPF_M = Vector((0, -0.02, KOERPER_M.z + KOERPER_R.z + KOPF_R * 0.30))

rumpf = kugel("rumpf", KOERPER_M, KOERPER_R, m_haut)
kopf = kugel("kopf", KOPF_M, (KOPF_R * 1.04, KOPF_R * 0.98, KOPF_R), m_haut)
bpy.ops.object.select_all(action="DESELECT")
rumpf.select_set(True)
kopf.select_set(True)
bpy.context.view_layer.objects.active = rumpf
bpy.ops.object.join()
haut = bpy.context.active_object
haut.name = "haut"
anwenden(haut)
# Verschmelzen: Voxel-Neuvernetzung macht aus Kopf und Rumpf EINE Haut,
# danach glaettet ein weicher Uebergang den Hals.
rem = haut.modifiers.new("verschmelzen", "REMESH")
rem.mode = "VOXEL"
rem.voxel_size = 0.012
bpy.ops.object.modifier_apply(modifier=rem.name)
gl = haut.modifiers.new("hals", "SMOOTH")
gl.factor = 1.0
gl.iterations = 60
bpy.ops.object.modifier_apply(modifier=gl.name)
for p in haut.data.polygons:
    p.use_smooth = True

# Bauch und Gesicht als Eckfarbe mit weicher Kante.
farben = haut.data.color_attributes.new("farbe", "FLOAT_COLOR", "POINT")


def creme_anteil(p):
    if p.y > 0.05:
        return 0.0
    # Bauch: Ellipse vorn auf dem Rumpf
    bauch = ((p.x / (0.36 * RUMPF)) ** 2 + ((p.z - 0.56 * RUMPF) / (0.50 * RUMPF)) ** 2) ** 0.5
    a = 1 - smoothstep(0.97, 1.03, bauch)
    # Gesicht: zwei runde Augenfelder und ein Wangenbogen darunter (Herzform)
    for sx in (-1, 1):
        auge = (((p.x - sx * 0.16 * F) / (0.20 * F)) ** 2 + ((p.z - (KOPF_M.z + 0.03 * F)) / (0.22 * F)) ** 2) ** 0.5
        a = max(a, 1 - smoothstep(0.97, 1.03, auge))
    wange = ((p.x / (0.30 * F)) ** 2 + ((p.z - (KOPF_M.z - 0.12 * F)) / (0.17 * F)) ** 2) ** 0.5
    a = max(a, 1 - smoothstep(0.97, 1.03, wange))
    # Nur auf der Vorderseite: nach hinten blendet es aus.
    return a * (1 - smoothstep(-0.18, 0.02, p.y))


for idx, v in enumerate(haut.data.vertices):
    t = creme_anteil(v.co)
    c = [DUNKEL[k] * (1 - t) + CREME[k] * t for k in range(3)]
    farben.data[idx].color = (*c, 1.0)
haut.data.color_attributes.active_color = farben
# Grundfarbe weiss: Im glTF multipliziert die Eckfarbe mit ihr.
m_haut.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (1, 1, 1, 1)


def vorn_auf_kopf(x, z, abstand=0.0):
    """Punkt auf der Kopfvorderseite bei (x, z), um `abstand` nach vorn."""
    dx, dz = x - KOPF_M.x, z - KOPF_M.z
    rx, ry, rz = KOPF_R * 1.04, KOPF_R * 0.98, KOPF_R
    innen = max(0.0, 1 - (dx / rx) ** 2 - (dz / rz) ** 2)
    return Vector((x, KOPF_M.y - ry * math.sqrt(innen) - abstand, z))


# ---------------------------------------------------------------------------
# Gesicht
# ---------------------------------------------------------------------------

AUGE_Z = KOPF_M.z + 0.02 * F
AUGE_X = 0.16 * F
# Chibi: Augen etwas groesser, als der Kopf allein verlangt.
A = F * 1.08
teile = []
for sx in (-1, 1):
    x = sx * AUGE_X
    vorn = vorn_auf_kopf(x, AUGE_Z)
    teile.append(kugel(f"augweiss{sx}", vorn + Vector((0, 0.02, 0)) * A, (0.118 * A, 0.06 * A, 0.135 * A), m_augweiss))
    teile.append(kugel(f"iris{sx}", vorn + Vector((sx * -0.01, -0.028, -0.014)) * A, (0.084 * A, 0.03 * A, 0.094 * A), m_iris))
    teile.append(kugel(f"pupille{sx}", vorn + Vector((sx * -0.01, -0.048, -0.016)) * A, (0.05 * A, 0.02 * A, 0.057 * A), m_pupille))
    teile.append(kugel(f"glanz{sx}", vorn + Vector((sx * -0.01 + 0.026, -0.062, 0.026)) * A, (0.022 * A, 0.01 * A, 0.022 * A), m_licht, 16, 8))
    # Rosa Wangen unter den Augen — klein, weich, freundlich.
    wange = vorn_auf_kopf(sx * (AUGE_X + 0.08 * F), AUGE_Z - 0.15 * F, -0.006)
    teile.append(kugel(f"wange{sx}", wange, (0.055 * F, 0.012, 0.035 * F), m_wange, 24, 12))

# Schnabel: rundes, kurzes Dreieck aus einer gekippten Kugel
schnabel_ort = vorn_auf_kopf(0, KOPF_M.z - 0.09 * F, -0.02)
# Chibi: Schnabel klein im Verhaeltnis zum Kopf.
schnabel = kugel("schnabel", schnabel_ort + Vector((0, -0.045 * F, 0)), (0.085 * F, 0.095 * F, 0.055 * F), m_orange)
drehe(schnabel, "X", 12)
teile.append(schnabel)

# Brille: zwei echte Ringe, ein Steg, zwei Buegel nach hinten
GLAS_R = 0.13 * A
for sx in (-1, 1):
    mitte = vorn_auf_kopf(sx * AUGE_X, AUGE_Z, 0.075 * A)
    bpy.ops.mesh.primitive_torus_add(major_radius=GLAS_R, minor_radius=0.011, major_segments=64, minor_segments=12,
                                     location=mitte, rotation=(math.radians(90), 0, 0))
    ring = bpy.context.active_object
    ring.name = f"brillenring{sx}"
    for p in ring.data.polygons:
        p.use_smooth = True
    ring.data.materials.append(m_brille)
    teile.append(ring)
    # Buegel: vom Aussenrand nach hinten an den Kopf
    aussen = mitte + Vector((sx * GLAS_R, 0, 0))
    ziel = Vector((sx * KOPF_R * 0.97, KOPF_M.y - KOPF_R * 0.15, AUGE_Z + 0.01))
    laenge = (ziel - aussen).length
    bpy.ops.mesh.primitive_cylinder_add(radius=0.009, depth=laenge, vertices=12, location=(aussen + ziel) / 2)
    buegel = bpy.context.active_object
    buegel.name = f"buegel{sx}"
    buegel.rotation_mode = "QUATERNION"
    buegel.rotation_quaternion = Vector((0, 0, 1)).rotation_difference(ziel - aussen)
    buegel.data.materials.append(m_brille)
    teile.append(buegel)
steg_l = vorn_auf_kopf(-AUGE_X + GLAS_R, AUGE_Z + 0.02 * F, 0.07 * A)
steg_r = vorn_auf_kopf(AUGE_X - GLAS_R, AUGE_Z + 0.02 * F, 0.07 * A)
bpy.ops.mesh.primitive_cylinder_add(radius=0.009, depth=(steg_r - steg_l).length, vertices=12, location=(steg_l + steg_r) / 2,
                                    rotation=(0, math.radians(90), 0))
steg = bpy.context.active_object
steg.name = "steg"
steg.data.materials.append(m_brille)
teile.append(steg)

# ---------------------------------------------------------------------------
# Kappe: runde Kuppel, flacher Schirm nach vorn, Knopf oben
# ---------------------------------------------------------------------------

KAPPE_UNTEN = AUGE_Z + GLAS_R + 0.075 * F
# Flache Kuppel, die oben auf dem Kopf sitzt — hoeher gewoelbt sah sie von
# schraeg oben (Kamera des Renderers) wie ein Helm aus.
kuppel = kugel("kappe", KOPF_M + Vector((0, 0.02, 0.10 * F)), (KOPF_R * 0.97, KOPF_R * 0.96, KOPF_R * 0.80), m_kappe, 64, 32)
anwenden(kuppel)
bm = bmesh.new()
bm.from_mesh(kuppel.data)
# Schnitt vorn auf Stirnhoehe, hinten tiefer (wie eine Baseballkappe): Die
# Ebene geht durch die Stirn und faellt nach hinten ab. Durch die Mitte
# gelegt, lag die Vorderkante hoch, und der Schirm schwebte darunter.
bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:],
                       plane_co=(0, KOPF_M.y - KOPF_R, KAPPE_UNTEN), plane_no=(0, 0.22, 1), clear_inner=True)
# Unterkante als kleiner Wulst nach innen, damit kein offener Rand blitzt
rand = [e for e in bm.edges if e.is_boundary]
if rand:
    erg = bmesh.ops.extrude_edge_only(bm, edges=rand)
    neu = [v for v in erg["geom"] if isinstance(v, bmesh.types.BMVert)]
    for v in neu:
        richtung = Vector((v.co.x - KOPF_M.x, v.co.y - KOPF_M.y, 0))
        if richtung.length > 1e-6:
            v.co -= richtung.normalized() * 0.03
bm.to_mesh(kuppel.data)
bm.free()
for p in kuppel.data.polygons:
    p.use_smooth = True
teile.append(kuppel)

# Schirm: geschlossene Halbscheibe mit Dicke, leicht gewoelbt. (Aus einem
# halbierten Zylinder fielen die Deckel mit weg — uebrig blieb ein Ring.)
schirm = bpy.data.objects.new("schirm", bpy.data.meshes.new("schirm"))
szene.collection.objects.link(schirm)
bm = bmesh.new()
bogen = [bm.verts.new((math.cos(math.pi + math.pi * k / 40), math.sin(math.pi + math.pi * k / 40), 0.0)) for k in range(41)]
deckel = bm.faces.new(bogen)
erg = bmesh.ops.extrude_face_region(bm, geom=[deckel])
for v in (g for g in erg["geom"] if isinstance(g, bmesh.types.BMVert)):
    v.co.z -= 0.03
bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
# Die Seiten haengen etwas, wie bei einer echten Kappe (x im Einheitskreis).
for v in bm.verts:
    v.co.z -= 0.025 * v.co.x * v.co.x
bm.to_mesh(schirm.data)
bm.free()
schirm.data.transform(Matrix.Diagonal((KOPF_R * 0.80, KOPF_R * 0.85, 1.0, 1)))
schirm.location = (0, KOPF_M.y - KOPF_R * 0.62, KAPPE_UNTEN + 0.01)
# Deutlich nach unten geneigt: Von oben gesehen zeigt sich der Schirm so als
# Flaeche und nicht nur als Kante.
schirm.rotation_euler = (math.radians(-16), 0, 0)
schirm.data.materials.append(m_schirm)
bev = schirm.modifiers.new("rund", "BEVEL")
bev.width = 0.012
bev.segments = 3
bpy.ops.object.select_all(action="DESELECT")
schirm.select_set(True)
bpy.context.view_layer.objects.active = schirm
bpy.ops.object.modifier_apply(modifier=bev.name)
for p in schirm.data.polygons:
    p.use_smooth = True
teile.append(schirm)
kappenkopf = max((kuppel.matrix_world @ v.co).z for v in kuppel.data.vertices)
teile.append(kugel("knopf", (0, KOPF_M.y + 0.03, kappenkopf), (0.045, 0.045, 0.03), m_kappe, 24, 12))

# ---------------------------------------------------------------------------
# Flossen und Fuesse
# ---------------------------------------------------------------------------

SCHULTER_Z = KOERPER_M.z + 0.30 * RUMPF
# Flossen haengen schraeg nach unten (55 Grad): Waagerecht abstehend wirkten
# sie im Stand wie ausgebreitete Arme. Namen mit _r/_l — riggen-lobby.py
# teilt ihnen danach den Knochen fest zu.
FLOSSE_WINKEL = 50
for sx in (-1, 1):
    seite = "r" if sx < 0 else "l"
    schulter = Vector((sx * 0.38 * RUMPF, 0.0, SCHULTER_Z))
    a = math.radians(FLOSSE_WINKEL)
    richtung = Vector((sx * math.cos(a), 0, -math.sin(a)))
    flosse = kugel(f"flosse_{seite}", schulter + richtung * 0.22 * RUMPF, (0.27 * RUMPF, 0.08 * RUMPF, 0.125 * RUMPF), m_haut)
    drehe(flosse, "Y", sx * FLOSSE_WINKEL)
    teile.append(flosse)
    fuss = kugel(f"fuss_{seite}", (sx * 0.20 * RUMPF, -0.16 * RUMPF, 0.035), (0.13 * RUMPF, 0.19 * RUMPF, 0.045), m_orange)
    teile.append(fuss)
    for zx in (-1, 0, 1):
        teile.append(kugel(f"zeh_{seite}{zx + 1}", ((sx * 0.20 + zx * 0.07) * RUMPF, (-0.33 + abs(zx) * 0.03) * RUMPF, 0.035), (0.05 * RUMPF, 0.055 * RUMPF, 0.04), m_orange, 24, 12))
HAND_AB = 0.48 * RUMPF  # Abstand Schulter -> Flossenspitze entlang der Richtung

# Flossen tragen die dunkle Haut ohne Eckfarbe: eigenes Material.
m_flosse = material("flosse", DUNKEL, rauh=0.55)
for o in teile:
    if o.name.startswith("flosse"):
        o.data.materials.clear()
        o.data.materials.append(m_flosse)

# ---------------------------------------------------------------------------
# Abzeichen: goldene Muenze mit „BG“
# ---------------------------------------------------------------------------

ABZ_Z = KOERPER_M.z + 0.12 * RUMPF
bauch_y = KOERPER_M.y - KOERPER_R.y * math.sqrt(max(0.0, 1 - ((ABZ_Z - KOERPER_M.z) / KOERPER_R.z) ** 2))
bpy.ops.mesh.primitive_cylinder_add(radius=0.115 * RUMPF, depth=0.03, vertices=64, location=(0, bauch_y - 0.008, ABZ_Z),
                                    rotation=(math.radians(90), 0, 0))
muenze = bpy.context.active_object
muenze.name = "abzeichen"
muenze.data.materials.append(m_gold)
bev = muenze.modifiers.new("rund", "BEVEL")
bev.width = 0.008
bev.segments = 3
bpy.ops.object.modifier_apply(modifier=bev.name)
teile.append(muenze)
bpy.ops.object.text_add(location=(0, bauch_y - 0.026, ABZ_Z - 0.04 * RUMPF), rotation=(math.radians(90), 0, 0))
schrift = bpy.context.active_object
schrift.data.body = "BG"
schrift.data.align_x = "CENTER"
schrift.data.size = 0.12 * RUMPF
schrift.data.extrude = 0.006
schrift.data.bevel_depth = 0.002
bpy.ops.object.convert(target="MESH")
schrift = bpy.context.active_object
schrift.name = "schrift"
schrift.data.materials.append(m_schrift)
teile.append(schrift)

# ---------------------------------------------------------------------------
# Auf 1,8 m bringen, Gelenkpunkte schreiben, ausgeben
# ---------------------------------------------------------------------------

alle = [haut] + teile
for o in alle:
    anwenden(o)
unten = min((o.matrix_world @ v.co).z for o in alle for v in o.data.vertices)
oben = max((o.matrix_world @ v.co).z for o in alle for v in o.data.vertices)
faktor = 1.8 / (oben - unten)
for o in alle:
    o.data.transform(Matrix.Scale(faktor, 4) @ Matrix.Translation((0, 0, -unten)))
    o.data.update()
print(f"[modell] Hoehe {oben - unten:.3f} -> 1.8 (x{faktor:.3f}), Kopf r {KOPF_R}")


def p(x, y, z):
    return [round(x * faktor, 4), round(y * faktor, 4), round((z - unten) * faktor, 4)]


hals_z = KOERPER_M.z + KOERPER_R.z * 0.80
punkte = {
    "_quelle": "pinguin-modell.py (modelliert, 29.11.2026)",
    "koerperhoehe": 1.8,
    "boden": p(0, 0, unten),
    "huefte": p(0, 0, KOERPER_M.z - 0.15 * RUMPF),
    "brust": p(0, 0, KOERPER_M.z + 0.25 * RUMPF),
    "hals": p(0, 0, hals_z),
    "scheitel": p(0, 0, oben),
    "schulter_r": p(-0.38 * RUMPF, 0, SCHULTER_Z),
    "hand_r": p(-0.38 * RUMPF - HAND_AB * math.cos(math.radians(FLOSSE_WINKEL)), 0, SCHULTER_Z - HAND_AB * math.sin(math.radians(FLOSSE_WINKEL))),
    "schulter_l": p(0.38 * RUMPF, 0, SCHULTER_Z),
    "hand_l": p(0.38 * RUMPF + HAND_AB * math.cos(math.radians(FLOSSE_WINKEL)), 0, SCHULTER_Z - HAND_AB * math.sin(math.radians(FLOSSE_WINKEL))),
    "bein_r": p(-0.20 * RUMPF, 0, 0.26 * RUMPF),
    "knoechel_r": p(-0.20 * RUMPF, 0, 0.07),
    "zeh_r": p(-0.20 * RUMPF, -0.32 * RUMPF, 0.035),
    "bein_l": p(0.20 * RUMPF, 0, 0.26 * RUMPF),
    "knoechel_l": p(0.20 * RUMPF, 0, 0.07),
    "zeh_l": p(0.20 * RUMPF, -0.32 * RUMPF, 0.035),
}
with open(PUNKTE_AUS, "w", encoding="utf-8") as f:
    json.dump(punkte, f, indent=1)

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
        cam.rotation_euler = tuple(math.radians(g) for g in dreh)
        szene.render.filepath = os.path.join(VORSCHAU, f"modell-{name}.png")
        bpy.ops.render.render(write_still=True)
    bpy.data.objects.remove(cam)
    bpy.data.objects.remove(licht)

bpy.ops.object.select_all(action="SELECT")
bpy.ops.export_scene.gltf(filepath=AUSGANG, export_format="GLB", use_selection=False, export_yup=True)
print(f"[modell] geschrieben: {AUSGANG}")
