"""Skin a static, textured T-pose character mesh onto the licensed humanoid rig.

The game's humanoid heroes (Kage, Volt, Mochi, ...) run on one 53-joint skeleton with 17 animation clips. A new character
model that arrives as a single unrigged mesh (for example an AI-generated GLB) is fitted to that skeleton like this:

1. The skeleton is re-proportioned to the new body. Joint heights are remapped piecewise through matching landmarks
   (crotch, shoulder line, neck, top of head) and arm/leg joints through measured shoulder, elbow, wrist, fingertip
   and leg-spacing landmarks. Joint rotations are kept, so the animation clips still apply; every clip's translation
   keys are offset by the same change, and the inverse bind matrices are rebuilt.
2. Blender (the `bpy` module) decimates the mesh and computes automatic (bone heat) skin weights against the new
   joint positions. Blender is only used for weights: the rig, its clips and its bone axes are written back exactly
   as they were in the source GLB, so procedural poses written against those axes keep working.
3. The textures are downscaled for the web and embedded with the mesh, joints and weights in one GLB.

The output contains the licensed rig and clips, so it belongs with the private runtime files
(dist/city-assets/licensed-characters/, see source/PRIVATE_ASSETS.md), never in the public repository.

Run with the bpy module's Python (bpy 4.2, Python 3.11, numpy and Pillow):
  python source/build_textured_rig.py --rig humanoid.glb --model kage.glb --out kage-model.glb --config kage
"""
import argparse
import io
import json
import struct
import sys
from pathlib import Path

import numpy as np

# Landmark fits (heights in metres for a 1.86 m character, measured from front-view surface samples).
# y: (old, new) pairs through which joint heights are remapped. arm: (old, new) |x| pairs along the T-pose arm.
# leg: x-spacing factor for leg joints. scarf: add Kage's cosmetic B_KageScarf joint.
CONFIGS = {
    'kage': {
        'name': 'Kage (textured)',
        'y': [(0, 0), (.88, .88), (1.43, 1.33), (1.55, 1.44), (1.86, 1.86)],
        'arm': [(0, 0), (.232, .30), (.486, .52), (.74, .69), (1.006, .837)],
        'leg': 1.3,
        'scarf': True,
        'triangles': 16000,
    },
    # Mochi Pink (user-supplied GLB, 1.12 m tall in its own units; normalised to 1.86 m): a short torso with an oversized head, a ruffled skirt
    # over the crotch, arms at 1.38 m and platform boots standing wider than the thighs.
    'mochi': {
        'name': 'Mochi Pink (textured)',
        'y': [(0, 0), (.88, .80), (1.43, 1.38), (1.55, 1.49), (1.86, 1.86)],
        'arm': [(0, 0), (.232, .20), (.486, .43), (.74, .64), (1.006, .846)],
        'leg': 1.5,
        'scarf': False,
        'triangles': 16000,
    },
    # Digital Vampire Flyer (user-supplied armoured model, Z-up node rotation): a slim humanoid with large spiked shoulders,
    # arms held out at ~1.3 m reaching 0.8 m, legs apart from ~1.0 m down.
    'vampire': {
        'name': 'Vampire Flyer (textured)',
        'y': [(0, 0), (.88, .95), (1.43, 1.32), (1.55, 1.45), (1.86, 1.86)],
        'arm': [(0, 0), (.232, .20), (.486, .46), (.74, .64), (1.006, .80)],
        'leg': 1.0,
        'scarf': False,
        'triangles': 16000,
    },
}
NOMINAL_HEIGHT = 1.86


# ---------------------------------------------------------------------------------------------------------------------
# GLB reading/writing and transforms
def read_glb(path):
    data = Path(path).read_bytes()
    size = struct.unpack_from('<I', data, 12)[0]
    gltf = json.loads(data[20:20 + size])
    blen = struct.unpack_from('<I', data, 20 + size)[0]
    return gltf, bytearray(data[28 + size:28 + size + blen])


COMPONENT = {5126: np.float32, 5123: np.uint16, 5125: np.uint32, 5121: np.uint8}
COLUMNS = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}


