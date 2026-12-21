"""V2 roh (Tripo, Blick +X, 5 Mio. Flaechen) -> wie projizieren.py: 1,8 m, Blick -Y, Fuesse auf 0, 400k Flaechen.
  blender -b -P v2-normieren.py -- <ein.glb> <aus.glb> [flaechen]"""
import bpy, sys, math, numpy as np
from mathutils import Vector, Matrix
a = sys.argv[sys.argv.index("--") + 1:]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=a[0])
ob = next(o for o in bpy.context.scene.objects if o.type == "MESH")
mw = ob.matrix_world.copy(); ob.parent = None; ob.matrix_world = mw
for o in list(bpy.context.scene.objects):
    if o is not ob: bpy.data.objects.remove(o)
bpy.context.view_layer.objects.active = ob; ob.select_set(True)
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
p = np.empty(len(ob.data.vertices) * 3); ob.data.vertices.foreach_get("co", p); p = p.reshape(-1, 3)
lo, hi = p.min(0), p.max(0)
f = 1.8 / (hi[2] - lo[2])
ob.data.transform(Matrix.Rotation(math.radians(-90), 4, "Z") @ Matrix.Scale(f, 4) @ Matrix.Translation(-Vector(((lo[0]+hi[0])/2, (lo[1]+hi[1])/2, lo[2]))))
n = int(a[2]) if len(a) > 2 else 400000
if len(ob.data.polygons) > n:
    m = ob.modifiers.new("red", "DECIMATE"); m.ratio = n / len(ob.data.polygons)
    bpy.ops.object.modifier_apply(modifier="red")
ob.name = "bro"
bpy.ops.export_scene.gltf(filepath=a[1], export_format="GLB", export_image_format="WEBP")
print("[v2] fertig", len(ob.data.polygons))
