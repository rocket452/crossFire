import * as THREE from './vendor/three.module.js';

// TITAN-06 cyberpunk skin v3 ("iconic"), after the user's concept sheet. It is applied at load to the Star Fox build;
// the GLB is unchanged. The aim is a clean silhouette, minimal detail, bold colour blocks and clear readability.
//  1. Palette (simplified): dark slate armour with darker panels and lighter slate mid-tones, one muted crimson accent
//     (V-chest, shoulder tops, knee caps, toe caps, eye, antenna tip and neon lines) and soft grey-white horns and trim.
//  2. Colour blocks, painted per face. Each face is classed by its bone, its bind-space normal and where it sits
//     within the part: magenta shoulder tops, elbow trim, knee caps, hip plates and toe caps; plum hip skirts.
//  3. Neon lines: a few long cyan strips, ray-projected onto the armour in one draw call. There is one down each
//     forearm with a short foot, one on each upper arm, shin and calf, and a single spine line down the back.
//  4. Hardware: a dark visor band across the face and a thin antenna with a glowing magenta tip.
//  5. A single centre eye: a glowing magenta mono-eye in the visor slit. It slides across the slit to follow the
//     target and scans side to side when it has none (look()).
// Shading is flat and matte with a soft violet-magenta rim light. Overdrive heats every glow to red and hits flash.
export const TITAN_CYBER=Object.freeze({
 // Simple palette: dark slate armour, one muted crimson accent (also the eye, antenna tip and neon strips) and soft grey-white
 // trim. 'plum' is only the reactor/hip colour and now sits in the armour family. Glows and rim light are kept low.
 colors:{armor:'#2c313f',black:'#191c26',socket:'#0b0d13',steel:'#444b5d',plum:'#262a37',magenta:'#b3264f',ice:'#cfd8e6',white:'#e6e9f0',eye:'#ff4b78',lens:'#dfe8f5',tip:'#ff4b78',neon:'#ff6b8e'},
 glow:{eye:1.7,lens:1.2,tip:1.9,magenta:.04,ice:.06},
 neonBoost:1.5,heatColor:'#ff2a3c',rim:{strength:.16,power:3,a:'#8a94ab',b:'#b3264f'}
});
const C=hex=>new THREE.Color(hex),V=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z);
// Role of a Star Fox palette colour (sRGB 0..1).
function role(r,g,b){
 const max=Math.max(r,g,b),min=Math.min(r,g,b),sat=max?(max-min)/max:0;
 let hue=0;if(max!==min){if(max===r)hue=((g-b)/(max-min))%6;else if(max===g)hue=(b-r)/(max-min)+2;else hue=(r-g)/(max-min)+4;hue*=60;if(hue<0)hue+=360;}
 if(max>.85&&sat<.4)return 'white';
 if(sat<.3)return max<.26?'black':'steel';
 if(hue<25||hue>320)return 'magenta';
 if(hue<75)return 'ice';
 return max<.3?'black':'armor';
}
// Colour blocks: c is the face centre within its part's box (-1..1 per model axis), n the bind-space face normal and
// side +1 for the left limbs, -1 for the right.
function block(name,c,n,side){
 const up=n.y,out=n.x*side,front=n.z;
 if(name.startsWith('upper_arm'))return up>.5||(c.y>.3&&up>.3&&out>.3)?'magenta':null;
 if(name.startsWith('shin'))return c.y>.1&&front>.6?'magenta':null;
 if(name.startsWith('foot'))return c.z>.45&&(front>.45||up>.45)?'magenta':null;
 return null;
}

