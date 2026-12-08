# City Liberation (ROR)

Select City Liberation from the scene dropdown and deploy Volt Rush, Kage, or Luxmancer. Defeat the Siege Walker in the first district and Bastion in the second. The squad director keeps spawning ordinary enemies, Bruisers and drones, from street entrances during both battles.

> **City Liberation Loadout** (`?scene=city-liberation-loadout`, revision 509) is a separate map entry on this city.
> It uses a pre-deployment build and persistent mastery instead of the run progression below; classic City Liberation as
> described here is unchanged.
> See `CITY_LIBERATION_LOADOUT.md`.

## District 1 stages (revision 474)

District 1 runs ten minutes of district time in two stages. `LIBERATION_STAGES` in `city-liberation.js` holds the tuning.

**Stage 1 — Build your foundation (0:00–5:00)**
1. **Small enemy introduction.** Packs `B`, `BD`, `BB` arrive every 15 s, with at most 5 enemies alive. Kills earn credits and XP. The first level-up is held: the XP bar fills and waits.
2. **First mini-boss (1:25).** "MINI-BOSS INBOUND": a random mini-boss arrives where the Elite Bruiser used to come, at 55% of its Stage 2 health (`firstMiniBoss.healthScale`). Basic spawns pause until it falls, and the Siege Walker never enters while it lives. (The Elite Bruiser code remains but is no longer scheduled.)
3. **First power-up.** Defeating the first mini-boss releases a guaranteed pick-one-of-three hero evolution ("First power-up") and pays a 30-credit bounty. The Stage 2 mini-boss is always a different kind from the first.
4. **Enemy surge.** Right after the pick, 12 basic enemies (`BBB`, `BDB`, `BBD`) arrive every 1.6 s, with up to 14 alive. After that, regular packs run until 5:00.

**Stage 2 — Build your identity (5:00–10:00)**
1. **Mini-boss (5:15).** At random, either the **Astra Ronin** or **Pyroclast** (revision 476).
   - **Pyroclast:** flies in from the far side of the district, kept inside its bounds. It has 2,600 health. Hero damage is its attack power ×14: fireballs, tornado ticks and meteors deal 14, the meteor finale 28. Its meteors and tornadoes land on the real rooftops and streets.
   - **Astra Ronin:** enters at the far side of the district. In hunter mode he always tracks the hero and flies in over buildings. His health is 2,600, shown on the boss bar as "ASTRA RONIN · MINI-BOSS". His damage is scaled for 120 HP heroes:

   | Attack | Damage |
   |---|---|
   | Sword | 16 |
   | Overhead | 24 |
   | Dash | 22 |
   | Wave | 12 |

   His waves and heavy sword still damage buildings. Hero abilities target him through `nearby()`. A light trickle of `B`/`D` packs continues during the duel, with at most 3 alive.
2. **Mini-boss defeated.** The kill pays 40 credits and 20 XP, plus a guaranteed pick-one-of-three ("Mini-boss defeated"). Regular packs then resume.
3. **Siege Walker (10:00).** The Walker never enters while the mini-boss lives.

Each beat shows a short centre-screen banner and a stage objective in the HUD title. District 2 (Bastion) is unchanged.

**Round timer (revision 476):** the HUD status line starts with the round's play time (⏱ m:ss). It counts combat time, so it stops while upgrade menus are open. The end-of-run panel repeats it.

**Enemy awareness (revision 476):** ground enemies sense a hero within 70 m in any direction, not only ahead of them. While approaching, every 2.5 s they re-plan their street route toward the hero's current position if the hero has moved more than 24 m from their goal. Drones already chase the nearest hero after their ingress. In the stage test, after the hero teleports across the district, the mean enemy distance falls from 80 m to 15 m in 30 s.

