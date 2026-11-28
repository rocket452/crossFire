# Blender (headless) step of the FORGE mecha "Star Fox" conversion: a few thousand big flat-shaded facets in
# solid palette colours instead of textured PBR. Like decimate_mecha.py it exports only the mesh and its skin
# weights; transplant_mesh.py --flat-colors then takes the skeleton, inverse bind matrices and animations from the
# original file, so the rig and every clip stay byte-identical.
#
#   blender -b -P source/forge-mecha/starfox_mecha.py -- original.glb starfox-mesh.glb [target_triangles] [planar_degrees] [palette_size] [hull|collapse] [hull_gap]
#
# 1. Seam-split vertices are welded within each bone's part only (FORGE rigs are rigid: one bone per vertex), so
#    every bone's part stays a separate island and no face can ever span a joint.
# 2. Every original face gets a colour: the textured paint material is sampled from its base-colour texture
#    (area-weighted k-means palette of palette_size colours, default 6); solid materials keep their colour.
# 3. Per island (one bone's part in one material): planar dissolve (default 12 degrees) then an edge-collapse
#    decimate, with budgets summing to target_triangles (default 2000) and floors so small parts keep their shape.
# 4. Each final facet takes the palette colour most of its area covers on the original surface of its own bone
#    (nearest-surface lookup), written as a per-face COLOR_0; faces are flat (split normals) so the look holds in
#    any viewer, not only with flatShading.
import bpy, bmesh, math, sys
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

argv = sys.argv[sys.argv.index('--') + 1:]
src, dst = argv[0], argv[1]
target = int(argv[2]) if len(argv) > 2 else 2000
angle = float(argv[3]) if len(argv) > 3 else 12.0
palette_size = int(argv[4]) if len(argv) > 4 else 6
hull_islands = (argv[5] if len(argv) > 5 else 'hull') == 'hull'
hull_gap = float(argv[6]) if len(argv) > 6 else 0.035  # largest mean hull-to-surface gap, as a fraction of the island's size

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src, bone_heuristic='BLENDER', merge_vertices=False)
meshes = [o for o in bpy.context.scene.objects if o.type == 'MESH' and any(m.type == 'ARMATURE' for m in o.modifiers)]
assert len(meshes) == 1, 'expected one skinned mesh, found %d' % len(meshes)
obj = meshes[0]
me = obj.data
bone_names = {g.index: g.name for g in obj.vertex_groups}
before = sum(len(p.vertices) - 2 for p in me.polygons)


def dominant_bone(v):
    best = max(v.groups, key=lambda g: g.weight, default=None)
    return best.group if best else -1


# 1. Weld within each bone's part.
owner = [dominant_bone(v) for v in me.vertices]
bm = bmesh.new(); bm.from_mesh(me); bm.verts.ensure_lookup_table()
by_bone = {}
for v in bm.verts:
    by_bone.setdefault(owner[v.index], []).append(v)
for verts in by_bone.values():
    bmesh.ops.remove_doubles(bm, verts=verts, dist=1e-5)
bm.to_mesh(me); bm.free(); me.update()
owner = [dominant_bone(v) for v in me.vertices]


# 2. Colour of every original face, in linear RGB.
def srgb_to_linear(c):
    c = np.asarray(c, dtype=np.float64)
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def material_info(mat):
    """(base colour image or None, base colour factor linear RGB, emissive?) of an imported glTF material."""
    nodes = mat.node_tree.nodes if mat and mat.use_nodes else []
    bsdf = next((n for n in nodes if n.type == 'BSDF_PRINCIPLED'), None)
    image, factor = None, np.array([0.8, 0.8, 0.8])
    if bsdf:
        socket = bsdf.inputs['Base Color']
        if socket.is_linked:
            node = socket.links[0].from_node
            # The importer may put a Mix (factor multiply) between the texture and the BSDF.
            while node and node.type != 'TEX_IMAGE':
                linked = [i for i in node.inputs if i.is_linked]
                node = linked[0].links[0].from_node if linked else None
            image = node.image if node else None
        else:
            factor = np.array(socket.default_value[:3])
        strength = bsdf.inputs.get('Emission Strength')
        emissive = bool(strength and strength.default_value > 0 and any(bsdf.inputs['Emission Color'].default_value[:3]))
    else:
        emissive = False
    return image, factor, emissive


