"""Bake an emissive eye mask into a textured character GLB (run after build_textured_rig.py).

The textured Kage model has its cyan eyes painted into the base-colour atlas. This finds the cyan pixels inside the
texture islands of the triangles around the eyes (head-front triangles whose centroid lies in an eye box), grows
and softens them, and stores them as the material's emissive texture so the game can make the eyes glow
(dist/humanoid-character.js raises the emissive intensity for models marked `textured`).

  python source/add_eye_glow.py --glb kage-model.glb --out kage-model.glb
"""
import argparse
import io
import json
import struct
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

EYE_BOX = {'y': (1.54, 1.63), 'absx': (.05, .15), 'z': (.03, .2)}  # metres, 1.86 m character, +z faces forward
CYAN = np.array([70, 235, 255], np.float32)


def read(path):
    data = Path(path).read_bytes()
    jl, _ = struct.unpack('<II', data[12:20])
    gltf = json.loads(data[20:20 + jl])
    return gltf, bytearray(data[20 + jl + 8:])


def accessor(gltf, binary, i):
    a = gltf['accessors'][i]
    v = gltf['bufferViews'][a['bufferView']]
    n = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}[a['type']]
    dt = {5126: '<f4', 5123: '<u2', 5125: '<u4'}[a['componentType']]
    return np.frombuffer(binary, dt, a['count'] * n, v.get('byteOffset', 0) + a.get('byteOffset', 0)).reshape(-1, n).copy()


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--glb', required=True)
    ap.add_argument('--out', required=True)
    args = ap.parse_args()
    gltf, binary = read(args.glb)
    prim = gltf['meshes'][0]['primitives'][0]
    pos, uv = accessor(gltf, binary, prim['attributes']['POSITION']), accessor(gltf, binary, prim['attributes']['TEXCOORD_0'])
    tris = accessor(gltf, binary, prim['indices']).reshape(-1, 3)
    mat = gltf['materials'][prim['material']]
    base = gltf['images'][gltf['textures'][mat['pbrMetallicRoughness']['baseColorTexture']['index']]['source']]
    view = gltf['bufferViews'][base['bufferView']]
    img = np.asarray(Image.open(io.BytesIO(bytes(binary[view['byteOffset']:view['byteOffset'] + view['byteLength']]))).convert('RGB')).astype(int)
    size = img.shape[0]
    r, g, b = img[..., 0], img[..., 1], img[..., 2]
    cyan = (b > 110) & (g > 90) & (g - r > 45) & (b - r > 55)
    c = pos[tris].mean(1)
    near = (c[:, 1] > EYE_BOX['y'][0]) & (c[:, 1] < EYE_BOX['y'][1]) & (np.abs(c[:, 0]) > EYE_BOX['absx'][0]) & (np.abs(c[:, 0]) < EYE_BOX['absx'][1]) & (c[:, 2] > EYE_BOX['z'][0]) & (c[:, 2] < EYE_BOX['z'][1])
    keep = np.zeros_like(cyan)
    for tri in tris[near]:
        u = uv[tri] * size
        x0, y0 = np.maximum(u.min(0).astype(int) - 2, 0)
        x1, y1 = u.max(0).astype(int) + 3
        keep[y0:y1, x0:x1] = True
    mask = (cyan & keep).astype(np.uint8) * 255
    grown = Image.fromarray(mask).filter(ImageFilter.MaxFilter(5)).filter(ImageFilter.GaussianBlur(1.2))
    glow = (np.asarray(grown).astype(np.float32) / 255)[..., None]
    out = Image.fromarray(np.clip(glow * CYAN * 1.0, 0, 255).astype(np.uint8))
    buf = io.BytesIO()
    out.save(buf, 'PNG', optimize=True)
    data = buf.getvalue()
    binary.extend(b'\0' * (-len(binary) % 4))
    start = len(binary)
    binary.extend(data)
    gltf['bufferViews'].append({'buffer': 0, 'byteOffset': start, 'byteLength': len(data)})
    gltf['images'].append({'bufferView': len(gltf['bufferViews']) - 1, 'mimeType': 'image/png', 'name': 'emissive'})
    gltf['textures'].append({'sampler': 0, 'source': len(gltf['images']) - 1})
    mat['emissiveTexture'] = {'index': len(gltf['textures']) - 1}
    mat['emissiveFactor'] = [1, 1, 1]
    binary.extend(b'\0' * (-len(binary) % 4))
    gltf['buffers'] = [{'byteLength': len(binary)}]
    js = json.dumps(gltf, separators=(',', ':')).encode()
    js += b' ' * (-len(js) % 4)
    Path(args.out).write_bytes(struct.pack('<4sII', b'glTF', 2, 28 + len(js) + len(binary)) + struct.pack('<I4s', len(js), b'JSON') + js + struct.pack('<I4s', len(binary), b'BIN\0') + binary)
    print(json.dumps({'eyePixels': int((mask > 0).sum()), 'triangles': int(near.sum()), 'bytes': Path(args.out).stat().st_size}))


if __name__ == '__main__':
    main()
