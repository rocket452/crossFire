import * as THREE from './vendor/three.module.js';
// Visual hit reactions for enemy robots, applied around the render call so they never fight AI or physics:
//  - light units (drones, small robots) lunge away from the hit: ~70% of the travel in the first 80 ms (ease-out expo, k=22.3),
//    then ease back over ~300 ms;
//  - heavy units (walkers, bosses, health >= 250) tilt the torso 3-7 degrees away from the hit and spring back.
// Only heavy hits trigger it (see JUICE.hits), so continuous beams never keep a unit shaking.
export const HIT_REACT={lightTravel:.38,heavyTilt:7,bigHealth:250,k:22.3,hold:.12,back:.3,maxActive:24};
const UP=new THREE.Vector3(0,1,0),axis=new THREE.Vector3(),q=new THREE.Quaternion(),off=new THREE.Vector3();
export class HitReact{
 constructor(){this.active=new Map();this.saved=[];}
 hit(unit,from,power=1){
  const root=unit?.entity?.root;if(!root?.isObject3D||unit.alive===false)return;
  if(this.active.size>=HIT_REACT.maxActive&&!this.active.has(unit))return;
  const dir=root.getWorldPosition(new THREE.Vector3()).sub(from);dir.y=0;if(dir.lengthSq()<1e-6)dir.set(0,0,1);dir.normalize();
  const big=(unit.maxHealth||0)>=HIT_REACT.bigHealth,s=THREE.MathUtils.clamp(power,.5,1.5);
  this.active.set(unit,{root,dir,t:0,big,amp:big?THREE.MathUtils.degToRad(HIT_REACT.heavyTilt*Math.min(1,s)*(unit.entity?.huge?.4:1)):HIT_REACT.lightTravel*s});
 }
 curve(t){const C=HIT_REACT,out=1-2**(-C.k*t),back=t<C.hold?1:1-THREE.MathUtils.smoothstep((t-C.hold)/C.back,0,1);return out*back;}
 // Call right before render with the real frame time, and end() right after.
 begin(dt){
  this.saved.length=0;
  for(const [unit,r] of this.active){
   r.t+=dt;if(r.t>HIT_REACT.hold+HIT_REACT.back||!r.root.parent){this.active.delete(unit);continue;}
   const f=this.curve(r.t);
   this.saved.push({root:r.root,p:r.root.position.clone(),q:r.root.quaternion.clone()});
   if(r.big){axis.crossVectors(UP,r.dir).normalize();r.root.quaternion.premultiply(q.setFromAxisAngle(axis,-r.amp*f));}
   else r.root.position.add(off.copy(r.dir).multiplyScalar(r.amp*f));
   r.root.updateMatrixWorld(true);
  }
 }
 end(){for(const s of this.saved){s.root.position.copy(s.p);s.root.quaternion.copy(s.q);s.root.updateMatrixWorld(true);}this.saved.length=0;}
}
export const hitReact=new HitReact();
