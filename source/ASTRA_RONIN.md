# Astra Ronin
Original low-poly sword mini-boss, selected in Combat Testing → Astra Ronin.
Ivory bevelled armor, navy frame, cyan visor/blade, shield, independently articulated shoulders/elbows/hips/knees/feet and waist. Procedural travel gait, idle, sword anticipation, sweep/overhead follow-through and recoil use rigid joint pivots. Existing wreck system handles defeat.

Tuning is exported as RONIN in dist/astra-ronin.js: height 15m, HP 2400, movement 8m/s, turn 1.8rad/s, melee reach 12m, sweep 35 damage, overhead 55 damage, wind-up .95s, swing .32s, recovery 1.1s, cooldown 1.4s. Head hits multiply damage by 1.5. Existing hero feedback, stuns, navigation, enemy separation and damage/wreck handling are reused. The shield blocks hits only while Ronin raises it into his periodic guard (revision 301). No ranged attack or limb severing. Future polish: terrain foot IK, audio, bespoke animated collapse; currently uses existing physical wreck defeat. Phone performance not measured.

QA/astra-ronin-test.mjs checks melee, interruption, collision shapes and reset. QA/astra-ronin-browser.cjs checks desktop/touch arena selection and rendering.

## Art and animation revision 295

Rebuilt the original model with tapered beveled armor, swept layered shoulder plates, a split gold helmet crest, separate eye lenses/cheek guards, recessed chest vents, narrow articulated abdomen, moving hip skirts, knee/ankle armor, segmented fingers, a pointed shield and broad energy-edged blade. A dual-thruster backpack pulses during movement and strikes. Static pieces merge by material within each rigid joint. Approximately 4,688 triangles and 90 meshes including the bounded sword ribbon; no texture downloads.

`astra-ronin-animation.js` owns ready stance, movement, sweep, overhead, hit recoil, stun and defeat poses. Two-bone leg IK holds stance-foot targets in world space and lifts/repositions swing feet; movement uses distance-driven step timing. Feet assume the arena's flat ground plane, not arbitrary rubble heights. Hip armor and shoulders move to provide joint clearance. Sword phases use the existing .95s anticipation, .32s swing and 1.1s recovery with waist counter-rotation and weight transfer. The additive trail is limited to 12 segments and .13 seconds of history. Stuns/death clear the attack, and reset clears foot and trail state.

Defeat disables targeting immediately, plays a 1.05s buckle (`RONIN.collapseDuration`), then uses the existing physics wreck/explosion path. HP, damage, movement speed, range and cooldowns are unchanged. The prior note about a missing collapse is superseded; new custom audio remains future work.

`QA/astra-ronin-animation-test.mjs` verifies planted feet at 8m/s, reachable IK, distinct broad sword arcs, finite transforms, trail expiry and reset. Browser QA covers ready/walk/sweep/overhead/defeat poses and rebuild on desktop and touch. Actual phone FPS remains unmeasured.

## Proportions revision 296

Shoulder armor scales to 72% width and 80% height/depth, with its pivot drawn slightly inward. Upper-arm damage volumes shrink to match the slimmer armor. The forearm shield is 50% wider and 35% taller, mounted farther out and angled slightly forward so its face reads better. Rig animation, attack timings, damage and mesh budget are unchanged. Existing desktop/touch pose checks cover sword clearance, defeat and rebuild.

## Long sword dash revision 297

At 14–70m, Ronin enters a 1.1s crouched sword-back wind-up. An amber ground strip and rising energy pulse telegraph the attack. He follows the target during wind-up, then locks a straight ground trajectory at launch: 100m/s, up to 70m, stopping 4m short of the locked target position. Thrusters flare and three bounded speed streaks accompany a low gliding pose. At the destination he sweeps the sword over .32s, recovers for 1.2s, and begins a 3.2s cooldown. A late lateral dodge can make him miss.

Tuning lives in `RONIN`: `dashMinRange:14`, `dashRange:70`, `dashDistance:70`, `dashSpeed:100`, `dashStandOff:4`, `dashWindup:1.1`, `dashRecovery:1.2`, `dashCooldown:3.2`, `dashDamage:55`, `dashWarningWidth:3`. The finishing slash uses the existing 12m reach and wide forward arc. Each hero can be hit only once per attack. Close targets retain the existing sweep/overhead rotation.

Dash movement and all sword strikes pass through building geometry; they do not damage or destroy buildings. Initial target acquisition still requires sight, but entering cover after wind-up begins does not cancel the attack. The trajectory remains clamped to the arena boundary. Stuns, defeat, target deactivation and city resets cancel the attack safely; temporary player dash invulnerability avoids its hit. Ordinary approach movement still uses existing navigation. Ground dash does not pursue high airborne heroes vertically.

`QA/astra-ronin-dash-test.mjs` covers stationary wind-up, long dash through blocked paths, through-cover once-per-target damage, cooldown, launch commitment/late dodge, stun/reset and arena bounds at 30/60/120Hz. `QA/astra-ronin-dash-browser.cjs` moves the actual Volt Rush target behind an actual Combat Testing building during wind-up, then verifies crossing, hit feedback, effects, recovery and reset on desktop and touch.

## Flight pursuit revision 299

Ronin uses `astra-ronin-flight.js` to close distant gaps. Beyond 85m horizontally, he takes off and accelerates toward the active player, even when CPU heroes are closer or buildings block sight. Flight follows the player's current position. At 50m he chooses a clear street landing roughly 45m from the target, descends, settles for .4s and returns to normal sword combat. If the player retreats beyond 85m during landing he resumes pursuit. If no player is controlled he pursues his current/nearest hero instead. Flight itself deals no damage, and sword attacks remain disabled until landing.

