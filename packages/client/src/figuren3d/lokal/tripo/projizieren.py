"""
Skin-Textur ohne Tripo-Credits: die vier Konzeptansichten (vorn/links/hinten/rechts)
werden mit genau den Kameras, mit denen die V2-Vorlage gerendert wurde, auf das
V2-Netz projiziert und in dessen UV gebacken.

  blender -b -P projizieren.py -- --glb v2_dq.glb --ansichten <ordner> --aus skin.glb
        [--kante 2048] [--flaechen 400000] [--schaerfe 4]

<ordner> enthaelt ansicht_vorn.png, ansicht_links.png, ansicht_hinten.png, ansicht_rechts.png
im Format der Vorlage (900x900, ausgeschnitten mit 680x880+0+470 aus 1440x1800, mittig).

Gewicht je Ansicht = Sicht von der Kamera (Licht an der Kamera, direkt, gebacken) hoch
<schaerfe>; so gewinnt die Ansicht, die eine Stelle am geradesten sieht, und verdeckte
Stellen (Bauch hinter der Flosse) nehmen keine Farbe aus der falschen Ansicht.
Wo keine Ansicht hinsieht, bleibt die Tripo-Farbe von V2.
"""
import bpy, sys, math, os
import numpy as np
from mathutils import Vector, Matrix

a = sys.argv[sys.argv.index("--") + 1:]
opt = {a[i].lstrip("-"): a[i + 1] for i in range(0, len(a), 2)}
GLB, ORD, AUS = opt["glb"], opt["ansichten"], opt["aus"]
KANTE = int(opt.get("kante", 2048))
FLAECHEN = int(opt.get("flaechen", 400000))
SCHAERFE = float(opt.get("schaerfe", 4))
BREITE, HOEHE = 1440, 1800
S = 1.8 / 750.0
ANSICHTEN = [("vorn", 0), ("links", 270), ("hinten", 180), ("rechts", 90)]

bpy.ops.wm.read_factory_settings(use_empty=True)
szene = bpy.context.scene
bpy.ops.import_scene.gltf(filepath=GLB)
ob = next(o for o in szene.objects if o.type == "MESH")
mw = ob.matrix_world.copy()
ob.parent = None
ob.matrix_world = mw
for o in list(szene.objects):
    if o is not ob:
        bpy.data.objects.remove(o)
bpy.context.view_layer.objects.active = ob
ob.select_set(True)
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