infos = [material_info(slot.material) for slot in obj.material_slots]
uv = me.uv_layers[0].data if me.uv_layers else None
face_color = np.zeros((len(me.polygons), 3))
face_area = np.array([p.area for p in me.polygons])
textured = np.zeros(len(me.polygons), dtype=bool)
pixels_cache = {}
for p in me.polygons:
    image, factor, _ = infos[p.material_index]
    if image is None or uv is None:
        face_color[p.index] = factor
        continue
    if image.name not in pixels_cache:
        w, h = image.size
        buf = np.empty(w * h * 4, dtype=np.float32); image.pixels.foreach_get(buf)
        pixels_cache[image.name] = (buf.reshape(h, w, 4)[:, :, :3], w, h)
    pix, w, h = pixels_cache[image.name]
    corners = [uv[i].uv for i in p.loop_indices]
    centre = sum(corners, Vector((0, 0))) / len(corners)
    samples = [centre] + [centre.lerp(c, 0.6) for c in corners]
    colours = [pix[min(h - 1, max(0, int((s.y % 1.0) * h))), min(w - 1, max(0, int((s.x % 1.0) * w)))] for s in samples]
    face_color[p.index] = srgb_to_linear(np.mean(colours, axis=0))  # image.pixels of a JPEG/PNG texture are sRGB
    textured[p.index] = True

# Area-weighted k-means palette of the textured paint (in sRGB-ish space, so the clusters match what is seen).
palette_of_face = np.zeros(len(me.polygons), dtype=int)
palette = []
if textured.any():
    data = face_color[textured] ** (1 / 2.2); weight = face_area[textured]
    order = np.argsort(-weight)
    centres = [data[order[0]]]
    while len(centres) < palette_size:  # farthest-point seeding, deterministic
        d = np.min([np.sum((data - c) ** 2, axis=1) for c in centres], axis=0) * weight
        centres.append(data[int(np.argmax(d))])
    centres = np.array(centres)
    for _ in range(40):
        label = np.argmin(((data[:, None, :] - centres[None]) ** 2).sum(-1), axis=1)
        for k in range(len(centres)):
            if (label == k).any():
                centres[k] = np.average(data[label == k], axis=0, weights=weight[label == k])
        # A cluster covering under 1.5% of the painted area (a stray chart edge) is dropped and its faces reassigned.
        share = np.array([weight[label == k].sum() for k in range(len(centres))]) / weight.sum()
        if (share < 0.015).any() and len(centres) > 2:
            centres = centres[share >= 0.015]
    label = np.argmin(((data[:, None, :] - centres[None]) ** 2).sum(-1), axis=1)
    palette = [c ** 2.2 for c in centres]
    palette_of_face[np.where(textured)[0]] = label
# Solid materials each get their own palette entry.
solid_entry = {}
for p in me.polygons:
    if not textured[p.index]:
        key = p.material_index
        if key not in solid_entry:
            solid_entry[key] = len(palette); palette.append(face_color[p.index])
        palette_of_face[p.index] = solid_entry[key]
palette = np.array(palette)

# Per-bone surfaces of the original, for the nearest-surface colour lookup after decimation.
verts = [v.co.copy() for v in me.vertices]
face_bone = [owner[p.vertices[0]] for p in me.polygons]
surfaces = {}
for bone in set(face_bone):
    faces = [p for p in me.polygons if face_bone[p.index] == bone]
    surfaces[bone] = (BVHTree.FromPolygons(verts, [tuple(p.vertices) for p in faces]), [p.index for p in faces])
emissive_materials = {i for i, info in enumerate(infos) if info[2]}

# 3. Every island (each is one bone's part in one material) is decimated on its own, so small parts keep their
#    shape instead of a global collapse spending the whole budget on the big armour shells. Budgets are
#    proportional to the island's triangles, with floors (a cylinder keeps ~20 triangles, a glow part ~12); the
#    shared ratio is solved so the total lands on the target.
glow_ratio = 0.3


def island_budget(tris, material, ratio):
    if material in emissive_materials:
        return max(min(tris, 12), round(tris * glow_ratio))
    return max(min(tris, 20), round(tris * ratio))