`RONIN` tuning: `flightStartRange:85`, `flightStopRange:50`, `flightLandingRadius:45`, `flightSpeed:38` m/s, `flightAcceleration:60` m/s² (11 since revision 515: see Heavy flight below), `flightHeight:18`, `flightClearance:6`, `flightBuildingMargin:16`, `flightRiseSpeed:30`, `flightDescendSpeed:24`, `flightTurnRate:2.4` rad/s, `flightTakeoffTime:.6`, `flightLandingRecovery:.4`. Different start/stop ranges prevent rapid flight toggling at the threshold. Altitude clears the highest building along the current route before horizontal movement; landing samples existing navigation clearance and respects arena bounds. It uses layout building heights, so destroyed towers can still cause conservatively high approaches. Landings use the existing flat arena ground, not rooftops.

Animation adds a forward flight stance, tucked legs, a trailing sword, flared backpack jets and bounded speed streaks. World hit shapes move with the flying rig. Stuns hover-pause movement and resume safely; death cancels flight before the buckle/wreck sequence, and reset restores the grounded spawn and clears flight state. No shared hero movement or other enemy behavior changed.

`QA/astra-ronin-flight-test.mjs` covers 30/60/120Hz takeoff/pursuit/landing, player priority, obstacle altitude, moved targets, stun/resume, reset/death and the return to a sword dash. `QA/astra-ronin-flight-browser.cjs` uses the actual player-controlled Volt Rush and arena buildings on desktop and touch, including flight/landing screenshots and city rebuild.

## Segmented limbs revision 300

Arms now use a shoulder axle, split bicep armor, exposed elbow pin, floating elbow guard, rotating forearm shell with two armor sections, wrist joint and separate hand. Legs use an exposed hip axle, upper/lower thigh armor separated by a metal band, knee hinge and floating knee guard, split shin armor on a visible frame, a sliding lower shin cuff, independent ankle and articulated toe. Clear dark gaps and metal linkages make bends readable at gameplay distance. The smaller shoulders and enlarged shield retain revision 296 proportions.

Bicep/forearm plates share the arm's twist, elbow and knee guards counter-rotate during flexion, wrists follow sword strokes, and shin cuffs slide as the knees bend. Foot IK now counter-rotates the ankle, keeping planted feet stable. The weapon remains attached to the right hand through the wrist joint; hit regions and attack tuning are unchanged. The same hierarchy drives walking, sword wind-up/swing, dash, flight and defeat.

Budget: 5,966 triangles and 120 meshes including effects (up from 4,726/94). Static pieces remain batched by material within each joint. The animation QA budget is now <8,000 triangles and <130 meshes to account for the additional moving sections. Actual phone FPS remains unmeasured. Existing animation, melee, dash and flight tests verify hierarchy, finite transforms, foot planting, damage, stun, defeat and reset; desktop/touch browser checks cover rendered combat poses and flight.


## Periodic shield guard revision 301

Between sword attacks Ronin occasionally raises the forearm shield across his torso, holds guard for 2.2s, then lowers it. Raise takes .45s and lower .35s; the shield blocks only during the fully raised hold. He stays planted and turns toward his target while guarding. Guard becomes available after an initial 3.5s delay; subsequent intervals vary between 6–8s, and attacks take priority until their existing recovery completes. A .4s opening follows lowering before the next sword attack.

A `ronin-shield` oriented hit shape follows the actual raised shield. `modifyDamage` returns zero only for hits on that shape during the hold. This blocks projectile/stream hits intercepted by the shield, with a .18s blue flash on independent shield materials and no health-loss red flash. Shots reaching exposed legs or the back still damage Ronin. Area attacks whose contact does not hit the shield remain effective. Guard never gives whole-body invulnerability. The shield has no separate HP in this version.

Guard cancels immediately on stun, defeat, flight takeoff, target loss or reset. Sword attacks cannot begin during guard; flight can interrupt it to pursue a distant player. No hero controls or shared damage framework changed. Existing segmented limbs remain active in the new guard pose.

Config in `RONIN`: `guardInitialDelay:3.5`, `guardRaise:.45`, `guardHold:2.2`, `guardLower:.35`, `guardCooldown:7` (cycle variation ±1s), `guardFlashDuration:.18`. `QA/astra-ronin-guard-test.mjs` tests real collision traces, block/blue feedback, exposed-body damage, repeated cycles and interruption at 30/60/120Hz. `QA/astra-ronin-guard-browser.cjs` checks the actual Volt Rush stream against the guard, rear damage, pose rendering and city reset on desktop and touch.

## Athletic proportions and walking revision 302

Rebalanced Ronin toward Volt Rush's humanoid proportions. The pelvis rises from 4.45 to 5.1 model units and both leg links are now 2.4 units (previously 2.05/2.1). Chest meshes are 20% narrower, 17% shorter and 18% shallower; arm pivots move from ±1.93 to ±1.42 and arm cross-sections slim by 20%. Shoulder armor and backpack are reduced further. The large shield, blade, armor palette and combat timing retain their identities. Hit volumes follow the revised torso/limb dimensions. Geometry remains 5,966 triangles / 120 meshes.

Leg chains now attach to the actual pelvis. Distance-driven walking uses a 7.4m cycle, with alternating pelvis rotation, counter-rotation of the chest/head, stronger arm swing/elbow flex, lateral weight transfer and a small vertical bounce. Swing feet lift with a smooth arc, then land heel first and roll toward the toes. First steps begin from the current planted pose. Two-bone IK is solved in world space using the revised actual link lengths, so pelvis rotation and body sway do not drag the feet. Heel/toe roll compensates the ankle position around its contact point. Static ready, sword, dash, shield, flight and defeat poses use the same revised rig.

Animation QA now measures planted contact stability (rather than demanding a motionless ankle while the foot rolls), validates link reach, and checks shoulder-to-leg proportions and measurable pelvis/arm motion. Desktop/touch pose, shield-block and flight browser suites cover the changed model. Actual phone FPS remains unmeasured.

## Natural arm spacing revision 303

