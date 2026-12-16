import * as THREE from './vendor/three.module.js';
import {RoninShogun} from './ronin-shogun.js?v=r376x';
import {neonRim,CYBER_TIME} from './astra-ronin-cyber.js?v=r376x';
import {designAstra,katanaGeometry,ASTRA_DESIGN} from './ronin-astra-design.js?v=r376x';
// VANGUARD / 07 as the Astra Ronin's default look: Ramon Linares' CC0 FORGE real-robot (rig and armour sections),
// rebuilt as an ultra-low-poly robot. The Star Fox build (source/forge-mecha/build_starfox.sh vanguard-07
// 500 40 6 .1) reduces it to about 1,650 flat facets once the rifle is dropped.
// How it rides the Ronin:
//  - The model is mirrored, so its old rifle hand becomes the Ronin's sword hand and its shield arm the Ronin's
//    off hand, then scaled so its head joint sits at the Ronin's.
//  - While this look is selected, the Ronin's combat joints take the Vanguard's proportions: hip height, waist,
//    shoulders, head, every limb length and the ankle height. The procedural animation reads limb lengths live, so
//    its IK, gait, sword swings, dash and flight all drive the Vanguard frame.
//  - Each Vanguard section (rigidly bound to one bone upstream) is bound to its matching Ronin joint, with limb
//    pieces turned from the Vanguard's A-pose onto the Ronin's rest axes.
//  - The Ronin's energy sword stays in the hand (the rifle is dropped); the Ronin's own armour and shield hide.
//  - Wreck snapshots come from RoninShogun (the bones are Ronin joints), so defeat breaks up the Vanguard body.
// The finish follows the Astra Ronin redesign concept ("a modern samurai of the stars"): white and silver armour
// with crimson panels, gold trim and a charcoal undersuit; a dark helmet with a gold V-visor and a tall gold
// V-crest; a crimson high collar; a tattered crimson cape with a gold crest; and a gold energy katana. The
// Vanguard's shield is cut away (the off arm takes a mirror of the sword arm's forearm), its backpack folds flat
// under the cape, and a guard raises a gold hard-light ward instead.
export const VANGUARD_RONIN=Object.freeze({
 // Paint (sRGB colour, glow). Regions are painted by joint, height and facing; see paint() below.
 colors:{white:['#dde1e9',0],silver:['#9aa1b0',0],crimson:['#b3112d',.05],gold:['#f59a12',.95],charcoal:['#23252d',0],gunmetal:['#454a57',0]},
 visor:['#ffb52a',2.4],crest:['#f7a516',1.15],
 drop:['rifleR'],
 // Off-arm triangles farther than this from the forearm bone (rest frame) are the Vanguard's shield.
 shieldReach:.75,mirror:{'left-lower-arm':'right-lower-arm'},
 // The backpack (torso triangles behind backPlane) is pressed flat against the back so the cape drapes over it.
 backPlane:-.8,backSquash:.3,
 cape:{width:3.1,flare:.45,length:7.4,top:.3,clear:.95,slope:.6,color:'#a50f2b',inner:'#7a0c22',hem:'#f0b9c2',emblem:'#ffa91f'},
 // ASTRA MK-II's cape: clean and angular. `folds` deliberate zig-zag folds (the mesh has two columns per fold so the
 // flat shading shows them), a split hem (hemNotch higher in the middle than at the pointed corners), a thin gold
 // outline and the V-crest emblem with a diamond jewel. It hangs from the crimson mantle.
 astraCape:{style:'clean',width:3.05,flare:.32,length:6.5,top:.22,clear:.34,slope:.42,color:'#a50f2b',inner:'#650a1d',hem:'#f2a019',emblem:'#ffa91f',folds:4,foldDepth:.2,hemBase:.98,hemNotch:.15},
 rim:{strength:.3,power:3,a:'#8aa2ff',b:'#ffb347'},
 // Colour theme for the blade, trim, ward and effects while this look is selected (see RONIN_NEON for the original).
 theme:{plasma:['#fff3d8','#ffa514'],energy:['#fff0c4','#ffb01f'],neon:['#ffe1a0','#ffae1a'],sheath:['#fff4d2','#ff9408'],
  holo:['#ff9612','#ffd65a','#ffd88a'],ribbon:[1,.52,.06],underglow:['#d0102e','#ffb52a'],jets:['#ff5a14','#ffad38','#fff4d8'],impact:'#ffe08a',streak:'#ffd27a',
  waves:{core:'#fff6e2',glow:'#ff9f16',rim:'#ff2a46',trailCore:'#ffe2a8',trailGlow:'#c2420a',lane:'#ffb43c'}}
});
// ASTRA MK-II keeps the gold theme with a restrained swing trail, so the katana's silhouette stays readable.
const ASTRA_THEME=Object.freeze({...VANGUARD_RONIN.theme,ribbonOpacity:.38});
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

