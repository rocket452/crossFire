# Crossfire controls — revision 78

`dist/input-mode.js` chooses the layout from pointer capabilities and actual input, independently of viewport width. Fine-pointer desktops use keyboard/mouse reminders; coarse-pointer phones/tablets use touch controls. Touch/pen selects touch mode, mouse or gameplay keyboard selects desktop. Switching modes clears held input. Observer and helicopter controls retain their existing bindings.

## Volt Rush

| Action | Desktop | Touch |
| --- | --- | --- |
| Move | WASD / arrow keys | Left movement stick |
| Jump | Space | JUMP |
| Primary lightning | Hold left-click or F for a sustained beam | Hold FIRE; drag it to aim if desired |
| Defense | E electric rescue wave | DASH |
| Boost | Hold Shift | BOOST toggle |
| Overload stun | Q; 50 charge, 15-second cooldown | STUN |
| Look | Move mouse; cursor locks to the game | Drag open scene or FIRE |
| Settings | Tab (releases mouse); close to resume | Gear button |
| Release mouse / exit | Escape releases cursor; Escape again or Exit hero exits | Exit hero |

Entering Volt control on desktop requests Pointer Lock. Relative mouse movement turns yaw/pitch continuously without holding a button, including at screen edges. Left-click/F sustains lightning while moving and looking; right-click has no hero action. Locked desktop aim disables automatic strafe-camera recentering; touch retains camera follow.

Escape releases the cursor and clears held actions; Escape again exits the hero. Tab opens settings and frees the cursor; closing settings requests capture again. Click the resume prompt or the game to reacquire after unlocking. That first capture click does not fire. Keyboard gameplay input waits for capture on desktop. Blur, hidden tabs, hero exit and switching to touch release capture and clear held controls. Browser denial is handled with a retry prompt rather than an unhandled error or a hidden drag fallback. Touch scene drags only aim, never attack.

## Sustained player lightning

Pressing primary starts the beam and damage on the next gameplay update, with no wind-up, 25-charge entry fee or shot recovery. Any positive stored charge can fire. Hold to sustain; release stops firing. An extremely quick click/tap is buffered for 80 ms so it still produces a visible, paid hit rather than disappearing between frames.

The beam drains **17.5 charge per second** and deals the existing **150 damage per second**. A stationary full 100-point bar lasts **about 5.7 seconds**, for about 857 direct damage. Partial charge produces proportional duration/damage, including the final fraction of a frame. Damage to building panels is scaled by firing time so changing from batched bursts to per-frame hits does not multiply damage at higher frame rates; the existing 90% non-robot building protection remains in place.

Running and wall-running still earn charge from actual surface distance at `100 / (46 × 6)` per metre. While firing, real movement offsets part of the drain. At steady 46 m/s, net drain is about 0.83 charge/s, so a full bar can sustain about 120 seconds before emptying. Dash, falling, teleporting and pushing walls do not earn charge. No idle drain.

At zero charge the beam stops consuming energy and dealing damage. Holding FIRE/left-click/F resumes it on the first update with any positive charge, including new charge earned by running. There is no cooldown, rearm lock, required trigger release or minimum 25-charge gate. Damage remains proportional to energy actually consumed, so running income cannot produce free full-strength damage. The HUD shows gradual drain and hold instructions. Ready sounds do not repeat while held fire immediately consumes newly earned energy. Stun, dash and input clearing cancel the beam safely; the electric wave cannot fire during transit.

Autonomous Volt retains the paced 0.4-second, 17.5-charge burst and 1.5-second recovery. CPU burst timing is unchanged. Player and CPU share the same stored energy and damage/collision routing; control handoff preserves the resource. `RunnerBeam` handles the manual sustained trigger, while `RunnerCharge` retains CPU burst cadence.

Tuning: `RUNNER_ENERGY.beamDrainPerSecond` in `dist/runner-energy.js`, `RUNNER_BEAM.tapSeconds` in `dist/runner-beam.js`, and existing lightning DPS in `dist/battle.js`.

## Lightning wave and escort extension

