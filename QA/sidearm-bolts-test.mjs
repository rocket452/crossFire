// Sidearm (Lightning Bolts variant): a weak, steady stream for long range. It shares Magazine's ammo-bar code, so this checks the
// numbers it feeds that code, the distance curve, the reload that never stalls, and that Magazine itself is untouched.
import assert from 'node:assert/strict';import fs from 'node:fs';
import * as THREE from '../dist/vendor/three.module.js';
import {ABILITIES} from '../dist/loadout-catalog.js';
import {boltRangeFactor,BOLT_RANGE} from '../dist/volt-bolt-range.js';
import {LightningBoltFX} from '../dist/lightning-bolt-fx.js';
const bolts=ABILITIES.find(a=>a.id==='lightning-beam'),v=bolts.variants.find(x=>x.id==='sidearm'),mag=bolts.variants.find(x=>x.id==='magazine');
assert(v&&v.change.length>80&&v.summary,'catalog: Sidearm is a Lightning Bolts variant that explains itself');
assert.equal(new Set(bolts.variants.map(x=>x.id)).size,bolts.variants.length,'variant ids stay unique');
assert.equal(bolts.variants.at(-1).id,'sidearm','added at the end, so no existing variant changes index (unlocks and saves stay valid)');
const P=v.params;
assert.deepEqual([P.max,P.ammoPerBolt,P.reloadSeconds,P.reloadAlways,P.calm],[45,1,1,true,true]);
assert(P.interval<.11&&P.interval>=.06,'faster than the normal bolt (0.11 s): '+P.interval);
// Weak by design: well under a normal bolt per shot.
assert(P.damage>=.2&&P.damage<=.4,'roughly a third of a normal bolt per shot');
const perBolt=150*.1*P.damage*1.25*1.3,normal=150*.1*1.25*1.3;assert(perBolt<normal*.35&&perBolt>normal*.2,'about 7 damage a bolt against about 24: '+perBolt.toFixed(1)+' vs '+normal.toFixed(1));
// Magazine's own numbers are exactly what they were.
assert.deepEqual(mag.params,{max:60,reloadSeconds:1,reloadCost:.5,ammoPerCharge:28/17.5},'Magazine params unchanged');

// ---- the shared ammo-bar code, with Sidearm's params ----
const src=fs.readFileSync(new URL('../dist/speedster.js',import.meta.url),'utf8');
const block=src.slice(src.indexOf(' magazineState(){'),src.indexOf(' updateMagazineHud(){'));
const BOLT={interval:.11,damageSeconds:.1,pose:.16},RUNNER_BEAM={drainPerSecond:17.5};
const Cls=new Function('BOLT','RUNNER_BEAM','return class{'+block+'}')(BOLT,RUNNER_BEAM),fns=Object.fromEntries(Object.getOwnPropertyNames(Cls.prototype).filter(n=>n!=='constructor').map(n=>[n,Cls.prototype[n]]));
const make=(params=P,amount=100)=>({...fns,mag:null,boltClock:0,boltPose:0,reloadPending:false,critical:{stunned:false},liberation:{cast(){},loadout:{param:(a,k,d)=>params[k]??d}},energy:{amount,spent:0,drainBeam(c){const s=Math.min(this.amount,c);this.amount-=s;return s;}}});
const h=make();
let b=h.stepMagazine(1/60,true);
assert(b&&b.mag&&b.calm,'a Sidearm bolt is an ammo-bar bolt in the calm style');
assert(Math.abs(b.seconds-BOLT.damageSeconds*P.damage)<1e-9,'one bolt = '+P.damage+' of a normal bolt\'s damage time: '+b.seconds);
assert.equal(h.energy.amount,100,'bolts cost no charge');assert.equal(h.mag.ammo,44,'one ammo per bolt');assert.equal(h.boltClock,P.interval,'cadence comes from the variant');
// A full magazine is 45 bolts, and fires for about 3.4 s at the real cadence.
{const d=make();let shots=0,t=0;for(let i=0;i<60*20&&shots<45;i++){d.boltClock=Math.max(0,d.boltClock-1/60);const r=d.stepMagazine(1/60,true);if(r)shots++;t=(i+1)/60;if(d.mag.ammo<=0)break;}
 assert.equal(shots,45,'45 bolts a magazine');assert(t>3.2&&t<4.2,'about 3.7 s of continuous fire at 60 fps (12 a second), took '+t.toFixed(2));console.log('45 bolts in',t.toFixed(2),'s at 60 fps');}