function armourMaterial(u,P){
 const material=new THREE.MeshStandardMaterial({vertexColors:true,flatShading:true,metalness:.2,roughness:.6});
 material.onBeforeCompile=shader=>{
  Object.assign(shader.uniforms,{uGlow:u.glow,uHeat:u.heat,uHit:u.hit,uHeatColor:{value:C(P.heatColor)},uRimA:{value:C(P.rim.a)},uRimB:{value:C(P.rim.b)},uRim:{value:new THREE.Vector2(P.rim.strength,P.rim.power)}});
  shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nattribute float cyberGlow;varying float vGlow;').replace('#include <begin_vertex>','#include <begin_vertex>\nvGlow=cyberGlow;');
  shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nuniform float uGlow;uniform float uHeat;uniform float uHit;uniform vec3 uHeatColor;uniform vec3 uRimA;uniform vec3 uRimB;uniform vec2 uRim;varying float vGlow;')
   .replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
#ifdef USE_COLOR
 {vec3 glow=mix(vColor.rgb,uHeatColor*max(max(vColor.r,vColor.g),vColor.b),uHeat*step(.5,vGlow)*.75);totalEmissiveRadiance+=glow*vGlow*uGlow;}
#endif
 totalEmissiveRadiance+=vec3(1.,.35,.85)*uHit*.32;`)
   .replace('#include <opaque_fragment>',`{float rimFacing=1.-max(dot(normal,normalize(vViewPosition)),0.);vec3 rimWorld=inverseTransformDirection(normal,viewMatrix);
 outgoingLight+=mix(mix(uRimA,uRimB,smoothstep(-.6,.6,rimWorld.x*.8+rimWorld.z*.45)),uHeatColor,uHeat*.6)*pow(rimFacing,uRim.y)*uRim.x;}
#include <opaque_fragment>`);
 };
 material.customProgramCacheKey=()=>'titan-cyber-armour-v4';
 return material;
}

export function cyberpunkTitan(scene,palette=TITAN_CYBER){
 const meshes=[];scene.traverse(o=>{if(o.isSkinnedMesh)meshes.push(o);});
 const ref=meshes[0];
 const u={glow:{value:1},heat:{value:0},hit:{value:0},eyeX:{value:0}},counts={},P=palette.colors,material=armourMaterial(u,palette);
 // Per-face painting needs unshared vertices.
 for(const mesh of meshes)if(mesh.geometry.index){const old=mesh.geometry;mesh.geometry=old.toNonIndexed();old.dispose();}
 const K=surfaceKit(ref,meshes),boxes=new Map();
 const partBox=name=>{if(!boxes.has(name)){const b=K.modelBox(name);boxes.set(name,{c:b.getCenter(V()),h:b.getSize(V()).multiplyScalar(.5)});}return boxes.get(name);};
 const a=V(),b=V(),c=V(),n=V(),centre=V(),col=new THREE.Color(),eyes=new THREE.Box3();
 for(const mesh of meshes){
  const g=mesh.geometry,color=g.attributes.color,pos=g.attributes.position,ji=g.attributes.skinIndex,w=g.attributes.skinWeight,name=(mesh.material.name||'').toLowerCase();if(!color)continue;
  const count=color.count,out=new Float32Array(count*3),glow=new Float32Array(count),special=/reactor/.test(name)?'reactor':/lens/.test(name)?'lens':null;
  for(let f=0;f<count;f+=3){
   let k=0;for(let m=1;m<4;m++)if(w.getComponent(f,m)>w.getComponent(f,k))k=m;const bone=K.bones[ji.getComponent(f,k)].name,side=bone.endsWith('L')?1:bone.endsWith('R')?-1:0;
   col.setRGB(color.getX(f),color.getY(f),color.getZ(f)).convertLinearToSRGB();
   // The source's two eye pods become a dark socket behind the visor band; the mono-eye replaces them.
   let kind=special==='reactor'?(bone==='head'?'socket':'plum'):special||role(col.r,col.g,col.b);
   if(kind==='socket')for(let i=f;i<f+3;i++)eyes.expandByPoint(a.fromBufferAttribute(pos,i).applyMatrix4(mesh.bindMatrix));
   if(['armor','black','steel'].includes(kind)){
    a.fromBufferAttribute(pos,f).applyMatrix4(mesh.bindMatrix);b.fromBufferAttribute(pos,f+1).applyMatrix4(mesh.bindMatrix);c.fromBufferAttribute(pos,f+2).applyMatrix4(mesh.bindMatrix);
    n.subVectors(c,b).cross(V().subVectors(a,b)).normalize();
    const B=partBox(bone);centre.copy(a).add(b).add(c).divideScalar(3).sub(B.c).divide(B.h);
    kind=block(bone,centre,n,side)||kind;
   }
   counts[kind]=(counts[kind]||0)+3;const rgb=C(P[kind]);
   for(let i=f;i<f+3&&i<count;i++){out.set([rgb.r,rgb.g,rgb.b],i*3);glow[i]=palette.glow[kind]||0;}
  }
  g.setAttribute('color',new THREE.BufferAttribute(out,3));g.setAttribute('cyberGlow',new THREE.BufferAttribute(glow,1));
  mesh.userData.materialName=mesh.material.name;mesh.material.dispose();mesh.material=material;
 }
 if(eyes.isEmpty())eyes.set(V(-.58,16.44,1.22),V(.59,16.8,1.38));
 const neon=buildNeonKit(ref,K,palette),hardware=buildHardware(ref,K,palette,material,eyes),eye=buildEye(ref,K,palette,u,eyes);K.dispose();
 neon.material.onBeforeCompile=shader=>{shader.uniforms.uHeat=u.heat;shader.uniforms.uHeatColor={value:C(palette.heatColor)};
  shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nuniform float uHeat;uniform vec3 uHeatColor;')
   .replace('#include <color_fragment>','#include <color_fragment>\ndiffuseColor.rgb=mix(diffuseColor.rgb,uHeatColor*max(max(diffuseColor.r,diffuseColor.g),diffuseColor.b),uHeat*.75);');};
 neon.material.customProgramCacheKey=()=>'titan-neon-heat';
 return{uniforms:u,material,neon,hardware,eye,decals:[],emitters:[],counts,
  // k scales every glow (idle 1, charge/Taunt/Overdrive brighter, falling to 0 as the wreck goes dark).
  setGlow(k){u.glow.value=k;neon.material.color.setScalar(Math.max(.08,k));eye.material.color.setScalar(Math.max(.04,k));},
  // Mono-eye position across the visor slit, in metres from the centre (+x is the Titan's left).
  look(x){u.eyeX.value=THREE.MathUtils.clamp(x,-eye.userData.slide,eye.userData.slide);},
  setHeat(h){u.heat.value=h;},
  hit(amount=1){u.hit.value=Math.min(1,u.hit.value+amount);},
  update(time,dt){u.hit.value=Math.max(0,u.hit.value-dt*4);}};
}

