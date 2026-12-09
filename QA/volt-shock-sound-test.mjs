import assert from 'node:assert/strict';import {readFileSync,existsSync} from 'node:fs';
const s=readFileSync(new URL('../dist/sfx.js',import.meta.url),'utf8');
assert.match(s,/voltShock:\['volt_rush_shock_electricity\.mp3'\]/);assert.ok(existsSync(new URL('../dist/audio/sfx/volt_rush_shock_electricity.mp3',import.meta.url)),'sound file present');
console.log('PASS Volt Rush shock uses the electricity sound');
