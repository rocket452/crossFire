import * as THREE from './vendor/three.module.js';

// TITAN-06 cyberpunk reskin, applied at load to the Star Fox build (the GLB is unchanged). Everything rides the
// rig, so it follows every clip and the flying rocket fist.
//  1. Armour shader (one material for the whole body and the hardware): the flat palette re-coloured by role
//     (graphite armour, light gunmetal plates, black chrome, magenta lacquer chest, cyan neon trim and horns),
//     panel seams and circuit traces with data pulses projected in bind space (stuck to the armour, no UVs), a
//     system-scan band sweeping up the body, hazard stripes, a city-neon rim light, a glitch flicker on hits and an
//     Overdrive heat shift to red. Per-vertex `cyberAttr` = (glow, traces, visor scan, hazard).
//  2. Hardware: one skinned mesh in the same material: back reactor pack with core, twin exhaust stacks and heat-sink
//     fins; wraparound visor, swept head fins and an antenna; pauldron vent modules; hazard knee guards; power cables
//     from the pack to the shoulders and hips whose skin weights blend along their length so they bend with the limbs.
//  3. Neon kit: light strips ray-projected onto the armour (visor, rings, leg and chest strips) in one draw call.
//  4. Decals and hologram (browser only, drawn on a canvas): TITAN-06 stencils, barcodes and a flickering 巨神
//     banner on the back. Exhaust emitters for the vent FX are exposed for TitanBoss.
export const TITAN_CYBER=Object.freeze({
 armor:'#262d45',black:'#0b0d14',steel:'#7d879e',magenta:'#a0156f',cyan:'#19e6ff',white:'#c8fbff',reactor:'#ff2a5c',lens:'#8ff9ff',
 glow:{magenta:.22,cyan:1.15,white:1.2,reactor:1.4,lens:1.6},traces:{armor:1,black:.6,steel:.25,magenta:.45},neonBoost:2.3,
 traceColor:'#2ff0ff',heatColor:'#ff2a3c',rim:{strength:.24,power:3.4}
});
const C=hex=>new THREE.Color(hex),V=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z);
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
const HASH='float th(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}';
// The shared armour material.
function armourMaterial(u,palette){
 const material=new THREE.MeshStandardMaterial({vertexColors:true,flatShading:true,metalness:.5,roughness:.34});
 material.onBeforeCompile=shader=>{
  Object.assign(shader.uniforms,{uGlow:u.glow,uTime:u.time,uHeat:u.heat,uHit:u.hit,uScanY:u.scanY,uTrace:{value:C(palette.traceColor)},uHeatColor:{value:C(palette.heatColor)},
   uRimA:{value:C('#19e3ff')},uRimB:{value:C('#ff2ad4')},uRim:{value:new THREE.Vector2(palette.rim.strength,palette.rim.power)}});
  shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nattribute vec4 cyberAttr;varying vec4 vCyber;varying vec3 vBindPos;varying vec3 vBindNormal;')
   .replace('#include <begin_vertex>','#include <begin_vertex>\nvCyber=cyberAttr;vBindPos=position;vBindNormal=normal;');
  shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
uniform float uGlow;uniform float uTime;uniform float uHeat;uniform float uHit;uniform float uScanY;uniform vec3 uTrace;uniform vec3 uHeatColor;uniform vec3 uRimA;uniform vec3 uRimB;uniform vec2 uRim;
varying vec4 vCyber;varying vec3 vBindPos;varying vec3 vBindNormal;${HASH}
vec2 cyberPlane(){vec3 n=abs(vBindNormal);return n.y>.6?vBindPos.xz:(n.x>.6?vBindPos.zy:vBindPos.xy);}`)
   .replace('#include <color_fragment>',`#include <color_fragment>
{vec2 p=cyberPlane();
 // Panel seams every 1.6 m (darker grooves).
 vec2 g=abs(fract(p/1.6+.5)-.5)*1.6;float seam=1.-smoothstep(.035,.075,min(g.x,g.y));diffuseColor.rgb*=1.-seam*.55*step(.01,vCyber.y);
 // Hazard stripes.
 float stripe=step(.5,fract((p.x+p.y)*1.25));diffuseColor.rgb=mix(diffuseColor.rgb,mix(vec3(.02),vec3(1.,.78,.06),stripe),vCyber.w);}`)
   .replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
{vec2 p=cyberPlane();vec3 accent=mix(uTrace,uHeatColor,uHeat);
 #ifdef USE_COLOR
 totalEmissiveRadiance+=mix(vColor.rgb,vColor.rgb*.4+uHeatColor*.6*step(.5,vCyber.x),uHeat*.6)*vCyber.x*uGlow;
 #endif
 // Circuit traces: bus lines on a 0.7 m grid, broken into runs of a few cells, with pads at random cells and data
 // pulses travelling along each run.
 vec2 q=p/.7,f=fract(q),cell=floor(q);
 float rowSeed=th(vec2(cell.y,floor(q.x/4.)+.5)),colSeed=th(vec2(cell.x+3.1,floor(q.y/3.)+.5));
 float rowOn=step(.74,rowSeed),colOn=step(.76,colSeed)*(1.-rowOn);
 float lineH=(1.-smoothstep(.022,.05,abs(f.y-.5)*.7))*rowOn,lineV=(1.-smoothstep(.022,.05,abs(f.x-.5)*.7))*colOn;
 float pad=(1.-smoothstep(.055,.09,length(f-.5)*.7))*step(.8,th(cell+1.7))*max(rowOn,colOn);
 float speed=4.+uHeat*5.;
 float pulse=rowOn*pow(.5+.5*sin(q.x*.9-uTime*speed+rowSeed*40.),18.)+colOn*pow(.5+.5*sin(q.y*.9-uTime*speed+colSeed*40.),18.);
 float trace=max(max(lineH,lineV),pad);
 // System scan: a thin band sweeping up the body lights the traces it passes.
 float scan=exp(-pow((vBindPos.y-uScanY)*4.,2.));
 totalEmissiveRadiance+=accent*vCyber.y*(trace*(.14+1.6*pulse+1.4*scan)+scan*.1)*uGlow;
 // Scanner visor: scan lines and a sweeping eye.
 vec3 eye=mix(vec3(1.,.16,.35),uHeatColor,uHeat);
 totalEmissiveRadiance+=eye*vCyber.z*((.35+.15*sin(vBindPos.y*60.))*.8+2.6*exp(-pow((vBindPos.x-.62*sin(uTime*(2.4+uHeat*2.)))*3.2,2.)))*uGlow;
 // Hit glitch.
 totalEmissiveRadiance+=vec3(1.,.15,.8)*uHit*step(.62,th(vec2(floor(vBindPos.y*5.),floor(uTime*28.))))*.9;}`)
   .replace('#include <opaque_fragment>',`{float rimFacing=1.-max(dot(normal,normalize(vViewPosition)),0.);vec3 rimWorld=inverseTransformDirection(normal,viewMatrix);
 outgoingLight+=mix(mix(uRimA,uRimB,smoothstep(-.55,.55,rimWorld.x*.8+rimWorld.z*.45)),uHeatColor,uHeat*.7)*pow(rimFacing,uRim.y)*uRim.x;}
#include <opaque_fragment>`);
 };
 material.customProgramCacheKey=()=>'titan-cyber-armour-v2';
 return material;
}