// ---- per-bone surfaces (bind pose), box frames and ray projection -------------------------------------------------
function surfaceKit(ref,meshes){
 const skeleton=ref.skeleton,bones=skeleton.bones,boxes=new Map(),tris=new Map();
 for(const o of meshes){
  const g=o.geometry,p=g.attributes.position,j=g.attributes.skinIndex,w=g.attributes.skinWeight,idx=g.index;
  const bone=i=>{let k=0;for(let m=1;m<4;m++)if(w.getComponent(i,m)>w.getComponent(i,k))k=m;return j.getComponent(i,k);};
  const bind=i=>V().fromBufferAttribute(p,i).applyMatrix4(o.bindMatrix);
  for(let i=0;i<p.count;i++){const b=bone(i),name=bones[b].name,v=bind(i).applyMatrix4(skeleton.boneInverses[b]);if(!boxes.has(name))boxes.set(name,new THREE.Box3());boxes.get(name).expandByPoint(v);}
  const n=idx?idx.count:p.count;
  for(let t=0;t<n;t+=3){const a=idx?idx.getX(t):t,b=idx?idx.getX(t+1):t+1,c=idx?idx.getX(t+2):t+2,name=bones[bone(a)].name;if(!tris.has(name))tris.set(name,[]);tris.get(name).push(...bind(a).toArray(),...bind(b).toArray(),...bind(c).toArray());}
 }
 const surfaces=new Map();for(const [name,list] of tris){const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(list,3));const m=new THREE.Mesh(g,new THREE.MeshBasicMaterial({side:THREE.DoubleSide}));m.updateMatrixWorld(true);surfaces.set(name,m);}
 const frames=new Map(),index=new Map(bones.map((b,i)=>[b.name,i]));
 for(const [name,box] of boxes){
  const bind=skeleton.boneInverses[index.get(name)].clone().invert(),q=new THREE.Quaternion();bind.decompose(V(),q,V());
  const size=box.getSize(V()),axes=['x','y','z'],unit={x:V(1,0,0),y:V(0,1,0),z:V(0,0,1)};
  const world=a=>unit[a].clone().applyQuaternion(q),torso=['pelvis','chest','head'].includes(name);
  const long=torso?'y':axes.reduce((a,b)=>size[a]>=size[b]?a:b),rest=axes.filter(a=>a!==long);
  const front=rest.reduce((a,b)=>Math.abs(world(a).z)>=Math.abs(world(b).z)?a:b),side=rest.find(a=>a!==front),outward=name.endsWith('L')?1:name.endsWith('R')?-1:1;
  const signs={[long]:torso?1:Math.sign(world(long).y)||1,[front]:Math.sign(world(front).z)||1,[side]:(Math.sign(world(side).x)||1)*outward};
  frames.set(name,{box,bind,long,front,side,signs,dirs:{u:world(long).multiplyScalar(signs[long]),f:world(front).multiplyScalar(signs[front]),s:world(side).multiplyScalar(signs[side])}});
 }
 const raycaster=new THREE.Raycaster();
 const point=(name,{u=0,f=0,s=0})=>{const fr=frames.get(name),half=fr.box.getSize(V()).multiplyScalar(.5),v=fr.box.getCenter(V());
  v[fr.long]+=u*fr.signs[fr.long]*half[fr.long];v[fr.front]+=f*fr.signs[fr.front]*half[fr.front];v[fr.side]+=s*fr.signs[fr.side]*half[fr.side];return v.applyMatrix4(fr.bind);};
 const project=(name,from,normal)=>{const m=surfaces.get(name);if(!m)return null;raycaster.set(from.clone().addScaledVector(normal,12),normal.clone().negate());raycaster.far=24;const hit=raycaster.intersectObject(m,false)[0];return hit?{p:hit.point,n:hit.face.normal.clone()}:null;};
 const dir=(name,face)=>{const fr=frames.get(name),sign=face[0]==='-'?-1:1;return fr.dirs[face.slice(-1)].clone().multiplyScalar(sign);};
 // Bind-space box of a bone's part, in model axes.
 const modelBox=name=>{const fr=frames.get(name),b=new THREE.Box3();for(const x of [fr.box.min.x,fr.box.max.x])for(const y of [fr.box.min.y,fr.box.max.y])for(const z of [fr.box.min.z,fr.box.max.z])b.expandByPoint(V(x,y,z).applyMatrix4(fr.bind));return b;};
 return{skeleton,bones,index,frames,surfaces,point,project,dir,modelBox,dispose(){for(const m of surfaces.values()){m.geometry.dispose();m.material.dispose();}}};
}

