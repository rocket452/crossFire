// Debug option "No ability cooldowns": stored with the other debug settings, off by default, shown as a checkbox next to them.
import assert from 'node:assert/strict';import fs from 'node:fs';
const store=new Map();globalThis.localStorage={getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v)};globalThis.location={search:''};
const S=await import('../dist/loadout-store.js?v=legion-1');
assert.equal(S.debugSettings().noCooldown,false,'off by default');assert.equal(S.debugNoCooldown(),false);
S.setDebug('noCooldown',true);assert.equal(S.debugSettings().noCooldown,true);assert.equal(S.debugNoCooldown(),true,'on when ticked');
S.setDebug('noCooldown',false);assert.equal(S.debugNoCooldown(),false);
for(const f of ['loadout-ui.js','evacuation-briefing.js'])assert(fs.readFileSync('dist/'+f,'utf8').includes('data-debug="noCooldown"'),f+' shows the checkbox');
const battle=fs.readFileSync('dist/battle.js','utf8');assert(/clearDebugCooldowns\(\);updateActionBar\(\)/.test(battle),'cooldowns are wiped every frame');
console.log('PASS debug option: no ability cooldowns');