Reinforcements enter on the opposite side of the district from the hero:
- **Spawn points:** street-edge entrances that lie across the district centre from the hero. Edges that are only just past the centre are excluded: an edge must reach at least 35% of the deepest far-side edge's depth. If the hero stands within 12 m of the centre, any edge counts and the farthest come first.
- **Variety:** successive packs step around that far side, so they arrive from different streets.
- **Travel pace:** ground units cross town at 7 m/s and slow to their normal combat walk within about 50–85 m of the hero.
- **Recycling:** a far unit (over 100 m away and at least 30 s old) is recycled only after 10 unseen seconds in which it closes less than 8 m. Units that are still approaching are left alone.

From the hero start at (0, 96), packs enter 165–213 m away. In a measured run they open fire about 26 s into the district.

Assault Sentinels are no longer part of City Liberation; they remain available in Combat Testing.

## Progression and economy

Robots award both XP and credits. Bruisers grant 7 XP and 4 credits. Drones grant 10 XP and 6 credits on defeat, including disabling their flight. A district boss grants 60 credits. The first level costs 24 XP and each subsequent threshold increases by 12. Each level pauses the simulation for three distinct evolutions for the selected hero. Matching an owned synergy tag makes an eligible card 1.7 times as likely to be drawn. Sun consumers require Second Sun or Flashpoint. Late drafts offer the remaining eligible cards as the unique pool runs out.

The supply depot stands at the central street intersection. Follow its mint beacon and the distance on the HUD. Within 10 m press **B** or click the depot button. **I** opens inventory anywhere. Combat, projectiles, cooldowns and district timers pause while a menu is open. Leaving the menu restores play. Standing at the depot during combat gives ordinary damage protection only.

Five distinct items are drawn per shop. Common, rare and legendary items cost 25, 45 and 70 credits. A purchased slot stays sold out until the next refresh. A refresh costs 10 credits initially and each paid refresh raises that price by 5. The next district gets a fresh shop and the starting refresh price. Defeating the Walker also opens a three-relic draft. All holdings carry forward. Starting a new mission clears them.

## Builds and tuning

The complete card definitions, descriptions, prices, rarity and stacking formulas live in `dist/liberation-catalog.js`. The roster totals 12 Volt evolutions, 13 Kage evolutions, 14 Luxmancer evolutions, 25 items and 5 relics. Evolutions and relics are unique. For items, the card gives the total benefit at the next rank. Chance effects cap at certainty before applying their proc coefficient. All heroes start with 5% base critical chance. Critical hits deal double damage.

- **Living Power Grid.** Beam a robot within 26 m of an orb. Power Grid supplies energy, Mitosis splits a full recharge, and Orbital Current damages enemies between linked orbs. A Sky Strike can discharge the whole network. Feedback Circuit restores energy on critical hits.
- **Blade Factory.** Stop a Laser Star in a lane, then throw blades through it. Blade Foundry redirects copies. Grinding Singularity gathers small enemies. Dash through the star with Crosscut to send grinding fields in opposite directions. Projectile splitting, piercing and critical fragments extend the attack.
- **Solar Apocalypse.** Cast Sunlance from a Consecration field. An impact seeds a miniature sun. Thread a later lance through the sun for extra size and damage. Judgment and Overflow Reactor convert overkill into separate blasts. Volatile Core adds a max-health explosion. Secondary Amplifier increases the item damage.

`liberation-build.js` owns purchases, draft eligibility, XP and inventory. `liberation-events.js` defines run-local event dispatch and attack classification. `liberation-combat.js` routes tagged activations, native and generated hits, crits, kills, status events and movement into item mechanics. `liberation-evolutions.js` binds those events to hero-specific mechanics. The native hero controllers report casts and projectile contacts. The damage router still applies the existing boss component and armor rules. Area effects select at most one contact per boss. Chain effects may separately hit exposed weapons. Execution Engine applies to ordinary enemies.

## Initial balance and implementation limits