// ---- neon lines -------------------------------------------------------------------------------------------------
function buildNeonKit(ref,K,palette){
 const pos=[],col=[],skinIndex=[],skinWeight=[];let segments=0;
 function segment(name,a,b,normal,width,thick,hex){
  const d=b.clone().sub(a),len=d.length();if(len<1e-3)return;d.normalize();const side=V().crossVectors(normal,d).normalize(),n=V().crossVectors(d,side);
  const geo=new THREE.BoxGeometry(len+width*.5,width,thick).toNonIndexed();
  geo.applyMatrix4(new THREE.Matrix4().makeBasis(d,side,n).setPosition(a.clone().add(b).multiplyScalar(.5).addScaledVector(n,thick*.4)));
  const color=C(hex).multiplyScalar(palette.neonBoost),p=geo.attributes.position;
  for(let i=0;i<p.count;i++){pos.push(p.getX(i),p.getY(i),p.getZ(i));col.push(color.r,color.g,color.b);skinIndex.push(K.index.get(name),0,0,0);skinWeight.push(1,0,0,0);}
  geo.dispose();segments++;
 }
 function strip(name,from,to,face,{width=.2,thick=.1,steps=6,hex=palette.colors.neon}={}){
  if(!K.frames.has(name))return;const normal=K.dir(name,face),hits=[];
  for(let i=0;i<=steps;i++){const t=i/steps,h=K.project(name,K.point(name,{u:(from.u??0)+((to.u??0)-(from.u??0))*t,f:(from.f??0)+((to.f??0)-(from.f??0))*t,s:(from.s??0)+((to.s??0)-(from.s??0))*t}),normal);if(h)hits.push(h.p);}
  for(let i=0;i+1<hits.length;i++)segment(name,hits[i],hits[i+1],normal,width,thick,hex);
 }
 strip('chest',{u:.55},{u:-.45},'-f',{width:.24});
 for(const side of ['L','R']){
  strip('upper_arm'+side,{u:.05},{u:-.7},'s');
  strip('forearm'+side,{u:.5,f:.2},{u:-.6,f:.2},'s',{width:.24});strip('forearm'+side,{u:-.6,f:.2},{u:-.6,f:.65},'s',{width:.24,steps:3});
  strip('shin'+side,{u:0,s:.45},{u:-.82,s:.45},'f',{width:.24,steps:6});
  strip('shin'+side,{u:.15,s:.4},{u:-.7,s:.4},'-f',{steps:6});
 }
 const geo=new THREE.BufferGeometry();
 geo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));geo.setAttribute('color',new THREE.Float32BufferAttribute(col,3));
 geo.setAttribute('skinIndex',new THREE.Uint16BufferAttribute(skinIndex,4));geo.setAttribute('skinWeight',new THREE.Float32BufferAttribute(skinWeight,4));
 const neon=new THREE.SkinnedMesh(geo,new THREE.MeshBasicMaterial({vertexColors:true,toneMapped:false}));
 neon.name='TITAN-06 neon kit';neon.frustumCulled=false;neon.castShadow=false;neon.userData.segments=segments;
 ref.parent.add(neon);neon.bind(K.skeleton,ref.bindMatrix);
 return neon;
}

