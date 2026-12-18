# User-licensed character build

The user supplied `ExplosiveLLC.zip` from the RPG Character Mecanim Animation Pack FREE. It contains a block-style humanoid mesh, weighted skeleton and animation FBXs. The private game uses this material under the user's asset license. The package's C# controllers are not run; the existing browser game remains the movement/combat authority.

Public GitHub repository: https://github.com/rocket452/crossFire . The pack and derived standalone geometry/animation are not included there. The Sites audience remains owner-private. Do not change either audience automatically.

## Revision 557: textured Kage, Astra Ronin and Pyroclast models

The user supplied three static, textured T-pose GLBs (Google Drive). They stay private, as do their generated bodies:

- `kage-model.glb` (now Kage's default model) skins the Kage mesh onto the licensed humanoid rig and its 17 clips
  (re-proportioned joints, Blender automatic weights, the `B_KageScarf` bone). It embeds the licensed animation data:
  `python source/build_textured_rig.py --rig humanoid.glb --model kage.glb --out kage-model.glb --config kage`.
- Build `ronin-model.glb` with
  `python source/build_textured_procedural.py --model ronin.glb --out ronin-model.glb --config ronin`.
- Build Pyroclast from the original static T-pose GLB with Node.js and ImageMagick (`convert`).
  The 18-joint skin adds an articulated flame crown and two coat panels. Earlier 15-joint files
  still load with the main body animation. Run these commands from the repository root.

  ```sh
  node source/build_pyroclast_glb.mjs --model /private/pyroclast.glb --out dist/city-assets/licensed-characters/pyroclast-model.glb
  node QA/pyroclast-textured-test.mjs
  ```

After building `kage-model.glb`, run `python source/add_eye_glow.py --glb kage-model.glb --out kage-model.glb`: it bakes
an eye-only emissive mask into the GLB so Kage's cyan eyes glow (`dist/humanoid-character.js` raises the emissive
intensity of models marked `textured`).

Run the Python scripts with the `bpy` module's Python (bpy 4.2, Python 3.11, numpy, Pillow). Place the three outputs in the
ignored `dist/city-assets/licensed-characters/` directory for testing and publish them only with the private build.
Without them the game falls back to the previous looks (Cyber Ninja Kage, ASTRA MK-II Ronin, procedural Pyroclast).

## Revision 443: Cyber Ninja Kage

`kage-cyber.glb` is the default Kage model ("Cyber Ninja" in the Kage model picker). It is built from the
user's Cyber Ninja model sheet by `source/build_kage_cyber.py`, which needs only the licensed `humanoid.glb`: it
replaces the body with original low-poly geometry (dark armor, light-grey plates and bracers, red crest, scarf and
glow strips, cyan eyes, oversized helmet and flared boots; about 1,900 triangles) and keeps the rig's 53 joints and
all 17 clips unchanged, plus the extra `B_KageScarf` bone the game animates. Run it through the `bpy` module:
`python -c "import bpy,sys,runpy; sys.argv=['x','--','humanoid.glb','kage-cyber.glb']; runpy.run_path('source/build_kage_cyber.py', run_name='__main__')"`.
The output embeds the licensed animation data, so keep it in the ignored `dist/city-assets/licensed-characters/`
directory and force-add it only on `site-licensed-assets`. `node QA/kage-armor-test.mjs --cyber` checks it.

## Revision 441: fewer private runtime files

- Kage's kunai and shuriken are now original public models (`dist/city-assets/kage-kunai.glb`, `kage-shuriken.glb`, built by `source/build_kage_weapons.py`). The uploaded `licensed-weapons/` files are no longer loaded and need not be deployed.
- Solara Frost and Frostfin are disabled (`DISABLED_HERO_IDS` in `dist/hero-roster.js`). `solara-female.glb` and `axolotl.glb` are no longer loaded. Rainbow Star and Cinder Fang now use the shared `humanoid.glb` body.
- `humanoid.glb` can be regenerated with the `bpy` 4.2 Python module (`pip install "bpy==4.2.*" numpy` under Python 3.11) by running `python source/convert_explosive.py -- --input ... --output ... --texture ...`; Blender 4.0 is too old for the converter's `corner_normals` call.

## Assets and conversion

