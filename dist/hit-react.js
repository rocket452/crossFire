import * as THREE from './vendor/three.module.js';

// Applied only around rendering. AI, aiming and physics always see the authored pose.
export const HIT_REACT={lightTravel:.38,heavyTilt:7,bigHealth:250,k:22.3,hold:.12,back:.3,maxActive:24};
const UP=new THREE.Vector3(0,1,0),axis=new THREE.Vector3(),q=new THREE.Quaternion(),off=new THREE.Vector3();

// Prefer a named collider, then the closest one. A single TITAN armor ID
// can cover multiple bones, so part ID alone cannot identify the joint.
export function contactShape(unit,part,point){
 let best=null,matched=false,distance=Infinity;
 for(const s of unit.shapes||[]){
  if(!s.center||!s.half)continue;
  const match=part!=null&&s.part===part;
  if(matched&&!match)continue;
  const d=point?off.copy(s.center).distanceToSquared(point):0;
  if((match&&!matched)||d<distance){best=s;distance=d;matched=match;}
 }
 return best;
}
export class HitReact{
 constructor(){this.active=new Map();this.saved=[];}
 hit(unit,from,power=1,shape=null,light=false){
  const e=unit?.entity,root=e?.root;if(!root?.isObject3D||unit.alive===false)return;
  const previous=this.active.get(unit);
  if(previous&&previous.t<(light?.16:.045))return;
  if(this.active.size>=HIT_REACT.maxActive&&!previous)return;
  const at=root.getWorldPosition(new THREE.Vector3());
  const dir=new THREE.Vector3().copy(shape?.center||at).sub(from).setY(0);
  if(dir.lengthSq()<1e-6)dir.set(0,0,1);
  dir.normalize();
  const big=(unit.maxHealth||0)>=HIT_REACT.bigHealth||!!e.isBoss;
  const joint=e.bones?.[shape?.bone]||e.model?.parts?.[shape?.part]||e.nodes?.[shape?.part];
  const target=joint?.isObject3D&&joint.parent?joint:root;
  // A hit left or right of the centerline also twists the struck section.
  const lever=shape?off.copy(shape.center).sub(at):off.set(0,0,0);
  const twist=THREE.MathUtils.clamp((lever.z*dir.x-lever.x*dir.z)/Math.max(1,lever.length()),-1,1);
  const strength=THREE.MathUtils.clamp(power,.45,1.4)*(light?.32:1);
  const tilt=big||target!==root;
  const scale=target===root&&(e.huge||e.isBoss)?.34:1;
  this.active.set(unit,{root:target,dir,t:0,tilt,twist,amp:strength*(tilt?THREE.MathUtils.degToRad(HIT_REACT.heavyTilt)*scale:HIT_REACT.lightTravel)});
 }
 curve(t){const C=HIT_REACT,out=1-2**(-C.k*t),back=t<C.hold?1:1-THREE.MathUtils.smoothstep((t-C.hold)/C.back,0,1);return out*back;}
 begin(dt){
  this.saved.length=0;
  for(const [unit,r] of this.active){
   r.t+=dt;
   if(unit.alive===false||r.t>HIT_REACT.hold+HIT_REACT.back||!r.root.parent){this.active.delete(unit);continue;}
   const f=this.curve(r.t);
   this.saved.push({root:r.root,p:r.root.position.clone(),q:r.root.quaternion.clone()});
   if(r.tilt){
    axis.crossVectors(UP,r.dir);axis.y=r.twist*.95;
    axis.normalize().applyQuaternion(r.root.parent.getWorldQuaternion(q).invert());
    r.root.quaternion.premultiply(q.setFromAxisAngle(axis,r.amp*f));
   }else r.root.position.add(off.copy(r.dir).multiplyScalar(r.amp*f));
   r.root.updateMatrixWorld(true);
  }
 }
 end(){for(const s of this.saved){s.root.position.copy(s.p);s.root.quaternion.copy(s.q);s.root.updateMatrixWorld(true);}this.saved.length=0;}
}
export const hitReact=new HitReact();