def accessor_array(gltf, binary, index):
    acc = gltf['accessors'][index]
    view = gltf['bufferViews'][acc['bufferView']]
    offset = view.get('byteOffset', 0) + acc.get('byteOffset', 0)
    dtype, cols = COMPONENT[acc['componentType']], COLUMNS[acc['type']]
    stride = view.get('byteStride', 0)
    item = np.dtype(dtype).itemsize * cols
    if stride and stride != item:
        raw = np.frombuffer(bytes(binary), np.uint8, stride * acc['count'], offset).reshape(acc['count'], stride)
        arr = raw[:, :item].copy().view(dtype)
    else:
        arr = np.frombuffer(bytes(binary), dtype, acc['count'] * cols, offset).copy()
    return arr.reshape(acc['count'], cols) if cols > 1 else arr


def write_accessor_in_place(gltf, binary, index, values):
    acc = gltf['accessors'][index]
    view = gltf['bufferViews'][acc['bufferView']]
    offset = view.get('byteOffset', 0) + acc.get('byteOffset', 0)
    data = np.asarray(values, np.float32).tobytes()
    assert not view.get('byteStride') or view['byteStride'] == np.asarray(values).shape[-1] * 4
    binary[offset:offset + len(data)] = data


def quat_matrix(q):
    x, y, z, w = q
    return np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)],
                     [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
                     [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]])


def trs(node):
    m = np.eye(4)
    m[:3, :3] = quat_matrix(node.get('rotation', (0, 0, 0, 1))) * np.array(node.get('scale', (1, 1, 1)))
    m[:3, 3] = node.get('translation', (0, 0, 0))
    return m


def parents(gltf):
    out = {}
    for i, node in enumerate(gltf['nodes']):
        for c in node.get('children', []):
            out[c] = i
    return out


def world_matrices(gltf):
    par, cache = parents(gltf), {}

    def world(i):
        if i not in cache:
            cache[i] = (world(par[i]) if i in par else np.eye(4)) @ trs(gltf['nodes'][i])
        return cache[i]
    return {i: world(i) for i in range(len(gltf['nodes']))}


def piecewise(value, pairs):
    xs, ys = zip(*pairs)
    if value <= xs[0]:
        return ys[0] + (value - xs[0])
    if value >= xs[-1]:
        return ys[-1] + (value - xs[-1]) * (ys[-1] - ys[-2]) / (xs[-1] - xs[-2])
    return float(np.interp(value, xs, ys))


# ---------------------------------------------------------------------------------------------------------------------
# 1. Re-proportion the skeleton
def remap_point(p, name, cfg):
    x, y, z = p
    y2 = piecewise(y, cfg['y'])
    if '_L_' in name or '_R_' in name:
        limb = name.split('_', 2)[2]
        if limb.startswith(('Thigh', 'Calf', 'Foot', 'Toe')):
            x2 = x * cfg['leg']
        else:
            x2 = np.sign(x) * piecewise(abs(x), cfg['arm'])
    else:
        x2 = x
    return np.array([x2, y2, z])


def reproportion(gltf, binary, cfg):
    nodes, skin = gltf['nodes'], gltf['skins'][0]
    joints = skin['joints']
    old_world = world_matrices(gltf)
    par = parents(gltf)
    new_pos = {j: remap_point(old_world[j][:3, 3], nodes[j]['name'], cfg) for j in joints}
    # New local translations, root first; rotations and scales unchanged.
    old_local = {j: np.array(nodes[j].get('translation', (0, 0, 0)), float) for j in joints}
    order = sorted(joints, key=lambda j: len(chain(j, par)))
    new_world = {}
    for j in order:
        parent_world = new_world.get(par.get(j)) if par.get(j) in new_world else (old_world[par[j]] if j in par else np.eye(4))
        local = np.linalg.inv(parent_world) @ np.append(new_pos[j], 1)
        nodes[j]['translation'] = [float(v) for v in local[:3]]
        new_world[j] = parent_world @ trs(nodes[j])
    # Animation translation keys move with their joint's rest offset.
    delta = {j: np.array(nodes[j]['translation']) - old_local[j] for j in joints}
    for anim in gltf['animations']:
        for ch in anim['channels']:
            j = ch['target']['node']
            if ch['target']['path'] != 'translation' or j not in delta:
                continue
            sampler = anim['samplers'][ch['sampler']]
            keys = accessor_array(gltf, binary, sampler['output']).astype(float)
            write_accessor_in_place(gltf, binary, sampler['output'], keys + delta[j])
            acc = gltf['accessors'][sampler['output']]
            if 'min' in acc:
                acc['min'] = [float(v) for v in (keys + delta[j]).min(0)]
                acc['max'] = [float(v) for v in (keys + delta[j]).max(0)]
    return new_world


