# City Liberation Loadout — revision 509

A separate map entry, **City Liberation Loadout** (`?scene=city-liberation-loadout`). It reuses City Liberation's city,
districts, enemy waves, Siege Walker, Bastion, mini-bosses and heroes. The roguelike run progression is replaced by a
build chosen before deployment and a persistent per-hero mastery track. Classic City Liberation (`?scene=city-liberation`)
is unchanged: it still has XP, levels, credits, the depot shop, evolutions and random upgrade drafts.

## Mode separation

| | City Liberation | City Liberation Loadout |
|---|---|---|
| Scene id | `city-liberation` | `city-liberation-loadout` |
| Run build | `LiberationBuild` (XP, credits, shop, relics) | `LoadoutBuild` (HP and kills only) |
| Combat layer | `HeroEvolutionCombat` (run items, evolutions) | `LoadoutCombat` (variants and passives) |
| Mission UI | `LiberationUI` (depot, inventory, drafts) | `LoadoutLiberationUI` (build strip, mastery results) |
| Briefing | hero picker and tutorial | "Build loadout" opens the loadout screen |
| Persistence | none | `localStorage['crossfire.cityLiberationLoadout']` |

`battle.js` sets `loadoutMode` from the scene id; `liberationMode` covers both scenes, so the shared map, waves and
bosses run the same code. `CityLiberation.start(id, hero, loadout)` picks the build and combat layer. The loadout
modules load only on the loadout scene (dynamic imports).

## Files

- `dist/loadout-catalog.js`: data for heroes, abilities, variants, passives, defaults and mastery tiers. It also holds
  build ideas. Adding a variant or passive starts here.
- `dist/loadout-store.js`: persistence (versioned save, migration, repair), validation and mastery/stat records.
  Also unlock checks and catch-up.
