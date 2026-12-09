import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
const s=readFileSync(new URL('../dist/speedster.js',import.meta.url),'utf8');
assert.match(s,/export const VOLT_BEAM_DAMAGE_BONUS=1\.3;/);assert.match(s,/damageTime\*=beamLook\([^)]*\)\.damage\*VOLT_BEAM_DAMAGE_BONUS;/,'beam damage scaled by the bonus');
console.log('PASS Volt Rush lightning beam damage +30%');
