import * as T from './vendor/three.module.js';
import * as C from './vendor/cannon-es.js';

function joint(parent,child,pivot,id){
 const a=parent.body,b=child.body,at=new C.Vec3().copy(pivot);
 const neck=id==='head',distal=id.includes('lower');
 // Both axes initially coincide in world space regardless of the animated pose.
 const axis=new C.Vec3(0,neck?1:-1,0);
 const link=new C.ConeTwistConstraint(a,b,{
  pivotA:a.pointToLocalFrame(at),pivotB:b.pointToLocalFrame(at),
  axisA:a.vectorToLocalFrame(axis),axisB:b.vectorToLocalFrame(axis),
  angle:neck?.48:distal?1.12:.94,twistAngle:neck?.55:distal?.36:.75,
  collideConnected:false
 });
 a.world.addConstraint(link);return link;
}

// Cannon iterates its listener arrays in place. Use one pair per world so
// several kills can settle or be recycled during the same physics step.
const assemblies=new WeakMap();
function activeRagdolls(world){
 if(!assemblies.has(world)){
  const active=new Set();
  world.addEventListener('removeBody',event=>{for(const rig of active)rig.removed(event.body);});
  world.addEventListener('postStep',()=>{for(const rig of active)rig.settle();});
  assemblies.set(world,active);
 }
 return assemblies.get(world);
}

// Reconstruct joints at their current animated pivots, before the first step.
export function connectRobot(actor,links){
 const joints=[];
 const world=links.get('torso')?.body.world;
 if(!world)return;
 for(const [id,w] of links){
  if(id==='torso')continue;
  const parent=links.get(id.includes('lower')?id.replace('lower','upper'):'torso');
  if(!parent||parent.body.world!==world||w.body.world!==world)continue;
  joints.push(joint(parent,w,actor.parts[id].getWorldPosition(new T.Vector3()),id));
 }
 // DestructionWorld freezes sleeping debris individually. Keep joined links
 // dynamic until the assembly comes to rest, then sleep them together.
 if(!joints.length)return;
 for(const {body} of links.values())body.allowSleep=false;
 const active=activeRagdolls(world),rig={removed,settle};
 active.add(rig);
 let quiet=0;
 function release(){
  for(const link of joints)world.removeConstraint(link);
  for(const {body} of links.values())body.allowSleep=true;
  active.delete(rig);
 }
 function removed(body){
  // The debris budget can evict one link before its neighbours.
  for(let i=joints.length-1;i>=0;i--){
   const j=joints[i];
   if(j.bodyA===body||j.bodyB===body){world.removeConstraint(j);joints.splice(i,1);}
  }
  for(const [id,w] of links)if(w.body===body)links.delete(id);
  if(!joints.length)release();
 }
 function settle(){
  let moving=false;
  for(const {body} of links.values()){
   if(body.velocity.lengthSquared()>.64||body.angularVelocity.lengthSquared()>.49){moving=true;break;}
  }
  quiet=moving?0:quiet+world.dt;
  if(quiet<.42)return;
  release();
  for(const {body} of links.values())body.sleep();
 }
}
