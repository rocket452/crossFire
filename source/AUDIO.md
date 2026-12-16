# Sound effects

The game shares one Web Audio player in `dist/sfx.js`. Supplied recordings stay in the private build under `dist/audio/sfx/`. The public checkout includes original synthesized sounds in `dist/sfx/arcade/`. Files load on demand and share decoded buffers by URL. Attack cues with private recordings try those recordings first and use the matching synthesized sound if loading or decoding fails.

## Menu, mission and movement feedback

Run both generators from the repository root with Python 3. They synthesize mono 48 kHz, 16-bit PCM offline with fixed seeds. Neither command downloads samples. They create missing files only and leave existing files untouched, including private recordings. Keep all WAVs under the ignored `dist/audio/sfx/` directory. A fresh public checkout can play the arcade alternatives without running the generators.

```sh
python3 source/generate_feedback_sounds.py
python3 source/generate_sunlance_sounds.py
```

| Event | Private WAV | Duration | Trigger |
| --- | --- | --- | --- |
| `uiFocus` | `ui_focus.wav` | 72 ms | Mouse entry into a control or keyboard navigation. A 105 ms gap limits rapid scanning. |
| `uiConfirm`, `uiBack` | `ui_confirm.wav`, `ui_back.wav` | 190, 160 ms | Rising selection and descending dismissal intervals. Loadout hero selection and deployment keep their existing cues. |
| `missionVictory`, `missionDefeat` | `mission_victory.wav`, `mission_defeat.wav` | 1.12 s each | Priority stingers when a report, defeat screen, or result panel appears, after any death delay or dialogue. |
| `footstep` | `step_1.wav`, `step_2.wav` | 126, 135 ms | Alternating sole contacts every 3.2 m of controlled ground travel, with a 150 ms minimum interval. |
| `jumpTakeoff`, `playerLand` | `jump.wav`, `land.wav` | 230, 240 ms | Accepted jump and return to ground after more than 95 ms airborne. A ledge drop only gets the landing. |

Menu and result cues are centered. Movement follows the controlled hero’s position. Dashes, flight, ragdolls and large position discontinuities reset the stride tracker. The feedback generator targets a peak of 0.671 full scale before the event gain. Sunlance uses the existing 0.90 peak target.

### Missing-file behavior

The private recordings take precedence. The generated Sunlance files are fallbacks, so random variant selection cannot displace the supplied sounds. Both hit keys share the same generated file and decoded buffer.

| Event | Preferred file | Generated alternative | Public fallback |
| --- | --- | --- | --- |
| `luxLance` | `lux_lance_ping.mp3` | `luxmancer_sunlance_fire.wav` | `sunShot` |
| `energyHitConfirmation` and `luxLanceImpact` | `energy_hit_confirmation.wav` | `luxmancer_sunlance_impact.wav` | `prism` |

The health pickup falls back to the arcade ping. The helicopter and Dreadnought use the existing space-engine loop when their recordings fail, and the drone uses the thruster. Luxmancer’s recharge, lock and lance charge and Volt’s punch charge use `HoldSound`. On a media error, the held action uses a spatial arcade cue through the shared player. Releasing the action stops loop refresh. An autoplay denial alone does not substitute another sound.

Run `python3 QA/feedback-generation-test.py` for isolated rendering, levels and overwrite protection, `node QA/feedback-sounds-test.mjs` for movement and fallback order, and `node QA/feedback-sounds-browser.cjs` for menu, report and engine checks. Recording-specific QA still needs the corresponding originals. Do not rename synthetic files to satisfy those checks.

## Arcade attack sounds

The 58 MP3s cover 43 directly registered events and 60 fallback mappings. See `dist/arcade-sounds.js` for the event names, files, mix and minimum gaps. Regenerate with `python source/build_arcade_sfx.py` using NumPy, SciPy and FFmpeg. All synthesis happens offline.

