import * as THREE from './vendor/three.module.js';

// Cyberpunk makeover for the TITAN-06 Star Fox build, applied at load (the GLB is unchanged):
//  - its flat palette is re-coloured by role: royal-blue armour -> dark gunmetal, navy and graphite -> black chrome,
//    grey -> steel, the crimson chest -> magenta neon panels, gold trim and horns -> cyan neon; glowing roles get a
//    per-vertex `glow` that the shader adds as emission (one uniform drives the pulse);
//  - a "neon kit" of light strips (visor, gauntlet rings, leg and chest strips, back exhausts) is built as ONE
//    skinned mesh bound to the same skeleton, each strip rigidly on its bone, so it follows every clip and the flying
//    rocket fist in a single draw call.
export const TITAN_CYBER=Object.freeze({
 armor:'#2e3a5e',black:'#0d1019',steel:'#56617f',magenta:'#ff2bd6',cyan:'#19e6ff',white:'#c8fbff',
 reactor:'#ff2a5c',lens:'#8ff9ff',glow:{magenta:.55,cyan:1.15,white:1.2,reactor:1.4,lens:1.6},neonBoost:2.3
});
const linear=hex=>new THREE.Color(hex);
function role(r,g,b){
 // r,g,b are sRGB 0..1 of the Star Fox palette.
 const max=Math.max(r,g,b),min=Math.min(r,g,b),sat=max?(max-min)/max:0;
 let hue=0;if(max!==min){if(max===r)hue=((g-b)/(max-min))%6;else if(max===g)hue=(b-r)/(max-min)+2;else hue=(r-g)/(max-min)+4;hue*=60;if(hue<0)hue+=360;}
 if(max>.85&&sat<.4)return 'white';
 if(sat<.3)return max<.26?'black':'steel';
 if(hue<25||hue>320)return 'magenta';
 if(hue<75)return 'cyan';
 return max<.3?'black':'armor';
}
function glowMaterial(material,uniforms){
 material.onBeforeCompile=shader=>{
  shader.uniforms.uTitanGlow=uniforms.glow;
  shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nattribute float glow;varying float vTitanGlow;')
   .replace('#include <begin_vertex>','#include <begin_vertex>\nvTitanGlow=glow;');
  shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nuniform float uTitanGlow;varying float vTitanGlow;')
   .replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\n#ifdef USE_COLOR\ntotalEmissiveRadiance+=vColor.rgb*vTitanGlow*uTitanGlow;\n#endif');
 };
 material.customProgramCacheKey=()=>'titan-cyber-glow';
 return material;
}

export function cyberpunkTitan(scene,palette=TITAN_CYBER){
 const meshes=[];scene.traverse(o=>{if(o.isSkinnedMesh)meshes.push(o);});
 const uniforms={glow:{value:1}},counts={};
 for(const mesh of meshes){
  const g=mesh.geometry,color=g.attributes.color,name=(mesh.material.name||'').toLowerCase();
  if(!color)continue;
  const n=color.count,col=new Float32Array(n*3),glow=new Float32Array(n),c=new THREE.Color();
  const special=/reactor/.test(name)?'reactor':/lens/.test(name)?'lens':null;
  for(let i=0;i<n;i++){
   c.setRGB(color.getX(i),color.getY(i),color.getZ(i)).convertLinearToSRGB();
   const kind=special||role(c.r,c.g,c.b);counts[kind]=(counts[kind]||0)+1;
   const out=linear(palette[kind]);col[i*3]=out.r;col[i*3+1]=out.g;col[i*3+2]=out.b;glow[i]=palette.glow[kind]||0;
  }
  g.setAttribute('color',new THREE.BufferAttribute(col,3));g.setAttribute('glow',new THREE.BufferAttribute(glow,1));
  const old=mesh.material;
  mesh.material=glowMaterial(new THREE.MeshStandardMaterial({name:old.name,vertexColors:true,flatShading:true,metalness:special?.1:.62,roughness:special?.3:.36,
   emissive:special?linear(palette[special]):0x000000,emissiveIntensity:special?palette.glow[special]:0}),uniforms);
  old.dispose();
 }
 const neon=buildNeonKit(meshes[0],palette);
 return{uniforms,neon,counts,
  // k scales every glow (idle 1, charge/overdrive brighter, 0 when the wreck goes dark).
  setGlow(k){uniforms.glow.value=k;neon.material.color.setScalar(Math.max(.08,k));for(const m of meshes)if(m.material.emissiveIntensity)m.material.emissiveIntensity=palette.glow[/lens/i.test(m.material.name)?'lens':'reactor']*k;}};
}