export function cyberpunkTitan(scene,palette=TITAN_CYBER){
 const meshes=[];scene.traverse(o=>{if(o.isSkinnedMesh)meshes.push(o);});
 const ref=meshes[0],skeleton=ref.skeleton,bones=skeleton.bones,index=new Map(bones.map((b,i)=>[b.name,i]));
 const u={glow:{value:1},time:{value:0},heat:{value:0},hit:{value:0},scanY:{value:0}},counts={};
 const material=armourMaterial(u,palette);
 // ---- 1. Re-colour the Star Fox palette by role and give every primitive the armour material.
 for(const mesh of meshes){
  const g=mesh.geometry,color=g.attributes.color,name=(mesh.material.name||'').toLowerCase();if(!color)continue;
  const n=color.count,col=new Float32Array(n*3),attr=new Float32Array(n*4),c=new THREE.Color();
  const special=/reactor/.test(name)?'reactor':/lens/.test(name)?'lens':null;
  for(let i=0;i<n;i++){
   c.setRGB(color.getX(i),color.getY(i),color.getZ(i)).convertLinearToSRGB();
   const kind=special||role(c.r,c.g,c.b);counts[kind]=(counts[kind]||0)+1;
   const out=C(palette[kind]);col.set([out.r,out.g,out.b],i*3);attr.set([palette.glow[kind]||0,palette.traces[kind]||0,0,0],i*4);
  }
  g.setAttribute('color',new THREE.BufferAttribute(col,3));g.setAttribute('cyberAttr',new THREE.BufferAttribute(attr,4));
  mesh.userData.materialName=mesh.material.name;mesh.material.dispose();mesh.material=material;
 }
 const kit=surfaceKit(ref,meshes);
 const neon=buildNeonKit(ref,kit,palette);
 const {hardware,emitters}=buildHardware(ref,kit,palette,material);
 const decals=typeof document!=='undefined'?buildDecals(ref,kit,u):[];
 // Neon strips shift with the Overdrive heat too.
 neon.material.onBeforeCompile=shader=>{shader.uniforms.uHeat=u.heat;shader.uniforms.uHeatColor={value:C(palette.heatColor)};
  shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nuniform float uHeat;uniform vec3 uHeatColor;')
   .replace('#include <color_fragment>','#include <color_fragment>\ndiffuseColor.rgb=mix(diffuseColor.rgb,uHeatColor*max(max(diffuseColor.r,diffuseColor.g),diffuseColor.b),uHeat*.75);');};
 neon.material.customProgramCacheKey=()=>'titan-neon-heat';
 
 return{uniforms:u,material,neon,hardware,decals,emitters,counts,
  // k scales every glow (idle 1, charge/Taunt/Overdrive brighter, falling to 0 as the wreck goes dark).
  setGlow(k){u.glow.value=k;neon.material.color.setScalar(Math.max(.08,k));for(const d of decals)if(d.material.uniforms?.uPower)d.material.uniforms.uPower.value=k;},
  setHeat(h){u.heat.value=h;},
  hit(amount=1){u.hit.value=Math.min(1,u.hit.value+amount);},
  update(time,dt){u.time.value=time;u.hit.value=Math.max(0,u.hit.value-dt*3.5);u.scanY.value=-4+((time*4.2)%30);
   for(const d of decals)if(d.material.uniforms?.uTime)d.material.uniforms.uTime.value=time;}};
}

