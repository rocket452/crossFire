# Sound effects

`dist/sfx.js` owns the game's shared WebAudio player. Clips live in `dist/audio/sfx/`, which the repository ignores (`.gitignore` → `dist/audio/`), so the public checkout holds the playback code and documentation while the audio files ship with the private build. Missing files are harmless: `Sfx.load` caches a `null` buffer and the game stays silent.

## Adding a clip

1. Put the file in `dist/audio/sfx/` using the existing `name_01.wav` / `name_02.ogg` style.
2. Register the file list in `SFX_FILES` (`dist/sfx.js`), and add mix defaults to `DEFAULTS`: `volume`, `range` in metres, minimum `gap` between plays in seconds, and random `spread` in playback rate.
3. Play it with `sfx.play(name,{at,volume,rate})`. `at` is the world position used for distance falloff and left/right panning.
4. Use `sfx.loop(key,name,{at,volume})` every frame for sustained sounds; the loop fades out on its own shortly after the calls stop.
5. Bump the `sfx.js` cache tag in every file that imports it. They must share one tag: two tags would instantiate two `Sfx` singletons and two audio graphs.

## User-supplied clips

| Sound | Source | Runtime file | Notes |
| --- | --- | --- | --- |
| Luxmancer Solar Communion recharge | [Dragon Studio — Holy Spell Cast](https://drive.google.com/file/d/1pXQY3vaWSwIzlMLTa3aav0F1dmR9vVhP/view?usp=drive_link) (`dragon-studio-holy-spell-cast-450460.mp3`) | `dist/audio/sfx/luxmancer-recharge.mp3` | 6.312 s stereo 48 kHz MP3, played as a held, looping sound by `HoldSound` (`loop:true`). |
| Pyroclast thrown fireball | [Fireball Spell](https://drive.google.com/file/d/1IZt_9179MZL10zSk9OInAT7YSEofI0cN/view?usp=drive_link) | `dist/audio/sfx/pyroclast_fireball_01.wav` | The supplied MP3 is 8.04 s but only its first ~0.95 s carries sound; the runtime copy is trimmed to 1.06 s (with a 60 ms fade) as 16-bit stereo 48 kHz WAV so it does not hold a voice slot for seven silent seconds. |

Neither clip is committed to public GitHub. Copy them into `dist/audio/sfx/` in a private build before publishing to Sites.

## Pyroclast fireball

`Pyroclast.launchFireball` calls `sfx.play('pyroclastFireball',{at:from,volume:hand==='R'?.9:.8})`, playing once per projectile from the hand that releases it. The volley throws three fireballs 0.42 s apart, so the `gap` stays at 0.12 s to give every throw its own transient while the tails overlap naturally. Range is 320 m, matching the height Pyroclast fights at.

Verification: `node QA/pyroclast-fireball-sound-test.mjs` checks the registry entry, mix values, the trimmed WAV header and duration, one panned clip per throw with alternating hand volume, and silence when no projectile slot is free.