E / touch DASH converts Volt and nearby/touched soldiers, tanks and civilians into electricity, travels 10 metres, then reforms them in safe spaces. Five-second cooldown, no energy cost. Moving input chooses direction without snapping the camera; otherwise the wave follows the view. Solid obstacles, roof edges and ground-clearance restrictions remain. Landing buffering and failure feedback are unchanged. See `QA/runner-wave-validation.md`.

Escort mode extends player run/dash limits along the outer boulevard so Volt can intercept the three-drone squad. Original City battle limits remain unchanged. See `source/ESCORT_MISSION.md`.

QA: `QA/sustained-lightning-browser.cjs`, `QA/runner-beam-test.mjs`, `QA/device-controls-browser.cjs`, `QA/runner-energy-browser.cjs`, and `QA/weak-points-browser.cjs`. The old instant-lightning browser entry point invokes the current sustained-beam suite.

## Hero minimap (revision 69)

The corner radar appears during hero control, follows the hero and rotates with the actual camera heading. The white center arrow points along the view; N rotates around the rim. Small plain yellow circles show nearby civilian groups, red diamonds show the Siege Walker and drones, cyan dots show allied heroes, green H marks the evacuation zone and S marks the existing subways. Ground civilian and enemy totals appear below the map. Boarding/death remove markers; teleports and the electric wave move them with their real positions. Civilian groups outside the 90 m range remain as small circles on the rim; other units use rim arrows. Destroyed buildings dim to rubble footprints. Mouse/touch gestures pass through the map, including mouse movement while locked, and it occupies space separate from desktop/mobile buttons. See `QA/hero-minimap-validation.md` for tests and tuning.

## Light lightning aim assistance (revision 240)

Beam aim assistance works on desktop and touch, enabled by the existing setting by default. Revision 240 halves the previous 2.5° / 3° correction cones. It corrects only near-misses within 1.25° of visible robot armor or 1.5° of a live missile, up to the existing 110 m beam range. Large/rotated armor uses a nearby point just inside its hitbox rather than pulling toward the robot's center. The camera, movement reference and minimap heading remain under player control. A small existing cyan marker indicates when the beam is assisted.

Direct hits on robots/missiles and deliberate weak-point rays keep their manual endpoint. Weak points are not aim candidates; a body-assistance ray that intersects one is rejected. Scenery and other units still block target selection, and the actual muzzle-to-endpoint collision remains authoritative. Previous-target preference cannot extend the narrow acquisition cone. Turn off **Beam aim assistance** in the ⚙ settings for fully manual fire; that preference persists on both input modes. Charge drain, sustained fire/no cooldown, E dash and sustained fire are unchanged. Tune `RUNNER_AIM` in `dist/runner-aim.js`.

## Boosted airborne wall catch (revision 71)

While controlling Volt, collide with an intact building facade in the air while holding Shift / touch BOOST and moving into it. The real swept impact now immediately starts an upward wall run, including sideways input or angled approaches; it does not require the normal 0.10-second forward-facing grab. Keep boosting and moving to maintain upward momentum. Jump or steer away to detach, release movement to drop, and run over a clear roof lip as before. Ground glances retain their existing sliding behavior.

The assisted grip checks genuine foot/torso contact with the same intact building, helping across panel/floor seams without attaching to floating rubble. Destroyed/moving support cannot maintain it. CPU wall-running remains unchanged. Actual surface distance still earns electricity; airborne distance does not.

Tuning in `RUNNER_CONTROL` (`dist/runner-motion.js`): `airWallMinNormalSpeed: 3` m/s into the wall, `airWallMinInto: 0.18` normalized input into the wall (about 79.6° maximum obliqueness), `stickyMinClimb: 0.65` of input-scaled boosted wall speed. Full input guarantees at least 15.6 m/s upward, reaching the existing 24 m/s when aimed squarely into the wall. Existing 0.3-second release lock prevents an immediate wall-jump regrab. This assistance changes movement, not aiming.

Revision 72 fixes catches partway up individual destructible panels: when the struck panel ends below upper-body height, two short probes check for a real intact wall directly above on the same facade/building. The first airborne impact can now latch across floor-panel boundaries. Missing, hidden, moving or recessed panels, different buildings and overhead slabs do not provide this extra support. The existing speed, boost and release settings are unchanged.