// ---- shared: per-bone surfaces (bind pose), box frames and ray projection ---------------------------------------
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
 // Bind-space centre and extents of a bone's part, in model axes (torso parts are axis-aligned).
 const modelBox=name=>{const fr=frames.get(name),b=new THREE.Box3();for(const x of [fr.box.min.x,fr.box.max.x])for(const y of [fr.box.min.y,fr.box.max.y])for(const z of [fr.box.min.z,fr.box.max.z])b.expandByPoint(V(x,y,z).applyMatrix4(fr.bind));return b;};
 return{skeleton,bones,index,frames,surfaces,point,project,dir,modelBox,dispose(){for(const m of surfaces.values()){m.geometry.dispose();m.material.dispose();}}};
}

// ---- neon kit -------------------------------------------------------------------------------------------------
function buildNeonKit(ref,K,palette){
 const pos=[],col=[],skinIndex=[],skinWeight=[];let segments=0;
 function segment(name,a,b,normal,width,thick,hex){
  const d=b.clone().sub(a),len=d.length();if(len<1e-3)return;d.normalize();const side=new THREE.Vector3().crossVectors(normal,d).normalize(),n=new THREE.Vector3().crossVectors(d,side);
  const geo=new THREE.BoxGeometry(len+width*.5,width,thick).toNonIndexed();
  geo.applyMatrix4(new THREE.Matrix4().makeBasis(d,side,n).setPosition(a.clone().add(b).multiplyScalar(.5).addScaledVector(n,thick*.4)));
  const color=C(hex).multiplyScalar(palette.neonBoost),p=geo.attributes.position;
  for(let i=0;i<p.count;i++){pos.push(p.getX(i),p.getY(i),p.getZ(i));col.push(color.r,color.g,color.b);skinIndex.push(K.index.get(name),0,0,0);skinWeight.push(1,0,0,0);}
  segments++;
 }
 function strip(name,from,to,face,hex,{width=.18,thick=.1,steps=6}={}){
  if(!K.frames.has(name))return;const normal=K.dir(name,face),hits=[];
  for(let i=0;i<=steps;i++){const t=i/steps,h=K.project(name,K.point(name,{u:(from.u??0)+((to.u??0)-(from.u??0))*t,f:(from.f??0)+((to.f??0)-(from.f??0))*t,s:(from.s??0)+((to.s??0)-(from.s??0))*t}),normal);if(h)hits.push(h.p);}
  for(let i=0;i+1<hits.length;i++)segment(name,hits[i],hits[i+1],normal,width,thick,hex);
 }
 function pad(name,at,face,hex,size=.45){if(!K.frames.has(name))return;const normal=K.dir(name,face),h=K.project(name,K.point(name,at),normal);if(!h)return;
  const t=new THREE.Vector3().crossVectors(normal,Math.abs(normal.y)<.9?V(0,1,0):V(1,0,0)).normalize();segment(name,h.p.clone().addScaledVector(t,-size/2),h.p.clone().addScaledVector(t,size/2),normal,size*.6,.1,hex);}
 function ring(name,u,hex,{count=12,width=.22}={}){
  if(!K.frames.has(name))return;const fr=K.frames.get(name),centre=K.point(name,{u}),hits=[];
  for(let k=0;k<count;k++){const a=k/count*Math.PI*2,radial=fr.dirs.f.clone().multiplyScalar(Math.cos(a)).addScaledVector(fr.dirs.s,Math.sin(a)).normalize(),h=K.project(name,centre,radial);if(h)hits.push({p:h.p,n:radial});}
  for(let k=0;k<hits.length;k++){const a=hits[k],b=hits[(k+1)%hits.length];segment(name,a.p,b.p,a.n.clone().add(b.n).normalize(),width,.1,hex);}
 }
 const Cy=palette.cyan,M='#ff2bd6',R=palette.reactor;
 strip('head',{u:.95,f:-.6},{u:.95,f:.8},'u',M,{width:.16});
 for(const s of [-.66,.66])strip('chest',{u:-.55,s},{u:.55,s},'f',Cy);
 strip('chest',{u:-.8,s:-.7},{u:-.8,s:.7},'f',M,{steps:10});
 strip('pelvis',{u:.45,s:-.8},{u:.45,s:.8},'f',Cy,{steps:10});for(const s of [-1,1])pad('pelvis',{u:.15,s},s>0?'s':'-s',M,.7);
 for(const side of ['L','R']){
  strip('upper_arm'+side,{u:.6,f:-.75},{u:.6,f:.75},'s',M,{width:.2,steps:8});
  for(const u of [-.4,.4])ring('forearm'+side,u,Cy);
  pad('hand'+side,{u:.5},'f',R,.6);
  strip('thigh'+side,{u:-.6},{u:.6},'s',M);
  strip('shin'+side,{u:-.7},{u:.4},'f',Cy,{width:.22});
  strip('foot'+side,{u:-.1,s:-.55},{u:-.1,s:.55},'f',Cy,{width:.22});
 }
 const geo=new THREE.BufferGeometry();
 geo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));geo.setAttribute('color',new THREE.Float32BufferAttribute(col,3));
 geo.setAttribute('skinIndex',new THREE.Uint16BufferAttribute(skinIndex,4));geo.setAttribute('skinWeight',new THREE.Float32BufferAttribute(skinWeight,4));
 const neon=new THREE.SkinnedMesh(geo,new THREE.MeshBasicMaterial({vertexColors:true,toneMapped:false}));
 neon.name='TITAN-06 neon kit';neon.frustumCulled=false;neon.castShadow=false;neon.userData.segments=segments;
 ref.parent.add(neon);neon.bind(K.skeleton,ref.bindMatrix);
 return neon;
}

