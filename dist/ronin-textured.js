import * as THREE from './vendor/three.module.js';
import {RoninShogun} from './ronin-shogun.js?v=r352x';
import {readTexturedBody,placeJoint,stretchJoint,bindTexturedBody,texturedMaterial} from './textured-body.js?v=r352x';
import {applyRoninWalkerPalette} from './ronin-walker-palette.js?v=r352x';
// Textured Astra Ronin (private asset, city-assets/licensed-characters/ronin-model.glb): a single textured mesh skinned
// to the Ronin's own combat joints (source/build_textured_procedural.py --config ronin).
//  - While this look is selected the joints take the mesh's proportions (hips, waist, neck, head, shoulders, hips,
//    every limb length and the ankle height); the procedural animation reads limb lengths live, so its gait, IK,
//    sword swings, dash and flight drive the new body.
//  - The mesh is bound with the arms swung out to its T-pose and the legs to its stance, then the limbs return to rest.
//  - The Ronin's energy sword stays in the hand and the hard-light ward still rises on guard; the procedural armour
//    and shield plates hide. Its paint is recoloured to the SIEGE WALKER's gunmetal and orange (ronin-walker-palette.js).
//  - Wreck snapshots come from RoninShogun (the bones are Ronin joints), so defeat breaks up the textured body.
const V=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z);
const SIDES=['left','right'];

