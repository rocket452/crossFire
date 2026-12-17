import assert from 'node:assert/strict';
import * as T from '../dist/vendor/three.module.js';
import {SiegeWalker} from '../dist/siege-walker.js';
import {DestructionWorld} from '../dist/destruction.js';
import {crushWalkerContacts} from '../dist/walker-fall.js';
import {spec,gltfModel} from './walker-fixture.mjs';

// The dying Walker lurches a few steps toward a large building off to its side, then falls onto it.
for(const [dx,dz] of [[40,25],[-34,30],[0,52]]){
 const events=[],world=new DestructionWorld({onCollapse:id=>events.push(id)});
 const tower=world.addChunk({building:'tower',x:dx,y:12,z:dz,type:'wall',floor:0,yaw:0,size:[12,24,12]});
 let hits=0,steps=0;const target={x:dx,z:dz,id:'tower',floors:8,radius:6};
 const w=new SiegeWalker(new T.Scene(),gltfModel,spec,{onCrush:a=>crushWalkerContacts(world,a),onDeath:()=>{},onFootfall:()=>steps++,
  getFallTarget:()=>target,onTargetImpact:(t,point)=>{
   assert.equal(t,target);assert(tower.collisionDisabled&& !w.fall.bounced);
   assert(Math.abs(point.x-dx)<=6.001&&Math.abs(point.z-dz)<=6.001,'effect at the wall');
   assert(tower.body.velocity.x*dx+tower.body.velocity.z*dz>0,'debris carries forward momentum');
   hits++;
  }});
 w.reset({yaw:0});w.destroy();
 const start=w.root.position.clone();let maxMove=0;
 for(let i=0;i<14*60&&!w.broken;i++){w.update(1/60,i/60,[]);world.step(1/60);maxMove=Math.max(maxMove,w.root.position.distanceTo(start));}
 assert.ok(w.broken,'the fall completes');assert.ok(w.fall.steps>=2,'staggers at least two steps');
 assert.ok(Math.abs(Math.atan2(Math.sin(w.fall.start.yaw-Math.atan2(dx,dz)),Math.cos(w.fall.start.yaw-Math.atan2(dx,dz))))<1e-6,'turns to face the building');
 assert.ok(events.includes('tower')&&tower.collisionDisabled,'the building is brought down: '+dx+','+dz);
 assert.equal(hits,1,'one target-impact effect');assert.ok(steps>=w.fall.steps);
 assert.ok(Object.values(w.meshes).every(m=>m.matrixWorld.elements.every(Number.isFinite)));
}
// Without a target the fall is unchanged.
{const w=new SiegeWalker(new T.Scene(),gltfModel,spec,{onDeath:()=>{}});w.reset({yaw:0});w.destroy();assert.equal(w.fall.steps,0);}
console.log('PASS dying Walker staggers toward a large building and brings it down');

// A mid-stride kill must keep the stance foot locked, plant each recovering
// boot before its dust cue, and avoid the chassis lifting back up as it tips.
for(const hz of [30,60,120]){
 const target={x:18,z:32,id:'empty',radius:6},landings=[];
 let impacts=0;
 const w=new SiegeWalker(new T.Scene(),gltfModel,spec,{
  getFallTarget:()=>target,onFootfall:p=>landings.push(p),onDeath:()=>{},onTargetImpact:()=>impacts++
 });
 w.reset({yaw:-.34});
 w.walkPose=w.gait.update(.4,.4,-.34);w.applyWalkPose(w.walkPose);
 w.destroy();
 let low=Infinity;
 while(!w.broken&&w.deathTime<12){
  w.update(1/hz,w.deathTime,[]);
  const f=w.fall;
  if(f.time<f.stumbleTime){
   const step=f.path.find(s=>f.time<=s.start+s.duration);
   const foot=step.feet[1-step.i];
   const actual=w.nodes['foot_'+foot.side].getWorldPosition(new T.Vector3());
   assert(actual.distanceTo(foot.ankle)<.01,'stance foot stays planted');
  }
  if(f.tipping&&!f.bounced){
   const y=w.nodes.chest.getWorldPosition(new T.Vector3()).y;
   low=Math.min(low,y);assert(y-low<.12,'no upward lurch during collapse');
  }
 }
 assert(w.broken);
 assert.equal(landings.length,w.fall.steps+1);
 for(const foot of landings)assert(Math.abs(foot.y-1.62)<.02,'dust and sound only on touchdown');
 assert.equal(impacts,0,'no phantom building impact at the end of a fall');
}
console.log('PASS Walker foot locks, touchdown cues and uninterrupted descent at 30/60/120 Hz');