The retained source is in `/workspace/private-assets/explosive/ExplosiveLLC/` outside the public repository. Runtime files are generated into the ignored `dist/city-assets/licensed-characters/` directory for local QA and copied into the private build checkout. The deployed private runtime files are `humanoid.glb`, `manifest.json`, `solara-female.glb` and `solara-female.json`; the uploaded archive, FBXs, PSD, Unity scripts and demo scenes are not deployed.

Convert the supplied PSD palette to PNG with Pillow, keeping it in private storage:

```python
from PIL import Image
Image.open('/private/ExplosiveLLC/RPG Character Mecanim Animation Pack FREE/Textures/RPG-Character.psd').convert('RGB').save('/private/texture.png')
```

Then use Blender directly:

```sh
blender -b -t 2 --python source/convert_explosive.py -- --input /private/ExplosiveLLC --output dist/city-assets/licensed-characters --texture /private/texture.png
node QA/explosive-asset-test.mjs
```

The converter normalizes the supplied body to 1.86m, bakes the palette to vertex colors, retains all 1,256 source triangles and 53 bones, preserves all source skin weights, repairs duplicate hand/finger labels by bind-position matching, and converts 17 compatible clips. Gameplay owns root displacement/gravity; vertical jump/fall offsets are normalized to avoid applying movement twice. Heroes scale the same weighted body to their existing heights. Recoloring, rifle IK, energy poses, capes/coat/sigils are game-specific adaptations.

## Source and publication separation

Public code checkout: `/workspace/sites/wizard-atelier`, branch `main`, remote `origin` is GitHub.
Private build checkout: `/workspace/private-builds/crossfire`, branch `site-licensed-assets`.

For future code changes:

1. Fetch GitHub, implement and test public code in the public checkout using the ignored runtime files locally. Verify `git ls-files dist/city-assets/licensed-characters` produces no output before committing or pushing public `main`.
2. Commit/push only public code to GitHub.
3. Merge the new public code commit into `site-licensed-assets` in the private checkout, retaining its tracked licensed runtime files. If assets change, copy the rebuilt runtime there and commit them only on that private branch. Do not push this branch to GitHub.
4. Run the asset/character checks against the private checkout. Package `.openai` and `dist` from its exact commit.
5. Push that private commit to the Sites source remote using a fresh Sites credential, then save/deploy that same SHA and archive using the confirmed owner-private operation. Never print/persist credential tokens.

If the private checkout is absent, create an isolated worktree/branch from public `main`, copy the locally generated runtime folder there, and force-add only the four runtime files listed above to the private branch. It is intentionally possible for the private Sites source SHA to differ from the public GitHub SHA. Public source clones require the licensed input package and conversion step before launching this character-enabled version.

A future switch to a public game audience needs review of asset distribution/licensing; do not expose the raw package as downloadable game content. Original Blender-generated character download links in the page refer to the earlier in-house assets, not the uploaded pack.

## Uploaded Solara female model (revision 31)

The user supplied `/workspace/.codex-attachments/6a26f405-8016-4fd6-92cd-f5ef93496467/f74ad436-98e4-4af7-95a7-1cbeae91f7a7/female.blend`. Preserve that original outside GitHub. It contains one mirrored female mesh, no armature/weights, and orphan animation actions; those actions are not treated as usable animations. Inspection/conversion uses Blender `--disable-autoexec` and does not execute embedded instructions.

`source/convert_solara_female.py` applies the existing mirror modifier, keeps all 574 evaluated source triangles, fits a 23-bone anatomical rig, generates Blender heat weights, normalizes four influences per vertex, and creates a rest action for the game's procedural surf/cast IK. It exports only the supplied geometry/rig, not geometry or animations from the Unity pack. Run:

```sh
blender --factory-startup --disable-autoexec -b /private/female.blend -t 2 --python source/convert_solara_female.py -- --output /workspace/private-assets/solara-female/runtime
```

Copy `solara-female.glb` and `solara-female.json` into the ignored runtime directory for local QA, and commit them only on `site-licensed-assets`. The runtime GLB is 88,636 bytes; 574 source triangles, 23 bones, no unweighted vertices. The private asset folder now has four tracked files. Other soldiers/heroes continue using the earlier Unity-pack humanoid. Solara's original hair/eye accessory GLB remains public original artwork and is fitted to the new head in runtime code.

