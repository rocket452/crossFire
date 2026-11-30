# Heroes collide with enemies — revision 523

Heroes no longer walk through enemies (`dist/hero-enemy-contact.js`, called from `resolveHeroEnemyContacts()` in
`battle.js` right after the heroes move each frame).

## How it works

- **Push-out:** the controlled hero is an upright capsule (0.5 m radius, 1.8 m tall). It is pushed sideways out of
  every living enemy's own hit boxes (90% of their size, turned by their yaw).
- **Sliding:** the part of its velocity driving into the enemy is removed, so it slides around the enemy instead of
  stopping dead.
- **Bosses and mini-bosses** are solid the same way, through all their boxes (legs, torso, arms).
- **Tall walkers:** an enemy's lowest boxes reach down to its feet. This makes the Astra Ronin's shins, whose hit boxes
  stop above the street, and the Skitter's raised body solid down to the ground.
- **Same rules for every hero:** Volt Rush, Kage and the Luxmancer behave the same.

## Not applied

- **While the hero dashes or is dash-phased:** Kage's Shadow Strike and Volt's dash still pass through the enemies they
  hit.
- **While the hero is ragdolled.**
- **To bosses whose bodies are already walkable collision:** the Bastion (its sections) and the DREADNOUGHT (its deck).
- **On top of an enemy:** a hero whose feet are above an enemy's box (standing or landing on it) is not pushed.
- **Under a flying enemy:** neither is a hero whose head is below the box, such as under a flying drone.
- **To CPU heroes.**
- **Enemies are not pushed by the hero.** Enemy-to-enemy spacing is still `EnemySeparation`.

## Tests

`node QA/hero-enemy-contact-test.mjs` covers:
- stopping at the surface, and removing the velocity into the enemy;
- sliding along a boss's side and around it, never inside;
- turned boxes;
- standing on top, and passing under a drone;
- a multi-box mini-boss with a gap between its legs narrower than the hero;
- shins that reach the street, while a flying drone does not reach down;
- the skipped cases;
- the battle-loop wiring.

A browser probe put Volt, Kage and the Luxmancer inside a Bruiser, the Astra Ronin, a Skitter, TITAN-06 and a
Mireguard in Combat Testing. Each was pushed clear within a frame.
