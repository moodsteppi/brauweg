"""
Astronauten-Helm auf den projizierten Anzug setzen: Tripo-Helmring (ring_dq.glb) um den Hals,
Glaskuppel als einfache Kugelschale mit wenig Alpha (keine Brechung, Gesicht bleibt klar) in Blender.

  blender -b -P helm-setzen.py -- --anzug astro_proj.glb --ring ring_dq.glb --aus astro_helm.glb
        [--ring_dreh 0] [--ring_r 0.60] [--ring_oben 1.00] [--kuppel_r 0.66] [--kuppel_y 0.0]

Der Anzug kommt aus projizieren.py (Hoehe 1,8, Blick nach -Y, Fuesse auf 0).
Masse aus der V2-Form: Hals z~0.90 (x +-0.38), Kopf z 0.9..1.8, Schnabelspitze y -0.57 bei z 1.1.
"""
import bpy, sys, math
import numpy as np
from mathutils import Vector, Matrix

a = sys.argv[sys.argv.index("--") + 1:]
opt = {a[i].lstrip("-"): a[i + 1] for i in range(0, len(a), 2)}
RING_DREH = float(opt.get("ring_dreh", 0))
RING_R = float(opt.get("ring_r", 0.60))       # Aussenradius des Rings
RING_OBEN = float(opt.get("ring_oben", 1.00))  # Oberkante des Rings
KUPPEL_R = float(opt.get("kuppel_r", 0.66))
KUPPEL_Y = float(opt.get("kuppel_y", 0.0))
KUPPEL_RING = float(opt.get("kuppel_ring", 0.52))  # Kuppelradius auf Hoehe der Ringoberkante
FLAECHEN_RING = int(opt.get("flaechen_ring", 300000))

bpy.ops.wm.read_factory_settings(use_empty=True)
szene = bpy.context.scene


def laden(pfad):
    vorher = set(szene.objects)
    bpy.ops.import_scene.gltf(filepath=pfad)
    neu = [o for o in szene.objects if o not in vorher]
    netz = next(o for o in neu if o.type == "MESH")
    mw = netz.matrix_world.copy()
    netz.parent = None
    netz.matrix_world = mw
    for o in neu:
        if o is not netz:
            bpy.data.objects.remove(o)
    bpy.ops.object.select_all(action="DESELECT")
    netz.select_set(True)
    bpy.context.view_layer.objects.active = netz
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    return netz


def punkte(ob):
    p = np.empty(len(ob.data.vertices) * 3)
    ob.data.vertices.foreach_get("co", p)
    return p.reshape(-1, 3)


anzug = laden(opt["anzug"])
anzug.name = "bro"

ring = laden(opt["ring"])
ring.name = "helmring"
if len(ring.data.polygons) > FLAECHEN_RING:
    m = ring.modifiers.new("red", "DECIMATE")
    m.ratio = FLAECHEN_RING / len(ring.data.polygons)
    bpy.ops.object.modifier_apply(modifier="red")
p = punkte(ring)
lo, hi = p.min(0), p.max(0)
# Ringkoerper ohne Antenne: untere 55 % der Hoehe
koerper = p[p[:, 2] < lo[2] + 0.55 * (hi[2] - lo[2])]
mx = (koerper[:, 0].min() + koerper[:, 0].max()) / 2
my = (koerper[:, 1].min() + koerper[:, 1].max()) / 2
r_roh = max(koerper[:, 0].max() - koerper[:, 0].min(), koerper[:, 1].max() - koerper[:, 1].min()) / 2
oben_roh = koerper[:, 2].max()
f = RING_R / r_roh
# Tripo blickt nach +X -> -90 auf -Y, dann Wunschdrehung
T = (Matrix.Translation((0, KUPPEL_Y, RING_OBEN)) @ Matrix.Rotation(math.radians(-90 + RING_DREH), 4, "Z")
     @ Matrix.Scale(f, 4) @ Matrix.Translation((-mx, -my, -oben_roh)))
ring.data.transform(T)
print(f"[helm] Ring: r_roh {r_roh:.3f} -> {RING_R}, Faktor {f:.3f}, {len(ring.data.polygons)} Flaechen")

# Kuppel: Mittelpunkt so, dass ihr Radius auf Ringoberkante KUPPEL_RING ist
dz = math.sqrt(max(KUPPEL_R ** 2 - KUPPEL_RING ** 2, 0))
mitte = Vector((0, KUPPEL_Y, RING_OBEN + dz))
bpy.ops.mesh.primitive_uv_sphere_add(segments=96, ring_count=48, radius=KUPPEL_R, location=mitte)
kuppel = bpy.context.active_object
kuppel.name = "helmglas"
bpy.ops.object.shade_smooth()
glas = bpy.data.materials.new("helmglas")
glas.use_nodes = True
b = next(n for n in glas.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
# Glas als duenne, fast durchsichtige Schale (Alpha statt Transmission): so sieht man in der Lobby
# den Hintergrund durch und nicht die dunkle Renderwelt; glTF kennt das als BLEND.
b.inputs["Base Color"].default_value = (0.80, 0.92, 1.0, 1)
b.inputs["Alpha"].default_value = float(opt.get("glas_alpha", 0.05))
b.inputs["Roughness"].default_value = 0.06
glas.surface_render_method = "BLENDED"
# Randglanz (Fresnel) und unsichtbare Rueckseite setzt der Renderer (tripo-ansicht.py: glas_aufbereiten),
# weil glTF nur das Grund-Alpha traegt. Materialname "helmglas" bleibt das Erkennungszeichen.
kuppel.data.materials.append(glas)
print(f"[helm] Kuppel: Mitte {tuple(round(v, 3) for v in mitte)}, r {KUPPEL_R}, Oberkante {mitte.z + KUPPEL_R:.3f}")

bpy.ops.object.select_all(action="SELECT")
bpy.ops.export_scene.gltf(filepath=opt["aus"], export_format="GLB", use_selection=False,
                          export_image_format="WEBP", export_apply=True)
print(f"[helm] GLB: {opt['aus']}")