## Uploaded Breaker SpiderBot (revision 263)

`LowPoly_SpiderBot_Rzenn.blend` is stored at `/workspace/private-assets/breaker-spider/LowPoly_SpiderBot_Rzenn.blend`, outside public GitHub. Conversion uses `source/convert_breaker_spider.py` with Blender `--factory-startup --disable-autoexec`, preserving the supplied rigid 14-bone rig and all 2,944 evaluated triangles. There are no source animation clips; the game animates the actual joint hierarchy procedurally.

The two runtime files `dist/city-assets/licensed-robots/breaker-spider.glb` and `breaker-spider.json` are ignored publicly. Copy them from `/workspace/private-assets/breaker-spider/runtime/` into the private build and force-add only there. The private build now contains these two robot files **in addition to** the four character runtime files above. Never publish the `.blend`, or push either private runtime folder to public GitHub. See `source/SPIDER_BRUISER.md` and run `node QA/spider-bruiser-test.mjs` against the private checkout before publication.

Revision 272: the separate Breaker enemy has been removed. The same private GLB is now the Bruiser model in Combat Testing and civilian-evacuation waves. Runtime filenames retain their original conversion names for provenance; this does not register a Breaker enemy. The shared rig is in `dist/spider-robot-model.js` and Bruiser integration in `dist/spider-bruiser.js`.

## Uploaded Kage shuriken (revision 283)

Raw `Shuriken.blend` and `Shuriken.fbx` live in `/workspace/private-assets/kage-shuriken/`, outside public GitHub. Run Blender with `--factory-startup --disable-autoexec -b /private/Shuriken.blend --python source/convert_kage_shuriken.py -- /private/runtime`. Copy only `kage-shuriken.glb` and `kage-shuriken.json` into ignored `dist/city-assets/licensed-weapons/` for local QA and into the private build. Force-add those two files only on `site-licensed-assets`. The private runtime difference now comprises **eight** files: four character files, two robot files and these two weapon files. Never push the source files or generated weapon geometry to public GitHub. See `source/KAGE_SHURIKEN_MODEL.md` and run the uploaded-model asset/browser checks before publication.

## Uploaded Kage kunai (revision 284)

`kunai.zip` and its nested FBX/textures stay under `/workspace/private-assets/kage-kunai/`. `source/convert_kage_kunai.py` exports only `kage-kunai.glb` (with embedded textures) and `kage-kunai.json`; those two files belong in ignored `dist/city-assets/licensed-weapons/` locally and are force-added only to `site-licensed-assets`. The private runtime difference now has **ten** files: four character, two robot, and four weapon runtime files. Never push the archive, FBX, textures or GLB to public GitHub. See `source/KAGE_KUNAI_MODEL.md` for conversion and QA details.

## Uploaded axolotl A8-Lo-T (revision 309)

The supplied archive and source GLB/Blend stay in private storage at `/workspace/private-assets/axolotl/`. `source/convert_axolotl.py` imports the supplied GLB in Blender with auto-execution disabled, preserves all 3,480 triangles and original materials, separates mirrored parts, and builds rigid pivots for four legs, six gills, three tail links, head and jaw. No source animation clips or skin rig were present. The runtime animates these actual uploaded parts; the legacy procedural body is removed when the asset loads. Glass uses an inexpensive transparent standard material at runtime.

Copy only `/workspace/private-assets/axolotl/runtime/axolotl.glb` into `dist/city-assets/licensed-characters/axolotl.glb` in the private build. This increases the private/public runtime difference to eleven files. The archive, Blend, source GLB and derived GLB must not enter public GitHub. `QA/axolotl-model-test.mjs` needs this private runtime file and verifies geometry, scale, articulated mesh movement, mouth alignment and ice-slide movement at 30/60/120Hz. Existing breath/chill/cover/reset tests remain in `QA/axolotl-test.mjs`. Browser visual QA and physical phone performance were not measured for this change.

## Uploaded Shogun Ronin trial (revision 310)

