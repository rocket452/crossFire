// Soft collision: Mireguards in one scene push each other apart instead of walking through each other, never through walls.
import assert from 'node:assert/strict';import * as THREE from '../dist/vendor/three.module.js';import{UnitDamage}from'../dist/combat-collision.js';import{Mireguard}from'../dist/mireguard.js';import{MIREGUARD}from'../dist/mireguard-config.js';
let scene=new THREE.Scene();const damage=new UnitDamage(u=>u.entity.destroy());
const make=(id,x,z,clear=()=>true)=>{const r=new Mireguard(scene,damage,{id,getTargets:()=>[],visible:()=>true,trace:()=>null,isPathClear:clear,config:{health:275,headHealth:165}});r.spawn();r.root.position.set(x,0,z);return r;};
const dist=(a,b)=>Math.hypot(a.root.position.x-b.root.position.x,a.root.position.z-b.root.position.z);
{
 const a=make('a',0,0),b=make('b',2,0);
 for(let i=0;i<60*4;i++){a.update(1/60,i/60);b.update(1/60,i/60);}
 assert(dist(a,b)>=MIREGUARD.personalSpace*.95,'overlapping Mireguards slide apart to about their personal space: '+dist(a,b).toFixed(2));
 assert(dist(a,b)<MIREGUARD.personalSpace*1.6,'and stay a pack: '+dist(a,b).toFixed(2));
 console.log('PASS Mireguards slide apart');
}
{
 scene=new THREE.Scene();
 const a=make('c',40,0),b=make('d',40,0);for(let i=0;i<60;i++){a.update(1/60,i/60);b.update(1/60,i/60);}
 assert(dist(a,b)>1,'two Mireguards on exactly the same spot are split deterministically');
}
{
 scene=new THREE.Scene();
 const walls=(from,to)=>to.x>=from.x,a=make('e',0.2,0,walls),b=make('f',3,0,walls);const x0=a.root.position.x;
 for(let i=0;i<120;i++){a.update(1/60,i/60);}
 assert(Math.abs(a.root.position.x-x0)<1e-9,'a push that would cross a blocked path is skipped');
}
{
 scene=new THREE.Scene();
 const a=make('g',100,0),b=make('h',100+MIREGUARD.personalSpace+1,0),p=b.root.position.clone();for(let i=0;i<120;i++){a.update(1/60,i/60);b.update(1/60,i/60);}
 assert(b.root.position.distanceTo(p)<1e-9,'Mireguards beyond personal space are not pushed');
 console.log('PASS separation leaves spaced Mireguards alone');
}