## Volt upper-body look — revision 75

During player control, Volt's lower body follows his movement even while firing; his spine, shoulders and head turn toward the view independently. The authored running/jump animations remain on the legs. Standing still lets the whole body align with the view again. The overlay fades away on CPU handoff and is disabled during the electric wave.

`RUNNER_LOOK` in `dist/runner-look-pose.js` tunes the layer: 90% of look offset goes to the torso, limited to ±85°, and the neck/head take up to ±25° more. Torso turn is distributed 25%/35%/40% across the three supplied spine bones. Exponential response is 12/s for the torso and 16/s for the head. Turns use the character's support normal, including slopes and walls; directly rearward look keeps the current shoulder side to avoid flickering across ±180°. The layer runs after the authored clip and before firing arm IK, so the beam still originates at the actual weighted hand. Player movement/camera direction, aim assistance and weapon costs are unchanged. CPU directional firing clips retain their previous behavior.

## Lightning damage feedback — revision 76

Confirmed lightning damage to robots and weak points now creates a larger cyan-white contact flash, expanding energy ring, branching surface arcs and short flying sparks. The shared enemy hit layer briefly flashes armor warm white and restores its previous emissive state after the hit fades; reactor/weapon warning glows and weak-point colors are preserved. Contact effects follow the struck part. Misses and cover hits retain the existing beam endpoint effect without the enemy-damage burst. Overload stun remains its separate full-body effect.

`LIGHTNING_HIT` in `dist/runner-hit-effect.js` caps feedback at four targets, 72 sparks and 96 arc segments, with 0.26-second contact persistence and at most one six-spark burst per target every 0.10 seconds. Six pooled instanced meshes add at most six active draws and zero draws when inactive. Existing beam light moves to a confirmed impact; no extra lights or textures are added. Held lightning still deals 150 damage/s for 17.5 charge/s, and this visual layer adds no damage, stun, targeting or camera shake.

## Weapon efficiency — revision 77

Normal lightning energy costs are reduced by 30%: manual sustained drain is 17.5 charge/s, and each CPU burst costs 17.5 charge. Damage remains 150/s; a full stationary bar lasts about 5.71 seconds. Capacity, running recharge, attack timing and the 50-charge overload stun remain unchanged. The live HUD reads both weapon costs from `RUNNER_ENERGY`.

## Shared enemy hit flash — revision 78

The Siege Walker and every tracked drone briefly flash warm white when they take real damage from any weapon. Normal health damage uses the shared `UnitDamage` notification; successful weak-point damage uses the core damage callback. Zero/blocked hits and CPU-protected final cores do not flash. Friendly soldiers, tanks and civilians are excluded. A killing blow can flash before the enemy's death animation.

`ENEMY_FLASH` in `dist/enemy-damage-flash.js`: 0.18 s fade, 0.12 s minimum retrigger interval during sustained fire, intensity 1.05, color `#fff4dc`, maximum 16 simultaneous targets. It adjusts existing armor emission, adds no geometry/lights/draws, and restores the prior state afterward or on rebuild. Reactors, weapon warning lights and core colors retain their existing animation. This shared layer owns armor flashing; Volt's separate arcs, sparks and contact flashes remain, and clearing his effects cannot erase another weapon's hit flash.

Revision 298: Volt Rush’s default sustained lightning stream has a 55m maximum reach (50% of its former 110m nominal range). `RUNNER_BEAM.range` drives the damage trace and visible endpoint, with matching aim-assist range and CPU line-of-fire checks. Other basic attack variants and abilities retain their ranges.

## Volt: Charged Orb with Lightning Bolts

Both abilities read the left mouse button, so they collide when both are equipped. Whenever Lightning Bolts is also equipped, the attack controls fire the Charged Orb through a hidden synthetic `J` key instead (`ORB_KEY` and `legacyFor` in `dist/controls.js`), and Volt reads that key as the orb trigger. Each bound input then fires exactly one of them, in either order. With the orb alone it keeps the plain left click. `QA/attack-controls-combinations-test.mjs` checks every hero, every ordered basic pair and every ultimate.
