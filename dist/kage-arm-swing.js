import * as THREE from './vendor/three.module.js';
// Kage's run arms, in the style of Mega Man X's run (worked out from how that cycle reads, not traced from frames):
// compact and pumped. The upper arm hangs close to the body and swings through a modest arc, and the elbow stays bent
// near 90 degrees the whole time, so the fists travel between hip and chest in front of the torso.
// The clip only supplies the phase: how far forward the upper arm is, measured along the body's forward axis.
export const KAGE_ARM_SWING=Object.freeze({
 centre:-.45,half:.42,            // the clip's upper-arm forward component runs about -0.86 (back) to -0.02 (front)
 pitch:.10,pitchAmp:.62,          // upper arm pitch from straight down, rad: +forward; about -30 to +42 degrees
 side:.10,                        // sideways part of the upper-arm direction (outward), kept small to hug the body
 bend:1.65,bendAmp:-.10,          // elbow bend, rad: about 100 degrees with the arm back, 89 with it forward
 inward:.06,                      // forearm drifts toward the body's centre line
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
