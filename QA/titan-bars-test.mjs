// Mission 4: each spawned Titan gets its own health bar at the top of the screen.
import assert from 'node:assert/strict';import fs from 'node:fs';
const els=[];const mk=()=>{const e={children:[],classList:{s:new Set(),add(c){this.s.add(c);},toggle(c,on){on?this.s.add(c):this.s.delete(c);}},style:{},hidden:false,attrs:{},set innerHTML(v){this._h=v;this.q={b:mk(),span:mk(),'.titan-bar-meter':mk(),i:mk()};},append(c){this.children.push(c);},querySelector(s){return this.q?.[s]||mk();},setAttribute(k,v){this.attrs[k]=v;},set className(v){this._c=v;},get className(){return this._c;}};return e;};
globalThis.document={createElement:()=>mk()};
const {TitanBars}=await import('../dist/titan-bars.js');
const host=mk(),bars=new TitanBars(host);
bars.update([]);assert.equal(bars.el.hidden,true,'hidden before any Titan spawns');
const T=(hp,spawned=true,dead=false)=>({spawned,dead,combatUnit:{health:hp,maxHealth:2600}});
bars.update([T(2600),T(1300),T(0,false)]);
assert.equal(bars.el.hidden,false);assert.equal(bars.bars.length,2,'one bar per spawned Titan');
assert.equal(bars.bars[0].pct.textContent,'100%');assert.equal(bars.bars[1].pct.textContent,'50%');assert.equal(bars.bars[1].fill.style.width,'50%');
bars.update([T(2600),T(0,true,true),T(500)]);
assert.equal(bars.bars.length,3);assert.equal(bars.bars[1].pct.textContent,'DOWN');assert(bars.bars[1].el.classList.s.has('is-dead'));
const battle=fs.readFileSync('dist/battle.js','utf8');assert.match(battle,/titanBars\.update\(/);assert.match(fs.readFileSync('dist/battle.css','utf8'),/\.titan-bars\{/);
console.log('PASS each Titan has its own top-of-screen health bar');
// Mission 2 reuses the bars for its Dreadnoughts, with its own label.
{const src=(await import('node:fs')).readFileSync(new URL('../dist/titan-bars.js',import.meta.url),'utf8');
assert(/label='TITAN-06'/.test(src)&&/this\.label\+' · '/.test(src),'bar label is configurable');
const css=(await import('node:fs')).readFileSync(new URL('../dist/battle.css',import.meta.url),'utf8');
assert(/\.mission2-bunker-hud\{top:auto;bottom:12px;left:12px/.test(css)&&/is-mission4 #defense-hud\.rocket-hud\{top:auto!important;bottom:12px!important;left:12px!important/.test(css),'protected-object bars sit bottom-left');
const b=(await import('node:fs')).readFileSync(new URL('../dist/battle.js',import.meta.url),'utf8');assert(/label:'DREADNOUGHT'/.test(b));}
