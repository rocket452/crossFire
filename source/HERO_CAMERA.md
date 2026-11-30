# Manual hero camera — revision 274

`HERO_CAMERA` in `dist/hero-camera-config.js` sets `heightMultiplier: 1.44`, `defaultPitch: -0.44` radians (25.2 degrees downward), and `lateralOffset: 0`. The height compounds the earlier 20% increase with another 20% (1.2 × 1.2). This applies to currently playable Volt Rush and Kage on desktop and touch. Taking control starts with centered, downward framing; mouse/touch input can still look freely up and down. Camera and attack aiming share the same pitch.

The multiplier applies to total height above the hero's feet, including the tracking-target offset: Volt's ground/roof/air height rises from 3.24m to 3.888m, his wall camera from 2.016m to 2.4192m, and Kage's from 3.528m to 4.2336m. The former 0.85m sideways shoulder offset is removed. At the default pitch, the hero's body center projects within 0.25% of the viewport's vertical center, with no horizontal offset. Free aiming can move that framing normally.

Follow distances, FOV, smoothing and obstacle/terrain clearance are unchanged. Collisions can shorten camera placement where necessary; wall clearance remains in place. Free observation, CPU follow views and cinematic cameras are separate.

Browser verification checked both heroes on desktop and emulated touch, exact unobstructed heights, screen projection of the body center, default view direction, Volt's wall elevation and ability to aim upward. Screenshots were inspected. No movement or combat tuning changed.

## Over-the-shoulder camera — revision 480

With the centred framing, the screen centre (the crosshair) passed through Kage's and Volt's own bodies at every pitch from the default view (−0.44) down to steep downward angles, so the hero covered whatever was being aimed at. At the player's choice, `lateralOffset` is now −1.1 m: the camera sits over the right shoulder and the hero is framed just left of the crosshair (about −0.13 in normalised screen x at the default pitch).

Aiming is unchanged. Both heroes trace from the camera through the crosshair and fire at the point it hits, so shots still land where the crosshair points.

A centre-ray sweep over the whole pitch range (−1.2 to 1.3, real models in City Liberation) now finds no pitch at which either hero covers the crosshair. Luxmancer's separate framing already keeps it low on screen; it is covered only when looking straight up at its upper limit.

## Sudden 180° turns — revision 524

A player reported the camera sometimes doing an instant 180° turn, as if the camera hit an object.

**What was checked:**
- **Camera collision:** Volt, Kage and the Luxmancer were each placed with a building wall 6 m down to 0.3 m behind
  them, at pitches −1 to 1. The wall pulls the camera in as designed, and the view always keeps pointing the way the
  hero faces. All three heroes look along their yaw, not at the camera's position, so the camera hitting something
  cannot reverse the view. `QA/hero-look-filter-test.mjs` repeats the check on `heroViewDirection`.
- **Yaw changes:** nothing in collisions, knockback, ragdolls or Volt's camera follow writes the yaw instantly. The
  follow turns at most 180°/s.
- **Kage's Q (Shadow Arrival):** this turns him by design to face the enemy he lands behind.

**Likely cause:** the raw mouse input. Browsers (Chrome on Windows in particular) sometimes report one bogus
pointer-lock movement of hundreds of pixels, including right after the lock engages. At Volt's and Kage's
0.005 rad/px, a 600 px spike turns the view about 170° in one frame. Nothing filtered these.

**Fix:** `LookFilter` in `dist/hero-camera.js` now guards the mouse look of all three heroes. It drops:
- a delta over 250 px that is far above the recent movement (more than 6 × the recent average + 120 px);
- any delta within 80 ms of the pointer lock engaging.

A real fast flick builds up over several events, so it still passes unclipped. Touch look is unchanged.

This could not be reproduced on real hardware here, so whether it was the cause is not confirmed. If the turn still
happens, noting the hero and what happened just before it (Q teleport, being hit, near a wall, mouse flick) would help.
