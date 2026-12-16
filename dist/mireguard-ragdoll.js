import * as T from './vendor/three.module.js';
import {connectRobot} from './robot-joints.js?v=1';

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

export function collapse(actor){
 const {dir,strength,part,twist}=actor.finisher||deathImpact(actor,0);
 const links=new Map();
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
 connectRobot(actor,links);
}
