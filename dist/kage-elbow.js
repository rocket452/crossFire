import * as THREE from './vendor/three.module.js';
// Kage's textured rig bends the arm in the middle of the big white sleeve. The armour's joint is the dark "ball" just
// beyond the white part, so the elbow bone is moved out to it: the bone and its inverse bind matrix, the hand bone (so it
// stays put), the weights of the vertices between the old and the new elbow (they go back to the upper arm) and the
// clips' forearm/hand position keys. Applied once per loaded glTF (geometry and clips are shared by every clone).
export const KAGE_ELBOW=Object.freeze({shift:.07,blend:.012,sides:['L','R']});
const smooth=(a,b,x)=>{const t=Math.min(1,Math.max(0,(x-a)/(b-a)));return t*t*(3-2*t);};
export function fixKageElbows(gltf,{shift=KAGE_ELBOW.shift,blend=KAGE_ELBOW.blend,sides=KAGE_ELBOW.sides}={}){
 const scene=gltf?.scene;if(!scene||scene.userData.elbowFixed)return false;
 const find=n=>scene.getObjectByName(n);
 if(!sides.every(s=>find('B_'+s+'_UpperArm')&&find('B_'+s+'_Forearm')&&find('B_'+s+'_Hand')))return false;
 scene.updateMatrixWorld(true);
 const meshes=[];scene.traverse(o=>{if(o.isSkinnedMesh)meshes.push(o);});
 const tmp=new THREE.Vector3(),delta=new THREE.Matrix4(),old=new THREE.Matrix4();
 for(const side of sides){
  const upper=find('B_'+side+'_UpperArm'),fore=find('B_'+side+'_Forearm'),hand=find('B_'+side+'_Hand');
  const e0=fore.getWorldPosition(new THREE.Vector3()),axis=hand.getWorldPosition(new THREE.Vector3()).sub(e0).normalize();
  // Bone moves along its own local axis toward the hand; the hand moves back by the same world distance.
  const dLocal=fore.position.clone().normalize().multiplyScalar(shift);
  old.copy(fore.matrixWorld);
  fore.position.add(dLocal);fore.updateMatrixWorld(true);
  const dHand=dLocal.clone().applyQuaternion(fore.quaternion.clone().invert());hand.position.sub(dHand);hand.updateMatrixWorld(true);
  delta.copy(old).invert().multiply(fore.matrixWorld);const inv=delta.clone().invert();
  for(const mesh of meshes){
   const bones=mesh.skeleton.bones,iu=bones.indexOf(upper),iff=bones.indexOf(fore);if(iu<0||iff<0)continue;
   mesh.skeleton.boneInverses[iff].premultiply(inv);
   const pos=mesh.geometry.attributes.position,si=mesh.geometry.attributes.skinIndex,sw=mesh.geometry.attributes.skinWeight;
   for(let v=0;v<pos.count;v++){
    tmp.fromBufferAttribute(pos,v).applyMatrix4(mesh.bindMatrix);
    const s=1-smooth(shift-blend,shift+blend,tmp.sub(e0).dot(axis));if(s<=0)continue;
    let wf=0,slotF=-1,slotU=-1,slotFree=-1;
    for(let k=0;k<4;k++){const i=si.getComponent(v,k),w=sw.getComponent(v,k);if(i===iff){wf+=w;slotF=k;}else if(i===iu)slotU=k;else if(w===0&&slotFree<0)slotFree=k;}
    if(wf<=0)continue;
    const move=wf*s;
    if(slotU>=0){sw.setComponent(v,slotU,sw.getComponent(v,slotU)+move);sw.setComponent(v,slotF,wf-move);}
    else if(slotFree>=0){si.setComponent(v,slotFree,iu);sw.setComponent(v,slotFree,move);sw.setComponent(v,slotF,wf-move);}
    else if(s>.5){si.setComponent(v,slotF,iu);}
   }
   si.needsUpdate=sw.needsUpdate=true;
  }
  // Clips key the bones' local positions every frame; keep them in step with the moved joints.
  for(const clip of gltf.animations||[])for(const track of clip.tracks){
   const p=track.name.split('.');if(p[1]!=='position')continue;
   if(p[0]==='B_'+side+'_Forearm')for(let i=0;i<track.values.length;i+=3){track.values[i]+=dLocal.x;track.values[i+1]+=dLocal.y;track.values[i+2]+=dLocal.z;}
   else if(p[0]==='B_'+side+'_Hand')for(let i=0;i<track.values.length;i+=3){track.values[i]-=dHand.x;track.values[i+1]-=dHand.y;track.values[i+2]-=dHand.z;}
  }
 }
 scene.updateMatrixWorld(true);scene.userData.elbowFixed=true;return true;
}