| Character or group | Audible distinctions |
| --- | --- |
| Volt Rush, Kage | Electric snaps and bass punch, metallic throws, ricochets and grinding contacts |
| Luxmancer, Violet Sentinel, Rift Warden | Solar chords, resonant force beams, portal openings and shorter projectile ticks |
| Cinder Fang, Rainbow Star, Mochi Pink | Fire crackle, rising prismatic tones and bright bubble chimes |
| Vampire Flyer | Claw sequence and finisher, tag, dash, drain, mist, dive, bomb release and detonation |
| Raiders, drones and infantry | Short bursts with pitch variation and distance falloff |
| Sentinels, Skitter, Mireguard, Ronin | Slams, leap and landing, mechanical shots and sweeping blade waves |
| Titan, Bastion, Walker, Dreadnought, Pyroclast | Heavy impacts, pulses, beams, launches, vortex and escalating meteor hits |

The player checks the voice limit again when decoding completes. Priority cues can replace ordinary one-shots. A menu mute invalidates pending sounds. `node QA/arcade-audio-browser.cjs` tests the complete bank, fallback behavior, peak levels, priority and muting in Chromium.

## Adding a clip

1. Put the file in `dist/audio/sfx/` using the existing `name_01.wav` / `name_02.ogg` style.
2. Register the file list in `SFX_FILES` (`dist/sfx.js`), and add mix defaults to `DEFAULTS`: `volume`, `range` in metres, minimum `gap` between plays in seconds, and random `spread` in playback rate.
3. Play it with `sfx.play(name,{at,volume,rate})`. `at` is the world position used for distance falloff and left/right panning.
4. Use `sfx.loop(key,name,{at,volume})` every frame for sustained sounds; the loop fades out on its own shortly after the calls stop.
5. Bump the `sfx.js` cache tag in every file that imports it. They must share one tag: two tags would instantiate two `Sfx` singletons and two audio graphs.

## User-supplied clips

