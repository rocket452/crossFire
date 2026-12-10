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
assert(/stepChargedOrb\(dt,dialog\)/.test(src)&&/allows\('charged-orb'\)&&!this\.allows\('lightning-beam'\)/.test(src),'left click only when Lightning Beam is not equipped');
assert(/this\.onThunderHit\(hit,[^;]*'charged-orb'\)/.test(src),'blast routes hits as charged-orb');
console.log('charged-orb ok');
