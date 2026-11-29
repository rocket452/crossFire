# Skitter: wall-climbing melee hunter

A fast eight-legged robo-spider. It is available in Combat Testing as **1 Skitter** and **3 Skitters** (`?scene=city-test&enemy=skitter-1|skitter-3`). The model is original and built in code (`dist/skitter-model.js`), so it needs no asset. The earlier private quadruped model is retired; see `source/PRIVATE_ASSETS.md`.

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
- **Damage and death:** head (turret) hits take 1.5×. It has 280 HP. On death it drops from a wall, its legs curl up over the body like a dead spider, the game's robot explosion plays, and it sinks out of sight after about 3.5 s.

Building data comes from `climbableBuildingBoxes()` in `battle.js`. It uses the axis-aligned bounds of each building's intact destructible sections and the top of the highest intact roof slab, cached for one second, so climbing follows damaged and destroyed buildings. Buildings are treated as rectangular footprints, so irregular or rotated shapes are approximated by their bounding boxes.

## Rig and look (`dist/skitter-model.js`) — revision 493

An original low-poly mech spider in a Star Fox / Mega Man style, built from faceted primitives with flat shading:
- **Cephalothorax:** an octagonal black hull with a lip and belly plate, a hazard-yellow carapace and a magenta spine strip.
- **Head:** a Met-style yellow helmet over a black dome, with two big hexagonal red eyes, four small eyes, a jaw and two fangs. It is the turret and tracks the target; head hits take 1.5×.
- **Abdomen:** a black shell under three overlapping yellow armour segments, with magenta neon seams, a magenta hourglass on top, a cyan-lit spinneret and a hazard-striped collar.
- **Legs:** eight legs. Each has a chrome hip, a femur with a yellow armour plate, a chrome knee with a yellow spike, an armoured shin, and twin claw blades whose tips glow hot magenta and flare on strikes and pounces.
- **Underglow:** a magenta pool that follows the surface it stands on, including walls.

**Rig.** There are 45 bones: body, head, two fangs, abdomen, and per leg a hip, knee, ankle and two claw blades. Every vertex follows one bone, and there is one skinned mesh per material. That makes 2,364 triangles in 7 draw calls plus the underglow. The geometry is built once and shared; materials are per Skitter, so elite tints stay per actor.

**Animation** is unchanged and procedural, driven by `skitter.js`:
- **Leg slots:** the trot drives four leg slots, its diagonal pairs (front and back on each side). Each slot moves two legs: the slot's planted foot anchors both feet, so they plant and swing together without sliding.
- **IK:** each leg solves its own two-bone IK with the knee arched up away from the surface, so the knees rise well above the body.
- **Tarsus:** it keeps its stance relative to the body.
- **Strike:** it rears the front slot. The first leg follows the lift fully; the second follows only 30% of the height above swing height, so the front legs rear while the second pair stays near the ground. Claw blades splay open and snap shut, and the fangs open and bite with them.
- **Abdomen:** it cocks up when crouching to pounce and droops in death.
- **Death curl:** the legs fold in and up over the body, and the tarsi fold under.

**Hit boxes** come from the model (`model.hit`). A hull box covers the cephalothorax and abdomen (half extents 0.9 × 0.66 × 1.66 m), and a head box sits on the head.

## Tests

`node QA/skitter-test.mjs` needs no asset. It covers:
- rig and budget: four slots of two legs, the triangle and draw-call budget, feet on the ground, arched knees, slot order and rigid skin weights;
- posing: the front slot rears leg I above leg II, blades splay, and the death curl folds the legs over the body;
- the street strike;
- rooftop climb, mantle and strike, then leaping after a hero who leaves, at 30/60/120 Hz;
- climbing over a building;
- the telegraphed pounce;
- holding on a wall when stunned;
- falling when the roof disappears;
- death on a wall (drop, fade) and reset;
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
