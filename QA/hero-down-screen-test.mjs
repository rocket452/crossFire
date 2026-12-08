import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const h=readFileSync(new URL('../dist/mission-hero-health.js',import.meta.url),'utf8'),b=readFileSync(new URL('../dist/battle.js',import.meta.url),'utf8');
assert.match(h,/Restart mission/);assert.match(h,/Quit to mission select/);assert.match(h,/data-down=quit/);
assert.match(b,/DEATH_POINT_FRACTION=\.25/,'75% penalty keeps a quarter');
assert.match(b,/onDown:\(\)=>\{[^}]*bankDeathPoints\(\)/,'dying banks points');
console.log('PASS hero down screen offers restart / quit and banks points at a 75% penalty');
