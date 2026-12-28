"""멀리서 보는 하늘섬(sky-far.glb). 첫 화면에서는 이것만 받고, 다가가면 sky-island.glb로 바꾼다.

실행: Blender --background --python scripts/blender/sky_far.py   (sky_island.py로 sky-island.glb를 새로 구운 뒤에 한 번)
관절과 재질 이름은 sky-island.glb와 같다. 본섬에서 하늘섬까지는 300이 넘어 화면 한 점이 약 .2다.
그보다 가는 조각은 버리고, 잎은 여덟 장에 한 장만 남겨 크게 하고, 남은 면은 줄인다.
"""
import os
import bmesh
import bpy

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
MODELS = os.path.join(ROOT, 'assets/models')
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=os.path.join(MODELS, 'sky-island.glb'), merge_vertices=True)


def islands(bm):
    seen = set()
    for start in bm.faces:
        if start in seen:
            continue
        seen.add(start)
        stack, found = [start], []
        while stack:
            face = stack.pop()
            found.append(face)
            for vert in face.verts:
                for other in vert.link_faces:
                    if other not in seen:
                        seen.add(other)
                        stack.append(other)
        yield found


for o in [o for o in bpy.data.objects if o.type == 'MESH']:
    before = len(o.data.polygons)
    joint, look = o.name.split('-')[:2]
    bm = bmesh.new()
    bm.from_mesh(o.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=.0005)
    drop, plain = [], set()                                    # plain은 줄이면 찌그러지는 네모난 조각
    for n, faces in enumerate(list(islands(bm))):
        verts = {v for f in faces for v in f.verts}
        lo = [min(v.co[k] for v in verts) for k in range(3)]
        size = sorted(max(v.co[k] for v in verts) - lo[k] for k in range(3))
        if look == 'leaf' and len(faces) < 6:
            if n % 8:
                drop += faces
            else:
                middle = sum((v.co for v in verts), next(iter(verts)).co * 0) / len(verts)
                for v in verts:
                    v.co = middle + (v.co - middle) * 2.6
        elif look != 'glow' and o.name != 'studio-paint' and (size[1] < .24 or size[2] < (.3 if joint == 'studio' else .9)):
            drop += faces
        elif len(faces) <= 40:
            plain.update(verts)
    keep = bm.verts.layers.deform.verify()
    for v in bm.verts:
        v[keep][0] = 0 if v in plain else 1
    spare = sum(1 for f in bm.faces if f.verts[0] in plain)
    bmesh.ops.delete(bm, geom=drop, context='FACES')
    bm.to_mesh(o.data)
    bm.free()
    total = len(o.data.polygons)
    if look not in ('glass', 'clear', 'panel') and (look != 'leaf' or '-soft' in o.name) and total - spare > 120:
        o.vertex_groups.new(name='round')
        m = o.modifiers.new('few', 'DECIMATE')
        m.vertex_group = 'round'
        m.ratio = (spare + (total - spare) * .14) / total
        bpy.context.view_layer.objects.active = o
        bpy.ops.object.modifier_apply(modifier=m.name)
    o.vertex_groups.clear()
    print('far', o.name, before, len(o.data.polygons))

out = os.path.join(MODELS, 'sky-far.glb')
bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', export_yup=True, export_vertex_color='ACTIVE', export_skins=False, export_animations=False, export_meshopt_compression_enable=True)
print('sky-far.glb', os.path.getsize(out))
