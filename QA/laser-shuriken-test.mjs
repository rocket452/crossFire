import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from '../dist/vendor/three.module.js';
import {LaserShuriken} from '../dist/laser-shuriken.js';
import {ShurikenWorld} from '../dist/shuriken-world.js';
import {terrainHeight} from '../dist/runner-motion.js';
const config=JSON.parse(fs.readFileSync('dist/ninja-shuriken-config.json'));
const units=[],events=[],hand=new THREE.Vector3(0,2,0);
function robot(x,z){
 const root=new THREE.Group();root.position.set(x,2,z);
 const u={id:units.length,entity:{root},alive:true,shapes:[{center:root.position,half:{x:.4,y:.7,z:.4}}]};
 units.push(u);return u;
}
const target=robot(0,10);
const world=new ShurikenWorld(config,{getSections:()=>[],getEnemies:()=>units});
const hero={root:new THREE.Group(),scene:new THREE.Scene(),character:{hand:()=>hand,world:()=>new THREE.Vector3(hand.x,hand.y-.9,hand.z)},shurikenWorld:world,getDashEnemies:()=>units,
 shurikenEffects:{tone(){}},aim:()=>new THREE.Vector3(0,Math.max(hand.y+.264,hand.y-.9+.3+.25+3*.55*.72),80),hit:(hit,power,kind)=>events.push({unit:hit.unit,power,kind})};
const star=new LaserShuriken(hero,config.laserStar);
assert.equal(star.radius,.9);
const step=(frames,held=false)=>{for(let i=0;i<frames;i++)star.update(1/120,held);};
step(120,true);
assert.equal(star.power,1);
assert.equal(star.radius,3);
assert.ok(Math.abs(star.mesh.scale.x-3*(star.c.visualScale??1))<1e-9,'the star is drawn at visualScale of its hit radius');assert.equal(star.radius,3,'hit radius unchanged');
const floatY=r=>Math.max(hand.y+.264,hand.y-.9+.3+.25+r*.72);
assert(Math.abs(star.mesh.position.y-floatY(3*.55))<1e-9,'the full-size charging star floats above Kage’s head, clear of his body');
step(1);
assert(Math.abs(star.mesh.position.y-floatY(3*.55))<1e-9,'the released star launches from the charging position');
step(31);
assert.equal(star.state,'flying');
step(1,true);assert.equal(star.host,target);step(60);assert(events.filter(e=>e.kind==='laser-grind').length>=3);
target.entity.root.position.x+=1;step(1);assert.equal(star.mesh.position.x,1);
hand.x=10;const second=robot(5.5,star.mesh.position.z/2);step(1,true);assert.equal(star.state,'returning');step(90);
assert.equal(star.state,'ready');assert.equal(events.filter(e=>e.unit===second&&e.power===100).length,1);
step(Math.ceil(config.laserStar.cooldown*120));step(1,true);assert(star.power<.1);step(5);step(1,true);assert.equal(star.state,'grinding');assert.equal(star.host,null);
step(250);assert(['returning','ready'].includes(star.state));star.reset();assert(!star.mesh.visible);
console.log('PASS full and tap charge, stop grace, grinding, moving host, hover timeout and one return hit along repositioned path');

for(const [x,z,chargeFrames] of [[0,0,120],[50,39,18]]){
 step(Math.ceil(config.laserStar.cooldown*120));
 const floor=terrainHeight(x,z);
 hand.set(x,floor+3,z);
 hero.aim=()=>new THREE.Vector3(x,floor-1,z);
 const nearby=robot(x,z);
 nearby.entity.root.position.y=floor+.5;
 const outer=chargeFrames===120?robot(x+2.8,z):null;
 if(outer)outer.entity.root.position.y=floor+.55;
 step(chargeFrames,true);
 assert(!star.groundRange.visible);
 for(let i=0;i<16&&star.state!=='grinding';i++)step(1);
 assert.equal(star.state,'grinding');
 assert.equal(star.host,null,'ground impact takes precedence over latching to the nearby robot');
 const position=star.mesh.position.clone(),spin=star.mesh.rotation.z;
 assert(position.y>floor&&position.y-floor<.17);
 step(12);
 if(outer)assert(events.some(e=>e.unit===outer&&e.kind==='laser-grind'),'the larger ground radius damages enemies beyond the previous reach');
 assert(star.mesh.position.equals(position),'the grounded shuriken stays at its impact location');
 assert(star.mesh.rotation.z>spin);
 assert.equal(star.mesh.rotation.x,-Math.PI/2);
 const ring=star.groundRange;
 assert(ring.visible);
 const vertices=ring.geometry.attributes.position;
 let outerRadius=0;
 for(let i=0;i<vertices.count;i++){
  const v=ring.localToWorld(new THREE.Vector3().fromBufferAttribute(vertices,i));
  outerRadius=Math.max(outerRadius,Math.hypot(v.x-position.x,v.z-position.z));
  assert(Math.abs(v.y-terrainHeight(v.x,v.z)-.055)<1e-5);
 }
 assert(Math.abs(outerRadius-star.radius)<1e-5);
 step(1,true);
 assert.equal(star.state,'returning');
 assert(!star.groundRange.visible);
 {const f=new THREE.Vector3(0,0,1).applyQuaternion(star.mesh.quaternion);assert(Math.abs(Math.abs(f.y)-1)<1e-6,'disc lies flat (face up) while returning');}
 step(120);
 assert.equal(star.state,'ready');
}
console.log('PASS street and raised terrain impacts preserve blade tilt and show the charged damage radius until recall');

