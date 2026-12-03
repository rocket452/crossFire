# Universal Animation Library (UAL1) — Astra Ronin walk

`dist/astra-ronin-ual1-walk.js` is generated from the `Walk_Loop` clip of Quaternius' Universal Animation Library,
Standard pack (CC0 1.0, see `LICENSE.txt`). The source GLB is not committed; to rebuild:

    node source/ual1/bake_ronin_walk.mjs path/to/UAL1_Standard.glb > dist/astra-ronin-ual1-walk.js

The upper body is retargeted like the UAL2 sword clips (`source/ual2`). The legs keep the Ronin's planted-feet IK and
take the clip's gait: stance fraction, stride, foot height and fore-aft paths, and heel-strike / toe-roll pitch.
