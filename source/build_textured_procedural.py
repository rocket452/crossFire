"""Skin a static, textured T-pose character mesh onto one of the game's procedural rigs (Astra Ronin, Pyroclast).

Those characters are not driven by animation clips: their code poses named Object3D joints every frame. A new body
for them is a single skinned mesh whose bones carry the same names as those joints, so the runtime can bind it
straight to the live joints (see dist/textured-body.js):

1. The joint landmarks of the new mesh (CONFIGS below: the mesh normalised to 1.86 tall, feet at 0, centred on its
   bounding box) are measured from front and side silhouettes of the mesh.
2. Blender (the `bpy` module) welds and decimates the mesh and computes automatic (bone heat) skin weights against
   an armature built on those landmarks (build_textured_rig.skin_in_blender).
3. Optional coat rule: below the waist, vertices away from the legs follow the pelvis instead of a thigh, so a long
   coat swings with the body rather than tearing between the legs.
4. The GLB holds the mesh, its downscaled textures, one node per joint (at the landmark, no rotation) and the skin.
   The runtime reads each joint's landmark from its inverse bind matrix.

The input models are user-supplied, so their outputs go with the private runtime files
(dist/city-assets/licensed-characters/, see source/PRIVATE_ASSETS.md), never in the public repository.

Run with the bpy module's Python (bpy 4.2, Python 3.11, numpy and Pillow):
  python source/build_textured_procedural.py --model ronin.glb --out ronin-model.glb --config ronin
"""
import argparse
import json
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
from build_textured_rig import skin_in_blender, textures_from, write_output  # noqa: E402


def mirrored(joints, on_side, flip):
    """Copy a side's joints to the other side (x mirrored), renaming the side prefix/suffix."""
    out = {}
    for name, (parent, pos, *tail) in joints.items():
        if on_side(name):
            mirror = lambda p: (-p[0], p[1], p[2])
            out[flip(name)] = (flip(parent) if parent and on_side(parent) else parent, mirror(pos), *[mirror(t) for t in tail])
    return out


# Joint name -> (parent, landmark[, tail for a leaf bone]). Positions in the normalised mesh frame (glTF Y-up, +z the
# way the mesh faces).
RONIN_RIGHT = {
    'right-upper-arm': ('torso', (.22, 1.52, -.03)),
    'right-lower-arm': ('right-upper-arm', (.52, 1.52, -.03)),
    'right-hand': ('right-lower-arm', (.80, 1.52, -.03), (.95, 1.52, -.03)),
    'right-upper-leg': ('hips', (.14, 1.04, -.02)),
    'right-lower-leg': ('right-upper-leg', (.21, .72, -.02)),
    'right-foot': ('right-lower-leg', (.26, .15, -.08)),
    'right-toe': ('right-foot', (.27, .05, .15), (.27, .04, .28)),
}
# Second Ronin mesh (horned helm, broad shoulder pauldrons, long hip skirts): arms at y 1.35, wrist at x 1.0.
RONIN2_RIGHT = {
    'right-upper-arm': ('torso', (.25, 1.35, 0)),
    'right-lower-arm': ('right-upper-arm', (.62, 1.35, 0)),
    'right-hand': ('right-lower-arm', (1.0, 1.35, 0), (1.15, 1.35, 0)),
    'right-upper-leg': ('hips', (.14, .80, 0)),
    'right-lower-leg': ('right-upper-leg', (.18, .44, 0)),
    'right-foot': ('right-lower-leg', (.20, .13, -.03)),
    'right-toe': ('right-foot', (.20, .05, .15), (.20, .04, .28)),
}
PYRO_LEFT = {
    'shoulderL': ('torso', (.21, 1.24, .085)),
    'elbowL': ('shoulderL', (.42, 1.225, .085)),
    'handL': ('elbowL', (.555, 1.205, .10), (.705, 1.20, .10)),
    'hipL': ('pelvis', (.115, .845, .105)),
    'kneeL': ('hipL', (.155, .48, .105)),
    'ankleL': ('kneeL', (.18, .16, .075), (.18, .05, .24)),
}
CONFIGS = {
    # Astra Ronin, second supplied mesh. The Ronin's "right" side is +x.
    'ronin': {
        'name': 'Astra Ronin (textured)',
        'joints': {
            'hips': (None, (0, .84, 0)),
            'torso': ('hips', (0, 1.02, 0)),
            'neck': ('torso', (0, 1.40, 0)),
            'head': ('neck', (0, 1.47, .01), (0, 1.86, .01)),
            **RONIN2_RIGHT,
            **mirrored(RONIN2_RIGHT, lambda n: n.startswith('right-'), lambda n: n.replace('right-', 'left-')),
        },
        'triangles': 18000,
    },
    # Astra Ronin, first supplied mesh (kept for rebuilding it).
    'ronin-v1': {
        'name': 'Astra Ronin (textured)',
        'joints': {
            'hips': (None, (0, 1.06, -.02)),
            'torso': ('hips', (0, 1.27, -.02)),
            'neck': ('torso', (0, 1.58, -.04)),
            'head': ('neck', (0, 1.65, -.04), (0, 1.86, -.04)),
            **RONIN_RIGHT,
            **mirrored(RONIN_RIGHT, lambda n: n.startswith('right-'), lambda n: n.replace('right-', 'left-')),
        },
        'triangles': 18000,
    },
    # Pyroclast (dist/pyroclast-model.js joint names). L is +x. The long open coat follows the pelvis away from the legs.
    'pyroclast': {
        'name': 'Pyroclast (textured)',
        'joints': {
            'pelvis': (None, (0, .91, .09)),
            'torso': ('pelvis', (0, 1.03, .085)),
            'head': ('torso', (0, 1.31, .105), (0, 1.62, .105)),
            **PYRO_LEFT,
            **mirrored(PYRO_LEFT, lambda n: n.endswith('L'), lambda n: n[:-1] + 'R'),
        },
        'coat': {'bone': 'pelvis', 'legs': [('hipL', 'kneeL', 'ankleL'), ('hipR', 'kneeR', 'ankleR')], 'below': .88, 'inner': .09, 'outer': .15},
        'triangles': 18000,
    },
}


