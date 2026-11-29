import * as THREE from './vendor/three.module.js';

// Extra TITAN-06 clips authored in code on its own rig (the six baked atlas-09 clips stay untouched):
//  - Walk: a heavy planted-foot walk. Each leg is solved with two-bone IK so the stance foot stays fixed on the
//    ground while the root moves forward at `walk.speed` (scale the clip with the real speed).
//  - TurnL / TurnR: stepping turns in place for a root turning at `turn.rate` rad/s: the planted foot counter-rotates
//    in model space so it stays put in the world while the other foot steps round.
//  - Taunt: a super-robot power pose (arms raised and flexed, chest back, knees bent, feet planted).
// Poses are written as rotations in model space (about the rest pose) and converted to each bone's local frame.
export const TITAN_MOVES=Object.freeze({
 walk:{cycle:1.6,stance:.62,speed:5,lift:1.5,drop:.7,bob:.16,sway:.35,pelvisYaw:.08,chestYaw:.12,lean:.06,arm:.3,elbow:.32,samples:48},
 turn:{cycle:1.2,rate:1.05,swing:.375,lift:1.1,drop:.45,bob:.1,lead:.1,samples:40},
 taunt:{duration:2.6,raise:.55,lower:1.9,drop:.6,samples:52}
});
const smooth=t=>t*t*(3-2*t),clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const Y=new THREE.Vector3(0,1,0);
const rot=(x=0,y=0,z=0)=>new THREE.Quaternion().setFromEuler(new THREE.Euler(x,y,z,'YXZ'));