def chain(j, par):
    out = [j]
    while out[-1] in par:
        out.append(par[out[-1]])
    return out


def add_scarf_joint(gltf, world, cfg):
    """Kage's cosmetic scarf joint (driven by the game), placed at the remapped spot of the Cyber Ninja model's."""
    nodes, skin = gltf['nodes'], gltf['skins'][0]
    names = {nodes[j]['name']: j for j in skin['joints']}
    spine = names['B_Spine2']
    point = remap_point((0, 1.49, -.10), 'B_Spine', cfg)
    local = np.linalg.inv(world[spine]) @ np.append(point, 1)
    # Identity world rotation: local rotation is the inverse of the parent's world rotation.
    rot = np.linalg.inv(world[spine][:3, :3])
    q = matrix_quat(rot)
    nodes[spine].setdefault('children', []).append(len(nodes))
    skin['joints'].append(len(nodes))
    nodes.append({'name': 'B_KageScarf', 'translation': [float(v) for v in local[:3]], 'rotation': q})
    m = np.eye(4)
    m[:3, 3] = point
    world[len(nodes) - 1] = m


def matrix_quat(m):
    m = m / np.cbrt(np.linalg.det(m))
    t = np.trace(m)
    if t > 0:
        s = np.sqrt(t + 1) * 2
        return [float((m[2, 1] - m[1, 2]) / s), float((m[0, 2] - m[2, 0]) / s), float((m[1, 0] - m[0, 1]) / s), float(s / 4)]
    i = int(np.argmax(np.diag(m)))
    j, k = (i + 1) % 3, (i + 2) % 3
    s = np.sqrt(1 + m[i, i] - m[j, j] - m[k, k]) * 2
    q = [0, 0, 0, 0]
    q[i] = s / 4
    q[j] = (m[j, i] + m[i, j]) / s
    q[k] = (m[k, i] + m[i, k]) / s
    q[3] = (m[k, j] - m[j, k]) / s
    return [float(v) for v in q]


