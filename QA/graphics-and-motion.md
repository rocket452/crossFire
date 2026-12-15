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

## Desktop checks with private assets

Use the private models rebuilt with the scripts in `source/` and the converted city. Keep screenshots outside the public checkout.

```sh
node QA/armor-mesh-test.mjs
node QA/enemy-damage-flash-test.mjs
node QA/device-fps-test.mjs
node QA/licensed-missions.cjs
```

The mission check uses Chromium with SwiftShader in a 1920 × 1080 viewport. The game's resolution scaling remains active. Each mission loads via the restart path, expands the viewport, checks the WebGL canvas independently of the HUD and exercises the mission controller through victory. It accelerates timers and simulates enemy defeats. Pass mission numbers as arguments for a subset. Set `MISSION_SHOTS` to a private directory for screenshots.

The armor comparison used one running instance each of Volt, Violet, Rift and Lux in a single render pass. Both builds used the same licensed base rig. The baseline used the armor builders and runtime from `f01596d3`.

| Four heroes in one frame | Baseline | Updated |
| --- | ---: | ---: |
| Skeleton updates | 50 | 4 |
| Stored vertices | 27,846 | 23,651 |
| Triangles | 9,282 | 10,358 |
| Draw calls | 50 | 50 |

The extra triangles add shoulder and forearm details and character emblems. Indexing reuses vertices with matching normals and skin weights. Each actor retains its own pose and all 17 clips. In the separate 48-panel hit test, two shared materials required 2 temporary copies instead of 72. Each target retains independent flash timing.

### Measure on a desktop GPU

Open the private build with `?fpsTest=1`, enter fullscreen and play a mission. The overlay warms up for five seconds and samples 30 seconds of active play. It shows average FPS, 95th and 99th percentile frame times in milliseconds, final canvas size and the range of render pixel ratios. Paused and hidden intervals are excluded. The sample stays in the browser. Reload for a new run.

Compare the same hero, mission, camera path, quality preset and window size. Check the pixel ratio range alongside frame times because automatic scaling can trade resolution for speed. Software WebGL checks establish rendering work and mission flow only.

## Optional tests

All existing trade-off switches retain their defaults. Compare the same camera and mission with each setting individually, including a crowded wave and a building collapse. Record frame time, slowest frames and any changes in attack readability.

1. Try **Lighter bloom** first on GPU-limited devices. Halving the glow resolution softens bright edges. Low quality loses bloom completely.
2. Try **Trim shadows** in crowded streets. Small and distant parts lose their shadows.
3. Try **Less debris** if destruction stalls frames. Rubble settles sooner and collisions become less detailed.
4. **Distant unit LOD** also reduces AI frequency and can affect reaction timing. A future animation-only variant would protect AI cadence while accepting less fluid motion in the distance.