// ---- hardware: visor band and antenna ---------------------------------------------------------------------------------
function buildHardware(ref,K,palette,material,eyes){
 const pos=[],col=[],glow=[],skinIndex=[],skinWeight=[],head=K.index.get('head');
 function add(geo,matrix,hex,g=0){const p=geo.index?geo.toNonIndexed():geo.clone();p.applyMatrix4(matrix);const a=p.attributes.position,c=C(hex);
  for(let i=0;i<a.count;i++){pos.push(a.getX(i),a.getY(i),a.getZ(i));col.push(c.r,c.g,c.b);glow.push(g);skinIndex.push(head,0,0,0);skinWeight.push(1,0,0,0);}p.dispose();geo.dispose();}
 const ray=new THREE.Raycaster();ray.set(V(0,40,-.7),V(0,-1,0));ray.far=60;
 const top=ray.intersectObject(K.surfaces.get('head'),false)[0]?.point||V(0,17.4,-.7),P=palette.colors;
 const M=(p,rx=0)=>new THREE.Matrix4().compose(p,new THREE.Quaternion().setFromEuler(new THREE.Euler(rx,0,0)),V(1,1,1));
 const e=eyes.getCenter(V()),es=eyes.getSize(V());
 add(new THREE.BoxGeometry(es.x+.4,es.y+.34,.16),M(V(0,e.y,eyes.max.z-.05)),P.socket);
 add(new THREE.BoxGeometry(es.x+.56,.12,.22),M(V(0,eyes.max.y+.23,eyes.max.z-.06)),P.black);
 add(new THREE.CylinderGeometry(.2,.26,.3,6),M(top.clone().add(V(0,.1,0))),P.steel);
 add(new THREE.CylinderGeometry(.05,.09,2.6,5),M(top.clone().add(V(0,1.35,-.09)),-.07),P.black);
 add(new THREE.OctahedronGeometry(.26,0),new THREE.Matrix4().compose(top.clone().add(V(0,2.85,-.19)),new THREE.Quaternion(),V(.8,1.25,.8)),P.tip,palette.glow.tip);
 const geo=new THREE.BufferGeometry();
 geo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));geo.setAttribute('color',new THREE.Float32BufferAttribute(col,3));geo.setAttribute('cyberGlow',new THREE.Float32BufferAttribute(glow,1));
 geo.setAttribute('skinIndex',new THREE.Uint16BufferAttribute(skinIndex,4));geo.setAttribute('skinWeight',new THREE.Float32BufferAttribute(skinWeight,4));geo.computeVertexNormals();
 const hardware=new THREE.SkinnedMesh(geo,material);hardware.name='TITAN-06 cyber hardware';hardware.frustumCulled=false;hardware.castShadow=true;
 ref.parent.add(hardware);hardware.bind(K.skeleton,ref.bindMatrix);
 return hardware;
}

