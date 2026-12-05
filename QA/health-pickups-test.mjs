import assert from 'node:assert/strict';
import * as THREE from '../dist/vendor/three.module.js';
import {HealthPickups,HEALTH_PICKUPS as C} from '../dist/health-pickups.js';
import {LoadoutBuild} from '../dist/loadout-run.js';
import {LiberationBuild} from '../dist/liberation-build.js';
const seeded=seed=>()=>{seed=(seed*16807)%2147483647;return (seed-1)/2147483646;};
const scene=new THREE.Scene(),P=new HealthPickups(scene,{random:seeded(11)});
// Rendering budget: two instanced draw calls, no lights, no shadows, fixed pool.
assert.equal(scene.children.length,2);assert(scene.children.every(o=>o.isInstancedMesh&&!o.castShadow&&!o.receiveShadow));assert.equal(P.core.instanceMatrix.count,C.maxActive);
assert.equal(P.diagnostics().drawCalls,2);
// Drop odds: bigger tiers drop more often, and a bigger share of those drops are the large orb.
const odds={};for(const tier of Object.keys(C.drops)){let drops=0,large=0;const r=new HealthPickups(new THREE.Scene(),{random:seeded(5)});for(let i=0;i<20000;i++){const s=r.roll(tier);if(s){drops++;if(s==='large')large++;}}odds[tier]={drop:drops/20000,large:drops?large/drops:0};}
const order=['street','drone','skitter','elite','miniboss','boss'];
for(let i=1;i<order.length;i++){assert(odds[order[i]].drop>=odds[order[i-1]].drop,order[i]+' drops at least as often as '+order[i-1]);assert(odds[order[i]].large>=odds[order[i-1]].large-.02,order[i]+' favours large orbs at least as much');}
assert.equal(odds.street.large,0,'the smallest enemies never drop the large orb');assert(odds.street.drop>.05&&odds.street.drop<.2);assert.equal(odds.boss.drop,1);assert.equal(odds.boss.large,1);assert.equal(odds.miniboss.drop,1);
assert.equal(P.roll('nonsense'),null);
// Falling, landing, collecting and healing.
const hero=new THREE.Vector3(0,0,0),healed=[];
P.reset();P.spawn(new THREE.Vector3(30,6,30),false);P.spawn(new THREE.Vector3(40,2,30),true);
for(let i=0;i<180;i++)P.update(1/60,hero,(a,l)=>healed.push([a,l]));
assert.equal(P.active,2);assert(P.items.filter(i=>i.active).every(i=>i.settled&&i.y>0),'orbs fall, bounce and settle above the ground');assert.equal(healed.length,0,'far away orbs are not collected');
hero.set(30,0,30);P.update(1/60,hero,(a,l)=>healed.push([a,l]));assert.deepEqual(healed,[[C.heal.small,false]]);
hero.set(40,0,31);P.update(1/60,hero,(a,l)=>healed.push([a,l]));assert.deepEqual(healed[1],[C.heal.large,true]);assert(C.heal.large>C.heal.small*2);assert(C.radius.large>C.radius.small*1.8);assert.equal(P.active,0);assert.equal(P.core.count,0);assert(!P.core.visible,'nothing is drawn with no orbs out');
// Magnet: a settled orb drifts to a nearby hero and is picked up.
P.reset();P.spawn(new THREE.Vector3(5,0,0),false);hero.set(0,0,0);let got=0;for(let i=0;i<240;i++)P.update(1/60,hero,()=>got++);assert.equal(got,1,'nearby orb is drawn in and collected');
// Expiry, bounded pool, recycling the oldest.
P.reset();P.spawn(new THREE.Vector3(80,0,80),false);hero.set(0,0,0);for(let i=0;i<60*(C.lifetime+1);i++)P.update(1/60,hero,()=>{});assert.equal(P.active,0,'uncollected orbs expire');
P.reset();for(let i=0;i<C.maxActive*3;i++){P.spawn(new THREE.Vector3(60+i,0,60),i%2===0);P.update(.05,hero,()=>{});}assert(P.active<=C.maxActive);assert.equal(P.core.count<=C.maxActive,true);
// Heal is capped at max health for both build types and never goes negative.
for(const Build of[LoadoutBuild,LiberationBuild]){const b=new Build('volt');b.hp=100;assert.equal(b.heal(C.heal.large),b.maxHP-100);assert.equal(b.hp,b.maxHP);assert.equal(b.heal(15),0);b.hp=10;assert.equal(b.heal(15),15);assert.equal(b.heal(-5),0);}
// Per-frame cost with a full pool.
P.reset();for(let i=0;i<C.maxActive;i++)P.spawn(new THREE.Vector3(70+i,0,70),i%2===0);for(let i=0;i<120;i++)P.update(1/60,hero,()=>{});
const t0=performance.now();for(let i=0;i<10000;i++)P.update(1/60,hero,()=>{});const per=(performance.now()-t0)/10000;assert(per<.05,'update with 16 orbs costs '+per.toFixed(4)+' ms');
console.log('PASS health pickups: 2 draw calls, bounded pool, tiered odds',JSON.stringify(Object.fromEntries(Object.entries(odds).map(([k,v])=>[k,[+v.drop.toFixed(2),+v.large.toFixed(2)]]))),'update '+per.toFixed(4)+' ms/frame at 16 orbs');
