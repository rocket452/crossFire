import assert from 'node:assert/strict';
import * as T from '../dist/vendor/three.module.js';
import {AstraRonin} from '../dist/astra-ronin.js';
import {UnitDamage} from '../dist/combat-collision.js';
import {DestructionWorld} from '../dist/destruction.js';

for(const hz of [30,60,120]){
 const scene=new T.Scene(),physics=new DestructionWorld(),dt=1/hz;
 const a=new AstraRonin(scene,new UnitDamage(),{
  id:'ronin',getTargets:()=>[],visible:()=>true,trace:()=>null,
  onDebris:s=>physics.addWreck(s),onRemoveDebris:b=>physics.removeWreck(b),
  onWreck:w=>physics.trackRobotWreck(w.body,()=>{})
 });
 const sword=a.model.sword,grip=sword.parent;
 a.spawnPosition={x:0,y:.1,z:0};
 for(const launch of [false,true]){
  a.reset();a.spawn();
  for(let i=0;i<hz;i++)a.model.animate(dt,i*dt,a);
  const start=a.aimPoint();
  a.destroy();a.destroy();
  if(launch){
   assert(a.ragdollDeath(new T.Vector3(30,12,0)));
   assert(!a.ragdollDeath(new T.Vector3(1,0,0)));
  }
  for(let i=1;i<=22*hz;i++){
   a.update(dt,i*dt);physics.step(dt);a.syncWrecks();
   if(i===Math.floor(hz*.2)&&!launch)assert.equal(sword.parent,grip);
   if(i===Math.floor(hz*.4)&&!launch){
    assert.equal(sword.parent,scene);assert.equal(physics.wrecks.length,1);
   }
   if(i===hz){assert.equal(physics.world.constraints.length,9);assert.equal(physics.wrecks.length,11);}
   if(i===hz*12){
    const chest=a.aimPoint(),blade=a.fall.links.get('sword').body;
    assert.ok(a.parts.head.matrixWorld.elements.every(Number.isFinite));
    assert.ok(a.root.visible&&chest.y<4&&chest.y>0);
    assert.ok(blade.position.y<1.5&&sword.getWorldPosition(new T.Vector3()).distanceTo(grip.getWorldPosition(new T.Vector3()))>1);
    if(launch)assert.ok(chest.x-start.x>8);
    assert.equal(physics.world.constraints.length,0);
   }
  }
  assert.ok(!a.root.visible);assert.equal(physics.wrecks.length,0);
 }
 a.reset();a.spawn();assert.ok(a.root.visible&&sword.parent===grip);
 a.destroy();a.update(.72,1);a.reset();
 assert.equal(physics.world.constraints.length,0);assert.equal(physics.wrecks.length,0);
}
console.log('PASS Ronin stagger, sword drop, connected fall, launch, sleep, cleanup and reset');
