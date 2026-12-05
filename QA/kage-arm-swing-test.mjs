import assert from 'node:assert/strict';
import * as THREE from '../dist/vendor/three.module.js';
import {swingArms,armPose,armPhase,KAGE_ARM_SWING as C} from '../dist/kage-arm-swing.js';
const deg=r=>r*180/Math.PI,angle=(a,b)=>deg(a.angleTo(b));
// Pose shape: compact swing, elbow near 90 degrees throughout, arms hugging the body.
for(const side of [1,-1]){
 let minPitch=9,maxPitch=-9;
 for(let s=-1;s<=1;s+=.25){
  const p=armPose(s,side),pitch=Math.atan2(p.upper.z,-p.upper.y);minPitch=Math.min(minPitch,pitch);maxPitch=Math.max(maxPitch,pitch);
  const bend=angle(p.upper,p.fore);assert.ok(bend>80&&bend<118,'elbow stays bent, '+bend.toFixed(0)+' deg');
  assert.ok(p.upper.x*side<=.001&&Math.abs(p.upper.x)<.15,'upper arm close to the body, leaning in');
  assert.ok(Math.abs(p.upper.length()-1)<1e-6&&Math.abs(p.fore.length()-1)<1e-6);
 }
 assert.ok(deg(minPitch)<-55&&deg(maxPitch)>50,'swing runs from behind to well in front: '+deg(minPitch).toFixed(0)+'..'+deg(maxPitch).toFixed(0));
 assert.ok(armPose(1,side).fore.y>0,'at the front of the swing the fist rises toward the chest');
 assert.ok(armPose(-1,side).fore.z>0,'even with the arm back, the forearm points forward');
 assert.ok(armPose(-1,side).upper.z<-.75,'the back arm swings out nearly horizontal behind the body');assert.ok(armPose(1,side).fore.y>.5,'the front fist reaches chin height');
}
assert.equal(armPhase(new THREE.Vector3(0,-1,-.02)),1);assert.equal(armPhase(new THREE.Vector3(0,-.5,-.9)),-1);
// Posing a skeleton: bones end up pointing along the wanted directions, in any yaw.
function rig(yaw){
 const root=new THREE.Group();root.rotation.y=yaw;const p=new THREE.Bone();p.quaternion.setFromAxisAngle(new THREE.Vector3(0,0,1),.4);root.add(p);
 const u=new THREE.Bone(),f=new THREE.Bone(),h=new THREE.Bone();f.position.set(0,-1,0);h.position.set(0,-1,0);u.add(f);f.add(h);p.add(u);
 const body=new THREE.Vector3(.4,-.8,-.5).normalize(),arc=new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,-1,0),body);
 root.updateMatrixWorld(true);u.quaternion.copy(p.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(root.getWorldQuaternion(new THREE.Quaternion())).multiply(arc));root.updateMatrixWorld(true);
 return {root,u,f,h,character:{root,nodes:{B_L_UpperArm:u,B_L_Forearm:f,B_L_Hand:h}}};
}
const dir=(r,a,b)=>b.getWorldPosition(new THREE.Vector3()).sub(a.getWorldPosition(new THREE.Vector3())).normalize().applyQuaternion(r.root.getWorldQuaternion(new THREE.Quaternion()).invert());
for(const yaw of [0,1.1]){
 const r=rig(yaw),s=armPhase(dir(r,r.u,r.f)),want=armPose(s,1);
 swingArms(r.character,{...C,arms:[C.arms[0]]});
 r.root.updateMatrixWorld(true);
 assert.ok(dir(r,r.u,r.f).distanceTo(want.upper)<1e-4,'upper arm aimed');assert.ok(dir(r,r.f,r.h).distanceTo(want.fore)<1e-4,'forearm aimed');
}
console.log('PASS Kage arm swing (Mega Man X style): Mega Man X run: L-shaped elbows, far back swing, front fist at the chin');
