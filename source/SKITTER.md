# Skitter: wall-climbing melee hunter

A fast four-legged robo-crawler. It is available in Combat Testing as **1 Skitter** and **3 Skitters** (`?scene=city-test&enemy=skitter-1|skitter-3`). It also hunts the player in City Liberation from 20 s into Stage 1, with perfect awareness of them; see `source/CITY_LIBERATION.md`. The model is original and built in code (`dist/skitter-model.js`), so it needs no asset. The earlier private quadruped model is retired; see `source/PRIVATE_ASSETS.md`.

## Behaviour (`dist/skitter.js`, tuning in `dist/skitter-config.js`)

It always stands on a surface: the street, a building wall or a roof. Its root frame aligns to that surface (up = surface normal), and the legs plant on it.

- **Hunt:** it tracks the nearest hero within 95 m, through walls. It keeps its target for a second through dash phasing.
- **Chase:** it runs at 9.5 m/s (8.5 on roofs) and stops at claw range. Three Skitters keep 3.4 m apart.
- **Claw strike:** within 3.3 m. A 0.4 s windup rears up with the front claws raised and open. A 0.14 s strike slams them forward with a lunge and a slash crescent: 16 damage plus knockback in a 3.9 m frontal cone. It then recovers.
- **Pounce:** from 6.5–13 m, every 3.4 s. A 0.55 s crouch shows a filling ground ring at the predicted landing point; it leads moving heroes. The leap deals 22 damage with knockback within 2.3 m of the landing.
- **Rooftop heroes:** a hero standing on a roof (feet 2.6 m or more above the street, inside a building's footprint and within 2.2 m of its roof height) is reached by running to the nearest wall face. The Skitter latches on belly-first, climbs at 7 m/s and drifts sideways toward the hero, then mantles over the edge in 0.38 s and fights on the roof.
- **Buildings in the way:** a building between it and a hero on the street is climbed over, crossed, and left by leaping down the far side.
- **Leaving a roof:** if the hero leaves the roof, the Skitter runs to the nearest edge and leaps after them. It lands near them on the street, or on their roof if that is within 30 m.
- **Falling:** if the roof or wall under it is destroyed, it falls to the street.
- **Stun:** it holds in place, still clinging if it is on a wall, then resumes.
- **Damage and health:** head (turret) hits take 1.5×. It has 280 HP.
- **Death (revision 520, `SKITTER.death`):**
  1. The game's robot explosion plays. The Skitter hops (or drops off its wall or roof) and rolls over onto its back
     in 0.5 s, then rocks to rest.
  2. Its legs stick up off its belly and spasm in random kicks for about 3 s. The kicks weaken and stop, and the legs
     curl in.
  3. From 1.1 s, smoke rises from the wreck (two emitters on the shared wreck-smoke pool).
  4. The corpse lies until 6.5 s, then sinks away over 1.4 s, and its smoke stops.
  5. A reset clears the smoke at once.

Building data comes from `climbableBuildingBoxes()` in `battle.js`. It uses the axis-aligned bounds of each building's intact destructible sections and the top of the highest intact roof slab, cached for one second, so climbing follows damaged and destroyed buildings. Buildings are treated as rectangular footprints, so irregular or rotated shapes are approximated by their bounding boxes.

## Rig and look (`dist/skitter-model.js`) — revision 496

A simple, blocky robo-crawler in the Bruiser's visual family, built from chamfered blocks and tapered square struts. It replaces revision 493's eight-legged Star Fox / Mega Man spider.

**Shared with the Bruiser:**
- matte, flat-shaded chamfered blocks in its slate violet (`#42426a`);
- navy-black joints and recesses (`#0b0b1e`);
- one bright sensor.

**Its own:**
- **Silhouette:** a low, wide hull with a boxy abdomen tilted up behind it.
- **Legs:** four tall, arched spider legs on dark hip and knee blocks with lighter caps, and slate shin guards.
- **Feet:** twin pincer blades whose tips glow magenta and flare on strikes and pounces.
- **Sensor:** a narrow magenta slit eye on a block head, instead of the Bruiser's big square eye. It also has swept feelers and two small fangs.
- **Accents:** a magenta spine light on the hull and abdomen, and lighter top plates.
- **Underglow:** a magenta pool that follows the surface it stands on, including walls.

**Rig:**
- **Bones:** 25. These are the body, head, two fangs, the abdomen, and per leg a hip, knee, ankle and two blades.
- **Skinning:** every vertex follows one bone, with one skinned mesh per material. That gives 1,304 triangles in 4 draw calls plus the underglow.
- **Sharing:** the geometry is built once and shared. Materials are per Skitter, so elite tints stay per actor.

**Animation** is unchanged and procedural, driven by `skitter.js`:
- **Gait:** the trot drives four leg slots (its diagonal pairs), one leg each.
- **IK:** each leg solves two-bone IK with the knee arched up away from the surface.
- **Strike:** it rears the front legs. The pincers splay open and snap shut, and the fangs open and bite with them.
- **Abdomen:** it cocks up when crouching to pounce and droops in death.
- **Death pose:** on its back, legs drawn up off the belly; claws flutter with the spasms.

**Hit boxes** come from the model (`model.hit`). A hull box covers the hull and abdomen (half extents 0.88 × 0.6 × 1.52 m), and a head box sits on the head.

## Tests

`node QA/skitter-test.mjs` needs no asset. It covers:
- rig and budget: four legs with twin blades, the triangle and draw-call budget, feet on the ground, arched knees, slot order and rigid skin weights;
- posing: the front leg rears, blades splay, and the death curl folds the legs over the body;
- the street strike;
- rooftop climb, mantle and strike, then leaping after a hero who leaves, at 30/60/120 Hz;
- climbing over a building;
- the telegraphed pounce;
- holding on a wall when stunned;
- falling when the roof disappears;
- death on the street (hop, flip onto its back, legs above the belly, twitching that stops, smoke from the wreck, sinking, smoke removed on reset) and on a wall (drop, land, sink) and reset;
- pack spacing and head-shot damage.

Visual QA used the real Combat Testing city: a three-Skitter pack chasing, scaling a 40 m tower to a rooftop hero, and attacking on the roof. Phone performance has not been measured.

## Trot — revision 478

The feet used to re-step whenever they trailed 0.73 m behind, with 0.09–0.2 s swings. That meant 20 steps a second at the 9.5 m/s chase speed (10 at 3 m/s), with a body bob unrelated to the steps. `SKITTER.gait` now drives a phase-based diagonal trot:
- **Stride:** 1 m + 0.3 m per m/s, up to 3.4 m, with a 0.32–0.9 s cycle.
- **Stance:** each diagonal pair is planted for 60% of the cycle at a walk and 50% from 8 m/s. One pair is always down.
- **Placement and lift:** feet land ahead by half the stance travel and stay fixed while planted, on the ground, walls and roofs. Swing lift scales with speed.
- **Body:** the bob and roll follow the step phase.

Strikes, pounces, leaps, mantles, wall stuns and the death curl keep their own foot handling. Measured: 11 steps/s at 9.5 m/s (was 20) and 6 at 3 m/s (was 10), never more than two feet in the air, maximum foot lag 0.98 m.

## Spider legs — revision 490 (superseded)

Revision 490 reshaped the private quadruped's legs; revision 493 replaced that model with the procedural robo-spider above.

## Longer, faster leaps — revision 503

The Skitter's leaps and pounces now reach twice as far, twice as fast (`SKITTER.leap`, `SKITTER.pounce`).

| Setting | Before | Now |
| --- | --- | --- |
| Leap speed (off roof edges, over gaps, onto the hero's roof) | 17 m/s | 34 m/s |
| Leap reach | 30 m | 60 m |
| Pounce speed | 18 m/s | 36 m/s |
| Pounce reach | 13 m | 26 m |
| Shortest flight (`leap.minTime`) | 0.45 s | 0.225 s |

- **Unchanged:** the pounce still starts from 6.5 m out, and flights are still capped at 1.35 s, so the new 60 m leaps still read as leaps.
- **Verification:** `QA/skitter-test.mjs` now pounces on a hero 20 m away (flight 20 m at 36 m/s) and leaps 44 m off a roof after a hero 46 m away (about 36 m/s).
