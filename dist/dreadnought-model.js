import * as THREE from './vendor/three.module.js';
import {glowBillboard} from './lightning-kit.js?v=r378x';
import {mergeGeometries} from './vendor/BufferGeometryUtils.js';
// DREADNOUGHT battleship: Quaternius' "Imperial" capital ship (CC0) in the game's cyberpunk palette, with
// working hardware added on: four ventral twin turrets, two dorsal VLS missile blocks with hatches, a keel ion
// cannon that pitches onto its target, ventral hangar doors, main and lift thrusters and running lights.
// The source atlas is the pack's purple variant: a shader maps its greys onto the navy/steel ramp the TITAN-06
// skin uses and turns its purple trim into magenta neon.
export const DREADNOUGHT_LOOK=Object.freeze({
 shadow:'#181a33',armor:'#2a2e58',steel:'#4a518e',pale:'#a8b0e4',neonBase:'#3a0f32',
 neon:'#ff2a9a',hot:'#ffd6ef',cyan:'#3ff0ff',rim:'#5fd8ff',hardware:'#20244a',hardwareSteel:'#3d4478',
 // Neon: trim lines (lineGlow) and panel interiors (panelGlow); edgeTexels is how far (in 1024 px texels) a
 // texel looks for the edge of its purple patch. selfLit keeps the dark hull readable against a night sky.
 lineGlow:1.6,panelGlow:.12,edgeTexels:3.5,selfLit:.14,rimGlow:.22,warn:'#ff3a2a'
});
// Hull hardpoints in source units (bow +z, keel y about -1.2, deck y 1.25). `centre` is the source z the hull is
// centred on. Hit boxes are [centre, half extents] in the same units.
export const HARDPOINTS=Object.freeze({
 centre:2.6,
 turrets:[{id:'turret-fl',at:[-1.75,-1.15,6.2]},{id:'turret-fr',at:[1.75,-1.15,6.2]},{id:'turret-al',at:[-2.6,-1.2,-4.85]},{id:'turret-ar',at:[2.6,-1.2,-4.85]}],
 vls:[{x:-1.2,z:4.7},{x:1.2,z:4.7}],
 // One dorsal gatling on the rear deck (it only guards the back half of the upper hull).
 gatlings:[{id:'gatling-a',at:[0,3.1,-5.7]}], // raised on a pylon so it can see over the bridge to the foredeck
 vlsSize:[.9,.22,2.6],
 hangar:{z:[-4.3,-1.5],x:1.3,y:-1.21,launch:[0,-1.9,-2.9]},
 cannon:{hinge:[0,-1.5,7.4],length:3.1},
 engines:[{at:[0,-.25,-6.7],size:[2.6,1.3],main:true},{at:[-3.3,-.15,-6.7],size:[.95,1.6]},{at:[3.3,-.15,-6.7],size:[.95,1.6]}],
 lifts:[[-2.35,-1.16,7.4],[2.35,-1.16,7.4],[-3.3,-1.16,-5.6],[3.3,-1.16,-5.6]],
 lights:[{at:[-3.9,.45,-1.2],color:'#ff2a3c'},{at:[3.9,.45,-1.2],color:'#3ff0ff'},{at:[0,-.12,11.9],color:'#ffffff'},{at:[0,2.05,-1],color:'#ff2a9a'}],
 boxes:{
  hull:[[0,.05,4.6,2.85,1.2,3.6],[0,.1,-1,3.86,1.3,1.7],[0,.05,-4.9,3.86,1.25,1.8]],
  prow:[[0,.45,10.1,2.19,.45,1.8]],
  bridge:[[0,1.6,-1,.95,.45,.95]],
  engine:[[0,-.2,-6.45,3.86,1.1,.32]],
  cannon:[[0,-1.6,6.6,.55,.42,2.8]],
  hangar:[[0,-1.4,-2.9,1.3,.3,1.45]]
 }
});
const additive={transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,toneMapped:false};
const UP=new THREE.Vector3(0,1,0);
// Rounded-rectangle glow for thruster mouths and lift pads (uv space), brightness from `level`.
function mouthMaterial(color,core){
 return new THREE.ShaderMaterial({uniforms:{color:{value:new THREE.Color(color)},core:{value:new THREE.Color(core)},level:{value:1},time:{value:0}},side:THREE.DoubleSide,...additive,
  vertexShader:`varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader:`varying vec2 vUv;uniform vec3 color;uniform vec3 core;uniform float level;uniform float time;void main(){
   vec2 q=abs(vUv-.5)*2.;float d=max(q.x,q.y);float edge=1.-smoothstep(.55,1.,d);float hot=1.-smoothstep(.0,.6,length(q));
   float flick=.92+.08*sin(time*61.+vUv.x*9.);vec3 c=(color*edge*.9+core*hot*.8)*level*flick;gl_FragColor=vec4(c,max(edge,hot)*min(1.,level));}`});
}
// Exhaust plume: open cone fading along its length (uv.y 0 at the mouth).
function plumeMaterial(color){
 return new THREE.ShaderMaterial({uniforms:{color:{value:new THREE.Color(color)},level:{value:1},time:{value:0}},side:THREE.DoubleSide,...additive,
  vertexShader:`varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader:`varying vec2 vUv;uniform vec3 color;uniform float level;uniform float time;void main(){
   float a=pow(vUv.y,1.6)*(.75+.25*sin(vUv.x*31.4+time*40.))*level;gl_FragColor=vec4(color*a,a);}`});
}
// VLS cell grid seen when the hatches are open.
function cellsMaterial(){
 return new THREE.ShaderMaterial({uniforms:{level:{value:0},time:{value:0}},...additive,
  vertexShader:`varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader:`varying vec2 vUv;uniform float level;uniform float time;void main(){
   vec2 g=fract(vUv*vec2(2.,5.));float cell=smoothstep(.08,.16,g.x)*smoothstep(.92,.84,g.x)*smoothstep(.08,.16,g.y)*smoothstep(.92,.84,g.y);
   float ring=cell*(1.-smoothstep(.15,.5,length(g-.5)));vec3 c=mix(vec3(1.,.16,.6),vec3(1.,.85,.95),ring)*(cell*.6+ring)*level*(.85+.15*sin(time*20.));
   gl_FragColor=vec4(c,cell*level);}`});
}
// Hangar interior: cyan guide strips and a red launch light.
function bayMaterial(){
 return new THREE.ShaderMaterial({uniforms:{level:{value:0},time:{value:0}},side:THREE.DoubleSide,...additive,
  vertexShader:`varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader:`varying vec2 vUv;uniform float level;uniform float time;void main(){
   float strips=smoothstep(.08,0.,abs(fract(vUv.x*3.)-.5)-.4);float chase=step(.6,fract(vUv.y*6.-time*1.5));
   float lamp=1.-smoothstep(.0,.22,length(vUv-vec2(.5,.5)));vec3 c=vec3(.25,.95,1.)*strips*(.35+.65*chase)+vec3(1.,.15,.1)*lamp*(.6+.4*sin(time*9.));
   gl_FragColor=vec4(c*level,level*max(strips,lamp));}`});
}
// The hull: the source texture recoloured. Greys follow the shadow-armor-steel-pale ramp by brightness; purple
// trim becomes magenta neon (emissive, scaled by uGlow). uHeat reddens and flickers the neon as the hull fails;
// uHit flashes the hull white-pink when damage lands.
function hullMaterial(source){
 const L=DREADNOUGHT_LOOK,m=new THREE.MeshStandardMaterial({map:source.map,roughness:.56,metalness:.34,side:THREE.DoubleSide});
 const u={uShadow:{value:new THREE.Color(L.shadow)},uArmor:{value:new THREE.Color(L.armor)},uSteel:{value:new THREE.Color(L.steel)},uPale:{value:new THREE.Color(L.pale)},
  uNeonBase:{value:new THREE.Color(L.neonBase)},uNeon:{value:new THREE.Color(L.neon)},uRim:{value:new THREE.Color(L.rim)},uGlow:{value:1},uHeat:{value:0},uHit:{value:0},uTime:{value:0}};
 m.userData.uniforms=u;
 m.onBeforeCompile=s=>{
  Object.assign(s.uniforms,u);
  s.fragmentShader=s.fragmentShader.replace('void main() {',`uniform vec3 uShadow,uArmor,uSteel,uPale,uNeonBase,uNeon,uRim;uniform float uGlow,uHeat,uHit,uTime;
float dnPurple(vec3 t){float mx=max(t.r,max(t.g,t.b)),mn=min(t.r,min(t.g,t.b));float sat=(mx-mn)/max(mx,1e-3);
 return smoothstep(.34,.62,sat)*smoothstep(.0,.04,t.b-t.g)*smoothstep(.01,.04,mx);}
void main() {`).replace('#include <map_fragment>',`#include <map_fragment>
  float dnAccent=0.,dnLine=0.;
  #ifdef USE_MAP
  {
   vec3 t=diffuseColor.rgb;dnAccent=dnPurple(t);
   // Trim lines and panel outlines glow; the inside of a large purple panel stays a deep plum.
   float o=${(L.edgeTexels/1024).toFixed(5)},inside=1.;
   inside*=dnPurple(texture2D(map,vMapUv+vec2(o,0.)).rgb);inside*=dnPurple(texture2D(map,vMapUv-vec2(o,0.)).rgb);
   inside*=dnPurple(texture2D(map,vMapUv+vec2(0.,o)).rgb);inside*=dnPurple(texture2D(map,vMapUv-vec2(0.,o)).rgb);
   dnLine=dnAccent*(1.-smoothstep(.2,.8,inside));
   float l=pow(clamp(dot(t,vec3(.2126,.7152,.0722)),0.,1.),1./2.2);
   vec3 ramp=l<.3?mix(uShadow,uArmor,l/.3):l<.62?mix(uArmor,uSteel,(l-.3)/.32):mix(uSteel,uPale,(l-.62)/.38);
   diffuseColor.rgb=mix(ramp,uNeonBase,dnAccent);
  }
  #else
  diffuseColor.rgb=uArmor;
  #endif`).replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
  {float flick=1.-uHeat*(.5+.5*step(.55,fract(sin(floor(uTime*13.))*43758.5)));
   vec3 neon=mix(uNeon,vec3(1.,.12,.06),uHeat*.8);
   float rim=pow(1.-clamp(abs(dot(normalize(vViewPosition),normal)),0.,1.),3.);
   totalEmissiveRadiance+=neon*(dnLine*${L.lineGlow.toFixed(2)}+(dnAccent-dnLine)*${L.panelGlow.toFixed(2)})*uGlow*flick
    +diffuseColor.rgb*${L.selfLit.toFixed(2)}+uRim*rim*${L.rimGlow.toFixed(2)}+vec3(1.,.55,.8)*uHit*.35;}`);
 };
 m.customProgramCacheKey=()=>'dreadnought-hull-v2';
 return m;
}
// Shared geometry cache: the same part (gun barrel, housing, ...) is built for every turret and ship, so identical shapes share one buffer.
const GEO=new Map();
function geo(Type,...args){const key=Type.name+':'+args.join(',');let g=GEO.get(key);if(!g){g=new Type(...args);GEO.set(key,g);}return g;}
function geoX(Type,...args){const key=Type.name+':'+args.join(',')+':rx';let g=GEO.get(key);if(!g){g=new Type(...args).rotateX(Math.PI/2);GEO.set(key,g);}return g;}
function solid(color,{metal=.45,rough=.5,emissive=null,intensity=0}={}){
 return new THREE.MeshStandardMaterial({color,metalness:metal,roughness:rough,flatShading:true,...(emissive?{emissive,emissiveIntensity:intensity}:{})});
}
// Merges sibling meshes that share one material object (and render flags) into a single mesh: fewer draws, same pixels.
// Materials are shared, not cloned, so anything that later recolours them (heat, damage) still reaches every part.
// `keep` lists meshes other code refers to individually; those stay separate.
function mergeSiblings(group,keep=[]){
 const held=new Set(keep),byKey=new Map();
 for(const mesh of [...group.children]){
  if(!mesh.isMesh||held.has(mesh)||mesh.children.length||!mesh.visible||Array.isArray(mesh.material)||mesh.material.isShaderMaterial)continue;
  const g=mesh.geometry,key=[mesh.material.uuid,mesh.castShadow,mesh.receiveShadow,mesh.renderOrder,mesh.frustumCulled,!!g.index,Object.keys(g.attributes).sort().join()].join('|');
  if(!byKey.has(key))byKey.set(key,[]);byKey.get(key).push(mesh);
 }
 for(const parts of byKey.values()){
  if(parts.length<2)continue;const first=parts[0];
  const merged=new THREE.Mesh(mergeGeometries(parts.map(m=>{m.updateMatrix();return m.geometry.clone().applyMatrix4(m.matrix);})),first.material);
  Object.assign(merged,{castShadow:first.castShadow,receiveShadow:first.receiveShadow,renderOrder:first.renderOrder,frustumCulled:first.frustumCulled,name:'merged parts'});
  for(const m of parts)group.remove(m);group.add(merged);
 }
}
function octagon(radius,height,segments=8){const key='oct:'+[radius,height,segments].join(',');let g=GEO.get(key);if(!g){g=new THREE.CylinderGeometry(radius,radius*1.08,height,segments);g.rotateY(Math.PI/segments);GEO.set(key,g);}return g;}
function plumeGeo(rTop,rBot,rx=0){const key='plume:'+[rTop,rBot,rx].join(',');let g=GEO.get(key);if(!g){g=new THREE.CylinderGeometry(rTop,rBot,1,12,1,true);g.translate(0,-.5,0);if(rx)g.rotateX(rx);GEO.set(key,g);}return g;}

export class DreadnoughtModel {
 constructor(gltf,config){
  const L=DREADNOUGHT_LOOK,H=HARDPOINTS,S=config.scale;
  this.config=config;this.scale=S;this.time=0;
  this.root=new THREE.Group();this.root.name='DREADNOUGHT battleship';this.root.rotation.order='YXZ';
  this.body=new THREE.Group();this.body.rotation.order='YXZ';this.root.add(this.body);
  this.hull=new THREE.Group();this.hull.scale.setScalar(S);this.hull.position.z=-H.centre*S;this.body.add(this.hull);
  const scene=gltf.scene;this.hull.add(scene);this.meshes=[];
  scene.traverse(o=>{if(!o.isMesh)return;const old=o.material;o.material=hullMaterial(old);o.castShadow=o.receiveShadow=false;if(o.isSkinnedMesh)o.frustumCulled=false;this.meshes.push(o);});
  if(!this.meshes.length)throw Error('DREADNOUGHT model has no mesh');
  this.hullMaterial=this.meshes[0].material;
  this.mat={dark:solid(L.hardware),steel:solid(L.hardwareSteel,{metal:.5,rough:.42}),
   lens:new THREE.MeshBasicMaterial({color:L.neon,toneMapped:false}),cyan:new THREE.MeshBasicMaterial({color:L.cyan,toneMapped:false}),
   hot:new THREE.MeshBasicMaterial({color:L.hot,toneMapped:false}),
   char:solid('#0c0c0d',{metal:.05,rough:1})};
  this.cellsMat=cellsMaterial();
  this.turrets=H.turrets.map(t=>this.buildTurret(t));this.gatlings=H.gatlings.map(g=>this.buildGatling(g));
  this.vls=H.vls.map(v=>this.buildVLS(v));
  this.buildHangar();this.buildCannon();this.buildEngines();this.buildLights();
  this.hatch=0;this.bay=0;this.cellsMat.visible=false;this.hangar.bay.material.visible=false;
 }
 // A destroyed weapon is burnt black: every lit or coloured part of it turns matte charcoal (nothing glows), and revive restores it.
 char(root){root.traverse(o=>{if(!o.isMesh||o.material.isShaderMaterial)return;o.userData.live??=o.material;o.material=this.mat.char;});}
 unchar(root){root.traverse(o=>{if(o.isMesh&&o.userData.live){o.material=o.userData.live;o.userData.live=null;}});}
 // ---- hardware -----------------------------------------------------------------
 // Ventral twin turret hanging from the keel: a mount, a yawing octagonal housing and pitching twin barrels.
 buildTurret({id,at}){
  const mount=new THREE.Group();mount.position.set(...at);this.hull.add(mount);
  const collar=new THREE.Mesh(octagon(.5,.16),this.mat.steel);collar.position.y=-.06;mount.add(collar);
  const yaw=new THREE.Group();yaw.position.y=-.2;mount.add(yaw);
  const housing=new THREE.Mesh(octagon(.42,.34),this.mat.dark);housing.position.y=-.1;yaw.add(housing);
  const lens=new THREE.Mesh(geo(THREE.BoxGeometry,.5,.07,.05),this.mat.lens);lens.position.set(0,-.12,.4);yaw.add(lens);
  const pitch=new THREE.Group();pitch.position.set(0,-.2,.12);yaw.add(pitch);
  const muzzles=[];
  for(const x of [-.13,.13]){
   const barrel=new THREE.Mesh(geo(THREE.BoxGeometry,.09,.09,1.05),this.mat.steel);barrel.position.set(x,0,.52);pitch.add(barrel);
   const brake=new THREE.Mesh(geo(THREE.BoxGeometry,.14,.14,.16),this.mat.dark);brake.position.set(x,0,1.02);pitch.add(brake);
   const tip=new THREE.Mesh(geo(THREE.BoxGeometry,.06,.06,.02),this.mat.hot);tip.position.set(x,0,1.11);pitch.add(tip);
   const m=new THREE.Object3D();m.position.set(x,0,1.15);pitch.add(m);muzzles.push(m);
  }
  const block=new THREE.Mesh(geo(THREE.BoxGeometry,.42,.22,.3),this.mat.dark);pitch.add(block);mergeSiblings(pitch);
  return {id,mount,yaw,pitch,muzzles,lens,collar,at:new THREE.Vector3(...at),yawAngle:0,pitchAngle:.5};
 }
 // Dorsal gatling deck gun: an upright mount, a yawing housing and a pitching six-barrel cluster that spins.
 buildGatling({id,at}){
  const mount=new THREE.Group();mount.position.set(...at);this.hull.add(mount);
  const base=new THREE.Mesh(octagon(.36,.14),this.mat.steel);base.position.y=.07;mount.add(base);
  const rise=Math.max(0,at[1]-1.15);if(rise>.05){
   // A broad armoured tower: a wide plinth bedded into the deck, a thick tapering column with four buttress ribs, and a ringed platform.
   const plinth=new THREE.Mesh(octagon(1.3,.36),this.mat.steel);plinth.position.y=-rise+.18;mount.add(plinth);
   const h=rise-.36-.12,column=new THREE.Mesh(geo(THREE.CylinderGeometry,.66,1,h,8),this.mat.dark);column.position.y=-rise+.36+h/2;mount.add(column);
   const rh=h*.8,ry=-rise+.36+rh/2;
   for(const [x,z,w,d] of [[.92,0,.5,.16],[-.92,0,.5,.16],[0,.92,.16,.5],[0,-.92,.16,.5]]){const rib=new THREE.Mesh(geo(THREE.BoxGeometry,w,rh,d),this.mat.steel);rib.position.set(x*.82,ry,z*.82);rib.rotation.set(z?(z>0?-.2:.2):0,0,x?(x>0?.2:-.2):0);mount.add(rib);}
   const ring=new THREE.Mesh(octagon(.84,.1),this.mat.steel);ring.position.y=-.2;mount.add(ring);
   const platform=new THREE.Mesh(octagon(.78,.14),this.mat.steel);platform.position.y=-.07;mount.add(platform);}
  const yaw=new THREE.Group();yaw.position.y=.16;mount.add(yaw);
  const housing=new THREE.Mesh(geo(THREE.BoxGeometry,.46,.26,.5),this.mat.dark);housing.position.y=.13;yaw.add(housing);
  const lens=new THREE.Mesh(geo(THREE.BoxGeometry,.3,.05,.03),this.mat.lens);lens.position.set(0,.2,.26);yaw.add(lens);
  const pitch=new THREE.Group();pitch.position.set(0,.16,.18);yaw.add(pitch);
  const cluster=new THREE.Group();pitch.add(cluster);
  for(let i=0;i<6;i++){const a=i/6*Math.PI*2,b=new THREE.Mesh(geoX(THREE.CylinderGeometry,.025,.025,.85,5),this.mat.steel);b.position.set(Math.cos(a)*.08,Math.sin(a)*.08,.45);cluster.add(b);}
  const spindle=new THREE.Mesh(geoX(THREE.CylinderGeometry,.05,.05,.9,6),this.mat.dark);spindle.position.z=.45;cluster.add(spindle);
  const shroud=new THREE.Mesh(geo(THREE.TorusGeometry,.12,.025,5,10),this.mat.dark);shroud.position.z=.78;cluster.add(shroud);
  const glow=new THREE.Mesh(geo(THREE.TorusGeometry,.12,.012,4,10),this.mat.hot);glow.position.z=.9;cluster.add(glow);
  const muzzle=new THREE.Object3D();muzzle.position.z=.95;pitch.add(muzzle);mergeSiblings(cluster,[glow]);mergeSiblings(mount);
  return {id,mount,yaw,pitch,cluster,muzzle,lens,glow,rise,yawAngle:0,pitchAngle:0};
 }
 // Turns a gatling toward a world point (yaw all round, pitch from just below the deck to near vertical).
 aimGatling(g,world,dt,rate,{pitchMin=-.4,pitchMax=1.35}={}){
  g.mount.updateWorldMatrix(true,false);
  const mountQ=g.mount.getWorldQuaternion(new THREE.Quaternion()).invert(),origin=g.mount.getWorldPosition(new THREE.Vector3());
  const local=world.clone().sub(origin).applyQuaternion(mountQ).sub(g.yaw.position);
  const wantYaw=Math.atan2(local.x,local.z),aim=local.clone().applyAxisAngle(new THREE.Vector3(0,1,0),-wantYaw).sub(g.pitch.position);
  const wantPitch=THREE.MathUtils.clamp(Math.atan2(aim.y,Math.hypot(aim.x,aim.z)),pitchMin,pitchMax);
  const dy=Math.atan2(Math.sin(wantYaw-g.yawAngle),Math.cos(wantYaw-g.yawAngle));
  g.yawAngle+=THREE.MathUtils.clamp(dy,-rate*dt,rate*dt);g.pitchAngle+=THREE.MathUtils.clamp(wantPitch-g.pitchAngle,-rate*dt,rate*dt);
  g.yaw.rotation.y=g.yawAngle;g.pitch.rotation.x=-g.pitchAngle;
  g.mount.updateWorldMatrix(true,true);
  return Math.abs(dy)<.12&&Math.abs(wantPitch-g.pitchAngle)<.12;
 }
 // Angle (radians) between where the gun barrel points and a world point: the targeting cone's miss distance.
 gatlingError(g,world,{pitchMin=-.4,pitchMax=1.35}={}){
  g.mount.updateWorldMatrix(true,false);
  const mountQ=g.mount.getWorldQuaternion(new THREE.Quaternion()).invert(),origin=g.mount.getWorldPosition(new THREE.Vector3());
  const local=world.clone().sub(origin).applyQuaternion(mountQ).sub(g.yaw.position);
  const wantYaw=Math.atan2(local.x,local.z),aim=local.clone().applyAxisAngle(new THREE.Vector3(0,1,0),-wantYaw).sub(g.pitch.position);
  const wantPitch=THREE.MathUtils.clamp(Math.atan2(aim.y,Math.hypot(aim.x,aim.z)),pitchMin,pitchMax);
  const dy=Math.atan2(Math.sin(wantYaw-g.yawAngle),Math.cos(wantYaw-g.yawAngle)),dp=wantPitch-g.pitchAngle;
  return Math.hypot(dy*Math.cos(g.pitchAngle),dp);
 }
 // World-space direction the barrel points along (for the targeting cone).
 gatlingForward(g,out=new THREE.Vector3()){
  g.mount.updateWorldMatrix(true,false);const q=g.mount.getWorldQuaternion(new THREE.Quaternion()),c=Math.cos(g.pitchAngle);
  return out.set(Math.sin(g.yawAngle)*c,Math.sin(g.pitchAngle),Math.cos(g.yawAngle)*c).applyQuaternion(q).normalize();
 }
 // A destroyed weapon blows off its barrels: only a scorched, squashed housing (the nub) is left.
 killGatling(g){g.dead=true;g.lens.visible=false;g.glow.visible=false;g.pitch.visible=false;g.yaw.rotation.set(0,0,0);g.yaw.scale.set(.8,.45,.8);this.char(g.mount);g.mount.visible=false;}
 reviveGatling(g){g.dead=false;this.unchar(g.mount);g.mount.visible=true;g.lens.visible=true;g.pitch.visible=true;g.yaw.scale.set(1,1,1);g.lens.material=this.mat.lens;g.glow.visible=true;g.yaw.rotation.z=0;g.yawAngle=g.pitchAngle=0;g.yaw.rotation.y=0;g.pitch.rotation.x=0;g.cluster.rotation.z=0;}
 gatlingBox(g){const q=g.yaw.getWorldQuaternion(new THREE.Quaternion()),S=this.scale,boxes=[{center:g.yaw.localToWorld(new THREE.Vector3(0,.2,.25)),half:{x:.4*S,y:.3*S,z:.55*S},rotation:q}];if(g.rise>.05){const qm=g.mount.getWorldQuaternion(new THREE.Quaternion());boxes.push({center:g.mount.localToWorld(new THREE.Vector3(0,-g.rise/2+.125,0)),half:{x:1.3*S,y:(g.rise/2+.125)*S,z:1.3*S},rotation:qm});}return boxes;}
 // Dorsal VLS block: armoured box, a glowing cell grid and a hatch hinged on its outer edge.
 buildVLS({x,z}){
  const [w,h,l]=HARDPOINTS.vlsSize,group=new THREE.Group();group.position.set(x,1.25,z);this.hull.add(group);
  const box=new THREE.Mesh(geo(THREE.BoxGeometry,w,h,l),this.mat.dark);box.position.y=h/2;group.add(box);
  const rim=new THREE.Mesh(geo(THREE.BoxGeometry,w+.06,.04,l+.06),this.mat.steel);rim.position.y=h-.01;group.add(rim);
  const cells=new THREE.Mesh(geo(THREE.PlaneGeometry,w*.86,l*.92),this.cellsMat);cells.rotation.x=-Math.PI/2;cells.position.y=h+.012;cells.renderOrder=4;group.add(cells);
  const side=Math.sign(x),hinge=new THREE.Group();hinge.position.set(side*w/2,h+.02,0);group.add(hinge);
  const lid=new THREE.Mesh(geo(THREE.BoxGeometry,w,.05,l),this.mat.steel);lid.position.set(-side*w/2,.025,0);hinge.add(lid);
  const stripe=new THREE.Mesh(geo(THREE.BoxGeometry,.06,.012,l*.8),this.mat.lens);stripe.position.set(-side*w*.82,.056,0);hinge.add(stripe);
  // Launch points: one per cell (2 x 5 grid).
  const cellsAt=[];for(let i=0;i<10;i++)cellsAt.push(new THREE.Vector3((i%2-.5)*w*.43,h+.05,((Math.floor(i/2)+.5)/5-.5)*l*.92));
  return {group,hinge,lid,cells,stripe,side,cellsAt,dead:false};
 }
 // Ventral hangar: an inner bay (lit only when open) behind two bomb-bay doors hinged on their outer edges.
 buildHangar(){
  const A=HARDPOINTS.hangar,len=A.z[1]-A.z[0],cz=(A.z[0]+A.z[1])/2,group=new THREE.Group();group.position.set(0,A.y,cz);this.hull.add(group);
  const bay=new THREE.Mesh(geo(THREE.PlaneGeometry,A.x*2-.1,len-.1),bayMaterial());bay.rotation.x=Math.PI/2;bay.position.y=.02;bay.renderOrder=4;group.add(bay);
  const frame=new THREE.Mesh(geo(THREE.BoxGeometry,A.x*2+.16,.06,len+.16),this.mat.steel);frame.position.y=.0;group.add(frame);
  const doors=[-1,1].map(side=>{const hinge=new THREE.Group();hinge.position.set(side*A.x,-.05,0);group.add(hinge);
   const door=new THREE.Mesh(geo(THREE.BoxGeometry,A.x,.07,len),this.mat.dark);door.position.set(-side*A.x/2,-.035,0);hinge.add(door);
   const chevron=new THREE.Mesh(geo(THREE.BoxGeometry,.08,.012,len*.86),this.mat.lens);chevron.position.set(-side*A.x*.85,-.075,0);hinge.add(chevron);
   return {hinge,door,chevron,side};});
  const light=glowBillboard(DREADNOUGHT_LOOK.warn,7);light.visible=false;light.position.set(0,-.3,0);group.add(light);
  this.hangar={group,bay,doors,light,launch:new THREE.Vector3(...A.launch)};
 }
 // Keel ion cannon: a long housing under the bow and a barrel that pitches down onto its target.
 buildCannon(){
  const C=HARDPOINTS.cannon,housing=new THREE.Mesh(geo(THREE.BoxGeometry,.95,.42,3.4),this.mat.dark);housing.position.set(0,-1.36,5.9);this.hull.add(housing);
  const keel=new THREE.Mesh(geo(THREE.BoxGeometry,.5,.08,3.1),this.mat.lens);keel.position.set(0,-1.58,5.9);this.hull.add(keel);
  const pivot=new THREE.Group();pivot.position.set(...C.hinge);this.hull.add(pivot);
  const breech=new THREE.Mesh(octagon(.34,.7),this.mat.steel);breech.rotation.z=Math.PI/2;pivot.add(breech);
  const barrel=new THREE.Mesh(geoX(THREE.CylinderGeometry,.17,.22,C.length,8),this.mat.steel);barrel.position.z=C.length/2;pivot.add(barrel);
  const rings=[.9,1.7,2.5].map(z=>{const ring=new THREE.Mesh(octagon(.27,.12),this.mat.dark);ring.rotation.x=Math.PI/2;ring.position.z=z;pivot.add(ring);return ring;});
  const coil=new THREE.Mesh(geo(THREE.TorusGeometry,.26,.05,6,12),this.mat.lens);coil.position.z=C.length-.05;pivot.add(coil);
  const muzzle=new THREE.Object3D();muzzle.position.z=C.length+.15;pivot.add(muzzle);
  pivot.rotation.order='YXZ';this.cannon={fixed:[housing,keel],pivot,barrel,coil,rings,length:C.length,muzzle,pitch:.25,yaw:0,yawMax:.6};pivot.rotation.x=.25;
 }
 // Thruster mouths on the stern (with plumes) and lift pads under the hull.
 buildEngines(){
  const L=DREADNOUGHT_LOOK;
  this.engineMouthMat=mouthMaterial(L.neon,L.hot);
  this.enginePlumeMat=plumeMaterial(L.neon);
  this.liftPadMat=mouthMaterial(L.cyan,'#e8ffff');
  this.liftJetMat=plumeMaterial(L.cyan);
  this.engines=HARDPOINTS.engines.map(e=>{
   const mouth=new THREE.Mesh(geo(THREE.PlaneGeometry,...e.size),this.engineMouthMat);mouth.position.set(...e.at);mouth.position.z-=.02;mouth.rotation.y=Math.PI;mouth.renderOrder=6;this.hull.add(mouth);
   const r=Math.min(...e.size)*.5,plume=new THREE.Mesh(plumeGeo(r*.25,r,-Math.PI/2),this.enginePlumeMat);
   plume.scale.set(e.size[0]/(2*r),e.size[1]/(2*r),1);plume.position.set(...e.at);plume.renderOrder=6;plume.frustumCulled=false;this.hull.add(plume);
   return {mouth,plume,main:!!e.main,length:e.main?5:3.5};
  });
  this.lifts=HARDPOINTS.lifts.map(at=>{
   const pad=new THREE.Mesh(geo(THREE.CircleGeometry,.42,16),this.liftPadMat);pad.rotation.x=Math.PI/2;pad.position.set(...at);pad.position.y-=.03;pad.renderOrder=6;this.hull.add(pad);
   const jet=new THREE.Mesh(plumeGeo(.12,.42),this.liftJetMat);jet.position.copy(pad.position);jet.renderOrder=6;jet.frustumCulled=false;this.hull.add(jet);
   return {pad,jet};
  });
  this.setThrust(.6,.2);
 }
 buildLights(){
  this.lights=HARDPOINTS.lights.map((l,i)=>{const g=glowBillboard(l.color,7);g.position.set(...l.at);g.scale.setScalar(.9);this.hull.add(g);return {glow:g,phase:i*.37};});
 }
 // ---- control ------------------------------------------------------------------
 point(local,target=new THREE.Vector3()){return this.hull.localToWorld(target.set(local[0]??local.x,local[1]??local.y,local[2]??local.z));}
 // Turns a turret toward a world point at `rate` rad/s; returns true once the barrels are on it.
 aimTurret(t,world,dt,rate,{pitchMin=-.05,pitchMax=1.45}={}){
  const local=t.mount.worldToLocal(world.clone()).sub(t.yaw.position);
  const wantYaw=Math.atan2(local.x,local.z),wantPitch=THREE.MathUtils.clamp(Math.atan2(-local.y,Math.hypot(local.x,local.z)),pitchMin,pitchMax);
  const dy=Math.atan2(Math.sin(wantYaw-t.yawAngle),Math.cos(wantYaw-t.yawAngle));
  t.yawAngle+=THREE.MathUtils.clamp(dy,-rate*dt,rate*dt);t.pitchAngle+=THREE.MathUtils.clamp(wantPitch-t.pitchAngle,-rate*dt,rate*dt);
  t.yaw.rotation.y=t.yawAngle;t.pitch.rotation.x=t.pitchAngle;
  return Math.abs(dy)<.08&&Math.abs(wantPitch-t.pitchAngle)<.08;
 }
 // Pitches the keel cannon onto a world point (the ship yaws for direction); returns the remaining error.
 aimCannon(world,dt,rate=.9,max=1.2){
  const p=this.cannon.pivot,local=p.parent.worldToLocal(world.clone()).sub(p.position);
  // The barrel traverses up to yawMax either side (the slow hull does the rest) and pitches down onto the street.
  const yaw=THREE.MathUtils.clamp(Math.atan2(local.x,Math.max(.01,local.z)),-this.cannon.yawMax,this.cannon.yawMax);
  const want=THREE.MathUtils.clamp(Math.atan2(-local.y,Math.max(.01,Math.hypot(local.x,local.z))),0,max);
  this.cannon.pitch+=THREE.MathUtils.clamp(want-this.cannon.pitch,-rate*dt,rate*dt);this.cannon.yaw+=THREE.MathUtils.clamp(yaw-this.cannon.yaw,-rate*dt,rate*dt);
  p.rotation.set(this.cannon.pitch,this.cannon.yaw,0);
  return Math.abs(want-this.cannon.pitch)+Math.abs(yaw-this.cannon.yaw);
 }
 muzzle(t,i,target=new THREE.Vector3()){return t.muzzles[i%t.muzzles.length].getWorldPosition(target);}
 forward(t,target=new THREE.Vector3()){return target.set(0,0,1).applyQuaternion(t.pitch.getWorldQuaternion(new THREE.Quaternion()));}
 cannonMuzzle(target=new THREE.Vector3()){return this.cannon.muzzle.getWorldPosition(target);}
 cannonDirection(target=new THREE.Vector3()){return target.set(0,0,1).applyQuaternion(this.cannon.pivot.getWorldQuaternion(new THREE.Quaternion()));}
 vlsCell(v,i,target=new THREE.Vector3()){return v.group.localToWorld(target.copy(v.cellsAt[i%v.cellsAt.length]));}
 hangarLaunch(target=new THREE.Vector3()){return this.hull.localToWorld(target.copy(this.hangar.launch));}
 // 0 closed .. 1 open.
// Closed hatches/bay: the additive glow multiplies colour and alpha by level, so at 0 the draw adds nothing; skip it.
 setHatches(k){this.hatch=k;for(const v of this.vls)v.hinge.rotation.z=v.side*k*1.95;this.cellsMat.uniforms.level.value=k;this.cellsMat.visible=k>0;}
 // Two visual requests share the hinges. Only the Bruiser cycle controls
 // the gameplay weak point, and a wrecked hangar cannot be reopened.
 setBay(k){this.bay=k;this.poseBay();}
 setMissileBay(k){this.missileBay=k;this.poseBay();}
 poseBay(){
  const k=this.hangar.dead?0:Math.max(this.bay,this.missileBay||0);
  const e=k*k*(3-2*k);for(const d of this.hangar.doors)d.hinge.rotation.z=d.side*e*1.25;this.hangar.bay.material.uniforms.level.value=k;this.hangar.bay.material.visible=k>0;this.hangar.light.visible=k>.05;}
 setThrust(main,lift){
  this.thrust={main,lift};
  this.engineMouthMat.uniforms.level.value=.35+main*.9;this.enginePlumeMat.uniforms.level.value=main;
  for(const e of this.engines){e.plume.scale.z=e.length*(.25+main);e.plume.visible=main>.02;}
  this.liftPadMat.uniforms.level.value=.2+lift;this.liftJetMat.uniforms.level.value=lift*.8;
  for(const l of this.lifts){l.jet.scale.y=1+lift*6;l.jet.visible=lift>.02;}
 }
 setGlow(k){this.hullMaterial.userData.uniforms.uGlow.value=k;}
 setHeat(k){this.hullMaterial.userData.uniforms.uHeat.value=k;}
 hit(k){this.hullMaterial.userData.uniforms.uHit.value=Math.max(this.hullMaterial.userData.uniforms.uHit.value,k);}
 killTurret(t){t.dead=true;t.lens.visible=false;t.pitch.visible=false;t.yaw.rotation.set(0,0,0);t.yaw.scale.set(.8,.45,.8);this.char(t.mount);}
 // Destroyed systems: the keel cannon droops dark, a VLS lid is blown off, the hangar doors hang wrecked.
 killCannon(){const c=this.cannon;c.dead=true;this.char(c.pivot);for(const m of c.fixed)this.char(m);c.coil.visible=false;for(const r of c.rings)r.visible=false;c.barrel.scale.z=.12;c.barrel.position.z=c.length*.06;c.pivot.rotation.x=c.pitch=.6;c.yaw=0;c.pivot.rotation.y=0;}
 reviveCannon(){const c=this.cannon;c.dead=false;this.unchar(c.pivot);for(const m of c.fixed)this.unchar(m);c.coil.visible=true;for(const r of c.rings)r.visible=true;c.barrel.scale.z=1;c.barrel.position.z=c.length/2;c.coil.material=this.mat.lens;c.pitch=.25;c.yaw=0;c.pivot.rotation.set(.25,0,0);}
 killVLS(v){v.dead=true;this.char(v.group);v.lid.visible=false;v.cells.visible=false;v.stripe.visible=false;}
 reviveVLS(v){v.dead=false;this.unchar(v.group);v.lid.visible=true;v.cells.visible=true;v.stripe.visible=true;}
 killHangar(){this.hangar.dead=true;this.hangar.light.visible=false;this.setBay(0);for(const d of this.hangar.doors){d.door.material=this.mat.dark;d.chevron.visible=false;}}
 reviveHangar(){this.hangar.dead=false;for(const d of this.hangar.doors){d.door.material=this.mat.dark;d.chevron.visible=true;}}
 vlsBox(v){const q=this.hull.getWorldQuaternion(new THREE.Quaternion()),S=this.scale,[w,h,l]=HARDPOINTS.vlsSize;return {center:v.group.localToWorld(new THREE.Vector3(0,h/2,0)),half:{x:w/2*S,y:(h/2+.05)*S,z:l/2*S},rotation:q};}
 reviveTurret(t){t.dead=false;this.unchar(t.mount);t.lens.visible=true;t.pitch.visible=true;t.yaw.scale.set(1,1,1);t.lens.material=this.mat.lens;t.yaw.rotation.z=0;t.yawAngle=0;t.pitchAngle=.5;t.yaw.rotation.y=0;t.pitch.rotation.x=.5;}
 update(dt){
  this.time+=dt;const u=this.hullMaterial.userData.uniforms;u.uTime.value=this.time;u.uHit.value=Math.max(0,u.uHit.value-dt*5);
  this.engineMouthMat.uniforms.time.value=this.enginePlumeMat.uniforms.time.value=this.liftPadMat.uniforms.time.value=this.liftJetMat.uniforms.time.value=this.cellsMat.uniforms.time.value=this.hangar.bay.material.uniforms.time.value=this.time;
  if(this.hangar.light.visible){this.hangar.light.scale.setScalar(1.4+.6*Math.sin(this.time*9));this.hangar.light.material.uniforms.opacity.value=Math.max(this.bay,this.missileBay||0);}
  for(const l of this.lights){const on=(this.time*.8+l.phase)%1<.18;l.glow.material.uniforms.opacity.value=on?1:.15;l.glow.scale.setScalar(on?1.3:.7);}
 }
 // Hit boxes for one part as world boxes {center, half, rotation}.
 boxes(part){
  const q=this.hull.getWorldQuaternion(new THREE.Quaternion()),S=this.scale;
  return (HARDPOINTS.boxes[part]||[]).map(([x,y,z,hx,hy,hz])=>({center:this.hull.localToWorld(new THREE.Vector3(x,y,z)),half:{x:hx*S,y:hy*S,z:hz*S},rotation:q.clone()}));
 }
 turretBox(t){const q=t.yaw.getWorldQuaternion(new THREE.Quaternion()),S=this.scale;return {center:t.yaw.localToWorld(new THREE.Vector3(0,-.15,.25)),half:{x:.5*S,y:.3*S,z:.62*S},rotation:q};}
}
