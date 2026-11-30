# DREADNOUGHT battleship boss — revision 501

A 59 m battleship that descends from the sky, fights with several weapon systems at once and launches combat drones from its hangar.

- **Combat Testing:** the enemy preset **DREADNOUGHT — battleship boss** (or `?scene=testing&enemy=dreadnought`).
- **City Liberation:** the fourth mini-boss kind.

## Model (`dist/dreadnought-model.js`)

- **Hull:** Quaternius' CC0 "Imperial" capital ship (`source/quaternius/README.md`), 2,642 triangles, scaled ×3.2 to 59 × 25 × 10 m.
- **Look:** a shader recolours the pack's purple atlas into the TITAN-06 palette:
  - greys map by brightness onto shadow → navy armour → steel → pale steel;
  - purple trim lines and the outlines of purple panels glow magenta. Each texel looks 3.5 texels out to find whether it is on an edge. Panel interiors stay a deep plum;
  - a cyan rim and a little self-lighting keep the dark hull readable against the night sky;
  - the neon reddens and flickers as it dies; hits flash the hull.
- **Added hardware (about 1,400 triangles):**
  - four ventral twin turrets: yaw housing, pitching barrels, magenta lens;
  - two dorsal VLS blocks with hinged hatches and a glowing 2 × 5 cell grid;
  - a keel ion cannon: housing, neon keel strip and a barrel that pitches onto its target;
  - ventral hangar doors (bomb-bay style) over a lit bay with guide strips and a red launch lamp;
  - three stern thruster mouths with plumes and four cyan lift jets;
  - blinking running lights.
- **Total:** about 4,020 triangles.

## Behaviour (`dist/dreadnought.js`, tuning in `dist/dreadnought-config.js`)

- **Arrival:**
  - It descends from 190 m above its station over 8.5 s (ease-out) with its lift jets blazing.
  - A target ring marks the street below, and smoke kicks up as it nears the ground.
  - It settles with a downwash shock that knocks back heroes on the ground under it.
- **Station keeping:**
  - The hull centre holds 46 m above the street, and the keel (turrets included) stays 5 m clear of every roof within half a hull length (the City Liberation arcology counts at its 88 m cap).
  - It holds 30 m (horizontal) from its target, bow on.
  - Every 0.6 s it re-picks the bearing round the target with the lowest roofs underneath, so it does not park over the arcology or a tower when a street is free.
  - It banks into turns, bobs, and stays inside the arena or district bounds.
- **Turrets:**
  - The four turrets track the target independently with lead.
  - Each fires three-round bursts (every 3.2 s, every 2.2 s at battle stations) when it has a clear line.
  - Bolts damage buildings they hit, and Rift's portals can send them back into the ship.
  - Each turret has 900 health of its own. Damage to it also counts against the hull. A destroyed turret goes dark, droops and stays silent until reset.
- **Main attacks** take turns after 3.2–5 s rests (2–3.2 s at battle stations), never the same one twice running:
  - **Missile ripple:**
    - The VLS hatches open and 6 micro-missiles (10 at battle stations) climb out.
    - They dive on points marked by red rings round the target: the first leads the target, the rest scatter within 9 m.
    - Each blast has a 4.6 m radius, and missiles that land on roofs damage the building.
  - **Keel ion cannon:**
    - It turns bow-on and the barrel pitches down onto the street.
    - A 2.3 s charge shows the charge bloom and a sight line.
    - The beam then fires for 4.6 s (6.4 s at battle stations), sweeping after the target at 13 m/s (17 m/s). Before revision 522 it was 2.8 s (4 s) at 7.5 m/s (10 m/s). It burns through any building in its path and leaves scorch marks.
    - Heroes are hit near the burn point and anywhere along the beam itself.
    - **Counter:** hitting the keel cannon while it charges (×2.6 damage) builds an overload. At 6% of max health the shot blows up and the ship is stunned for 3.2 s: it drifts and lists, and its batteries fall silent.
  - **Drone launch:**
    - The ship drops to 31 m (roofs permitting) and opens its hangar.
    - It launches up to 2 combat drones (never more than 3 of its own alive, 4 at battle stations). They fly down to 16 m round the target and fight like the preset drones.
    - The open hangar takes ×2.2 damage. The bay then closes and the ship climbs back.
    - The first launch waits 9 s after arrival; then the hangar recharges for 14 s.
- **Weak points (damage multipliers):** hull and prow ×0.55, bridge dome ×1.4, stern engines ×1.25, turrets ×1, keel cannon ×1 (×2.6 charging), open hangar ×2.2. Heroes on the ground aim at the nearest exposed point on its underside (the open hangar, the charging cannon, a live turret or the keel).
- **Battle stations** at 40% health: faster turrets, larger ripples, longer and faster sweeps, one more drone, brighter neon.
- **Destruction:**
  - Burning, it noses over and falls while drifting forward, with chain explosions along the hull, smashing whatever buildings it reaches.
  - It crashes with three large blasts that damage the city and knock back heroes on the ground.
  - The wreck burns, then sinks out of sight after 7 s.

## Integration

- **Combat Testing** (`dist/combat-testing.js`):
  - The ship spawns 20 m behind the arena centre, facing the heroes.
  - Its four carrier drones (`evac-raider-carrier-drone-*`) join `flightDrones`, so they are updated, wrecked, disabled and targeted like the preset drones. Their ids keep the battleship's own bolts from hitting them.
  - The boss HUD reads **DREADNOUGHT**, and Violet's barrier blocks its fire like the Titan's.
