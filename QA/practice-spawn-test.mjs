import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
const r=f=>readFileSync(new URL('../dist/'+f,import.meta.url),'utf8');
const b=r('battle.js'),c=r('combat-testing.js'),css=r('battle.css'),a=r('action-bar.js'),s=r('sfx.js'),h=r('mission-hero-health.js'),ao=r('audio-options.js');
assert.match(c,/spawnRandom\(\)\{/);assert.match(c,/x:0,y:COMBAT_DRONE\.flight\.altitude,z:0/,'drone spawns at the centre');assert.match(c,/b\.spawnPosition=\{x:0,y:\.1,z:0\}/,'bruiser spawns at the centre');
assert.match(b,/event\.code!=='KeyU'/);assert.match(b,/practice-hint/);assert.match(css,/\.viewer\.is-practice \.mission-bindings\{display:none/,'training hotkey strip removed');assert.match(css,/\.practice-hint/);
assert.match(a,/linear-gradient\(to top,#7fd8ff55/,'cooldown fills upward with a highlight');assert.match(r('liberation.css'),/\.ab-slot\.is-cooling \{ background/,'cooling slot is grayed');
assert.match(s,/healthPickup:\['health_pickup_recharge\.wav'\]/);assert.match(h,/sfx\.play\('healthPickup'/,'health pickup sound');
assert.match(ao,/legacySound/);assert.match(b,/legacySound\.set\(!testingMode\)/,'training arena silences the legacy synthesized cues');assert.match(r('combat-drone.js'),/!legacySound\.enabled/);
console.log('PASS training arena: spawn key + hint, no hotkey strip, legacy synth muted; cooldown fill; health pickup sound');
