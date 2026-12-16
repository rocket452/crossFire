// A full set of lava spawns is never culled: the early ones stay until killed, and extra lava balls just leave no spawn.
import assert from 'node:assert/strict';
import fs from 'node:fs';
const src=fs.readFileSync(new URL('../dist/mission3-battle.js',import.meta.url),'utf8');
assert(!/oldest\.destroy\(\)/.test(src),'living lava spawns are never destroyed to make room');
assert(/if\(alive\.length>=MISSION3\.maxLavaSpawns\)return;/.test(src),'at the cap a new impact leaves no spawn');
assert(/maxLavaSpawns:12,/.test(src));
console.log('PASS lava spawn cap: no culling of living spawns');
