"""Write a plain-box stand-in for the licensed city kit (city-test.glb + city-test.json).

Headless browser checks in a container without the private Voxel Cyberpunk City conversion can serve these two files
for the 404 city-assets/licensed-city/* requests so the missions load. It is NOT the real art and never goes in the
repository or the Site: write it outside dist/ (python3 QA/make-standin-city.py OUT_DIR).
"""
import json, struct, sys
from pathlib import Path
import numpy as np

out = Path(sys.argv[1]); out.mkdir(parents=True, exist_ok=True)
FACES = [((1,0,0),[(1,-1,-1),(1,1,-1),(1,1,1),(1,-1,1)]), ((-1,0,0),[(-1,-1,1),(-1,1,1),(-1,1,-1),(-1,-1,-1)]),
         ((0,1,0),[(-1,1,-1),(-1,1,1),(1,1,1),(1,1,-1)]), ((0,-1,0),[(-1,-1,1),(-1,-1,-1),(1,-1,-1),(1,-1,1)]),
         ((0,0,1),[(-1,-1,1),(1,-1,1),(1,1,1),(-1,1,1)]), ((0,0,-1),[(1,-1,-1),(-1,-1,-1),(-1,1,-1),(1,1,-1)])]

def box(size):
    h = np.array(size, 'f4') / 2; pos = []; nor = []; idx = []
    for n, quad in FACES:
        base = len(pos)
        for c in quad: pos.append(np.array(c, 'f4') * h); nor.append(n)
        idx += [base, base+1, base+2, base, base+2, base+3]
    return np.array(pos, 'f4'), np.array(nor, 'f4'), np.array(idx, 'u2')

manifest = {'version': 1, 'materials': 'stand-in boxes', 'assets': {}, 'missingTextures': []}
meshes = []
def piece(name, center, size, kind, floor):
    meshes.append((name, size)); return {'node': name, 'center': center, 'size': size, 'type': kind, 'floor': floor}

for label, height, levels in (('tower', 40.5, 6), ('shop', 8.33, 2)):
    w = 10.0; roof = .26; pieces = []
    per = (height - roof) / levels
    for f in range(levels):
        for ix in range(2):
            for iz in range(2):
                pieces.append(piece(f'{label}_{f}_{ix}_{iz}', [(ix - .5) * w / 2, f * per + per / 2, (iz - .5) * w / 2], [w / 2, per, w / 2], 'column', f * per / 3))
    pieces.append(piece(f'{label}_roof', [0, height - roof / 2, 0], [w, roof, w], 'slab', (height - roof) / 3))
    manifest['assets'][label] = {'source': 'stand-in', 'height': height, 'footprint': [w, w], 'pieces': pieces}
for name, size in (('Advertising_5', [3, 1.2, .3]), ('Advertising_6', [2, 2, .3]), ('Advertising_7', [1, 3, .3])):
    meshes.append((name, size)); manifest['assets'][name] = {'source': 'stand-in', 'node': name}

bin_, views, accs, nodes, gmeshes = bytearray(), [], [], [], []
def add(arr, target, comp, typ, mn=None, mx=None):
    while len(bin_) % 4: bin_.append(0)
    views.append({'buffer': 0, 'byteOffset': len(bin_), 'byteLength': arr.nbytes, 'target': target}); bin_.extend(arr.tobytes())
    a = {'bufferView': len(views) - 1, 'componentType': comp, 'count': len(arr) if typ != 'VEC3' else len(arr), 'type': typ}
    if mn is not None: a['min'], a['max'] = mn, mx
    accs.append(a); return len(accs) - 1
for name, size in meshes:
    p, n, i = box(size)
    pa = add(p, 34962, 5126, 'VEC3', p.min(0).tolist(), p.max(0).tolist()); na = add(n, 34962, 5126, 'VEC3'); ia = add(i, 34963, 5123, 'SCALAR')
    gmeshes.append({'name': name, 'primitives': [{'attributes': {'POSITION': pa, 'NORMAL': na}, 'indices': ia, 'material': 0}]})
    nodes.append({'name': name, 'mesh': len(gmeshes) - 1})
gltf = {'asset': {'version': '2.0'}, 'scene': 0, 'scenes': [{'nodes': list(range(len(nodes)))}], 'nodes': nodes, 'meshes': gmeshes,
        'materials': [{'pbrMetallicRoughness': {'baseColorFactor': [.42, .5, .55, 1], 'metallicFactor': 0, 'roughnessFactor': .8}}],
        'accessors': accs, 'bufferViews': views, 'buffers': [{'byteLength': len(bin_)}]}
js = json.dumps(gltf, separators=(',', ':')).encode()
while len(js) % 4: js += b' '
while len(bin_) % 4: bin_.append(0)
glb = struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(js) + 8 + len(bin_)) + struct.pack('<II', len(js), 0x4E4F534A) + js + struct.pack('<II', len(bin_), 0x004E4942) + bytes(bin_)
(out / 'city-test.glb').write_bytes(glb); (out / 'city-test.json').write_text(json.dumps(manifest))
print('wrote', out, len(meshes), 'meshes')
