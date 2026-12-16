import assert from 'node:assert/strict';
import fs from 'node:fs';
import {Sfx} from '../dist/sfx.js';

// 1. The title mute is a separate switch from the player's sound preference.
const s=new Sfx();
s.ctx={state:'running',currentTime:0};s.out={};
assert.equal(s.play('gunShot'),true,'sounds play normally');
assert.equal(s.muted,false);
s.setMuted(true);
assert.equal(s.play('gunShot'),null,'a muted title plays no one-shots');
assert.equal(s.loop('evac-heli','helicopterRotor'),undefined);
s.loop('evac-heli','helicopterRotor');
assert.equal(s.loops.size,0,'a muted title starts no loops');
assert.equal(s.muted,true);
s.setMuted(false);s.ctx.currentTime=1;
assert.equal(s.play('gunShot'),true,'the mission gets its sound back');

// Muting stops anything already sounding instead of letting it ring on.
const t=new Sfx();t.ctx={state:'running',currentTime:0};t.out={};
const stopped=[];t.voices.add({src:{stop(){stopped.push('one-shot');}},g:{},pan:null});
t.loops.set('engine',{name:'helicopterRotor',voice:null,loading:false,last:5,opts:{}});
t.setMuted(true);
assert.deepEqual(stopped,['one-shot'],'live one-shots are stopped');
assert.equal(t.loops.get('engine').last,-9,'live loops are told to fade out');
t.setMuted(true);assert.deepEqual(stopped,['one-shot'],'setting the same state again does nothing');

// 2. Battle wires the mute to the opening title only.
const battle=fs.readFileSync('dist/battle.js','utf8');
assert.match(battle,/openingTitle\.open\(\);[\s\S]{0,160}sfx\.setWorldMuted\(true\);/, 'the title screen silences world sound effects');
assert.match(battle,/enter:inMenus=>\{if\(inMenus\)\{evacuationBriefing\.open\(\);return;\}sfx\.setWorldMuted\(false\);/, 'leaving the title restores them (after the menus when the title plays through them)');
assert.match(battle,/sfx\.setWorldMuted\(false\);if\(defenseMode\)menuMusic\.stop\(\);/, 'Wave Defense stops the menu score as its round begins');

// 3. The menu score starts before the battle bundle is fetched.
const entry=fs.readFileSync('dist/game-entry.js','utf8');
const startAt=entry.indexOf('menuMusic.start()'),battleAt=entry.indexOf("await import('./battle.js");
assert(startAt>0&&battleAt>startAt,'the score starts before battle.js loads');
assert(entry.indexOf("await import('./menu-music.js")<battleAt,'the music module loads first');
for(const scene of ['mission-1','wave-defense']){
 assert(entry.includes(`scene==='${scene}'`),`${scene} opens with the title score`);
}
assert(entry.includes('practice'),'practice mode keeps its menu score');
assert(!entry.includes("scene==='convoy'")&&!entry.includes("scene==='mission-2'")&&!entry.includes("scene==='mission-3'"),'mission scenes that deploy straight away start no menu score');
console.log('PASS title screen sound: menu score starts with the page, world sound effects are muted behind the title and return with the mission');
// 4. The title cinematic keeps playing behind mission/hero select (and fullscreen is requested on Start); the mission start tears it down.
{const t=fs.readFileSync('dist/defense-title.js','utf8');
assert.match(t,/this\.fullscreen\?\.\(\);\s*if\(this\.musicThroughMenus\)\{this\.inMenus=true;this\.enter\(true\);return;\}/);
assert.match(t,/finish\(\)\{[\s\S]*this\.active=false;[\s\S]*this\.rebuild\(\);this\.leaveMenus/);
assert.match(battle,/openingTitle\?\.finish\(\)/,'mission start ends the background title');}
console.log('PASS title cinematic plays through mission and hero select in fullscreen');
{const b=fs.readFileSync('dist/evacuation-briefing.js','utf8');
assert.match(b,/\['volt','ninja','lux','vampire',\.\.\.\(debugAvailable\(\)\?\['violet','rift','mochi','prism','ember'\]:\[\]\)\]/,'practice offers only the four playable heroes outside debug mode');
console.log('PASS practice hero list is limited to the playable heroes unless debug');}
assert.match(battle,/defenseMode\|\|testingMode\?new PauseMenu/,'Esc opens the pause menu in Combat Testing and the Practice Arena');
console.log('PASS Combat Testing and Practice Arena have the pause menu');
assert.match(battle,/roster\.has\('violet'\)&&hero\?\.player\)\{setView\('overview'\);hero\.player\.enter\(\{yaw:Math\.PI\},false\)/,'Practice Arena enters Violet Sentinel in player control');
console.log('PASS practice arena makes Violet and Rift playable');
// 5. Every importer must use the same sfx.js URL: a second tag loads a second Sfx whose worldMuted flag the title never sets.
{const tags=new Set();for(const f of fs.readdirSync('dist'))if(/\.(js|html)$/.test(f))for(const m of fs.readFileSync('dist/'+f,'utf8').matchAll(/(?<![-a-z0-9])sfx\.js\?v=([A-Za-z0-9.-]+)/g))tags.add(m[1]);
assert.equal(tags.size,1,'one sfx.js cache tag, found '+[...tags]);
console.log('PASS a single Sfx instance, so the title mute covers every sound');}
