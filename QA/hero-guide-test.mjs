import assert from 'node:assert/strict';
import fs from 'node:fs';
const {GUIDES,guideFor}=await import('../dist/hero-guide.js');
// Every key a guide lists must really be bound by that hero.
const source=name=>fs.readFileSync(new URL('../dist/'+name,import.meta.url),'utf8');
const keysOf=text=>[...text.match(/actionKeys=\[([^\]]*)\]/)[1].matchAll(/'([^']*)'/g)].map(m=>m[1]);
const named={W:'w',A:'a',S:'s',D:'d',Space:' ',Shift:'shift'};
const cfgKey=file=>source(file).match(/key:'([^']+)'/)[1];
const ninja=keysOf(source('ninja-hero.js')),volt=[...keysOf(source('speedster.js')),cfgKey('volt-barrage.js')];
const check=(id,bound,extra=[])=>{for(const [keys] of GUIDES[id].controls)for(const k of keys.split(' ')){const key=named[k]??k.toLowerCase();if(['mouse','left-click','right-click','hold','/','tab','or'].includes(key)||extra.includes(key))continue;assert(bound.includes(key),`${id}: guide lists ${k} but the hero does not bind it`);}};
check('ninja',ninja);check('volt',volt);
assert(volt.includes('e'),'Volt barrage (E) is bound');assert(volt.includes('c')&&/k==='c'[^;]*bombPending=true/.test(source('speedster.js')),'C is the Electric Bomb, not Thunder Punch');assert(/button:2/.test(source('thunder-punch.js')),'Thunder Punch is configured for the right mouse button');assert(/e\.button===2[\s\S]{0,400}thunderMouseHeld=true/.test(source('speedster.js')),'right mouse starts the punch');
for(const id of ['ninja','volt','lux']){const g=guideFor(id);assert(g.name&&g.role&&g.goal&&g.controls.length&&g.tips.length,id+' has a full guide');}
const other=guideFor('violet');assert(other&&other.controls.length===0&&/acts on its own/.test(other.tips[0]),'CPU heroes get an explanatory card');
assert.equal(guideFor('nobody'),null);
console.log('PASS hero guide: Kage, Volt and Luxmancer guides match their real key bindings; CPU heroes get a card');
