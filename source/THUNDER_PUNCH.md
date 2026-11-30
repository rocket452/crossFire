# Volt's Thunder Punch — overcharge (revision 498; reach doubled in 519)

**C** (touch **PUNCH**) throws Thunder Punch. It needs at least 25 charge and **discharges all of Volt's charge**. The more charge it spends, the harder and bigger it is (`thunderPower()` in `dist/thunder-punch.js`).

| Discharge | Damage | Reach | Hit width | Stun | Hit-stop | Camera kick |
| --- | --- | --- | --- | --- | --- | --- |
| 25 (minimum) | 300 | 7.6 m | 0.38 m | 0.42 s | 0.085 s | 1 |
| 60 | 804 | 9.7 m | 0.65 m | 0.83 s | 0.14 s | 1.75 |
| 100 (full) | 1,500 | 12 m | 0.95 m | 1.3 s | 0.195 s | 2.6 |

- **Damage:** 12 per point of charge, times (1 + 0.25·p). Here p = (spent − 25) / 75 is the overcharge share from 0 to 1.
- **Scaling with p:** reach, width, stun, hit-stop and camera shake scale with p.
- **Circuit Breaker:** a detonation still multiplies the result.
- **City Liberation:** the cast reports the real damage to the build system.
- **Spending:** spending everything at once deals more than spending it 25 at a time (4 × 300 = 1,200 versus 1,500), so banking charge pays.

## Spectacle (`dist/thunder-punch-fx.js`)

Every layer scales with p:
- **Charge-up:** more and longer arcs gather into the fist, under a bigger glow, with a blue aura from p > 0.3.
- **Impact:** a larger white-hot flash, cyan bloom and blue halo.
- **Lightning spears:** 7 + 14p spears driven through the target, wider and longer-lived.
- **Arcs and sparks:** 8 + 18p branching arcs, a heavier spark cone and more embers.
- **Lingering effects:** arcs crawl over the struck enemy for longer, and the ground scorch is bigger.
- **The punch's own shock rings:** they grow too.

Big discharges add:
- **Sky lightning** (p ≥ 0.3): one to four bolts called down out of the sky onto the target and the street around it, with a white street flash.
- **Ground shockwave** (p ≥ 0.2, when near the ground): a ring racing out to 6 + 18p m across the street.
- **Residual field** (p ≥ 0.25): the spot keeps crackling with arcs to the ground for up to 1.3 s.

The facing shock rings and the dome grow less than the rest, so a full discharge does not blanket the player's view.

## Tests

`node QA/thunder-punch-test.mjs` covers:
- the minimum, full discharge and the damage formula;
- monotonic reach, width and stun, and the cap above full;
- the timing at 30/60/120 Hz;
- the effect scaling: spears, sparks, sky bolts, shockwave and residual field;
- the fuller charge-up;
- that impacts never clobber the charge-up method.

`QA/briefing-exit-browser.cjs` checks the briefing hint.

## Volt overcharge — revision 519

Above 75% charge, Volt visibly brims with lightning (`dist/volt-overcharge.js`, tuning in `VOLT_OVERCHARGE`). The
intensity s runs from 0 at 75% to 1 at 100%, and every layer scales with it:

- **Aura:** a crisp electric-blue fresnel shell around his body with lightning streaks climbing it.
- **Body arcs:** branching arcs jumping between his head, hands, feet and hips, from about 9 to 28 a second.
- **Ground arcs:** while he stands on something, bolts lash from his limbs to the street 1.3–3.4 m around him.
- **Sparks:** small blue-white shards (at most 56 at once).
- **Light:** his electric light flickers brighter.
- **Charge meter:** it crackles above 75% and flares at full.

Each time the tank **fills to 100%**, a lightning bolt from the sky strikes him, a shock ring runs 6 m out along the
ground and the aura flares. Spending the charge (Thunder Punch, Circuit Breaker, beams) fades it all out.
`node QA/volt-overcharge-test.mjs` covers the threshold, the scaling, the pool caps, the once-per-fill strike, airborne
and hidden cases, fade-out, bone-anchored arcs and the doubled punch reach.