| Sound | Source | Runtime file | Notes |
| --- | --- | --- | --- |
| Luxmancer Solar Communion recharge | [Freesound community — FX Light](https://drive.google.com/file/d/1mjn0KR7W5M197TmmkILb7qFia9rVsiOk/view?usp=drive_link) (`freesound_community-fx-light-90387.mp3`) | `dist/audio/sfx/luxmancer-recharge.mp3` | 9.816 s stereo 48 kHz MP3, played as a held, looping sound by `HoldSound` (`loop:true`). It swells from silence and decays back to silence, so the loop seam is clean. Replaced the earlier Dragon Studio clip. Confirm the Freesound item's licence (CC0 or attribution) before publishing a build. |
| Pyroclast thrown fireball | [Fireball Spell](https://drive.google.com/file/d/1IZt_9179MZL10zSk9OInAT7YSEofI0cN/view?usp=drive_link) | `dist/audio/sfx/pyroclast_fireball_01.wav` | The supplied MP3 is 8.04 s but only its first ~0.95 s carries sound; the runtime copy is trimmed to 1.06 s (with a 60 ms fade) as 16-bit stereo 48 kHz WAV so it does not hold a voice slot for seven silent seconds. |
| Pyroclast finale meteor | [Meteor impact](https://drive.google.com/file/d/1AusVzYfdiAXsnWH0NeQVXhSqefII6xnM/view?usp=drive_link) | `dist/audio/sfx/pyroclast_meteor_finale.mp3` | 5.592 s stereo 48 kHz MP3, kept whole: its long decay is the rumble after the closing meteor lands. |
| Pyroclast flame tornadoes | User-supplied `high_speed_tornado_o_#4-1797393774965.wav` | `dist/audio/sfx/pyroclast_tornado_01.wav` | The supplied 15 s stereo 48 kHz high-speed tornado; the runtime copy keeps the whole 15 s so it ends as the funnels fade, and downmixes to 48 kHz mono 16-bit WAV (1.4 MB, peak 0.88). |
| Pyroclast ordinary meteors | User-supplied `a_meteor_strike_#2-1797394330028.wav` | `dist/audio/sfx/pyroclast_meteor_strike.wav` | The supplied 10 s stereo 48 kHz recording builds for 1.6 s and strikes at 1.635 s; the runtime copy starts 15 ms before that hit and keeps 1.32 s (12 ms fade-out), downmixed to 48 kHz mono 16-bit WAV (127 KB, peak 0.52). |
| Luxmancer Light Volley | User-supplied `a_powerful_solar_spe_#4-1796789455501.wav` | `dist/audio/sfx/luxmancer_volley_02.wav` | The supplied 4 s stereo 48 kHz solar burst; the runtime copy keeps the 3.25 s cast and fan roar, drops the silent tail, normalizes the quiet source (peak 0.35) and downmixes to 48 kHz mono 16-bit WAV (305 KB). |
| Luxmancer Light Volley detonation | User-supplied `a_spell_strikes_an_e_#1-1796789545189.wav` | `dist/audio/sfx/luxmancer_volley_impact.wav` | The supplied 3 s stereo 48 kHz spell strike; the runtime copy keeps the 1.8 s hit and fizzle, drops the dead tail, normalizes the source (peak 0.81) and downmixes to 48 kHz mono 16-bit WAV (169 KB). |
| Volt Rush ball lightning | [Lightning orb](https://drive.google.com/file/d/11i6AYeVlSKXuZQm1onzhJDFa4n-ACId6/view?usp=drive_link) | `dist/audio/sfx/volt_orb_01.wav` | The supplied 8.04 s MP3 opens with 2.9 s of silence; the runtime copy starts 20 ms before the first sound and keeps the 5.14 s tail, downmixed to 32 kHz mono (329 KB). |
| Volt Rush dash | User-supplied `Electric_speedster_h_#2-1796788671768.wav` | `dist/audio/sfx/volt_dash_01.wav` | The supplied file is 8 s of stereo 48 kHz audio that swells in and then holds a steady electric hum. The runtime copy takes 1.5 s from the full-volume middle, normalizes the very quiet source (peak 0.03) and fades both ends, as 48 kHz mono 16-bit WAV (141 KB). |
| Digital Shuriken wind-up | User-supplied `i_want_to_make_a_sou_#2-1796788945789.wav` | `dist/audio/sfx/shuriken_wind_01.wav` | The supplied 6 s stereo 48 kHz riser; the runtime copy takes the 0.8 s build-up that ends at its climax, normalizes the quiet source (peak 0.17) and fades both ends, as 48 kHz mono 16-bit WAV (75 KB). |
| Luxmancer Solar Cannon charge | User-supplied `charging_a_massive_d_#1-1796789208704.wav` | `dist/audio/sfx/solar_cannon_charge.wav` | The supplied 8 s stereo 48 kHz swell; the runtime copy drops the near-silent ends (0.15 s at the start, 0.2 s at the tail), normalizes the quiet source (peak 0.11) and downmixes to 32 kHz mono 16-bit WAV (478 KB). It loops under the 4.5 s charge. |
| Luxmancer Solar Cannon impact | User-supplied `massive_divine_energ_#2-1796789325988.wav` | `dist/audio/sfx/luxmancer_solar_cannon_impact.wav` | The supplied 8 s stereo 48 kHz divine blast; the runtime copy keeps the 6.8 s impact and decay, drops the 1.2 s dead tail and the barely-audible pre-hit, and downmixes to 32 kHz mono 16-bit WAV (425 KB). |
| Digital Shuriken throw and return | User-supplied `throwing_a_glitching_#2-1796789072203.wav` | `dist/audio/sfx/shuriken_throw_01.wav` and `shuriken_return_01.wav` | The supplied 3 s stereo 48 kHz clip is one glitch transient followed by a decay. The runtime copies keep the first 1.6 s; the return is the same audio reversed, so its transient lands last. Both are 48 kHz mono 16-bit WAV (150 KB each). |

None of these clips are committed to public GitHub. Copy them into `dist/audio/sfx/` in a private build before publishing to Sites.

## Title screen

The title keeps world audio muted while allowing the menu score and deliberate UI feedback. `game-entry.js` starts `menuMusic` before it fetches `battle.js`, so the score is already attempting to play while the district loads (browsers may hold it until the first gesture; the retry logic is in `menu-music.js`). Mission deployment stops the title score immediately, including when a mission is loaded in an embedded frame. Scenes that deploy straight into a mission — convoy, the testing arena, Mission 2 and Mission 3 — start no menu score.

The simulation runs behind the title. `battle.js` calls `setWorldMuted(true)` to stop live voices and suppress new world sounds. Only explicit UI events can play while the title and its menus are open. The player’s mute and SFX volume apply to those events too. Deployment restores world audio.

Verification: `node QA/title-screen-sound-test.mjs` covers the mute switch (including stopping live voices), the battle wiring and the load order, and `node QA/menu-music-test.mjs` still covers autoplay blocking, persistence across menus and stopping for missions.

The user-supplied `shortenedTheme-_1_.wav` is the looping title and menu score, loaded from `dist/audio/title-theme.mp3`. It is a 153.216-second stereo 48 kHz, 16-bit WAV. Keep it in the ignored private audio directory; do not commit it to public GitHub.

## Mission 4 music

Mission 4 uses the user-supplied `Resonant Dawn.wav` as its looping theme. The 143-second stereo 48 kHz, 16-bit WAV is loaded from `dist/audio/mission4-theme.mp3` at half music volume, fades in when the player deploys, and fades out when the mission ends. Keep the runtime file in the ignored private audio directory; do not commit it to public GitHub.

## Pyroclast fireball

`Pyroclast.launchFireball` calls `sfx.play('pyroclastFireball',{at:from,volume:hand==='R'?.9:.8})`, playing once per projectile from the hand that releases it. The volley throws three fireballs 0.42 s apart, so the `gap` stays at 0.12 s to give every throw its own transient while the tails overlap naturally. Range is 320 m, matching the height Pyroclast fights at.

Verification: `node QA/pyroclast-fireball-sound-test.mjs` checks the registry entry, mix values, the trimmed WAV header and duration, one panned clip per throw with alternating hand volume, and silence when no projectile slot is free.

## Pyroclast flame tornadoes

`spawnTornadoes()` calls `sfx.play('pyroclastTornado',{at:this.root.position,priority:true})` once, when the warning rings finish and the funnels rise. The supplied clip is exactly the 15 s tornado life, so the roar runs under the whole hazard and ends as the funnels dissipate. `priority` keeps a 15 s voice from being cut when the mix saturates, and it carries 480 m so it is audible from the far side of the arena. `attackFallbacks` maps the name to the arcade `vortex` cue, so public builds without the private WAV still get a tornado sound.

Verification: `node QA/pyroclast-tornado-sound-test.mjs` checks the registry entry, mix values, the 15 s mono WAV header and duration, the spawn-time position and priority, and that the warning wind-up stays silent.

## Pyroclast finale meteor

Every meteor shower ends with one oversized, unspread meteor aimed directly at the target (`meteors.finale`: 7.5 m blast, 2.3 s telegraph, 1.1 s fall, 2.4× scale, double power). When that rock lands, `updateMeteors` calls `sfx.play('pyroclastMeteorFinale',{at:m.landing,volume:1,priority:true})` alongside the second explosion and shock decal. The sound starts on impact rather than during the descent, so the loudest part of the supplied clip lands with the blast; `priority` lets it displace an ordinary voice if the mix is already saturated. Ordinary meteors play the shorter, quieter `pyroclastMeteor` on landing.

Mix: volume 0.7, 520 m range, one-second gap. The supplied file peaks at full scale, so it is mixed below the other clips even though it is the biggest event.

Verification: `node QA/pyroclast-meteor-sound-test.mjs` drives the real `updateMeteors` and checks the two different impact cues, their priority and the silent descent. Pass `--public` to skip the private MP3 header and size check.

## Pyroclast small meteors

The ordinary rocks of the shower land about five times a second, so they get their own short cue instead of the finale clip. `updateMeteors` calls `sfx.play('pyroclastMeteor',{at:m.landing})` at the same instant as the explosion. The supplied recording builds through a 1.6 s approach and hits hardest at 1.635 s, so the runtime copy starts 15 ms earlier and runs 1.32 s: the impact transient is the first thing heard, exactly when the rock reaches the ground, with a 12 ms fade-out on the tail. It is downmixed to 48 kHz mono 16-bit. Mix: volume 0.55, 380 m range, 0.15 s gap, so 16 rapid landings read as individual hits rather than one wash.

Verification: `node QA/pyroclast-meteor-sound-test.mjs` covers the small-strike registry entry, mix values, the trimmed WAV header and the no-lead-in timing, and asserts the final descent stays silent.

## Luxmancer Light Volley

Holding E locks targets; releasing it (or filling the lock cap / 1.4 s hold window) fires one comet per locked target in a fan. The supplied clip plays once for the whole release — the first projectile carries it and the rest pass `sound:false` — so a four- or eight-target volley does not stack identical copies of the same 3.25 s clip on top of each other. It starts at the casting hand, so it follows the hero through the mix, and uses `priority` so it is not lost when the voice cap is busy.

Sunlance plays `luxLance` at release. A damaging lance hit plays `energyHitConfirmation` at `hit.point`. The older `luxLanceImpact` key uses the same fallback chain. See the file order above.

Each comet that lands plays `sfx.play('luxVolleyImpact',{at:hit.point,volume:1})` inside `stepShots`, so the supplied spell strike is heard where the comet detonates (not at the casting hand). Only `kind==='comet'` triggers it, so Sunlance and Sunburst keep their own impact reports. The small gap keeps a simultaneous fan from stacking into clipping.

Mix: volume 0.75, 300 m range, 0.25 s gap, 5% pitch spread. The detonation uses volume 0.8, 300 m range, 0.06 s gap, 5% pitch spread.

Verification: `node QA/luxmancer-volley-sound-test.mjs` checks the registry, the Sunlance confirmation placement at the beam collision, the volley clips and mix, one clip for a four-target volley with all four comets still spawned, and that a landed comet plays one detonation at its impact point.

## Luxmancer Solar Cannon charge

The loadout ultimate charges for 4.5 s (`SOLAR_CANNON.charge` in `loadout-lux.js`). While the phase is `charging`, the cannon refreshes `sfx.loop('lux-cannon-charge','luxCannonCharge',{at:this.muzzle(),volume:.3+.7*p})` every frame, where `p` is the charge fraction. The loop therefore swells with the charge, is placed 3.3 m up at the muzzle, respects the shared mute switch, and fades out automatically when a release, move or energy failure stops refreshing it.

The supplied 8 s clip opens near silence, swells to a steady roar and decays. The runtime copy trims the inaudible ends to 7.65 s, normalizes the very quiet source (peak 0.11) and downmixes to 32 kHz mono. It is longer than the 4.5 s charge, so a full charge reaches the loud part without ever running out; holding past full keeps the loop running.

Mix: volume 0.7, 320 m range, no gap (it is a loop).

Verification: `node QA/luxmancer-cannon-charge-sound-test.mjs` checks the registry and mix, the private WAV header, duration and normalized peak, and the charging loop wiring. `node QA/solar-cannon-test.mjs` drives a real charge and checks the loop swells with the charge, uses only the cannon clip, sits at the muzzle, and stops being refreshed on release.

## Luxmancer Solar Cannon impact

When the lobbed shell reaches the ground or a traced hit, `impact()` plays `sfx.play('luxCannonImpact',{at:point,volume:1,priority:true})` before the detonation visuals. It is a prioritised one-shot at the blast point, so the explosion is heard where it lands and can displace an ordinary voice. It is not tied to the charge loop: release, moving, the interrupt auto-fire and the full-charge arc all detonate through the same `impact()`.

The supplied clip starts immediately at its loudest (peak 0.87) and decays over about 6.8 s. The runtime copy keeps that whole body, normalizes it to a 0.95 peak, and downmixes to 32 kHz mono.

Mix: volume 0.9, 400 m range, 0.2 s gap so a burst of simultaneous detonations cannot stack into clipping.

Verification: `node QA/luxmancer-cannon-impact-sound-test.mjs` checks the registry and mix, the private WAV header, duration and peak, the `impact()` call site and one shared `sfx.js` cache tag. `node QA/solar-cannon-test.mjs` drives a full charge and detonation and checks exactly one prioritised blast plays at the impact point.

## Volt Rush ball lightning

Press V (or ORB) to begin the one-second cast; `RunnerStorm.launch` reports `onEvent('launch', position)` when the orb actually appears, and `Speedster` answers with `sfx.play('voltOrb',{at:position,volume:1,priority:true})`. The clip therefore starts with the ball, at the ball, and is prioritised over ordinary voices. Blocked launches (`blocked`, which refunds the charge) and catches stay silent for this clip; the other storm events — cast start, catch, zaps — keep the existing short `electricalCue`.

The supplied MP3 spends its first 2.9 s in silence, which would have delayed the sound by nearly three seconds. The runtime WAV begins 20 ms before the first audible sample and keeps the whole 5.14 s decay, downmixed to 32 kHz mono so the long roar costs 329 KB instead of a 1 MB stereo file.

Mix: volume 0.7, 280 m range, 0.5 s gap, 4% pitch spread.

Verification: `node QA/volt-orb-sound-test.mjs` checks the registry, the trimmed WAV header and start-of-sound, the launch event's orb position, and that a blocked cast reports no launch.

## Volt Rush dash

Hold E (or the DASH button) to start the 30 m lightning wave. `speedster.js` calls `sfx.play('voltDash',{at:this.root.position,volume:1,priority:true})` only when `this.dash.start(...)` returns true, so cooldown, surface and blocked requests stay silent. A CPU Volt's rescue dash answers `this.dash.tryCPU(...)` with the same clip without `priority`: it is still placed in the world but does not crowd out the player's cue.

The supplied 8-second clip is mostly a slow swell into a steady hum and is far longer than the roughly 0.8-second dash. The runtime copy is a 1.5-second slice from the full-volume middle, normalized from the very quiet source (peak 0.03) and faded at both ends, stored as 48 kHz mono 16-bit WAV.

Mix: volume 0.7, 300 m range, 0.35 s gap, 4% pitch spread.

Verification: `node QA/volt-dash-sound-test.mjs` checks the registry and mix, the private WAV header and normalized peak, that a successful player and CPU dash play the clip, that a rejected dash request stays silent, and that every `sfx.js` importer shares one cache tag.

## Digital Shuriken wind-up, throw and recall

The digital shuriken charges for 0.8 s (`ninja-shuriken-config.json` → `laserStar.chargeSeconds`). Starting the charge now layers two sounds: the existing `shurikenCharge` glitch loop and a one-shot `sfx.play('shurikenWind',{at:this.mesh.position,volume:1,priority:true})`. On release, as the state changes from `charging` to `flying`, it calls `sfx.play('shurikenThrow',{at:p,volume:1,priority:true})`. When `recall()` begins the return trip it calls `sfx.play('shurikenReturn',{at:this.mesh.position,volume:1})`.

While the star sits still and spins in its grind — embedded in a target or lying where it stopped — the same two charge sounds keep running: `sound()` now leaves the `shurikenCharge` loop on for the `grinding` state, and `stop()` restarts the `shurikenWind` riser at the impact point. Both are cut when `recall()` starts the return.

Web Audio cannot play a buffer backwards, so the return clip is a separate, pre-reversed runtime file rather than a negative playback rate. Because the source throws its glitch transient at the start and decays afterwards, the reversed copy opens quietly and ends on the transient — the hit lands just as the blade reaches Kage.

Mix: wind-up volume 0.6, 260 m; throw 0.8, 320 m; return 0.75, 320 m; both directions keep a 0.2 s gap so repeated throws do not stack. All three respect `shurikenConfig.feedback.sound`.

Verification: `node QA/digital-shuriken-sound-test.mjs` checks the registry and mix, each private WAV's header, duration and normalized peak, that the return file is the throw sampled backwards, that the reversal opens on the quiet tail and ends on the transient, the four `laser-shuriken.js` call sites (wind-up, throw, return and grind re-arm), and one shared `sfx.js` cache tag. `node QA/laser-shuriken-test.mjs` drives a real charge, throw and grind to confirm the loop keeps running in the grind, the riser restarts exactly once, and recall cuts the loop.

## City evacuation broadcasts

Missions 1–4 use two short public-address notices each. The script and captions
live in `dist/city-pa.json` in mission order, first calls followed by follow-ups.
The first call is due nine simulation seconds after deployment, the next 72
seconds later. Mission dialogue takes priority. Pausing, death and restarting
stop the notice. The chime and voice use the game's shared SFX output.
Captions work when muted or when the optional WAVs are absent.

To render the private voice tracks offline, install kokoro-onnx, numpy and scipy
and run `python source/generate_city_pa.py /path/to/local/kokoro` with
`model.onnx` and `voices.bin` in that directory. Existing recordings are skipped.
Keep `city-pa-1.wav` through `city-pa-8.wav` under the ignored `dist/audio/sfx/`.
Run `node QA/mission-life-test.mjs` for scheduling and fallback checks.