// Empty -> reloads by itself in 1 s for 4.5 charge.
{const d=make();d.magazineState();d.mag.ammo=0;d.stepMagazine(1/60,true);assert(d.mag.reloading,'empty magazine starts reloading');
 for(let i=0;i<120&&d.mag.reloading;i++)assert.equal(d.stepMagazine(1/60,true),null,'cannot fire while reloading');
 assert.equal(d.mag.ammo,45);assert(Math.abs(100-d.energy.amount-4.5)<1e-6,'a full reload costs 4.5 charge: '+(100-d.energy.amount));}
// R tops up a partial magazine and only pays for what it loads; R at full ammo does nothing.
{const d=make();d.magazineState();d.mag.ammo=30;d.reloadPending=true;d.stepMagazine(1/60,false);assert(d.mag.reloading,'R starts a reload');
 for(let i=0;i<120&&d.mag.reloading;i++)d.stepMagazine(1/60,false);assert.equal(d.mag.ammo,45);assert(Math.abs(100-d.energy.amount-1.5)<1e-6,'15 ammo costs 1.5 charge');
 d.reloadPending=true;d.stepMagazine(1/60,false);assert(!d.mag.reloading,'no reload at full ammo');}
// The reload never stalls: with a dry tank it still refills, it just costs nothing.
{const d=make(P,0);d.magazineState();d.mag.ammo=0;d.stepMagazine(1/60,true);assert(d.mag.reloading,'reloads with no charge');
 for(let i=0;i<120&&d.mag.reloading;i++)d.stepMagazine(1/60,true);assert.equal(d.mag.ammo,45);assert.equal(d.energy.amount,0,'a dry tank stays at 0, never negative');
 assert(d.stepMagazine(1/60,true),'and it fires again');}
// A partly drained tank pays what it has and loads the rest free.
{const d=make(P,2);d.magazineState();d.mag.ammo=0;for(let i=0;i<120;i++)d.stepMagazine(1/60,false);assert.equal(d.mag.ammo,45);assert.equal(d.energy.amount,0);}
// Stun cancels a reload and holds fire, like Magazine.
{const d=make();d.magazineState();d.mag.ammo=10;d.reloadPending=true;d.stepMagazine(1/60,false);d.critical.stunned=true;assert.equal(d.stepMagazine(1/60,true),null);assert(!d.mag.reloading);}
// Switching from Magazine mid-session never leaves more ammo than the new bar holds.
{const d=make(mag.params);d.magazineState();assert.equal(d.mag.ammo,60);d.liberation.loadout.param=(a,k,dflt)=>P[k]??dflt;d.stepMagazine(1/60,false);assert.equal(d.mag.ammo,45);}
// Magazine behaves exactly as before with the shared code: free ammo to empty, the old reload that stalls with no charge.
{const d=make(mag.params);let n=0;while(d.mag?.ammo!==0&&n<100){d.boltClock=0;const r=d.stepMagazine(1/60,true);if(r){n++;assert(!r.calm&&r.seconds<=BOLT.damageSeconds+1e-9&&(n>1||Math.abs(r.seconds-BOLT.damageSeconds)<1e-9),'Magazine bolts are full damage (the last one is the partial rest of the bar) and not calm');}if(!d.mag)continue;}
 assert(n>=19&&n<=20,'Magazine fires 20 bolts, fired '+n);
 const z=make(mag.params,0);z.magazineState();z.mag.ammo=0;assert.equal(z.stepMagazine(1/60,true),null);assert(!z.mag.reloading,'Magazine with no charge still stalls');}