`SHOGUN_asset.zip` and the source Blend/FBX remain in `/workspace/private-assets/shogun/`. The private runtime asset is `dist/city-assets/licensed-robots/ronin-shogun.glb`; public code contains the adapter, converter and tests only. Private/public runtime difference is now twelve files. Never push the source or generated model to public GitHub.

Regenerate by running `node source/export_ronin_bind.mjs /private/ronin-bind.json`, then `blender --factory-startup --disable-autoexec -b /private/SHOGUN_Lowpoly.blend --python source/convert_shogun.py -- /private/ronin-bind.json /private/runtime/shogun.glb`. Only the GLB is copied into the private deployment; the converter's intermediate Blend stays in private storage. Copy the same GLB into the public checkout's ignored runtime directory for `node QA/ronin-shogun-test.mjs`. See `source/ASTRA_RONIN.md` for model switching and rig-fit limits.

## Uploaded city test models (revision 311)

The five uploaded building/advertising FBXs remain under
`/workspace/private-assets/city-test/`. `source/convert_city_test.py` generates
only `city-test.glb` and `city-test.json` for deployment. These belong in ignored
`dist/city-assets/licensed-city/` locally and are force-added only to the private
`site-licensed-assets` branch. The private/public runtime difference is now
fourteen files. Never push the FBXs, generated meshes or any later supplied
city texture atlases to public GitHub. See `ASSET_CITY_TEST.md` for source scale,
temporary materials, destructible sections and testing.

Revision 313 adds the Buildings_002 and Props textures from Max Parata’s
FreeSample.zip. The four optimized WebP files belong alongside the city GLB
on the private build branch. Regenerate them using the instructions in
ASSET_CITY_TEST.md. Keep the source ZIP and original PNGs in private storage.

## Armored Kage (revision 364)

The reference FBX stays outside the public checkout. Run Blender with
`--factory-startup --disable-autoexec -b --python source/rig_kage_armor.py -- /private/kage_reference.fbx /private/humanoid.glb /private/kage-armored.glb`.
The output embeds the licensed humanoid animation data. Place it in
`dist/city-assets/licensed-characters/kage-armored.glb` for local testing
and force-add it only on `site-licensed-assets`. Run
`node QA/kage-armor-test.mjs` with both runtime models available.
Use `?kage=armored` to preview the refitted armor, or `?kage=classic` to select the original model.

## Armored Volt Rush (revision 330)

Generate the model from the shared humanoid rig with
`blender -b --python-exit-code 1 --python source/build_volt_armor.py -- /private/humanoid.glb /private/volt-armored.glb`.
The model contains 2,276 triangles, the original 53 joints, and the 17 licensed animation clips.
Place the GLB in `dist/city-assets/licensed-characters/volt-armored.glb` for QA
and force-add it only on `site-licensed-assets`. Run
`node QA/volt-armor-test.mjs` to check the rig, clips, and lightning attachment points.

## Frog Ninja Kage (revision 356)

Generate the original bind mesh with the Armored Kage Blender command above,
using `/private/kage-frog-base.glb --frog-base` as its output and final flag.
Then use Python and NumPy to build Frog Ninja with
`python source/build_kage_frog.py /private/kage-frog-base.glb /private/kage-frog.glb`.
Place the GLB alongside the armored model under `dist/city-assets/licensed-characters/`.
Keep the generated mesh and its embedded animation data on the private build branch.
Run `node QA/kage-armor-test.mjs --frog` to exercise the model with the Kage controller.
The model picker supports Frog Ninja, Armored, and Classic, with `?kage=frog`
as a direct override.

## Armored Violet Defender

Build the reference-inspired mesh from the same private humanoid rig used by
Volt Rush. From the repository root, run:

```bash
blender -b --python-exit-code 1 --python-expr "import sys; sys.path.insert(0, 'source'); import runpy; runpy.run_path('source/build_violet_armor.py', run_name='__main__')" -- /private/humanoid.glb /private/violet-armored.glb
```

Place `violet-armored.glb` in the ignored `dist/city-assets/licensed-characters/`
directory and force-add it only on `site-licensed-assets`. It contains the
licensed humanoid skin and animation clips. Run `node QA/violet-armor-test.mjs`
with both private assets present to validate the skin, clips and orb attachments.

## Armored Rift Warden

