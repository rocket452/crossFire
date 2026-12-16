import * as THREE from './vendor/three.module.js';

// TITAN-06 uses the same cobalt, amber and cool running lights as Mireguard.
// Paint by rigid section, independent of triangle order and exported swatches.
export const TITAN_CYBER=Object.freeze({
 colors:{armor:'#2455bd',highlight:'#4078e4',navy:'#15387c',black:'#101926',socket:'#070e1b',
  steel:'#344562',edge:'#65809c',amber:'#ffad26',white:'#d6e6ed',eye:'#54faff',lens:'#75faff'},
 glow:{lens:1.65},heatColor:'#ff2914',rim:{strength:.14,power:3,a:'#82abff',b:'#afcaff'}
});
const C=hex=>new THREE.Color(hex),V=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z);

function finish(material,bone,x,y){
 if(material.includes('lens'))return 'lens';
 if(material.includes('reactor'))return bone==='head'?'socket':'black';
 if(material.includes('actuator'))return 'black';
 if(material.includes('trim'))return bone==='chest'?'amber':'steel';
 if(bone==='head')return Math.abs(x)>1.45&&y>16.8?'white':'navy';
 if(bone.startsWith('hand'))return 'black';
 if(bone.startsWith('thigh')||bone==='pelvis')return 'steel';
 if(bone.startsWith('foot')||bone==='chest')return 'navy';
 return 'armor';
}
function armourMaterial(u,P){
 const material=new THREE.MeshStandardMaterial({vertexColors:true,flatShading:true,metalness:.2,roughness:.6});
 material.onBeforeCompile=shader=>{
  Object.assign(shader.uniforms,{uGlow:u.glow,uHeat:u.heat,uHit:u.hit,uHeatColor:{value:C(P.heatColor)},uRimA:{value:C(P.rim.a)},uRimB:{value:C(P.rim.b)},uRim:{value:new THREE.Vector2(P.rim.strength,P.rim.power)}});
  shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nattribute float cyberGlow;varying float vGlow;').replace('#include <begin_vertex>','#include <begin_vertex>\nvGlow=cyberGlow;');
  shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nuniform float uGlow;uniform float uHeat;uniform float uHit;uniform vec3 uHeatColor;uniform vec3 uRimA;uniform vec3 uRimB;uniform vec2 uRim;varying float vGlow;')
   .replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
#ifdef USE_COLOR
 {vec3 glow=mix(vColor.rgb,uHeatColor*max(max(vColor.r,vColor.g),vColor.b),uHeat*step(.5,vGlow)*.98);totalEmissiveRadiance+=glow*vGlow*uGlow;}
#endif
 totalEmissiveRadiance+=vec3(1.,.4,.45)*uHit*.32;`)
   .replace('#include <opaque_fragment>',`{float rimFacing=1.-max(dot(normal,normalize(vViewPosition)),0.);vec3 rimWorld=inverseTransformDirection(normal,viewMatrix);
 outgoingLight+=mix(mix(uRimA,uRimB,smoothstep(-.6,.6,rimWorld.x*.8+rimWorld.z*.45)),uHeatColor,uHeat*.6)*pow(rimFacing,uRim.y)*uRim.x;}
#include <opaque_fragment>`);
 };
 material.customProgramCacheKey=()=>'titan-cyber-armour-v4';
 return material;
}

