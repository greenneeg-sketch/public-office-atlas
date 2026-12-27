"""사옥 안에 드는 빛을 셈해 모서리마다 굽고, 방 한가운데서 본 둘레 그림을 남긴다(sky_lobby.py가 부른다).

빛: 유리로 든 하늘빛과 천장 조명이 벽에 되튄 것까지 더한 밝기. 색의 네 번째 자리에 제곱근으로 담는다.
둘레 그림(assets/sky-rooms.webp): 위에서부터 아트리움·카페·7층의 낮, 같은 순서의 밤. 가운데가 -z, 오른쪽이 +x를 본다.
"""
import math
import os
import bpy
import numpy as np
from mathutils import Euler

HERE = os.path.dirname(os.path.abspath(__file__))
FULL = 2.2                                                                           # 이 밝기를 1로 담는다
EYES = [(-2.7, 1.5, 2.6), (-9.6, 1.4, 3.2), (-9.8, 10.2, 2.6)]                       # sky-island.js의 rooms와 같다
WIDE, TALL = 768, 384
MOVING = ('door', 'panel', 'revolve', 'cab')                                        # 실행 중에 제자리로 옮겨지는 것들
FAST = bool(os.environ.get('FAST'))                                                 # 모양만 볼 때


def skin(name, kind):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    tree = m.node_tree
    tree.nodes.clear()
    out, tone = tree.nodes.new('ShaderNodeOutputMaterial'), tree.nodes.new('ShaderNodeVertexColor')
    if kind == 'glow':
        node = tree.nodes.new('ShaderNodeEmission'); node.inputs['Strength'].default_value = 7
        tree.links.new(tone.outputs['Color'], node.inputs['Color'])
    elif kind == 'plain':
        node = tree.nodes.new('ShaderNodeBsdfDiffuse')
        tree.links.new(tone.outputs['Color'], node.inputs['Color'])
    else:
        node = tree.nodes.new('ShaderNodeBsdfPrincipled')
        node.inputs['Roughness'].default_value = .25
        tree.links.new(tone.outputs['Color'], node.inputs['Base Color'])
    tree.links.new(node.outputs[0], out.inputs['Surface'])
    return m


def world(day):
    w = bpy.data.worlds.new('rooms')
    w.use_nodes = True
    back = w.node_tree.nodes['Background']
    back.inputs[0].default_value = (.62, .80, 1, 1) if day else (.03, .05, .11, 1)
    back.inputs[1].default_value = 1.1 if day else 1
    return w


def level_of(o):
    """지금 켜진 빛과 보이는 물체로 o의 모서리마다 밝기를 굽는다."""
    mesh, count = o.data, len(o.data.loops)
    layer = mesh.color_attributes.new('shine', 'FLOAT_COLOR', 'CORNER')
    mesh.color_attributes.active_color = layer
    bpy.ops.object.select_all(action='DESELECT')
    o.select_set(True); bpy.context.view_layer.objects.active = o
    bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'}, target='VERTEX_COLORS')
    a = np.empty(count * 4, 'f'); mesh.color_attributes['shine'].data.foreach_get('color', a)
    level = a.reshape(-1, 4)[:, :3] @ (.3, .59, .11)
    # 다른 물체 속에 묻힌 모서리는 새까맣게 나와 벽에 얼룩을 만든다. 같은 면의 밝은 쪽에 맞춰 끌어올린다.
    starts, totals = np.empty(len(mesh.polygons), 'i'), np.empty(len(mesh.polygons), 'i')
    mesh.polygons.foreach_get('loop_start', starts); mesh.polygons.foreach_get('loop_total', totals)
    face = np.repeat(np.arange(len(totals)), totals)[np.argsort(np.concatenate([np.arange(a, a + n) for a, n in zip(starts, totals)]))]
    best = np.zeros(len(totals)); np.maximum.at(best, face, level)
    level = np.maximum(level, best[face] * .55)
    # 같은 자리 같은 방향의 모서리끼리 고르게 해 얼룩을 없앤다
    spot = np.empty(count, 'i'); mesh.loops.foreach_get('vertex_index', spot)
    points = np.empty(len(mesh.vertices) * 3, 'f'); mesh.vertices.foreach_get('co', points); points = points.reshape(-1, 3)
    way = np.empty(count * 3, 'f'); mesh.corner_normals.foreach_get('vector', way)
    key = np.concatenate([np.round(points[spot] * 200), np.round(way.reshape(-1, 3) * 4)], 1).astype('i')
    _, group = np.unique(key, axis=0, return_inverse=True)
    group = group.ravel()
    level = (np.bincount(group, level) / np.bincount(group))[group]
    out = np.sqrt(np.clip(level / FULL, 0, 1))
    print('빛', o.name, count, 'mean', round(float(level.mean()), 2), 'p95', round(float(np.quantile(level, .95)), 2))
    mesh.color_attributes.remove(mesh.color_attributes['shine'])
    mesh.color_attributes.active_color = mesh.color_attributes['Color']
    return out


