import * as THREE from './vendor/three.module.js';
import {UAL1_SPRINT,UAL1_SPRINT_BONES,UAL1_SPRINT_REST,UAL1_SPRINT_DURATION} from './kage-ual1-sprint.js?v=r359x';
// Kage's forward run is the UAL1 sprint (Quaternius, CC0), retargeted at load onto the Kage rig in use (the
// Explosive LLC "B_" skeleton shared by every Kage look). Nothing derived from the rig is stored: the clip is rebuilt
// in memory from the CC0 source motion and the rig's own rest pose.
// Retarget per bone, in world space: the target bone is first swung so it points where the source bone points at
// rest (shortest arc, so each rig keeps its own bone roll), then follows the source bone's rotation from its rest.
// The pelvis bob is scaled by leg length. The clip keeps the old Run's length so Kage's tuned cadence is unchanged.
export const KAGE_SPRINT_MAP=Object.freeze({
 pelvis:['B_Pelvis','spine_01','B_Spine'],spine_01:['B_Spine','spine_02','B_Spine1'],spine_02:['B_Spine1','spine_03','B_Spine2'],
 spine_03:['B_Spine2','neck_01','B_Neck'],neck_01:['B_Neck','Head','B_Head'],Head:['B_Head',null,null],
 ...Object.fromEntries(['l','r'].flatMap(s=>{const S=s.toUpperCase();return [
  ['clavicle_'+s,['B_'+S+'_Clavicle','upperarm_'+s,'B_'+S+'_UpperArm']],['upperarm_'+s,['B_'+S+'_UpperArm','lowerarm_'+s,'B_'+S+'_Forearm']],
  ['lowerarm_'+s,['B_'+S+'_Forearm','hand_'+s,'B_'+S+'_Hand']],['hand_'+s,['B_'+S+'_Hand','middle_01_'+s,'B_'+S+'_Finger2']],
  ['thigh_'+s,['B_'+S+'_Thigh','calf_'+s,'B_'+S+'_Calf']],['calf_'+s,['B_'+S+'_Calf','foot_'+s,'B_'+S+'_Foot']],
  ['foot_'+s,['B_'+S+'_Foot','ball_'+s,'B_'+S+'_Toe0']],['ball_'+s,['B_'+S+'_Toe0',null,null]]];}))
});
// End bones with no child take their parent's rest swing.
const INHERIT={Head:'neck_01',ball_l:'foot_l',ball_r:'foot_r'};
const done=new WeakMap();
// The sprint pitches the pelvis far forward, which hunches Kage; only this share of its rotation is kept.
export const PELVIS_KEEP=.3;
// Returns an AnimationClip named `name` for the rig in `scene`, or null when the rig is not a Kage rig.
export function buildKageSprint(scene,{name='Run',duration=.8}={}){
 const find=n=>scene.getObjectByName(n);
 if(Object.values(KAGE_SPRINT_MAP).some(([t])=>!find(t)))return null;
 // Rest pose: the scene's own node transforms (put back afterwards).
 const saved=[];scene.traverse(o=>saved.push([o,o.position.clone(),o.quaternion.clone()]));
 scene.updateMatrixWorld(true);
 const Q=a=>new THREE.Quaternion().fromArray(a),P=a=>new THREE.Vector3().fromArray(a),wq=o=>o.getWorldQuaternion(new THREE.Quaternion()),wp=o=>o.getWorldPosition(new THREE.Vector3());
 const R=UAL1_SPRINT_REST;
 // Facing: turn the source about +Y so its hip line matches the rig's.
 const srcHip=P(R.thigh_r.p).sub(P(R.thigh_l.p)).setY(0).normalize(),tgtHip=wp(find('B_R_Thigh')).sub(wp(find('B_L_Thigh'))).setY(0).normalize();
 const face=new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,1,0),Math.atan2(srcHip.z*tgtHip.x-srcHip.x*tgtHip.z,srcHip.x*tgtHip.x+srcHip.z*tgtHip.z)),faceInv=face.clone().invert();
 const swing={},targetRest={};
 for(const [s,[t,sc,tc]] of Object.entries(KAGE_SPRINT_MAP)){
  targetRest[s]=wq(find(t));if(!sc)continue;
  const ds=P(R[sc].p).sub(P(R[s].p)).applyQuaternion(face).normalize(),dt=wp(find(tc)).sub(wp(find(t))).normalize();
  swing[s]=new THREE.Quaternion().setFromUnitVectors(dt,ds);
 }
 for(const [s,from] of Object.entries(INHERIT))swing[s]=swing[from];
 const leg=(wp(find('B_L_Thigh')).y-wp(find('B_L_Foot')).y)/(R.thigh_l.p[1]-R.foot_l.p[1]);
 const pelvis=find('B_Pelvis'),pelvisRest=wp(pelvis),srcPelvisRest=P(R.pelvis.p);
 // Target bones in hierarchy order (parents before children) under the scene.
 const order=[];scene.traverse(o=>{if(o.isBone)order.push(o);});
 const bySource=new Map(Object.entries(KAGE_SPRINT_MAP).map(([s,[t]])=>[find(t),s]));
 const restLocal=new Map(order.map(o=>[o,o.quaternion.clone()]));
 const restWorldParent=new Map(order.map(o=>[o,o.parent?wq(o.parent):new THREE.Quaternion()]));
 const frames=UAL1_SPRINT.length,times=new Float32Array(frames+1),tracks=new Map();
 for(let i=0;i<=frames;i++)times[i]=duration*i/frames;
 const quats=new Map(),pos=new Float32Array((frames+1)*3);
 for(let i=0;i<=frames;i++){
  const row=UAL1_SPRINT[i%frames],world=new Map();
  for(const o of order){
   const parentWorld=o.parent&&world.has(o.parent)?world.get(o.parent):restWorldParent.get(o);
   const s=bySource.get(o);let w;
   if(s){const k=UAL1_SPRINT_BONES.indexOf(s),src=Q(row.slice(3+k*4,7+k*4)),delta=src.multiply(Q(R[s].q).invert());
    w=face.clone().multiply(delta).multiply(faceInv).multiply(swing[s]).multiply(targetRest[s]);
    if(s==='pelvis')w=targetRest[s].clone().slerp(w,PELVIS_KEEP);}
   else w=parentWorld.clone().multiply(restLocal.get(o));
   world.set(o,w);
   if(s){const local=parentWorld.clone().invert().multiply(w).normalize();let list=quats.get(o);if(!list)quats.set(o,list=[]);
    const prev=list.length?new THREE.Quaternion().fromArray(list,list.length-4):null;if(prev&&prev.dot(local)<0)local.set(-local.x,-local.y,-local.z,-local.w);list.push(local.x,local.y,local.z,local.w);}
  }
  // Pelvis: the rig's rest position plus the source's bob and sway, scaled by leg length, in its parent's space.
  const off=P(row.slice(0,3)).sub(srcPelvisRest).applyQuaternion(face).multiplyScalar(leg),p=pelvisRest.clone().add(off);
  pelvis.parent.worldToLocal(p);pos.set([p.x,p.y,p.z],i*3);
 }
 const list=[...quats].map(([o,v])=>new THREE.QuaternionKeyframeTrack(o.name+'.quaternion',times,v));
 list.push(new THREE.VectorKeyframeTrack(pelvis.name+'.position',times,pos));
 for(const [o,p,q] of saved){o.position.copy(p);o.quaternion.copy(q);}scene.updateMatrixWorld(true);
 return new THREE.AnimationClip(name,duration,list);
}
// Swaps the gltf's forward run clip for the retargeted sprint (once per gltf). Returns true when it was applied.
// The retargeted arms read badly on Kage's heavy shoulders (elbows flung out, forearms not folding), so the upper body (arms, spine, neck, head: the retargeted sprint hunches Kage forward) keeps
// the rig's own authored run tracks; the retarget drives the legs and pelvis. Shifted by `ARM_PHASE` of a cycle
// so the arms counter-swing the retargeted legs.
const ARM=/^(B_[LR]_(Clavicle|UpperArm|Forearm|Hand|Finger|Thumb|Index|Middle|Ring|Pinky)|B_(Spine\d?|Neck\d?|Head))/;
export const ARM_PHASE=0.75;
function ownArms(old,clip){
 if(!old)return;
 const keep=clip.tracks.filter(t=>!ARM.test(t.name)),arms=old.tracks.filter(t=>ARM.test(t.name)).map(t=>{
  if(!ARM_PHASE)return t;const n=t.times.length,k=t.getValueSize(),v=new Float32Array(t.values.length),shift=Math.round(ARM_PHASE*(n-1));
  for(let i=0;i<n;i++){const j=(i+shift)%(n-1||1);for(let c=0;c<k;c++)v[i*k+c]=t.values[j*k+c];}
  return new t.constructor(t.name,t.times,v);});
 clip.tracks=keep.concat(arms);
}
export function useKageSprint(gltf,{keepArms=true}={}){
 if(done.has(gltf))return done.get(gltf);
 const old=gltf.animations.find(c=>c.name==='Run'),clip=buildKageSprint(gltf.scene,{duration:old?.duration||.8});
 if(clip&&keepArms)ownArms(old,clip);
 if(clip)gltf.animations=gltf.animations.filter(c=>c.name!=='Run').concat(clip);
 done.set(gltf,!!clip);return !!clip;
}
