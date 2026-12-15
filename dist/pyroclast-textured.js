import * as THREE from './vendor/three.module.js';
import {readTexturedBody,placeJoint,stretchJoint,bindTexturedBody,texturedMaterial} from './textured-body.js?v=r355x';
// Textured Pyroclast (private asset, city-assets/licensed-characters/pyroclast-model.glb): a single textured mesh
// skinned to the rig joints of pyroclast-model.js (source/build_pyroclast_glb.mjs / build_textured_procedural.py).
// The joints take the mesh's proportions (it is scaled to the boss's height), the mesh is bound with its arms and legs
// swung to its T-pose, and PyroclastRig then drives it cleanly. The rigid parts, cloth and crown flames hide
// (the mesh has its own coat and flame hair); the drifting flame flecks stay.
const V=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z);
// Only trim the uppermost flame wisps above the helmet brow (head.y=1.31 -> brow at ~1.59) so the mask/eyes are untouched.
export const HAIR_SCALE=.92,HAIR_LINE=.28;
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
 const selective=!!mesh.material?.emissiveMap;
 const mat=texturedMaterial(mesh.material,{glow:selective?1.15:.35});
 const body=bindTexturedBody({root,parts:P,mesh,points:J,scale,swing,material:mat});body.name='Pyroclast textured body';
 model.body.position.y=bob;
 const texturedAt=new Map(moved.map(n=>[n,n.position.clone()]));
 // set(true) wears the textured body; set(false) restores the original rigid parts, joints and hit shapes.
 const set=on=>{for(const [n,p] of (on?texturedAt:originalAt))n.position.copy(p);for(const o of hidden)o.visible=!on;body.visible=on;model.hitShapes=on?HIT:null;model.body.updateWorldMatrix(true,true);};
 const baseGlow=mat.userData.baseGlow??0;
 let currentHeat=1,lastFlash=0;
 const syncEmissive=()=>{
  const h=THREE.MathUtils.clamp(currentHeat,.25,1.5);
  const f=lastFlash;
  if(selective){
   mat.emissive.setRGB(1,1-f*.65,1-f*.82);
   mat.emissiveIntensity=baseGlow*(.25+.75*h)+1.6*f;
  }else if(mat.emissiveMap){
   const g=baseGlow*(.35+.65*h);
   mat.emissive.setRGB(g+(1-g)*f,g*(1-f)+.1*f,g*(1-f)+.06*f);
   mat.emissiveIntensity=1+1.6*f;
  }
 };
 const flash=f=>{lastFlash=f;syncEmissive();};
 const updateHeat=h=>{currentHeat=h;syncEmissive();};
 // Adapt PyroclastRig joint angles for the textured body's human proportions & T-pose hand orientation:
 // - compress leg bends so long legs stay athletic instead of folding flat
 // - clamp extreme elbow flexion so armored bracers don't clip into biceps/chest
 // - flare raised arms slightly outward so hands clear the flame crown
 // - remap wrist pitch (hand.x) into palm extension (hand.z) because T-pose palms face inward
 const limitLegs=()=>{
  for(const k of SIDES){
   const sd=k==='L'?1:-1;
   const hip=P['hip'+k],knee=P['knee'+k],ankle=P['ankle'+k];
   const sh=P['shoulder'+k],el=P['elbow'+k],hd=P['hand'+k];
   hip.rotation.x=THREE.MathUtils.clamp(hip.rotation.x*.56,-.28,.42);
   knee.rotation.x=THREE.MathUtils.clamp(knee.rotation.x*.52,-.08,.68);
   ankle.rotation.x=THREE.MathUtils.clamp(ankle.rotation.x*.7,-.15,.65);
   if(el.rotation.x<-1.55)el.rotation.x=-1.55;
   if(sh.rotation.x<-1.8&&Math.abs(sh.rotation.z)<.3)sh.rotation.z=sd*.3;
   const hx=hd.rotation.x;
   hd.rotation.z+=sd*(-hx)*.36;
   hd.rotation.x=hx*.24;
  }
 };
 model.textured={body,hidden,scale,set,flash,updateHeat,limitLegs};set(true);syncEmissive();
 return model.textured;
}