def segment_distance(p, a, b):
    ab = b - a
    t = np.clip(((p - a) @ ab) / max(ab @ ab, 1e-9), 0, 1)
    return np.linalg.norm(a + t[:, None] * ab - p, axis=1)


def coat_rule(skinned, names, joints, rule):
    """Blend vertices below the waist and away from the legs onto one bone, keeping four strongest weights."""
    pos, J, W = skinned['positions'].astype(float), skinned['joints'], skinned['weights']
    index = {n: i for i, n in enumerate(names)}
    dense = np.zeros((len(pos), len(names)))
    for k in range(4):
        dense[np.arange(len(pos)), J[:, k]] += W[:, k]
    d = np.full(len(pos), np.inf)
    for chain in rule['legs']:
        for a, b in zip(chain, chain[1:]):
            d = np.minimum(d, segment_distance(pos, np.array(joints[a][1], float), np.array(joints[b][1], float)))
    f = np.clip((d - rule['inner']) / (rule['outer'] - rule['inner']), 0, 1)
    f *= np.clip((rule['below'] - pos[:, 1]) / .06, 0, 1)
    target = np.zeros(len(names))
    target[index[rule['bone']]] = 1
    dense = dense * (1 - f[:, None]) + f[:, None] * target
    top = np.argsort(-dense, axis=1)[:, :4]
    w = np.take_along_axis(dense, top, axis=1)
    w /= w.sum(1, keepdims=True)
    skinned['joints'] = top.astype(np.uint16)
    skinned['weights'] = w.astype(np.float32)
    return int((f > .5).sum())


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--model', required=True)
    ap.add_argument('--out', required=True)
    ap.add_argument('--config', required=True, choices=CONFIGS)
    args = ap.parse_args(sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:])
    cfg = CONFIGS[args.config]
    joints = cfg['joints']
    # Parents before children.
    order = []
    while len(order) < len(joints):
        for n, (parent, *_rest) in joints.items():
            if n not in order and (parent is None or parent in order):
                order.append(n)
    names = {i: n for i, n in enumerate(order)}
    world = {i: joints[n][1] for i, n in names.items()}
    children = {i: [k for k, m in names.items() if joints[m][0] == n] for i, n in names.items()}
    tails = {i: joints[n][2] for i, n in names.items() if len(joints[n]) > 2}
    skinned = skin_in_blender(args.model, world, names, children, cfg['triangles'], tails)
    coat = coat_rule(skinned, order, joints, cfg['coat']) if cfg.get('coat') else 0
    images, double_sided = textures_from(args.model, {'base': 1024, 'normal': 1024, 'mr': 512})
    # Joint nodes at their landmarks; inverse bind matrices are the inverse landmark translations (column-major).
    nodes = []
    for n in order:
        parent, pos = joints[n][0], np.array(joints[n][1], float)
        local = pos - (np.array(joints[parent][1], float) if parent else 0)
        nodes.append({'name': n, 'translation': [float(v) for v in local]})
    for i, n in enumerate(order):
        kids = [order.index(m) for m in order if joints[m][0] == n]
        if kids:
            nodes[i]['children'] = kids
    nodes.append({'name': cfg['name'], 'mesh': 0, 'skin': 0})
    roots = [order.index(n) for n in order if joints[n][0] is None]
    gltf = {'asset': {'version': '2.0', 'generator': 'crossfire build_textured_procedural.py'}, 'scene': 0,
            'scenes': [{'nodes': roots + [len(nodes) - 1]}], 'nodes': nodes, 'bufferViews': [], 'accessors': []}
    binary = bytearray()
    ibm = np.stack([np.eye(4) for _ in order]).astype(np.float32)
    for i, n in enumerate(order):
        ibm[i][3, :3] = [-float(v) for v in joints[n][1]]  # row 3 of the transposed (column-major) matrix
    binary.extend(ibm.tobytes())
    gltf['bufferViews'].append({'buffer': 0, 'byteOffset': 0, 'byteLength': ibm.nbytes})
    gltf['accessors'].append({'bufferView': 0, 'componentType': 5126, 'count': len(order), 'type': 'MAT4'})
    gltf['skins'] = [{'joints': list(range(len(order))), 'inverseBindMatrices': 0, 'skeleton': roots[0]}]
    extras = {'character': {'source': cfg['name'], 'nominalHeight': 1.86, 'textured': True, 'rig': args.config}}
    write_output(gltf, binary, skinned, images, double_sided, args.out, cfg, extras)
    print(json.dumps({'out': args.out, 'triangles': skinned['triangles'], 'vertices': len(skinned['positions']),
                      'unweightedVertices': skinned['unweighted'], 'coatVertices': coat, 'joints': len(order),
                      'bytes': Path(args.out).stat().st_size}))


if __name__ == '__main__':
    main()