# ---------------------------------------------------------------------------------------------------------------------
# 2. Weights in Blender
def skin_in_blender(model_path, joint_world, joint_names, children, triangles, tails=None):
    import bpy
    import bmesh
    from mathutils import Vector

    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(model_path))
    meshes = [o for o in bpy.context.scene.objects if o.type == 'MESH']
    bpy.ops.object.select_all(action='DESELECT')
    for o in meshes:
        o.select_set(True)
    bpy.context.view_layer.objects.active = meshes[0]
    if len(meshes) > 1:
        bpy.ops.object.join()
    mesh = bpy.context.view_layer.objects.active
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    # Normalise: 1.86 m tall, feet on the ground, centred like the landmark measurements.
    co = np.array([v.co[:] for v in mesh.data.vertices])
    lo, hi = co.min(0), co.max(0)
    k = NOMINAL_HEIGHT / (hi[2] - lo[2])
    centre = Vector(((lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, lo[2]))
    for v in mesh.data.vertices:
        v.co = (v.co - centre) * k
    mesh.data.update()
    # Weld duplicates so the surface is connected, then decimate.
    bm = bmesh.new()
    bm.from_mesh(mesh.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=.0008)
    bm.to_mesh(mesh.data)
    bm.free()
    faces = len(mesh.data.polygons)
    if faces > triangles:
        mod = mesh.modifiers.new('decimate', 'DECIMATE')
        mod.ratio = triangles / faces
        bpy.ops.object.modifier_apply(modifier=mod.name)
    # Armature from the re-proportioned joints (glTF Y-up -> Blender Z-up: x, -z, y).
    to_b = lambda p: Vector((p[0], -p[2], p[1]))
    arm_data = bpy.data.armatures.new('rig')
    arm = bpy.data.objects.new('rig', arm_data)
    bpy.context.scene.collection.objects.link(arm)
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode='EDIT')
    bones = {}
    for j, name in joint_names.items():
        b = arm_data.edit_bones.new(name)
        head = to_b(joint_world[j])
        kids = [c for c in children.get(j, []) if c in joint_names]
        if tails and j in tails:
            tail = to_b(tails[j])
        elif kids:
            tail = sum((to_b(joint_world[c]) for c in kids), Vector()) / len(kids)
        else:
            tail = head + Vector((0, 0, .06))
        if (tail - head).length < .01:
            tail = head + Vector((0, 0, .04))
        b.head, b.tail = head, tail
        bones[j] = b
    for j, b in bones.items():
        p = next((p for p, kids in children.items() if j in kids and p in bones), None)
        if p is not None:
            b.parent = bones[p]
    # The root "Motion" bone and finger chains should not grab body weight.
    for b in arm_data.edit_bones:
        b.use_deform = b.name not in ('Motion',)
    bpy.ops.object.mode_set(mode='OBJECT')
    bpy.ops.object.select_all(action='DESELECT')
    mesh.select_set(True)
    arm.select_set(True)
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.parent_set(type='ARMATURE_AUTO')
    unweighted = sum(1 for v in mesh.data.vertices if not any(g.weight > 0 for g in v.groups))
    # Extract a vertex per loop corner (positions, normals, UVs, four strongest weights).
    mesh.data.calc_loop_triangles()
    groups = {g.index: g.name for g in mesh.vertex_groups}
    uv = mesh.data.uv_layers.active.data
    positions, normals, uvs, joints, weights, indices = [], [], [], [], [], []
    seen = {}
    name_to_joint = {n: i for i, n in enumerate(joint_names.values())}
    for tri in mesh.data.loop_triangles:
        for loop, vi in zip(tri.loops, tri.vertices):
            u = uv[loop].uv
            key = (vi, round(u[0], 5), round(u[1], 5))
            if key not in seen:
                v = mesh.data.vertices[vi]
                n = tri.split_normals[list(tri.loops).index(loop)] if tri.use_smooth else tri.normal
                g = sorted(((x.weight, groups[x.group]) for x in v.groups if x.weight > 0 and groups.get(x.group) in name_to_joint), reverse=True)[:4]
                total = sum(w for w, _ in g) or 1
                if not g:
                    g, total = [(1.0, nearest_bone(v.co, bones_world(arm)))], 1
                seen[key] = len(positions)
                positions.append((v.co.x, v.co.z, -v.co.y))
                normals.append((n[0], n[2], -n[1]))
                uvs.append((u[0], 1 - u[1]))
                joints.append([name_to_joint[nm] for _, nm in g] + [0] * (4 - len(g)))
                weights.append([w / total for w, _ in g] + [0] * (4 - len(g)))
            indices.append(seen[key])
    return dict(positions=np.array(positions, np.float32), normals=np.array(normals, np.float32), uvs=np.array(uvs, np.float32),
                joints=np.array(joints, np.uint16), weights=np.array(weights, np.float32), indices=np.array(indices, np.uint32),
                unweighted=unweighted, triangles=len(indices) // 3)


def bones_world(arm):
    return {b.name: (arm.matrix_world @ b.head_local, arm.matrix_world @ b.tail_local) for b in arm.data.bones if b.use_deform}


def nearest_bone(co, segments):
    best, name = 1e9, None
    for n, (a, b) in segments.items():
        ab = b - a
        t = max(0, min(1, (co - a).dot(ab) / max(ab.length_squared, 1e-9)))
        d = (a + ab * t - co).length
        if d < best:
            best, name = d, n
    return name


# ---------------------------------------------------------------------------------------------------------------------
# 3. Textures and output
def textures_from(model_path, sizes):
    from PIL import Image
    gltf, binary = read_glb(model_path)
    mat = gltf['materials'][0]
    slots = {'base': mat['pbrMetallicRoughness'].get('baseColorTexture'), 'normal': mat.get('normalTexture'),
             'mr': mat['pbrMetallicRoughness'].get('metallicRoughnessTexture')}
    out = {}
    for slot, ref in slots.items():
        if not ref:
            continue
        image = gltf['images'][gltf['textures'][ref['index']]['source']]
        view = gltf['bufferViews'][image['bufferView']]
        raw = bytes(binary[view.get('byteOffset', 0):view.get('byteOffset', 0) + view['byteLength']])
        img = Image.open(io.BytesIO(raw)).convert('RGB').resize((sizes[slot], sizes[slot]), Image.LANCZOS)
        buf = io.BytesIO()
        img.save(buf, 'JPEG', quality=88 if slot == 'base' else 82)
        out[slot] = buf.getvalue()
    return out, mat.get('doubleSided', False)


def write_output(gltf, binary, skinned, images, double_sided, path, cfg, extras=None):
    def push(data, target=None):
        binary.extend(b'\0' * (-len(binary) % 4))
        start = len(binary)
        binary.extend(data)
        view = {'buffer': 0, 'byteOffset': start, 'byteLength': len(data)}
        if target:
            view['target'] = target
        gltf['bufferViews'].append(view)
        return len(gltf['bufferViews']) - 1

    def accessor(arr, ctype, kind, target=34962):
        view = push(np.ascontiguousarray(arr).tobytes(), target)
        acc = {'bufferView': view, 'componentType': ctype, 'count': int(arr.shape[0]), 'type': kind}
        if kind == 'VEC3':
            acc['min'] = [float(v) for v in arr.min(0)]
            acc['max'] = [float(v) for v in arr.max(0)]
        gltf['accessors'].append(acc)
        return len(gltf['accessors']) - 1

    attrs = {'POSITION': accessor(skinned['positions'], 5126, 'VEC3'), 'NORMAL': accessor(skinned['normals'], 5126, 'VEC3'),
             'TEXCOORD_0': accessor(skinned['uvs'], 5126, 'VEC2'), 'JOINTS_0': accessor(skinned['joints'], 5123, 'VEC4'),
             'WEIGHTS_0': accessor(skinned['weights'], 5126, 'VEC4')}
    indices = accessor(skinned['indices'], 5125, 'SCALAR', 34963)
    gltf['images'], gltf['textures'] = [], []
    gltf['samplers'] = [{'magFilter': 9729, 'minFilter': 9987, 'wrapS': 10497, 'wrapT': 10497}]
    tex = {}
    for slot, data in images.items():
        gltf['images'].append({'bufferView': push(data), 'mimeType': 'image/jpeg', 'name': slot})
        gltf['textures'].append({'sampler': 0, 'source': len(gltf['images']) - 1})
        tex[slot] = len(gltf['textures']) - 1
    material = {'name': cfg['name'], 'doubleSided': bool(double_sided), 'pbrMetallicRoughness': {
        'baseColorTexture': {'index': tex['base']}, 'metallicFactor': 1, 'roughnessFactor': 1}}
    if 'mr' in tex:
        material['pbrMetallicRoughness']['metallicRoughnessTexture'] = {'index': tex['mr']}
    if 'normal' in tex:
        material['normalTexture'] = {'index': tex['normal']}
    gltf['materials'] = [material]
    gltf['meshes'] = [{'name': cfg['name'], 'primitives': [{'attributes': attrs, 'indices': indices, 'material': 0}]}]
    for node in gltf['nodes']:
        if 'mesh' in node:
            node['mesh'] = 0
            node['name'] = cfg['name']
    gltf.pop('extensionsUsed', None)
    gltf['scenes'][0]['extras'] = extras or {'character': {'source': cfg['name'] + ' / Explosive LLC animation rig',
                                                 'nominalHeight': NOMINAL_HEIGHT, 'preserveMaterials': True, 'textured': True}}
    binary.extend(b'\0' * (-len(binary) % 4))
    gltf['buffers'] = [{'byteLength': len(binary)}]
    data = json.dumps(gltf, separators=(',', ':')).encode()
    data += b' ' * (-len(data) % 4)
    Path(path).write_bytes(struct.pack('<4sII', b'glTF', 2, 28 + len(data) + len(binary)) +
                           struct.pack('<I4s', len(data), b'JSON') + data + struct.pack('<I4s', len(binary), b'BIN\0') + binary)


def compact(gltf, binary):
    """Drop the source body's buffer views (mesh, its images) so they are not carried into the output."""
    keep_acc = set()
    for s in gltf['skins']:
        keep_acc.add(s['inverseBindMatrices'])
    for a in gltf['animations']:
        for s in a['samplers']:
            keep_acc.update((s['input'], s['output']))
    views, new_bin, remap_view, remap_acc, accs = [], bytearray(), {}, {}, []
    for i in sorted(keep_acc):
        acc = dict(gltf['accessors'][i])
        v = acc['bufferView']
        if v not in remap_view:
            view = gltf['bufferViews'][v]
            new_bin.extend(b'\0' * (-len(new_bin) % 4))
            start = view.get('byteOffset', 0)
            chunk = binary[start:start + view['byteLength']]
            nv = {k: x for k, x in view.items() if k not in ('byteOffset',)}
            nv['byteOffset'] = len(new_bin)
            new_bin.extend(chunk)
            remap_view[v] = len(views)
            views.append(nv)
        acc['bufferView'] = remap_view[v]
        remap_acc[i] = len(accs)
        accs.append(acc)
    gltf['bufferViews'], gltf['accessors'] = views, accs
    for s in gltf['skins']:
        s['inverseBindMatrices'] = remap_acc[s['inverseBindMatrices']]
    for a in gltf['animations']:
        for s in a['samplers']:
            s['input'], s['output'] = remap_acc[s['input']], remap_acc[s['output']]
    return new_bin


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--rig', required=True)
    ap.add_argument('--model', required=True)
    ap.add_argument('--out', required=True)
    ap.add_argument('--config', required=True, choices=CONFIGS)
    args = ap.parse_args(sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:])
    cfg = CONFIGS[args.config]
    gltf, binary = read_glb(args.rig)
    world = reproportion(gltf, binary, cfg)
    if cfg.get('scarf'):
        add_scarf_joint(gltf, world, cfg)
    skin = gltf['skins'][0]
    # Inverse bind matrices from the new rest pose (written as a fresh accessor below).
    ibm = np.stack([np.linalg.inv(world[j]).T.reshape(-1) for j in skin['joints']]).astype(np.float32)
    binary = compact(gltf, binary)
    binary.extend(b'\0' * (-len(binary) % 4))
    start = len(binary)
    binary.extend(ibm.tobytes())
    gltf['bufferViews'].append({'buffer': 0, 'byteOffset': start, 'byteLength': ibm.nbytes})
    gltf['accessors'].append({'bufferView': len(gltf['bufferViews']) - 1, 'componentType': 5126, 'count': len(skin['joints']), 'type': 'MAT4'})
    skin['inverseBindMatrices'] = len(gltf['accessors']) - 1
    names = {j: gltf['nodes'][j]['name'] for j in skin['joints']}
    children = {i: n.get('children', []) for i, n in enumerate(gltf['nodes'])}
    joint_world = {j: world[j][:3, 3] for j in skin['joints']}
    skinned = skin_in_blender(args.model, joint_world, names, children, cfg['triangles'])
    images, double_sided = textures_from(args.model, {'base': 1024, 'normal': 1024, 'mr': 512})
    write_output(gltf, binary, skinned, images, double_sided, args.out, cfg)
    print(json.dumps({'out': args.out, 'triangles': skinned['triangles'], 'vertices': len(skinned['positions']),
                      'unweightedVertices': skinned['unweighted'], 'joints': len(skin['joints']),
                      'clips': len(gltf['animations']), 'bytes': Path(args.out).stat().st_size}))


if __name__ == '__main__':
    main()