export function buildTitanMoves(scene,config=TITAN_MOVES){
 const bones={};scene.traverse(o=>{if(o.isBone)bones[o.name]=o;});
 const list=Object.values(bones),rest=new Map(list.map(b=>[b,{p:b.position.clone(),q:b.quaternion.clone()}]));
 const resetPose=()=>{for(const [b,r] of rest){b.position.copy(r.p);b.quaternion.copy(r.q);}scene.updateMatrixWorld(true);};
 resetPose();
 const W0=new Map(list.map(b=>[b,b.getWorldQuaternion(new THREE.Quaternion())])),P0=new Map(list.map(b=>[b,b.getWorldPosition(new THREE.Vector3())]));
 const setWorld=(b,Q)=>{const parent=b.parent.getWorldQuaternion(new THREE.Quaternion());b.quaternion.copy(parent.invert().multiply(Q));b.updateMatrixWorld(true);};
 const setDelta=(b,R)=>setWorld(b,R.clone().multiply(W0.get(b)));
 const legs=['L','R'].map(s=>{const thigh=bones['thigh'+s],shin=bones['shin'+s],foot=bones['foot'+s];
  return{side:s,thigh,shin,foot,L1:P0.get(shin).distanceTo(P0.get(thigh)),L2:P0.get(foot).distanceTo(P0.get(shin)),ankle:P0.get(foot).clone()};});
 // Two-bone IK: thigh and shin bend the knee forward to put the ankle on the target; the foot gets an absolute
 // model-space orientation (level, then pitch and yaw).
 function solveLeg(leg,target,{pitch=0,yaw=0}={}){
  const H=leg.thigh.getWorldPosition(new THREE.Vector3()),to=target.clone().sub(H),e=to.clone().normalize();
  const d=clamp(to.length(),Math.abs(leg.L1-leg.L2)+1e-3,(leg.L1+leg.L2)*.998),A=H.clone().addScaledVector(e,d);
  const pole=new THREE.Vector3(0,0,1),p=pole.sub(e.clone().multiplyScalar(pole.dot(e))).normalize();
  const a=Math.acos(clamp((leg.L1*leg.L1+d*d-leg.L2*leg.L2)/(2*leg.L1*d),-1,1)),K=H.clone().addScaledVector(e,leg.L1*Math.cos(a)).addScaledVector(p,leg.L1*Math.sin(a));
  const k0=leg.shin.getWorldPosition(new THREE.Vector3()).sub(H).normalize();
  setWorld(leg.thigh,new THREE.Quaternion().setFromUnitVectors(k0,K.clone().sub(H).normalize()).multiply(leg.thigh.getWorldQuaternion(new THREE.Quaternion())));
  const Ks=leg.shin.getWorldPosition(new THREE.Vector3()),a0=leg.foot.getWorldPosition(new THREE.Vector3()).sub(Ks).normalize();
  setWorld(leg.shin,new THREE.Quaternion().setFromUnitVectors(a0,A.clone().sub(Ks).normalize()).multiply(leg.shin.getWorldQuaternion(new THREE.Quaternion())));
  setDelta(leg.foot,rot(pitch,yaw,0));
 }
 const pelvis=bones.pelvis,chest=bones.chest,head=bones.head;
 function pose({pelvisOffset=new THREE.Vector3(),pelvisRot=rot(),chestRot=rot(),headRot=rot(),arms={L:[rot(),rot()],R:[rot(),rot()]},feet}){
  resetPose();
  pelvis.position.copy(rest.get(pelvis).p).add(pelvisOffset);pelvis.updateMatrixWorld(true);setDelta(pelvis,pelvisRot);
  setDelta(chest,chestRot);setDelta(head,headRot);
  for(const s of ['L','R']){const [upper,lower]=arms[s];setDelta(bones['upper_arm'+s],upper);setDelta(bones['forearm'+s],lower);setDelta(bones['hand'+s],lower);}
  for(const leg of legs)solveLeg(leg,feet[leg.side].target,feet[leg.side]);
 }
 function bake(name,duration,samples,poseAt){
  const times=[],tracks=new Map();
  for(let i=0;i<=samples;i++){
   const t=duration*i/samples;pose(poseAt(t/duration));times.push(t);
   for(const b of list){if(b.name==='root')continue;const k=tracks.get(b)||{q:[],p:[]};tracks.set(b,k);
    const q=b.quaternion.clone(),last=k.q.length?new THREE.Quaternion().fromArray(k.q,k.q.length-4):null;if(last&&last.dot(q)<0)q.set(-q.x,-q.y,-q.z,-q.w);
    k.q.push(q.x,q.y,q.z,q.w);if(b===pelvis)k.p.push(b.position.x,b.position.y,b.position.z);}
  }
  const out=[];for(const [b,k] of tracks){out.push(new THREE.QuaternionKeyframeTrack(b.name+'.quaternion',times,k.q));if(k.p.length)out.push(new THREE.VectorKeyframeTrack(b.name+'.position',times,k.p));}
  return new THREE.AnimationClip(name,duration,out);
 }
 // ---- Walk -----------------------------------------------------------------------------------------
 const W=config.walk,stride=W.speed*W.stance*W.cycle;
 const walkFoot=(leg,phase)=>{
  const a=leg.ankle,target=new THREE.Vector3(a.x,a.y,a.z);let pitch=0;
  if(phase<W.stance)target.z=a.z+stride/2-stride*phase/W.stance;
  else{const u=(phase-W.stance)/(1-W.stance);target.z=a.z-stride/2+stride*smooth(u);target.y+=W.lift*Math.sin(Math.PI*u);pitch=.2*Math.sin(2*Math.PI*u);}
  return{target,pitch};
 };
 const walk=bake('Walk',W.cycle,W.samples,f=>{
  const c=Math.cos(2*Math.PI*f),swingL=-W.arm*Math.cos(2*Math.PI*(f-.5)),swingR=-W.arm*Math.cos(2*Math.PI*f),twist=W.chestYaw*c;
  return{pelvisOffset:new THREE.Vector3(W.sway*Math.cos(2*Math.PI*(f-.31)),-W.drop-W.bob*Math.cos(4*Math.PI*f),0),pelvisRot:rot(0,-W.pelvisYaw*c,0),
   chestRot:rot(W.lean,twist,0),headRot:rot(-.02,0,0),
   arms:{L:[rot(swingL,twist,0),rot(swingL-W.elbow,twist,0)],R:[rot(swingR,twist,0),rot(swingR-W.elbow,twist,0)]},
   feet:{L:walkFoot(legs[0],f),R:walkFoot(legs[1],(f+.5)%1)}};
 });
 // ---- Turns ----------------------------------------------------------------------------------------
 const Tn=config.turn,stanceT=(1-Tn.swing)*Tn.cycle,span=Tn.rate*stanceT;
 const turnFoot=(leg,phase,dir)=>{
  const a=leg.ankle,r=Math.hypot(a.x,a.z),theta0=Math.atan2(a.x,a.z);let angle,lift=0,pitch=0;
  if(phase<Tn.swing){const u=phase/Tn.swing;angle=theta0+dir*(-span/2+span*smooth(u));lift=Tn.lift*Math.sin(Math.PI*u);pitch=.12*Math.sin(2*Math.PI*u);}
  else{const u=(phase-Tn.swing)/(1-Tn.swing);angle=theta0+dir*(span/2-span*u);}
  return{target:new THREE.Vector3(Math.sin(angle)*r,a.y+lift,Math.cos(angle)*r),pitch,yaw:angle-theta0};
 };
 const turn=(name,dir)=>bake(name,Tn.cycle,Tn.samples,f=>{
  const lead=dir*Tn.lead;
  return{pelvisOffset:new THREE.Vector3(0,-Tn.drop-Tn.bob*Math.cos(4*Math.PI*f),0),pelvisRot:rot(0,lead,0),chestRot:rot(.03,lead*1.6,0),headRot:rot(0,lead*2.2,0),
   arms:{L:[rot(0,lead*1.6,0),rot(-.2,lead*1.6,0)],R:[rot(0,lead*1.6,0),rot(-.2,lead*1.6,0)]},
   feet:{L:turnFoot(legs[0],f,dir),R:turnFoot(legs[1],(f+.5)%1,dir)}};
 });
 // ---- Taunt ----------------------------------------------------------------------------------------
 const Ta=config.taunt;
 const taunt=bake('Taunt',Ta.duration,Ta.samples,f=>{
  const t=f*Ta.duration,k=t<Ta.raise?smooth(t/Ta.raise):t>Ta.lower?1-smooth((t-Ta.lower)/(Ta.duration-Ta.lower)):1;
  const flex=t>Ta.raise&&t<Ta.lower?.07*Math.sin((t-Ta.raise)*13)*Math.sin(Math.PI*(t-Ta.raise)/(Ta.lower-Ta.raise)):0;
  return{pelvisOffset:new THREE.Vector3(0,-Ta.drop*k,0),chestRot:rot(-.14*k-flex*.4,0,0),headRot:rot(-.26*k,0,0),
   arms:{L:[rot(0,0,.72*k),rot(0,0,(2.44+flex)*k)],R:[rot(0,0,-.72*k),rot(0,0,-(2.44+flex)*k)]},
   feet:{L:{target:legs[0].ankle.clone()},R:{target:legs[1].ankle.clone()}}};
 });
 resetPose();
 return{clips:[walk,turn('TurnL',1),turn('TurnR',-1),taunt],walkSpeed:W.speed,turnRate:Tn.rate,stride};
}
