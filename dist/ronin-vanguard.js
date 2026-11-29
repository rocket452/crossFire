import * as THREE from './vendor/three.module.js';
import {RoninShogun} from './ronin-shogun.js?v=310';
import {neonRim} from './astra-ronin-cyber.js?v=472';
// VANGUARD / 07 as the Astra Ronin's default look: Ramon Linares' CC0 FORGE real-robot (rig and armour sections),
// rebuilt as an ultra-low-poly cyberpunk robot. The Star Fox build (source/forge-mecha/build_starfox.sh vanguard-07
// 500 40 6 .1) reduces it to about 1,650 flat facets once the rifle is dropped.
// How it rides the Ronin:
//  - The model is mirrored, so its old rifle hand becomes the Ronin's sword hand and its shield arm the Ronin's
//    shield arm, then scaled so its head joint sits at the Ronin's.
//  - While this look is selected, the Ronin's combat joints take the Vanguard's proportions: hip height, waist,
//    shoulders, head, every limb length and the ankle height. The procedural animation reads limb lengths live, so
//    its IK, gait, sword swings, dash and flight all drive the Vanguard frame.
//  - Each Vanguard section (rigidly bound to one bone upstream) is bound to its matching Ronin joint, with limb
//    pieces turned from the Vanguard's A-pose onto the Ronin's rest axes.
//  - The Ronin's energy sword stays in the hand (the rifle is dropped); the Ronin's own armour and shield hide.
//  - Wreck snapshots come from RoninShogun (the bones are Ronin joints), so defeat breaks up the Vanguard body.
export const VANGUARD_RONIN=Object.freeze({
 // Source palette colour (sRGB) -> cyberpunk colour and glow. Black chassis, gunmetal plates, an electric cyan chest,
 // magenta skirts and lower torso, an amber neon V-crest and trim, and cyan camera eyes.
 palette:[['b6b7b7','#1f2336',0],['918f8f','#3a4163',0],['535f7a','#14c8ff',.35],['3e434f','#141725',0],['8c2828','#ff1f7a',.2],
  ['2b2023','#2a1232',0],['303538','#0b0c14',0],['dabc50','#ffcf1a',.9],['3fa061','#3ff0ff',2.2],['b36cbc','#ff2bd6',1.2]],
 sensor:['#3ff0ff',2.2],visor:['#3ff0ff',2.6],crest:['#ffcf1a',1.4],
 drop:['rifleR'],
 rim:{strength:.32,power:3}
});
const V=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z);
// Vanguard bone (after mirroring) -> Ronin joint.
const JOINTS={pelvis:'hips',chest:'torso',head:'head',skirtL:'left-skirt',skirtR:'right-skirt'};
for(const [s,side] of [['L','left'],['R','right']])Object.assign(JOINTS,{['upper_arm'+s]:side+'-upper-arm',['forearm'+s]:side+'-lower-arm',['hand'+s]:side+'-hand',
 ['thigh'+s]:side+'-upper-leg',['shin'+s]:side+'-lower-leg',['foot'+s]:side+'-foot'});
// Limb pieces turn from the Vanguard's own axis (to its child joint) onto the Ronin's rest axis (to its child joint).
const LIMB={upper_arm:['forearm','lower-arm'],forearm:['hand','wrist'],thigh:['shin','lower-leg'],shin:['foot','ankle']};