// ---- hardware -----------------------------------------------------------------------------------------------
// Parts are built in bind space (model space at the rest pose) and skinned to their bone; cables blend between two.
function buildHardware(ref,K,palette,material){
 const pos=[],nor=[],col=[],attr=[],skinIndex=[],skinWeight=[];
 const color=(hex,glow=0,trace=0,scan=0,hazard=0)=>({c:C(hex),a:[glow,trace,scan,hazard]});
 const ARMOR=color(palette.armor,0,1),PLATE=color(palette.steel,0,.4),DARK=color(palette.black,0,.3),
  CYAN=color(palette.cyan,1.3),MAG=color('#ff2bd6',1.2),CORE=color('#ff3fd8',2.2),VISOR=color('#120810',0,0,1),HAZARD=color('#000000',0,0,0,1),RED=color('#ff2a3c',2.4);
 function add(geo,matrix,bone,look,weights=null){
  const g=geo.index?geo.toNonIndexed():geo.clone();g.applyMatrix4(matrix);g.computeVertexNormals();
  const p=g.attributes.position,n=g.attributes.normal;
  for(let i=0;i<p.count;i++){
   pos.push(p.getX(i),p.getY(i),p.getZ(i));nor.push(n.getX(i),n.getY(i),n.getZ(i));col.push(look.c.r,look.c.g,look.c.b);attr.push(...look.a);
   if(weights){const [a,b,t]=weights(i,p);skinIndex.push(K.index.get(a),K.index.get(b),0,0);skinWeight.push(1-t,t,0,0);}
   else{skinIndex.push(K.index.get(bone),0,0,0);skinWeight.push(1,0,0,0);}
  }
 }
 const M=(x,y,z,{rx=0,ry=0,rz=0,sx=1,sy=1,sz=1}={})=>new THREE.Matrix4().compose(V(x,y,z),new THREE.Quaternion().setFromEuler(new THREE.Euler(rx,ry,rz,'YXZ')),V(sx,sy,sz));
 const box=(w,h,d)=>new THREE.BoxGeometry(w,h,d),hex=(r,h)=>new THREE.CylinderGeometry(r,r,h,6),prism=(r,h,n=6)=>new THREE.CylinderGeometry(r,r*.92,h,n);
 const chest=K.modelBox('chest'),head=K.modelBox('head'),cz=chest.min.z,top=chest.max.y;
 // Back reactor pack.
 const packY=(chest.min.y+top)/2+.6,packZ=cz-.75;
 add(box(4.6,4.2,1.5),M(0,packY,packZ),'chest',ARMOR);
 add(box(4.9,.5,1.7),M(0,packY+2.2,packZ),'chest',PLATE);add(box(4.9,.4,1.7),M(0,packY-2.15,packZ),'chest',DARK);
 add(prism(1.05,.5,6),M(0,packY+.2,packZ-.82,{rx:Math.PI/2}),'chest',DARK);
 add(prism(.72,.62,6),M(0,packY+.2,packZ-.86,{rx:Math.PI/2}),'chest',CORE);
 add(new THREE.TorusGeometry(1.15,.09,4,12),M(0,packY+.2,packZ-1.12),'chest',CYAN);
 for(const s of [-1,1]){add(box(1.15,3.4,.18),M(s*1.75,packY,packZ-.8),'chest',PLATE);add(box(.12,2.6,.08),M(s*1.75,packY-.1,packZ-.92),'chest',MAG);
  for(let k=0;k<4;k++)add(box(.8,.1,.1),M(s*1.75,packY-1.2+k*.32,packZ-.9),'chest',DARK);}
 add(box(3.2,.5,.2),M(0,packY-1.6,packZ-.82),'chest',HAZARD);
 // Heat-sink fins down both sides, with cyan edges.
 for(const s of [-1,1])for(let k=0;k<5;k++){const y=packY-1.3+k*.62;add(box(.7,.14,1.3),M(s*2.62,y,packZ),'chest',PLATE);add(box(.08,.06,1.3),M(s*2.98,y+.04,packZ),'chest',CYAN);}
 // Twin exhaust stacks rising behind the shoulders, glowing caps; emitter points at the tips.
 const emitters=[];
 for(const s of [-1,1]){
  const base=V(s*1.45,packY+1.9,packZ-.15),tilt=.22,len=3.6,axis=V(0,Math.cos(tilt),-Math.sin(tilt)),mid=base.clone().addScaledVector(axis,len/2),tip=base.clone().addScaledVector(axis,len);
  add(prism(.46,len,6),M(mid.x,mid.y,mid.z,{rx:-tilt}),'chest',ARMOR);
  add(prism(.56,.5,6),M(base.x,base.y+.3,base.z,{rx:-tilt}),'chest',PLATE);
  add(prism(.4,.22,6),M(tip.x,tip.y,tip.z,{rx:-tilt}),'chest',MAG);
  for(const k of [.3,.62])add(new THREE.TorusGeometry(.49,.06,3,6),M(...base.clone().addScaledVector(axis,len*k).toArray(),{rx:Math.PI/2-tilt}),'chest',CYAN);
  emitters.push({bone:'chest',point:tip.clone().addScaledVector(axis,.35)});
 }
 // Head: a scanner slit across the red eyes (a sweeping light), a dark brow bar and an antenna with a red beacon.
 const headMesh=K.surfaces.get('head'),ray=new THREE.Raycaster(),cast=(from,dir)=>{ray.set(from,dir);ray.far=40;return ray.intersectObject(headMesh,false)[0]?.point;};
 const eyeY=16.64,face=cast(V(0,eyeY,12),V(0,0,-1))||V(0,eyeY,1.4);
 add(box(1.9,.24,.16),M(0,eyeY,face.z+.06),'head',VISOR);add(box(2.2,.16,.3),M(0,eyeY+.25,face.z),'head',DARK);add(box(2.2,.12,.3),M(0,eyeY-.21,face.z),'head',DARK);
 const dome=cast(V(.45,30,-.5),V(0,-1,0))||V(.45,17.4,-.5);
 add(new THREE.CylinderGeometry(.04,.08,2.6,5),M(dome.x,dome.y+1.2,dome.z-.3,{rx:-.25}),'head',DARK);
 add(box(.3,.18,.3),M(dome.x,dome.y+.05,dome.z),'head',PLATE);
 add(new THREE.OctahedronGeometry(.2),M(dome.x,dome.y+2.5,dome.z-.62),'head',RED);
 // Pauldron vent modules (on top of each shoulder) and hazard knee guards.
 for(const side of ['L','R']){
  const arm='upper_arm'+side,up=V(0,1,0),hit=K.project(arm,K.point(arm,{u:.55}),up);
  if(hit){const s=side==='L'?1:-1;add(box(1.8,.55,1.6),M(hit.p.x,hit.p.y+.15,hit.p.z,{rz:-s*.18}),arm,ARMOR);
   for(let k=0;k<3;k++)add(box(1.4,.08,.14),M(hit.p.x,hit.p.y+.46,hit.p.z-.45+k*.45,{rz:-s*.18}),arm,MAG);}
  const shin='shin'+side,fr=K.frames.get(shin);
  if(fr){const n=K.dir(shin,'f'),h=K.project(shin,K.point(shin,{u:.82}),n);
   if(h){const q=new THREE.Quaternion().setFromUnitVectors(V(0,0,1),n);add(box(1.9,1.4,.35),new THREE.Matrix4().compose(h.p.clone().addScaledVector(n,.15),q,V(1,1,1)),shin,HAZARD);}}
  // Thigh pistons (chrome-ish plates) on the outside of each thigh.
  const thigh='thigh'+side;if(K.frames.has(thigh)){const n=K.dir(thigh,'s'),a=K.project(thigh,K.point(thigh,{u:.55}),n),b=K.project(thigh,K.point(thigh,{u:-.5}),n);
   if(a&&b){const d=b.p.clone().sub(a.p),len=d.length(),q=new THREE.Quaternion().setFromUnitVectors(V(0,1,0),d.clone().normalize());
    add(new THREE.CylinderGeometry(.22,.22,len,6),new THREE.Matrix4().compose(a.p.clone().add(b.p).multiplyScalar(.5).addScaledVector(n,.32),q,V(1,1,1)),thigh,PLATE);}}
 }
 // Power cables: pack to shoulders and pack to hips; weights blend along the cable so it bends with the limb.
 function cable(from,fromBone,to,toBone,sag,radius=.17,look=DARK){
  const pts=[];for(let i=0;i<=10;i++){const t=i/10;pts.push(from.clone().lerp(to,t).add(V(0,-sag*4*t*(1-t),-.25*Math.sin(Math.PI*t))));}
  const curve=new THREE.CatmullRomCurve3(pts),geo=new THREE.TubeGeometry(curve,14,radius,5,false);
  const total=from.distanceTo(to);
  add(geo,new THREE.Matrix4(),fromBone,look,(i,p)=>{const v=V(p.getX(i),p.getY(i),p.getZ(i)),t=THREE.MathUtils.clamp(v.distanceTo(from)/total,0,1);return[fromBone,toBone,THREE.MathUtils.smoothstep(t,.15,.85)];});
 }
 for(const side of ['L','R']){
  const s=side==='L'?1:-1,arm='upper_arm'+side,back=K.project(arm,K.point(arm,{u:.2}),V(0,0,-1));
  if(back)cable(V(s*2.1,packY+1.4,packZ-.2),'chest',back.p.clone().add(V(0,0,-.1)),arm,.9);
  const hip=K.modelBox('pelvis');cable(V(s*1.6,packY-2.1,packZ+.1),'chest',V(s*1.9,hip.max.y-.9,hip.min.z-.1),'pelvis',.6,.15,PLATE);
 }
 const geo=new THREE.BufferGeometry();
 geo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));geo.setAttribute('normal',new THREE.Float32BufferAttribute(nor,3));
 geo.setAttribute('color',new THREE.Float32BufferAttribute(col,3));geo.setAttribute('cyberAttr',new THREE.Float32BufferAttribute(attr,4));
 geo.setAttribute('skinIndex',new THREE.Uint16BufferAttribute(skinIndex,4));geo.setAttribute('skinWeight',new THREE.Float32BufferAttribute(skinWeight,4));
 const hardware=new THREE.SkinnedMesh(geo,material);hardware.name='TITAN-06 cyber hardware';hardware.frustumCulled=false;hardware.castShadow=true;hardware.receiveShadow=true;
 ref.parent.add(hardware);hardware.bind(K.skeleton,ref.bindMatrix);
 // Emitters follow their bone: an Object3D child at the bind-space point.
 const anchors=emitters.map(e=>{const bone=K.bones[K.index.get(e.bone)],o=new THREE.Object3D();o.name='TITAN-06 exhaust';
  o.position.copy(e.point.clone().applyMatrix4(K.skeleton.boneInverses[K.index.get(e.bone)]));bone.add(o);return o;});
 return{hardware,emitters:anchors};
}

