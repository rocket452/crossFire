import assert from 'node:assert/strict';
import * as THREE from '../dist/vendor/three.module.js';
import {swingArms,remapArm,KAGE_ARM_SWING as C} from '../dist/kage-arm-swing.js';
const down=new THREE.Vector3(0,-1,0);
function rig(dir,yaw=0){
 const root=new THREE.Group();root.rotation.y=yaw;const p=new THREE.Bone();p.quaternion.setFromAxisAngle(new THREE.Vector3(0,0,1),.4);root.add(p);
 const u=new THREE.Bone(),f=new THREE.Bone();f.position.set(0,-1,0);u.add(f);p.add(u);root.updateMatrixWorld(true);
 const arc=new THREE.Quaternion().setFromUnitVectors(down,dir.clone().normalize()),qr=root.getWorldQuaternion(new THREE.Quaternion()),qp=p.getWorldQuaternion(new THREE.Quaternion());
 u.quaternion.copy(qp.invert().multiply(qr).multiply(arc));
 root.updateMatrixWorld(true);
 return {character:{root,nodes:{B_L_UpperArm:u,B_L_Forearm:f}},u,f,root};
}
const cfg={...C,arms:[C.arms[0]]};
const dirOf=r=>{r.root.updateMatrixWorld(true);const d=r.f.getWorldPosition(new THREE.Vector3()).sub(r.u.getWorldPosition(new THREE.Vector3())).normalize();return d.applyQuaternion(r.root.getWorldQuaternion(new THREE.Quaternion()).invert());};
for(const yaw of [0,1.1]){
 // Back-swung, outward arm (what the clip does) and a forward arm.
 for(const d0 of [new THREE.Vector3(.45,-.8,-.7),new THREE.Vector3(.4,-.9,0),new THREE.Vector3(.1,-.5,-.86)]){
  const r=rig(d0,yaw),before=dirOf(r);assert.ok(before.distanceTo(d0.clone().normalize())<1e-4,'rig points where intended');
  swingArms(r.character,cfg);const after=dirOf(r),want=remapArm(before);
  assert.ok(after.distanceTo(want)<1e-4,'arm moved to the remapped direction '+after.toArray()+' vs '+want.toArray());
  assert.ok(Math.abs(after.x)<=Math.abs(before.x)*C.tuck+1e-4,'closer to the body');
 }
}
// Forward reach: the clip's furthest-forward pose (z about -0.02) now points clearly forward, its furthest-back stays behind.
assert.ok(remapArm(new THREE.Vector3(.4,-.9,-.02)).z>.4,'forward swing reaches in front of the body');
assert.ok(remapArm(new THREE.Vector3(.1,-.5,-.86)).z<-.4&&remapArm(new THREE.Vector3(.1,-.5,-.86)).z>-.8,'back swing stays behind but modest');
assert.ok(Math.abs(remapArm(new THREE.Vector3(.5,-.85,-.2)).length()-1)<1e-6,'unit direction');
console.log('PASS Kage arm swing: arms tucked toward the body and swung forward ('+remapArm(new THREE.Vector3(.4,-.9,-.02)).z.toFixed(2)+' front, '+remapArm(new THREE.Vector3(.1,-.5,-.86)).z.toFixed(2)+' back)');
