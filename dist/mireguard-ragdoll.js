import * as T from './vendor/three.module.js';
import * as C from './vendor/cannon-es.js';

// Use incoming power, not HP lost. A heavy finishing blow can land at 1 HP.
export function deathImpact(actor,power,point,part,impact){
 const center=actor.aimPoint(),dir=new T.Vector3();
 if(impact?.direction)dir.copy(impact.direction);
 else if(impact?.source||point)dir.subVectors(center,impact?.source||point);
 dir.y=0;
 if(dir.lengthSq()<.01)dir.set(0,0,-1).applyQuaternion(actor.root.quaternion);
 dir.normalize();
 const strength=T.MathUtils.smoothstep(power,55,275);
 const side=point?new T.Vector3().subVectors(point,center).cross(dir).y:0;
 return {dir,strength,part,twist:T.MathUtils.clamp(side*.32,-1,1)};
}

// Snapshot only meshes belonging to this rigid link. Elbows and knees get
// their own bodies, while hands, feet and integrated armor follow their link.
function snapshot(actor,node,center,rotation){
 const group=new T.Group(),inverse=rotation.clone().invert();
 group.position.copy(center);group.quaternion.copy(rotation);
 function visit(o){
  if(!o.visible||o===actor.model.flash||o.userData.actorSilhouette)return;
  if(o!==node&&actor.limbs[o.name])return;
  if(o.isMesh){
   const mat=o.material.clone();
   mat.color.multiplyScalar(.64);mat.emissiveIntensity=0;
   const copy=new T.Mesh(o.geometry,mat);
   o.matrixWorld.decompose(copy.position,copy.quaternion,copy.scale);
   copy.position.sub(center).applyQuaternion(inverse);
   copy.quaternion.premultiply(inverse);
   copy.receiveShadow=true;group.add(copy);
  }
  for(const child of o.children)visit(child);
 }
 visit(node);
 return group;
}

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

export function collapse(actor){
 const {dir,strength,part,twist}=actor.finisher||deathImpact(actor,0);
 const links=new Map(),joints=[];
 const shapes=actor.model.shapes(actor.limbs);
 for(const shape of shapes){
  const id=shape.part,node=actor.parts[id],size=[shape.half.x,shape.half.y,shape.half.z].map(v=>v*1.86);
  const torso=id==='torso',mass=torso?200:id==='head'?50:65;
  const body=actor.onDebris({position:shape.center,quaternion:shape.rotation,size,mass});
  if(!body)continue;
  const group=snapshot(actor,node,shape.center,shape.rotation);
  group.name='Mireguard wreck · '+id;
  actor.scene.add(group);
  // Adjacent armor overlaps at rest. Ignore other ragdoll links, but
  // preserve collisions with the terrain, buildings and loose rubble.
  body.collisionFilterGroup=2;body.collisionFilterMask=~2;
  body.angularDamping=.65;body.linearDamping=.2;
  const legs=id.endsWith('leg'),struck=id===part;
  const speed=(1.6+strength*17)*(legs?.56:1)+(struck?1+strength*4:0);
  body.velocity.set(dir.x*speed,.3+strength*(legs?6:9),dir.z*speed);
  const roll=(legs?-.4:1.35)*(1+strength);
  body.angularVelocity.set(dir.z*roll,twist*(1+strength*2),-dir.x*roll);
  const w={body,group,size,life:12,part:id};
  actor.wrecks.push(w);actor.onWreck(w);
  links.set(id,w);
 }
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
