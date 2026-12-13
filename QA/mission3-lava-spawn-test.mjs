import assert from 'node:assert/strict';
const root=new URL('../dist/',import.meta.url).href;
const T=await import(root+'vendor/three.module.js');
const {LavaSpawn,LAVA_MONSTER}=await import(root+'mission3-volcano.js?v=r206x');
const unit={alive:true},damage={add:()=>unit},scene=new T.Scene();
const spawn=new LavaSpawn(scene,damage,{id:'s',position:{x:0,y:0,z:0},getTargets:()=>[],hurtHeroes:()=>{}});
// Without the model file (public checkouts, node) the glowing-orb placeholder is used.
assert.equal(spawn.model,undefined);assert.equal(spawn.placeholder.length,3);assert.equal(spawn.hitY,1);
// Supplying the monster swaps the orb for the shared mesh, scales it to LAVA_MONSTER.height and resizes the hit box.
const model={geometry:new T.BoxGeometry(1,1,1),material:new T.MeshBasicMaterial()};
spawn.useModel(model);
assert(spawn.model&&spawn.model.geometry===model.geometry&&spawn.model.material===model.material,'geometry and material are shared, not cloned');
assert.equal(spawn.placeholder.length,0);assert.equal(spawn.model.scale.y,LAVA_MONSTER.height);
assert.equal(spawn.shapes[0].half.y,LAVA_MONSTER.height/2);
spawn.useModel(model);assert.equal(spawn.root.children.length,1,'a second swap is ignored');
// Updating keeps the hit box centred on the model and it still faces the player.
spawn.update(.1,1,{x:10,y:0,z:0});
assert(Math.abs(spawn.shapes[0].center.y-(spawn.root.position.y+LAVA_MONSTER.height/2))<1e-9);
assert(Math.abs(spawn.root.rotation.y-Math.PI/2)<1e-9);
spawn.recordHit();spawn.update(.01,1.1,{x:10,y:0,z:0});assert(spawn.root.scale.x>1&&spawn.root.scale.x<1.2,'hit flash pulses gently on the model');
spawn.destroy();assert.equal(spawn.dead,true);
console.log('PASS lava spawn placeholder, model swap, hit box and flash');
{ // Magma balls: twice the old 0.34 radius, rolling along the ground toward the player, tumbling, scorching heroes they pass through.
 const hits=[],sc=new T.Scene(),s2=new LavaSpawn(sc,{add:()=>({alive:true})},{id:'m',position:{x:0,y:0,z:0},getTargets:()=>[],hurtHeroes:(p,r,d)=>hits.push([p.clone(),r,d])});
 s2.throwFireball({x:20,y:0,z:0});const b=s2.fireballs[0];
 assert(b.mesh.geometry.parameters.radius>=.68-1e-9,'magma ball is twice the old fireball radius');
 const y0=b.mesh.position.y,r0=b.mesh.quaternion.clone();for(let i=0;i<30;i++)s2.update(1/60,i/60,{x:20,y:0,z:0});
 assert(b.mesh.position.x>5&&Math.abs(b.mesh.position.y-y0)<.2,'it rolls along the ground, not through the air');
 assert(b.mesh.quaternion.angleTo(r0)>.5,'and tumbles as it rolls');assert(hits.length>=1,'it scorches while rolling through');
 for(let i=0;i<400;i++)s2.update(1/60,10+i/60,{x:20,y:0,z:0});assert.equal(s2.fireballs.length,s2.fireballs.filter(f=>f.life>0).length,'burnt-out balls are removed');
 console.log('PASS rolling magma balls');
}
