// Stocked Strike (Shadow Strike variant): stored dash charges, no kill reset; Execution variant is gone.
import assert from 'node:assert/strict';import fs from 'node:fs';
import {ABILITIES} from '../dist/loadout-catalog.js';
const ss=ABILITIES.find(a=>a.id==='shadow-strike');
assert(!ss.variants.some(v=>v.id==='execution'),'Execution variant removed');
const v=ss.variants.find(x=>x.id==='dash-charges');assert(v&&v.params.charges===3&&v.params.recharge===6);
const motion=fs.readFileSync(new URL('../dist/ninja-motion.js',import.meta.url),'utf8');
const body=motion.slice(motion.indexOf(' stockedDash(){'),motion.indexOf(' jump(){'));
const Cls=new Function('return class{'+body+'}')();
const mk=(on=true)=>Object.assign(new Cls(),{liberation:{loadout:{is:(a,b)=>on&&a==='shadow-strike'&&b==='dash-charges',param:(a,k,d)=>v.params[k]??d}},cooldown:0});
const m=mk();assert.equal(m.stockedDash().max,3);assert.equal(m.dashCharges,3);
m.dashCharges=0;m.dashGap=0;for(let i=0;i<60*6.01;i++)m.stepDashStock(1/60);assert.equal(m.dashCharges,1,'one charge back after 6 s');assert(m.cooldown<=1e-6,'usable with a charge');
m.dashCharges=0;m.dashTimer=0;m.stepDashStock(1/60);assert(m.cooldown>5.9,'no charges: cooldown is time to the next');
const off=mk(false);off.stepDashStock(1/60);assert.equal(off.dashCharges,undefined,'off outside the variant');
const kage=fs.readFileSync(new URL('../dist/loadout-kage.js',import.meta.url),'utf8');assert(kage.includes("combat.dashReset=()=>!L.is('shadow-strike','dash-charges')"));
const bat=fs.readFileSync(new URL('../dist/battle.js',import.meta.url),'utf8');assert(bat.includes('paintDashTargets(ninja.motion.stockedDash()?[]:'),'no yellow finish flash while stocked');
console.log('PASS stocked strike: 3 charges, 6 s recharge, no kill reset, no yellow flash');