Shoulder hinges move outward from ±1.42 to ±1.65 model units while the lean chest, small shoulder plates and long legs remain. Ready/walking arms now angle outward at the elbows with a softer sword-arm bend and a lower, less tightly folded shield arm. Supporting-arm poses during sword attacks and flight also open away from the ribs. The active shield guard retains its deliberate across-body placement and physical blocking. No attack range, damage, movement speed or mesh budget changed.

Animation QA checks that both resting elbows clear the torso, alongside the existing proportions, planted-foot and attack-arc checks. Desktop/touch pose and flight browser checks cover the revised silhouette; guard, dash, flight and melee simulations continue to pass.

## Predictive area dash revision 304

The dash finisher now strikes a clearly marked 18m-radius ground circle instead of the prior 12m forward cone. Its center is the predicted intercept point, approximately 4m ahead of Ronin's dash endpoint. During wind-up an amber disc/rim previews the zone; at .65s it locks and turns red. The remaining .45s of wind-up, dash travel and first .08s of the sword swing provide a final fixed warning. The circle remains fixed in world space while Ronin moves. A cyan expanding sword-energy ring marks impact. The damage test uses that same stored center/radius, not a later player position or a following marker.

Lead uses the target's existing movement velocity when available, otherwise position samples. Prediction includes remaining wind-up, estimated dash travel and impact timing. Teleports discard implausible sample velocities; lead distance/time are capped. Targeting no longer follows jukes after lock, so players can deliberately leave the marked zone. The existing 70m maximum dash distance and arena bounds remain; very fast retreats can outrun its reach.

Config additions in `RONIN`: `dashAreaRadius:18`, `dashAreaHeight:6`, `dashAimLockTime:.65`, `dashLeadFactor:1`, `dashLeadMaxTime:2`, `dashLeadMaxDistance:45`, `dashTrackedSpeed:100`. Damage stays 55, once per hero per dash. The active cleave occupies .08–.32s of the swing. Heroes whose shape centers are more than 6m above/below the .24m ground marker are unaffected; civilians and friendly enemies are not added as area targets. Building damage is integrated separately in revision 307 below. Building-phasing strikes, stun/death/reset cancellation, normal melee, guards and flight retain their existing behavior.

The three reusable area meshes bring the boss/effect budget to 6,286 triangles and 123 meshes. Tests verify straight-running interception at 30/60/120Hz, a fixed pre-launch lock, late dodge, multi-target area hits, radius/height exclusions, no duplicate damage and cleanup. Browser checks exercise the actual moving Volt Rush target, area preview/lock color, world-space marker alignment, building crossing and city reset on desktop/touch.

## Three-dash combo revision 305

The sword dash now chains three dashes before its normal final recovery/cooldown. After each of the first two finishing swings completes, Ronin re-aims and telegraphs for exactly 1s, then launches the next dash; the interval includes the next wind-up rather than adding another 1.1s charge afterward. Initial wind-up remains 1.1s. Each follow-up predicts the target's fresh position/velocity, previews a new amber circle and locks it red at .65s as before. Guard and flight wait until the combo finishes; a stun, target loss, death or reset cancels every remaining strike.

`RONIN` additions: `dashComboCount:3`, `dashComboInterval:1`, `dashComboNearRange:16`, `dashComboPassThrough:8`. When the target is within 16m on a follow-up, Ronin crosses 8m past them (clamped to the arena, reversing if necessary at an edge) so these remain moving dashes even if the player stands still. The predicted 18m-radius damage circle stays centered on the target area. Each hero can take one 55-damage hit per dash, up to three if they remain in the zones. Final recovery stays 1.2s and the 3.2s cooldown begins only after dash three.

Combo wind-ups blend from the previous finishing pose with preserved foot plants, avoiding an instant return to idle. Effects use the existing meshes/pools; no additional model geometry. Dash QA retains configurable single-dash prediction/area regressions and adds default three-dash timing, moving close follow-ups, damage, fresh targeting and interruption on each dash at 30/60/120Hz. Browser QA records all three launches and verifies the exact 1s re-aim intervals, damage, warnings and rebuild on desktop/touch. Guard QA now allows the longer attack sequence to finish before expecting its next guard.

## Rocket propulsion revision 306

Ronin now has four nozzle-mounted rocket effects: two on his backpack and one under each animated foot. Added flush sole exhaust ports. Replaced the small backpack cones with blue-white layered flames, a soft blue outer plume and short sparkling exhaust trails. Flight phases control thrust: strong takeoff, long rearward cruising plumes, gentler landing jets and reduced hover output while stunned. Existing sword-dash backpack boost remains; foot jets are flight-only.

`astra-ronin-propulsion.js` owns three shared instanced flame layers plus one exhaust-particle draw, with four engine mounts and a hard 64-particle limit. Particles retain their world positions as Ronin moves; the actual foot/back nodes provide emitter positions. No dynamic lights, shadows, collision bodies, damage or flight-speed changes. Landing stops emission and lets residual exhaust fade; defeat/reset clear the pool immediately.

`RONIN_PROPULSION`: `particles:64`, `emitPerSecond:28` per engine, `particleLife:.32`, `backLength:5.8`, `footLength:4.4`, `backWidth:.44`, `footWidth:.32` (metres before phase/flicker multipliers). Body plus static effects is 6,422 triangles / 127 meshes; instance-aware stats stay below 8,000 triangles at the exhaust pool cap. Actual phone FPS remains unmeasured.

`QA/astra-ronin-propulsion-test.mjs` verifies live rig attachments, thrust directions, particle/geometry caps, hover output and cleanup at 30/60/120Hz. Flight browser QA checks four active engines, front/rear captures, landing shutdown and reset on desktop/touch. Existing walking, melee, guard and triple-dash tests continue to pass.


## Heavy sword building damage revision 307

