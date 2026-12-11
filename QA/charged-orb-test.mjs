// Volt's Charged Orb basic: hold to drain charge into an orb, release to fire a fast orb that explodes on impact.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from '../dist/vendor/three.module.js';
import {ChargedOrb,CHARGED_ORB,orbPower} from '../dist/charged-orb.js';
import {ABILITIES} from '../dist/loadout-catalog.js';
const lo=orbPower(10),hi=orbPower(60);
assert(hi.damage>lo.damage*6&&hi.radius>lo.radius&&hi.stagger>lo.stagger,'more charge, more damage, blast and stagger');
assert.equal(hi.radius,CHARGED_ORB.maxRadius);assert(Math.abs(hi.damage-16*60*1.25)<1e-6);
const scene=new THREE.Scene();let wall=null;const o=new ChargedOrb(scene,{collide:(a,b)=>wall&&a.z>wall&&b.z<=wall?{point:{x:b.x,y:b.y,z:wall}}:null});
const hits=[];o.onImpact=(p,power)=>hits.push([p.clone(),power]);
o.gather(new THREE.Vector3(),40,0);assert(o.charging&&o.held.visible);
const power=o.fire(new THREE.Vector3(0,2,0),new THREE.Vector3(0,0,-1),40);assert(!o.charging&&o.cooldown>0&&power.spent===40);
wall=-70;for(let i=0;i<60&&!hits.length;i++)o.update(1/60);
assert.equal(hits.length,1,'explodes once');assert(Math.abs(hits[0][0].z+70)<1e-6,'at the wall');assert(hits[0][0].z<-69,'fast: 70 m in under a second');
o.fire(new THREE.Vector3(0,2,0),new THREE.Vector3(0,0,-1),10);wall=null;for(let i=0;i<200&&hits.length<2;i++)o.update(1/60);assert.equal(hits.length,2,'fizzles into a blast at max range');assert(Math.abs(hits[1][0].z+CHARGED_ORB.range)<1);
for(let i=0;i<120;i++)o.update(1/60);assert(!o.root.visible&&!o.shots.length&&!o.bursts.length,'effects clean up');
// Catalog and wiring
const a=ABILITIES.find(x=>x.id==='charged-orb');assert(a&&a.hero==='volt'&&a.slot==='basic'&&a.kinds.includes('charged-orb'));
const src=fs.readFileSync(new URL('../dist/speedster.js',import.meta.url),'utf8');
assert(/stepChargedOrb\(dt,dialog\)/.test(src)&&/allows\('lightning-beam'\)&&\(this\.heldFire\|\|this\.mouseFire\)/.test(src)&&/this\.keys\.has\('j'\)/.test(src),'left click only when Lightning Bolts is not equipped; otherwise the orb has its own trigger');
assert(/this\.onThunderHit\(hit,[^;]*'charged-orb'\)/.test(src),'blast routes hits as charged-orb');
console.log('charged-orb ok');
// Snap Orb variant: no charge-up, flat 25 charge, instant, much faster orb.
{
 const snap=ABILITIES.find(x=>x.id==='charged-orb').variants.find(x=>x.id==='snap-orb');
 assert(snap&&snap.params.cost===25&&snap.params.speed>=CHARGED_ORB.speed*2.5&&snap.change.length>40,'catalog: Snap Orb costs 25 and is far faster');
 const sc=new THREE.Scene(),orb=new ChargedOrb(sc);
 orb.fire(new THREE.Vector3(),new THREE.Vector3(0,0,-1),25,{speed:snap.params.speed,cooldown:snap.params.cooldown});
 const shot=orb.shots[0];orb.update(1/60);assert(Math.abs(shot.position.z+snap.params.speed/60)<1e-6,'moves at the variant speed');
 assert(Math.abs(orb.cooldown-(snap.params.cooldown-1/60))<1e-9,'uses the variant cooldown');
 const plain=new ChargedOrb(new THREE.Scene());plain.fire(new THREE.Vector3(),new THREE.Vector3(0,0,-1),25);plain.update(1/60);assert(Math.abs(plain.shots[0].position.z+CHARGED_ORB.speed/60)<1e-6,'the charged orb keeps its own speed');
 // Real stepChargedOrb against a stub hero
 const src2=fs.readFileSync(new URL('../dist/speedster.js',import.meta.url),'utf8');
 const body=/ stepChargedOrb\(dt,dialog\)\{[\s\S]*?\n \}\n fireChargedOrb/.exec(src2)[0].replace(/\n fireChargedOrb$/,'').trim();
 const step=new Function('CHARGED_ORB','return {'+body+'}')(CHARGED_ORB).stepChargedOrb;
 const fired=[],msgs=[];
 const hero=amount=>({keys:new Set(),orbShot:{cooldown:0,update(dt){this.cooldown=Math.max(0,this.cooldown-dt);},gather(){},cancelGather(){}},orbHold:null,orbDenied:false,heldFire:false,mouseFire:true,active:true,critical:{stunned:false},stunFlash:0,dash:{active:false},thunder:{holding:false},
  energy:{amount,spent:0,spend(n){if(this.amount<n)return false;this.amount-=n;this.spent+=n;return true;}},allows:id=>id==='charged-orb',feedback:{message:m=>msgs.push(m)},character:null,massOrigin:()=>({}),
  fireChargedOrb(spent,from,opts){fired.push({spent,opts});this.orbShot.cooldown=opts.cooldown;},liberation:{loadout:{is:(a,v)=>a==='charged-orb'&&v==='snap-orb',param:(a,k,d)=>snap.params[k]??d}}});
 let h=hero(100);step.call(h,1/60,false);assert.equal(fired.length,1,'fires on the very frame of the click, no hold');assert.equal(h.energy.amount,75,'costs a flat 25');assert.equal(fired[0].opts.speed,snap.params.speed);assert.equal(h.orbHold,null,'never enters the charging state');
 step.call(h,1/60,false);assert.equal(fired.length,1,'respects the cooldown');for(let i=0;i<30;i++)step.call(h,1/60,false);assert(fired.length>=2,'holding keeps firing after the cooldown');
 fired.length=0;h=hero(20);step.call(h,1/60,false);assert.equal(fired.length,0,'not enough charge: nothing fires');assert(msgs.some(m=>/SNAP ORB NEEDS 25/.test(m)),'and it says why');assert.equal(h.energy.amount,20,'nothing is spent');
 console.log('snap-orb ok');
}
