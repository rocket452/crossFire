import * as THREE from './vendor/three.module.js';
// Kage's run arms hang out to the sides and only swing backwards (the upper arm points between -0.9 and 0 along the
// body's forward axis). This remaps each upper arm's direction, measured in the body's own space after the clip has
// posed it: pull it in toward the body (`tuck` scales the sideways part), widen the front-back swing (`amplitude`) and
// shift it forward (`forward`), so the arms swing from slightly behind to well in front of the torso.
export const KAGE_ARM_SWING=Object.freeze({centre:-.5,amplitude:1.3,forward:.45,tuck:.3,arms:[['B_L_UpperArm','B_L_Forearm'],['B_R_UpperArm','B_R_Forearm']]});
const A=new THREE.Vector3(),B=new THREE.Vector3(),D=new THREE.Vector3(),Qr=new THREE.Quaternion(),Qi=new THREE.Quaternion(),Qa=new THREE.Quaternion(),Qu=new THREE.Quaternion(),Qp=new THREE.Quaternion(),Qd=new THREE.Quaternion();
// The new direction for an upper arm pointing `d` (unit, body space, +z forward, +y up).
export function remapArm(d,out=new THREE.Vector3(),c=KAGE_ARM_SWING){
 const x=d.x*c.tuck,z=(d.z-c.centre)*c.amplitude+c.centre+c.forward,flat=x*x+z*z,s=flat>.95?Math.sqrt(.95/flat):1;
 return out.set(x*s,-Math.sqrt(Math.max(.05,1-flat*s*s)),z*s);
}
// Call after the animation mixer has posed the character with the Run clip.
export function swingArms(character,config=KAGE_ARM_SWING){
 character.root.updateWorldMatrix(true,true);
 character.root.getWorldQuaternion(Qr);Qi.copy(Qr).invert();
 for(const [upper,fore] of config.arms){
  const u=character.nodes[upper],f=character.nodes[fore];if(!u||!f)continue;
  u.getWorldPosition(A);f.getWorldPosition(B);D.subVectors(B,A);if(D.lengthSq()<1e-10)continue;
  D.normalize().applyQuaternion(Qi);
  const want=remapArm(D,new THREE.Vector3(),config);
  // Rotate the bone by the arc from its current direction to the wanted one (in body space, then back to world).
  Qa.setFromUnitVectors(D,want);Qd.copy(Qr).multiply(Qa).multiply(Qi);
  u.getWorldQuaternion(Qu);Qu.premultiply(Qd);u.parent.getWorldQuaternion(Qp).invert();
  u.quaternion.copy(Qp.multiply(Qu));u.updateMatrixWorld(true);
 }
}
