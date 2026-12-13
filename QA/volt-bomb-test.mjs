import assert from 'node:assert/strict';
import * as THREE from '../dist/vendor/three.module.js';
import {bombArc,VoltBomb,VOLT_BOMB} from '../dist/volt-bomb.js';
const origin=new THREE.Vector3(0,1.5,0),dir=new THREE.Vector3(0,0,-1);
const arc=bombArc(origin,dir,{ground:()=>0});
assert.ok(arc.landed,'bomb lands');
assert.ok(Math.max(...arc.points.map(p=>p.y))>origin.y+7,'bomb is lobbed high');
assert.ok(arc.landing.z<-2.5&&arc.landing.z>-7,'bomb lands just in front of Volt');assert.ok(Math.abs(arc.landing.y)<1e-6,'lands on ground');
const roof=bombArc(origin,dir,{ground:()=>0,collide:(a,b)=>b.z<-3?{point:{x:b.x,y:b.y,z:b.z}}:null});
assert.ok(roof.landing.z>-3.2&&roof.landing.z<-2.9&&roof.landing.y>1,'stops at obstruction');
const scene=new THREE.Scene(),bomb=new VoltBomb(scene,{ground:()=>0});let blasts=[];bomb.onExplode=(c,r)=>blasts.push([c,r]);
const target=bomb.throw(origin,dir);assert.ok(target&&bomb.mark.visible,'ring marks landing');assert.equal(bomb.mark.scale.x,VOLT_BOMB.radius);
assert.equal(bomb.throw(origin,dir),null,'cannot throw while one is in flight');
for(let i=0;i<400&&!blasts.length;i++)bomb.update(1/60);
assert.equal(blasts.length,1,'explodes once on landing');assert.ok(blasts[0][0].distanceTo(target)<1e-6);assert.ok(!bomb.mark.visible);
for(let i=0;i<120;i++)bomb.update(1/60);assert.ok(!bomb.busy,'effect finishes');
assert.equal(bomb.throw(origin,dir),null,'cooldown');for(let i=0;i<2000;i++)bomb.update(1/60);assert.ok(bomb.throw(origin,dir),'ready again');
console.log('volt-bomb ok');
{ // The blast is a dome: wide on the ground, tall enough to catch a flyer like Pyroclast hovering above it.
 const fs=(await import('node:fs')).default,T=await import('../dist/vendor/three.module.js'),src=fs.readFileSync(new URL('../dist/speedster.js',import.meta.url),'utf8');
 const i=src.indexOf(' bombBlast(center,radius){'),body=src.slice(i,src.indexOf('\n }',i)+3);
 const B=(await import('../dist/volt-bomb.js')).VOLT_BOMB;
 const Cls=new Function('THREE','VOLT_BOMB','sfx','juice','scorch','return class{'+body+'}')(T,B,{play(){}},{trauma(){}},{bolt(){}});
 const hits=[],h=(x,y,z)=>({point:new T.Vector3(x,y,z)});
 const speedster=Object.assign(new Cls(),{active:false,camera:{},thunderBlastTargets:(o,r)=>{speedster.asked=r;return [h(2,9,3),h(30,1,0),h(6,25,0),h(0,18,0)];},onThunderHit:(hit)=>hits.push(hit.point.y),feedback:{message(){}}});
 speedster.bombBlast(new T.Vector3(0,0,0),B.radius);
 assert(speedster.asked>=B.domeHeight,'asks for targets across the whole dome height');
 assert(hits.includes(9)&&hits.includes(18),'a flyer 9 m or 18 m above the blast is hit');assert(!hits.includes(1)&&!hits.includes(25),'outside the dome (too far across, or too high) is not');
 console.log('PASS volt bomb dome catches flyers');}