// ---- decals and hologram (canvas; browser only) -------------------------------------------------------------------
function decalAtlas(){
 const canvas=document.createElement('canvas');canvas.width=1024;canvas.height=512;const g=canvas.getContext('2d');g.clearRect(0,0,1024,512);
 // [0,0,512,256] stencil name.
 g.fillStyle='#f2f6ff';g.font='900 112px "Arial Black",Impact,sans-serif';g.textAlign='center';g.textBaseline='middle';g.fillText('TITAN-06',256,108);
 g.font='700 30px monospace';g.fillStyle='#ffd21a';g.fillText('MIL-SPEC // SECTOR 0',256,200);g.fillRect(40,226,432,10);
 // [512,0,256,512] vertical kanji banner.
 g.fillStyle='#7ff8ff';g.font='900 190px sans-serif';g.fillText('巨',640,128);g.fillText('神',640,330);g.font='800 70px monospace';g.fillStyle='#ff4fe0';g.fillText('06',640,462);
 // [768,0,256,256] barcode.
 g.fillStyle='#f2f6ff';let x=790;for(let i=0;i<28;i++){const w=2+((i*7)%5)*2;if(i%3!==1)g.fillRect(x,24,w,150);x+=w+3;}
 g.font='700 30px monospace';g.fillText('NK-0617',896,214);
 // [768,256,256,256] warning sign.
 g.strokeStyle='#ffd21a';g.lineWidth=16;g.beginPath();g.moveTo(896,284);g.lineTo(1000,470);g.lineTo(792,470);g.closePath();g.stroke();
 g.fillStyle='#ffd21a';g.font='900 120px sans-serif';g.fillText('!',896,400);
 const tex=new THREE.CanvasTexture(canvas);tex.colorSpace=THREE.SRGBColorSpace;tex.anisotropy=4;return tex;
}
function buildDecals(ref,K,u){
 const atlas=decalAtlas(),out=[];
 const paint=new THREE.MeshBasicMaterial({map:atlas,transparent:true,alphaTest:.25,toneMapped:false,polygonOffset:true,polygonOffsetFactor:-3,color:C('#ffffff').multiplyScalar(1.25)});
 const holo=new THREE.ShaderMaterial({uniforms:{map:{value:atlas},uTime:u.time,uHeat:u.heat,uPower:{value:1}},transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,side:THREE.DoubleSide,
  vertexShader:'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader:`uniform sampler2D map;uniform float uTime;uniform float uHeat;uniform float uPower;varying vec2 vUv;
float h(float x){return fract(sin(x*91.7)*43758.5);}
void main(){float row=floor(vUv.y*60.);vec2 uv=vUv;uv.x+=(h(row+floor(uTime*14.))-.5)*.04*step(.93,h(floor(uTime*6.)));
 vec4 t=texture2D(map,uv);float scan=.7+.3*sin(vUv.y*300.-uTime*10.);float flick=.85+.15*step(.5,h(floor(uTime*20.)));
 vec3 c=mix(t.rgb,vec3(1.,.2,.3)*length(t.rgb),uHeat*.8);gl_FragColor=vec4(c*t.a*scan*flick*1.6*uPower,1.);}`});
 const region=(x,y,w,h)=>[x/1024,1-(y+h)/512,(x+w)/1024,1-y/512];
 function decal(boneName,at,face,size,uv,material,offset=.08){
  if(!K.frames.has(boneName))return;const n=K.dir(boneName,face),h=K.project(boneName,K.point(boneName,at),n);if(!h)return;
  const geo=new THREE.PlaneGeometry(size[0],size[1]),a=geo.attributes.uv;for(let i=0;i<a.count;i++)a.setXY(i,a.getX(i)?uv[2]:uv[0],a.getY(i)?uv[3]:uv[1]);
  const up=Math.abs(n.y)>.9?V(0,0,1):V(0,1,0),x=new THREE.Vector3().crossVectors(up,n).normalize(),y=new THREE.Vector3().crossVectors(n,x);
  const world=new THREE.Matrix4().makeBasis(x,y,n).setPosition(h.p.clone().addScaledVector(n,offset));
  const bone=K.bones[K.index.get(boneName)],local=K.skeleton.boneInverses[K.index.get(boneName)].clone().multiply(world);
  const mesh=new THREE.Mesh(geo,material);mesh.name='TITAN-06 decal';mesh.matrixAutoUpdate=false;mesh.matrix.copy(local);mesh.frustumCulled=false;bone.add(mesh);out.push(mesh);
 }
 for(const side of ['L','R'])decal('upper_arm'+side,{u:.15},'s',[2.6,1.3],region(0,0,512,256),paint,.06);
 for(const side of ['L','R'])decal('thigh'+side,{u:.1,f:.3},'f',[1.1,1.1],region(768,0,256,256),paint,.06);
 for(const side of ['L','R'])decal('forearm'+side,{u:.05},'s',[.9,.9],region(768,256,256,256),paint,.06);
 // The holographic banner hovers just off the back of the reactor pack.
 const chest=K.modelBox('chest'),bone=K.bones[K.index.get('chest')];
 const banner=new THREE.Mesh(new THREE.PlaneGeometry(1.25,2.5),holo);{const a=banner.geometry.attributes.uv,uv=region(512,0,256,512);for(let i=0;i<a.count;i++)a.setXY(i,a.getX(i)?uv[2]:uv[0],a.getY(i)?uv[3]:uv[1]);}
 const world=new THREE.Matrix4().makeRotationY(Math.PI).setPosition(0,(chest.min.y+chest.max.y)/2+.6+3.9,chest.min.z-1.55);
 banner.matrixAutoUpdate=false;banner.matrix.copy(K.skeleton.boneInverses[K.index.get('chest')].clone().multiply(world));banner.name='TITAN-06 hologram';banner.frustumCulled=false;banner.renderOrder=6;bone.add(banner);out.push(banner);
 return out;
}
