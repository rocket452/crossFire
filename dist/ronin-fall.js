import * as T from './vendor/three.module.js';
import {sfx} from './sfx.js?v=feedback2';
import {connectRobot} from './robot-joints.js?v=1';

const v=(...xyz)=>new T.Vector3(...xyz);
const q=()=>new T.Quaternion();

// The live rig stays in one piece, including weighted skins and shoulder armor.
// Physics owns the torso transform and joint rotations, never the bone lengths.
export class RoninFall {
 constructor(actor){
  this.actor=actor;
  actor.model.underglow.visible=false;
  this.links=new Map();
  this.rotation=q();
  this.startPose=Array.from(actor.model.bind.keys(),node=>({
   node,position:node.position.clone(),rotation:node.quaternion.clone()
  }));
  this.grip=actor.model.sword.parent;
  this.swordScale=actor.model.sword.scale.clone();
 }
 add(id,position,quaternion,size,mass){
  const body=this.actor.onDebris({position,quaternion,size,mass});
  if(!body)return null;
  body.collisionFilterGroup=2;body.collisionFilterMask=~2;
  body.linearDamping=.16;body.angularDamping=.6;
  const link={body,size,smoke:id==='torso'};
  if(id==='sword'||id==='torso'){
   let sounded=false;
   const clang=({contact})=>{
    if(sounded||Math.abs(contact.getImpactVelocityAlongNormal())<1.5)return;
    sounded=true;
    sfx.play('impactMetal',{at:body.position,rate:id==='sword'?1.18:.64,volume:id==='sword'?.58:.88});
   };
   body.addEventListener('collide',clang);
  }
  this.actor.onWreck(link);
  this.links.set(id,link);
  return body;
 }
 drop(){
  const {model,scene,root,ragdoll}=this.actor,sword=model.sword;
  const scale=root.scale.y,center=sword.localToWorld(v(0,0,2.9));
  const body=this.add('sword',center,sword.getWorldQuaternion(q()),[1.18,.32,6.5].map(n=>n*scale),65);
  if(!body)return;
  // Keep the actual blade (including the alternate katana) at its release pose.
  scene.attach(sword);
  this.offset=v(0,0,-2.9*scale);
  const toss=v(2.4,-.8,1.2).applyQuaternion(root.quaternion);
  if(ragdoll)toss.addScaledVector(ragdoll.v,.72);
  body.velocity.copy(toss);
  body.angularVelocity.copy(v(1.1,.35,-1.8).applyQuaternion(root.quaternion));
 }
 topple(){
  const a=this.actor,root=a.root,launch=a.ragdoll?.v;
  const forward=v(-.46,0,1).applyQuaternion(root.quaternion);
  const spin=launch?v(launch.z,0,-launch.x).normalize().multiplyScalar(3):v(forward.z,0,-forward.x);
  for(const {part,center,half,rotation} of a.model.shapes(a.limbs)){
   const torso=part==='torso',leg=part.endsWith('leg');
   const body=this.add(part,center,rotation,[half.x,half.y,half.z].map(n=>n*1.94),torso?420:part==='head'?75:110);
   if(!body)continue;
   const velocity=launch?launch.clone():forward.clone().multiplyScalar(leg?.65:6.4);
   if(!launch)velocity.y=leg?-.6:-2.4;
   body.velocity.copy(velocity);
   body.angularVelocity.copy(spin.clone().multiplyScalar(leg?.22:1.65));
   if(torso){
    const inverse=rotation.clone().invert();
    this.origin=root.position.clone().sub(center).applyQuaternion(inverse);
    this.orientation=inverse.multiply(root.quaternion);
   }
  }
  const bodyLinks=new Map(this.links);
  bodyLinks.delete('sword');
  connectRobot(a,bodyLinks);
  this.sync();
 }
 sync(){
  const {root,model,parts}=this.actor;
  const blade=this.links.get('sword')?.body;
  if(blade){
   model.sword.quaternion.copy(blade.quaternion);
   model.sword.position.copy(this.offset).applyQuaternion(model.sword.quaternion).add(blade.position);
  }
  const torso=this.links.get('torso')?.body;
  if(!torso)return;
  root.position.copy(this.origin).applyQuaternion(torso.quaternion).add(torso.position);
  root.quaternion.copy(torso.quaternion).multiply(this.orientation);
  root.updateWorldMatrix(true,true);
  // Parent links precede elbows and knees in the hit rig.
  for(const [id,{body}] of this.links){
   if(id==='torso'||id==='sword')continue;
   const node=parts[id];
   node.parent.getWorldQuaternion(node.quaternion).invert();
   node.quaternion.multiply(this.rotation.copy(body.quaternion));
  }
 }
 clear(){
  const {model,onRemoveDebris}=this.actor;model.underglow.visible=true;
  if(this.links.has('sword')){
   this.grip.add(model.sword);
   model.sword.scale.copy(this.swordScale);
  }
  for(const {body} of this.links.values())onRemoveDebris(body);
  this.links.clear();
 }
 update(){
  const a=this.actor,m=a.model;
  const t=Math.min(1,a.deathAge/a.config.collapseDuration);
  if(!this.fallen){
   if(!a.ragdoll){
    m.animation.defeat(Math.min(t,.54));
    // A kill can interrupt a full slash. Blend from the rendered pose so
    // the grip and feet do not jump back into a ready stance on frame one.
    const hold=1-T.MathUtils.smoothstep(t,0,.15);
    if(hold>0)for(const {node,position,rotation} of this.startPose){
     node.position.lerp(position,hold);node.quaternion.slerp(rotation,hold);
    }
   }
   if(!this.released&&(t>=.28||a.ragdoll)){this.released=true;this.drop();}
   if(t>=.54||a.ragdoll){this.fallen=true;this.startPose=null;this.topple();}
  }
  if(!this.links.size&&this.fallen){
   // Pose previews without a physics world.
   m.animation.defeat(t);
   if(t>=1){this.clear();a.root.visible=false;a.dying=false;a.fall=null;a.mode='destroyed';}
   return;
  }
  if(this.fallen){
   m.energy.emissiveIntensity=2.6*(1-t);m.neon.emissiveIntensity=3.4*(1-t);
   m.sheath.uniforms.uPower.value=.4*(1-t);
   if(t>=1){a.dying=false;a.mode='destroyed';}
  }
  this.sync();
  // Treat budget eviction and expiry as a single removal for the entire skin.
  for(const {body} of this.links.values()){
   if(body.robotWreckExpired||!body.world||(!body.robotWreckTracked&&a.deathAge>18)){
    this.clear();a.root.visible=false;a.dying=false;a.fall=null;break;
   }
  }
 }
}
