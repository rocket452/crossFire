#!/usr/bin/env python3
"""Bakes the geometry of the Sketchfab 'Shuriken' by Abdulowski (CC BY 4.0) into the compact JSON the Digital Shuriken loads.

Only positions + indices are kept (textures are dropped: the game draws its own code texture). Output goes to the ignored
dist/city-assets/licensed-weapons/ directory. Usage: bake_digital_shuriken.py <shuriken.glb> <out.json>
Source: https://sketchfab.com/3d-models/shuriken-2770585963944e08a5d37854b3e6719a
"""
import struct, json, sys, math
import numpy as np

src, out = sys.argv[1], sys.argv[2]
d = open(src, 'rb').read()
n = struct.unpack('<I', d[12:16])[0]
j = json.loads(d[20:20 + n])
blob = d[20 + n + 8:]

def acc(i):
    a = j['accessors'][i]; v = j['bufferViews'][a['bufferView']]
    ct = {5126: 'f4', 5123: 'u2', 5125: 'u4'}[a['componentType']]
    k = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}[a['type']]
    return np.frombuffer(blob, ct, a['count'] * k, v.get('byteOffset', 0) + a.get('byteOffset', 0)).reshape(-1, k)

parts = []
for m in j['meshes']:
    p = m['primitives'][0]
    parts.append((acc(p['attributes']['POSITION']).astype(float), acc(p['indices']).reshape(-1, 3).astype(int)))

# Sketchfab's root node turns glTF (x, y, z) into (x, z, -y): the disc lies in XY with thickness along Z.
def flat(pos): return np.stack([pos[:, 0], pos[:, 2], -pos[:, 1]], 1)
scale = max(np.abs(flat(p)[:, :2]).max() for p, _ in parts)

def outer_loop(pos, idx):
    """Silhouette of the projected mesh: rasterise the triangles, trace the outer contour, simplify (Douglas-Peucker)."""
    from PIL import Image, ImageDraw
    R = 1024; im = Image.new('L', (R, R), 0); dr = ImageDraw.Draw(im)
    tf = lambda v: (R / 2 + v[0] / scale * (R / 2 - 4), R / 2 - v[1] / scale * (R / 2 - 4))
    for t in idx: dr.polygon([tf(pos[i]) for i in t], fill=255)
    m = np.array(im) > 0
    inside = lambda x, y: 0 <= x < R and 0 <= y < R and m[y, x]
    # Radial profile: furthest set pixel along each ray (the shape is star-shaped about the centre).
    pts = []
    for k in range(720):
        th = k * math.pi / 360; r = 0
        for rr in np.arange(R / 2 - 2, 0, -1):
            x, y = int(R / 2 + rr * math.cos(th)), int(R / 2 - rr * math.sin(th))
            if 0 <= x < R and 0 <= y < R and m[y, x]: r = rr; break
        pts.append((r * math.cos(th), r * math.sin(th)))
    P = np.array(pts) / (R / 2 - 4)
    def dp(P, eps):
        if len(P) < 3: return list(P)
        a, b = P[0], P[-1]; ab = b - a; L = np.hypot(*ab) or 1e-9
        dist = np.abs(ab[0] * (P[:, 1] - a[1]) - ab[1] * (P[:, 0] - a[0])) / L
        i = int(dist.argmax())
        if dist[i] > eps: return dp(P[:i + 1], eps)[:-1] + dp(P[i:], eps)
        return [a, b]
    h = len(P) // 2  # closed curve: simplify the two halves separately
    simp = dp(P[:h + 1], 0.012)[:-1] + dp(np.vstack([P[h:], P[:1]]), 0.012)[:-1]
    return [(round(float(x), 4), round(float(y), 4)) for x, y in simp], None

# The widest part (the edge bevel) gives the silhouette; the body's smallest loop is the centre hole.
flats = [(flat(p), i) for p, i in parts]
outline, _ = outer_loop(*max(flats, key=lambda f: np.abs(f[0][:, :2]).max()))
body = min(flats, key=lambda f: np.abs(f[0][:, :2]).max())
# hole radius: smallest vertex radius of the body mesh
hole = float(min(math.hypot(x, y) for x, y, _ in body[0]) / scale)

pos, idx, base = [], [], 0
for p, i in flats:
    pos.extend((p / scale).round(4).flatten().tolist()); idx.extend((i + base).flatten().tolist()); base += len(p)
json.dump({
    'credit': "'Shuriken' by Abdulowski (https://sketchfab.com/Abdulowski), CC BY 4.0, https://sketchfab.com/3d-models/shuriken-2770585963944e08a5d37854b3e6719a",
    'outline': [list(p) for p in outline], 'hole': round(hole, 4), 'positions': pos, 'indices': idx
}, open(out, 'w'), separators=(',', ':'))
print('outline', len(outline), 'hole', round(hole, 4), 'verts', base, 'tris', len(idx) // 3)
