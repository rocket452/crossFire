# Pyroclast duel kit (Mission 3)

Goal: Mission 3 should feel like a duel against another hero, not a boss on a timer. This is the **first slice**. It is on only in
Mission 3 (`duel` in the Pyroclast config). Combat Testing and City Liberation still use the original attack cycle.

Rules and tuning live in `dist/pyroclast-duel.js` (`DUEL`, `PyroclastDuel`). `dist/pyroclast.js` does the flying, the fire trail and the
effects. `dist/pyroclast-heat-hud.js` draws the Heat bar under his health bar. Tests: `QA/pyroclast-duel-test.mjs`,
`QA/pyroclast-heat-hud-browser.cjs`.

## What is in this slice

- **Heat (0 to 100).** Pays for his attacks (fireballs 20, tornadoes 25, meteors 40) and his dash (15). Refills 5 a second. He only
  starts an attack he can pay for; if he cannot afford any, he rests 0.6 s and tries again.
- **Hits drain Heat.** 0.04 Heat per point of damage, at most 15 from one hit. Keeping the pressure on runs him dry.
- **Burnout.** At 0 Heat he burns out for 3 s: the attack he was in the middle of stops, he sputters and sinks, and he takes 30% more
  damage. He comes back with 40 Heat. The player gets a message when it starts.
- **Flare Dash.** When he is pressured (he lost 3% of his health within about 2 s) or the hero sits within 9 m for a second, he reacts
  0.33 s later (a flare and a lean back are the tell), then dashes 20 m, away from the hero and clear of buildings, leaving a fire trail
  for 3 s that hurts anyone standing in it (once per 0.5 s however many patches overlap). 5 s cooldown. He never dashes in the middle
  of an attack. A dash on an almost empty tank can burn him out, so over-pressuring him backfires on him.
- The kit pauses while the mission moves him around (descent, volcano, zip). A burnout in progress ends then.
- A Thunder Punch ragdoll cuts a dash short.

## Not built yet (from the design)

- **Ember Bolt**: one fireball with a half-second tell and almost no homing.
- **Scorch Burst**: a 9 m close-range cone.
- **Meteor Call** reworked into a smaller storm aimed at the player, 30 s cooldown, interrupted by a stun or a nearly full Thunder Punch
  (today a burnout already interrupts the normal meteors).
- **Stoke**: his own ground fire refilling Heat. The dash trail is not wired to it yet.
- Human-like reads: habit reading, breaking line of sight behind buildings at low Heat, difficulty-based sharpness.

## Tuning notes

Nothing here has been played in the real game. The first numbers to tune are `heatPerDamage` (how fast pressure causes a burnout),
`regen`, the `costs`, `burnoutSeconds` and `burnoutDamage`, and the dash `pressureFraction`. All are in `DUEL`.
Hero damage in Mission 3 is a separate setting (`heroPowerScale` in `mission3-battle.js`).