# wie tripo-ansicht.py: Hoehe 1,8, Fuesse auf 0, Mitte auf 0, Blick nach -Y (Grunddrehung -90)
pts = np.empty(len(ob.data.vertices) * 3)
ob.data.vertices.foreach_get("co", pts)
pts = pts.reshape(-1, 3)
lo, hi = pts.min(0), pts.max(0)
f = 1.8 / (hi[2] - lo[2])
mitte = Vector(((lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, lo[2]))
ob.data.transform(Matrix.Rotation(math.radians(-90), 4, "Z") @ Matrix.Scale(f, 4) @ Matrix.Translation(-mitte))

# Reduzieren fuer schnelles Backen (UV bleibt)
if len(ob.data.polygons) > FLAECHEN:
    m = ob.modifiers.new("red", "DECIMATE")
    m.ratio = FLAECHEN / len(ob.data.polygons)
    bpy.ops.object.modifier_apply(modifier="red")
print(f"[proj] {len(ob.data.polygons)} Flaechen")

mat0 = ob.active_material
nt0 = mat0.node_tree
bsdf0 = next(n for n in nt0.nodes if n.type == "BSDF_PRINCIPLED")
alt_img = bsdf0.inputs["Base Color"].links[0].from_node.image
uv_haupt = ob.data.uv_layers.active.name

# Kameras genau wie beim Rendern der Vorlage (Figur um +d gedreht = Kamera um -d)
sicht_h = 1.8 * HOEHE / 750
abstand = sicht_h * 85 / 36
mitte_z = (845 - 450) * S
versatz = (BREITE / 2 - 335) * 1.8 / 750


def kamera(name, d):
    k = bpy.data.objects.new(name, bpy.data.cameras.new(name))
    k.data.lens = 85
    k.data.sensor_fit = "VERTICAL"
    k.data.sensor_height = 36
    R = Matrix.Rotation(math.radians(-d), 4, "Z")
    ort = Vector((versatz, -abstand, mitte_z + 0.35))
    ziel = Vector((versatz, 0, mitte_z))
    k.location = R @ ort
    k.rotation_mode = "QUATERNION"
    k.rotation_quaternion = (R @ ziel - k.location).to_track_quat("-Z", "Y")
    szene.collection.objects.link(k)
    return k


szene.render.engine = "CYCLES"
szene.cycles.samples = 16
szene.cycles.use_denoising = False
prefs = bpy.context.preferences.addons["cycles"].preferences
for typ in ("OPTIX", "CUDA"):
    try:
        prefs.compute_device_type = typ
        prefs.get_devices()
        if any(d.type == typ for d in prefs.devices):
            for d in prefs.devices:
                d.use = d.type == typ
            szene.cycles.device = "GPU"
            break
    except TypeError:
        continue
szene.render.resolution_x, szene.render.resolution_y = BREITE, HOEHE
welt = bpy.data.worlds.new("w")
welt.use_nodes = True
welt.node_tree.nodes["Background"].inputs["Strength"].default_value = 0.0
szene.world = welt


def bild_lesen(img):
    p = np.empty(img.size[0] * img.size[1] * 4, dtype=np.float32)
    img.pixels.foreach_get(p)
    return p.reshape(img.size[1], img.size[0], 4)


def backen(typ, ziel_img, mat):
    ob.data.materials.clear()
    ob.data.materials.append(mat)
    nt = mat.node_tree
    tn = nt.nodes.new("ShaderNodeTexImage")
    tn.image = ziel_img
    nt.nodes.active = tn
    ob.data.uv_layers.active = ob.data.uv_layers[uv_haupt]
    bpy.context.view_layer.objects.active = ob
    if typ == "DIFFUSE":
        bpy.ops.object.bake(type="DIFFUSE", pass_filter={"DIRECT"}, margin=8, uv_layer=uv_haupt)
    else:
        bpy.ops.object.bake(type="EMIT", margin=8, uv_layer=uv_haupt)
    return bild_lesen(ziel_img)


summe = np.zeros((KANTE, KANTE, 3), dtype=np.float64)
gewicht = np.zeros((KANTE, KANTE), dtype=np.float64)
for name, d in ANSICHTEN:
    k = kamera("k_" + name, d)
    # Ansicht auf 1440x1800 zurueckstellen (Gegenstueck zu crop 680x880+0+470, extent 900 mittig)
    quelle = os.path.join(ORD, f"ansicht_{name}.png")
    voll = os.path.join(bpy.app.tempdir, f"voll_{name}.png")
    os.system(f'magick "{quelle}" -crop 680x880+110+10 +repage -background white -extent 1440x1800-0-470 "{voll}"')
    bild = bpy.data.images.load(voll)

    # UV aus Kameraprojektion
    uv = ob.data.uv_layers.new(name="p_" + name)
    mod = ob.modifiers.new("up_" + name, "UV_PROJECT")
    mod.uv_layer = uv.name
    mod.projector_count = 1
    mod.projectors[0].object = k
    mod.aspect_x, mod.aspect_y = BREITE, HOEHE

    # Gewicht: weisses diffuses Material, Punktlicht an der Kamera
    lp = bpy.data.lights.new("l", "POINT")
    lp.energy = 2000
    lp.shadow_soft_size = 0.0
    lo_ = bpy.data.objects.new("l", lp)
    lo_.location = k.location
    szene.collection.objects.link(lo_)
    mw_ = bpy.data.materials.new("weiss")
    mw_.use_nodes = True
    next(n for n in mw_.node_tree.nodes if n.type == "BSDF_PRINCIPLED").inputs["Base Color"].default_value = (1, 1, 1, 1)
    wimg = bpy.data.images.new("w_" + name, KANTE, KANTE, float_buffer=True)
    w = backen("DIFFUSE", wimg, mw_)[..., 0].astype(np.float64)
    bpy.data.objects.remove(lo_)

    # Farbe: Bild ueber die Projektions-UV als Emission
    me = bpy.data.materials.new("proj")
    me.use_nodes = True
    nt = me.node_tree
    for n in list(nt.nodes):
        nt.nodes.remove(n)
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    em = nt.nodes.new("ShaderNodeEmission")
    ti = nt.nodes.new("ShaderNodeTexImage")
    ti.image = bild
    ti.extension = "CLIP"
    uvn = nt.nodes.new("ShaderNodeUVMap")
    uvn.uv_map = uv.name
    nt.links.new(uvn.outputs["UV"], ti.inputs["Vector"])
    nt.links.new(ti.outputs["Color"], em.inputs["Color"])
    nt.links.new(em.outputs["Emission"], out.inputs["Surface"])
    cimg = bpy.data.images.new("c_" + name, KANTE, KANTE, float_buffer=True)
    c = backen("EMIT", cimg, me)[..., :3].astype(np.float64)

    w = np.clip(w / max(w.max(), 1e-6), 0, 1) ** SCHAERFE
    summe += c * w[..., None]
    gewicht += w
    print(f"[proj] {name}: Gewicht max {w.max():.3f}, Anteil>0.05 {(w > 0.05).mean():.3f}")
    ob.modifiers.remove(mod)

# Rueckfall: alte Tripo-Farbe (linear) dort, wo keine Ansicht hinsieht
alt = bild_lesen(alt_img)
if alt.shape[0] != KANTE:
    alt_img.scale(KANTE, KANTE)
    alt = bild_lesen(alt_img)
alt_lin = np.where(alt[..., :3] <= 0.04045, alt[..., :3] / 12.92, ((alt[..., :3] + 0.055) / 1.055) ** 2.4)
# --rueckfall "#c47a3c": statt der V2-Farbe eine feste Skin-Grundfarbe (Scheitel, den keine
# Ansicht sieht — beim Lebkuchen blieb dort sonst ein navyblauer Fleck).
if opt.get("rueckfall"):
    h = opt["rueckfall"].lstrip("#")
    c = np.array([int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)])
    c = np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)
    alt_lin = np.broadcast_to(c, alt_lin.shape)