// Tattered crimson cape hung from the shoulders. Shaped in the vertex shader from its UVs: it drapes down the back
// over the folded pack, ripples, swings with turns and streams out behind as the body moves fast (it shares the
// scarf uniforms the animation drives). The hem is torn into teeth and splits; the outside carries a gold crest.
function capeMaterial(scarf,c){
 const clean=c.style==='clean';
 const m=new THREE.MeshStandardMaterial({color:c.color,roughness:.75,metalness:.05,side:THREE.DoubleSide,flatShading:true});
 const u={uTime:CYBER_TIME,uStream:scarf.uStream,uSway:scarf.uSway,uCape:{value:new THREE.Vector4(c.width,c.length,c.flare,c.slope)},uClear:{value:new THREE.Vector2(c.clear,c.top)},
  uDown:{value:V(0,-1,0)},uInner:{value:new THREE.Color(c.inner)},uHem:{value:new THREE.Color(c.hem)},uEmblem:{value:new THREE.Color(c.emblem)},uGlow:{value:1}};
 m.userData.cape=u;
 m.onBeforeCompile=shader=>{Object.assign(shader.uniforms,u);
  shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nuniform float uTime;uniform float uStream;uniform vec2 uSway;uniform vec4 uCape;uniform vec2 uClear;uniform vec3 uDown;varying vec2 vCape;varying vec2 vMetric;')
   .replace('#include <begin_vertex>',`float cu=uv.x,cv=1.-uv.y,side=cu*2.-1.,W=uCape.x*(1.+uCape.z*cv),L=uCape.y;vCape=vec2(cu,cv);vMetric=vec2(side*W*.5,cv*L);
// Hanging: out over the pack, then down and slightly back; the top corners wrap forward over the shoulders. Lower
// down it falls toward gravity (uDown, in this mesh's frame) but never forward through the back.
float bulge=uClear.x*sin(min(cv/.22,1.)*1.5708),fold=${clean?`${c.foldDepth}*(abs(fract(cu*${c.folds}.)-.5)*2.-.5)*(.35+cv)`:'.09*sin(cu*19.)*(.25+cv)'};
vec3 fall=normalize(mix(vec3(0.,-1.,0.),normalize(vec3(uDown.xy,min(uDown.z,0.))),smoothstep(0.,.45,cv))),back=normalize(cross(vec3(1.,0.,0.),fall));
vec3 hang=vec3(side*W*.5+uSway.x*cv*cv*1.4,0.,0.)+fall*L*cv+back*(bulge+uCape.w*cv*cv-fold-uSway.y*cv*cv-uClear.y*side*side*(1.-min(cv*5.,1.)));
// Streaming: swept back behind the shoulders and lifted.
vec3 stream=vec3(side*W*.5*(1.+.15*cv)+uSway.x*cv*cv*2.2,-L*cv*.22-cv*cv*.9,-bulge-L*cv*.95+fold*.5);
float flap=sin(uTime*(2.6+uStream*3.)-cv*6.5+cu*3.1)*cv*(.12+.5*uStream),flap2=sin(uTime*1.7-cv*4.+cu*7.)*cv*(.06+.2*uStream);
vec3 transformed=mix(hang,stream,uStream)+vec3(flap2*.5,flap*.35*uStream,flap+flap2);`);
  shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nuniform vec4 uCape;uniform vec3 uInner;uniform vec3 uHem;uniform vec3 uEmblem;uniform float uGlow;varying vec2 vCape;varying vec2 vMetric;\nfloat capeSeg(vec2 p,vec2 a,vec2 b){vec2 pa=p-a,ba=b-a;return length(pa-ba*clamp(dot(pa,ba)/dot(ba,ba),0.,1.));}')
   .replace('#include <clipping_planes_fragment>',clean?`float rag=${c.hemBase}-${c.hemNotch}*(1.-abs(vCape.x*2.-1.));
if(vCape.y>rag)discard;
#include <clipping_planes_fragment>`:`float teeth=abs(fract(vCape.x*9.+.5)-.5)*2.,rag=.9-.09*teeth-.04*sin(vCape.x*31.+1.3);
rag-=.2*smoothstep(.045,0.,abs(vCape.x-.31))+.26*smoothstep(.04,0.,abs(vCape.x-.68))+.12*smoothstep(.03,0.,abs(vCape.x-.5));
if(vCape.y>rag)discard;
if(vCape.y>.6&&fract(sin(dot(floor(vCape*vec2(7.,22.)),vec2(12.9,78.2)))*43758.5)>.93)discard;
#include <clipping_planes_fragment>`)
   .replace('#include <color_fragment>',clean?`#include <color_fragment>
bool capeOut=!gl_FrontFacing;
// Gold outline along the hem and both sides (below the shoulders), on both faces.
float edge=min(rag-vCape.y,min(vCape.x,1.-vCape.x)*.7),trim=vCape.y>.06?1.-smoothstep(.011,.019,edge):0.;
diffuseColor.rgb=capeOut?diffuseColor.rgb:uInner;
// Emblem: the helmet's V-crest with a diamond jewel under it.
vec2 e=vMetric-vec2(0.,uCape.y*.17);float crest=min(capeSeg(e,vec2(-.72,-.52),vec2(0.,.3)),capeSeg(e,vec2(.72,-.52),vec2(0.,.3)));
vec2 d=abs(e-vec2(0.,.68));crest=min(crest,max(d.x*1.35+d.y-.17,0.));
float emblem=capeOut?1.-smoothstep(.075,.105,crest):0.;diffuseColor.rgb=mix(mix(diffuseColor.rgb,uEmblem,emblem),uHem,trim);`:`#include <color_fragment>
bool capeOut=!gl_FrontFacing;float hem=smoothstep(.62,.9,vCape.y/max(rag,.01)),trim=0.;
diffuseColor.rgb=capeOut?mix(diffuseColor.rgb*(.72+.28*smoothstep(0.,.3,vCape.y)),uHem,pow(hem,3.)*.35):mix(uInner,uHem*.4,hem*.4);
vec2 e=vMetric-vec2(0.,uCape.y*.2);float crest=min(min(capeSeg(e,vec2(-.62,-.48),vec2(0.,.18)),capeSeg(e,vec2(.62,-.48),vec2(0.,.18))),capeSeg(e,vec2(0.,.18),vec2(0.,.78)));
crest=min(crest,min(capeSeg(e,vec2(-.3,.42),vec2(0.,.62)),capeSeg(e,vec2(.3,.42),vec2(0.,.62))));
float emblem=capeOut?1.-smoothstep(.06,.09,crest):0.;diffuseColor.rgb=mix(diffuseColor.rgb,uEmblem,emblem);`)
   .replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\ntotalEmissiveRadiance+=uEmblem*emblem*.9*uGlow+uHem*trim*.45*uGlow+diffuseColor.rgb*.3*(1.-emblem-trim);');};
 m.customProgramCacheKey=()=>'ronin-astra-cape-'+(clean?'clean':'tattered');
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
const segmentDistance=(p,a,b)=>{const ab=b.clone().sub(a),t=THREE.MathUtils.clamp(p.clone().sub(a).dot(ab)/ab.lengthSq(),0,1);return p.distanceTo(a.clone().addScaledVector(ab,t));};

// Concept paint for one triangle: its Ronin joint, rest-frame centroid and facing, and the rest-frame joints R.
function paint(joint,c,n,source,R,C){
 const side=Math.sign(c.x)||1,out=n.x*side,along=(a,b)=>THREE.MathUtils.clamp((R[a].y-c.y)/(R[a].y-R[b].y),0,1),radial=id=>Math.hypot(c.x-R[id].x,c.z-R[id].z);
 const S=joint.replace(/^(left|right)-/,''),L=joint.startsWith('left')?'left-':'right-';
 if(joint==='head')return C.gunmetal;
 if(joint==='torso'){
  if(c.z<-.7)return n.y>.5?C.crimson:C.charcoal;                       // back, under the cape (crimson shoulder line)
  if(c.y>R.head.y-.2)return C.crimson;                                 // high collar
  if(c.y>R.torso.y+1.25)return Math.abs(n.x)>.8?C.silver:C.white;      // chest plates
  if(c.y>R.torso.y+.7)return n.z>.2?C.crimson:C.charcoal;              // crimson waist band
  return n.z>.75&&Math.abs(c.x)<.45?C.gunmetal:C.charcoal;             // abdomen
 }
 if(joint==='hips')return c.y>R.hips.y+.95?C.crimson:c.z>.55&&n.z>.3?C.white:C.charcoal;
 if(S==='skirt')return source==='8c2828'?C.crimson:n.y<-.5?C.charcoal:out>.6||n.z>.4?C.white:C.silver;
 if(S==='upper-arm'){const top=c.y>R[joint].y-.5||radial(joint)>.6;return top?(n.y<-.35?C.crimson:C.white):C.charcoal;}
 if(S==='lower-arm'){const t=along(joint,L+'wrist');return radial(joint)>.3&&n.y>-.6?(t>.62?C.crimson:out<-.4?C.silver:C.white):C.charcoal;}
 if(S==='hand')return source==='3e434f'&&n.z>.4?C.gunmetal:C.charcoal;
 if(S==='upper-leg'){const t=along(joint,L+'lower-leg');return t<.12?C.charcoal:n.z>.15||out>.55?C.white:C.charcoal;}
 if(S==='lower-leg'){const t=along(joint,L+'ankle');if(n.z<-.35)return C.charcoal;if(n.z>.1)return t<.24||t>.8?C.crimson:C.white;return out>.5?C.white:C.silver;}
 if(S==='foot')return n.y<-.6?C.charcoal:source==='b6b7b7'&&n.y>.2?C.white:C.crimson;
 return C.silver;
}

const nearestOf=(origin,dir,tris)=>{const ray=new THREE.Ray(origin,dir.clone().normalize()),hit=V();let best=null,d=Infinity;
 for(const t of tris){if(ray.intersectTriangle(t.p[0],t.p[1],t.p[2],false,hit)){const k=hit.distanceTo(origin);if(k<d){d=k;best=hit.clone();}}}return best;};
// A tapered blade (base width -> tip width) from a to b, flat across `normal`.
function blade(a,b,w0,w1,thick,normal){
 const dir=b.clone().sub(a),len=dir.length();dir.normalize();const across=V().crossVectors(dir,normal).normalize(),depth=V().crossVectors(across,dir).normalize().multiplyScalar(thick/2);
 const q=[a.clone().addScaledVector(across,-w0/2),a.clone().addScaledVector(across,w0/2),b.clone().addScaledVector(across,w1/2),b.clone().addScaledVector(across,-w1/2)];
 const p=[...q.map(v=>v.clone().add(depth)),...q.map(v=>v.clone().sub(depth))],F=[[0,1,2],[0,2,3],[4,6,5],[4,7,6],[0,4,5],[0,5,1],[1,5,6],[1,6,2],[2,6,7],[2,7,3],[3,7,4],[3,4,0]];
 const pos=[];for(const f of F)for(const i of f)pos.push(p[i].x,p[i].y,p[i].z);const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));return g;
}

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
  const R={};for(const id of Object.keys(parts))R[id]=local(parts[id]);
  // Map every kept triangle into the Ronin's rest frame, bound to its Ronin joint.
  const turn={};for(const [bone,[child,roninChild]] of Object.entries(LIMB))for(const [S,side] of [['L','left'],['R','right']]){
   const from=J[child+S].clone().sub(J[bone+S]).normalize(),node=parts[JOINTS[bone+S]],to=R[side+'-'+roninChild].clone().sub(R[node.name]).normalize();
   turn[bone+S]=new THREE.Quaternion().setFromUnitVectors(from,to);}
  for(const S of ['L','R'])turn['hand'+S]=turn['forearm'+S];
  let tris=[];
  for(const t of triangles){if(config.drop.includes(t.bone)||!JOINTS[t.bone])continue;
   const joint=JOINTS[t.bone],anchor=R[joint],origin=J[t.bone],q=turn[t.bone]||null;
   // Mirroring flips the winding, so the triangle is written back to front.
   const p=[t.points[0],t.points[2],t.points[1]].map(point=>{const v=V(-point.x*s,point.y*s,point.z*s).sub(origin);if(q)v.applyQuaternion(q);return v.add(anchor);});
   tris.push({joint,p,source:t.color,sensor:t.sensor});
  }
  // The Vanguard's shield goes; the off forearm becomes a mirror of the sword forearm.
  tris=tris.filter(t=>t.joint!=='left-lower-arm'||segmentDistance(t.p[0].clone().add(t.p[1]).add(t.p[2]).divideScalar(3),R['left-lower-arm'],R['left-wrist'])<config.shieldReach);
  for(const [to,from] of Object.entries(config.mirror||{})){tris=tris.filter(t=>t.joint!==to);
   for(const t of tris.filter(t=>t.joint===from))tris.push({...t,joint:to,p:[t.p[0],t.p[2],t.p[1]].map(v=>V(-v.x,v.y,v.z))});}
  // The backpack folds flat against the back (and below the collar) so the cape hangs over it.
  for(const t of tris)if(t.joint==='torso')for(const v of t.p)if(v.z<config.backPlane){v.z=config.backPlane+(v.z-config.backPlane)*config.backSquash;if(v.y>R.head.y)v.y=R.head.y+(v.y-R.head.y)*config.backSquash;}
  const C=config.colors,e1=V(),e2=V(),normal=V(),centroid=V();
  for(const t of tris){normal.crossVectors(e1.subVectors(t.p[1],t.p[0]),e2.subVectors(t.p[2],t.p[0])).normalize();centroid.copy(t.p[0]).add(t.p[1]).add(t.p[2]).divideScalar(3);
   [t.hex,t.glow]=paint(t.joint,centroid,normal,t.source,R,C);}
  // Additions, bound to their joints: helmet visor and V-crest, collar, chest trim, shoulder fins and gold lines.
  const extra=[],surface=(joint,origin,dir)=>nearestOf(origin,dir,tris.filter(t=>t.joint===joint));
  const add=(joint,geometry,[hex,glow])=>{extra.push({joint,geometry,hex,glow});};
  const box=(joint,at,size,color,rot=[0,0,0])=>{const g=new THREE.BoxGeometry(...size);g.applyMatrix4(new THREE.Matrix4().compose(at,new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)),V(1,1,1)));add(joint,g,color);};
  const line=(joint,points,width,color,facing)=>{for(let i=1;i<points.length;i++){const a=points[i-1],b=points[i];if(a&&b)add(joint,blade(a,b,width,width,.08,facing),color);}};
  const head=new THREE.Box3();for(const t of tris)if(t.joint==='head')for(const v of t.p)head.expandByPoint(v);
  const hs=head.getSize(V()),hc=head.getCenter(V()),face=surface('head',V(0,hc.y,head.max.z+2),V(0,0,-1))?.z??head.max.z;
  // Gold V-visor: a chevron of two slanted bars across the dark face.
  for(const sx of [-1,1])add('head',blade(V(sx*.03,hc.y-.02,face+.04),V(sx*hs.x*.3,hc.y+hs.y*.13,face-.02),.16,.11,.08,V(0,0,1)),config.visor);
  // Tall gold V-crest on the brow with a crimson jewel at its root.
  const brow=V(0,hc.y+hs.y*.24,face-.05);
  for(const sx of [-1,1])add('head',blade(brow.clone().add(V(sx*.05,0,0)),V(sx*hs.x*.92,head.max.y+hs.y*.62,face-.32),.3,.04,.1,V(0,.25,1).normalize()),config.crest);
  box('head',brow.clone().add(V(0,0,.03)),[.2,.2,.14],C.crimson,[0,0,Math.PI/4]);
  // Cheek guards in charcoal flare down from the helmet sides.
  for(const sx of [-1,1])add('head',blade(V(sx*hs.x*.36,hc.y,face-.18),V(sx*hs.x*.44,head.min.y+.05,face-.32),.34,.16,.12,V(sx,0,.4).normalize()),C.charcoal);
  // Crimson high collar: back and side plates standing up around the neck, a V-neck at the front.
  const neck=R.head.clone();
  box('torso',neck.clone().add(V(0,.05,-.62)),[1.5,.72,.14],C.crimson,[-.32,0,0]);
  for(const sx of [-1,1]){box('torso',neck.clone().add(V(sx*.66,0,-.12)),[.14,.68,1.05],C.crimson,[0,sx*.2,-sx*.28]);
}
  // Gold chest V: trim lines from the upper chest to the sternum, following the chest surface.
  const chestAt=(x,y)=>surface('torso',V(x,y,4),V(0,0,-1));
  for(const sx of [-1,1]){const pts=[0,1,2,3].map(i=>{const k=i/3,x=sx*(1-k)*.95+sx*.04,y=R.torso.y+2.35-k*1.05,h=chestAt(x,y);return h&&h.z>0?h.add(V(0,0,.02)):null;});line('torso',pts,.09,C.gold,V(0,0,1));}
  // Gold edge along each pauldron's outer face, and swept-up white fins on top.
  for(const [side,sx] of [['left',-1],['right',1]]){const arm=R[side+'-upper-arm'];
   const pts=[.35,0,-.35].map(dz=>{const h=surface(side+'-upper-arm',V(arm.x+sx*3,arm.y-.35,arm.z+dz),V(-sx,0,0));return h?h.add(V(sx*.02,0,0)):null;});line(side+'-upper-arm',pts,.08,C.gold,V(sx,0,0));
   const top=surface(side+'-upper-arm',V(arm.x+sx*.1,arm.y+3,arm.z),V(0,-1,0))||arm.clone().add(V(0,.6,0));
   add(side+'-upper-arm',blade(top.clone().add(V(-sx*.15,-.08,.1)),top.clone().add(V(sx*.55,.95,-.35)),.55,.05,.12,V(0,0,1)),C.white);
   add(side+'-upper-arm',blade(top.clone().add(V(-sx*.05,-.04,.17)),top.clone().add(V(sx*.5,.85,-.27)),.12,.03,.14,V(0,0,1)),C.gold);
   // Knee and shin: a gold line down the front of the shin and a gold chevron on the crimson knee.
   const knee=R[side+'-lower-leg'],ankle=R[side+'-ankle'],shin=[.32,.55,.78].map(k=>{const y=knee.y+(ankle.y-knee.y)*k,h=surface(side+'-lower-leg',V(knee.x,y,4),V(0,0,-1));return h?h.add(V(0,0,.02)):null;});
   line(side+'-lower-leg',shin,.07,C.gold,V(0,0,1));
   const kn=surface(side+'-lower-leg',V(knee.x,knee.y-.3,4),V(0,0,-1));if(kn)for(const kx of [-1,1])add(side+'-lower-leg',blade(kn.clone().add(V(0,-.12,.04)),kn.clone().add(V(kx*.28,.12,-.02)),.08,.06,.06,V(0,0,1)),C.gold);
   // Thigh: a gold line on the outer face; forearm: a gold line along the outer guard.
   const hip=R[side+'-upper-leg'],thigh=[.3,.55,.8].map(k=>{const y=hip.y+(knee.y-hip.y)*k,h=surface(side+'-upper-leg',V(hip.x+sx*3,y,hip.z+.1),V(-sx,0,0));return h?h.add(V(sx*.02,0,0)):null;});
   line(side+'-upper-leg',thigh,.07,C.gold,V(sx,0,0));
   const elbow=R[side+'-lower-arm'],wrist=R[side+'-wrist'],fore=[.15,.5].map(k=>{const y=elbow.y+(wrist.y-elbow.y)*k,h=surface(side+'-lower-arm',V(elbow.x+sx*3,y,elbow.z),V(-sx,0,0));return h?h.add(V(sx*.02,0,0)):null;});
   line(side+'-lower-arm',fore,.07,C.gold,V(sx,0,0));
  }
  const bones=[...new Set(Object.values(JOINTS))],slot=new Map(bones.map((b,i)=>[b,i]));
  const body=(name,list,extras=[])=>{const pos=[],col=[],glow=[],skinIndex=[],skinWeight=[];
   const write=(joint,points,hex,g)=>{if(!slot.has(joint))throw Error(name+': no joint '+joint);const c=new THREE.Color(hex);for(const v of points){pos.push(v.x,v.y,v.z);col.push(c.r,c.g,c.b);glow.push(g);skinIndex.push(slot.get(joint),0,0,0);skinWeight.push(1,0,0,0);}};
   for(const t of list)write(t.joint,t.p,t.hex,t.glow);
   for(const x of extras){const g=x.geometry.index?x.geometry.toNonIndexed():x.geometry,a=g.attributes.position,pts=[];for(let i=0;i<a.count;i++)pts.push(V(a.getX(i),a.getY(i),a.getZ(i)));write(x.joint,pts,x.hex,x.glow);g.dispose();x.geometry.dispose();}
   const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));geo.setAttribute('color',new THREE.Float32BufferAttribute(col,3));
   geo.setAttribute('glow',new THREE.Float32BufferAttribute(glow,1));geo.setAttribute('skinIndex',new THREE.Uint16BufferAttribute(skinIndex,4));geo.setAttribute('skinWeight',new THREE.Float32BufferAttribute(skinWeight,4));geo.computeVertexNormals();
   // RoninShogun binds a skinned mesh whose bones are named after Ronin joints (the joints must be at rest now).
   const named=bones.map(b=>{const bone=new THREE.Bone();bone.name=b;return bone;}),source=new THREE.SkinnedMesh(geo,new THREE.MeshBasicMaterial());source.name=name;
   source.bind(new THREE.Skeleton(named,named.map(()=>new THREE.Matrix4())),new THREE.Matrix4());return source;};
  // Two bodies on the same rig: ASTRA MK-II (the purpose-built redesign, default) and VANGUARD-07 (the FORGE mech).
  const scene=new THREE.Group();scene.add(body('ASTRA MK-II',designAstra(R,config.astra||ASTRA_DESIGN)),body('VANGUARD-07',tris,extra));
  const look=new RoninVanguard(model,{scene},{original,vanguard,ankle:J.footR.y,scale:s,config});
  // ASTRA MK-II's katana rides the Ronin's sword node (so the tip, trail and hits are unchanged); the original blade,
  // hilt and plasma sheath hide while it is shown.
  look.katana=new THREE.Mesh(katanaGeometry({tipZ:model.tip.position.z}),look.material);look.katana.name='ASTRA MK-II katana';look.katana.castShadow=true;look.katana.visible=false;model.sword.add(look.katana);
  // Each body's cape hangs from the top of its back (on the torso joint, so it turns with the chest): VANGUARD-07's
  // just behind the collar over the folded pack, ASTRA MK-II's from the crimson mantle.
  const makeCape=(c,at,name)=>{const cape=new THREE.Mesh(c.style==='clean'?new THREE.PlaneGeometry(1,1,c.folds*2,10):new THREE.PlaneGeometry(1,1,12,16),capeMaterial(model.scarf.userData.scarf,c));
   cape.name=name;cape.frustumCulled=false;cape.receiveShadow=true;cape.position.copy(parts.torso.worldToLocal(root.localToWorld(at)));parts.torso.add(cape);cape.visible=false;
   const basis=new THREE.Matrix3(),down=cape.material.userData.cape.uDown.value;cape.onBeforeRender=()=>{down.set(0,-1,0).applyMatrix3(basis.setFromMatrix4(cape.matrixWorld).transpose()).normalize();};return cape;};
  look.capes={'VANGUARD-07':makeCape(config.cape,V(0,R.head.y+.1,config.backPlane-.05),'Astra Ronin cape (VANGUARD-07)'),'ASTRA MK-II':makeCape(config.astraCape,V(0,R.torso.y+2.2,R.torso.z-.84),'Astra Ronin cape')};
  for(const [p,v] of original)model.bind.get(p).p.copy(v);rest();
  return look;
 }
 // Looks: 'vanguard' shows the ASTRA MK-II redesign (default), 'vanguard-07' the FORGE mech it grew from. Both use
 // the same proportions, rig, cape, theme and ward.
 static LOOKS={vanguard:'ASTRA MK-II','vanguard-07':'VANGUARD-07'};
 constructor(model,asset,{original,vanguard,ankle,scale,config}){
  super(model,asset);
  Object.assign(this,{proportions:{original,vanguard},ankle,scale,mode:'original',config});
  this.material=material(config.rim);for(const m of this.meshes)m.material=this.material;
  this.bodies=Object.fromEntries(this.meshes.map(m=>[m.name.replace(/^Shogun /,''),m]));this.all=[...this.meshes];this.design='ASTRA MK-II';
  for(const m of this.meshes)m.name=m.name.replace(/^Shogun /,'')+' Ronin';
  // Hidden with this look: the Ronin's own armour and shield. Kept: the sword (it stays the weapon), effects, and
  // the shield's hard-light face, which becomes the guard ward (the model shows it only while guarding).
  const sword=new Set(),shield=new Set();model.sword.traverse(o=>sword.add(o));model.parts.shield?.traverse(o=>shield.add(o));
  this.original=[];model.frame.traverse(o=>{if(!o.isMesh||sword.has(o)||o===model.holoFace)return;const m=[].concat(o.material)[0];if(!shield.has(o)&&(m?.blending===THREE.AdditiveBlending||m?.transparent))return;this.original.push({mesh:o,visible:o.visible});});
 }
 select(value){
  this.mode=RoninVanguard.LOOKS[value]?value:'original';this.enabled=this.mode!=='original';if(this.enabled)this.design=RoninVanguard.LOOKS[this.mode];
  this.meshes=[this.bodies[this.design]];
  const set=this.enabled?this.proportions.vanguard:this.proportions.original;for(const [p,v] of set)this.model.bind.get(p).p.copy(v);
  this.model.ankleHeight=this.enabled?this.ankle:.37;this.model.setTheme?.(this.enabled?this.design==='ASTRA MK-II'?(this.config.astraTheme||ASTRA_THEME):this.config.theme:null);
  for(const [p,b] of this.model.bind){p.position.copy(b.p);}if(this.model.syncLooks)this.model.syncLooks();else this.sync();
 }
 get cape(){return this.capes?.[this.design]||null;}
 sync(){for(const o of this.original)o.mesh.visible=this.enabled?false:o.visible;for(const m of this.all)m.visible=this.enabled&&this.meshes.includes(m);for(const [d,c] of Object.entries(this.capes||{}))c.visible=this.enabled&&d===this.design;
  const katana=this.enabled&&this.design==='ASTRA MK-II';if(this.katana){this.katana.visible=katana;this.swordParts??=this.model.sword.children.filter(o=>o.isMesh&&o!==this.katana).map(mesh=>({mesh,visible:mesh.visible}));for(const o of this.swordParts)o.mesh.visible=katana?false:o.visible;}}
 setGlow(k){this.material.userData.glow.value=k;for(const c of Object.values(this.capes||{}))c.material.userData.cape.uGlow.value=k;}
 diagnostics(){return{...super.diagnostics(),selected:this.mode,model:this.design,katana:!!this.katana?.visible,scale:+this.scale.toFixed(3),cape:!!this.cape?.visible};}
}
