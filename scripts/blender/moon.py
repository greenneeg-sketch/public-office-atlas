"""달: NASA CGI Moon Kit(LRO 관측)의 색과 높이로 블렌더에서 달을 빚어, 지구에서 보이는 면 한 장으로 굽는다.

  B=https://assets.science.nasa.gov/content/dam/science/cds/svs/a000000/a004700/a004720
  curl -L -o color.jpg $B/lroc_color_2k.jpg ; curl -L -o height.tif $B/ldem_4_uint.tif
  /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup -P scripts/blender/moon.py -- color.jpg height.tif assets/moon.webp

초록 = 표면 밝기, 빨강·파랑 = 표면이 기운 방향(오른쪽, 위). 그날의 햇빛은 지도 코드가 비춘다.
"""
import sys

import bpy
import numpy as np

color_path, height_path, out = sys.argv[sys.argv.index('--') + 1:]
SIZE, RADIUS, EXAGGERATE = 640, 1737400.0, 3.0      # 높낮이를 세 배로 키워야 작은 달에서도 분화구가 보인다

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene


def load(path):
    image = bpy.data.images.load(path)
    image.colorspace_settings.name = 'Non-Color'
    return image


height = load(height_path)
w, h = height.size
grid = np.empty(w * h * height.channels, dtype=np.float32)
height.pixels.foreach_get(grid)
grid = grid.reshape(h, w, height.channels)[..., 0]        # 아래 줄이 남극
meters = (grid * 65535 - 20000) * .5                      # 0.5m 단위, 20000이 기준 높이
print('height', w, h, meters.min(), meters.max())

lat = (np.arange(h) + .5) / h * np.pi - np.pi / 2
lon = (np.arange(w) + .5) / w * 2 * np.pi - np.pi          # 가운데가 지구를 보는 쪽
r = 1 + EXAGGERATE * meters / RADIUS
x = r * np.cos(lat)[:, None] * np.sin(lon)[None]
y = r * np.sin(lat)[:, None]
z = r * np.cos(lat)[:, None] * np.cos(lon)[None]
near = slice(w // 4 - 8, 3 * w // 4 + 8)
points = np.stack([x, y, z], -1)[:, near]
rows, cols = points.shape[:2]
index = np.arange(rows * cols).reshape(rows, cols)
faces = np.stack([index[:-1, :-1], index[:-1, 1:], index[1:, 1:], index[1:, :-1]], -1).reshape(-1, 4)
mesh = bpy.data.meshes.new('moon')
mesh.from_pydata(points.reshape(-1, 3).tolist(), [], faces.tolist())
mesh.shade_smooth()
layer = mesh.uv_layers.new(name='map')
u = np.broadcast_to(((np.arange(w) + .5) / w)[near][None], (rows, cols)).ravel()
v = np.broadcast_to(((np.arange(h) + .5) / h)[:, None], (rows, cols)).ravel()
corners = faces.ravel()
layer.data.foreach_set('uv', np.stack([u[corners], v[corners]], -1).astype(np.float32).ravel())
moon = bpy.data.objects.new('moon', mesh)
scene.collection.objects.link(moon)

material = bpy.data.materials.new('moon')
material.use_nodes = True
nodes, links = material.node_tree.nodes, material.node_tree.links
nodes.clear()
picture = nodes.new('ShaderNodeTexImage')
picture.image = load(color_path)
grey = nodes.new('ShaderNodeRGBToBW')
links.new(picture.outputs['Color'], grey.inputs['Color'])
slope = nodes.new('ShaderNodeNewGeometry')
split = nodes.new('ShaderNodeSeparateXYZ')
links.new(slope.outputs['Normal'], split.inputs['Vector'])
join = nodes.new('ShaderNodeCombineColor')
for axis, channel in (('X', 'Red'), ('Y', 'Blue')):
    pack = nodes.new('ShaderNodeMath')
    pack.operation = 'MULTIPLY_ADD'
    pack.inputs[1].default_value = pack.inputs[2].default_value = .5
    links.new(split.outputs[axis], pack.inputs[0])
    links.new(pack.outputs[0], join.inputs[channel])
links.new(grey.outputs['Val'], join.inputs['Green'])
glow = nodes.new('ShaderNodeEmission')
links.new(join.outputs['Color'], glow.inputs['Color'])
links.new(glow.outputs['Emission'], nodes.new('ShaderNodeOutputMaterial').inputs['Surface'])
mesh.materials.append(material)

camera = bpy.data.objects.new('camera', bpy.data.cameras.new('camera'))
camera.data.type, camera.data.ortho_scale = 'ORTHO', 2 / .96       # 달의 반지름이 그림의 0.48이 된다
camera.location = (0, 0, 5)
scene.collection.objects.link(camera)
scene.camera = camera
world = bpy.data.worlds.new('w')
scene.world = world
world.use_nodes = True
world.node_tree.nodes['Background'].inputs[0].default_value = (.5, .6, .5, 1)
scene.render.engine = 'CYCLES'
scene.cycles.samples, scene.cycles.use_denoising, scene.cycles.max_bounces = 24, False, 0
scene.render.resolution_x = scene.render.resolution_y = SIZE
scene.view_settings.view_transform = 'Raw'
settings = scene.render.image_settings
settings.file_format, settings.color_mode, settings.quality = 'WEBP', 'RGB', 90
scene.render.use_file_extension = False
scene.render.filepath = out
bpy.ops.render.render(write_still=True)
