import * as THREE from './vendor/three.module.js';
// Kage's run arms, after the Mega Man X run-cycle sprite strip the user supplied: both elbows stay bent in an L (about 90
// to 110 degrees) and tucked against the torso. The back arm swings far back, nearly horizontal, with the fist hanging
// behind the hip; the front arm comes up in front of the chest until the fist reaches chin height.
// The clip only supplies the phase: how far forward the upper arm is, measured along the body's forward axis.
export const KAGE_ARM_SWING=Object.freeze({
 centre:-.45,half:.42,            // the clip's upper-arm forward component runs about -0.86 (back) to -0.02 (front)
 pitch:-.05,pitchAmp:1.05,        // upper arm pitch from straight down, rad: +forward; about -63 (back) to +57 degrees (front)
 side:-.08,                       // sideways part of the upper-arm direction: slightly inward, so the arm hugs the torso
 bend:1.75,bendAmp:.20,           // elbow bend, rad: about 89 degrees with the arm back, 112 with it forward (fist up to the chin)
 inward:.12,                      // forearm drifts toward the body's centre line
 arms:[['B_L_UpperArm','B_L_Forearm','B_L_Hand',1],['B_R_UpperArm','B_R_Forearm','B_R_Hand',-1]]
});
const V=()=>new THREE.Vector3(),Qr=new THREE.Quaternion(),Qi=new THREE.Quaternion(),Qa=new THREE.Quaternion(),Qu=new THREE.Quaternion(),Qp=new THREE.Quaternion(),Qd=new THREE.Quaternion(),A=V(),B=V(),D=V();
// Phase in [-1, 1]: -1 arm furthest back, +1 furthest forward, from the clip's own upper-arm direction (body space).
export const armPhase=(d,c=KAGE_ARM_SWING)=>Math.max(-1,Math.min(1,(d.z-c.centre)/c.half));
// Wanted unit directions (body space, +z forward, +y up) of the upper arm and forearm at phase `s`; `side` is +1/-1 for the arm's outward sign.
export function armPose(s,side,c=KAGE_ARM_SWING){
 const pitch=c.pitch+c.pitchAmp*s,bend=c.bend+c.bendAmp*s;
 const upper=new THREE.Vector3(side*c.side,-Math.cos(pitch),Math.sin(pitch)).normalize();
 // Fold the forearm forward about the body's lateral axis, then ease it toward the centre line.
 const fore=upper.clone().applyAxisAngle(new THREE.Vector3(1,0,0),-bend);fore.x-=side*c.inward;fore.normalize();
 return {upper,fore};
}
function aim(bone,child,want,Qr,Qi){
 bone.getWorldPosition(A);child.getWorldPosition(B);D.subVectors(B,A);if(D.lengthSq()<1e-10)return;
 D.normalize().applyQuaternion(Qi);
 Qa.setFromUnitVectors(D,want);Qd.copy(Qr).multiply(Qa).multiply(Qi);
 bone.getWorldQuaternion(Qu);Qu.premultiply(Qd);bone.parent.getWorldQuaternion(Qp).invert();
 bone.quaternion.copy(Qp.multiply(Qu));bone.updateMatrixWorld(true);
}
// Call after the animation mixer has posed the character with the Run clip.
export function swingArms(character,config=KAGE_ARM_SWING){
 character.root.updateWorldMatrix(true,true);
 character.root.getWorldQuaternion(Qr);Qi.copy(Qr).invert();
 for(const [upper,fore,hand,side] of config.arms){
  const u=character.nodes[upper],f=character.nodes[fore],h=character.nodes[hand];if(!u||!f||!h)continue;
  u.getWorldPosition(A);f.getWorldPosition(B);D.subVectors(B,A);if(D.lengthSq()<1e-10)continue;
  const s=armPhase(D.normalize().applyQuaternion(Qi),config),pose=armPose(s,side,config);
  aim(u,f,pose.upper,Qr,Qi);
  aim(f,h,pose.fore,Qr,Qi);
 }
}
