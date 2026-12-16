import assert from 'node:assert/strict';
import * as T from '../dist/vendor/three.module.js';
import {DestructionWorld} from '../dist/destruction.js';
import {Mireguard} from '../dist/mireguard.js';
import {UnitDamage} from '../dist/combat-collision.js';

const v=(...args)=>new T.Vector3(...args);
function setup(physics=new DestructionWorld()){
 const scene=new T.Scene(),damage=new UnitDamage(u=>u.entity.destroy());
 const actor=new Mireguard(scene,damage,{
  getTargets:()=>[],visible:()=>true,trace:()=>null,energyEffects:{impact(){}},
  onDebris:spec=>physics.addWreck(spec),onRemoveDebris:body=>physics.removeWreck(body),
  onWreck:w=>physics.trackRobotWreck(w.body,()=>w.group.removeFromParent())
 });
 actor.spawn();actor.root.position.set(0,.1,0);actor.root.rotation.y=.7;actor.sync();
 const hit=(power,part='torso',impact={source:v(-20,1,0)})=>{
  const point=actor.combatUnit.shapes.find(s=>s.part===part).center.clone();
  damage.hurt(actor.combatUnit,power,point,part,{impact});
 };
 const step=(n,dt=1/60)=>{
  for(let i=0;i<n;i++){actor.update(dt,i*dt);physics.step(dt);actor.syncWrecks();}
 };
 return {actor,physics,damage,hit,step,world:physics.world};
}

function launch(power,dt){
 const {actor,physics,hit,step,world}=setup();
 hit(250);assert.ok(!actor.dead);assert.equal(physics.wrecks.length,0);
 actor.parts.head.rotation.y=.42;
 actor.parts['left-lower-arm'].rotation.x=-.7;
 actor.sync();
 let shells=0;
 actor.root.traverseVisible(o=>{if(o.isMesh&&o!==actor.model.flash)shells++;});
 const visual=actor.parts.head.children.find(o=>o.isMesh),before=visual.matrixWorld.clone();
 hit(power);
 assert.ok(actor.dead&&!actor.root.visible&&!actor.combatUnit.shapes.length);
 assert.equal(physics.wrecks.length,10);assert.equal(world.constraints.length,9);
 const torso=actor.wrecks.find(w=>w.part==='torso'),head=actor.wrecks.find(w=>w.part==='head');
 assert.equal(actor.wrecks.reduce((n,w)=>n+w.group.children.length,0),shells);
 head.group.updateWorldMatrix(true,true);
 assert.ok(head.group.children[0].matrixWorld.elements.every((x,i)=>Math.abs(x-before.elements[i])<1e-5));
 const start=torso.body.position.clone(),lift=torso.body.velocity.y;
 let stretch=0;
 for(let i=0;i<Math.round(2/dt);i++){
  step(1,dt);
  for(const j of world.constraints){
   const a=j.bodyA.pointToWorldFrame(j.pivotA),b=j.bodyB.pointToWorldFrame(j.pivotB);
   stretch=Math.max(stretch,a.distanceTo(b));
  }
 }
 const travel=torso.body.position.x-start.x;
 assert.ok(stretch<.25);
 step(Math.round(5/dt),dt);
 assert.equal(world.constraints.length,0);
 assert.ok(physics.wrecks.every(b=>!b.mass));
 assert.ok(torso.body.position.y<4);
 assert.ok(actor.wrecks.every(w=>Number.isFinite(w.body.position.y)&&w.body.position.y>0));
 step(Math.round(14/dt),dt);
 assert.equal(world.constraints.length,0);assert.equal(physics.wrecks.length,0);assert.equal(actor.wrecks.length,0);
 return {lift,travel,stretch};
}
const light=launch(25,1/60),heavy=launch(320,1/60);
assert.ok(heavy.travel>light.travel+6&&heavy.lift>light.lift+4);
const medium=launch(160,1/60);
assert.ok(medium.travel>light.travel&&medium.travel<heavy.travel);
{
 const {actor,damage,physics}=setup();
 const origin=actor.aimPoint().add(v(0,0,3));
 damage.blast(origin,{radius:12,power:600});
 assert.ok(actor.dead);
 assert.ok(actor.wrecks.find(w=>w.part==='torso').body.velocity.z<-10);
 physics.reset();
}
for(const hz of [30,120])assert.ok(Math.abs(launch(320,1/hz).travel-heavy.travel)<1);

{
 const {hit,actor,world,physics}=setup();
 hit(240,'right-lower-arm');
 assert.equal(physics.wrecks.length,1);
 hit(320,'torso',{direction:v(0,0,-1),source:v(-10,0,0)});
 actor.destroy();
 assert.equal(physics.wrecks.length,10);
 assert.equal(world.constraints.length,8);
 const torso=actor.wrecks.find(w=>w.part==='torso');
 assert.ok(torso.body.velocity.z<-15&&torso.body.velocity.x===0);
 actor.reset();
 assert.equal(world.constraints.length,0);assert.equal(physics.wrecks.length,0);
}
{
 const {hit,world,physics}=setup();
 hit(165,'head');
 assert.equal(physics.wrecks.length,10);
 assert.equal(world.constraints.length,8);
 physics.reset();assert.equal(world.constraints.length,0);
}
{
 const {hit,step,physics,world}=setup();
 physics.maxActiveDebris=22;
 hit(320);
 setup(physics).hit(320);
 assert.equal(world.constraints.length,18);
 setup(physics).hit(320);
 assert.equal(physics.wrecks.length,22);
 assert.ok(world.constraints.every(j=>j.bodyA.world===world&&j.bodyB.world===world));
 step(480);
 assert.equal(world.constraints.length,0);
 physics.reset();
}
console.log('PASS Mireguard pose, joint stability, impact scaling, direction, severing, simultaneous kills, recycling and cleanup');