The Walker enters at 10:00 of district combat time, after the Astra Ronin mini-boss. Bastion arrives 8:10 into the second district. Boss fights, menu time and travel make actual run length variable. Enemy pressure follows district time and squad caps. Hero damage output never adjusts enemy health. A scripted run with one kill opportunity every eight seconds reached its first power-up at 89 seconds (just after the elite) and level 5 by five minutes.

Generated effects have a five-generation ancestry limit, a 160 generated-hit budget per simulation update, 64 homing projectiles, 24 persistent fields, and at most seven satellite orbs beside the original orb. A generated effect cannot re-enter its own ancestry. Repeated Luxmancer shots use the regular projectile controller. Echoed melee and sustained beams use a single spectral sweep. Echoed dashes leave the player in place. Stored kunai copies and fragments home toward visible targets. Miniature suns and satellite orbs use pooled lightweight visuals. Closed Circuit tests the enclosed horizontal polygon. The model does not simulate electrical conduction through terrain.

## TITAN-06 mini-boss — revision 489

The mini-boss pool is now the Astra Ronin, Pyroclast and **TITAN-06**, the cyberpunk super robot. It is picked at random at 1:25 (first mini-boss, 55% health) and in Stage 2, never the same kind twice in a run.

- **Entrance:** it drops in at the far street spawn and lands with a knock-back shockwave and a Taunt.
- **Movement:** it walks or runs through the streets, steering round the blocks and the arcology, and step-turns on the spot.
- **Tuning:** 3,200 health and `heroPowerScale` 10.
- **Rest of the fight:** see `source/TITAN_BOSS.md`.

## DREADNOUGHT mini-boss — revision 501

The mini-boss pool is now the Astra Ronin, Pyroclast, TITAN-06 and the **DREADNOUGHT** battleship (`LIBERATION_STAGES.dreadnought`). It is picked at random like the others.

- **Entrance:** it descends from the sky 55 m from the player, towards the far-side street, at the bearing with the lowest roofs under its hull.
- **Altitude:** its keel stays 5 m above every roof, the arcology's 88 m cap included.
- **Weapons:** turrets, missile ripples and the keel ion cannon.
- **Drones:** it drops lower to launch up to three combat drones of its own. They sit outside the pack cap and pay the drone reward.
- **Tuning:** 3,800 health and `heroPowerScale` 10, giving turret bolt 4, missile 13, beam 15 per tick and crash 30.
- **Rest of the fight:** see `source/DREADNOUGHT.md`.

## Skitters — revision 497

Skitters, the wall-climbing melee hunters, now hunt the player in City Liberation (`LIBERATION_STAGES.skitters`).

- **Early start:** the first enters 20 s into Stage 1. Another follows every 26 s, shrinking by 1.5 s per minute down to 15 s, while fewer than the cap are alive.
- **Caps:** 2 alive in Stage 1, 3 in Stage 2 and 4 in the second district. The caps are their own: Skitters never take Bruiser pack slots, and the surge's end check ignores them.
- **Entry:** at a district-edge street 45–120 m from the player, out of the player's line of sight where possible. If no edge qualifies, they enter at the nearest far-side edge.
- **Perfect awareness:**
  - each Skitter faces the player and locks onto them the moment it spawns;
  - the lock has unlimited range and holds through walls and dash phasing, and it never switches target;
  - it runs straight at the player, climbs over any building in the way (the arcology excluded), leaps off roofs after them, claws (16) and pounces (22).
- **Health and kills:** health is scaled to 70% in Stage 1 like the Bruisers, and Kage's dash takes half. Kills pay the street-enemy reward. A dead Skitter re-enters later from the pool of four.
- **Targeting:** hero abilities and evolutions target Skitters like other street enemies, because they are run actors.

The model and behaviour are in `source/SKITTER.md`.

## Verification