// Optional uploaded blade model (ignored directory; skipped in public checkouts, where the code-drawn star is used).
{
 const file='dist/city-assets/licensed-weapons/digital-shuriken.json';
 const fresh=new LaserShuriken(hero,config.laserStar),before=fresh.look.blade.geometry;
 assert.equal(fresh.look.useModel(null),false);assert.equal(fresh.look.useModel({positions:[],indices:[],outline:[]}),false);
 assert.equal(fresh.look.blade.geometry,before,'bad model data leaves the code-drawn star in place');
 if(fs.existsSync(file)){
  const model=JSON.parse(fs.readFileSync(file));
  assert(fresh.look.useModel(model));
  const g=fresh.look.blade.geometry,box=new THREE.Box3().setFromBufferAttribute(g.attributes.position);
  assert(Math.abs(box.max.x-1)<.02&&Math.abs(box.min.y+1)<.02,'the model is normalised to the same unit radius as the code star');
  assert(box.max.z-box.min.z<.2,'the model stays a thin disc');
  assert.equal(fresh.look.material.uniforms.uN.value,8);assert(fresh.look.material.uniforms.uHole.value>0);
  assert(fresh.look.material.fragmentShader.includes('uHole'),'the code texture and lips are still drawn by our shader');
  fresh.look.edgePoint(3);fresh.update(.1,true);
  console.log('PASS uploaded shuriken model keeps radius, thickness, centre hole and our shader');
 }else console.log('SKIP uploaded shuriken model not present');
}
{
 // The charge glitch loop swells with the charge: quiet at the start, full at max power, and absent when not charging.
 const tag=fs.readFileSync('dist/laser-shuriken.js','utf8').match(/sfx\.js\?v=[\w.-]+/)[0];
 const {sfx}=await import('../dist/'+tag);
 const calls=[],orig=sfx.loop;sfx.loop=(key,name,o)=>{calls.push({key,name,v:o.volume});};
 const plays=[],origPlay=sfx.play;sfx.play=(name,o)=>{plays.push({name,at:o?.at});return true;};
 try{
  const s=new LaserShuriken(hero,config.laserStar);
  s.update(1/120,false);assert.equal(calls.length,0,'no charge sound while idle');
  for(let i=0;i<150;i++)s.update(1/120,true);
  assert(calls.length>20&&calls.every(c=>c.key==='shuriken-charge'&&c.name==='shurikenCharge'));
  assert(calls[0].v<.25,'starts quiet');assert(Math.abs(calls.at(-1).v-1)<1e-9,'full volume at max charge');
  assert(calls.every((c,i)=>i===0||c.v>=calls[i-1].v-1e-9),'volume never drops while charging');
  assert(plays.some(p=>p.name==='shurikenWind'),'the charge starts the wind-up riser');
  // One metallic contact on arrival, with the existing loop uninterrupted.
  plays.length=0;
  s.update(1/120,false);assert.equal(s.state,'flying');
  s.stop();assert.equal(s.state,'grinding');
  assert.deepEqual(plays.map(p=>p.name),['shurikenThrow','starContact'],'contact without restarting the charge riser');
  calls.length=0;plays.length=0;
  for(let i=0;i<30;i++)s.update(1/120,false);
  assert(calls.length>0&&calls.every(c=>c.key==='shuriken-charge'&&c.name==='shurikenCharge'),'grinding loops the charge glitch');
  assert.equal(plays.length,0,'the riser does not repeat every grinding frame');
  s.recall();calls.length=0;s.update(1/120,false);
  assert.equal(calls.length,0,'recall cuts the grind loop');
 }finally{sfx.loop=orig;sfx.play=origPlay;}
 console.log('PASS digital shuriken charge and grind share one glitch loop with separate attack transients');
}
