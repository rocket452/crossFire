# FORGE mecha robot assets

| File | What it is |
| --- | --- |
| `titan-06-original.glb` | TITAN / 06, unmodified, from [RamonLinares/atlas-09](https://github.com/RamonLinares/atlas-09) `public/models/titan-06.glb` at commit `1b8fb9d54160215c071c5a29a49b1c36dc01f0df`. SHA-256 `853daa4c4d8b6c1e3b867244ca1400de585cd4ba8f587e4bc03020259eb36bf1`. Do not overwrite. |
| `titan-06-lowpoly.glb` | Low-poly conversion (45%, textured) built by `source/forge-mecha/build_lowpoly.sh titan-06`. Kept as a source asset; the game no longer loads it. |
| `titan-06-starfox.glb` | "Star Fox" conversion: 2,111 flat facets in solid palette colours, built by `source/forge-mecha/build_starfox.sh titan-06`. This is what the game uses; the runtime copy is `dist/city-assets/forge-mecha/titan-06-starfox.glb`. |
| `vanguard-07-original.glb` | VANGUARD / 07, unmodified, from the same repository and commit: `public/models/vanguard-07.glb`, SHA-256 `b2c198b4dd8569d215ef13d416349ffddf643a5618f9862f897d6b1d08a1401f`. Do not overwrite. |
| `vanguard-07-starfox.glb` | Ultra-low-poly conversion: 1,805 flat facets, built by `source/forge-mecha/build_starfox.sh vanguard-07 500 40 6 .1`. The rifle is dropped at load, leaving 1,645 facets. It is the Astra Ronin's default look (`dist/ronin-vanguard.js`); the runtime copy is `dist/city-assets/forge-mecha/vanguard-07-starfox.glb`. |

**Licence:** the seven FORGE mecha (ATLAS / 09, AETHER / 02, SERAPH / 03, RONIN / 04, SCORPIO / 05, TITAN / 06, VANGUARD / 07) are released by Ramon Linares under **CC0 1.0 Universal**. That covers their meshes, textures, rigs and baked animations (see the upstream `ASSET-LICENSE.md` and `public/models/LICENSE.txt`). No attribution is required; this note records provenance.

## Conversion (`source/forge-mecha/`)

1. `decimate_mecha.py` (headless Blender 4.0) runs two passes:
   - **Planar dissolve at 5°**, delimited by material, UV seam, sharp edge and seam.
   - **Collapse decimate** down to 45% of the original triangle count.

   The FORGE rigs are rigid: every vertex follows one bone. Seam splits are welded only within a bone's part, and edges joining two bones are marked as seams, so neither pass joins two bones' faces.
2. `transplant_mesh.py` (Python 3 + Pillow) copies the original GLB and replaces only the mesh primitives' vertex data. The nodes, skin, inverse bind matrices, all animations and the materials stay byte-identical. Textures larger than 1024 px are downscaled.
3. `verify-lowpoly.mjs` checks, from the files themselves:
   - triangles, bone names and order, clip names and texture sizes;
   - that every animation sampler is byte-identical;
   - that every low-poly vertex lies on its own bone's part of the original and moves rigidly with it in 13 samples of every clip.

The game loads the Star Fox build and gives only its materials `flatShading` (`dist/forge-mecha.js`). In Combat Testing, **TITAN-06 — super robot boss** in the enemy dropdown (or `?scene=testing&enemy=titan-06`) spawns it as a fighting boss built on these clips; see `source/TITAN_BOSS.md`. In the game it also gets a cyberpunk makeover applied at load (`dist/titan-cyber.js`: neon re-colour and a skinned neon kit) and four extra clips authored on its rig (`dist/titan-moves.js`: Walk, TurnL, TurnR, Taunt); this GLB is not modified. `?mecha=titan-06&clip=Run` still previews a single clip beside the hero in other scenes.

## TITAN / 06 results

| | Original | Low-poly |
| --- | ---: | ---: |
| Triangles | 27,579 | 12,410 (45.0%) |
| Bones | 16 | 16 (same names and order) |
| Clips | Backflip, ChestBeam, KneelFire, RocketPunch, Run, Sentinel | identical (288 samplers byte-identical) |
| Textures | BaseColor 2048², Normal 1024², ORM 1024² | all 1024² |
| File size | 5,978,432 B | 4,292,592 B |

- The planar pass alone removed 3% (27,579 → 26,741). This is curved retopology with UV islands, so planar dissolve stalls at 71% even at 30°. The collapse pass makes up the rest.
- Skinning check: low-poly vertices lie a median 2.4 cm (maximum 0.34 m) from their own bone's original vertices on the 19 m frame. Across all clips their pose-to-pose change versus the original is at most 3×10⁻⁷ m.

## Star Fox conversion (`build_starfox.sh`)

Purpose: match the game's other models, which are chunky, flat-shaded and solid-coloured rather than textured PBR. The skeleton, skin weights and all six clips are still the original's.

1. `starfox_mecha.py` (headless Blender 4.0) welds each bone's part as above. The mesh splits into 58 islands, each one bone's part in one material.
2. **Palette.** Every original face is coloured from the base-colour texture. An area-weighted k-means palette of up to 6 colours is fitted to the painted faces: royal blue, dark navy, crimson, tan-gold and warm grey. Clusters under 1.5% of the area are dropped. Graphite, gold and the two glows keep their own colours.
3. **Shape**, per island:
   - Painted armour islands become the **convex hull** of their own vertices: clean chunky polyhedra whose corners are all original vertices. This applies when the hull stays within 5.5% of the island's size from its surface on average. The shoulders, forearms, fists, chest, pelvis, thighs, shins and feet pass; the horned head does not, and keeps its own shape.
   - Each hull is then reduced by **planar dissolves**, widening from 18° in 6° steps until it meets its triangle budget. Dissolving only removes vertices.
   - Other islands (actuator cylinders, trims, glows, the head) get an 18° planar dissolve, then a collapse to their budget.
   - Budgets are proportional to the island's triangles, with floors of about 20 for a cylinder and 12 for a glow part. The shared ratio is solved for a 1,900 target.
4. **Colour per facet.** Each final facet casts rays inward from just above itself onto its own bone's original surface. That picks up the outer paint, not a shell's dark inner face or a texture gutter. The facet takes the majority palette colour, and small facets that disagree with all their neighbours are despeckled. The facets are flat, with per-face normals and a per-face `COLOR_0`.
5. `transplant_mesh.py --flat-colors` copies the original GLB as above but keeps `COLOR_0`. It removes every texture and the clearcoat extension, sets base-colour factors to white (the vertex colours carry the palette) and keeps the emissive glows.
6. `verify-lowpoly.mjs` runs the same identity and skinning checks.

| | Original | Star Fox |
| --- | ---: | ---: |
| Triangles | 27,579 | 2,111 (7.7%) |
| Bones | 16 | 16 (same names and order) |
| Clips | Backflip, ChestBeam, KneelFire, RocketPunch, Run, Sentinel | identical (288 samplers byte-identical) |
| Textures | BaseColor 2048², Normal 1024², ORM 1024² | none (vertex colours) |
| Materials | 5 | 5 (same names, flat colours) |
| File size | 5,978,432 B | 620,248 B |

- **Skinning check.** Vertices lie a median 0 m (p99 0.22 m, maximum 0.30 m on the head) from their own bone's original surface. Their pose-to-pose change versus the original is at most 3×10⁻⁷ m in every clip.
- **Determinism.** The build reproduces the same file byte for byte.

For the other six mecha, place `<name>-original.glb` here and run `source/forge-mecha/build_starfox.sh <name>` (or `build_lowpoly.sh <name>` for the textured 45% version).