Ronin's normal melee swings and each of the three dash finishers now damage the building panels intersecting their strike volume. Normal swings use the existing 12m forward sword sector with a 10m vertical half-height; overhead swings use the narrower forward sector. Dash finishers use their locked, telegraphed 18m circle and 6m vertical half-height. Damage occurs at the existing sword-impact frame, never during wind-up or dash travel. Stun cancellation prevents an unexecuted strike from damaging buildings.

New `RONIN` values: `swordBuildingDamage:26`, `dashBuildingDamage:40`, `swordBuildingHeight:10`, `buildingEdgeMultiplier:.5`. Panel damage falls from full strength at the strike center to 50% at the boundary. This exceeds the existing panel health (wall 5.2, slab 7.8, column 13), allowing a direct cleave to sever supports and trigger the existing structural collapses. `astra-ronin` is an explicit boss damage source, alongside Siege Walker, Bastion and ARGUS; other sources retain their 90% building damage reduction. Hero damage/range, combo timing, guards and flight are unchanged.

`ronin-building-damage.js` queries the city's existing section grid, tests yaw-rotated panel boxes against the sword radius/vertical band/sector, applies `DestructionWorld.damageChunk`, queues bounded physical debris and checks structural supports once per affected building. Each building panel can be damaged once per individual swing or dash; subsequent combo strikes get a fresh impact. Existing scorch, smoke, collision release and rebuild behavior remain authoritative. No new physics bodies or particle system.

`QA/astra-ronin-buildings-test.mjs` runs actual combat at 30/60/120Hz and verifies all three strikes, no per-frame duplicate damage, normal melee sectors, interruption/reset, rotated-panel/edge overlap, height/range exclusions, support collapse and the bounded debris pool. A real dash collapses a complete 348-section, 12-storey tower and leaves its outside neighbor intact. The building-armor suite covers all four boss sources and preserves non-boss reduction. Existing Ronin melee/animation/dash/guard/flight/propulsion and building smoke/collision/collapse regressions pass. Browser visual QA was unavailable in this session because the managed browser tool was absent; physical phone performance remains unmeasured.

## Reversible Shogun trial revision 310

Combat Testing has a **Ronin model** selector: **Original Ronin — sword & shield** (default again since the original model was revived) and **Shogun — alternate model**. Changing it swaps the visible model immediately; health, position, target, combo, damage and cooldown are preserved. The choice is saved in `crossfire.ronin.model.v2` (a new key, so older saved Shogun choices no longer override the original) and applied on subsequent visits and resets. Missing/failed Shogun loading falls back to the original and disables the selector. The original procedural model and animation remain intact.

The user-supplied SHOGUN model has 3,792 triangles including its katana/scabbard and a weighted rig, with no animation clips. Conversion preserves topology and material colors, fits the source to Ronin's bind proportions, and combines source weights onto the corresponding combat joints (including grouping finger weights onto hands and decorative plates onto torso/head). It does not convert the body into rigid mesh pieces. The runtime binds the resulting SkinnedMeshes directly to the existing moving joints: walking, planted-foot IK, sword sweeps, three predictive dashes, guard, rocket flight, recoil and collapse use the same animation controller. The original shield remains visible because this asset contains no shield and the existing blocking mechanic still needs its visible surface. Original body/sword meshes are hidden for Shogun, and restored for Original. The original rig remains the hit-shape authority; this is an appearance trial, not a combat-size redesign.

`ronin-shogun.js` owns skin binding/selection and freezes actual deformed vertices into conventional wreck meshes on death. Those temporary geometries are released during wreck cleanup. Actor silhouettes now use SkinnedMesh overlays for skinned enemies so through-building silhouettes follow the real pose. No special projectile visibility is introduced.

`QA/ronin-shogun-test.mjs` checks weighted deformation and all three dashes at 30/60/120Hz, twenty appearance round-trips with unchanged HP/position/attack state, saved preference, blocked-storage fallback, selector events, live skinned silhouettes, six finite physical wreck groups, and reset. All original Ronin melee/animation/dash/guard/flight/propulsion/building-damage tests pass. Offline Blender renders of actual runtime-deformed ready, slash, guard and flight poses were inspected. Browser testing was unavailable in this session; phone performance remains unmeasured.

## Mecha motion rig revision 469