Build the reference armor with
`blender -b --python-exit-code 1 --python source/build_rift_armor.py -- /private/humanoid.glb /private/rift-armored.glb`.
The output retains the licensed rig and original clips. Keep the generated
GLB under `dist/city-assets/licensed-characters/` in the private build only.

Both Kage armor variants now include flexible hip, knee, and ankle seals from
`source/rig_kage_armor.py`. Rebuild the regular and frog-base files with that
script, then regenerate `kage-frog.glb` with `source/build_kage_frog.py`.

## Luxmancer

Generate Dawnlight with `blender -b --python-exit-code 1 --python source/build_luxmancer.py -- /private/humanoid.glb /private/luxmancer.glb`. The game loads `dist/city-assets/licensed-characters/luxmancer.glb` from the private build. The model uses the shared skeleton and animation clips. Keep the white mask material named `pearl` and the three charge-responsive finishes named `gold`, `gold edge` and `sun`. The controller varies their emission per actor. Ship the rebuilt GLB alongside the updated controller in the private build. Validate with `node QA/luxmancer-test.mjs` and `node QA/armor-mesh-test.mjs`.

## Uploaded quadruped robot: Skitter

**Retired (revision 493).** The Skitter now uses an original procedural robo-spider (`dist/skitter-model.js`), so the game no longer loads `niko-quadbot.glb` and `QA/skitter-test.mjs` needs no private file. The notes below remain for the archived private conversion; the ignore rule is unchanged.

- **Source:** the user supplied `low_poly_robot_3d_model_by_niko.blend` and `.fbx`. They were kept in private storage outside the repository (in this environment, `/home/user/private-assets/niko-quadbot/`). The originals also remain in the user's upload store.
- **Contents:** ten meshes skinned to a 54-bone armature, 48,866 triangles, no materials, and two empty actions.
- **Converter:** `source/convert_niko_quadbot.py` decimates each part with weight-preserving collapse (3,710 triangles at the default ratio 0.06), names the parts, normalises the leg span to 1 and exports a skinned GLB without animation, plus a manifest. Run it with auto-execution disabled:

```sh
blender --factory-startup --disable-autoexec -b /private/low_poly_robot_by_niko.blend --python source/convert_niko_quadbot.py -- /private/runtime --ratio 0.06
```

- **Runtime files:** copy `niko-quadbot.glb` and `niko-quadbot.json` into the ignored `dist/city-assets/licensed-robots/` for local QA, and force-add them only on `site-licensed-assets`. This adds two files to the private/public runtime difference. Never push the source files or the generated GLB to public GitHub.
- **Tests:** none need this file any more. See `source/SKITTER.md`.

## Digital Shuriken blade (CC BY 4.0)
`dist/city-assets/licensed-weapons/digital-shuriken.json` is geometry baked from Abdulowski's CC BY 'Shuriken' by `source/bake_digital_shuriken.py`. It lives in the ignored `licensed-weapons/` directory (not pushed to public GitHub) and is published with the private Sites build; without it the game falls back to the code-drawn star. Keep the attribution in `source/DIGITAL_SHURIKEN_MODEL.md`.

## Mochi Pink textured model

The user supplied a static, textured T-pose GLB of Mochi Pink (a 39k-vertex mesh with three textures). It is skinned onto
the licensed humanoid rig like Kage's textured model, using the `mochi` landmark config in `source/build_textured_rig.py`:
`python source/build_textured_rig.py --rig humanoid.glb --model mochi.glb --out mochi-model.glb --config mochi`
(bpy 4.2 or 5.x; the 5.1 module also works). The output (16k triangles, 17 clips, ~2.9 MB) embeds the licensed
animation data, so it stays in the ignored `dist/city-assets/licensed-characters/` directory and ships only with the
private Site build. `dist/battle.js` loads it for Mochi and falls back to the colored humanoid body when it is missing.

## Mission 3 Lava Spawn

The user-supplied `lavamonster.glb` is a static, textured 32,444-vertex mesh with no skin or animation clips. Keep it
at `dist/city-assets/licensed-robots/lava-monster.glb` in the ignored private runtime directory; never commit or push
the GLB to public GitHub. `dist/mission3-volcano.js` builds normalized vertex weights and a 27-joint procedural rig
when the asset loads, then animates its idle, stalking, hit, and fireball-throw poses. Fireballs launch from weighted
hand attachments. Public checkouts continue to use the glowing-orb fallback.