// ---- the mono-eye ------------------------------------------------------------------------------------------------------
// One glowing magenta eye (octagonal lens and a hot core) on the head bone, in front of the visor band. A vertex shader
// offset slides it along the slit (bind-space x, which is across the face); Overdrive heat turns it red.
function buildEye(ref,K,palette,u,eyes){
 const e=eyes.getCenter(V()),es=eyes.getSize(V()),r=Math.min(.32,(es.y+.34)/2-.04),z=eyes.max.z+.05,head=K.index.get('head');
 const pos=[],col=[];
 function add(geo,hex,boost){geo.rotateX(Math.PI/2).rotateZ(Math.PI/8);const p=geo.index?geo.toNonIndexed():geo.clone(),a=p.attributes.position,c=C(hex).multiplyScalar(boost);
  for(let i=0;i<a.count;i++){pos.push(a.getX(i),a.getY(i),a.getZ(i));col.push(c.r,c.g,c.b);}p.dispose();geo.dispose();}
 add(new THREE.CylinderGeometry(r,r,.06,8).translate(0,0,0),palette.colors.eye,2.2);
 const core=new THREE.CylinderGeometry(r*.42,r*.42,.05,8);add(core,'#ffd6ef',1.6);
 // Place: the lens at the slit's centre, the core just in front of it.
 for(let i=0;i<pos.length;i+=3){const isCore=i>=pos.length/2;pos[i]+=0;pos[i+1]+=e.y;pos[i+2]+=z+(isCore?.05:0);}
 const geo=new THREE.BufferGeometry(),n=pos.length/3;
 geo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));geo.setAttribute('color',new THREE.Float32BufferAttribute(col,3));
 geo.setAttribute('skinIndex',new THREE.Uint16BufferAttribute(new Array(n).fill(0).flatMap(()=>[head,0,0,0]),4));geo.setAttribute('skinWeight',new THREE.Float32BufferAttribute(new Array(n).fill(0).flatMap(()=>[1,0,0,0]),4));
 const material=new THREE.MeshBasicMaterial({vertexColors:true,toneMapped:false});
 material.onBeforeCompile=shader=>{Object.assign(shader.uniforms,{uEyeX:u.eyeX,uHeat:u.heat,uHeatColor:{value:C(palette.heatColor)}});
  shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nuniform float uEyeX;').replace('#include <begin_vertex>','#include <begin_vertex>\ntransformed.x+=uEyeX;');
  shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nuniform float uHeat;uniform vec3 uHeatColor;')
   .replace('#include <color_fragment>','#include <color_fragment>\ndiffuseColor.rgb=mix(diffuseColor.rgb,uHeatColor*max(max(diffuseColor.r,diffuseColor.g),diffuseColor.b),uHeat*.75);');};
 material.customProgramCacheKey=()=>'titan-mono-eye';
 const eye=new THREE.SkinnedMesh(geo,material);eye.name='TITAN-06 mono-eye';eye.frustumCulled=false;eye.castShadow=false;
 eye.userData.slide=Math.max(0,(es.x+.4)/2-r-.04);eye.userData.centre=V(0,e.y,z);
 ref.parent.add(eye);eye.bind(K.skeleton,ref.bindMatrix);
 return eye;
}