- `node QA/liberation-synergy-test.mjs` exercises the three combined builds, resource feedback, relic triggers, recursion limits and boss damage routes for two loadouts per hero.
- `node QA/city-liberation-test.mjs` uses the actual enemy pools, drone physics, district director and Walker components to cover spawns, pacing, menus, boss transitions and reset.
- `node QA/city-liberation-stages-test.mjs` plays District 1's stages: introduction cap and held level-up, the first mini-boss (reduced health, spawn pause, no repeat in Stage 2), first power-up, surge size, Stage 2, the DREADNOUGHT descending over the district (roof clearance, carrier drones, crash), the Ronin flying in from 165 m, scaled Ronin damage, trickle cap, the Walker waiting for the Ronin, the mini-boss reward and reset.
- `node QA/city-liberation-skitters-test.mjs` covers the Skitters:
  - the early first spawn and the spawn distance and line of sight;
  - the immediate lock on the player, facing them on spawn, closing in, and keeping the player through dash phasing;
  - following a relocated player across the district and clawing them;
  - the Stage 1 and Stage 2 caps and the separation from the pack cap;
  - kills routed through the run, never the Siege Walker, with the reward and re-entry;
  - reset.
- `node QA/luxmancer-test.mjs` covers native casts, Solar Blink, sustained inputs, repeated locks and Communion reserves.
- `node QA/liberation-browser.cjs` selects each hero in Chromium, opens the run inventory and depot, buys, refreshes and chooses an evolution. Serve the game locally and set `GAME_URL` if the server is elsewhere than port 8234.
- Wave Defense, kunai, Laser Star, Ball Lightning and boss suites remain independent regression checks.

Instrumented encounters verify damage routing. Human 15–25 minute runs, late-run handheld frame times, and the frequency of affordable shop visits need playtesting.

## Zenith Arcology — revision 483

An indestructible cyberpunk megastructure (`dist/liberation-arcology.js`) stands over the (0, 0) crossroads, about 96 m ahead of the hero start.

**Footprint and the street**
- Its four 5 × 5 m legs stand in the four empty city cells around the crossroads.
- Both streets and the supply depot stay open underneath. The decks are rings around an open atrium, so the depot's beacon rises straight through the middle.
- Nothing solid sits in a street corridor below 15 m.

**Levels (deck tops)**

| Level | Height | Size / note |
| --- | ---: | --- |
| Plaza | 18 m | 44 m square ring |
| Gallery | 30 m | 34 m ring |
| Crown | 42 m | 24 m ring |
| Halo | 56 m | 28 m ring; Kage's jump-up vantage |
| Crown block | 84–92 m | armoured; fins and an antenna mast above |