Run `node QA/mission3-lava-spawn-test.mjs` to check rig behavior. When the private GLB is present, the same test also
checks deformation of its real weighted vertices and both hand attachments.

### Rolling magma-ball material

The user supplied `Magma+Material.zip`, containing `Magma Material.blend`. Keep the source package outside the public
repository. Bake its procedural emission and bump into a private sphere GLB with Blender 5.3:

```sh
blender --background --python source/build_magma_material.py -- --blend "/private/Magma Material.blend" \
  --out dist/city-assets/licensed-robots/magma-ball-material.glb
```

The generated GLB embeds its emissive and tangent-normal maps in the ignored `dist/city-assets/licensed-robots/`
directory. `dist/mission3-volcano.js` uses it for the Lava Spawn's rolling magma balls; public checkouts retain the
existing fallback. Never commit or push the source blend or generated GLB to public GitHub. Run
`node QA/mission3-lava-spawn-test.mjs` to validate the private baked material alongside the rolling-ball behavior.

## Vampire Flyer textured model

The user supplied a static, textured, hooded and caped GLB (33k vertices, three textures, Z-up node rotation) for the
Digital Vampire Flyer. It is skinned onto the licensed humanoid rig with the `vampire` landmark config:
`python source/build_textured_rig.py --rig humanoid.glb --model vampire.glb --out vampire-model.glb --config vampire`.
The output (16k triangles, 17 clips, ~2.7 MB) stays in the ignored `dist/city-assets/licensed-characters/` directory.
`dist/battle.js` loads it for the practice-arena Vampire Flyer and falls back to the primitive placeholder when missing.

The Vampire Flyer's body model was replaced by a second user-supplied armoured model (same `vampire` config, re-tuned landmarks).
Its bat form is a separate static mesh, shrunk for the web with `python source/optimize_static_model.py bat.glb vampire-bat.glb`
(32k vertices, textures downscaled to JPEG, ~1.5 MB) and loaded from `dist/city-assets/licensed-characters/vampire-bat.glb`.
`VAMPIRE.transform.batYaw` turns it if it flies backwards. Both files stay private and git-ignored.
The bat is now animated: the user's static bat is skinned to a small wing rig (Body, WingL/R, TipL/R) and a looping `Fly` clip
whose wing angles are sampled from the flap of the user-supplied rigged bat (`bat.fbx`). Rebuild with
`python source/build_animated_bat.py out.glb 1` (needs Blender's `bpy`, the FBX and the optimised static bat at `/tmp/vb/`).
`VampireFlyer` plays it with an AnimationMixer (faster when boosting, slow in a dive/glide). The output stays private.

## Desktop armor and animated bat rebuild

Rebuild Volt, Violet, Rift and Lux together from the original licensed humanoid GLB. Their builders share the indexed armor exporter in `build_volt_armor.py`. Keep the outputs in the ignored character directory. Check them with `node QA/armor-mesh-test.mjs` before running the mission checks in `QA/graphics-and-motion.md`.

When the separate static bat is unavailable, use the animated FBX and its matching texture directly. The converter retains the FBX wing rig and fits its orientation to the existing flight controller.

```sh
blender --factory-startup --disable-autoexec -b --python-exit-code 1 \
  --python source/build_flight_bat.py -- /private/bat.fbx \
  /private/textures/vleermuisTexture.jpeg \
  dist/city-assets/licensed-characters/vampire-bat.glb
```

### Cyber Painter (internal hero ID `ferro`)

Keep the original `paintermodel.glb` outside the repository. From the repository root,
run `python3 source/build_painter.py /path/to/paintermodel.glb` with NumPy and Pillow
installed. The script checks the original file against the landmark-specific checksum,
retains the mesh topology and UVs, adds a 15-joint skin, and compresses the textures.
Install the ignored output `dist/city-assets/licensed-characters/painter.glb` in
the private runtime for both the desktop game and `rail.html`. The brush, split
coat, animations and ink effects are added at runtime. Keep both GLBs private.

With the private assets installed and dist served on localhost port 8766,
run `node QA/ferro-browser.cjs` for practice and Mission 1 coverage.