function material(rim){
 const m=new THREE.MeshStandardMaterial({vertexColors:true,flatShading:true,metalness:.3,roughness:.5});
 const glow={value:1};m.userData.glow=glow;neonRim(m,rim);const rimCompile=m.onBeforeCompile;
 m.onBeforeCompile=shader=>{rimCompile(shader);shader.uniforms.uVanguardGlow=glow;
  shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nattribute float glow;varying float vGlow;').replace('#include <begin_vertex>','#include <begin_vertex>\nvGlow=glow;');
  shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nvarying float vGlow;uniform float uVanguardGlow;')
   .replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\n#ifdef USE_COLOR\ntotalEmissiveRadiance+=vColor.rgb*vGlow*uVanguardGlow;\n#endif');};
 m.customProgramCacheKey=()=>'ronin-vanguard';
 return m;
}

// Reads the Star Fox GLB: per-vertex bind positions, colours, materials and bones, plus the joint positions.
function readVanguard(gltf){
 gltf.scene.updateMatrixWorld(true);const joints={},triangles=[];
 gltf.scene.traverse(o=>{if(!o.isSkinnedMesh)return;const g=o.geometry,p=g.attributes.position,c=g.attributes.color,j=g.attributes.skinIndex,w=g.attributes.skinWeight,idx=g.index,sk=o.skeleton;
  sk.bones.forEach((b,i)=>{joints[b.name]??=V().setFromMatrixPosition(new THREE.Matrix4().copy(sk.boneInverses[i]).invert());});
  const sensor=/sensor|emitter/i.test(o.material.name||''),n=idx?idx.count:p.count,col=new THREE.Color();
  for(let t=0;t<n;t+=3){const ids=[0,1,2].map(k=>idx?idx.getX(t+k):t+k),v=ids[0];let k=0;for(let m=1;m<4;m++)if(w.getComponent(v,m)>w.getComponent(v,k))k=m;
   col.setRGB(c?c.getX(v):1,c?c.getY(v):1,c?c.getZ(v):1);
   triangles.push({bone:sk.bones[j.getComponent(v,k)].name,color:col.getHexString(THREE.SRGBColorSpace),sensor,points:ids.map(i=>V().fromBufferAttribute(p,i).applyMatrix4(o.bindMatrix))});}
 });
 return{joints,triangles};
}
const nearest=(hex,palette)=>{const c=new THREE.Color('#'+hex);let best=palette[0],d=Infinity;for(const e of palette){const q=new THREE.Color('#'+e[0]),dd=(q.r-c.r)**2+(q.g-c.g)**2+(q.b-c.b)**2;if(dd<d){d=dd;best=e;}}return best;};

export class RoninVanguard extends RoninShogun{
 static build(model,gltf,config=VANGUARD_RONIN){
  const {joints,triangles}=readVanguard(gltf),parts=model.parts,root=model.root,missing=Object.keys(JOINTS).filter(b=>!joints[b]||!parts[JOINTS[b]]);
  if(missing.length)throw Error('VANGUARD-07 rig is missing '+missing.join(', '));
  // Rest pose, then scale and mirror the Vanguard so its head joint lands on the Ronin's.
  const rest=()=>{for(const [p,b]of model.bind){p.position.copy(b.p);p.quaternion.copy(b.q);}root.updateWorldMatrix(true,true);};
  const local=node=>root.worldToLocal(node.getWorldPosition(V()));
  rest();const s=local(parts.head).y/joints.head.y,J={};for(const [k,v] of Object.entries(joints))J[k]=V(-v.x*s,v.y*s,v.z*s);
  // Ronin joints take the Vanguard proportions (absolute placements and limb lengths along their own axes).
  const original=new Map([...model.bind].map(([p,b])=>[p,b.p.clone()]));
  const place=(node,target)=>{node.position.copy(node.parent.worldToLocal(root.localToWorld(target.clone())));node.updateWorldMatrix(false,true);};
  const stretch=(node,length)=>{node.position.setLength(length);node.updateWorldMatrix(false,true);};
  place(model.frame,J.pelvis.clone().add(V(0,.05,0)));place(parts.hips,J.pelvis);place(parts.torso,J.chest);place(parts.head,J.head);
  for(const [S,side] of [['L','left'],['R','right']]){
   place(parts[side+'-upper-arm'],J['upper_arm'+S]);stretch(parts[side+'-lower-arm'],J['forearm'+S].distanceTo(J['upper_arm'+S]));stretch(parts[side+'-wrist'],J['hand'+S].distanceTo(J['forearm'+S]));
   place(parts[side+'-upper-leg'],J['thigh'+S]);stretch(parts[side+'-lower-leg'],J['shin'+S].distanceTo(J['thigh'+S]));stretch(parts[side+'-ankle'],J['foot'+S].distanceTo(J['shin'+S]));
   if(parts[side+'-skirt'])place(parts[side+'-skirt'],J['skirt'+S]);
  }
  const vanguard=new Map([...model.bind].map(([p])=>[p,p.position.clone()]));root.updateWorldMatrix(true,true);
  // Map every kept triangle into the Ronin's rest frame, bound to its Ronin joint.
  const turn={};for(const [bone,[child,roninChild]] of Object.entries(LIMB))for(const [S,side] of [['L','left'],['R','right']]){
   const from=J[child+S].clone().sub(J[bone+S]).normalize(),node=parts[JOINTS[bone+S]],to=local(parts[side+'-'+roninChild]).sub(local(node)).normalize();
   turn[bone+S]=new THREE.Quaternion().setFromUnitVectors(from,to);}
  for(const S of ['L','R'])turn['hand'+S]=turn['forearm'+S];
  const bones=[...new Set(Object.values(JOINTS))],slot=new Map(bones.map((b,i)=>[b,i])),pos=[],col=[],glow=[],skinIndex=[],skinWeight=[];
  for(const t of triangles){if(config.drop.includes(t.bone)||!JOINTS[t.bone])continue;
   const node=parts[JOINTS[t.bone]],anchor=local(node),origin=J[t.bone],q=turn[t.bone]||null,[target,g]=t.sensor?config.sensor:nearest(t.color,config.palette).slice(1),c=new THREE.Color(target);
   // Mirroring flips the winding, so the triangle is written back to front.
   for(const point of [t.points[0],t.points[2],t.points[1]]){const v=V(-point.x*s,point.y*s,point.z*s).sub(origin);if(q)v.applyQuaternion(q);v.add(anchor);
    pos.push(v.x,v.y,v.z);col.push(c.r,c.g,c.b);glow.push(g);skinIndex.push(slot.get(JOINTS[t.bone]),0,0,0);skinWeight.push(1,0,0,0);}
  }
  // The low-poly hull swallows the head's camera eyes and golden V antenna, so they come back as a few glowing facets
  // on the head joint: a cyan visor slit across the face and an amber V-crest on the brow.
  const head=new THREE.Box3();for(let i=0;i<pos.length;i+=3)if(skinIndex[i/3*4]===slot.get('head'))head.expandByPoint(V(pos[i],pos[i+1],pos[i+2]));
  const hs=head.getSize(V()),hc=head.getCenter(V()),add=(geometry,matrix,hex,g)=>{const c=new THREE.Color(hex),q=geometry.index?geometry.toNonIndexed():geometry;q.applyMatrix4(matrix);const a=q.attributes.position;
   for(let i=0;i<a.count;i++){pos.push(a.getX(i),a.getY(i),a.getZ(i));col.push(c.r,c.g,c.b);glow.push(g);skinIndex.push(slot.get('head'),0,0,0);skinWeight.push(1,0,0,0);}q.dispose();geometry.dispose();};
  const at=(x,y,z,rz=0,ry=0)=>new THREE.Matrix4().compose(V(x,y,z),new THREE.Quaternion().setFromEuler(new THREE.Euler(0,ry,rz)),V(1,1,1));
  add(new THREE.BoxGeometry(hs.x*.62,hs.y*.12,.08),at(hc.x,head.min.y+hs.y*.5,head.max.z+.03),config.visor[0],config.visor[1]);
  for(const side of [-1,1])add(new THREE.BoxGeometry(hs.x*.07,hs.y*.55,.08),at(hc.x+side*hs.x*.16,head.min.y+hs.y*.86,head.max.z-.02,-side*.62),config.crest[0],config.crest[1]);
  const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));geo.setAttribute('color',new THREE.Float32BufferAttribute(col,3));
  geo.setAttribute('glow',new THREE.Float32BufferAttribute(glow,1));geo.setAttribute('skinIndex',new THREE.Uint16BufferAttribute(skinIndex,4));geo.setAttribute('skinWeight',new THREE.Float32BufferAttribute(skinWeight,4));geo.computeVertexNormals();
  // RoninShogun binds a skinned mesh whose bones are named after Ronin joints (the joints must be at rest now).
  const named=bones.map(b=>{const bone=new THREE.Bone();bone.name=b;return bone;}),source=new THREE.SkinnedMesh(geo,new THREE.MeshBasicMaterial());source.name='VANGUARD-07';
  source.bind(new THREE.Skeleton(named,named.map(()=>new THREE.Matrix4())),new THREE.Matrix4());
  const scene=new THREE.Group();scene.add(source);
  const look=new RoninVanguard(model,{scene},{original,vanguard,ankle:J.footR.y,scale:s,config});
  for(const [p,v] of original)model.bind.get(p).p.copy(v);rest();
  return look;
 }
 constructor(model,asset,{original,vanguard,ankle,scale,config}){
  super(model,asset);
  Object.assign(this,{proportions:{original,vanguard},ankle,scale,mode:'original'});
  this.material=material(config.rim);for(const m of this.meshes){m.material=this.material;m.name='VANGUARD-07 Ronin';}
  // Hidden with this look: the Ronin's own armour and shield. Kept: the sword (it stays the weapon) and effects.
  const sword=new Set(),shield=new Set();model.sword.traverse(o=>sword.add(o));model.parts.shield?.traverse(o=>shield.add(o));
  this.original=[];model.frame.traverse(o=>{if(!o.isMesh||sword.has(o))return;const m=[].concat(o.material)[0];if(!shield.has(o)&&(m?.blending===THREE.AdditiveBlending||m?.transparent))return;this.original.push({mesh:o,visible:o.visible});});
 }
 select(value){
  this.mode=value==='vanguard'?'vanguard':'original';this.enabled=this.mode==='vanguard';
  const set=this.enabled?this.proportions.vanguard:this.proportions.original;for(const [p,v] of set)this.model.bind.get(p).p.copy(v);
  this.model.ankleHeight=this.enabled?this.ankle:.37;
  for(const [p,b] of this.model.bind){p.position.copy(b.p);}if(this.model.syncLooks)this.model.syncLooks();else this.sync();
 }
 sync(){for(const o of this.original)o.mesh.visible=this.enabled?false:o.visible;for(const m of this.meshes)m.visible=this.enabled;}
 setGlow(k){this.material.userData.glow.value=k;}
 diagnostics(){return{...super.diagnostics(),selected:this.mode,model:'VANGUARD-07',scale:+this.scale.toFixed(3)};}
}
