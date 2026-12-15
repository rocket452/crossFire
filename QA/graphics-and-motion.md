# Graphics and motion checks

## Reproduce

Use Node 24, Playwright and Chromium. Set `CHROMIUM_PATH` if Chromium is outside `/usr/bin/chromium`. Run from the repository root.

```sh
node QA/motion-budget-test.mjs
node QA/critical-hit-fx-test.mjs
node QA/graphics-profile.cjs dist /tmp/branch
node QA/arcade-audio-browser.cjs
node QA/pyroclast-meteor-sound-test.mjs --public
```

For the baseline, run the same profiler with the first argument pointing to the `dist` directory from `f441fb69` and a different screenshot prefix. The profiler runs locally with software WebGL. It writes direct and bloom screenshots when given a prefix.

## Isolated results

The following counts were stable across three runs at 800 × 450. Each draw count covers the whole isolated scene, including the idle effects kit in the smoke scene.

| Workload | Baseline | Branch |
| --- | ---: | ---: |
| 160 Dreadnought smoke puffs, draw calls | 161 | 2 |
| Same smoke, triangles | 320 | 320 |
| Ten simultaneous critical hits, draw calls | 206 | 27 |
| Same hits, triangles | 1,912 | 1,700 |
| Weighted soldier, draw calls | 3 | 3 |
| Weighted soldier, triangles | 3,250 | 3,250 |
| One right arm solve, local matrix updates | 124 | 34 |

The hand finished at the same coordinates. The animation test also checks a skinned vertex, stride continuity, interrupted blends, hand attachments, camera recovery at 20–120 Hz and infantry counts. The four particle batches submit 160 triangles for 80 particles and no draws after expiry. Each particle was previously a 20-triangle icosahedron. Transparent puffs now blend in batch order, which can change the look of overlapping smoke.

Full missions require the private asset build. These measurements cover rendering work in controlled scenes. Actual frame time, GPU fill cost, audio balance with the private recordings and sustained phone performance still need a device run.

## Optional tests

All existing trade-off switches retain their defaults. Compare the same camera and mission with each setting individually, including a crowded wave and a building collapse. Record frame time, slowest frames and any changes in attack readability.

1. Try **Lighter bloom** first on GPU-limited devices. Halving the glow resolution softens bright edges. Low quality loses bloom completely.
2. Try **Trim shadows** in crowded streets. Small and distant parts lose their shadows.
3. Try **Less debris** if destruction stalls frames. Rubble settles sooner and collisions become less detailed.
4. **Distant unit LOD** also reduces AI frequency and can affect reaction timing. A future animation-only variant would protect AI cadence while accepting less fluid motion in the distance.
