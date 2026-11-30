# TITAN-06 boss (Combat Testing and City Liberation mini-boss)

TITAN-06 is the FORGE super robot from [RamonLinares/atlas-09](https://github.com/RamonLinares/atlas-09): CC0 assets, MIT code, rendered here as the Star Fox build in `assets/robots/`. It is a 19 m boss in Combat Testing and one of City Liberation's three random mini-bosses.

- **Where to fight it:** Combat Testing's enemy dropdown, **TITAN-06 — super robot boss**, or `?scene=testing&enemy=titan-06`.
- **Clips:** every attack is one of the model's own baked clips.
- **Timing:** every hit lands in the event window the source viewer uses for that clip (`src/characters.js` and `src/motion-fx.js` upstream).

| File | What it holds |
| --- | --- |
| `dist/titan-config.js` | Tuning only |
| `dist/titan.js` | `TitanBoss`: clips, rig control, hit boxes, brain, attacks, weak points |
| `dist/titan-moves.js` | Walk, TurnL/TurnR and Taunt, authored in code on the rig |
| `dist/titan-cyber.js` | Cyberpunk skin v3: concept palette, per-face colour blocks, a few neon lines, antenna, rim, heat and hit flash |
| `dist/titan-fx.js` | Beam, lens charge, thruster, rounds, punch lane and shockwave ring. Explosions and decals come from the shared `PyroclastFX` kit. |
| `dist/combat-testing.js`, `dist/battle.js` | Spawn, HUD (**TITAN-06**), impacts on the city and Violet's barrier |

## Attacks

| Attack (clip) | Source timing | What it does | Counterplay |
| --- | --- | --- | --- |
| **Rocket Fist** (`RocketPunch`, 3.5 s) | The gauntlet launches at 1.125 s | A chevron lane on the ground telegraphs the aim, which locks 0.35 s before launch. The real right gauntlet then **hunts its target for 9 s** (revision 499). It eases from 56 m/s to 30 m/s and steers at 2.3 rad/s, at least 1.6 m off the ground. It **smashes straight through buildings**, with an impact every 0.09 s that destroys the sections it passes. It strikes with a heavy knockback, flies straight on for 0.45 s, then U-turns. It hits again after 1.8 s, up to 3 hits, then flies home, still smashing through buildings. Only Violet's barrier deflects it home. **The Titan fights on meanwhile**: it recovers straight away and picks its next attack (beam, backflip, stomps), without the Knuckle Blaster, which is in the fist. | Out-turn it: a hard sidestep as it closes makes it overshoot, and a hero faster than 30 m/s outruns it. Hide behind Violet's barrier. **Shoot the fist down** (650 damage while it flies): it falls and lies there for 5 s, then is slowly recalled. Until it docks, the Titan is **disarmed**: no Rocket Fist and no Knuckle Blaster. |
| **Chest Beam** (`ChestBeam`, 4 s) | Lens charges 0–1.28 s; beam 1.28–2.88 s | During the charge the lens glows and a red sight line marks where the sweep starts. The beam then sweeps 72° across the target, pitched to their range and height (it reaches flyers). It scorches the ground and damages buildings. Range and height lock when it fires and drift only slowly. | Get behind a building, behind Violet's barrier or behind the Titan. Dash in under it, get beyond its ground line, jump it, or change altitude. **Lens overload:** 1,100 damage to the charging lens (x3.5) cancels the beam and drops the Titan to one knee. |
| **Knuckle Blaster** (`KneelFire`, 8 s) | Rounds 2.4–5.8 s, every 0.48 s | Kneels and fires 8 leading rounds (12 in Overdrive) from the knuckle muzzle. Each round explodes over 3.4 m and they track flyers. | It turns slowly while kneeling (0.6 rad/s) and only fires within ±34° of its facing, so flank it. Kneeling lowers the head to about 11 m and the lens to about 9 m. **Rift's portals** can send rounds back into it, and those rounds damage the Titan. |
| **Backflip Crush** (`Backflip`, 3.6 s) | Takeoff 0.9 s; landing 2.85 s | Called when heroes crowd its feet (within 12 m for 2.2 s, 10 s cooldown). A warning circle fills. The takeoff blast throws everyone within 10 m. It flips 20 m away from the crowd, then the landing crushes anyone within 6.5 m. A glowing shockwave wall then expands to 26 m. | Leave the circle, or jump the 1.3 m ring. Flyers and rooftops are immune. |
| **Stomps** (`Run` footfalls at 0.05 s and 0.63 s) | Every stride while it runs to range | Each footfall shocks the ground within 5.5 m of that foot and rumbles the camera. | Don't stand at its feet while it runs. |

- **Choosing an attack.** Crowding calls the Backflip, and flyers draw the Knuckle Blaster and the beam. It never uses the same attack twice in a row. Between attacks there is a 1.3–2.1 s recovery in `Sentinel`, a punish window.
- **Targeting.** It runs to range (12 m/s, steering around buildings). It prefers the player-controlled hero 75% of the time, otherwise the nearest.

## Weak points and phases

- **Damage multipliers** by hit part:
  - lens: x2.5, or x3.5 while charging;
  - head: x1.6;
  - armour, legs and the flying fist: x1.
  - Everything takes another x1.25 while it kneels (Knuckle Blaster, stagger).
- **Knee buckle.** 1,600 leg damage within 8 s drops it to one knee for 3.6 s, lowering the head and lens into reach (12 s cooldown). Ground fighters who can't reach 13 m open it up for everyone.
- **Overdrive** below 50% health:
  - recovery is 40% shorter, it runs 15% faster and clips play 12% faster;
  - the beam sweeps across and back (3.2 s);
  - the Knuckle Blaster fires every 0.3 s;
  - after a hit, the hunting Rocket Fist switches once to another hero within 34 m;
  - the eyes, lens and gauntlet rings pulse.
- **Defeat.** It topples backwards in a shower of explosions and stays as a wreck until Spawn / Reset.
- **Health:** 16,000. Hero stuns stagger it at 35% strength, and never mid-flip.

## How each hero plays it

| Hero | How they fight it |
| --- | --- |
| **Volt**, ground speedster | Outrun the beam sweep and stomps. Hammer the legs to buckle it, then hit the lowered lens. Run under the beam. |
| **Kage**, agile melee | Double jump (22 m) reaches the head at any time. Jump the shockwave ring. Hit the lens during the charge. Flank the kneeling barrage. |
| **Violet**, flyer with a shield | The barrier blocks the beam, the rounds and the fist. Altitude dodges the beam. The blaster is its main threat to her. |
| **Rift**, portals | Redirected Knuckle Blaster rounds damage the Titan. Teleport out of the punch lane. |
| **Ranged CPU heroes** (Mochi, Rainbow Star, Cinder Fang) | Shoot the lens during the charge and the fist in flight. |
| **Lux** (City Liberation hero) | Not in Combat Testing. The design treats it as a flyer: beam pitch, blaster lead and the immune shockwave all handle altitude. |

Combat Testing heroes have no hit points, so a hit plays the hurt reaction and knockback. `options.heroPowerScale` would turn attack power into damage if the Titan is later used in City Liberation.

## Rig control

- **Rocket Fist.** After the mixer runs, `titan.js` overrides the `forearmR` bone's world transform while the fist is away. Out and hovering it points along its flight; coming back it points away from the socket, and it slerps into the clip's own pose over the last 6 m. Once the fist is away, the clip skips from its extended frame (1.55 s) to its recovery (2.4 s), so the Titan moves on while the fist hunts. When the fist docks, the forearm's rest position is restored, because other clips do not key it. The launch axis (about 41° off the facing) is measured from the clip, and the body turns so that axis meets the target.
- **Chest Beam.** The clip is slowed during its beam window so the window spans the beam duration. The root yaw follows the sweep.
- **Backflip.** The clip's in-place flip (the root rises 30 m) is carried 20 m backwards between takeoff and landing.
- **Stagger.** Uses `KneelFire`: kneel 0.9–2.0 s, hold, then stand from 6.4 s.
- **Hit boxes.** 15 oriented boxes, one per rigid bone, measured from that bone's own vertices, plus an enlarged lens box on the chest. They follow every clip and the flying fist. Part names (`lens`, `head`, `legs`, `fist`, …) feed `modifyDamage`.


## Movement, idle and presentation

The six source clips stay byte-identical. `titan-moves.js` authors four more on the same rig when the model loads, in about 25 ms. Poses are model-space rotations about the rest pose, converted to each bone's local frame.

- **Walk** (1.6 s cycle, 5 m/s at timeScale 1): a heavy planted-foot walk.
  - Each leg is solved with two-bone IK, so the stance foot stays fixed on the ground while the root moves.
  - The pelvis bobs and sways, the chest counter-twists and the arms swing.
  - It plays scaled to the real speed. Played backwards, it is the retreat.
- **TurnL / TurnR** (1.2 s, 1.05 rad/s): stepping turns on the spot. The planted foot counter-rotates in model space so it stays put in the world.
- **Taunt** (2.6 s): a power pose with arms raised and flexed, chest back and knees bent, feet planted.
- **Measured:** planted-foot drift is 0.000 m in Walk and both turns, and the soles stay on the ground (no lower than −0.004 m).

How the brain uses them:

- **Idle:** stands in `Sentinel`, and step-turns on the spot when the target is more than 0.4 rad off its nose.
- **Approach:** walks when within 22 m of the attack's range and runs (`Run`, 12 m/s) when farther. A target more than 1.2 rad off is faced first with a step-turn. Walk heel strikes stomp like the run footfalls, but lighter.
- **Retreat:** crowded while the Backflip recharges, it backs off with the Walk played backwards.
- **Entrance** (City Liberation, and Combat Testing's Spawn):
  - it falls 62 m on boot thrusters and lands on the `Backflip` clip's landing frames (2.78–3.6 s);
  - the landing sends a knock-back shockwave;
  - it strikes the Taunt, then fights.
- **Overdrive** opens with the Taunt as a roar, with the neon surging.
- **Flinch:** damage throws the chest and head back on a spring, added on top of any clip.
- **Death:** the knees give (`KneelFire`'s kneel), then it falls forward onto its face.

## Cyberpunk makeover — v3 "iconic"

`titan-cyber.js` restyles the Star Fox build at load, after the user's concept sheet. The GLB is unchanged. The goals are an iconic silhouette, minimal detail, bold colour blocks and clear readability. Revision 494 replaced the busier v2, which had circuit traces, a scan band, a back reactor pack, exhaust stacks, cables, decals and a hologram.

- **Palette:**
  - near-black navy armour (`#25274b`), darker panels and slate mid-tones;
  - a hot magenta V-chest (`#e3187c`) with its white V inlay and an ice-cyan lens;
  - ice-white horns and trim;
  - dark plum knuckles and hip skirts.
- **Colour blocks:** painted per face. The geometry is made non-indexed at load, and each face is classed by its bone, its bind-space normal and its position within the part. That gives magenta shoulder tops, elbow trim, knee pads (the shin's upper front), hip plates and toe caps.
- **Neon lines:** a few long cyan strips, ray-projected onto the armour in one draw call:
  - down each forearm's outer face, with a short foot at the wrist;
  - on each upper arm, shin front and calf;
  - one spine line down the back.

  They are rigid on their bones, so the forearm line flies with the rocket fist.
- **Single centre eye** (revision 495): the source's two eye pods are now a dark socket behind a visor band, with a brow bar above it. One glowing magenta mono-eye (an octagonal lens with a hot core) sits in the slit.
  - It slides across the slit toward the target: 0.6 m per radian of relative bearing, clamped to the slit, with +x being the Titan's left.
  - It scans side to side when there is no target, centres while the chest beam fires, and drifts back to centre once the Titan is down.
  - A vertex-shader offset on the head-bone mesh does the sliding, so no extra bone is needed.
- **Hardware:** the visor band and brow, and a thin antenna on the head with a glowing magenta tip. Hit boxes ignore these and the eye, like every `TITAN-06 …` mesh.
- **Shading:** flat and matte, with a soft violet-magenta rim light.
- **Effects:**
  - `setGlow` pulses the glows (beam charge, Taunt, Overdrive) and fades them on death;
  - `setHeat` turns the lines, eye, lens and rim red in Overdrive;
  - `hit()` gives a brief magenta flash.

  The beam is magenta, and the thrusters, rounds and shockwave are cyan; the fist's aim lane stays orange-red as a warning.

## City Liberation mini-boss

- **Pool:** TITAN-06 joins the Astra Ronin and Pyroclast in the random mini-boss pool, at both the Stage 1 first mini-boss (1:25, 55% health) and Stage 2.
- **Tuning** (`LIBERATION_STAGES.titan`): 3,200 health and `heroPowerScale` 10 against 120 HP heroes:
  - Rocket Fist 20;
  - beam 15 per tick;
  - blaster 10 a round (plus 6 splash);
  - crush 30, ring 15, stomp 8.
- **Scaling thresholds:** the buckle, lens-overload and fist thresholds are fractions of max health (10%, 6.9%, 4.1%), so they scale with the Liberation tuning.
- **Rocket Fist through buildings (revision 511):** the fist tunnels straight through a building at its own height.
  - Smashes of power 160 within 4 m every 0.09 s break the sections along its path.
  - Its altitude floor is the street, not the rooftop. Before this, entering a building's footprint lifted it onto the roof in one frame, so it looked like it teleported.
  - An indestructible landmark, such as the Zenith Arcology, turns it back home instead of letting it fly hidden inside.
- **Terrain:** it drops in at the far street spawn and steers round the city blocks. The Zenith Arcology is a solid block to it, since its decks start at 18 m. Its fist, beam and rounds hit the real buildings.

## Verification

- `node QA/titan-boss-test.mjs` drives the real GLB and clips with stand-in heroes. It checks the authored gaits (planted-foot drift, soles on the ground), step-turns, walk versus run, the drop-in, the Overdrive taunt, flinch, retreat and the kneel-then-fall death, and the skin (palette roles and magenta blocks, neon lines riding the flying fist, the antenna on the head adding no hit parts, the mono-eye replacing the two eyes and tracking the target or scanning, hit flash and Overdrive heat). It also checks:
  - **Rig and fist:** the rig measurements, then the Rocket Fist timing and flight.
  - **Fist hunt:** repeated hits at least the cooldown apart, the Titan fighting on with another attack meanwhile, and docking. A hero running rings round it is hunted for the full 9 s, and it smashes through a wall to reach a hero behind it.
  - **Fist counters:** the shoot-down, disarm and recall.
  - **Beam:** timing and hits; dodges by cover, under-run and altitude; the lens overload and kneel.
  - **Knuckle Blaster:** its round count in the source window, flyer tracking, the flank cone and Rift redirection.
  - **Backflip:** the crowd trigger, takeoff blast, flight, ring hit, jump dodge and flyer immunity.
  - **Movement and phases:** run-to-range with stomps, knee buckle, Overdrive (ricochet, double sweep) and defeat.
  - **Frame rates:** the fist at 30 and 120 Hz.
- `node QA/titan-boss-browser.cjs` (static server on 127.0.0.1:8765) runs the live game. It checks:
  - the HUD and targeting;
  - all four attacks, with screenshots;
  - defeat and respawn;
  - a timed fight against each Combat Testing hero (Volt, Kage, Violet, Rift, Mochi, Rainbow Star, Cinder Fang), which must trade hits with it, with no browser errors.

## Not done yet

- The fist has no cable. Its pursuit is plain steering with no prediction of the hero's movement.
- Physical-device performance has not been measured.