def bake_rooms(joined):
    scene = bpy.context.scene
    keep_samples, keep_world = scene.cycles.samples, scene.world
    mine = [o for *_, o in joined]
    before = set(bpy.data.objects)
    for name in ('sky-island', 'sky-fine'):
        bpy.ops.import_scene.gltf(filepath=os.path.join(HERE, f'../../assets/models/{name}.glb'))
    around = [o for o in bpy.data.objects if o not in before]
    plain, glow, glossy = skin('bake-plain', 'plain'), skin('bake-glow', 'glow'), skin('bake-glossy', 'glossy')
    hidden = []
    for o in around:
        if o.type != 'MESH': continue
        if o.name.startswith(('islet', 'dish')): o.hide_render = True; continue
        look = o.name.split('.')[0].split('-')[-1]
        if look in ('clear', 'glass'): o.hide_render = True; hidden.append((o, look))
        o.data.materials.clear(); o.data.materials.append(glow if look == 'glow' else glossy if look == 'glass' else plain)
        if o.data.color_attributes: o.data.color_attributes.render_color_index = 0
    for joint, look, _, o in joined:
        o.data.materials.clear(); o.data.materials.append(glow if look == 'glow' else plain)
        if look in ('clear', 'glass') or joint in MOVING: o.hide_render = True
    shine = {}
    scene.world, scene.cycles.samples = world(True), 24 if FAST else 160
    scene.cycles.max_bounces, scene.cycles.diffuse_bounces = 5, 5
    for joint, look, _, o in joined:
        if look in ('glow', 'clear', 'glass'): continue
        if joint in MOVING: shine[o.name] = np.full(len(o.data.loops), math.sqrt(.42 / FULL), 'f'); continue
        shine[o.name] = level_of(o)
    # 둘레 그림
    for o, look in hidden: o.hide_render = look == 'clear'
    for joint, look, _, o in joined:
        if look == 'glass' and joint not in MOVING: o.hide_render = False; o.data.materials.clear(); o.data.materials.append(glossy)
    eye = bpy.data.objects.new('eye', bpy.data.cameras.new('eye'))
    scene.collection.objects.link(eye)
    eye.data.type, eye.data.panorama_type = 'PANO', 'EQUIRECTANGULAR'
    eye.data.clip_start = .02
    eye.rotation_euler = Euler((math.pi / 2, 0, 0))
    scene.camera = eye
    scene.render.resolution_x, scene.render.resolution_y, scene.render.resolution_percentage = WIDE, TALL, 100
    scene.view_settings.view_transform = 'Standard'
    scene.cycles.samples, scene.cycles.use_denoising = 48, True
    strips = []
    for day in (True, False):
        scene.world = world(day)
        for x, y, z in EYES:
            eye.location = (x, -z, y)
            path = os.path.join(bpy.app.tempdir, f'room{len(strips)}.png')
            scene.render.image_settings.file_format, scene.render.filepath = 'PNG', path
            bpy.ops.render.render(write_still=True)
            shot = bpy.data.images.load(path)
            a = np.empty(WIDE * TALL * 4, 'f'); shot.pixels.foreach_get(a)
            strips.append(a.reshape(TALL, WIDE, 4))
    sheet = np.concatenate(strips[::-1])
    image = bpy.data.images.new('rooms', WIDE, TALL * len(strips))
    image.pixels.foreach_set(sheet.ravel())
    out = os.path.join(HERE, '../../assets/sky-rooms.webp')
    image.filepath_raw, image.file_format = out, 'WEBP'
    image.save(quality=84)
    print('sky-rooms.webp', os.path.getsize(out))
    for o in around + [eye]: bpy.data.objects.remove(o)
    for o in mine: o.hide_render = False; o.data.materials.clear()
    scene.world, scene.cycles.samples, scene.cycles.use_denoising = keep_world, keep_samples, False
    return shine


def bake_suite(joined):
    """편집실: 방과 문 벽을 함께 두고 굽는다. 따로 노는 조각은 고른 밝기로 둔다."""
    scene = bpy.context.scene
    keep_samples, keep_world = scene.cycles.samples, scene.world
    plain, glow, shine = skin('bake-plain', 'plain'), skin('bake-glow', 'glow'), {}
    glow.node_tree.nodes['Emission'].inputs['Strength'].default_value = 26
    dim = world(False); dim.node_tree.nodes['Background'].inputs[1].default_value = 1.2
    scene.world, scene.cycles.samples, scene.cycles.max_bounces, scene.cycles.diffuse_bounces = dim, 24 if FAST else 200, 6, 6
    for joint, look, _, o in joined: o.data.materials.clear(); o.data.materials.append(glow if look == 'glow' else plain)
    for joint, look, _, o in joined:
        if look == 'glow': continue
        if joint in ('door', 'ends'): shine[o.name] = np.full(len(o.data.loops), math.sqrt((.42 if joint == 'door' else .5) / FULL), 'f'); continue
        for other, *_, q in joined: q.hide_render = other not in ('room', 'front') and other != joint
        shine[o.name] = level_of(o)
    for *_, o in joined: o.hide_render = False; o.data.materials.clear()
    scene.world, scene.cycles.samples = keep_world, keep_samples
    return shine
