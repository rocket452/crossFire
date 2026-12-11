// Magazine variant of Lightning Bolts: free ammo bolts; the ammo reloads only when empty or on R, and a reload costs main charge.
import assert from 'node:assert/strict';import fs from 'node:fs';
import {ABILITIES} from '../dist/loadout-catalog.js';
const v=ABILITIES.find(a=>a.id==='lightning-beam').variants.find(x=>x.id==='magazine');assert(v&&v.params.max===60&&v.params.reloadCost>0);
const src=fs.readFileSync(new URL('../dist/speedster.js',import.meta.url),'utf8');
const block=src.slice(src.indexOf(' magazineState(){'),src.indexOf(' updateMagazineHud(){'));
const BOLT={interval:.11,damageSeconds:.1,pose:.16},RUNNER_BEAM={drainPerSecond:17.5};
const Mag=new Function('BOLT','RUNNER_BEAM','return class{'+block+'}')(BOLT,RUNNER_BEAM),fns=Object.fromEntries(Object.getOwnPropertyNames(Mag.prototype).filter(n=>n!=='constructor').map(n=>[n,Mag.prototype[n]]));
const make=()=>({...fns,mag:null,boltClock:0,boltPose:0,reloadPending:false,critical:{stunned:false},liberation:{cast(){},loadout:{param:(a,k,d)=>v.params[k]??d}},energy:{amount:100,spent:0,drainBeam(c){const s=Math.min(this.amount,c);this.amount-=s;return s;}}});
const fire=(h,n)=>{let last;for(let i=0;i<n;i++){h.boltClock=0;last=h.stepMagazine(1/60,true);}return last;};
const h=make();
let b=h.stepMagazine(1/60,true);assert(b&&b.mag&&h.energy.amount===100&&h.mag.ammo<60,'bolts spend ammo, not charge');
// Never refills by itself, however long we wait.
for(let i=0;i<60*10;i++)h.stepMagazine(1/60,false);assert(h.mag.ammo<60&&h.mag.ammo>0&&!h.mag.reloading,'no passive refill');
// R reloads a partial magazine and drains main charge in proportion.
const before=h.mag.ammo;h.reloadPending=true;h.stepMagazine(1/60,false);assert(h.mag.reloading,'R starts a reload');
let e0=h.energy.amount;for(let i=0;i<120&&h.mag.reloading;i++){assert.equal(h.stepMagazine(1/60,true),null,'cannot fire while reloading');}
assert.equal(h.mag.ammo,60);assert(Math.abs((100-h.energy.amount)-(60-before)*.5)<1e-6,'reload cost = 0.5 charge per ammo point: '+(100-h.energy.amount));
// R at full ammo does nothing.
h.reloadPending=true;h.stepMagazine(1/60,false);assert(!h.mag.reloading,'no reload at full ammo');
// Firing until empty auto-reloads, paid from charge.
h.energy.amount=100;let shots=0;while(h.mag.ammo>0&&shots<200){h.boltClock=0;if(h.stepMagazine(1/60,true))shots++;}
assert(shots>=13&&shots<=14,'60 ammo = 14 bolts (1.5 s at 40 ammo per second), got '+shots);assert.equal(h.energy.amount,100,'no charge spent while ammo lasted');
h.stepMagazine(1/60,true);assert(h.mag.reloading,'empty magazine reloads automatically');
for(let i=0;i<120&&h.mag.reloading;i++)h.stepMagazine(1/60,true);assert.equal(h.mag.ammo,60);assert(Math.abs(h.energy.amount-70)<1e-6,'full reload costs 30 charge');
// No charge: the reload stalls and nothing fires.
const z=make();z.magazineState();z.mag.ammo=0;z.energy.amount=0;assert.equal(z.stepMagazine(1/60,true),null);assert(!z.mag.reloading&&z.mag.ammo===0,'no charge, no reload');
// Partial charge: only the affordable ammo is loaded.
const y=make();y.magazineState();y.mag.ammo=0;y.energy.amount=10;for(let i=0;i<120;i++)y.stepMagazine(1/60,false);assert(Math.abs(y.mag.ammo-20)<1e-6&&y.energy.amount===0,'10 charge buys 20 ammo');
// Long-shot surcharge drains ammo first, then charge.
const g=make();g.magazineState();const k=40/17.5;g.mag.ammo=2;g.drainMagazine(3);assert(g.mag.ammo===0&&Math.abs(g.energy.amount-(100-(3*k-2)/k))<1e-9,'surcharge drains ammo at double rate, remainder from charge');
console.log('magazine bolts ok');
// A full magazine drains in 1.5 s of continuous fire (40 ammo per second).
{const d=make();let t=0,ammoStart=60;d.magazineState();for(let i=0;i<600&&d.mag.ammo>0;i++){d.boltClock=Math.max(0,d.boltClock-1/60);const b=d.stepMagazine(1/60,true);if(b)d.boltClock=BOLT.interval;t=(i+1)/60;}assert(t>=1.35&&t<=1.6,'empties in about 1.5 s, took '+t);console.log('full magazine drained in',t.toFixed(2),'s');}
