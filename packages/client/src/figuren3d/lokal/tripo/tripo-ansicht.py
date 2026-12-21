"""
Rendert ein Tripo-Modell (glb) mit derselben Kamera und demselben Licht wie
pinguin-haut.py, damit es direkt neben der Werkstatt-Figur stehen kann.

  blender -b -P tripo-ansicht.py -- --glb modell.glb --bild aus.png
        [--drehung 6] [--grunddrehung 0] [--licht '{...}'] [--proben 96] [--breite 720 --hoehe 900]

Das Modell wird auf 1,8 m Hoehe genormt, Fuesse auf z=0, Mitte auf x=y=0.
--grunddrehung dreht es vorab um Z, falls Tripo es nicht nach -Y blicken laesst.
"""
import bpy, math, sys, json
from mathutils import Vector, Matrix

argv = sys.argv[sys.argv.index("--") + 1:]
opt = {argv[i].lstrip("-"): argv[i + 1] for i in range(0, len(argv), 2)}
GLB = opt["glb"]
BILD = opt["bild"]
DREHUNG = float(opt.get("drehung", 6))
GRUND = float(opt.get("grunddrehung", 0))
PROBEN = int(opt.get("proben", 96))
BREITE = int(opt.get("breite", 720))
HOEHE = int(opt.get("hoehe", 900))
LICHT = json.loads(opt.get("licht", "{}"))
S = 1.8 / 750.0

bpy.ops.wm.read_factory_settings(use_empty=True)
szene = bpy.context.scene

bpy.ops.import_scene.gltf(filepath=GLB)
netze = [o for o in szene.objects if o.type == "MESH"]

# --mult "#FBF3E3": Grundfarbe mit einer Farbe multiplizieren (z. B. Weiß -> Logo-Creme), nur zur Probe.
if opt.get("mult"):
    h = opt["mult"].lstrip("#")
    lin = lambda c: (c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4)
    farbe = tuple(lin(int(h[i:i + 2], 16) / 255) for i in (0, 2, 4)) + (1.0,)
    for mat in bpy.data.materials:
        if not mat.use_nodes:
            continue
        nt = mat.node_tree
        bsdf = next((n for n in nt.nodes if n.type == "BSDF_PRINCIPLED"), None)
        if not bsdf or not bsdf.inputs["Base Color"].links:
            continue
        quelle = bsdf.inputs["Base Color"].links[0].from_socket
        mix = nt.nodes.new("ShaderNodeMix")
        mix.data_type = "RGBA"
        mix.blend_type = "MULTIPLY"
        mix.inputs["Factor"].default_value = 1.0
        nt.links.new(quelle, mix.inputs["A"])
        mix.inputs["B"].default_value = farbe
        nt.links.new(mix.outputs["Result"], bsdf.inputs["Base Color"])
        print(f"[tripo-ansicht] Grundfarbe x {opt['mult']} in {mat.name}")


def glas_aufbereiten(mat, rand=0.35, rand_alpha=0.55):
    """Helmglas: Rand nach Fresnel deckender, Rueckseite unsichtbar (glTF kennt nur festes Alpha)."""
    nt = mat.node_tree
    b = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
    grund = b.inputs["Alpha"].default_value
    lw = nt.nodes.new("ShaderNodeLayerWeight")
    lw.inputs["Blend"].default_value = rand
    geo = nt.nodes.new("ShaderNodeNewGeometry")
    r = nt.nodes.new("ShaderNodeMath")
    r.operation = "MULTIPLY_ADD"
    r.inputs[1].default_value = rand_alpha
    r.inputs[2].default_value = grund
    nt.links.new(lw.outputs["Fresnel"], r.inputs[0])
    w = nt.nodes.new("ShaderNodeMath")
    w.operation = "SUBTRACT"
    w.use_clamp = True
    nt.links.new(r.outputs[0], w.inputs[0])
    nt.links.new(geo.outputs["Backfacing"], w.inputs[1])
    nt.links.new(w.outputs[0], b.inputs["Alpha"])
    print(f"[tripo-ansicht] Glas aufbereitet: {mat.name} (Grund-Alpha {grund:.2f})")


for mat in bpy.data.materials:
    if mat.name.startswith("helmglas") and mat.use_nodes:
        glas_aufbereiten(mat)
punkte = []
for o in netze:
    mw = o.matrix_world
    punkte += [mw @ v.co for v in o.data.vertices]
