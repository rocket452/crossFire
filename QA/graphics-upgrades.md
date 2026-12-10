# Graphics upgrades (Options → Graphics upgrades)

Three switches in `dist/graphics-upgrades.js`, on by default, remembered in localStorage (`crossfire.graphics`), applied live.

| Switch | What it does | Cost |
|---|---|---|
| Antialiasing (4× MSAA) | The neon city draws through the glow (bloom) pass, which used to turn antialiasing off entirely. The scene target now carries 4× MSAA. | GPU fill and memory for one multisampled target. No extra draw calls. |
| Environment reflections | A prefiltered map of the mission sky (stars, moon, dusk gradient), a dark street below and soft sun/pink/cyan panels, baked once at load. Standard (metal/rough) materials reflect it at intensity 1.0; the hemisphere light is dimmed to 80% so overall brightness stays the same. | One-time bake; a few texture reads per lit pixel; +1 shader program. |
| Sharper shadows | 2048 shadow map over a 90 m half-size box instead of 1024 over 120 m: 8.8 cm per shadow texel instead of 23 cm (about 2.7× sharper). Shadows end sooner in the distance, where fog mostly hides them. | Larger shadow map; the smaller box covers fewer casters, so draw calls went down. |

Mission 1 check at 1280×720 (stand-in city, headless): switches on → 4× samples on the glow target, environment map present, 2048 shadow map, 90 m box; 493 draw calls on vs 590 off (fewer shadow casters). Headless rendering is software, so FPS isn't meaningful here.

Checks: `node QA/graphics-upgrades-test.mjs`; `node QA/mission-perf-profile.cjs --scenes mission-1 --gfx on|off --shots <dir>` for a browser pass.

Not done: the non-glow render path when the separate Bloom option is turned off in the neon city still has no antialiasing (the canvas is created without it while the glow pass is available).