The stiff pose-to-pose lerps are replaced by a spring-driven rig with mecha-anime choreography (Gundam Wing-style weight and flourish, still Ronin's own design). Key poses and timelines live in `dist/astra-ronin-poses.js`; `dist/astra-ronin-animation.js` layers idle/walk, action timelines and impulses, then filters every channel through damped springs (heavy pelvis, quick weapon chain, lagging head and wings). During strikes the weapon chain stiffens so the blade's peak speed lands on the gameplay hit frame; gameplay timings, damage, hit shapes and AI are unchanged.

- **Ready stance:** knees loaded, shield side leading, blade low; breathing and weight shifts. The head locks on to the target while the body coils.
- **Sweep:** a diagonal kesa-giri. The Ronin steps into a lunge, coils the blade high on the sword side and holds a trembling charge. It then cuts down through the front and holds a low zanshin before settling.
- **Overhead:** the Ronin rises with the blade hanging behind the crown, then crashes down into a deep lunge with a pelvis impulse at the hit.
- **Dash combo:** an iai coil with the blade trailing low and wings flared. The boost glide is forward-pitched with the legs trailing. Each slash sweeps over the top, and the recovery is a skid with a raised-blade flourish.
- **Flight:** a tucked takeoff, then a forward-pitched cruise that banks with turn rate, legs trailing and wings open. Touchdown loads the pelvis.
- **Guard:** a braced lunge with the shield squared and the blade cocked for the counter; blocked hits shove the shield arm.
- **Shield mount:** a per-pose `shield` channel turns the shield on its forearm mount toward the body's front. A raised guard squares it fully, as before.
- **Footwork:** stance feet step one at a time (heel/toe roll, footfall impulse) into each action's stance, with no sliding between poses. Glide legs use sprung local targets, and landing re-plants them.
- **Reactions:** hit recoil, stun slump with jitter, and a defeat that staggers, drops to the knees with the blade planted, then tips forward.
- **Model:** the backpack fins became articulated wing binders: a white fin plus two feathers per side, folded back along the pack at rest and fanned open for dashes and flight. The backpack pods vector with the body, and the back exhaust follows each pod's nozzle axis. Budget: 6,618 triangles and 129 meshes, still inside the <8,000/<130 checks.
- **Sword smear:** a 22-segment vertex-coloured band starting partway up the blade, fading along the trail.

`QA/astra-ronin-mecha-motion-test.mjs` covers:
- complete pose channels;
- the crouched ready stance with a squared shield;
- sweep peak blade speed inside the swing window;
- the lunge step and the overhead arc;
- wing fold and flare, cruise pitch and touchdown compression;
- hit recoil, the kneeling defeat, and reset.

All existing Ronin node suites pass. The desktop/touch dash and guard browser suites pass. The pose and flight browser suites fail identically on the unchanged baseline in this public checkout, because the private Shogun GLB returns 404. Phone performance remains unmeasured.

## Wave slash revision 471

**Makeover.** The first circuit-trace finish was replaced in revision 472; see below.

**Wave slash.**
- **When he uses it:** ranged engagements alternate, dash combo first, then wave slash. The wave turn is used when the hero is 14–66 m away; beyond that he dashes and keeps the turn. With the wave slash up next, he holds his ground at 18–66 m instead of closing to sword reach.
- **Telegraph:** during a 0.9 s windup (aim locks at 0.62 s), five magenta ground lanes with marching chevrons show the paths of the first row and the gaps between them. The row is centred on the hero's position at lock.
- **Release:** a level forehand sweep peels off five vertical plasma waves in sequence (sword side to shield side, 0.05 s apart): 4 m wide, 14 m tall, 9 m apart, so each gap is 5 m. A backhand sweep 0.62 s later releases four more, centred exactly in the first row's gaps. Its lanes appear as the first row leaves. A hero must sidestep into a gap, then step back once the first row passes.
- **Travel:** waves run at 30 m/s for up to 80 m, fanning slightly so the outer gaps widen with distance. Each wave leaves a burning scorch trail.
- **Damage:** a wave hits a hero at most once, for 24 damage, using a swept front test. Dash-phased heroes pass through. A wave that meets a building stops there (lanes are pre-trimmed with `isPathClear`), strikes it for 16 damage through the Ronin building-damage path, and bursts.
- **Cancel and cleanup:** stun cancels the windup without releasing anything. Death dissipates waves in flight, and reset clears them.
- **Code:** effects live in `dist/astra-ronin-waves.js`: three instanced additive meshes (blades, trails, lanes), so at most three draw calls. The choreography is in the pose timeline (`WAVE_COIL`, `WAVE_CUT`, `WAVE_BACK`, `WAVE_CUT2`).

**Tests.** `QA/astra-ronin-wave-test.mjs` covers:
- dash/wave alternation, the five-lane telegraph with hero-sized gaps, and the second row filling the first row's gaps;
- sweep release order and 5 + 4 waves at 30/60/120 Hz;
- one hit in the centre lane, second-row coverage of a single sidestep, and a clean two-step dodge;
- fan spread, dash phasing, building stops and strikes;
- stun, death and reset.

All earlier Ronin suites pass. Desktop/touch dash and guard browser suites pass.

## Cyber-ronin redesign revision 472

The first cyberpunk pass was only a recolour with random circuit traces, and it was rejected. Revision 472 redesigns the finish around the city's real HDR neon bloom (`asset-city-lighting.js`). Emissive values above about 1.5 glow on screen. The pieces are built in `dist/astra-ronin-cyber.js`:
- **Armour:** matte black main plates, satin gunmetal secondaries and a black frame. A subtle dual-tone neon rim light (cyan from one side, magenta from the other) is kept below the bloom threshold so the plates still read as armour.
- **Neon piping:** HDR tubes that follow the actual outlines of selected plates. Magenta on the chest, shoulder caps and wing fins; cyan on the forearms, knees, shins, backpack pods and shield frame. Thirteen piped plates in all, built as wrap-around outline frames after the proportions are reshaped, then merged per joint and material.
- **Accents:** neon magenta crest, chest vents, sigil and scarf knot. A single cyan visor slit replaces the two eyes. Yellow/black hazard stripes on the shoulder skirts, forearm plates and knee guards come from a tiny data texture, so the model still builds in Node.
- **Hard-light shield:** a hex-lattice face with rolling scanlines and flicker inside the black frame, with a magenta diamond sigil on a cyan bar. It flashes with the existing block feedback; shield blocking still uses the unchanged hit shape.
- **Energy katana:** a dark steel blade with a magenta plasma edge and a crossed-plane additive plasma sheath. The sheath breathes at rest, charges through every windup (melee, dash and wave) and blazes through the cut.
- **Scarf:** a tattered crimson techwear scarf with cyan-lit edges, knotted behind the neck. Its two tails are bent in the vertex shader: they hang and twist at rest, stream out behind during boosts, flight and fast lunges, and swing with turns. It casts no shadow and adds no hit shapes.
- **Underglow:** a magenta pool with a cyan ring on the street beneath him, fading out while he flies.

**Budget:** 7,439 triangles and 149 meshes, up from 6,618 and 129. The animation and propulsion budget checks now allow <10,000 triangles and <160 meshes for this finish. Phone performance remains unmeasured.

`QA/astra-ronin-cyber-test.mjs` covers:
- the dressing pieces and their attachment;
- piping coverage, bloom-level neon and matte black armour with the rim light;
- the shield flash, sheath charge, scarf stream and underglow fade.

All Ronin node suites and the desktop/touch dash and guard browser suites pass.

## City Liberation mini-boss revision 474

The Astra Ronin is the Stage 2 mini-boss of City Liberation's first district, at 5:15. It is the same `AstraRonin` class, constructed with these options:
- `arena:{movementBounds,dashBounds}` keeps flight, landing and dashes inside the district (`escortMovementBounds(8)`).
- `navigationNodes` uses the district street grid.
- `hunter:true` means he always senses the hero, and his flight ignores line of sight, so he takes off and crosses the city over the buildings.
- `config` sets 2,600 health and damage scaled for 120 HP heroes (sword 16, overhead 24, dash 22, wave 12).

Combat Testing still uses `COMBAT_ARENA` bounds, line-of-sight flight and the full `RONIN` tuning.

## VANGUARD-07 look — revision 500

The Astra Ronin now wears **VANGUARD / 07**, Ramon Linares' CC0 FORGE real-robot (viewer: `mechas.smallweblab.com/?character=vanguard-07`), rebuilt as an **ultra-low-poly cyberpunk robot**. It is the default in Combat Testing (*Ronin model → VANGUARD-07*) and in City Liberation. The original armour and the private Shogun remain selectable.

- **Model:** `build_starfox.sh vanguard-07 500 40 6 .1` reduces the 27,320-triangle source to 1,805 flat facets.
  - The rifle (its own `rifle.R` bone) is dropped at load.
  - A glowing visor slit and an amber V-crest replace the camera eyes and V antenna that the hull swallowed.
  - The total is 1,681 triangles in one draw call.
- **Palette:**
  - black chassis and gunmetal plates;
  - an electric cyan chest and pack, with a soft glow;
  - magenta lower torso and skirts;
  - amber trim and crest, and cyan eyes and visor;
  - the city's neon rim light.
- **Rig.** The Vanguard rig drives the Ronin's combat joints (`dist/ronin-vanguard.js`):
  - **Mirroring:** the model is mirrored, so the old rifle hand is the Ronin's sword hand and the shield arm stays the shield arm.
  - **Scale:** it is scaled so the head joints coincide (0.528).
  - **Proportions:** while the look is selected, the Ronin joints take the Vanguard proportions: hip height, waist, shoulders, head, and the upper-arm, forearm, thigh and shin lengths. The ankle contact height (`model.ankleHeight`) rises from 0.37 to 1.06 for its big feet.
  - **Animation:** the procedural animation reads limb lengths live, so gait IK, sword swings, guard, dash, flight and defeat all drive the Vanguard frame.
- **Binding:** each Vanguard section (rigidly bound upstream) is bound to its matching Ronin joint. Limb pieces are turned from the Vanguard's A-pose onto the Ronin's rest axes.
- **What stays from the Ronin:**
  - the energy sword stays in the hand;
  - the Ronin's own armour, shield and holo shield face hide;
  - jets, trails, telegraphs and underglow are unchanged;
  - hit boxes stay on the Ronin's joints;
  - wreck snapshots come from the shared `RoninShogun` code, so defeat breaks up the Vanguard body.
- **Switching looks** (`setModelVariant('vanguard'|'original'|'shogun')`): restores the original proportions before another look applies. The saved choice uses a new key (`crossfire.ronin.model.v3`), so the new default wins over older saves.

`node QA/ronin-vanguard-test.mjs` covers:
- the default look and the triangle budget;
- mirroring (sword hand on +x, shield arm on −x);
- the Vanguard proportions and their restoration;
- soles at street level while walking;
- the sword in the Vanguard hand;
- wreck pieces;
- finite joints through an attack.

## UAL2 sword motion — revision 502

The Ronin's sword swings now come from the free Standard pack of Quaternius' **Universal Animation Library 2** (CC0), retargeted onto the Ronin rig. Sources and bake are in `source/ual2/README.md`.

| Attack | Windup | Strike | Follow-through |
| --- | --- | --- | --- |
| Diagonal sweep | `Sword_Regular_A`: gather, rise into the high guard | `Sword_Regular_B`: diagonal cut | B's follow-through |
| Overhead | `Sword_Regular_Combo`: blade raised straight up | Combo's top-down cut | held low in front |
| Wave slash | Combo raise | Combo forehand, then the turn and spinning backhand (one per volley) | Combo finish |
| Boost dash | `Sword_Dash`: draw into a low trailing crouch, held (ping-pong) on the run | B's cut | B's follow-through |

- **How it plays** (`dist/astra-ronin-ual.js`):
  - Each attack maps the clip windows onto its own clock (windup, swing and recovery seconds are unchanged), so hits land on the same gameplay frames as before.
  - The sampled rotations (pelvis, chest, neck, head, both arm chains) and the pelvis height are slerped over the sprung keyed pose.
  - The weight fades in at the start and out through the recovery; it eases out over 0.12 s if a stun cuts the attack short.
  - The keyed timelines still drive the springs, the stance and foot planting, the wings, thrusters and shield underneath.
  - The head is turned back toward the target after the clip sets it.
- **Switch:** `RONIN.swordMotion: 'keyed'` restores the hand-keyed swings alone.
- **Verification:** `node QA/ronin-ual2-test.mjs` checks:
  - the baked data: unit, sign-continuous quaternions, no joint turning more than 1.25 rad between frames;
  - the fades;
  - through the real animation layer: a high guard, a fast cut on the strike frame and a low finish for the sweep and overhead, two fast wave cuts and a fast dash slash;
  - the same strike pose at 30, 60 and 120 Hz;
  - the keyed fallback.
- The existing Ronin suites (animation, mecha motion, dash, wave, guard, buildings, flight, VANGUARD) all pass unchanged.

## Redesign concept finish — revision 507

The VANGUARD-07 look now follows the *Astra Ronin redesign concept* sheet ("a modern samurai of the stars": iconic helmet, fluid cape, energy katana, futuristic armour). The UAL2 animations, the rig, the hit shapes and all combat timing are unchanged. Everything lives in `dist/ronin-vanguard.js` (`VANGUARD_RONIN`).

- **Paint by region:** the source model is mostly one grey, so `paint()` colours each triangle from its Ronin joint, its rest-frame height and its facing.
  - white plates on the chest, pauldrons, forearms, thighs and shins, with silver sides;
  - crimson on the high collar, the waist band, the belt, the knee and lower shin, the pauldron undersides, the forearm cuffs and the feet;
  - a charcoal undersuit on the abdomen, upper arms, the backs of the legs, the hands and the back;
  - a gunmetal helmet.
- **Added pieces,** built into the same single skinned mesh and bound to their joints:
  - a gold V-visor chevron and a tall gold V-crest with a crimson jewel, plus charcoal cheek guards;
  - crimson high-collar plates standing up behind and beside the neck;
  - gold trim: the chest V, the pauldron edges, the forearm and thigh lines, the shin lines and the knee chevrons, laid on the armour surface by ray casts;
  - swept-up white fins with gold edges on the pauldrons.
- **No shield:** the Vanguard's shield (off-forearm triangles more than 0.75 from the bone) is cut away. The off forearm takes a mirror of the sword forearm.
- **Cape:** a tattered crimson cape hangs from the top of the back on the torso joint. The backpack is pressed flat (behind z = −0.8) so the cape drapes over it.
  - It is shaped in the vertex shader from its UVs: it bulges over the back, ripples and folds, swings with turns, and streams behind during boosts, flight and fast lunges. It shares the scarf's `uStream`/`uSway` uniforms, which the animation already drives.
  - Lower down it falls toward gravity (`uDown`, set per render), but never forward through the back.
  - The hem is torn into teeth and splits, with pale tips. The outside carries a gold "Y" crest. A slight self-illumination keeps it crimson in shadow. It casts no shadow and adds no hit shapes.
- **Gold theme:** while this look is selected, `model.setTheme(VANGUARD_RONIN.theme)` recolours the following, and other looks restore `RONIN_NEON` (`dist/astra-ronin-model.js`):
  - the katana's plasma edge, sheath and hilt rings (gold);
  - the sword ribbon;
  - the wave slash (gold blades with a crimson inner rim, gold lanes);
  - the jets (orange-gold);
  - the dash impact ring and streaks;
  - the underglow (crimson pool, gold ring);
  - the rim light (cool and warm).
- **Hard-light ward:** with no physical shield, the shield's hex-lattice face appears only while he guards, faded in by the guard weight and coloured gold. Blocking still uses the unchanged shield hit shape.
- **Budget:** 2,137 triangles in one draw call, plus the 384-triangle cape.

`node QA/ronin-vanguard-test.mjs` now also checks:
- the concept paint, by area: white first, then crimson, with glowing gold trim;
- the mirrored forearms;
- the cape: it follows the look, is driven by the scarf uniforms and hangs toward gravity;
- the gold theme on the blade, sheath and waves, and the neon theme back with the original armour;
- the ward, shown only while guarding.

## Sword knockdown — revision 508 (launches doubled in revision 510)

The Ronin's sword hits now fling heroes as ragdolls. A sweep, an overhead or a dash slash calls `knockHero`. That calls the hero's `knockdown` with a launch away from him and upward, from `RONIN.knockdown`; set `enabled: false` to turn it off.

| Attack | Speed | Lift |
| --- | --- | --- |
| Sweep | 40 m/s | 20 m/s |
| Overhead | 26 m/s | 30 m/s |
| Dash slash | 48 m/s | 18 m/s |

- Heroes without a ragdoll take a shove instead.
- `diagnostics().knockdowns` counts the knockdowns.
- See `source/HERO_RAGDOLL.md` for the ragdoll itself.

## Air slash — revision 511

- **When it applies:** his hero target is 3 m or more above his feet (jumping, flying, or on a roof). The standing sweep and overhead then tilt upward toward the hero, up to 0.9 rad (about 52°).
- **Pitch:** measured from his sword shoulder to the hero's live position during the swing.
- **Animation:** the upper body leans back by 85% of the pitch, so the UAL2 swing arcs up toward the hero.
- **Reach:** for these slashes it is also measured from the shoulder, at `swordRange` × 1.15. A hero high in the air in front of him, beyond the old 12 m reach from his feet, is now hit. One far overhead or behind him is not.
- **Melee or dash:** chosen by ground distance, so a hero in the air or on a roof close by gets an upward slash instead of a dash.
- **Dash cleave unchanged:** it keeps its ground area, so jumping over it still dodges it.
- **Config:** `RONIN.airSlash` = {above, maxPitch, reach, lean}.
- **Test:** `node QA/ronin-air-slash-test.mjs`.

## ASTRA MK-II redesign — revision 514

The default Astra Ronin look ('vanguard') is now **ASTRA MK-II**: purpose-built low-poly armour authored as faceted solids around the combat rig's joints (`dist/ronin-astra-design.js`). It replaces the reduced CC0 FORGE mech body (`VANGUARD-07`), which is still selectable as **VANGUARD-07 — previous look** (`'vanguard-07'`). Both bodies use the same rig and proportions, so animation, IK, flight, ragdoll hits, hit boxes and wrecks are unchanged. Palette: white and light grey armour, deep crimson, dark navy, gold.

- **Head:**
  - A compact navy kabuto with a jutting black faceplate.
  - Two slanted red eyes.
  - One bold gold V-crest rising from a crimson brow jewel, replacing the several thin spikes.
  - Small white fukigaeshi side flaps and a flared white neck guard.
- **Torso:**
  - A broad white chest wedge with a keel, a crimson yoke and a single gold chest V.
  - A separate navy abdomen in two bands, a crimson high collar, and a crimson mantle across the shoulders.
- **Waist:** a navy pelvis, a crimson sash with a gold buckle, a pointed crimson front fauld, and white tassets with crimson hems.
- **Shoulders:** three large plates per side — a white shell swept up at its outer edge, a silver lame, and a crimson sode edged in gold. These replace the spikes and fragments.
- **Arms:** a navy upper arm and elbow, a tapered white gauntlet with a crimson cuff, and a navy fist.
- **Legs:**
  - Broad faceted white thighs and a pointed crimson knee plate with a gold ridge.
  - An angular white shin guard over a navy calf, and a crimson ankle cuff.
  - Large white armoured feet with crimson toe caps and navy soles.
- **Cape (clean style):**
  - Four deliberate zig-zag folds; the mesh has two columns per fold, so the flat shading shows them.
  - A split hem, a thin gold outline, and the V-crest emblem with a diamond jewel.
  - It hangs from the mantle and keeps the old cape's sway and streaming.
  - VANGUARD-07 keeps its tattered cape.
- **Katana:**
  - On the sword node, so the tip, trail and hits are unchanged.
  - A long, slightly curved dark blade with a gold edge that glows a little, a gold tsuba and habaki, a crimson grip and a gold pommel.
  - The old blade, hilt and plasma sheath are hidden with this look.
  - The swing trail runs at 0.38 opacity (0.9 with the other looks) so it does not hide the blade.
- **Budget:** 1,328 triangles for the body plus 147 for the katana, against 2,137 for VANGUARD-07.
- **Test:** `node QA/ronin-astra-design-test.mjs`. `QA/ronin-vanguard-test.mjs` now covers the VANGUARD-07 alternate.

## Heavy flight and a larger shield — revision 515

**Flight with momentum** (`astra-ronin-flight.js`). The kinematic pursuit (instant heading, 60 m/s² acceleration, fixed climb and descent speeds) is replaced by thrust-limited flight with a velocity vector.
- **Thrust:**
  - Horizontal thrust tops out at `flightAcceleration` 11 m/s² and vertical at `flightVerticalAcceleration` 13 m/s².
  - Top speed is still 38 m/s. Climb is limited to 22 m/s and descent to 20 m/s.
  - He reaches top speed about 3.5 s after setting off (5.5 s from lift-off, including the climb).
- **Momentum:**
  - When the hero switches sides he keeps travelling for about 3 s and swings round in a wide arc.
  - He brakes ahead of where he wants to stop: wanted speed is √(2 · `flightBrake` · acceleration · distance), planned at 60% of thrust so there is margin to steer.
- **Landing:**
  - He picks a clear spot about his braking distance away, ahead of him.
  - He glides down toward it, or descends straight down after crossing a tall building.
  - He settles gently, touching down below about 2 m/s.
- **Buildings:** he climbs to clearance before setting off. The clearance check also looks along the stretch his momentum would carry him through.
- **Facing and attitude:**
  - He faces the hero while hovering and turns into his direction of travel at speed, at `flightTurnRate` 1.5 rad/s.
  - Smoothed forward and sideways acceleration are reported.
  - The animation leans him into acceleration, flares him back to brake, sits him up a little in a climb, and banks him with sideways acceleration.

**Larger shield.**
- `RONIN.shieldScale` is 1.8. It scales the shield node: the default look's gold hard-light ward and the original look's physical shield.
- The ward face sits lower as it grows, so it covers him from crest to hips.
- The blocking box centres on the ward face and now matches its drawn size. The old box was 46% wider and 35% taller than the drawing, and would have covered the legs once scaled. The legs and back stay open to fire.

Tests: `QA/astra-ronin-flight-test.mjs` now also covers:
- the acceleration limits at 30, 60 and 120 Hz;
- the slow build to top speed;
- momentum and banking when the hero switches sides;
- braking onto the landing spot and a gentle touchdown.

`QA/astra-ronin-guard-test.mjs` checks the shield scale and that the blocking box matches the ward.

## Pursuit by dashing, patrol — revision 517

The Astra Ronin no longer flies (`RONIN.flightEnabled: false`). `astra-ronin-flight.js` stays as an opt-in module, and `QA/astra-ronin-flight-test.mjs` enables it to keep it covered.
- **Dashing at sight:** he dashes at any hero he can see within `dashRange` 220 (his sight range; it was 70). Each dash covers up to `dashDistance` 70 m, and the three-dash combo chains toward the hero. Between dashes he walks in.
- **Spotting:** when a hero comes into sight (after his spawn-in delay), his attack cooldown drops to `spotDashDelay` 0.35 s and the guard is held off for `spotGuardDelay` 2.5 s, so he dashes first. Outside City Liberation he sees what is in front of him, or a hero who has alerted him by hitting him. As City Liberation's hunter mini-boss he always knows where the player is.
- **Guard:** raised only within `guardRange` 70.
- **Patrol:** with nobody spotted he walks (`patrol.speed` 5.5 m/s) between random clear points 18–55 m from his spawn, pausing 1.2–3 s at each. Once he has seen a hero and lost them, he investigates and searches as before.
- **City Liberation hunter (revision 520):** the mini-boss never patrols. While the hero is out of sight he walks toward the hero's position, refreshed every 2 s, and dashes in once he can see them. Before, he flew in; with flight off, a far mini-boss could otherwise wander without finding the player.
- **Base class:** `Mireguard.update` gained an optional `wander(dt)` hook for the no-target case. Only the Ronin defines it.

Tests:
- `QA/ronin-dash-pursuit-test.mjs` (new): a far hero is closed on by chained dashes at 30, 60 and 120 Hz, never by flight, and hit; spotting leads straight to a dash wind-up; guard range; patrol pace, pauses and area; reset; a hunter walking toward a hidden hero and following them.
- `QA/astra-ronin-dash-test.mjs`: dashes at a hero 100 m away and not beyond his sight range.
- `QA/city-liberation-stages-test.mjs`: the mini-boss dashes in rather than flying.