// ---- distance: flat cost, gentle falloff ----
const curve=P.curve,at=d=>boltRangeFactor(d,curve),dflt=boltRangeFactor(BOLT_RANGE.far);
assert.deepEqual(at(10),{cost:1,damage:1,t:0},'close: full');
for(const d of [14,32,50.05,200])assert.equal(at(d).cost,1,'no ammo surcharge at '+d+' m');
assert(Math.abs(at(50.05).damage-.75)<1e-9&&at(32).damage<1&&at(32).damage>at(50.05).damage,'a quarter of the damage is lost at the limit, linearly');
assert(dflt.cost===2.5&&Math.abs(dflt.damage-.6)<1e-9&&BOLT_RANGE.costMax===2.5,'the default curve every other variant uses is untouched');
assert.deepEqual(boltRangeFactor(45,undefined),boltRangeFactor(45),'no curve param -> the default curve');
const far=150*BOLT.damageSeconds*P.damage*1.25*1.3*at(50.05).damage;assert(far>5&&far<6,'about 5.5 a bolt at 50 m: '+far.toFixed(2));
console.log('sidearm bolt: close '+perBolt.toFixed(1)+', limit '+far.toFixed(1)+' damage, 45 bolts a magazine');

// ---- wiring in the player code ----
assert(/usesAmmoBar\(\)\{const L=this\.liberation\?\.loadout;return !!L&&\(L\.is\('lightning-beam','magazine'\)\|\|L\.is\('lightning-beam','sidearm'\)\);\}/.test(src),'one helper names both ammo-bar variants');
assert(/abilityControls\.reload=\(\)=>\{if\(this\.active&&this\.usesAmmoBar\(\)/.test(src),'R reloads Sidearm too');
assert(/else if\(this\.usesAmmoBar\(\)\)bolt=this\.stepMagazine\(dt,requested\)/.test(src),'the trigger runs the ammo-bar step for both');
assert(/const on=this\.active&&this\.usesAmmoBar\(\)/.test(src),'the ammo bars show for both');
assert(/boltRangeFactor\(from\.distanceTo\(target\),this\.liberation\?\.loadout\?\.param\('lightning-beam','curve',undefined\)\)/.test(src),'the distance curve comes from the variant');
assert(/this\.boltFX\.fire\(from,end,hit,calm\)/.test(src)&&/this\.boltCalm=!!bolt\.calm/.test(src),'the calm style reaches the effect');
// The other variants never read the new params.
assert(!/is\('lightning-beam','sidearm'\)/.test(src.replace(/usesAmmoBar\(\)\{[^\n]*\n/,'')),'nothing else in the player code special-cases Sidearm');

// ---- the calm effect: thinner, straighter, no side arcs ----
{const fx=new LightningBoltFX(new THREE.Scene()),from=new THREE.Vector3(0,2,0),end=new THREE.Vector3(0,3,-60);
 const spread=bolt=>Math.max(...bolt.points.slice(1,-1).map((p,i)=>Math.hypot(p.x,p.y-(2+(i+1)/8))));
 let calmMax=0,fullMax=0;for(let i=0;i<40;i++){fx.clear();fx.fire(from,end,true,true);const live=fx.bolts.filter(x=>x.age!==Infinity);assert.equal(live.length,1,'calm bolt has no side arcs');assert.equal(live[0].thin,.55);calmMax=Math.max(calmMax,spread(live[0]));
  fx.clear();for(const x of fx.bolts)x.age=Infinity;fx.fire(from,end,true,false);const main=fx.bolts[(fx.next+fx.bolts.length-1)%fx.bolts.length];fullMax=Math.max(fullMax,spread(fx.bolts.filter(x=>x.age!==Infinity)[0]));}
 assert(calmMax<fullMax*.6,'calm bolts wander far less ('+calmMax.toFixed(2)+' vs '+fullMax.toFixed(2)+')');
 fx.clear();for(const x of fx.bolts)x.age=Infinity;fx.fire(from,end,true,false);assert.equal(fx.bolts.find(x=>x.age!==Infinity).thin,1,'the normal bolt keeps its width');
 for(let i=0;i<30;i++)fx.update(1/60);assert(fx.bolts.every(x=>x.age===Infinity),'calm bolts clean up too');}
console.log('sidearm bolts ok');
