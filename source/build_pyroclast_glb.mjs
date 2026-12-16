/**
 * Skin a static, textured T-pose Pyroclast GLB onto the game's procedural joint rig
 * without requiring Blender (`bpy`), using Node.js + ImageMagick (`convert`).
 *
 * Outputs a web-optimized skinned GLB with:
 * - Normalized Y-up +Z-forward 1.86 m mesh + baked node transform
 * - Accurate joint landmarks matching `dist/pyroclast-model.js`
 * - Geodesic + UV-color-aware skinning weights (waist coat isolated from legs;
 *   chest/collar isolated from arm raises; Laplacian-smoothed joint creases)
 * - Downscaled base/normal/MR textures plus a selective flame/eye/trim emissive map
 *
 * Usage:
 *   node source/build_pyroclast_glb.mjs --model /path/to/raw.glb --out dist/city-assets/licensed-characters/pyroclast-model.glb
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

export const NOMINAL_HEIGHT = 1.86;

export const PYROCLAST_JOINTS = {
  pelvis:    [null,        [ 0.000, 0.910, 0.090]],
  torso:     ['pelvis',    [ 0.000, 1.030, 0.085]],
  head:      ['torso',     [ 0.000, 1.310, 0.105]],
  shoulderL: ['torso',     [ 0.210, 1.240, 0.085]],
  elbowL:    ['shoulderL', [ 0.420, 1.225, 0.085]],
  handL:     ['elbowL',    [ 0.555, 1.205, 0.100]],
  shoulderR: ['torso',     [-0.210, 1.240, 0.085]],
  elbowR:    ['shoulderR', [-0.420, 1.225, 0.085]],
  handR:     ['elbowR',    [-0.555, 1.205, 0.100]],
  hipL:      ['pelvis',    [ 0.115, 0.845, 0.105]],
  kneeL:     ['hipL',      [ 0.155, 0.480, 0.105]],
  ankleL:    ['kneeL',     [ 0.180, 0.160, 0.075]],
  hipR:      ['pelvis',    [-0.115, 0.845, 0.105]],
  kneeR:     ['hipR',      [-0.155, 0.480, 0.105]],
  ankleR:    ['kneeR',     [-0.180, 0.160, 0.075]],
  // Secondary animation stays on the existing skinned draw.
  hemL:      ['pelvis',    [ 0.145, 0.825, 0.025]],
  hemR:      ['pelvis',    [-0.145, 0.825, 0.025]],
  plume:     ['head',      [ 0.000, 1.595, 0.085]],
};

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const smoothstep = (e0, e1, x) => {
  const t = clamp01((x - e0) / (e1 - e0 || 1e-6));
  return t * t * (3 - 2 * t);
};

function parseGlb(filePath) {
  const buf = fs.readFileSync(filePath);
  if (buf.toString('ascii', 0, 4) !== 'glTF') throw new Error('Not a binary glTF (.glb)');
  const jsonLen = buf.readUInt32LE(12);
  const gltf = JSON.parse(buf.subarray(20, 20 + jsonLen).toString('utf8'));
  const binLen = buf.readUInt32LE(20 + jsonLen);
  const bin = buf.subarray(28 + jsonLen, 28 + jsonLen + binLen);
  return { gltf, bin };
}

function readAccessor(gltf, bin, index) {
  const acc = gltf.accessors[index];
  const bv = gltf.bufferViews[acc.bufferView];
  const offset = (bv.byteOffset || 0) + (acc.byteOffset || 0);
  const cols = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 }[acc.type];
  const Ctor = { 5126: Float32Array, 5123: Uint16Array, 5125: Uint32Array, 5121: Uint8Array }[acc.componentType];
  if (!Ctor) throw new Error(`Unsupported accessor componentType ${acc.componentType}`);
  const stride = bv.byteStride || 0;
  const elemBytes = Ctor.BYTES_PER_ELEMENT * cols;
  if (stride && stride !== elemBytes) {
    const out = new Ctor(acc.count * cols);
    for (let i = 0; i < acc.count; i++) {
      const sub = new Ctor(bin.buffer, bin.byteOffset + offset + i * stride, cols);
      out.set(sub, i * cols);
    }
    return { data: out, cols, count: acc.count };
  }
  const data = new Ctor(bin.buffer, bin.byteOffset + offset, acc.count * cols);
  return { data: new Ctor(data), cols, count: acc.count };
}

function mat4FromNode(node = {}) {
  if (node.matrix) return node.matrix;
  const [qx, qy, qz, qw] = node.rotation || [0, 0, 0, 1];
  const [sx, sy, sz] = node.scale || [1, 1, 1];
  const [tx, ty, tz] = node.translation || [0, 0, 0];
  const x2 = qx + qx, y2 = qy + qy, z2 = qz + qz;
  const xx = qx * x2, xy = qx * y2, xz = qx * z2;
  const yy = qy * y2, yz = qy * z2, zz = qz * z2;
  const wx = qw * x2, wy = qw * y2, wz = qw * z2;
  return [
    (1 - (yy + zz)) * sx, (xy + wz) * sx, (xz - wy) * sx, 0,
    (xy - wz) * sy, (1 - (xx + zz)) * sy, (yz + wx) * sy, 0,
    (xz + wy) * sz, (yz - wx) * sz, (1 - (xx + yy)) * sz, 0,
    tx, ty, tz, 1,
  ];
}

function mulMat4(a, b) {
  const out = new Array(16).fill(0);
  for (let c = 0; c < 4; c++) {
    for (let r = 0; r < 4; r++) {
      out[c * 4 + r] =
        a[0 * 4 + r] * b[c * 4 + 0] +
        a[1 * 4 + r] * b[c * 4 + 1] +
        a[2 * 4 + r] * b[c * 4 + 2] +
        a[3 * 4 + r] * b[c * 4 + 3];
    }
  }
  return out;
}

function worldTransforms(gltf) {
  const nodes = gltf.nodes || [];
  const parent = new Array(nodes.length).fill(-1);
  nodes.forEach((n, i) => (n.children || []).forEach((c) => { parent[c] = i; }));
  const cache = new Array(nodes.length);
  const solve = (i) => {
    if (cache[i]) return cache[i];
    const m = mat4FromNode(nodes[i]);
    cache[i] = parent[i] >= 0 ? mulMat4(solve(parent[i]), m) : m;
    return cache[i];
  };
  return nodes.map((_, i) => solve(i));
}

function dijkstra(adj, seeds, blocked = null) {
  const U = adj.length;
  const dist = new Float32Array(U).fill(1e9);
  const hD = [], hI = [];
  const push = (d, i) => {
    let k = hD.length;
    hD.push(d); hI.push(i);
    while (k > 0) {
      const p = (k - 1) >> 1;
      if (hD[p] <= d) break;
      hD[k] = hD[p]; hI[k] = hI[p]; k = p;
    }
    hD[k] = d; hI[k] = i;
  };
  const pop = () => {
    const rI = hI[0], rD = hD[0];
    const d = hD.pop(), i = hI.pop();
    if (hD.length) {
      let k = 0; hD[0] = d; hI[0] = i;
      while (true) {
        const l = k * 2 + 1, r = l + 1;
        let s = k;
        if (l < hD.length && hD[l] < hD[s]) s = l;
        if (r < hD.length && hD[r] < hD[s]) s = r;
        if (s === k) break;
        [hD[k], hD[s]] = [hD[s], hD[k]];
        [hI[k], hI[s]] = [hI[s], hI[k]];
        k = s;
      }
    }
    return [rD, rI];
  };
  for (const s of seeds) {
    if (blocked && blocked[s]) continue;
    dist[s] = 0;
    push(0, s);
  }
  while (hD.length) {
    const [d, u] = pop();
    if (d > dist[u]) continue;
    for (const [v, w] of adj[u]) {
      if (blocked && blocked[v]) continue;
      const nd = d + w;
      if (nd < dist[v]) {
        dist[v] = nd;
        push(nd, v);
      }
    }
  }
  return dist;
}

function buildTexturesAndSampleBase(gltf, bin, tmpDir) {
  const mat = gltf.materials[0];
  const pbr = mat.pbrMetallicRoughness || {};
  const extractImage = (texRef, outName) => {
    if (!texRef) return null;
    const img = gltf.images[gltf.textures[texRef.index].source];
    const bv = gltf.bufferViews[img.bufferView];
    const raw = bin.subarray(bv.byteOffset || 0, (bv.byteOffset || 0) + bv.byteLength);
    const ext = img.mimeType === 'image/jpeg' ? 'jpg' : 'png';
    const rawPath = path.join(tmpDir, `${outName}_raw.${ext}`);
    fs.writeFileSync(rawPath, raw);
    return rawPath;
  };
  const baseRaw = extractImage(pbr.baseColorTexture, 'base');
  const normalRaw = extractImage(mat.normalTexture, 'normal');
  const mrRaw = extractImage(pbr.metallicRoughnessTexture, 'mr');
  if (!baseRaw) throw new Error('Input GLB has no baseColorTexture');

  const baseJpg = path.join(tmpDir, 'base.jpg');
  const normalJpg = path.join(tmpDir, 'normal.jpg');
  const mrJpg = path.join(tmpDir, 'mr.jpg');
  const baseRgbPath = path.join(tmpDir, 'base_1024.rgb');
  const emissiveRgbPath = path.join(tmpDir, 'emissive_1024.rgb');
  const emissiveJpg = path.join(tmpDir, 'emissive.jpg');

  execFileSync('convert', [baseRaw, '-resize', '2048x2048!', '-sampling-factor', '4:4:4', '-quality', '92', baseJpg]);
  execFileSync('convert', [baseRaw, '-resize', '1024x1024!', '-depth', '8', baseRgbPath]);
  if (normalRaw) execFileSync('convert', [normalRaw, '-resize', '1024x1024!', '-sampling-factor', '4:4:4', '-quality', '92', normalJpg]);
  if (mrRaw) execFileSync('convert', [mrRaw, '-resize', '512x512!', '-quality', '82', mrJpg]);

  // Build selective emissive glow map: flame hair, eyes, chest flame emblem, wrist rings,
  // orange armor seams, and burning coat teeth blaze brightly while dark armor/lilac plates stay crisp.
  const baseRgb = fs.readFileSync(baseRgbPath);
  const emissiveRgb = Buffer.alloc(baseRgb.length);
  for (let i = 0; i < baseRgb.length; i += 3) {
    const r = baseRgb[i] / 255, g = baseRgb[i + 1] / 255, b = baseRgb[i + 2] / 255;
    const warmOrangeYellow =
      smoothstep(0.16, 0.44, r - b) *
      smoothstep(0.14, 0.36, g) *
      smoothstep(0.45, 0.78, r);
    const hotCore = smoothstep(0.55, 0.85, g) * smoothstep(0.75, 0.96, r) * smoothstep(0.25, 0.55, r - b);
    const scale = 0.72 * warmOrangeYellow + 0.28 * hotCore;
    emissiveRgb[i]     = Math.min(255, Math.round(baseRgb[i] * scale));
    emissiveRgb[i + 1] = Math.min(255, Math.round(baseRgb[i + 1] * scale));
    emissiveRgb[i + 2] = Math.min(255, Math.round(baseRgb[i + 2] * scale));
  }
  fs.writeFileSync(emissiveRgbPath, emissiveRgb);
  execFileSync('convert', ['-size', '1024x1024', '-depth', '8', `rgb:${emissiveRgbPath}`, '-quality', '88', emissiveJpg]);

  return {
    images: {
      base: fs.readFileSync(baseJpg),
      emissive: fs.readFileSync(emissiveJpg),
      ...(normalRaw ? { normal: fs.readFileSync(normalJpg) } : {}),
      ...(mrRaw ? { mr: fs.readFileSync(mrJpg) } : {}),
    },
    doubleSided: !!mat.doubleSided,
  };
}

export function buildPyroclastGlb({ modelPath, outPath }) {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pyro-build-'));
  try {
    const { gltf, bin } = parseGlb(modelPath);
    const { images, doubleSided } = buildTexturesAndSampleBase(gltf, bin, tmpDir);
    const worlds = worldTransforms(gltf);

    // Collect & bake all mesh primitives into Y-up space
    const rawPos = [], rawNorm = [], rawUv = [], rawIdx = [];
    let vertOffset = 0;
    (gltf.nodes || []).forEach((node, nodeIdx) => {
      if (node.mesh == null) return;
      const m = worlds[nodeIdx];
      // Upper 3x3 inverse transpose for normals
      const det3 =
        m[0] * (m[5] * m[10] - m[6] * m[9]) -
        m[1] * (m[4] * m[10] - m[6] * m[8]) +
        m[2] * (m[4] * m[9] - m[5] * m[8]) || 1;
      const nm = [
        (m[5] * m[10] - m[6] * m[9]) / det3, (m[6] * m[8] - m[4] * m[10]) / det3, (m[4] * m[9] - m[5] * m[8]) / det3,
        (m[2] * m[9] - m[1] * m[10]) / det3, (m[0] * m[10] - m[2] * m[8]) / det3, (m[1] * m[8] - m[0] * m[9]) / det3,
        (m[1] * m[6] - m[2] * m[5]) / det3, (m[2] * m[4] - m[0] * m[6]) / det3, (m[0] * m[5] - m[1] * m[4]) / det3,
      ];
      const mesh = gltf.meshes[node.mesh];
      for (const prim of mesh.primitives) {
        const p = readAccessor(gltf, bin, prim.attributes.POSITION);
        const nr = prim.attributes.NORMAL != null ? readAccessor(gltf, bin, prim.attributes.NORMAL) : null;
        const uv = prim.attributes.TEXCOORD_0 != null ? readAccessor(gltf, bin, prim.attributes.TEXCOORD_0) : null;
        const ix = prim.indices != null ? readAccessor(gltf, bin, prim.indices) : null;
        for (let i = 0; i < p.count; i++) {
          const x = p.data[i * 3], y = p.data[i * 3 + 1], z = p.data[i * 3 + 2];
          rawPos.push(
            m[0] * x + m[4] * y + m[8] * z + m[12],
            m[1] * x + m[5] * y + m[9] * z + m[13],
            m[2] * x + m[6] * y + m[10] * z + m[14],
          );
          if (nr) {
            const nx = nr.data[i * 3], ny = nr.data[i * 3 + 1], nz = nr.data[i * 3 + 2];
            const tx = nm[0] * nx + nm[3] * ny + nm[6] * nz;
            const ty = nm[1] * nx + nm[4] * ny + nm[7] * nz;
            const tz = nm[2] * nx + nm[5] * ny + nm[8] * nz;
            const l = Math.hypot(tx, ty, tz) || 1;
            rawNorm.push(tx / l, ty / l, tz / l);
          } else {
            rawNorm.push(0, 1, 0);
          }
          rawUv.push(uv ? uv.data[i * 2] : 0, uv ? uv.data[i * 2 + 1] : 0);
        }
        if (ix) {
          for (let i = 0; i < ix.count; i++) rawIdx.push(ix.data[i] + vertOffset);
        } else {
          for (let i = 0; i < p.count; i++) rawIdx.push(vertOffset + i);
        }
        vertOffset += p.count;
      }
    });

    const N = rawPos.length / 3;
    let min = [1e9, 1e9, 1e9], max = [-1e9, -1e9, -1e9];
    for (let i = 0; i < N; i++) {
      for (let k = 0; k < 3; k++) {
        const v = rawPos[i * 3 + k];
        if (v < min[k]) min[k] = v;
        if (v > max[k]) max[k] = v;
      }
    }
    const scale = NOMINAL_HEIGHT / (max[1] - min[1]);
    const cx = (min[0] + max[0]) / 2, cy = min[1], cz = (min[2] + max[2]) / 2;

    const positions = new Float32Array(N * 3);
    const normals = new Float32Array(N * 3);
    const uvs = new Float32Array(N * 2);
    const pMin = [1e9, 1e9, 1e9], pMax = [-1e9, -1e9, -1e9];
    for (let i = 0; i < N; i++) {
      const x = (rawPos[i * 3] - cx) * scale;
      const y = (rawPos[i * 3 + 1] - cy) * scale;
      const z = (rawPos[i * 3 + 2] - cz) * scale;
      positions[i * 3] = x; positions[i * 3 + 1] = y; positions[i * 3 + 2] = z;
      if (x < pMin[0]) pMin[0] = x; if (x > pMax[0]) pMax[0] = x;
      if (y < pMin[1]) pMin[1] = y; if (y > pMax[1]) pMax[1] = y;
      if (z < pMin[2]) pMin[2] = z; if (z > pMax[2]) pMax[2] = z;
      normals[i * 3] = rawNorm[i * 3]; normals[i * 3 + 1] = rawNorm[i * 3 + 1]; normals[i * 3 + 2] = rawNorm[i * 3 + 2];
      uvs[i * 2] = rawUv[i * 2]; uvs[i * 2 + 1] = rawUv[i * 2 + 1];
    }

    // Order bones parent-before-child
    const boneNames = [];
    while (boneNames.length < Object.keys(PYROCLAST_JOINTS).length) {
      for (const [name, [parent]] of Object.entries(PYROCLAST_JOINTS)) {
        if (!boneNames.includes(name) && (!parent || boneNames.includes(parent))) {
          boneNames.push(name);
        }
      }
    }
    const B = boneNames.length;
    const BIDX = Object.fromEntries(boneNames.map((n, i) => [n, i]));

    // Weld canonical positions (0.5mm grid) so UV seams share exact skin weights & smooth graph
    const keyMap = new Map();
    const canonOf = new Int32Array(N);
    const canonPos = [];
    for (let i = 0; i < N; i++) {
      const key = `${Math.round(positions[i * 3] * 2000)},${Math.round(positions[i * 3 + 1] * 2000)},${Math.round(positions[i * 3 + 2] * 2000)}`;
      let cid = keyMap.get(key);
      if (cid === undefined) {
        cid = canonPos.length / 3;
        keyMap.set(key, cid);
        canonPos.push(positions[i * 3], positions[i * 3 + 1], positions[i * 3 + 2]);
      }
      canonOf[i] = cid;
    }
    const U = canonPos.length / 3;
    const adj = Array.from({ length: U }, () => []);
    const seenEdge = new Set();
    const addEdge = (a, b) => {
      if (a === b) return;
      const lo = a < b ? a : b, hi = a < b ? b : a;
      const ek = lo * 40000 + hi;
      if (seenEdge.has(ek)) return;
      seenEdge.add(ek);
      const d = Math.hypot(
        canonPos[b * 3] - canonPos[a * 3],
        canonPos[b * 3 + 1] - canonPos[a * 3 + 1],
        canonPos[b * 3 + 2] - canonPos[a * 3 + 2],
      );
      adj[a].push([b, d]);
      adj[b].push([a, d]);
    };
    for (let t = 0; t < rawIdx.length; t += 3) {
      const a = canonOf[rawIdx[t]], b = canonOf[rawIdx[t + 1]], c = canonOf[rawIdx[t + 2]];
      addEdge(a, b); addEdge(b, c); addEdge(c, a);
    }

    // Separate legs from waist coat/back cape topologically below the belt seam (y < 0.855):
    // flood-filling upward from the boots reaches every thigh/knee/shin/boot vertex without ever
    // crossing onto the disconnected coat/cape shell.
    const inLeg = new Uint8Array(U);
    const legQueue = [];
    for (let i = 0; i < U; i++) {
      if (canonPos[i * 3 + 1] < 0.22) {
        inLeg[i] = 1;
        legQueue.push(i);
      }
    }
    for (let qi = 0; qi < legQueue.length; qi++) {
      const u = legQueue[qi];
      for (const [v] of adj[u]) {
        if (!inLeg[v] && canonPos[v * 3 + 1] < 0.855 && canonPos[v * 3 + 2] > -0.14) {
          inLeg[v] = 1;
          legQueue.push(v);
        }
      }
    }
    const blockedNotLeg = new Uint8Array(U);
    for (let i = 0; i < U; i++) blockedNotLeg[i] = inLeg[i] ? 0 : 1;

    const nearVerts = (pt, rad = 0.05) => {
      const out = [];
      for (let i = 0; i < U; i++) {
        if (Math.hypot(canonPos[i * 3] - pt[0], canonPos[i * 3 + 1] - pt[1], canonPos[i * 3 + 2] - pt[2]) <= rad) out.push(i);
      }
      return out;
    };

    const dLegL = dijkstra(adj, [...nearVerts([0.13, 0.68, 0.11], 0.07), ...nearVerts([0.155, 0.48, 0.105], 0.07), ...nearVerts([0.18, 0.16, 0.075], 0.07)], blockedNotLeg);
    const dLegR = dijkstra(adj, [...nearVerts([-0.13, 0.68, 0.11], 0.07), ...nearVerts([-0.155, 0.48, 0.105], 0.07), ...nearVerts([-0.18, 0.16, 0.075], 0.07)], blockedNotLeg);
    const dChest = dijkstra(adj, [...nearVerts([0, 1.15, 0.10], 0.08), ...nearVerts([0, 1.24, 0.12], 0.06)]);
    const dArmL = dijkstra(adj, nearVerts([0.32, 1.23, 0.085], 0.06));
    const dArmR = dijkstra(adj, nearVerts([-0.32, 1.23, 0.085], 0.06));

    // Compute per-canonical-vertex anatomical weights
    const dense = new Float32Array(U * B);
    const pinnedCoat = new Uint8Array(U);
    for (let i = 0; i < U; i++) {
      const x = canonPos[i * 3], y = canonPos[i * 3 + 1], z = canonPos[i * 3 + 2];
      const ax = Math.abs(x);
      const off = i * B;

      // 1. Keep the belt on the pelvis. Blend into two independently trailing
      // panels, sharing influence across the back seam, never with the legs.
      if (y < 0.855 && !inLeg[i]) {
        const loose = 1 - smoothstep(0.39, 0.82, y);
        const left = smoothstep(-0.125, 0.125, x);
        dense[off + BIDX.pelvis] = 1 - loose;
        dense[off + BIDX.hemL] = loose * left;
        dense[off + BIDX.hemR] = loose * (1 - left);
        pinnedCoat[i] = 1;
        continue;
      }

      // 2. Legs (hips, knees, ankles)
      if (y < 0.855 && inLeg[i]) {
        const sfx = dLegL[i] === dLegR[i] ? (x >= 0 ? 'L' : 'R') : (dLegL[i] < dLegR[i] ? 'L' : 'R');
        const wAnkle = 1 - smoothstep(0.13, 0.21, y);
        const wKnee = (1 - wAnkle) * (1 - smoothstep(0.45, 0.53, y));
        const wPelvis = smoothstep(0.77, 0.855, y);
        const wHip = Math.max(0, 1 - wAnkle - wKnee - wPelvis);
        dense[off + BIDX['ankle' + sfx]] = wAnkle;
        dense[off + BIDX['knee' + sfx]] = wKnee;
        dense[off + BIDX['hip' + sfx]] = wHip;
        dense[off + BIDX.pelvis] = wPelvis;
        continue;
      }

      // 3. Arms (shoulderL/R, elbowL/R, handL/R) vs Torso/Pauldron
      const dArm = x >= 0 ? dArmL[i] : dArmR[i];
      if (y > 1.06 && y < 1.38 && ax > 0.14 && (ax > 0.245 || dArm < dChest[i] + 0.03)) {
        const sfx = x >= 0 ? 'L' : 'R';
        // Keep top/inner pauldron collar anchored mostly to torso with gentle 32% shoulder follow
        const armTubeFactor = smoothstep(0.165, 0.235, ax) * (1 - 0.55 * smoothstep(1.27, 1.33, y) * (1 - smoothstep(0.22, 0.27, ax)));
        const wHand = smoothstep(0.53, 0.57, ax);
        const wElbow = (1 - wHand) * smoothstep(0.39, 0.45, ax);
        const wShoulder = Math.max(0, (1 - wHand - wElbow) * armTubeFactor);
        const wTorso = Math.max(0, 1 - wHand - wElbow - wShoulder);
        dense[off + BIDX['hand' + sfx]] = wHand;
        dense[off + BIDX['elbow' + sfx]] = wElbow;
        dense[off + BIDX['shoulder' + sfx]] = wShoulder;
        dense[off + BIDX.torso] = wTorso;
        continue;
      }

      // 4. Head vs Torso vs Pelvis
      if (y >= 1.28) {
        const wHead = smoothstep(1.285, 1.345, y) * (1 - 0.35 * smoothstep(0.15, 0.24, ax) * (1 - smoothstep(1.33, 1.38, y)));
        dense[off + BIDX.head] = wHead;
        dense[off + BIDX.torso] = 1 - wHead;
      } else {
        const wTorso = smoothstep(0.93, 1.04, y);
        dense[off + BIDX.torso] = wTorso;
        dense[off + BIDX.pelvis] = 1 - wTorso;
      }
    }

    // 8 passes of topological Laplacian smoothing across canonical mesh (keeps coat isolated)
    let cur = dense;
    let next = new Float32Array(cur.length);
    for (let pass = 0; pass < 8; pass++) {
      for (let i = 0; i < U; i++) {
        const off = i * B;
        if (pinnedCoat[i] || adj[i].length === 0) {
          next.set(cur.subarray(off, off + B), off);
          continue;
        }
        const nbs = adj[i];
        let count = 1;
        for (let b = 0; b < B; b++) next[off + b] = cur[off + b] * 1.5;
        count = 1.5;
        for (const [nb] of nbs) {
          if (pinnedCoat[nb]) continue;
          const nOff = nb * B;
          for (let b = 0; b < B; b++) next[off + b] += cur[nOff + b];
          count += 1;
        }
        let sum = 0;
        for (let b = 0; b < B; b++) { next[off + b] /= count; sum += next[off + b]; }
        if (sum > 0) for (let b = 0; b < B; b++) next[off + b] /= sum;
      }
      [cur, next] = [next, cur];
    }

    // Extract top-4 normalized JOINTS_0 (Uint16) & WEIGHTS_0 (Float32) per vertex
    const jointsAttr = new Uint16Array(N * 4);
    const weightsAttr = new Float32Array(N * 4);
    for (let i = 0; i < N; i++) {
      const cid = canonOf[i];
      const off = cid * B;
      // Preserve the helmet and face. Only the upper flame moves relative to the head.
      const plume = smoothstep(1.595, 1.815, canonPos[cid * 3 + 1]);
      const pairs = [];
      for (let b = 0; b < B; b++) {
        let w = cur[off + b];
        if (b === BIDX.head) w *= 1 - plume;
        if (b === BIDX.plume) w = cur[off + BIDX.head] * plume;
        if (w > 1e-4) pairs.push([b, w]);
      }
      pairs.sort((a, b) => b[1] - a[1]);
      const top = pairs.slice(0, 4);
      const sum = top.reduce((s, x) => s + x[1], 0) || 1;
      for (let k = 0; k < top.length; k++) {
        jointsAttr[i * 4 + k] = top[k][0];
        weightsAttr[i * 4 + k] = top[k][1] / sum;
      }
      if (!top.length) weightsAttr[i * 4] = 1;
    }

    const indices = new Uint32Array(rawIdx);

    // Build glTF nodes + inverseBindMatrices
    const nodes = boneNames.map((name) => {
      const [parent, pos] = PYROCLAST_JOINTS[name];
      const pPos = parent ? PYROCLAST_JOINTS[parent][1] : [0, 0, 0];
      return {
        name,
        translation: [pos[0] - pPos[0], pos[1] - pPos[1], pos[2] - pPos[2]],
      };
    });
    boneNames.forEach((name, i) => {
      const kids = boneNames
        .map((cName, cIdx) => (PYROCLAST_JOINTS[cName][0] === name ? cIdx : -1))
        .filter((k) => k >= 0);
      if (kids.length) nodes[i].children = kids;
    });
    nodes.push({ name: 'Pyroclast (textured)', mesh: 0, skin: 0 });
    const roots = boneNames.map((n, i) => (PYROCLAST_JOINTS[n][0] == null ? i : -1)).filter((i) => i >= 0);

    const ibm = new Float32Array(B * 16);
    for (let i = 0; i < B; i++) {
      const [, pos] = PYROCLAST_JOINTS[boneNames[i]];
      ibm[i * 16 + 0] = 1; ibm[i * 16 + 5] = 1; ibm[i * 16 + 10] = 1; ibm[i * 16 + 15] = 1;
      ibm[i * 16 + 12] = -pos[0]; ibm[i * 16 + 13] = -pos[1]; ibm[i * 16 + 14] = -pos[2];
    }

    const chunks = [];
    let byteOffset = 0;
    const bufferViews = [];
    const accessors = [];
    const pushBuf = (buf, target = null) => {
      const pad = (-byteOffset) & 3;
      if (pad) { chunks.push(Buffer.alloc(pad)); byteOffset += pad; }
      const start = byteOffset;
      chunks.push(buf);
      byteOffset += buf.length;
      const bv = { buffer: 0, byteOffset: start, byteLength: buf.length };
      if (target) bv.target = target;
      bufferViews.push(bv);
      return bufferViews.length - 1;
    };
    const pushAcc = (typedArr, componentType, type, target = null, bounds = null) => {
      const raw = Buffer.from(typedArr.buffer, typedArr.byteOffset, typedArr.byteLength);
      const bv = pushBuf(raw, target);
      const acc = { bufferView: bv, componentType, count: typedArr.length / ({ SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 }[type]), type };
      if (bounds) { acc.min = bounds[0]; acc.max = bounds[1]; }
      accessors.push(acc);
      return accessors.length - 1;
    };

    const ibmAcc = pushAcc(ibm, 5126, 'MAT4');
    const posAcc = pushAcc(positions, 5126, 'VEC3', 34962, [pMin, pMax]);
    const normAcc = pushAcc(normals, 5126, 'VEC3', 34962);
    const uvAcc = pushAcc(uvs, 5126, 'VEC2', 34962);
    const jntAcc = pushAcc(jointsAttr, 5123, 'VEC4', 34962);
    const wgtAcc = pushAcc(weightsAttr, 5126, 'VEC4', 34962);
    const idxAcc = pushAcc(indices, 5125, 'SCALAR', 34963);

    const gltfImages = [];
    const gltfTextures = [];
    const addTex = (name, buf) => {
      const bv = pushBuf(buf);
      gltfImages.push({ bufferView: bv, mimeType: 'image/jpeg', name });
      gltfTextures.push({ sampler: 0, source: gltfImages.length - 1 });
      return gltfTextures.length - 1;
    };
    const baseTexIdx = addTex('base', images.base);
    const emissiveTexIdx = addTex('emissive', images.emissive);
    const normalTexIdx = images.normal ? addTex('normal', images.normal) : null;
    const mrTexIdx = images.mr ? addTex('mr', images.mr) : null;

    const material = {
      name: 'Pyroclast (textured)',
      doubleSided,
      pbrMetallicRoughness: {
        baseColorTexture: { index: baseTexIdx },
        metallicFactor: 0.15,
        roughnessFactor: 0.88,
        ...(mrTexIdx != null ? { metallicRoughnessTexture: { index: mrTexIdx } } : {}),
      },
      emissiveFactor: [1, 1, 1],
      emissiveTexture: { index: emissiveTexIdx },
      ...(normalTexIdx != null ? { normalTexture: { index: normalTexIdx } } : {}),
    };

    const padEnd = (-byteOffset) & 3;
    if (padEnd) { chunks.push(Buffer.alloc(padEnd)); byteOffset += padEnd; }
    const outBin = Buffer.concat(chunks);

    const gltfOut = {
      asset: { version: '2.0', generator: 'crossfire build_pyroclast_glb.mjs' },
      scene: 0,
      scenes: [{
        nodes: [...roots, nodes.length - 1],
        extras: {
          character: {
            source: 'Pyroclast (textured)',
            nominalHeight: NOMINAL_HEIGHT,
            textured: true,
            emissiveMap: true,
            rig: 'pyroclast',
          },
        },
      }],
      nodes,
      skins: [{ joints: Array.from({ length: B }, (_, i) => i), inverseBindMatrices: ibmAcc, skeleton: roots[0] }],
      meshes: [{
        name: 'Pyroclast (textured)',
        primitives: [{
          attributes: { POSITION: posAcc, NORMAL: normAcc, TEXCOORD_0: uvAcc, JOINTS_0: jntAcc, WEIGHTS_0: wgtAcc },
          indices: idxAcc,
          material: 0,
        }],
      }],
      materials: [material],
      samplers: [{ magFilter: 9729, minFilter: 9987, wrapS: 10497, wrapT: 10497 }],
      textures: gltfTextures,
      images: gltfImages,
      bufferViews,
      accessors,
      buffers: [{ byteLength: byteOffset }],
    };

    let jsonBuf = Buffer.from(JSON.stringify(gltfOut));
    const jPad = (-jsonBuf.length) & 3;
    if (jPad) jsonBuf = Buffer.concat([jsonBuf, Buffer.alloc(jPad, 0x20)]);
    const totalBytes = 12 + 8 + jsonBuf.length + 8 + outBin.length;
    const hdr = Buffer.alloc(12);
    hdr.write('glTF', 0); hdr.writeUInt32LE(2, 4); hdr.writeUInt32LE(totalBytes, 8);
    const jh = Buffer.alloc(8); jh.writeUInt32LE(jsonBuf.length, 0); jh.write('JSON', 4);
    const bh = Buffer.alloc(8); bh.writeUInt32LE(outBin.length, 0); bh.write('BIN\0', 4);

    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    fs.writeFileSync(outPath, Buffer.concat([hdr, jh, jsonBuf, bh, outBin]));

    return {
      out: outPath,
      triangles: indices.length / 3,
      vertices: N,
      joints: B,
      coatVertices: pinnedCoat.reduce((s, v) => s + v, 0),
      bytes: totalBytes,
    };
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

if (process.argv[1] && import.meta.url === `file://${path.resolve(process.argv[1])}`) {
  const args = process.argv.slice(2);
  const getArg = (flag) => {
    const i = args.indexOf(flag);
    return i >= 0 ? args[i + 1] : null;
  };
  const modelPath = getArg('--model');
  const outPath = getArg('--out');
  if (!modelPath || !outPath) {
    console.error('Usage: node source/build_pyroclast_glb.mjs --model <input.glb> --out <output.glb>');
    process.exit(1);
  }
  console.log(JSON.stringify(buildPyroclastGlb({ modelPath, outPath })));
}