mix = np.clip(gewicht / float(opt.get("schwelle", 0.003)), 0, 1)[..., None]
farbe = summe / np.maximum(gewicht, 1e-6)[..., None]
farbe = farbe * mix + alt_lin * (1 - mix)
# zurueck nach sRGB fuer die Basisfarbe
srgb = np.where(farbe <= 0.0031308, farbe * 12.92, 1.055 * np.power(np.clip(farbe, 0, None), 1 / 2.4) - 0.055)
neu = bpy.data.images.new("skin_basis", KANTE, KANTE)
px = np.concatenate([np.clip(srgb, 0, 1), np.ones((KANTE, KANTE, 1))], axis=2).astype(np.float32)
neu.pixels.foreach_set(px.ravel())
neu.filepath_raw = AUS.replace(".glb", "_basis.png")
neu.file_format = "PNG"
neu.save()
print(f"[proj] Basisfarbe: {neu.filepath_raw}")

# Altes Material zurueck, Basisfarbe tauschen, Hilfs-UVs weg, exportieren
for n in [u.name for u in ob.data.uv_layers if u.name.startswith("p_")]:
    ob.data.uv_layers.remove(ob.data.uv_layers[n])
ob.data.uv_layers.active = ob.data.uv_layers[uv_haupt]
ob.data.materials.clear()
ob.data.materials.append(mat0)
bsdf0.inputs["Base Color"].links[0].from_node.image = neu
for o in list(szene.objects):
    if o is not ob:
        bpy.data.objects.remove(o)
bpy.ops.export_scene.gltf(filepath=AUS, export_format="GLB", use_selection=False, export_image_format="WEBP")
print(f"[proj] GLB: {AUS}")