export class RoninTextured{
 static build(model,gltf){
  const {mesh,joints}=readTexturedBody(gltf),parts=model.parts,root=model.root;
  const need=['hips','torso','neck','head',...SIDES.flatMap(s=>['upper-arm','lower-arm','hand','upper-leg','lower-leg','foot','toe'].map(j=>s+'-'+j))];
  const missing=need.filter(j=>!joints[j]||!parts[j]);if(missing.length)throw Error('Textured Ronin is missing '+missing.join(', '));
  const rest=()=>{for(const [p,b] of model.bind){p.position.copy(b.p);p.quaternion.copy(b.q);}root.updateWorldMatrix(true,true);};
  rest();
  // Scaled so the head joint sits where the Ronin's does.
  const scale=root.worldToLocal(parts.head.getWorldPosition(V())).y/joints.head.y,J={};for(const [k,v] of Object.entries(joints))J[k]=v.clone().multiplyScalar(scale);
  const original=new Map([...model.bind].map(([p,b])=>[p,b.p.clone()]));
  placeJoint(root,model.frame,J.hips.clone().add(V(0,.05,0)));placeJoint(root,parts.hips,J.hips);placeJoint(root,parts.torso,J.torso);placeJoint(root,parts.neck,J.neck);placeJoint(root,parts.head,J.head);
  for(const s of SIDES){
   placeJoint(root,parts[s+'-upper-arm'],J[s+'-upper-arm']);stretchJoint(parts[s+'-lower-arm'],J[s+'-lower-arm'].distanceTo(J[s+'-upper-arm']));stretchJoint(parts[s+'-wrist'],J[s+'-hand'].distanceTo(J[s+'-lower-arm']));
   placeJoint(root,parts[s+'-upper-leg'],J[s+'-upper-leg']);stretchJoint(parts[s+'-lower-leg'],J[s+'-lower-leg'].distanceTo(J[s+'-upper-leg']));stretchJoint(parts[s+'-ankle'],J[s+'-foot'].distanceTo(J[s+'-lower-leg']));
   // The toe keeps its rest height above the sole and reaches the mesh's toe.
   const ankle=root.worldToLocal(parts[s+'-ankle'].getWorldPosition(V()));placeJoint(root,parts[s+'-toe'],V(ankle.x,J[s+'-toe'].y,J[s+'-toe'].z));
  }
  const textured=new Map([...model.bind].map(([p])=>[p,p.position.clone()]));
  // The blade's grip sits in the middle of this mesh's fist (the original offset floats beside it).
  if(model.bind.has(model.sword))textured.set(model.sword,V(0,-.09*scale,-.025*scale));
  for(const [p,v] of textured)model.bind.get(p).p.copy(v);rest();
  const swing=SIDES.flatMap(s=>[[s+'-upper-arm',s+'-lower-arm',s+'-upper-arm',s+'-lower-arm'],[s+'-lower-arm',s+'-wrist',s+'-lower-arm',s+'-hand'],
   [s+'-upper-leg',s+'-lower-leg',s+'-upper-leg',s+'-lower-leg'],[s+'-lower-leg',s+'-ankle',s+'-lower-leg',s+'-foot']]);
  const body=bindTexturedBody({root,parts,mesh,points:J,scale,swing,material:applyRoninWalkerPalette(texturedMaterial(mesh.material))});body.name='Astra Ronin textured body';body.visible=false;
  const look=new RoninTextured(model,body,{original,textured,ankle:J['right-foot'].y,scale});
  for(const [p,v] of original)model.bind.get(p).p.copy(v);rest();
  return look;
 }
 constructor(model,body,{original,textured,ankle,scale}){
  this.model=model;this.meshes=[body];this.body=body;this.enabled=false;Object.assign(this,{proportions:{original,textured},ankle,scale,mode:'original'});
  const sword=new Set();model.sword.traverse(o=>sword.add(o));
  // Hide the procedural armour and shield plates; keep the sword, the hard-light ward and additive effects.
  this.original=[];model.frame.traverse(o=>{if(!o.isMesh||o===body||sword.has(o)||o===model.holoFace)return;const m=[].concat(o.material)[0];if(m?.blending===THREE.AdditiveBlending||m?.transparent)return;this.original.push({mesh:o,visible:o.visible});});
 }
 // Picks the look; leaving it restores the original proportions (another look may then apply its own).
 select(value){const was=this.enabled;this.mode=value==='textured'?'textured':'original';this.enabled=this.mode==='textured';
  if(this.enabled)this.apply();else if(was){for(const [p,v] of this.proportions.original)this.model.bind.get(p).p.copy(v);this.model.ankleHeight=.37;for(const [p,b] of this.model.bind)p.position.copy(b.p);this.model.syncLooks();}}
 apply(){for(const [p,v] of this.proportions.textured)this.model.bind.get(p).p.copy(v);this.model.ankleHeight=this.ankle;this.model.setTheme?.(null);
  for(const [p,b] of this.model.bind)p.position.copy(b.p);this.model.syncLooks();}
 // The textured arms are longer than the procedural ones the animation was authored for, so the same joint angles would hold
 // the sword farther from the body. Each frame, after the pose is applied, find where the original proportions would put
 // each hand (and the sword's grip) relative to the torso, then bend the textured arm to reach that spot with the same hand
 // orientation and elbow side. The sword and shield sit where the original animation placed them, in every move.
 retargetArms(){
  const model=this.model,root=model.root,P=model.parts,orig=this.proportions.original,sc=root.scale.y,torso=P.torso,sword=model.sword;
  const Q=THREE.Quaternion,clamp=THREE.MathUtils.clamp;root.updateWorldMatrix(true,true);
  const turn=(node,from,to)=>{const dq=new Q().setFromUnitVectors(from,to),wq=node.getWorldQuaternion(new Q()),pq=node.parent.getWorldQuaternion(new Q());node.quaternion.copy(pq.invert().multiply(dq).multiply(wq));node.updateWorldMatrix(false,true);};
  for(const side of SIDES){
   const U=P[side+'-upper-arm'],L=P[side+'-lower-arm'],W=P[side+'-wrist'],H=P[side+'-hand'],holds=sword.parent===H;
   const keep=[U.position.clone(),L.position.clone(),W.position.clone(),sword.position.clone()];
   // 1. Forward kinematics with the original arm lengths (the same joint angles).
   U.position.copy(orig.get(U));L.position.copy(orig.get(L));W.position.copy(orig.get(W));if(holds)sword.position.copy(orig.get(sword));
   U.updateWorldMatrix(true,true);
   const Qo=H.getWorldQuaternion(new Q()),handO=(holds?sword:H).getWorldPosition(V()),elbowO=L.getWorldPosition(V());
   const target=torso.localToWorld(torso.worldToLocal(handO.clone())),pole=torso.localToWorld(torso.worldToLocal(elbowO.clone()));
   U.position.copy(keep[0]);L.position.copy(keep[1]);W.position.copy(keep[2]);sword.position.copy(keep[3]);U.updateWorldMatrix(true,true);
   // The hand node sits a fixed grip offset back from the sword's origin.
   if(holds)target.sub(keep[3].clone().multiplyScalar(sc).applyQuaternion(Qo));
   // 2. Two-bone solve with the textured lengths.
   const S=U.getWorldPosition(V()),l1=keep[1].length()*sc,l2=keep[2].length()*sc,delta=target.clone().sub(S),d=clamp(delta.length(),Math.abs(l1-l2)+.02,l1+l2-.02),dir=delta.normalize();
   const pv=pole.sub(S);pv.addScaledVector(dir,-pv.dot(dir));if(pv.lengthSq()<1e-6)pv.copy(L.getWorldPosition(V()).sub(S)).addScaledVector(dir,-1);if(pv.lengthSq()<1e-9)continue;pv.normalize();
   const along=(l1*l1-l2*l2+d*d)/(2*d),h=Math.sqrt(Math.max(0,l1*l1-along*along)),elbow=S.clone().addScaledVector(dir,along).addScaledVector(pv,h),reach=S.clone().addScaledVector(dir,d);
   turn(U,L.getWorldPosition(V()).sub(S).normalize(),elbow.clone().sub(S).normalize());
   turn(L,W.getWorldPosition(V()).sub(L.getWorldPosition(V())).normalize(),reach.clone().sub(elbow).normalize());
   // 3. The hand keeps the orientation it has in the original animation, so the blade points where it did.
   W.quaternion.copy(L.getWorldQuaternion(new Q()).invert().multiply(Qo.clone().multiply(H.quaternion.clone().invert())));W.updateWorldMatrix(false,true);
  }
 }
 sync(){for(const o of this.original)o.mesh.visible=this.enabled?false:o.visible;this.body.visible=this.enabled;}
 setGlow(k){const m=this.body.material;if(m.emissiveMap)m.emissive.setScalar(m.userData.baseGlow*k);}
 diagnostics(){return{selected:this.mode,available:true,model:'textured',meshes:1,triangles:this.body.geometry.index.count/3,scale:+this.scale.toFixed(3)};}
}
// Defeat breaks the deformed body into wreck parts the same way as the other skinned looks.
RoninTextured.prototype.wreck=RoninShogun.prototype.wreck;
