import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const h=readFileSync(new URL('../dist/mission-hero-health.js',import.meta.url),'utf8'),b=readFileSync(new URL('../dist/battle.js',import.meta.url),'utf8');
assert.match(h,/Restart mission/);assert.match(h,/Quit to mission select/);assert.match(h,/data-down=quit/);const rep=readFileSync(new URL('../dist/mission-report.js',import.meta.url),'utf8');assert.match(rep,/Death penalty/);assert.match(b,/missionReport\.show\(deathReport/,'death shows the mission report');
assert.match(b,/DEATH_POINT_FRACTION=\.25/,'75% penalty keeps a quarter');
assert.match(b,/onDown:\(\)=>heroDeathSequence\(\)/,'dying runs the death sequence');assert.match(b,/function heroDeathSequence\(\)\{\s*bankDeathPoints\(\)/,'dying banks points');assert.match(b,/DEATH_SCREEN_DELAY=4/,'4s before the loss screen');assert.match(b,/\.knockdown\(/,'hero ragdolls');assert.match(b,/showScreen\(\)/,'screen shown after delay');
console.log('PASS hero down screen offers restart / quit and banks points at a 75% penalty');
{const fs=await import('node:fs');const r=fs.readFileSync(new URL('../dist/hero-ragdoll.js',import.meta.url),'utf8'),bb=fs.readFileSync(new URL('../dist/battle.js',import.meta.url),'utf8');
 assert.match(r,/!this\.stayDown\)this\.beginGetUp/,'a downed hero does not get up');assert.match(bb,/ragdoll\.stayDown=true/,'death keeps the hero down');console.log('stay down PASS');}
