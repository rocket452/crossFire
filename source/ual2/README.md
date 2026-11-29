# Quaternius Universal Animation Library 2: Astra Ronin sword motion

- **Source:** the free **Standard** pack of Quaternius' [Universal Animation Library 2](https://quaternius.com/packs/universalanimationlibrary2.html).
  - It is offered as a free (pay-what-you-want) download at `quaternius.itch.io/universal-animation-library-2`.
  - File: `Universal Animation Library 2[Standard].zip`, 18,735,003 B, SHA-256 `4008ea208a604773a2b2177d965f0f5d3195498b5bf838c3f5785d68e95f2a68`.
  - The baker reads `Unreal-Godot/UAL2_Standard.glb` from it (SHA-256 `8cee20ab1bc55130092447e810e26df22dd2803eccc54f52137a7d54d7ab88a8`): 65 bones, 43 clips, root motion off.
- **Licence:** CC0 1.0 Universal (`LICENSE.txt` here is the pack's own). The zip and GLB are not stored in the repository; only the baked rotations are (`dist/astra-ronin-ual2.js`).
- **Clips used** (sword in the right hand): `Sword_Regular_A`, `Sword_Regular_B` and `Sword_Regular_Combo`, plus `Sword_Dash`'s trailing-blade crouch.

## Bake

```bash
node source/ual2/bake_ronin_swords.mjs path/to/UAL2_Standard.glb > dist/astra-ronin-ual2.js
```

- **Retarget:** world-space rotation deltas from the UAL2 T-pose, mirrored across x (UAL2's right hand is at −x; the Ronin's sword arm is at +x).
- **Rest alignment:** the arms are turned from the Ronin's arms-down rest to the T-pose by ±90° about z.
- **Output:** each node's local quaternion (pelvis, chest, neck, head, both arm chains) at 30 fps, sign-continuous, plus the pelvis offset.
- **Pelvis:** its height is clamped to the Ronin's own crouch range (−1.4 to 0 frame units); its sideways and fore-aft drift is damped to 35%.
- **Blade:** needs no channel. The UAL2 grip runs along the pinky-to-index knuckle line (+z in the T-pose; the baker checks this), which is the Ronin blade's axis.

The windows baked per attack are listed in `CHAINS` in the script. The runtime that plays them is `dist/astra-ronin-ual.js` (see `source/ASTRA_RONIN.md`).
