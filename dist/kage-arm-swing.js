import * as THREE from './vendor/three.module.js';
// Kage's run arms swing too little forward. Each arm bone's rotation is pushed away from the mean of its own Run
// clip (not from the rig's rest pose, which is the T-pose), so the swing grows but the arms keep their carried posture.
export const KAGE_ARM_SWING=Object.freeze({upper:1.75,fore:1.25,bones:{B_L_UpperArm:'upper',B_R_UpperArm:'upper',B_L_Forearm:'fore',B_R_Forearm:'fore'}});
const means=new WeakMap();
// Mean rotation of each arm bone over the clip (sign-aligned quaternion average).
export function clipMeans(clip,bones=KAGE_ARM_SWING.bones){
 const out=new Map();
 for(const track of clip?.tracks||[]){
  const bone=track.name.split('.')[0];if(!(bone in bones)||!track.name.endsWith('.quaternion'))continue;
  const sum=new THREE.Quaternion(0,0,0,0),q=new THREE.Quaternion(),first=new THREE.Quaternion().fromArray(track.values,0);
  let n=track.times.length;q.fromArray(track.values,(n-1)*4);if(n>2&&q.angleTo(first)<1e-3)n--; /* a looping clip repeats its first key at the end */
  for(let i=0;i<n;i++){q.fromArray(track.values,i*4);if(q.dot(first)<0)q.set(-q.x,-q.y,-q.z,-q.w);sum.set(sum.x+q.x,sum.y+q.y,sum.z+q.z,sum.w+q.w);}
  out.set(bone,sum.normalize());
 }
 return out;
}
// Call after the animation mixer has posed the character with the Run clip.
export function swingArms(character,config=KAGE_ARM_SWING){
 let mean=means.get(character);if(!mean){mean=clipMeans(character.clips?.get('Run'),config.bones);means.set(character,mean);}
 for(const [bone,kind] of Object.entries(config.bones)){
  const node=character.nodes[bone],m=mean.get(bone);if(!node||!m)continue;
  node.quaternion.copy(m.clone().slerp(node.quaternion,config[kind]));
 }
}
