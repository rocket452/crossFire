import * as THREE from './vendor/three.module.js';
import {traceImpact} from './combat-collision.js?v=merge-4';

const V=THREE.Vector3,STEP=1/120;
const pivot=new V(0,9,0);

// Reduced rigid body. Offsets are in metres in the Titan's frame. The two
// nozzles drive both translation and torque about the lower chest.
export class HaywireFlight{
 constructor(titan){
  const r=titan.root,random=titan.random,H=titan.config.rocketBoots.haywire;
  this.t=this.remainder=0;
  this.center=pivot.clone().applyQuaternion(r.quaternion).add(r.position);
  this.vel=new V((random()-.5)*12,H.up,(random()-.5)*12);
  this.ang=new V();
  this.lead=random()<.5?0:1;
  this.phase=random()*Math.PI*2;
  this.boots=[1,-1].map(sign=>({
   sign,offset:new V(sign*3.25,-7.5,0),axis:new V(),power:0,
  }));
  this.force=new V();this.torque=new V();this.axis=new V();this.rotation=new THREE.Quaternion();
  this.probes=[[0,1,0,4],[0,6,0,2.3],[3,-7,0,1.9],[-3,-7,0,1.9]].map(([x,y,z,radius])=>{
   const local=new V(x,y,z);
   return {local,radius,from:local.clone().applyQuaternion(r.quaternion).add(this.center),to:new V()};
  });
 }
 advance(titan,dt){
  this.remainder+=dt;
  while(this.remainder+1e-9>=STEP){
   this.remainder-=STEP;
   this.integrate(titan);
   const hit=this.contact(titan);
   if(hit)return hit;
  }
 }
 integrate(titan){
  const H=titan.config.rocketBoots.haywire,r=titan.root,q=r.quaternion;
  const t=this.t+=STEP,phase=this.phase;
  // Both light hard, then one cuts out. The other valve sticks open long
  // enough to throw the machine sideways before they start trading misfires.
  const spool=THREE.MathUtils.smoothstep(t,.32,.64);
  const fuel=1-THREE.MathUtils.smoothstep(t,H.seconds-.48,H.seconds);
  for(let i=0;i<2;i++){
   const b=this.boots[i],u=t*(i?10:13)+phase+i*2;
   const surge=t<1.85?(i===this.lead?1.48:.03):Math.max(0,.54+.77*Math.sin(u)+.38*Math.sin(3.8*t+i*3));
   b.power=fuel*THREE.MathUtils.lerp(.93,surge,spool);
   b.axis.set(.13*Math.sin(u*.58)*spool,1,.18*Math.cos(phase)+b.sign*.23*Math.sin(u*.36)*spool).normalize();
   this.force.copy(b.axis).multiplyScalar(.5*b.power*(H.thrust+H.thrustGrow*Math.min(1,t/H.seconds)));
   // r cross F divided by mass-normalised moment of inertia (m²).
   this.torque.crossVectors(b.offset,this.force).applyQuaternion(q);
   this.ang.addScaledVector(this.torque,STEP/22);
   this.vel.addScaledVector(this.force.applyQuaternion(q),STEP);
  }
  this.vel.y-=H.gravity*STEP;
  this.vel.multiplyScalar(1-.035*STEP).clampLength(0,H.maxSpeed);
  this.center.addScaledVector(this.vel,STEP);
  this.ang.multiplyScalar(1-.16*STEP).clampLength(0,H.spin);
  const speed=this.ang.length();
  if(speed>1e-6)q.premultiply(this.rotation.setFromAxisAngle(this.axis.copy(this.ang).divideScalar(speed),speed*STEP)).normalize();
  r.position.copy(pivot).applyQuaternion(q).negate().add(this.center);
 }
 contact(titan){
  const sections=titan.options.physics?.chunks;
  let first=null;
  for(const {from,to,local,radius} of this.probes){
   to.copy(local).applyQuaternion(titan.root.quaternion).add(this.center);
   // Sweep only the static world in Mission 4. A passing hero or shield
   // must never mask a building or detonate the wreck.
   const hit=sections?traceImpact(from,to,{sections,radius,ground:false}):titan.options.trace?.(from,to,titan.id,radius);
   if(hit?.kind==='building'&&(!first||hit.t<first.t))first=hit;
   const floor=titan.groundAt(to.x,to.z);
   if(to.y-radius<=floor&&to.y<from.y){
    const t=Math.max(0,(from.y-radius-floor)/(from.y-to.y));
    if(!first||t<first.t)first={kind:'ground',t,point:from.clone().lerp(to,t).setY(floor)};
   }
   from.copy(to);
  }
  // A swept sphere reports its centre. Move the blast to the surface of
  // the actual section, including rotated slabs and upright façades.
  if(first?.section){
   const c=first.section,center=c.body?.position||c;
   const q=new THREE.Quaternion();
   if(c.body?.quaternion)q.copy(c.body.quaternion);
   const half=new V(...c.size).multiplyScalar(.5);
   first.point=new V().copy(first.point).sub(center).applyQuaternion(q.clone().invert())
    .clamp(half.clone().negate(),half).applyQuaternion(q).add(center);
  }
  return first;
 }
}
