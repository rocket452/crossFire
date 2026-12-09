"""Shrink a static textured GLB for the web: keep the mesh, downscale its PNG textures to JPEG.

Used for the Vampire Flyer's bat form (a user-supplied 32k-vertex mesh with three 4K PNG textures, 27 MB).
  python source/optimize_static_model.py in.glb out.glb [--base 1024] [--other 512]
The output carries no licensed animation data, but it is still a supplied character asset, so it lives in the ignored
dist/city-assets/licensed-characters/ directory with the other private runtime files (see PRIVATE_ASSETS.md).
"""
import argparse, io, json, struct
from pathlib import Path
from PIL import Image


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('src'); ap.add_argument('dst')
    ap.add_argument('--base', type=int, default=1024); ap.add_argument('--other', type=int, default=512)
    a = ap.parse_args()
    data = Path(a.src).read_bytes()
    size = struct.unpack_from('<I', data, 12)[0]
    gltf = json.loads(data[20:20 + size])
    blen = struct.unpack_from('<I', data, 20 + size)[0]
    binary = data[28 + size:28 + size + blen]
    image_views = {img['bufferView'] for img in gltf['images']}
    mat = gltf['materials'][0]
    base_tex = mat['pbrMetallicRoughness'].get('baseColorTexture', {}).get('index')
    base_image = gltf['textures'][base_tex]['source'] if base_tex is not None else None
    out, views = bytearray(), []
    for i, v in enumerate(gltf['bufferViews']):
        if i in image_views:
            continue
        out.extend(b'\0' * (-len(out) % 4))
        views.append((i, len(out), v))
        out.extend(binary[v.get('byteOffset', 0):v.get('byteOffset', 0) + v['byteLength']])
    remap = {}
    bufferViews = []
    for i, off, v in views:
        nv = dict(v); nv['byteOffset'] = off; remap[i] = len(bufferViews); bufferViews.append(nv)
    for n, img in enumerate(gltf['images']):
        v = gltf['bufferViews'][img['bufferView']]
        im = Image.open(io.BytesIO(binary[v.get('byteOffset', 0):v.get('byteOffset', 0) + v['byteLength']])).convert('RGB')
        s = a.base if n == base_image else a.other
        buf = io.BytesIO(); im.resize((s, s), Image.LANCZOS).save(buf, 'JPEG', quality=86)
        out.extend(b'\0' * (-len(out) % 4))
        bufferViews.append({'buffer': 0, 'byteOffset': len(out), 'byteLength': buf.tell()})
        remap[img['bufferView']] = len(bufferViews) - 1
        out.extend(buf.getvalue())
        img['mimeType'] = 'image/jpeg'
    for acc in gltf['accessors']:
        acc['bufferView'] = remap[acc['bufferView']]
    for img in gltf['images']:
        img['bufferView'] = remap[img['bufferView']]
    gltf['bufferViews'] = bufferViews
    gltf['buffers'] = [{'byteLength': len(out)}]
    js = json.dumps(gltf, separators=(',', ':')).encode()
    js += b' ' * (-len(js) % 4)
    out.extend(b'\0' * (-len(out) % 4))
    total = 12 + 8 + len(js) + 8 + len(out)
    Path(a.dst).write_bytes(struct.pack('<4sII', b'glTF', 2, total) + struct.pack('<I4s', len(js), b'JSON') + js + struct.pack('<I4s', len(out), b'BIN\0') + bytes(out))
    print(a.dst, total, 'bytes')


main()
