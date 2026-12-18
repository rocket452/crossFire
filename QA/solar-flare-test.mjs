// Solar Flare (Lux basic, Z): staggers nearby enemies, a little damage, costs energy and has a cooldown.
import assert from 'node:assert/strict';import fs from 'node:fs';
import {ABILITIES,BASIC_SLOTS} from '../dist/loadout-catalog.js';
const a=ABILITIES.find(x=>x.id==='solar-flare');assert(a&&a.hero==='lux'&&a.slot==='basic'&&a.kinds.includes('flare'));
const v=a.variants[0];assert(v.params.radius===9&&v.params.stagger===1.5&&v.params.damage===40&&v.params.cooldown===12);
const lux=fs.readFileSync(new URL('../dist/luxmancer.js',import.meta.url),'utf8'),sol=fs.readFileSync(new URL('../dist/lux-solar.js',import.meta.url),'utf8');
assert(/flare:20/.test(sol),'costs 20 energy');
assert(lux.includes("this.taps.has('KeyZ')&&h.allows('solar-flare'))h.castFlare()")&&lux.includes("h.cool.flare=Math.max(0"),'Z key and cooldown tick are wired');
const ls=fs.readFileSync(new URL('../dist/loadout-lux.js',import.meta.url),'utf8');assert(ls.includes('combat.flare=origin=>')&&ls.includes("combat.stagger(t.unit,P('solar-flare','stagger',1.5))"));
// Run the real castFlare/flare bodies against stubs.
const castBody=lux.slice(lux.indexOf(' castFlare(){'),lux.indexOf(' allows(id){return !this.liberation'));
const C=new Function('SOLAR_CONFIG','sfx','T','return class{'+castBody+'}')({attackCosts:{flare:20}},{play(){}},{Vector3:class{constructor(x=0,y=0,z=0){Object.assign(this,{x,y,z});}clone(){return new this.constructor(this.x,this.y,this.z);}}});
let flared=0;const hero=Object.assign(new C(),{energy:100,cool:{flare:0},root:{position:new (class{constructor(){this.x=0;this.y=0;this.z=0;}clone(){return Object.assign(new this.constructor(),this);}})()},effects:{},
 spend(c){if(this.energy<c)return false;this.energy-=c;return true;},allows:id=>id==='solar-flare',lowEnergyTime:0,
 liberation:{loadout:{param:(ab,k,d)=>v.params[k]??d},flare(){flared++;return 1;}}});
assert(hero.castFlare()&&flared===1&&hero.energy===80&&hero.cool.flare===12,'casts, spends 20, starts 12 s cooldown');
assert(!hero.castFlare()&&flared===1&&hero.energy===80,'cooldown blocks a second cast');
hero.cool.flare=0;hero.energy=10;assert(!hero.castFlare()&&flared===1,'needs energy');
console.log('PASS solar flare: catalog, Z key, 20 energy, 12 s cooldown, stagger burst');
