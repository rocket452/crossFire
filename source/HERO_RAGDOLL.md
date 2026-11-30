# Hero ragdoll knockdown — revision 508

An experiment: powerful attacks take control away from the hero and fling the body as a ragdoll. The first attack to use it is the **Astra Ronin's sword**: the diagonal sweep, the overhead and the dash slash.

## How it plays

1. **Hit:** the Ronin's strike calls `hero.knockdown(velocity)` with a launch away from him and upward. Damage is applied as before. Launch speeds are in `RONIN.knockdown`. Since revision 510 they are doubled: sweep 40 m/s with 20 m/s lift, overhead 26/30, dash slash 48/18.
2. **Tumble:** the hero's abilities stop and input is ignored. The body really flies, cartwheeling head over heels before it hits the street, slides and stops:
   - sweep: about 50–55 m far and 7–8 m high;
   - overhead: about 45 m far and 15 m high;
   - dash slash: about 60 m far and 7 m high.
3. **Rest:** the body lies still for 0.3 s.
4. **Get up:** the rig blends into its own **GetUp** clip, which opens lying on the back. A body that landed face down rolls over during a longer blend. The clip plays at 2.4×.
5. **Control returns:** after about 3.5–4 s in all. A 0.8 s grace period follows.
6. **Immunity (revision 516):** after a knockdown the hero can't be knocked down again for 10 s (`HERO_RAGDOLL.immunity`), counted from the hit. That covers the tumble and get-up and about 6 s after. Sword hits in that window still do their damage, but no ragdoll or shove. The hero's `knockdown()` answers `'immune'`, and the Ronin doesn't count it as a knockdown. Resetting the hero (`cancel()`) clears it.

The camera keeps following: the hero root rides under the body.

## Which heroes

- **Volt, Kage and Luxmancer** (as the player) all get the ragdoll. CPU Volt and Kage do too.
- **Heroes without the rig** (or a build without the private character runtime) get a hard shove instead. Their motion's `applyKnockback` receives 60% of the launch.
- **Heroes that are immune at that moment** (Volt or Kage mid-dash) are left alone.

## The simulation (`dist/hero-ragdoll.js`)

- **Point masses:** a verlet ragdoll with point masses at the Explosive rig's main joints:
  - pelvis, chest and neck;
  - the shoulders and hips;
  - head, plus a virtual crown point;
  - elbows, hands, knees, feet and toes.
- **Constraints:**
  - every bone keeps its length;
  - the torso is braced into a rigid block;
  - minimum spans stop the elbows and knees folding flat.
- **Integration:** 120 Hz substeps with 8 constraint passes, gravity of 30 m/s² and light air drag.
- **Contact:**
  - **Ground:** inelastic, with sliding friction.
  - **Roofs:** a downward trace under the pelvis makes a roof the floor until the body slides off its edge.
  - **Walls:** the pelvis path is traced against building sections; the body stops at the wall and bounces back.
  - **Playfield edge:** the body bounces off the map's movement bounds like a wall, so a long throw can't leave the playable area.
  - The game sets `HeroRagdoll.world = {ground, trace, bounds}` in `battle.js`: terrain height, `traceImpact` against the arena sections, and the heroes' movement bounds.
- **Ending the tumble:** it ends only once the body is down. `maxTumble` (3 s) ends a tumble that keeps jittering on the ground. `maxAirborne` (8 s) is a failsafe. A long fall therefore never starts the get-up in mid-air.
- **Posing the skinned mesh:** the weighted mesh is posed from the points.
  - The pelvis takes the torso block's rotation; the spine keeps its bend from the moment of the hit.
  - Each limb bone, and the head, is aimed at its child point.
  - So the real body tumbles, not a proxy.

## Hero hooks

Each hero has a `ragdoll` (`HeroRagdoll`) and a `knockdown(velocity)` method.

- While the ragdoll is active, the hero's `update` only steps the hurt flash and the ragdoll, then returns early. Kage also keeps his projectiles and effects running; Luxmancer keeps her camera framing and shots.
- Motion state is parked under the body. When the hero is back up, it is handed back on the ground.
  - **Volt:** `RunnerMotion`.
  - **Kage:** `NinjaMotion.body`. His somersault pivot and visual tilt are reset.
  - **Luxmancer:** the `RiftPlayer` vertical speed and grounded flag. Her casts and Solar Disc stop.

## Tests

- `node QA/hero-ragdoll-test.mjs` (needs the private character runtime) checks, on the real Volt rig:
  - the launch: a high, far, head-over-heels tumble;
  - the body: bone lengths kept within 6%, no joint under the ground, a finite rig;
  - the sequence: tumble, rest, get up, then standing where the body landed, in about 3 s;
  - the Ronin's full-strength sweep, overhead and dash launches, which must clear 20–35 m and 4–12 m high;
  - the playfield-edge bounce, and a 60 m fall that lands before getting up;
  - contact: a wall stop with a bounce, a roof landing, and a fall off a roof edge to the street;
  - the grace period, and the 10 s immunity: refused throughout, allowed again after, restarted by a new knockdown, cleared by a reset;
  - the Ronin's sword launch, and the shove for heroes without a ragdoll.
- `node QA/hero-ragdoll-browser.cjs` (needs the private character runtime and a static server) checks, in Combat Testing for Volt, Kage and Luxmancer as the player:
  - a real Ronin strike knocks the hero down;
  - holding forward does not steer the body;
  - the phases run tumble, rest, get up, then up;
  - control returns afterwards;
  - a second sword hit right after getting up is refused while immune.
