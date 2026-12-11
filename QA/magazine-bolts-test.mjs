// Magazine variant of Lightning Bolts: ammo bar first, main charge when dry, ammo returns only after a full refill.
import assert from 'node:assert/strict';import fs from 'node:fs';
import {ABILITIES} from '../dist/loadout-catalog.js';
const v=ABILITIES.find(a=>a.id==='lightning-beam').variants.find(x=>x.id==='magazine');assert(v&&v.params.max===60&&v.params.regen>0);
const src=fs.readFileSync(new URL('../dist/speedster.js',import.meta.url),'utf8');
const block=src.slice(src.indexOf(' magazineState(){'),src.indexOf(' updateMagazineHud(){'));
const BOLT={interval:.11,damageSeconds:.1,pose:.16},RUNNER_BEAM={drainPerSecond:17.5};
const Mag=new Function('BOLT','RUNNER_BEAM','return class{'+block+'}')(BOLT,RUNNER_BEAM),fns=Object.fromEntries(Object.getOwnPropertyNames(Mag.prototype).filter(n=>n!=='constructor').map(n=>[n,Mag.prototype[n]]));
const make=()=>{const h={...fns,mag:null,boltClock:0,boltPose:0,critical:{stunned:false},liberation:{cast(){},loadout:{param:(a,k,d)=>v.params[k]??d}},energy:{amount:100,beamReady:true,drainBeam(c){const s=Math.min(this.amount,c);this.amount-=s;return s;}}};return h;};
const h=make();
// Fires from ammo, not charge, at full strength.
let b=h.stepMagazine(1/60,true);assert(b&&b.mag&&h.energy.amount===100&&h.mag.ammo<60,'ammo is spent, charge untouched');
// Fire until dry.
let shots=1;while(!h.mag.dry&&shots<200){h.boltClock=0;b=h.stepMagazine(1/60,true);assert(b);shots++;}
assert(h.mag.dry&&h.mag.ammo===0&&shots>=30&&shots<=32,'60 ammo ≈ 31 bolts, got '+shots);assert.equal(h.energy.amount,100,'no charge used while ammo lasted');
// Dry: bolts now use the main charge and are not "mag" bolts.
h.boltClock=0;b=h.stepMagazine(1/60,true);assert(b&&!b.mag&&h.energy.amount<100,'dry bolts drain the main charge');
// Does not refill while still firing.
for(let i=0;i<120;i++){h.boltClock=0;h.stepMagazine(1/60,true);}assert.equal(h.mag.ammo,0,'no refill while firing');
// Idle: waits the delay, then refills; only returns to ammo once completely full.
for(let i=0;i<20;i++)h.stepMagazine(1/60,false);assert.equal(h.mag.ammo,0,'0.5 s idle delay');
for(let i=0;i<60;i++)h.stepMagazine(1/60,false);assert(h.mag.ammo>10&&h.mag.ammo<60&&h.mag.dry,'partly refilled is still dry');
h.energy.amount=100;h.boltClock=0;b=h.stepMagazine(1/60,true);assert(b&&!b.mag,'a partly refilled magazine still fires from charge');
for(let i=0;i<60*6;i++)h.stepMagazine(1/60,false);assert(h.mag.ammo===60&&!h.mag.dry,'full refill re-arms the ammo');
h.boltClock=0;b=h.stepMagazine(1/60,true);assert(b&&b.mag,'fires from ammo again');
// Surcharge on long shots drains ammo first, spilling into charge.
const g=make();g.magazineState();g.mag.ammo=1;g.drainMagazine(3);assert(g.mag.dry&&g.mag.ammo===0&&Math.abs(g.energy.amount-98)<1e-9);
console.log('magazine bolts ok');
