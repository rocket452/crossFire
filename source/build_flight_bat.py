"""Export the supplied animated bat directly when the separate static bat is unavailable.

blender --factory-startup --disable-autoexec -b --python source/build_flight_bat.py -- bat.fbx texture.jpeg vampire-bat.glb
Use only the private runtime directory for output.
"""
import math
import sys
from pathlib import Path

import bpy

fbx, texture, out = map(Path, sys.argv[sys.argv.index('--') + 1:])
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.fbx(filepath=str(fbx))
scene = bpy.context.scene
arm, = [obj for obj in scene.objects if obj.type == 'ARMATURE']
mesh, = [obj for obj in scene.objects if obj.type == 'MESH']
assert mesh.parent == arm and arm.animation_data.action
assert 'linkerVleugel' in arm.data.bones and 'rechterVleugel' in arm.data.bones

# The game's bat container rotates the old static bat by 90 degrees.
# Cancel that rotation here and fit the original wing span to the same space.
root = bpy.data.objects.new('Flight', None)
scene.collection.objects.link(root)
# Keep the FBX parent that carries unit scale and the authored axes.
arm.parent.parent = root
for obj in list(scene.objects):
    if obj not in (arm, mesh, root, arm.parent):
        bpy.data.objects.remove(obj, do_unlink=True)
root.rotation_euler.x = -math.pi / 2
root.scale = (3.6,) * 3
material = bpy.data.materials.new('Flight membrane')
material.use_nodes = True
material.use_backface_culling = False
nodes = material.node_tree.nodes
tint = nodes.new('ShaderNodeTexImage')
image = bpy.data.images.load(str(texture))
image.scale(1024, 1024)
image.pack()
tint.image = image
surface = nodes.get('Principled BSDF')
surface.inputs['Roughness'].default_value = .58
material.node_tree.links.new(tint.outputs['Color'], surface.inputs['Base Color'])
mesh.data.materials.clear()
mesh.data.materials.append(material)
# One full beat. The rest of the take contains other poses.
# Slide the take to zero to avoid two idle frames at each loop boundary.
for curve in arm.animation_data.action.fcurves:
    for key in curve.keyframe_points:
        key.co.x -= 2
        key.handle_left.x -= 2
        key.handle_right.x -= 2
scene.frame_start, scene.frame_end = 0, 18
scene.frame_set(0)
bpy.ops.export_scene.gltf(filepath=str(out), export_format='GLB', export_yup=True,
                          export_animations=True, export_animation_mode='ACTIVE_ACTIONS',
                          export_frame_range=True, export_force_sampling=True, export_image_format='JPEG')
