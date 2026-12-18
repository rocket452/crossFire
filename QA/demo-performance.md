# Desktop demo performance checks

Run from the repository root with Chromium, Playwright Core, Node 24 and the private
runtime assets installed. Serve dist on 127.0.0.1 port 8781. Keep a separate
copy of the previous dist JavaScript and vendor directory outside the repository
for comparisons. The browser tests load private assets from the serving checkout.

- `node QA/demo-cpu.cjs` runs 100 warmup and 480 measured game ticks in each
  mission. It updates world transforms in place of the GPU render. Set
  `PROFILE=1` for V8 sampling. These short runs exclude normal browser frame
  scheduling and GPU work. They do not represent a full mission or hardware FPS.
- `MISSIONS=1234 node QA/demo-render.cjs` draws two frames per fixed view with
  software WebGL, including the shadow and bloom passes. The bunker is explicitly
  visible for the Mission 2 camera. The test uses an 880 × 540 desktop viewport
  and 480 × 300 renderer size to keep software rendering tractable.
- `node QA/demo-destruction.mjs` runs a seeded 4,800-section stress test for
  180 ticks with 32 impacts and one building crush. Run in a fresh process for
  each measurement to repeat the same Cannon IDs. Compare the digest of the
  detached sections' positions, rotations and states across all ticks.
- Set `BASELINE_DIR=/path/to/earlier/dist` on any of these commands to measure
  the earlier version. `BASELINE_DIR=/path/to/earlier/dist node QA/demo-parity.mjs`
  compares ship navigation and animated fire, smoke and ember transforms.
- `node QA/static-render-test.mjs` checks scene updates, shadow culling reuse,
  movement, hidden roots and debris invalidation.

## Second pass

The baseline includes the earlier collision, Dreadnought and volcano changes.
These comparisons isolate the subsequent scene, batching, shadow, shader and
physics changes. The two camera views are workload samples.

| Counter | Mission 2 bunker | Mission 3 city |
| --- | ---: | ---: |
| Draw calls | 173 → 154 | 209 → 164 |
| Triangles | 160,344 → 160,344 | 238,410 → 238,410 |
| Object3D updateMatrix calls | 2,273 → 2,109 | 1,450 → 1,232 |
| Sun shadow matrix updates | 35 → 2 | 35 → 2 |
| Programs added after warmup through frame two | 55 → 10 | 43 → 7 |

Shadow matrix updates count CPU frustum preparation and the renderer's own
update. Animated casters continue to render each frame. Program counts measure
shader variants, not shader compilation latency.

Three paired destruction runs had identical digests, 140 peak active pieces
and 188 total detachments. Median time across runs for all 180 ticks fell from
1,769.7 ms to 1,011.3 ms. Median of the three per-run 95th percentile tick
times fell from 21.26 ms to 10.42 ms. Full grid builds fell from 117 to 1.
The stress scene is synthetic. Measure real frame pacing on desktop GPUs
before making hardware or FPS claims.
