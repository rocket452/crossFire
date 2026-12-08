# Digital Shuriken blade model

Kage's Digital Shuriken (laser star) draws the geometry of **"Shuriken" by Abdulowski**
(https://sketchfab.com/3d-models/shuriken-2770585963944e08a5d37854b3e6719a), licensed **CC BY 4.0**
(https://creativecommons.org/licenses/by/4.0/). Credit must stay with the model.

Only the silhouette, centre hole, thickness and edge bevel are used. The source textures are dropped: the blade is drawn by the
game's own code shader (scrolling 0/1 columns, glitching cyan/crimson lips) and every effect (tears, chunks, falling data, wire
shards, enemy exposure) is unchanged.

- `source/bake_digital_shuriken.py <shuriken.glb> <out.json>` bakes positions, indices, an 8-point outline and the hole radius
  (normalised so the tips sit at radius 1, like the code star) into `dist/city-assets/licensed-weapons/digital-shuriken.json`
  (about 40 KB).
- That directory is git-ignored, so public checkouts fall back to the code-drawn four-arm star. Deploy the JSON with the private
  Sites build only (see `PRIVATE_ASSETS.md`).
- `CodeStar.useModel(json)` swaps the geometry and shader outline at runtime; invalid data is ignored.
- `node QA/laser-shuriken-test.mjs` checks it when the baked file is present.