**Routes on foot.** Every step is 0.43 m; heroes step up 0.46 m.
- Spiral stairs (seven flights) wind round the NE and SW legs from the street to the plaza. They have no guardrails (removed at the user's request), so fast heroes have to ease off at the corners; `QA/liberation-arcology-test.mjs` steers with analog input that eases near each turn.
- Switchback stairs on the north side climb plaza → gallery → crown.
- Kage can shortcut with jumps (12.5 m single, 22 m double) and wall jumps.

**Rooftop links**

| From | To | Roof height | Link |
| --- | --- | ---: | --- |
| Plaza | B02 | 18 m | flat bridge |
| Plaza | B03 | 21 m | stairs |
| Plaza | B05 (west) | 24 m | stairs |
| Plaza | B08 (east) | 24 m | stairs |
| Gallery | T8 | 39 m | sky-stair |
| Crown | T11 | 42 m | skywalk |

**Cover:** low blocks on the plaza and gallery.

**Collision and enemies**
- **Collision:** 390 ordinary physics sections flagged `indestructible`. `damageChunk`, `queueDetach` and `detach` ignore them, and none is a column, so building-collapse checks never apply. Hero movement, shots, sight lines and enemy pathing therefore treat the arcology as solid.
- **Rendering:** the city batches never draw these sections. The art takes 23 draw calls:
  - instanced armour, deck, stair and glass boxes with world-space panel seams;
  - cyan and magenta bloom strips;
  - ten animated holograms;
  - two rotating halo rings and blinking beacons.
- **Flyers:** a 44 m pseudo-building in the wave controller's building list makes drones and the flying Ronin climb over the structure.
- **Skitters:** the structure is excluded from their climbable boxes.
- **Bruisers:** decks count as rooftops, so the existing rule applies: they target a hero up there only once engaged or hit.

**Luxmancer and the Rift Warden** walk with `rift-player.js`, which previously could not climb steps. It now steps onto surfaces up to 0.46 m high, looking ahead as far as its collision sweep reaches. It also splits long frames into ≤ 0.3 m sub-steps, so a slow frame cannot skip a step. In the live game, Luxmancer walks the plaza → gallery stair to 30 m; Volt and Kage do too.

**Verification**
- `node QA/liberation-arcology-test.mjs`:
  - **Clearance:** streets and depot clear.
  - **Indestructible:** sections survive point-blank 10⁶-power impacts and detach requests.
  - **Walking:** Volt's `RunnerMotion` and Kage's wall-run-less body walk nine waypoint routes at 30/60/120 Hz — both spirals, plaza → gallery → crown, the skywalk and all five rooftop links.
- `node QA/liberation-arcology-enemies-test.mjs` runs a 45 s surge against a hero on the plaza deck:
  - no Bruiser or drone enters the structure;
  - ground units close to about 21 m beneath the hero, and enemies fire;
  - every section stays intact.

## Title cinematic staging — revision 485

The opening title (`DefenseTitle`, shared with Wave Defense) used to stage the Walker at the crossroads (0,0), which is now
the centre of the Zenith Arcology. In City Liberation the title now stages the fight at the Walker's boss home (0,48)
on the avenue between the arcology and the hero start. Violet starts at (-17,31,54), Volt at (3,0,68) and Rift at (-3,0,30),
all on open streets.

- **Patrol centre.** The CPU heroes' patrols centre on (0,48) while the title runs (`TITLE_STAGE.patrol`):
  - Volt loops the streets at x = ±24, z = 24–72 (`runnerRoute`).
  - Violet orbits (0,48) at 18 m radius and 31 m altitude.
  - Rift hops between the six roofs nearest (0,48).
  Previously Volt's patrol waypoint (12,12) left him stuck on the arcology's NE leg, and Violet's orbit ran through the
  arcology's gallery level. Pressing Start (`enter`) restores the default patrols. Wave Defense staging is unchanged.
- **Wide shots.** Towers of 30–42 m flank the Walker's home, so wide shots sweep ±0.3 rad (`orbitSpan` 0.6) looking up the
  avenue from the hero-start side, with the arcology behind the Walker. They also use the same obstruction pull-in as the
  hero shots and the drag orbit, so the camera never sits inside a building.

## Luxmancer Communion recharge audio

Solar Communion now plays the user-supplied **Freesound community — FX Light** clip ([Google Drive source](https://drive.google.com/file/d/1mjn0KR7W5M197TmmkILb7qFia9rVsiOk/view?usp=drive_link), original filename `freesound_community-fx-light-90387.mp3`), replacing the earlier Dragon Studio holy-spell clip. The runtime copy is `dist/audio/sfx/luxmancer-recharge.mp3`, in the ignored private-audio directory; it is a 9.816-second stereo 48 kHz MP3, loaded as `?v=2` so browsers drop the old file, and it is not committed to public GitHub. Confirm the Freesound item's licence before publishing a build.

The sound begins with Communion's gathering windup rather than waiting for the first energy gain, loops for the whole channel, and fades on release, sprinting, losing ground, knockdown, input clear, hero exit or reset. `HoldSound` now accepts an optional `loop` flag for this kind of held ability; ordinary one-shot charge sounds are unchanged.

Verification: `node QA/luxmancer-recharge-sound-test.mjs` exercises the real Communion controller and every sound transition, and `node QA/hold-sound-test.mjs` covers lazy loading, restart suppression, fade-out, mute preference, looping and blocked playback. Browser decoding verified the supplied file's duration, channel count and sample rate.
