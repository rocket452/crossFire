// Storm Surge (Lightning Bolts variant): hold to store charge, release to unload it as a stream of bolts that lasts as long as the store.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {ABILITIES} from '../dist/loadout-catalog.js';
const a=ABILITIES.find(x=>x.id==='lightning-beam'),v=a.variants.find(x=>x.id==='storm-surge');
assert(v&&v.params.max===60&&v.params.damage>1&&v.change.length>40,'catalog: Storm Surge is a Lightning Bolts variant');
const src=fs.readFileSync(new URL('../dist/speedster.js',import.meta.url),'utf8');
const body=/ stepSurge\(dt,requested\)\{[\s\S]*?\n \}\n stepChargedOrb/.exec(src)[0].replace(/\n stepChargedOrb$/,'');
const BOLT={interval:.11,damageSeconds:.1,pose:.16},RUNNER_BEAM={drainPerSecond:17.5};
const method=new Function('BOLT','RUNNER_BEAM','return {'+body.trim().replace(/^stepSurge/,'stepSurge')+'}')(BOLT,RUNNER_BEAM).stepSurge;
const make=amount=>({surge:null,boltClock:0,boltPose:0,critical:{stunned:false},energy:{amount,spent:0},orbShot:{gather(){this.g=(this.g||0)+1;},cancelGather(){this.c=(this.c||0)+1;}},
 liberation:{cast(){},loadout:{param:(ab,k,d)=>v.params[k]??d}},character:null,massOrigin:()=>({})});
const run=(h,hold,seconds)=>{const out=[];for(let t=0;t<seconds;t+=1/60){h.boltClock=Math.max(0,h.boltClock-1/60);h.boltPose=Math.max(0,h.boltPose-1/60);out.push(method.call(h,1/60,hold));}return out;};
// holding stores charge from the tank and fires nothing
let h=make(100);let out=run(h,true,1.5);
assert(out.every(b=>!b),'no bolts while charging');assert(Math.abs(h.surge.stored-60)<.5&&Math.abs(h.energy.amount-40)<.5,'60 charge moves from the tank into the store at the capped amount');
// the store is capped, and holding longer takes no more
run(h,true,1);assert(h.surge.stored<=60+1e-6,'capped at 60');
// releasing unloads it as a stream for about stored/17.5 seconds
out=run(h,false,6);const bolts=out.filter(Boolean);
assert(bolts.length>=29&&bolts.length<=32,'a full store is about 3.4 s of 9-a-second bolts: '+bolts.length);
assert(bolts.every(b=>b.surge&&b.bonus===v.params.damage&&b.seconds===.1),'bolts are flagged and hit harder');
assert(h.surge.burst<=0&&h.surge.stored===0,'the store is empty afterwards');assert(h.energy.amount<=40.5,'no extra charge drawn during the burst');
// a tap below the minimum refunds the store
h=make(100);run(h,true,.1);assert(h.surge.stored>0&&h.surge.stored<10);run(h,false,.2);assert(Math.abs(h.energy.amount-100)<1e-6&&h.surge.stored===0,'a too-small store is refunded');
// being stunned while charging refunds it
h=make(100);run(h,true,1);h.critical.stunned=true;run(h,true,.05);assert(h.surge.stored===0&&Math.abs(h.energy.amount-100)<1e-6,'stun refunds the store');
// a smaller store is a shorter burst
h=make(100);run(h,true,.5);const small=run(h,false,6).filter(Boolean).length;assert(small<bolts.length/2+2&&small>=5,'less stored, shorter burst: '+small);
// wiring
assert(/is\('lightning-beam','storm-surge'\)\)bolt=this\.stepSurge/.test(src),'the bolt path uses it');
assert(/surge\.burst=Math\.max\(0,this\.surge\.burst-BOLT\.interval\*\(range\.cost-1\)\)/.test(src),'long shots burn the store faster');
assert(!/stepSurge[\s\S]{0,900}attackMovementLocked/.test(src),'it never roots Volt');
console.log('storm-surge ok');
