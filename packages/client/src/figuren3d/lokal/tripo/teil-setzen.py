"""
Ein Kopfteil (Muetze, Hoerner, Rennhelm) aus Tripo auf den projizierten Skin setzen.

  blender -b -P teil-setzen.py -- --anzug skin_proj.glb --teil teil_dq.glb --aus skin_teil.glb
        --breite 1.10 [--oben 1.95 | --unten 1.50] [--mitte_y 0.06] [--mitte_x 0]
        [--dreh 0] [--kipp 0] [--rollen 0] [--name helm_muetze] [--flaechen 300000]

Der Anzug kommt aus projizieren.py (Hoehe 1,8, Blick nach -Y, Fuesse auf 0).
Masse der V2-Form: Kopf z 0.9..1.8, breiteste Stelle z 1.3 (x +-0.524), Kopfmitte y ~0.06,
Gesicht bei y -0.44, Hinterkopf y +0.57.

Das Teil wird (nach Tripo-Lage: Blick nach +X, deshalb -90 Grad) gedreht (--dreh um Z,
--kipp um X, --rollen um Y), auf --breite in X skaliert und mit
seiner Bounding-Box auf --oben bzw. --unten und --mitte_x/--mitte_y gesetzt.
--kipp: negativ kippt die Oberseite nach hinten (Muetze), negativ dreht auch eine Front nach oben.
--mass_unten 0.2: Breite und Mitte nur aus dem untersten Anteil der Hoehe messen (Krempe der
Muetze, Enden des Haarreifs), damit Bommel oder Ohren das Mass nicht verfaelschen.
Der Name beginnt mit "helm", damit riggen-lobby.py es starr an den Kopf haengt und aus dem
Voxel-Abguss heraushaelt.
"""
import bpy, sys, math
import numpy as np
from mathutils import Matrix

a = sys.argv[sys.argv.index("--") + 1:]
opt = {a[i].lstrip("-"): a[i + 1] for i in range(0, len(a), 2)}
BREITE = float(opt["breite"])
DREH = float(opt.get("dreh", 0))
KIPP = float(opt.get("kipp", 0))
ROLLEN = float(opt.get("rollen", 0))
MX = float(opt.get("mitte_x", 0))
MY = float(opt.get("mitte_y", 0.06))
NAME = opt.get("name", "helm_teil")
FLAECHEN = int(opt.get("flaechen", 300000))
assert NAME.startswith("helm"), "Name muss mit helm beginnen (starr am Kopf im Rig)"

bpy.ops.wm.read_factory_settings(use_empty=True)
szene = bpy.context.scene


def laden(pfad):
    vorher = set(szene.objects)
    bpy.ops.import_scene.gltf(filepath=pfad)
    neu = [o for o in szene.objects if o not in vorher]
    netze = [o for o in neu if o.type == "MESH"]
    for o in netze:
        mw = o.matrix_world.copy()
        o.parent = None
        o.matrix_world = mw
    for o in neu:
        if o.type != "MESH":
            bpy.data.objects.remove(o)
    bpy.ops.object.select_all(action="DESELECT")
    for o in netze:
        o.select_set(True)
    bpy.context.view_layer.objects.active = netze[0]
    if len(netze) > 1:
        bpy.ops.object.join()
    netz = bpy.context.view_layer.objects.active
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    return netz


def punkte(ob):
    p = np.empty(len(ob.data.vertices) * 3)
    ob.data.vertices.foreach_get("co", p)
    return p.reshape(-1, 3)


anzug = laden(opt["anzug"])
anzug.name = "bro"

teil = laden(opt["teil"])
teil.name = NAME
if len(teil.data.polygons) > FLAECHEN:
    m = teil.modifiers.new("red", "DECIMATE")
    m.ratio = FLAECHEN / len(teil.data.polygons)
    bpy.ops.object.modifier_apply(modifier="red")

# Erst drehen (um den Ursprung), dann messen und einpassen.
R = (Matrix.Rotation(math.radians(-90 + DREH), 4, "Z") @ Matrix.Identity(4))
R = Matrix.Rotation(math.radians(ROLLEN), 4, "Y") @ Matrix.Rotation(math.radians(KIPP), 4, "X") @ R
teil.data.transform(R)
ANTEIL = float(opt.get("mass_unten", 1.0))
# --x_bereich 0,0.8: nur dieser Anteil der Breite zaehlt beim Messen (der Bommel der Muetze
# haengt seitlich tief und waere sonst die "Unterkante").
XB = [float(v) for v in opt.get("x_bereich", "0,1").split(",")]


def mass(p):
    lo, hi = p.min(0), p.max(0)
    w = hi[0] - lo[0]
    p = p[(p[:, 0] >= lo[0] + XB[0] * w) & (p[:, 0] <= lo[0] + XB[1] * w)]
    lo2 = p.min(0)
    q = p[p[:, 2] <= lo2[2] + ANTEIL * (p[:, 2].max() - lo2[2])]
    return q.min(0), hi, q.min(0), q.max(0)


p = punkte(teil)
lo, hi, qlo, qhi = mass(p)
f = BREITE / (qhi[0] - qlo[0])
teil.data.transform(Matrix.Scale(f, 4))
p = punkte(teil)
lo, hi, qlo, qhi = mass(p)
if "oben" in opt:
    dz = float(opt["oben"]) - hi[2]
else:
    dz = float(opt.get("unten", 1.5)) - lo[2]
teil.data.transform(Matrix.Translation((MX - (qlo[0] + qhi[0]) / 2, MY - (qlo[1] + qhi[1]) / 2, dz)))
p = punkte(teil)
print(f"[teil] {NAME}: Faktor {f:.3f}, {len(teil.data.polygons)} Flaechen, "
      f"x {p[:,0].min():.3f}..{p[:,0].max():.3f} y {p[:,1].min():.3f}..{p[:,1].max():.3f} "
      f"z {p[:,2].min():.3f}..{p[:,2].max():.3f}")

bpy.ops.object.select_all(action="SELECT")
bpy.ops.export_scene.gltf(filepath=opt["aus"], export_format="GLB", use_selection=False,
                          export_image_format="WEBP", export_apply=True)
print(f"[teil] GLB: {opt['aus']}")