bpy.ops.object.select_all(action='DESELECT'); obj.select_set(True); bpy.context.view_layer.objects.active = obj
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.mesh.separate(type='LOOSE'); bpy.ops.object.mode_set(mode='OBJECT')
parts = [o for o in bpy.context.scene.objects if o.type == 'MESH' and any(m.type == 'ARMATURE' for m in o.modifiers)]
info = [(o, sum(len(p.vertices) - 2 for p in o.data.polygons), o.data.polygons[0].material_index) for o in parts]
low, high = 0.0, 1.0
for _ in range(50):
    ratio = (low + high) / 2
    if sum(island_budget(t, m, ratio) for _, t, m in info) > target:
        high = ratio
    else:
        low = ratio
ratio = low


def apply_first(part, mod):
    with bpy.context.temp_override(object=part, active_object=part):
        while part.modifiers[0] != mod:
            bpy.ops.object.modifier_move_up(modifier=mod.name)
        bpy.ops.object.modifier_apply(modifier=mod.name)


def convex_hull(part):
    """Replaces an island with the convex hull of its own vertices: a clean, chunky polyhedron whose corners are all
    original vertices (so its skin weights are the original ones). Returns False for a flat island."""
    bm = bmesh.new(); bm.from_mesh(part.data)
    material = part.data.polygons[0].material_index
    surface = BVHTree.FromBMesh(bm)
    lo = Vector([min(v.co[i] for v in bm.verts) for i in range(3)]); hi = Vector([max(v.co[i] for v in bm.verts) for i in range(3)])
    size = (hi - lo).length
    old_faces = list(bm.faces)
    result = bmesh.ops.convex_hull(bm, input=list(bm.verts), use_existing_faces=False)
    hull = [g for g in result['geom'] if isinstance(g, bmesh.types.BMFace)]
    if len(hull) < 4:
        bm.free(); return False
    # A hull that bridges a real concavity (a head with horns, a hand around its fingers) strays far from the
    # original surface: keep that island's own shape instead.
    area = sum(f.calc_area() for f in hull) or 1
    gap = sum(f.calc_area() * surface.find_nearest(f.calc_center_median())[3] for f in hull) / area
    first = part.data.vertices[0]
    bone = part.vertex_groups[max(first.groups, key=lambda g: g.weight).group].name if first.groups else '?'
    hull_report.append((bone, len(old_faces), round(gap / size, 4)))
    if gap > hull_gap * size:
        bm.free(); return False
    bmesh.ops.delete(bm, geom=old_faces, context='FACES_ONLY')
    bmesh.ops.delete(bm, geom=[e for e in bm.edges if not e.link_faces], context='EDGES')
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    for f in bm.faces:
        f.material_index = material
    bm.to_mesh(part.data); bm.free(); part.data.update()
    return True


hulls = 0
planar = 0
hull_report = []
for part, tris, material in info:
    budget = island_budget(tris, material, ratio)
    # Only the painted armour is hulled; actuator cylinders, trims and glows keep their own (collapsed) shapes.
    hulled = hull_islands and infos[material][0] is not None and convex_hull(part)
    hulls += hulled
    limit = angle
    while True:
        dec = part.modifiers.new('Planar decimate', 'DECIMATE')
        dec.decimate_type = 'DISSOLVE'; dec.angle_limit = math.radians(limit); dec.delimit = {'MATERIAL'}
        apply_first(part, dec)
        count = sum(len(p.vertices) - 2 for p in part.data.polygons)
        # A hull is reduced with ever wider planar dissolves rather than a collapse: dissolving only removes
        # vertices, so every corner stays an original vertex and the facets become bigger flat planes.
        if not hulled or count <= budget * 1.15 or limit >= 60:
            break
        limit += 6
    planar += count
    if not hulled and count > budget:
        col = part.modifiers.new('Collapse decimate', 'DECIMATE')
        col.decimate_type = 'COLLAPSE'; col.use_collapse_triangulate = True; col.ratio = budget / count
        apply_first(part, col)
bpy.ops.object.select_all(action='DESELECT')
for part in parts:
    part.select_set(True)
bpy.context.view_layer.objects.active = parts[0]
bpy.ops.object.join()
obj = bpy.context.view_layer.objects.active; me = obj.data