// ---- neon kit -------------------------------------------------------------------------------------------------
// Strips are projected onto the armour: each is sampled along its path, every sample is ray-cast onto the surface of
// its own bone's part (bind pose), and short segments join the hits so the light hugs the facets instead of floating
// on a bounding box. Rings wrap the gauntlets the same way.
function buildNeonKit(ref,palette){
 const skeleton=ref.skeleton,bones=skeleton.bones,index=new Map(bones.map((b,i)=>[b.name,i]));
 const boxes=new Map(),tris=new Map();
 ref.parent.traverse(o=>{
  if(!o.isSkinnedMesh||o.name==='TITAN-06 neon kit')return;const g=o.geometry,p=g.attributes.position,j=g.attributes.skinIndex,w=g.attributes.skinWeight,idx=g.index;
  const bone=i=>{let k=0;for(let m=1;m<4;m++)if(w.getComponent(i,m)>w.getComponent(i,k))k=m;return j.getComponent(i,k);};
  const bind=i=>new THREE.Vector3().fromBufferAttribute(p,i).applyMatrix4(o.bindMatrix);
  for(let i=0;i<p.count;i++){const b=bone(i),name=bones[b].name,v=bind(i).applyMatrix4(skeleton.boneInverses[b]);if(!boxes.has(name))boxes.set(name,new THREE.Box3());boxes.get(name).expandByPoint(v);}
  const n=idx?idx.count:p.count;
  for(let t=0;t<n;t+=3){const a=idx?idx.getX(t):t,b=idx?idx.getX(t+1):t+1,c=idx?idx.getX(t+2):t+2,name=bones[bone(a)].name;if(!tris.has(name))tris.set(name,[]);tris.get(name).push(...bind(a).toArray(),...bind(b).toArray(),...bind(c).toArray());}
 });
 const surfaces=new Map();for(const [name,list] of tris){const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(list,3));const m=new THREE.Mesh(g,new THREE.MeshBasicMaterial({side:THREE.DoubleSide}));m.updateMatrixWorld(true);surfaces.set(name,m);}
 const frames=new Map();
 for(const [name,box] of boxes){
  const bind=skeleton.boneInverses[index.get(name)].clone().invert(),q=new THREE.Quaternion();bind.decompose(new THREE.Vector3(),q,new THREE.Vector3());
  const size=box.getSize(new THREE.Vector3()),axes=['x','y','z'],unit={x:new THREE.Vector3(1,0,0),y:new THREE.Vector3(0,1,0),z:new THREE.Vector3(0,0,1)};
  const world=a=>unit[a].clone().applyQuaternion(q),torso=['pelvis','chest','head'].includes(name);
  const long=torso?'y':axes.reduce((a,b)=>size[a]>=size[b]?a:b),rest=axes.filter(a=>a!==long);
  const front=rest.reduce((a,b)=>Math.abs(world(a).z)>=Math.abs(world(b).z)?a:b),side=rest.find(a=>a!==front),outward=name.endsWith('L')?1:name.endsWith('R')?-1:1;
  const signs={[long]:torso?1:Math.sign(world(long).y)||1,[front]:Math.sign(world(front).z)||1,[side]:(Math.sign(world(side).x)||1)*outward};
  // Model-space directions of the frame (bind pose): up the limb, to the front, to the outside.
  const dirs={u:world(long).multiplyScalar(signs[long]),f:world(front).multiplyScalar(signs[front]),s:world(side).multiplyScalar(signs[side])};
  frames.set(name,{box,bind,long,front,side,signs,dirs});
 }
 const raycaster=new THREE.Raycaster();
 // Box-relative point (u along the limb, f front/back, s outside/inside, each -1..1) in model space.
 function point(fr,{u=0,f=0,s=0}){const half=fr.box.getSize(new THREE.Vector3()).multiplyScalar(.5),c=fr.box.getCenter(new THREE.Vector3()),v=c.clone();
  v[fr.long]+=u*fr.signs[fr.long]*half[fr.long];v[fr.front]+=f*fr.signs[fr.front]*half[fr.front];v[fr.side]+=s*fr.signs[fr.side]*half[fr.side];return v.applyMatrix4(fr.bind);}
 function project(name,from,normal){const m=surfaces.get(name);if(!m)return null;raycaster.set(from.clone().addScaledVector(normal,12),normal.clone().negate());raycaster.far=24;const hit=raycaster.intersectObject(m,false)[0];return hit?hit.point:null;}
 const pos=[],col=[],skinIndex=[],skinWeight=[];let segments=0;
 function segment(name,a,b,normal,width,thick,hex){
  const dir=b.clone().sub(a),len=dir.length();if(len<1e-3)return;dir.normalize();const side=new THREE.Vector3().crossVectors(normal,dir).normalize(),n=new THREE.Vector3().crossVectors(dir,side);
  const geo=new THREE.BoxGeometry(len+width*.5,width,thick).toNonIndexed();
  geo.applyMatrix4(new THREE.Matrix4().makeBasis(dir,side,n).setPosition(a.clone().add(b).multiplyScalar(.5).addScaledVector(n,thick*.4)));
  const color=new THREE.Color(hex).multiplyScalar(palette.neonBoost),p=geo.attributes.position;
  for(let i=0;i<p.count;i++){pos.push(p.getX(i),p.getY(i),p.getZ(i));col.push(color.r,color.g,color.b);skinIndex.push(index.get(name),0,0,0);skinWeight.push(1,0,0,0);}
  segments++;
 }
 // A strip from box point `from` to `to` on the face whose outward normal is the frame direction `face` (+/-u,f,s).
 function strip(name,from,to,face,hex,{width=.18,thick=.1,steps=6}={}){
  const fr=frames.get(name);if(!fr)return;const sign=face[0]==='-'?-1:1,normal=fr.dirs[face.slice(-1)].clone().multiplyScalar(sign);
  const hits=[];for(let i=0;i<=steps;i++){const t=i/steps,p=project(name,point(fr,{u:from.u+(to.u-from.u)*t||0,f:(from.f??0)+((to.f??0)-(from.f??0))*t,s:(from.s??0)+((to.s??0)-(from.s??0))*t}),normal);if(p)hits.push(p);}
  for(let i=0;i+1<hits.length;i++)segment(name,hits[i],hits[i+1],normal,width,thick,hex);
 }
 function pad(name,at,face,hex,size=.45){const fr=frames.get(name);if(!fr)return;const sign=face[0]==='-'?-1:1,normal=fr.dirs[face.slice(-1)].clone().multiplyScalar(sign),p=project(name,point(fr,at),normal);if(!p)return;
  const t=new THREE.Vector3().crossVectors(normal,Math.abs(normal.y)<.9?new THREE.Vector3(0,1,0):new THREE.Vector3(1,0,0)).normalize();segment(name,p.clone().addScaledVector(t,-size/2),p.clone().addScaledVector(t,size/2),normal,size*.6,.1,hex);}
 // A closed ring round the limb at u, hugging its surface.
 function ring(name,u,hex,{count=12,width=.22}={}){
  const fr=frames.get(name);if(!fr)return;const centre=point(fr,{u}),hits=[];
  for(let k=0;k<count;k++){const a=k/count*Math.PI*2,radial=fr.dirs.f.clone().multiplyScalar(Math.cos(a)).addScaledVector(fr.dirs.s,Math.sin(a)).normalize(),p=project(name,centre,radial);if(p)hits.push({p,n:radial});}
  for(let k=0;k<hits.length;k++){const a=hits[k],b=hits[(k+1)%hits.length];segment(name,a.p,b.p,a.n.clone().add(b.n).normalize(),width,.1,hex);}
 }
 const C=palette.cyan,M=palette.magenta,R=palette.reactor;
 // Head: a visor across the eyes and a crest light over the top.
 strip('head',{u:-.18,s:-.5},{u:-.18,s:.5},'f',C,{width:.3,steps:8});strip('head',{u:.95,f:-.6},{u:.95,f:.8},'u',M,{width:.16});
 // Chest: side strips and a lower bar at the front; twin exhausts and a spine light on the back.
 for(const s of [-.66,.66])strip('chest',{u:-.55,s},{u:.55,s},'f',C);
 strip('chest',{u:-.8,s:-.7},{u:-.8,s:.7},'f',M,{steps:10});
 for(const s of [-.32,.32])strip('chest',{u:-.2,s},{u:.7,s},'-f',M,{width:.5});
 strip('chest',{u:-.7,s:0},{u:.75,s:0},'-f',C,{width:.14});
 // Pelvis belt and hip lights.
 strip('pelvis',{u:.45,s:-.8},{u:.45,s:.8},'f',C,{steps:10});for(const s of [-1,1])pad('pelvis',{u:.15,s},s>0?'s':'-s',M,.7);
 for(const side of ['L','R']){
  // Pauldron trim along its outer face; two light rings on each gauntlet; knuckle light.
  strip('upper_arm'+side,{u:.6,f:-.75},{u:.6,f:.75},'s',M,{width:.2,steps:8});
  for(const u of [-.4,.4])ring('forearm'+side,u,C);
  pad('hand'+side,{u:.5},'f',R,.6);
  // Legs: thigh side strip, shin front strip with a knee light, toe light.
  strip('thigh'+side,{u:-.6},{u:.6},'s',M);
  strip('shin'+side,{u:-.7},{u:.55},'f',C,{width:.22});pad('shin'+side,{u:.82},'f',M,.8);
  strip('foot'+side,{u:-.1,s:-.55},{u:-.1,s:.55},'f',C,{width:.22});
 }
 const geo=new THREE.BufferGeometry();
 geo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));geo.setAttribute('color',new THREE.Float32BufferAttribute(col,3));
 geo.setAttribute('skinIndex',new THREE.Uint16BufferAttribute(skinIndex,4));geo.setAttribute('skinWeight',new THREE.Float32BufferAttribute(skinWeight,4));
 const neon=new THREE.SkinnedMesh(geo,new THREE.MeshBasicMaterial({vertexColors:true,toneMapped:false}));
 neon.name='TITAN-06 neon kit';neon.frustumCulled=false;neon.castShadow=false;neon.userData.segments=segments;
 ref.parent.add(neon);neon.bind(skeleton,ref.bindMatrix);
 for(const m of surfaces.values()){m.geometry.dispose();m.material.dispose();}
 return neon;
}