lo = Vector([min(p[i] for p in punkte) for i in range(3)])
hi = Vector([max(p[i] for p in punkte) for i in range(3)])
h = hi.z - lo.z
f = float(opt.get("zielhoehe", 1.8)) / h
mitte = Vector(((lo.x + hi.x) / 2, (lo.y + hi.y) / 2, lo.z))
print(f"[tripo-ansicht] {len(netze)} Netze, {len(punkte)} Ecken, Hoehe roh {h:.3f}")
leer = bpy.data.objects.new("halter", None)
szene.collection.objects.link(leer)
for o in szene.objects:
    if o.parent is None and o is not leer:
        o.parent = leer
leer.matrix_world = (Matrix.Rotation(math.radians(DREHUNG + GRUND), 4, "Z")
                     @ Matrix.Scale(f, 4) @ Matrix.Translation(-mitte))


def flaechenlicht(name, ort, ziel, energie, farbe, groesse):
    l = bpy.data.lights.new(name, "AREA")
    l.energy = energie
    l.color = farbe
    l.size = groesse
    ob = bpy.data.objects.new(name, l)
    ob.location = ort
    ob.rotation_mode = "QUATERNION"
    ob.rotation_quaternion = (Vector(ziel) - Vector(ort)).to_track_quat("-Z", "Y")
    szene.collection.objects.link(ob)


def L(k, v):
    return LICHT.get(k, v)


flaechenlicht("haupt", L("haupt_ort", (1.6, -4.6, 2.3)), (0, 0, 0.95), L("haupt_e", 420), L("haupt_f", (1.0, 0.92, 0.84)), L("haupt_g", 4.0))
SPOTS = L("spots", [   # wie pinguin-haut.py: goldene Kopfkante + orange Schulter von hinten links
    {"ort": (-2.6, 2.4, 3.2), "ziel": (-0.1, 0, 1.25), "e": 2200, "kegel": 18},
    {"ort": (-3.4, 0.6, 1.6), "ziel": (-0.4, 0, 0.82), "e": 800, "kegel": 12},
])
for n, sp in enumerate(SPOTS):
    kl = bpy.data.lights.new(f"kante{n}", "SPOT")
    kl.energy = sp["e"]
    kl.color = sp.get("f", (1.0, 0.55, 0.22))
    kl.spot_size = math.radians(sp.get("kegel", 20))
    kl.spot_blend = sp.get("blend", 0.6)
    kl.shadow_soft_size = sp.get("g", 0.25)
    k = bpy.data.objects.new(f"kante{n}", kl)
    k.location = sp["ort"]
    k.rotation_mode = "QUATERNION"
    k.rotation_quaternion = (Vector(sp["ziel"]) - k.location).to_track_quat("-Z", "Y")
    szene.collection.objects.link(k)
flaechenlicht("fuell", L("fuell_ort", (-3.6, -2.4, 1.2)), (0, 0, 0.8), L("fuell_e", 25), L("fuell_f", (0.75, 0.80, 1.0)), 4.0)

welt = bpy.data.worlds.new("welt")
welt.use_nodes = True
welt.node_tree.nodes["Background"].inputs["Color"].default_value = tuple(L("welt_f", (0.42, 0.33, 0.25))) + (1,)
welt.node_tree.nodes["Background"].inputs["Strength"].default_value = L("welt", 0.06)
szene.world = welt

kam = bpy.data.objects.new("kamera", bpy.data.cameras.new("kamera"))
kam.data.lens = 85
kam.data.sensor_fit = "VERTICAL"
kam.data.sensor_height = 36
sicht_h = float(opt.get("sicht", 1.8 * HOEHE / 750))   # sichtbare Hoehe in m (--sicht fuer eigene Leinwand)
abstand = sicht_h * 85 / 36
mitte_z = float(opt.get("mitte_z", (845 - 450) * S))
versatz = float(opt.get("versatz", (BREITE / 2 - 335) * 1.8 / 750))
kam.location = (versatz, -abstand, mitte_z + 0.35)
kam.rotation_mode = "QUATERNION"
kam.rotation_quaternion = (Vector((versatz, 0, mitte_z)) - kam.location).to_track_quat("-Z", "Y")
szene.collection.objects.link(kam)
szene.camera = kam

szene.render.engine = "CYCLES"
szene.cycles.samples = PROBEN
szene.cycles.use_denoising = True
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
szene.render.resolution_x = BREITE
szene.render.resolution_y = HOEHE
szene.render.film_transparent = True
szene.view_settings.view_transform = "Standard"
szene.render.filepath = BILD
bpy.ops.render.render(write_still=True)
print(f"[tripo-ansicht] Bild: {BILD}")