bm = bmesh.new(); bm.from_mesh(me)
bmesh.ops.triangulate(bm, faces=bm.faces, quad_method='BEAUTY', ngon_method='BEAUTY')
# Collapse can leave zero-area slivers; dissolve them so they do not flicker.
bmesh.ops.dissolve_degenerate(bm, edges=bm.edges, dist=1e-4)
bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 3])
bm.to_mesh(me); bm.free(); me.update()
if me.has_custom_normals:
    bpy.ops.mesh.customdata_custom_splitnormals_clear()

# 4. Per-face palette colour from the original surface of the face's own bone.
owner = [dominant_bone(v) for v in me.vertices]
attr = me.color_attributes.new('Col', 'FLOAT_COLOR', 'CORNER')
colour_data = attr.data
counts = np.zeros(len(palette), dtype=int)
mixed_bone_faces = 0
choice = np.zeros(len(me.polygons), dtype=int)
for p in me.polygons:
    p.use_smooth = False
    bones = [owner[i] for i in p.vertices]
    bone = max(set(bones), key=bones.count)
    mixed_bone_faces += len(set(bones)) > 1
    corners = [me.vertices[i].co for i in p.vertices]
    centre = sum(corners, Vector()) / len(corners)
    votes = np.zeros(len(palette))
    tree, faces = surfaces.get(bone, (None, None))
    normal = p.normal
    for s in [centre] + [centre.lerp(c, 0.55) for c in corners] + [(corners[i] + corners[(i + 1) % len(corners)]) / 2 for i in range(len(corners))]:
        # The paint seen from outside: cast inward from just above the facet, so a thin shell's dark inner face
        # or a hull bridging a recess picks up the outer surface. Nearest surface is the fallback.
        hit = tree.ray_cast(s + normal * 0.35, -normal, 3.0) if tree else None
        if not hit or hit[2] is None:
            hit = tree.find_nearest(s) if tree else None
        if hit and hit[2] is not None:
            votes[palette_of_face[faces[hit[2]]]] += 1
    choice[p.index] = int(np.argmax(votes)) if votes.any() else 0
# Despeckle: a small facet whose colour none of its neighbours share takes its neighbours' majority colour.
neighbours = [[] for _ in me.polygons]
by_edge = {}
for p in me.polygons:
    for key in p.edge_keys:
        by_edge.setdefault(key, []).append(p.index)
for faces in by_edge.values():
    for a in faces:
        neighbours[a].extend(b for b in faces if b != a)
areas = np.array([p.area for p in me.polygons]); median_area = float(np.median(areas))
despeckled = 0
for _ in range(2):
    new_choice = choice.copy()
    for p in me.polygons:
        around = [choice[b] for b in neighbours[p.index]]
        if around and choice[p.index] not in around and areas[p.index] < 2.5 * median_area:
            new_choice[p.index] = max(set(around), key=around.count); despeckled += 1
    choice = new_choice
for p in me.polygons:
    k = int(choice[p.index]); counts[k] += 1
    rgb = palette[k]
    for li in p.loop_indices:
        colour_data[li].color = (float(rgb[0]), float(rgb[1]), float(rgb[2]), 1.0)
me.color_attributes.active_color = attr
me.color_attributes.render_color_index = me.color_attributes.find('Col')
after = len(me.polygons)

for o in bpy.context.scene.objects:
    o.select_set(o == obj or o.type == 'ARMATURE')
options = dict(filepath=dst, export_format='GLB', use_selection=True, export_animations=False, export_skins=True,
               export_morph=False, export_apply=False, export_texcoords=False, export_normals=True,
               export_tangents=False, export_colors=True, export_materials='EXPORT', export_yup=True)
try:
    bpy.ops.export_scene.gltf(export_image_format='NONE', **options)
except TypeError:
    bpy.ops.export_scene.gltf(**options)
print('STARFOX_RESULT', {'target': target, 'angle': angle, 'islands': len(parts), 'convex_hulls': hulls, 'hull_gaps': sorted(hull_report, key=lambda r: r[2]), 'despeckled': despeckled, 'island_ratio': round(ratio, 4), 'triangles_before': before, 'after_planar': planar,
      'triangles_after': after, 'ratio': round(after / before, 4), 'mixed_bone_faces': mixed_bone_faces,
      'palette_srgb': [[round(float(x) ** (1 / 2.2), 3) for x in c] for c in palette], 'faces_per_colour': counts.tolist(),
      'bones': len(bone_names)})
