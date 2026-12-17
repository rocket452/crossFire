// Astra Ronin's death throws sparks and smoke: a big burst at the kill, then more along the collapse, thinning out over a few seconds.
import assert from 'node:assert/strict';import * as THREE from '../dist/vendor/three.module.js';
import {AstraRonin} from '../dist/astra-ronin.js';import {UnitDamage} from '../dist/combat-collision.js';
const V=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z);
const fx=[],r=new AstraRonin(new THREE.Scene(),new UnitDamage(),{getTargets:()=>[],visible:()=>true,onDeathFx:(p,sparks,smoke,scale)=>fx.push({p,sparks,smoke,scale})});
r.spawnPosition={x:0,y:.1,z:0};r.reset();r.spawn();r.update(1/60,0);
r.destroy();assert.equal(fx.length,1,'one burst the moment he dies');assert(fx[0].sparks>=60&&fx[0].smoke>=25,'a big one');
let sparks=fx[0].sparks,smoke=fx[0].smoke;const early=[];
for(let t=0;t<2;t+=1/60){r.update(1/60,t);}
const during=fx.length-1;assert(during>=8,'keeps bursting through the collapse ('+during+')');
for(let t=2;t<20;t+=1/60)r.update(1/60,t);
const late=fx.slice(-3);assert(late.every(f=>f.sparks<fx[1].sparks),'bursts thin out');
const total=fx.reduce((n,f)=>n+f.sparks,0);assert(total>200,'well over 200 sparks in all ('+total+')');
const n=fx.length;for(let t=20;t<25;t+=1/60)r.update(1/60,t);assert.equal(fx.length,n,'and it stops');
console.log('PASS Astra Ronin death sparks and smoke',fx.length,'bursts',total,'sparks');
