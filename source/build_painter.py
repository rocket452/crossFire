"""Rig the owner's paintermodel.glb without remeshing. Requires NumPy and Pillow.
Run from repo root with the source path. Generated file stays in the private runtime.
"""
import hashlib
import io
import json
import struct
import sys
from pathlib import Path

import numpy as np
from PIL import Image

src = Path(sys.argv[1]).read_bytes()
if hashlib.md5(src).hexdigest() != '2238e30814c95ebf37fbbe0a7bad54a7':
    raise ValueError('Joint landmarks are specific to the supplied paintermodel.glb')
size = struct.unpack_from('<I', src, 12)[0]
doc = json.loads(src[20:20+size])
blob = src[28+size:]
views = doc['bufferViews']
def data(i):
    v = views[i]
    start = v.get('byteOffset', 0)
    return blob[start:start+v['byteLength']]

# Bake the file's +90 degree X rotation. Coordinates below are source millimetres.
scale = .00236
def rotate(i):
    return np.frombuffer(data(i), '<f').reshape(-1, 3)[:, [0, 2, 1]] * [1, -1, 1]

points = rotate(0)*1000
x, y, z = points.T
radius = abs(x)
nodes = []
bind = []
weights = []
def joint(name, parent, at, end=None):
    # Align local -Y to each limb so a neutral rotation gives the relaxed pose.
    m = np.eye(4)
    m[:3, 3] = np.array(at)*scale
    if end:
        down = np.subtract(at, end)
        axis = down/np.linalg.norm(down)
        side = np.cross(axis, [0, 0, 1])
        side /= np.linalg.norm(side)
        m[:3, :3] = np.column_stack((side, axis, np.cross(side, axis)))
    local = m if parent is None else np.linalg.inv(bind[parent]) @ m
    idx = len(nodes)
    if parent is not None:
        nodes[parent].setdefault('children', []).append(idx)
    nodes.append(dict(name=name, matrix=local.T.flatten().tolist()))
    bind.append(m)
    weights.append(np.zeros(len(x)))
    return idx

def transition(value, lo, hi):
    t = np.clip((value-lo)/(hi-lo), 0, 1)
    return t*t*(3-2*t)

pelvis = joint('Hips', None, (0, 537, -5))
spine = joint('Spine', pelvis, (0, 582, -5))
head = joint('Helmet', spine, (0, 750, 0))
# Narrow blends at mechanical seams leave armour and facial features rigid.
helmet = transition(y, 744, 765)*(radius < 128)
arms = transition(radius, 119, 169)*(y > 600)*(1-helmet)
leg = (1-transition(y, 491, 532))*transition(radius, 9, 37)
body = (1-helmet-arms-leg)
weights[head] = helmet
weights[spine] = body*transition(y, 562, 608)
weights[pelvis] = body-weights[spine]
for s, suffix in [(-1, 'R'), (1, 'L')]:
    hip, knee, ankle = (62*s, 508, -7), (95*s, 314, -4), (158*s, 112, -22)
    shoulder, elbow, wrist = (139*s, 690, -7), (211*s, 681, 0), (335*s, 678, 0)
    thigh = joint('Thigh'+suffix, pelvis, hip, knee)
    shin = joint('Shin'+suffix, thigh, knee, ankle)
    boot = joint('Skate'+suffix, shin, ankle)
    arm = joint('Arm'+suffix, spine, shoulder, elbow)
    fore = joint('Forearm'+suffix, arm, elbow, wrist)
    hand = joint('Hand'+suffix, fore, wrist, (458*s, 674, 1))
    side = s*x > 0
    weights[thigh] = leg*side*transition(y, 292, 349)
    weights[boot] = leg*side*(1-transition(y, 98, 155))
    weights[shin] = leg*side-weights[thigh]-weights[boot]
    weights[arm] = arms*side*(1-transition(radius, 190, 224))
    weights[hand] = arms*side*transition(radius, 322, 354)
    weights[fore] = arms*side-weights[arm]-weights[hand]

w = np.stack(weights, axis=1)
assert np.allclose(w.sum(axis=1), 1) and w.min() >= -1e-6
ids = np.argsort(-w, axis=1)[:, :4]
values = np.take_along_axis(w, ids, axis=1)
assert np.allclose(values.sum(axis=1), 1)
out = bytearray()
doc['bufferViews'] = []
def append(raw):
    out.extend(bytes(-len(out) % 4))
    doc['bufferViews'].append(dict(buffer=0, byteOffset=len(out), byteLength=len(raw)))
    out.extend(raw)
    return len(doc['bufferViews'])-1

for raw in [(points*scale).astype('<f').tobytes(), rotate(1).astype('<f').tobytes(), data(2), data(3)]:
    append(raw)
for i, arr in [(0, points*scale), (1, rotate(1))]:
    doc['accessors'][i].update(min=arr.min(0).tolist(), max=arr.max(0).tolist())

def attribute(arr, kind, component):
    view = append(arr.tobytes())
    doc['accessors'].append(dict(count=len(arr), componentType=component, type=kind, bufferView=view))
    return len(doc['accessors'])-1

prim = doc['meshes'][0]['primitives'][0]
prim['attributes']['JOINTS_0'] = attribute(ids.astype('u1'), 'VEC4', 5121)
prim['attributes']['WEIGHTS_0'] = attribute(values.astype('<f'), 'VEC4', 5126)
matrices = np.linalg.inv(bind).transpose(0, 2, 1).astype('<f')
doc['skins'] = [dict(joints=list(range(len(bind))), skeleton=0,
                     inverseBindMatrices=attribute(matrices, 'MAT4', 5126))]
doc['scenes'] = [dict(nodes=[0, len(nodes)])]
doc['nodes'] = nodes+[dict(name='CyberPainter', mesh=0, skin=0)]
for image, limit in zip(doc['images'], [1024, 2048, 1024]):
    texture = Image.open(io.BytesIO(data(image['bufferView']))).convert('RGB')
    texture.thumbnail((limit, limit), Image.Resampling.LANCZOS)
    buf = io.BytesIO()
    texture.save(buf, format='JPEG', quality=94, subsampling=0)
    image.update(bufferView=append(buf.getvalue()), mimeType='image/jpeg')
out.extend(bytes(-len(out) % 4))
doc['buffers'] = [dict(byteLength=len(out))]
doc['asset']['generator'] = 'CrossFire Painter rig'
meta = json.dumps(doc, separators=(',', ':')).encode()
meta += b' '*(-len(meta) % 4)
target = Path('dist/city-assets/licensed-characters/painter.glb')
target.parent.mkdir(exist_ok=True, parents=True)
target.write_bytes(struct.pack('<4s4I', b'glTF', 2, 28+len(meta)+len(out), len(meta), 0x4e4f534a)
                   + meta + struct.pack('<II', len(out), 0x004e4942) + out)
print(target, target.stat().st_size, 'bytes,', len(points), 'vertices,', len(bind), 'bones')