// Mission 4 reuses one source mesh across four separately animated Titans.
const panelCache=new WeakMap();
export function cyberpunkTitan(scene,palette=TITAN_CYBER){
 const meshes=[];scene.traverse(o=>{if(o.isSkinnedMesh)meshes.push(o);});
 const ref=meshes[0],skeleton=ref.skeleton,sourceBody=ref.geometry;
 const index=new Map(skeleton.bones.map((bone,i)=>[bone.name,i]));
 const u={glow:{value:1},heat:{value:0},hit:{value:0},eyeX:{value:0}};
 const material=armourMaterial(u,palette),counts={},eyes=new THREE.Box3(),v=V();
 const colors=Object.fromEntries(Object.entries(palette.colors).map(([key,hex])=>[key,C(hex)]));
 for(const mesh of meshes){
  // Mission 4 clones the rig but shares the GLB buffers. Own only the new
  // attributes so that preparing another Titan never repaints the first.
  const source=mesh.geometry,g=new THREE.BufferGeometry();
  g.setIndex(source.index);
  for(const [name,attr] of Object.entries(source.attributes))g.setAttribute(name,attr);
  const {position,skinIndex,skinWeight}=g.attributes,name=mesh.material.name.toLowerCase();
  const shell=name.includes('lacquer');
  const replace=new Uint8Array(position.count);
  const color=new THREE.BufferAttribute(new Float32Array(position.count*3),3);
  const glow=new THREE.BufferAttribute(new Float32Array(position.count),1);
  for(let i=0;i<position.count;i++){
   let k=0;
   for(let j=1;j<4;j++)if(skinWeight.getComponent(i,j)>skinWeight.getComponent(i,k))k=j;
   const bone=mesh.skeleton.bones[skinIndex.getComponent(i,k)].name;
   v.fromBufferAttribute(position,i).applyMatrix4(mesh.bindMatrix);
   const kind=finish(name,bone,v.x,v.y),rgb=colors[kind];
   // Replace the fragmented boot shells and central fin with solid panels.
   // Keep the original vertex landmarks for the boss's collision bounds.
   if(shell&&(bone.startsWith('shin')||bone.startsWith('foot')||
      (bone==='head'&&v.y>18&&Math.abs(v.x)<1)))replace[i]=1;
   if(kind==='socket')eyes.expandByPoint(v);
   color.setXYZ(i,rgb.r,rgb.g,rgb.b);
   glow.setX(i,palette.glow[kind]||0);
   counts[kind]=(counts[kind]||0)+1;
  }
  if(shell&&source.index){
   const faces=[],idx=source.index.array;
   for(let i=0;i<idx.length;i+=3){
    const a=idx[i],b=idx[i+1],c=idx[i+2];
    if(!replace[a]&&!replace[b]&&!replace[c])faces.push(a,b,c);
   }
   g.setIndex(faces);
  }
  g.setAttribute('color',color);g.setAttribute('cyberGlow',glow);
  mesh.geometry=g;mesh.userData.materialName=mesh.material.name;mesh.material=material;
 }
 if(eyes.isEmpty())eyes.set(V(-.58,16.44,1.22),V(.59,16.8,1.38));

 let panels=panelCache.get(sourceBody);
 if(!panels||panels.palette!==palette){
  panels=buildPanels(index,palette,eyes);
  panelCache.set(sourceBody,panels);
 }
 function attach(geometry,mat,name){
  const mesh=new THREE.SkinnedMesh(geometry,mat);
  mesh.name='TITAN-06 '+name;mesh.frustumCulled=false;mesh.castShadow=mat===material;
  ref.parent.add(mesh);mesh.bind(skeleton,ref.bindMatrix);
  return mesh;
 }
 const hardware=attach(panels.armor,material,'cyber hardware');
 const neon=attach(panels.lights,new THREE.MeshBasicMaterial({vertexColors:true,toneMapped:false}),'neon kit');
 const eye=buildEye(ref,index,palette,u,eyes);
 neon.material.onBeforeCompile=shader=>{shader.uniforms.uHeat=u.heat;shader.uniforms.uHeatColor={value:C(palette.heatColor)};
  shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nuniform float uHeat;uniform vec3 uHeatColor;')
   .replace('#include <color_fragment>','#include <color_fragment>\ndiffuseColor.rgb=mix(diffuseColor.rgb,uHeatColor*max(max(diffuseColor.r,diffuseColor.g),diffuseColor.b),uHeat*.98);');};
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

// Hard-surface additions in the TITAN-06 bind pose. Batch by finish, not
// by limb. Each vertex rides one existing joint, including the flying fist.
function buildPanels(index,palette,eyes){
 const P=palette.colors;
 const batch=()=>({pos:[],col:[],indices:[],weights:[]});
 const plates=batch(),lights=batch();
 function add(bone,geometry,paint,x,y,z,roll=0,yaw=0){
  const data=paint==='lens'?lights:plates,rgb=C(P[paint]);
  const geo=geometry.index?geometry.toNonIndexed():geometry;
  geo.rotateZ(roll).rotateY(yaw).translate(x,y,z);
  const p=geo.attributes.position;
  for(let i=0;i<p.count;i++){
   data.pos.push(p.getX(i),p.getY(i),p.getZ(i));
   data.col.push(rgb.r,rgb.g,rgb.b);
   data.indices.push(index.get(bone),0,0,0);data.weights.push(1,0,0,0);
  }
  geo.dispose();if(geo!==geometry)geometry.dispose();
 }
 function panel(bone,paint,x,y,z,w,h,d,cut=0,roll=0,yaw=0){
  if(!cut)return add(bone,new THREE.BoxGeometry(w,h,d),paint,x,y,z,roll,yaw);
  const a=w/2,b=h/2,k=cut;
  const outline=new THREE.Shape();
  outline.moveTo(-a+k,-b);
  for(const [u,v] of [[a-k,-b],[a,-b+k],[a,b-k],[a-k,b],[-a+k,b],[-a,b-k],[-a,-b+k]])outline.lineTo(u,v);
  outline.closePath();
  const bevel=Math.min(.105,k*.4,d*.25);
  const geo=new THREE.ExtrudeGeometry(outline,{depth:d,bevelEnabled:d>.4,bevelSegments:1,bevelSize:bevel,bevelThickness:bevel}).center();
  add(bone,geo,paint,x,y,z,roll,yaw);
 }
 const e=eyes.getCenter(V()),z=eyes.max.z;
 panel('head','armor',0,17.35,.54,1.96,.86,1.41,.22);
 panel('head','amber',0,17.62,1.34,.33,.26,.18,.08);
 panel('head','black',0,e.y+.1,z-.48,2.48,1.48,1.03,.26);
 panel('head','socket',0,e.y,z+.06,2.12,.73,.18,.12);
 panel('head','highlight',0,e.y+.55,z+.01,2.34,.27,.48,.09);
 panel('head','steel',0,e.y-.61,z-.02,1.19,.47,.38,.12);
 for(const x of [-.28,0,.28])panel('head','black',x,e.y-.61,z+.21,.13,.27,.08);
 // Symmetric mantle and a swept chevron framing the existing chest lens.
 for(const [suffix,s] of [['L',1],['R',-1]]){
  const arm='upper_arm'+suffix,shin='shin'+suffix,fore='forearm'+suffix;
  panel(arm,'navy',s*5.58,15.04,-.26,3.91,3.37,4.29,.55,-s*.14);
  panel(arm,'armor',s*5.58,15.63,-.22,4.05,2.86,4.44,.5,-s*.14);
  panel(arm,'amber',s*6.99,15.51,2.05,.44,1.9,.14,0,-s*.14);
  panel(arm,'white',s*6.45,15.59,2.05,.19,1.9,.14,0,-s*.14);
  panel(arm,'amber',s*6.99,15.51,-2.51,.44,1.9,.14,0,-s*.14);
  panel(arm,'black',s*5.05,15.3,2.06,1.72,.64,.16,.13,-s*.14);
  panel(arm,'lens',s*5.05,15.3,2.16,1.24,.15,.06,0,-s*.14);
  panel('chest','black',s*1.93,14.14,2.55,4.19,1.54,.46,.31,s*.49,s*.39);
  panel('chest','amber',s*1.99,14.34,2.85,3.88,.86,.27,.18,s*.49,s*.39);
  panel('chest','steel',s*1.34,13.33,-2.47,1.72,3.68,1.23,.31);
  for(let i=0;i<4;i++)panel('chest','black',s*1.34,12.64+i*.53,-3.15,1.25,.28,.16);
  panel('chest','amber',s*1.34,14.72,-3.15,1.14,.17,.13);
  panel('thigh'+suffix,'black',s*2.34,7.51,1.32,1.56,1.12,.69,.23,s*.12);
  panel(shin,'armor',s*3.24,4.31,-.41,2.63,3.53,3.32,.42,s*.16);
  panel(shin,'navy',s*3.47,3.73,-1.13,2.89,2.2,2.88,.37,s*.16);
  panel(shin,'steel',s*3.47,3.93,-2.51,1.56,1.6,.31,.22,s*.14);
  panel('foot'+suffix,'black',s*3.69,.46,-.14,3.38,.75,5.35,.19);
  panel('foot'+suffix,'navy',s*3.62,1.67,-.65,3.07,2.08,3.54,.36);
  panel('foot'+suffix,'steel',s*3.62,1.39,-2.47,2.17,.24,.21);
  panel('foot'+suffix,'armor',s*3.78,1.02,1.86,3.18,1.2,1.86,.32);
  panel('foot'+suffix,'steel',s*3.78,.86,2.82,2.19,.23,.13);
  panel(shin,'navy',s*3.13,5.04,1.06,2.22,2.27,.94,.43,s*.13);
  panel(shin,'armor',s*3.13,5.04,1.61,1.93,1.94,.33,.35,s*.13);
  panel(shin,'amber',s*3.13,5.14,1.84,1.22,.42,.14,.1,s*.13);
  panel('hand'+suffix,'steel',s*10.22,8.1,2.46,2.12,1.59,1.22,.29,s*.57);
  for(let i=-1;i<=1;i++)
   panel('hand'+suffix,'black',s*(10.24+i*.55),7.96+i*.36,3.08,.56,1.29,.43,.12,s*.57);
  panel(fore,'navy',s*8.61,10.03,1.88,2.87,2.97,1.01,.47,s*.55);
  panel(fore,'black',s*8.61,10.03,2.45,1.96,1.97,.32,.39,s*.55);
  panel(fore,'lens',s*8.61,10.03,2.67,.36,1.43,.12,0,s*.55);
 }
 panel('pelvis','black',0,9.96,1.87,3.87,.84,1.03,.23);
 panel('pelvis','steel',0,9.96,2.42,1.95,.71,.26,.16);
 panel('pelvis','amber',0,9.96,2.59,.99,.19,.12);
 panel('chest','black',0,13.15,2.99,1.66,1.66,.3,.44);
 panel('chest','edge',0,13.15,3.24,1.34,1.34,.19,.37);
 panel('chest','socket',0,13.15,3.39,1.11,1.11,.16,.32);
 panel('chest','lens',0,13.15,3.51,.83,.83,.16,.24);
 panel('chest','lens',0,13.29,-3.16,.23,1.83,.13);
 function build(data){
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(data.pos,3));
  g.setAttribute('color',new THREE.Float32BufferAttribute(data.col,3));
  g.setAttribute('skinIndex',new THREE.Uint16BufferAttribute(data.indices,4));
  g.setAttribute('skinWeight',new THREE.Float32BufferAttribute(data.weights,4));
  if(data===plates){
   g.setAttribute('cyberGlow',new THREE.Float32BufferAttribute(new Float32Array(data.pos.length/3),1));
   g.computeVertexNormals();
  }
  return g;
 }
 return {palette,armor:build(plates),lights:build(lights)};
}
function buildEye(ref,index,palette,u,eyes){
 const e=eyes.getCenter(V()),es=eyes.getSize(V()),r=Math.min(.32,(es.y+.34)/2-.04),z=eyes.max.z+.22,head=index.get('head');
 const pos=[],col=[];
 function add(geo,hex,boost){geo.rotateX(Math.PI/2).rotateZ(Math.PI/8);const p=geo.index?geo.toNonIndexed():geo.clone(),a=p.attributes.position,c=C(hex).multiplyScalar(boost);
  for(let i=0;i<a.count;i++){pos.push(a.getX(i),a.getY(i),a.getZ(i));col.push(c.r,c.g,c.b);}p.dispose();geo.dispose();}
 add(new THREE.CylinderGeometry(r,r,.06,8),palette.colors.eye,1.25);
 const core=new THREE.CylinderGeometry(r*.42,r*.42,.05,8);add(core,'#edffff',1.6);
 // Place: the lens at the slit's centre, the core just in front of it.
 for(let i=0;i<pos.length;i+=3){const isCore=i>=pos.length/2;pos[i+1]+=e.y;pos[i+2]+=z+(isCore?.05:0);}
 const geo=new THREE.BufferGeometry(),n=pos.length/3;
 geo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));geo.setAttribute('color',new THREE.Float32BufferAttribute(col,3));
 geo.setAttribute('skinIndex',new THREE.Uint16BufferAttribute(new Array(n).fill(0).flatMap(()=>[head,0,0,0]),4));geo.setAttribute('skinWeight',new THREE.Float32BufferAttribute(new Array(n).fill(0).flatMap(()=>[1,0,0,0]),4));
 const material=new THREE.MeshBasicMaterial({vertexColors:true,toneMapped:false});
 material.onBeforeCompile=shader=>{Object.assign(shader.uniforms,{uEyeX:u.eyeX,uHeat:u.heat,uHeatColor:{value:C(palette.heatColor)}});
  shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nuniform float uEyeX;').replace('#include <begin_vertex>','#include <begin_vertex>\ntransformed.x+=uEyeX;');
  shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nuniform float uHeat;uniform vec3 uHeatColor;')
   .replace('#include <color_fragment>','#include <color_fragment>\ndiffuseColor.rgb=mix(diffuseColor.rgb,uHeatColor*max(max(diffuseColor.r,diffuseColor.g),diffuseColor.b),uHeat*.98);');};
 material.customProgramCacheKey=()=>'titan-mono-eye';
 const eye=new THREE.SkinnedMesh(geo,material);eye.name='TITAN-06 mono-eye';eye.frustumCulled=false;eye.castShadow=false;
 eye.userData.slide=Math.max(0,(es.x+.4)/2-r-.04);eye.userData.centre=V(0,e.y,z);
 ref.parent.add(eye);eye.bind(ref.skeleton,ref.bindMatrix);
 return eye;
}
