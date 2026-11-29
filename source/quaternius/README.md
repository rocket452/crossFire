# Quaternius assets

## DREADNOUGHT hull: `dist/city-assets/quaternius/imperial-dreadnought.glb`

- **Source:** the "Imperial" capital ship from Quaternius' [Ultimate Spaceships pack](https://quaternius.com/packs/ultimatespaceships.html) (May 2021). The pack is the Google Drive folder linked from that page.
  - glTF: `Imperial/glTF/Imperial.gltf` (SHA-256 `389012d28270b859adb48ce12d1307af536f395ed734aafcb30f59ec8a9bb2e3`), 2,642 triangles, one embedded orange atlas.
  - Texture: `Imperial/Textures/Imperial_Purple.png`, 2048², SHA-256 `6341492bde925bf9bb12c8cdd7ae47018a4ac523f62c2bf8e70b5ef22f662724`.
- **Licence:** CC0 1.0 Universal (public domain dedication). The pack's `License.txt` is copied to `dist/city-assets/quaternius/LICENSE.txt`. These files can live in the public repository.
- **Why this ship:** it is the pack's capital ship: an 18.5 m slab carrier with a dome amidships and four engine pods. The game scales it ×3.2 to a 59 m battleship.
- **Conversion:** `build_dreadnought.py` (headless Blender 4.0):
  - imports the glTF;
  - swaps in the purple atlas, resized to 1024²;
  - exports one GLB with a JPEG texture.
  - Result: 276,612 B, SHA-256 `5e2a40ccf420cef31b9cb79e4188032a894c7490f679087c611bed76b44b5d6d`.
  - Geometry, UVs and normals are untouched.

The cyberpunk look and all the working hardware are added at load by `dist/dreadnought-model.js` (see `source/DREADNOUGHT.md`).
