import * as THREE from './vendor/three.module.js';
import {readTexturedBody,placeJoint,stretchJoint,bindTexturedBody,texturedMaterial} from './textured-body.js?v=1';
// Textured Pyroclast (private asset, city-assets/licensed-characters/pyroclast-model.glb): a single textured mesh
// skinned to the rig joints of pyroclast-model.js (source/build_textured_procedural.py --config pyroclast).
// The joints take the mesh's proportions (it is scaled to the boss's height), the mesh is bound with its arms and legs
// swung to its T-pose, and PyroclastRig then drives it exactly as it drove the rigid parts. The rigid parts, cloth and
// crown flames hide (the mesh has its own coat and flame hair); the drifting flame flecks stay. The boot jets are gone (the aura replaces them).
const V=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z);
// Flame hair is 30% smaller: everything above the crown line of the head is scaled about that point (continuous at the line).
export const HAIR_SCALE=.7,HAIR_LINE=.14;
function shrinkHair(mesh,head){
 const pos=mesh.geometry.attributes.position,ax=head.x,ay=head.y+HAIR_LINE,az=head.z;
 for(let i=0;i<pos.count;i++){const y=pos.getY(i);if(y<=ay)continue;pos.setXYZ(i,ax+(pos.getX(i)-ax)*HAIR_SCALE,ay+(y-ay)*HAIR_SCALE,az+(pos.getZ(i)-az)*HAIR_SCALE);}
 pos.needsUpdate=true;mesh.geometry.computeBoundingSphere();mesh.geometry.computeBoundingBox();
}
const SIDES=['L','R'];
// Hit shapes for the new proportions (design units, see Pyroclast.syncShapes): [part, joint, offset, half size].
const HIT=[['head','head',[0,.3,0],[.26,.33,.26]],['torso','torso',[0,.17,0],[.25,.2,.18]],['legs','pelvis',[0,-.5,0],[.2,.55,.16]]];

export function applyTexturedPyroclast(model,gltf,height){
 const {mesh,joints}=readTexturedBody(gltf),P=model.parts,root=model.root;
 if(joints.head)shrinkHair(mesh,joints.head);
 const need=['pelvis','torso','head',...SIDES.flatMap(s=>['shoulder','elbow','hand','hip','knee','ankle'].map(j=>j+s))];
 const missing=need.filter(j=>!joints[j]||!P[j]);if(missing.length)throw Error('Textured Pyroclast is missing '+missing.join(', '));
 root.updateWorldMatrix(true,true);
 const scale=height/1.86,J={};for(const [k,v] of Object.entries(joints))J[k]=v.clone().multiplyScalar(scale);
 const bob=model.body.position.y;model.body.position.y=0;root.updateWorldMatrix(true,true);
 const moved=[P.pelvis,P.torso,P.head,...SIDES.flatMap(s=>['shoulder','elbow','hand','hip','knee','ankle','pauldron'].map(j=>P[j+s]).filter(Boolean))],originalAt=new Map(moved.map(n=>[n,n.position.clone()]));
 placeJoint(root,P.pelvis,J.pelvis);placeJoint(root,P.torso,J.torso);placeJoint(root,P.head,J.head);
 for(const s of SIDES){
  placeJoint(root,P['shoulder'+s],J['shoulder'+s]);stretchJoint(P['elbow'+s],J['elbow'+s].distanceTo(J['shoulder'+s]));stretchJoint(P['hand'+s],J['hand'+s].distanceTo(J['elbow'+s]));
  placeJoint(root,P['hip'+s],J['hip'+s]);stretchJoint(P['knee'+s],J['knee'+s].distanceTo(J['hip'+s]));stretchJoint(P['ankle'+s],J['ankle'+s].distanceTo(J['knee'+s]));
  // Pauldrons and coat flaps (hidden) keep riding their joints.
  if(P['pauldron'+s])P['pauldron'+s].position.copy(P['shoulder'+s].position).add(V(0,.03,0));
 }
 const swing=SIDES.flatMap(s=>[['shoulder'+s,'elbow'+s,'shoulder'+s,'elbow'+s],['elbow'+s,'hand'+s,'elbow'+s,'hand'+s],['hip'+s,'knee'+s,'hip'+s,'knee'+s],['knee'+s,'ankle'+s,'knee'+s,'ankle'+s]]);
 const keep=new Set();for(const f of model.flames)if(!model.crowns?.includes(f))keep.add(f);
 const hidden=[];model.body.traverse(o=>{if(o.isMesh&&!keep.has(o)){hidden.push(o);o.visible=false;}});
 const body=bindTexturedBody({root,parts:P,mesh,points:J,scale,swing,material:texturedMaterial(mesh.material,{glow:.5})});body.name='Pyroclast textured body';
 model.body.position.y=bob;
 const texturedAt=new Map(moved.map(n=>[n,n.position.clone()]));
 // set(true) wears the textured body; set(false) restores the original rigid parts, joints and hit shapes.
 const set=on=>{for(const [n,p] of (on?texturedAt:originalAt))n.position.copy(p);for(const o of hidden)o.visible=!on;body.visible=on;model.hitShapes=on?HIT:null;model.body.updateWorldMatrix(true,true);};
 // Hit flash: tints the body's self-lighting red (f in 0..1) over its normal glow.
 const baseGlow=body.material.userData.baseGlow??0,mat=body.material;
 const flash=f=>{if(mat.emissiveMap){mat.emissive.setRGB(baseGlow+(1-baseGlow)*f,baseGlow*(1-f)+.1*f,baseGlow*(1-f)+.06*f);mat.emissiveIntensity=1+1.6*f;}};
 // The leg poses were authored for the original short legs: the same hip and knee bends fold this body's long legs into a
 // seated, boots-flat-forward tuck. Compressing them keeps the legs long. Call after PyroclastRig.update each frame.
 const limitLegs=()=>{for(const k of SIDES){const hip=P['hip'+k],knee=P['knee'+k],ankle=P['ankle'+k];hip.rotation.x*=.6;knee.rotation.x*=.5;ankle.rotation.x*=.7;}};
 model.textured={body,hidden,scale,set,flash,limitLegs};set(true);
 return model.textured;
}
