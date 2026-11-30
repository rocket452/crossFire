# Kage digital glitch — revision 518

Kage's dashes, teleports, attacks and afterimages use a digital-glitch energy effect (`dist/kage-glitch.js`, wired in
`dist/ninja-hero.js`). It replaces the old cyan dash ring and box trails. The tuning lives in `KAGE_GLITCH`.

## Pieces

- **Body displacement:** a shader hook on Kage's own armour materials. While a glitch level is up, it shifts
  horizontal slices of his silhouette sideways in quantized steps (26 per second). Shifted slices are tinted crimson
  (or cyan for slices shifted the other way), and thin screen scanlines lie over him. No extra geometry is added. At
  level 0 the shader changes nothing, so his armour, low-poly shapes and palette are untouched outside the effect.
- **Afterimages:** a frozen copy of his current skinned pose, drawn as crimson scanline ghosts that slice and fade.
  They use one instanced mesh, with at most 6 ghosts.
- **Overlay:** one instanced mesh of camera-facing quads, capped at 96. It draws crimson scanline bars, square pixel
  fragments and a few cyan data dashes. They are snapped to a 5.5 cm grid, flicker in steps and live 0.1–0.4 s.

## Events

| Event | Effect |
|---|---|
| Dash (Shift, Shadow Strike) | Level burst, then held at 0.32 for the dash. Up to 5 afterimages along the path. Small bursts at start and end. |
| Teleport (Q arrival, kunai mark jumps) | Afterimage where he vanished, a pixel burst blown toward the landing point, a smaller burst on arrival. |
| Slash (R) | Crimson scanline arc in front of him, pixel fragments thrown forward. |
| Kunai throw | A small burst at the hand, pushed along the throw. |
| Taking damage | A small pixel and data burst at the hit point (at most one every 0.05 s). |

## Verification

- `node QA/kage-glitch-test.mjs` covers:
  - the shader hook and its uniforms;
  - dash and teleport afterimages from the frozen skinned pose;
  - attack bursts and hit throttling;
  - the pool caps and camera-facing grid quads;
  - decay to nothing and reset;
  - the hero's event wiring.
- Browser screenshots of the dash, slash, throw and teleport in Combat Testing showed no shader errors. The effect
  settles back to the normal armour about a second after the last event.

Phone performance has not been measured.

## Slash and loadouts

R (Slash) is not in Kage's default City Liberation Loadout build (Kunai + Shadow Strike), so in that mode, and in a
Combat Testing loadout without Slash, R does nothing. The hero now shows **SLASH IS NOT IN YOUR LOADOUT** (and the same
notice for any other unequipped Kage ability) when its key is pressed. The Combat Testing full kit and classic City
Liberation are unchanged.
