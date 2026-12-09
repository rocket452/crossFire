import assert from 'node:assert/strict';import {HeroRoster,DEFAULT_HEROES,validRoster} from '../dist/hero-roster.js';
for(const ids of [[],['rift'],['prism'],['prism','volt','violet'],['ninja'],['ninja','volt','violet'],['volt','rift'],['volt','violet','rift']])assert(validRoster(ids));for(const ids of [null,['rift','rift'],['bad'],['volt','violet','rift','mochi'],['solara'],['axo']])assert(!validRoster(ids));const saved=new Map(),storage={getItem:k=>saved.get(k),setItem:(k,v)=>saved.set(k,v)};const r=new HeroRoster({storage});assert.deepEqual(r.active,['volt','violet','rift']);assert(r.apply(['ninja','volt']));assert.deepEqual(new HeroRoster({storage}).active,['ninja','volt']);assert(r.apply(['mochi']));assert.deepEqual(new HeroRoster({storage}).active,['mochi']);assert(!r.apply(['solara'])&&!r.apply(['axo']),'disabled heroes are rejected');assert(r.apply([]));assert.deepEqual(new HeroRoster({storage}).active,[]);assert(!r.apply(['volt','violet','rift','mochi']));console.log('PASS default Rift lineup, zero-to-three selection, duplicate/unknown/four rejection and persistence');
const solo=new HeroRoster({storage:null,maxHeroes:1});assert.deepEqual(solo.active,['ninja']);assert(!solo.apply([]));assert(!solo.apply(['ninja','volt']));assert(solo.apply(['volt']));assert.equal(solo.diagnostics().maxHeroes,1);console.log('PASS isolated single-hero test roster and empty/multiple rejection');

const {evacuationTeam}=await import('../dist/evacuation-briefing.js');
assert(r.apply([...DEFAULT_HEROES]));
assert(r.apply(evacuationTeam('ninja',r.active),{persist:false}));
assert.deepEqual(r.active,['ninja','violet','rift']);
assert.deepEqual(new HeroRoster({storage}).active,DEFAULT_HEROES);
assert.deepEqual(evacuationTeam('volt',['volt','mochi']),['volt','mochi']);
assert.deepEqual(evacuationTeam('ninja',[]),['ninja']);
import {readFileSync} from 'node:fs';
const src=f=>readFileSync(new URL('../dist/'+f,import.meta.url),'utf8');
assert.match(src('battle.js'),/vampireAvailable:testingMode\|\|defenseMode\|\|armyMission/,'Vampire Flyer is selectable in missions');
assert.match(src('battle.js'),/id==='vampire'\?vampire\.player:/,'mission start enters the Vampire Flyer');
assert.match(src('evacuation-briefing.js'),/this\.armyMission\?\['volt','ninja','lux','vampire'\]/,'army missions offer the Vampire Flyer');
console.log('PASS evacuation lead selection preserves support heroes and the saved roster');
assert.match(src('evacuation-briefing.js'),/\n vampire:\{\s*tip:/,'briefing tutorial has a Vampire Flyer entry (selecting him must not throw)');
{const {EvacuationBriefing}=await import('../dist/evacuation-briefing.js').catch(()=>({}));
 if(EvacuationBriefing){const stub=Object.create(EvacuationBriefing.prototype);stub.hero='vampire';stub.inputMode={desktop:true};stub.combatOnly=false;
  assert.match(stub.tutorial(),/bite lunge/i,'vampire tutorial renders');}}
console.log('PASS vampire briefing tutorial');