- `dist/loadout-run.js`: `LoadoutBuild`, `LoadoutSession` (the equipped build and this mission's mastery) and
  `LoadoutCombat` (damage modifiers, per-unit flags, decoys, kill and mastery credit).
- `dist/loadout-volt.js`, `dist/loadout-kage.js`, `dist/loadout-lux.js`: each hero's variant and passive behaviour,
  installed by `dist/loadout-heroes.js`.
- `dist/loadout-ui.js`, `dist/loadout.css`: the loadout screen and the in-mission strip and results.
- Controllers read `hero.liberation.loadout` through small hooks: `speedster.js`, `runner-energy.js`,
  `runner-storm.js`, `circuit-breaker.js`, `thunder-punch.js`, `ninja-hero.js`, `ninja-motion.js`, `kunai-marks.js`,
  `kage-attacks.js`, `laser-shuriken.js`, `luxmancer.js`.

## Loadout rules

- **Hero:** Volt Rush, Kage or Luxmancer. The screen shows each hero's portrait, description, identity, resource,
  movement and mastery summary, plus build ideas.
- **Abilities:** exactly **2 basic abilities and 1 ultimate**. A third basic is refused with a notice, and
  **Deploy** stays disabled until the build is complete.
- **Variants:** one variant per selected ability. The default is always available. Mastery II and III unlock from that
  ability's mastery: 350 / 1000 for basics, 250 / 700 for ultimates.
- **Passives:** exactly **2 passive perks**, from 8 per hero. Three per hero are open from the start; the rest unlock
  from mission milestones. Passives describe behaviour and never name or buff a specific ability.
- **Locked items** stay visible, with their requirement and current progress.
- `validateLoadout` repairs any saved or hand-edited build to the nearest valid one: duplicates, other heroes'
  abilities, unknown ids, and locked variants or passives.

## Gating in combat

An unselected ability cannot be used. The controller refuses its input and drops any queued request; its touch button
and hotkey legend entry are hidden. The mission strip under the HUD lists the build, each variant and the live
passive states (stacks, cooldowns, ultimate readiness). Pressing `I` opens nothing and never pauses.

## Abilities and variants

Each variant changes how the ability plays (targeting, shape, timing or follow-up), not just its numbers. Full rules
are in each variant's `change` text in `loadout-catalog.js`, shown on the loadout screen.

### Volt Rush
- **Lightning Beam** (basic, hold LMB/F): Focused Conduction / Chain Conduction [350] / Voltage Break [1000]
- **Welding Beam** (basic, hold R): Arc Welder / Thermal Breach [350] / Conductive Weld [1000]
- **Ball Lightning** (basic, V): Storm Orb / Mobile Storm [350] / Static Trap [1000]
- **Circuit Breaker** (basic, E): Circuit Breaker / Relay Marks [350] / Grounding Spike [1000]
- **Sky Strike** (ultimate, Z): Sky Strike / Stormfront [250] / Judgment Bolt [700]
- **Thunder Punch** (ultimate, C): Thunder Punch / Thunderclap [250] / Capacitor Fist [700]

The code calls Ball Lightning "ULTIMATE", but here it is a basic. Its 16 s cooldown and charge cost fit a basic slot
next to Sky Strike and Thunder Punch.

### Kage
- **Kunai** (basic, LMB/F): Kunai Volley / Piercing Kunai [350] / Marked Kunai [1000]
- **Laser Star** (basic, RMB/G): Laser Star / Ricochet Star [350] / Phantom Anchor [1000]
- **Shadow Strike** (basic, Shift dash): Shadow Strike / Execution [350] / Phantom Step [1000]
- **Slash** (basic, R): Focused Slash / Sweeping Cut [350] / Precision Cut [1000]
- **Shadow Arrival** (ultimate, Q): Shadow Arrival / Shadow Ambush [250] / Death Mark [700]

Kage's ultimate is the existing Q teleport behind a 3-mark target. In this mode it becomes a full ultimate:

- Every Kage hit adds marks.
- The arrival strikes as he lands: a 450 backstab, plus 180 to anything within 3.2 m.
- Ambush hits all enemies within 8 m at 70%, staggers them and spreads marks.
- Death Mark deals ×1.6 (×0.8 to bosses) and opens a 1 s follow-up window.

### Luxmancer
- **Sunlance** (basic, hold LMB/F): Sunlance / Piercing Light [350] / Solar Sweep [1000]
- **Sunburst** (basic, hold RMB/G): Sunburst / Solar Mine [350] / Nova Impact [1000]
- **Light Volley** (basic, hold E): Homing Comet / Cluster Comet [350] / Focused Comet [1000]
- **Sunfall** (ultimate, Q): Sunfall / Solar Cataclysm [250] / Solar Singularity [700]

Luxmancer had no ultimate (the Solar Disc sits behind a disabled flag), so **Sunfall** is new for this mode:

- **Cost and timing:** 35 energy, 22 s cooldown. The pillar lands 1 s after the cast.
- **Damage:** 850 in a 9 m radius, with half damage at the edge.
- **Key:** Q, or V if the Solar Disc flag is ever turned on.
- **Variants:** Cataclysm leaves a burning field; Singularity is a single-target beam.

## Passives

Starters are open from the start; the others unlock at a milestone earned with that hero.

- **Volt Rush:**
  - Starters: Momentum Engine, Kinetic Recovery, Rapid Response.
  - Unlockable: Afterimage (120 kills), Electromagnetic Disruption (300 kills), Living Battery (1 mini-boss),
    Fail-Safe (3 mini-bosses), Overclock (1 district).
- **Kage:**
  - Starters: Aerial Master, Shadow Rhythm, Hunter's Focus.
  - Unlockable: Ninja Momentum (120 kills), Smoke and Mirrors (300 kills), Clean Execution (1 mini-boss),
    Chain Assassin (3 mini-bosses), Vertical Advantage (1 district).
- **Luxmancer:**
  - Starters: Solar Reserve, Solar Efficiency, Radiant Positioning.
  - Unlockable: Light Absorption (120 kills), Thermal Feedback (300 kills), Radiant Armor (1 mini-boss),
    Last Light (3 mini-bosses), Solar Overload (1 district).

Volt's requested "Circuit Breaker" passive is named **Fail-Safe** here, because Volt already has an ability called
Circuit Breaker and passives must not name abilities.

## Mastery

Mastery is earned per hero and per ability, from what the ability really does through the game's damage router:

- **Damage:** 1 point per 20 damage dealt (×1.25 against elites, mini-bosses and bosses).
- **Per-enemy cap:** each enemy life is worth at most its own health in damage mastery. Standing on one target
  (bosses included) cannot farm points.
- **Kills:** street robot 4, drone or Skitter 6, elite 15, mini-boss 50, boss 100. Credited once per enemy life.
- **Multi-target:** +6 when one cast hits 3 different enemies.
- **No credit for:** another hero's abilities, or abilities that are not equipped.
- **Catch-up:** at mission end, each unequipped ability gets 25% of the average mastery the equipped abilities earned
  that mission. Unused abilities still progress, but slowly.
- **Saving:** mastery is written when the mission ends, when the hero is restarted, and when the page is hidden.
  Each commit writes only new progress, and changing the loadout never touches mastery.

Mission milestones (kills, mini-bosses, districts, deployments, cities liberated) are also stored per hero and unlock
passives.

## Persistence

The save is versioned (`version: 1`) and keyed per hero (`heroes.<id>.{loadout, mastery, stats}`), plus `lastHero`.
It is loaded defensively:

- Corrupt JSON starts clean.
- Unknown heroes and other heroes' abilities are dropped.
- Negative or non-numeric values are clamped to 0.
- Invalid saved loadouts fall back to the hero's default.
- If storage throws (private mode, blocked site data), the game keeps working in memory.

## Restarts

**Redeploy** restarts with the same build. **Change loadout** returns to the loadout screen on the last hero. Each
start creates a fresh session and combat layer and disposes the previous hero handler, so passives and modifiers never
stack across restarts. The browser test checks this.

## Heroes not included

Violet and Rift are not in City Liberation's roster: they only appear in Wave Defense, and neither has the HP model the
liberation run uses. City Liberation Loadout ships the three City Liberation heroes, and each one deploys with a valid
default loadout.

## Verification

- `node QA/liberation-loadout-store-test.mjs` covers:
  - the catalog shape;
  - loadout validation and repair;
  - persistence and migration;
  - mastery caps, kill credit, unlocks and catch-up;
  - passive unlocks.
- `node QA/liberation-loadout-combat-test.mjs` covers:
  - mode separation;
  - every Volt variant and passive;
  - Kage arrival, ambush, death mark, execution, slash, pierce, hunter's focus, chain, smoke and rhythm;
  - Lux Sunfall variants, comet rules, efficiency, reserve, armor, thermal, last light, absorption and mines;
  - no stacking after restart.
- `QA/liberation-loadout-browser.cjs` runs in Chromium with a static server and covers:
  - map entry and briefing;
  - loadout screen slot limits, deploy validation, and locked variants and passives;
  - deploy with no XP, credits or shop;
  - gating of controller input, buttons, hotkey legend and Lux hint;
  - mastery through the real damage router, then the results screen and the save;
  - Redeploy without stacking, and Change loadout;
  - Kage and Lux default builds, and the Sunfall cast.
- The classic suites still pass: `city-liberation-test`, `city-liberation-stages-test`, `liberation-synergy-test` and
  `liberation-browser.cjs`.

Balance is a first pass and has not been playtested on hardware.

## Combat Testing loadouts — revision 513

Combat Testing has a **Loadout (all unlocked)** button for Volt, Kage and the Luxmancer. It opens the same builder for the arena's hero only.
- **Builder:** every variant and passive is unlocked and there are no mastery bars. **Apply** puts the build on the hero straight away.
- **In the arena:** the same gating, variants and passives as City Liberation Loadout. The player's hits go through the build's combat layer (`TestingLoadout` in `dist/testing-loadout.js`, which stands in for the City Liberation run).
- **Panel:** shows the applied build.
- **Spawn / Reset** restarts it fresh on the same hero.
- **Full kit** removes it.
- **Changing hero** drops it.
- **Saving:** builds are kept under `crossfire.combatTestingLoadout` (`UnlockedLoadoutStore`). Nothing done in testing touches City Liberation Loadout mastery, stats or unlocks.
- **Health passives:** passives that work on the hero's City Liberation health (evasion, damage reduction, healing) have no hero health to act on in Combat Testing.
- **Test:** `QA/testing-loadout-browser.cjs` (Chromium with a static server).
