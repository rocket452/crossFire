# DREADNOUGHT hull: Quaternius' "Imperial" capital ship (Ultimate Spaceships pack, CC0) as one GLB with its purple
# atlas resized to 1024x1024 JPEG. The game recolours the atlas in a shader (dist/dreadnought-model.js).
# Headless Blender 4.0:
#   blender -b --python source/quaternius/build_dreadnought.py -- Imperial.gltf Imperial_Purple.png dist/city-assets/quaternius/imperial-dreadnought.glb
# Sources and hashes: source/quaternius/README.md.
import bpy,sys
argv=sys.argv[sys.argv.index('--')+1:]
src,tex,out=argv
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
img=bpy.data.images.load(tex);img.scale(1024,1024);img.name='Imperial_Purple'
for o in bpy.context.scene.objects:
  if o.type!='MESH':continue
  o.name='Imperial'
  for m in o.data.materials:
    m.name='ImperialHull'
    for n in m.node_tree.nodes:
      if n.type=='TEX_IMAGE':n.image=img
  print('tris',sum(len(p.vertices)-2 for p in o.data.polygons),'verts',len(o.data.vertices))
bpy.ops.export_scene.gltf(filepath=out,export_format='GLB',export_image_format='JPEG',export_jpeg_quality=88,export_texcoords=True,export_normals=True,export_materials='EXPORT',export_animations=False)