- **City Liberation** (`dist/city-liberation.js`):
  - `LIBERATION_STAGES.miniboss.kinds` gains `dreadnought` (3,800 health, `heroPowerScale` 10).
  - It comes down 55 m from the player towards the far-side street, at the lowest-roofed bearing.
  - After `heroPowerScale`, hero damage is: turret bolt 4 (+2 splash), missile 13, beam 15 per 0.3 s tick, downwash 5, crash 30.
  - Its three carrier drones are its own pool, outside the street packs and their cap. They count as run actors, so hero abilities target them and kills pay the drone reward.
- **City damage:** `dreadnoughtImpact` in `battle.js` hits the city at power 34 with camera shake.

## Verification

- `node QA/dreadnought-test.mjs` (real GLB, real combat drones in a physics world) covers:
  - the model's size and hit parts;
  - the descent and downwash;
  - station keeping and roof clearance over an 80 m tower;
  - turret bursts and turret kills;
  - the missile ripple with its rings and building hits;
  - the cannon charge, sweep, burn-through and overload;
  - the drone launch: deploy height, hangar weak point, ingress, cap and cooldown;
  - weak-point multipliers and battle stations;
  - the crash, sinking and reset.
- `node QA/city-liberation-stages-test.mjs` plays the DREADNOUGHT mini-boss in District 1: descent within sight, keel clear of the roofs, bounds, scaled damage, carrier drones and their reward, defeat and crash, and reset.
- `node QA/dreadnought-browser.cjs` (static server on port 8765) runs the live Combat Testing page:
  - the HUD and hero targeting;
  - the descent and each attack, with screenshots;
  - the turrets, the drone launch, and the crash and respawn;
  - timed fights against CPU Volt, Kage and Violet;
  - no browser errors.

## Heavy flight — revision 505

The battleship now flies like something massive (`DREADNOUGHT.move`).

- **Thrust and braking:** capped at 1 m/s². It plans its braking (v² = 2ad), so it eases onto station instead of overshooting. Top speed is 6 m/s.
- **Turning:** the turn rate builds up and dies away at 0.07 rad/s², to at most 0.16 rad/s. Climbs accelerate at 0.9 m/s², to at most 3.5 m/s.
- **Feel:** it leans into turns and dips its bow under acceleration, slowly, and bobs on a slower swell.
- **Keel cannon:** the barrel now traverses ±0.6 rad, since the hull turns slowly; the aim phase can last 2.6 s.
- **Building avoidance:**
  - The hull's footprint is its real oriented 59 × 25 m rectangle, not a circle.
  - It samples its path 7 s ahead and starts climbing early for roofs it will pass over.
  - Towers more than 10 m above its cruise height (`climbOver`), such as the arcology, are steered round instead. If its path meets one, it brakes so it could stop short, and a sideways push slides it round.
  - Buildings within 14 m of the hull that it could not clear at its present height push it away.
  - The old "pop up over the roof" floor is now only a safety net.
- **Verification:** `QA/dreadnought-test.mjs` flies it at a hero behind a 120 m tower. It checks the turn-rate and thrust caps, that the hull footprint never meets the tower, that it goes round rather than over (peak 46 m), and that it still reaches its station.

## Walkable deck, deck guns and photon torpedoes — revision 506

- **Walkable deck:** heroes can land on the upper hull and walk around on it.
  - The deck is three slabs: the foredeck, the bridge deck round the dome, and the afterdeck (`DREADNOUGHT.deck`).
  - They are moving platforms: `walkableDecks()`, added to `heroPlatforms()` in `battle.js`. Player-controlled heroes ride along as the ship flies, banks and bobs.
  - The deck goes away when the ship starts to fall.
- **Gatling deck guns:** two dorsal mounts, on the foredeck and the afterdeck (`DREADNOUGHT.gatlings`).
  - They only engage heroes on the deck, or up to 30 m over it, within 48 m. Heroes on the street are hidden by the hull.
  - Each gun spins up (0.5 s), hoses its target for 2.2 s at 12 rounds a second, cools for 1.4 s, and repeats while someone is up there.
  - Every hit knocks the hero outward from the hull's centre line, off the ship.
  - Each gun has 500 health and its own hit box. From above, aim assist picks the deck guns or the bridge dome.
- **Photon torpedoes:** the four ventral turrets no longer fire bursts of fast bolts.
  - **Revision 522:** the four turrets fire as one battery, taking turns.
    - Cadence: one torpedo every 2.6 s (1.9 s at battle stations, ±0.15 s). They are evenly spaced and never bunched; the
      old per-turret clocks averaged one every 1.25 s, with clumps as close as 0.25 s.
    - The battery keeps firing through the cannon, missile and drone attacks.
    - Range: 150 m, matching the cannon, so it still fires while the ship stands off.
  - Since revision 511 torpedoes fly at 52 m/s (was 26). Their life is now 3.2 s, so their reach covers the 150 m range.
  - A torpedo is a pulsing core in a magenta glow and violet halo, shedding a trail.
  - It detonates in a 7 m blast with a shock ring that damages heroes and buildings.
- **City Liberation damage:** torpedo 9 (+6 in the blast), deck gun 1.2 a round.
- **Verification:**
  - `QA/dreadnought-test.mjs` checks:
    - the torpedo cadence and that the blast catches a hero 5 m away;
    - landing on the foredeck and riding it;
    - that the deck guns ignore street heroes, and hose and knock off a hero on deck;
    - destroying a deck gun, and aim points by side.
  - `QA/dreadnought-browser.cjs` drops a player-controlled Volt onto the deck in the live page: he lands, the deck guns fire and he is knocked off.
