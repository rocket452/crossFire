import * as THREE from './vendor/three.module.js';
// Kage's digital-glitch energy: crimson scanlines, square pixel fragments, a little cyan data noise and rapid digital
// displacement, on his dashes, teleports, attacks and afterimages. Built to stay sharp and light:
//  - Body: a shader hook on Kage's own armour materials shifts horizontal slices of his silhouette sideways in
//    quantized steps (rate per second) while a glitch level is up, tints the shifted slices crimson (cyan on the
//    other side) and lays faint screen scanlines over him. No extra geometry; at level 0 it changes nothing.
//  - Afterimages: a frozen copy of his current skinned pose, drawn as crimson scanline ghosts (one instanced mesh)
//    that slice and fade out. A dash leaves a short line of them; a teleport leaves one where he vanished.
//  - Overlay: one instanced mesh of camera-facing quads for scanline bars, pixel fragments and cyan data dashes,
//    capped at `pool.quads`, each living a fraction of a second, snapped to a pixel grid and flickering in steps.
export const KAGE_GLITCH=Object.freeze({
 crimson:'#ff2440',cyan:'#3fe6ff',
 // Body displacement: slices per character height, shift amplitude (m), steps per second, decay per second, the
 // level held while dashing, and the scanline glow it adds.
 body:{bands:16,amp:.17,rate:26,decay:4.2,dashHold:.32,scan:.16},
 dash:{burst:.95,gap:.055,afterimages:5,life:.3,scan:5,pixels:6,data:2},
 teleport:{burst:1,life:.45,scan:8,pixels:9,data:3,arriveScan:6,arrivePixels:5},
 attack:{throw:.3,slash:.55,scan:3,pixels:3,slashScan:5,slashPixels:6,data:1},
 hit:{pixels:4,data:1,minGap:.05},
 pool:{quads:96,ghosts:6},
 grid:.055
});
const V=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z);
const fract=x=>x-Math.floor(x),hash=n=>fract(Math.sin(n*12.9898+4.1414)*43758.5453);

// GLSL shared by the body hook and the ghosts: which slices shift this step, and by how much (-1..1).
const SHIFT=`float kgHash(float n){return fract(sin(n*12.9898+4.1414)*43758.5453);}
float kgShift(float band,float st,float level){float r=kgHash(band*7.31+st*1.97);float on=step(1.0-0.5*level,r);return on*(kgHash(r*91.7+band)*2.0-1.0);}`;

export class KageGlitch{
 constructor(scene,config=KAGE_GLITCH){
  this.config=config;this.scene=scene;this.time=0;this.level=0;this.dashing=false;this.lastHit=-1;this.stats={dashes:0,teleports:0,attacks:0,hits:0,afterimages:0};
  this.crimson=new THREE.Color(config.crimson);this.cyan=new THREE.Color(config.cyan);
  this.uniforms={uKgLevel:{value:0},uKgStep:{value:0},uKgAmp:{value:config.body.amp},uKgScan:{value:config.body.scan},uKgCrimson:{value:this.crimson},uKgCyan:{value:this.cyan}};
  this.group=new THREE.Group();this.group.name='Kage glitch';scene.add(this.group);
  // Overlay quads.
  const quad=new THREE.PlaneGeometry(1,1);
  this.quads=new THREE.InstancedMesh(quad,new THREE.MeshBasicMaterial({color:'#ffffff',transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,toneMapped:false,side:THREE.DoubleSide}),config.pool.quads);
  this.quads.instanceColor=new THREE.InstancedBufferAttribute(new Float32Array(config.pool.quads*3),3);this.quads.count=0;this.quads.frustumCulled=false;this.quads.renderOrder=3;this.quads.name='Kage glitch overlay';this.group.add(this.quads);
  this.items=[];this.dummy=new THREE.Object3D();this.ghosts=[];
 }
 // ---- body hook: shift slices of Kage's own silhouette (view-space x) and tint them.
 attach(character){
  this.character=character;const box=new THREE.Box3();let height=0;
  character.root.traverse(o=>{if(!o.isSkinnedMesh)return;o.geometry.computeBoundingBox();box.copy(o.geometry.boundingBox);height=Math.max(height,box.max.y-box.min.y);});
  const bandScale=this.config.body.bands/Math.max(height,1e-3),u=this.uniforms;
  character.root.traverse(o=>{if(!o.isMesh)return;for(const m of [].concat(o.material)){if(!m||m.userData.kageGlitch)continue;m.userData.kageGlitch=true;
   const previous=m.onBeforeCompile,previousKey=m.customProgramCacheKey?.bind(m);
   m.onBeforeCompile=(shader,renderer)=>{previous?.call(m,shader,renderer);Object.assign(shader.uniforms,u,{uKgBand:{value:bandScale}});
    shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nuniform float uKgLevel;uniform float uKgStep;uniform float uKgAmp;uniform float uKgBand;varying float vKgShift;\n'+SHIFT)
     .replace('#include <project_vertex>',`#include <project_vertex>
float kgS=uKgLevel>0.001?kgShift(floor(transformed.y*uKgBand),uKgStep,uKgLevel):0.0;mvPosition.x+=kgS*uKgAmp*uKgLevel;gl_Position=projectionMatrix*mvPosition;vKgShift=kgS*uKgLevel;`);
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nuniform float uKgLevel;uniform float uKgScan;uniform vec3 uKgCrimson;uniform vec3 uKgCyan;varying float vKgShift;')
     .replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
if(uKgLevel>0.001){float kgLine=step(0.7,fract(gl_FragCoord.y*0.25));totalEmissiveRadiance+=uKgCrimson*(max(vKgShift,0.0)*0.9+kgLine*uKgScan*uKgLevel)+uKgCyan*max(-vKgShift,0.0)*0.45;}`);};
   m.customProgramCacheKey=()=>(previousKey?previousKey():'')+'|kage-glitch';m.needsUpdate=true;}});
  this.buildGhosts(character);
 }
 // ---- afterimages: one frozen pose, drawn by an instanced scanline-ghost mesh.
 buildGhosts(character){
  if(this.ghostMesh){this.group.remove(this.ghostMesh);this.ghostMesh.geometry.dispose();}
  this.sources=[];let count=0;character.root.traverse(o=>{if(o.isSkinnedMesh&&o.visible!==false){this.sources.push(o);count+=o.geometry.index?o.geometry.index.count:o.geometry.attributes.position.count;}});
  const g=new THREE.BufferGeometry(),n=this.config.pool.ghosts;g.setAttribute('position',new THREE.BufferAttribute(new Float32Array(count*3),3));
  g.setAttribute('aLife',new THREE.InstancedBufferAttribute(new Float32Array(n),1));g.setAttribute('aSeed',new THREE.InstancedBufferAttribute(new Float32Array(n),1));
  const material=new THREE.ShaderMaterial({transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,toneMapped:false,
   uniforms:{uStep:this.uniforms.uKgStep,uAmp:{value:this.config.body.amp*1.4},uCrimson:{value:this.crimson},uCyan:{value:this.cyan}},
   vertexShader:`attribute float aLife;attribute float aSeed;uniform float uStep;uniform float uAmp;varying float vLife;varying float vY;varying float vShift;
${SHIFT}
void main(){vec4 world=instanceMatrix*vec4(position,1.0);vY=world.y;vLife=aLife;float level=0.35+0.65*(1.0-aLife);
 float s=kgShift(floor(world.y*7.0)+aSeed*13.0,uStep+aSeed*5.0,level);vec4 mv=viewMatrix*world;mv.x+=s*uAmp*level;vShift=s;gl_Position=projectionMatrix*mv;}`,
   fragmentShader:`uniform vec3 uCrimson;uniform vec3 uCyan;varying float vLife;varying float vY;varying float vShift;
void main(){float line=step(0.42,fract(vY*16.0));float fade=vLife*vLife;vec3 c=mix(uCrimson,uCyan,step(0.6,-vShift)*0.7);
 gl_FragColor=vec4(c*fade*(0.08+0.5*line),1.0);}`});
  this.ghostMesh=new THREE.InstancedMesh(g,material,n);this.ghostMesh.count=0;this.ghostMesh.frustumCulled=false;this.ghostMesh.renderOrder=2;this.ghostMesh.name='Kage glitch afterimages';this.group.add(this.ghostMesh);
  this.snapshot=null;this.ghosts=[];
 }
 // Freeze the current skinned pose (world space, relative to `anchor`) into the ghost geometry.
 freeze(anchor){
  const pos=this.ghostMesh.geometry.attributes.position,v=V();let k=0;
  for(const mesh of this.sources){mesh.updateMatrixWorld(true);mesh.skeleton?.update();const g=mesh.geometry,index=g.index,n=index?index.count:g.attributes.position.count;
   for(let i=0;i<n;i++){mesh.getVertexPosition(index?index.getX(i):i,v);v.applyMatrix4(mesh.matrixWorld).sub(anchor);pos.setXYZ(k++,v.x,v.y,v.z);}}
  pos.needsUpdate=true;this.ghostMesh.geometry.computeBoundingSphere();this.snapshot=anchor.clone();
 }
 // An afterimage at `at` (the frozen pose is placed relative to the anchor it was taken at).
 afterimage(at,life){if(!this.ghostMesh||!this.snapshot)return;if(this.ghosts.length>=this.config.pool.ghosts)this.ghosts.shift();
  this.ghosts.push({at:at.clone(),life,max:life,seed:Math.random()});this.stats.afterimages++;}
 // ---- overlay quads
 add(kind,p,{w,h,life,color,drift=V(),flicker=.25}){if(this.items.length>=this.config.pool.quads)this.items.shift();
  this.items.push({kind,p:p.clone(),w,h,life,max:life,color,drift,flicker,seed:Math.random()*100});}
 // A burst around a body-sized volume centred at `c` (height h): crimson scan bars, pixel fragments, cyan data.
 burst(c,{scan=0,pixels=0,data=0,height=2.2,width=1,away=null}={}){
  for(let i=0;i<scan;i++)this.add('scan',c.clone().add(V((Math.random()-.5)*.3*width,(Math.random()-.5)*height,(Math.random()-.5)*.3*width)),{w:(.5+Math.random()*.9)*width,h:.035+Math.random()*.035,life:.12+Math.random()*.16,color:this.crimson});
  for(let i=0;i<pixels;i++){const d=V(Math.random()-.5,Math.random()*.6,Math.random()-.5).normalize().multiplyScalar(1+Math.random()*2);if(away)d.addScaledVector(away,1.2);
   const size=.05+Math.floor(Math.random()*3)*.03;this.add('pixel',c.clone().add(V((Math.random()-.5)*.6*width,(Math.random()-.5)*height*.8,(Math.random()-.5)*.6*width)),{w:size,h:size,life:.2+Math.random()*.2,color:Math.random()<.18?this.cyan:this.crimson,drift:d,flicker:.12});}
  for(let i=0;i<data;i++)this.add('data',c.clone().add(V((Math.random()-.5)*.8*width,(Math.random()-.5)*height*.7,(Math.random()-.5)*.8*width)),{w:.25+Math.random()*.5,h:.018,life:.14+Math.random()*.14,color:this.cyan,flicker:.4});
 }
 pulse(level){this.level=Math.max(this.level,level);}
 // ---- gameplay events
 dashStart(origin){const c=this.config.dash;this.stats.dashes++;this.dashing=true;this.dashClock=0;this.dashGhosts=0;this.dashFrozen=false;this.pulse(c.burst);
  this.burst(origin.clone().add(V(0,1.1,0)),{scan:c.scan,pixels:c.pixels,data:c.data});}
 dashEnd(at){this.dashing=false;this.burst(at.clone().add(V(0,1.1,0)),{scan:3,pixels:3});}
 // `from`: where he vanished (his pose there is frozen first), `to`: where he lands.
 teleport(from,to){const c=this.config.teleport;this.stats.teleports++;if(this.sources?.length){this.freeze(from);this.afterimage(from,c.life);}
  this.burst(from.clone().add(V(0,1.1,0)),{scan:c.scan,pixels:c.pixels,data:c.data,away:to.clone().sub(from).setY(0).normalize()});
  this.burst(to.clone().add(V(0,1.1,0)),{scan:c.arriveScan,pixels:c.arrivePixels,data:1});this.pulse(c.burst);}
 attack(kind,at,dir=null){const c=this.config.attack;this.stats.attacks++;
  if(kind==='slash'){this.pulse(c.slash);const fwd=(dir||V(0,0,1)).clone().setY(0).normalize();
   for(let i=0;i<c.slashScan;i++){const a=(i/(c.slashScan-1)-.5)*1.6,d=fwd.clone().applyAxisAngle(V(0,1,0),a);this.add('scan',at.clone().addScaledVector(d,1.4+Math.random()*.8).add(V(0,(Math.random()-.3)*.6,0)),{w:.7+Math.random()*.6,h:.04,life:.14+Math.random()*.1,color:this.crimson});}
   this.burst(at.clone().addScaledVector(fwd,1.6),{pixels:c.slashPixels,data:c.data,height:.9,width:1.6,away:fwd});}
  else{this.pulse(c.throw);this.burst(at,{scan:c.scan,pixels:c.pixels,height:.35,width:.5,away:dir});}}
 hit(point){const c=this.config.hit;if(this.time-this.lastHit<c.minGap)return;this.lastHit=this.time;this.stats.hits++;this.burst(V().copy(point),{pixels:c.pixels,data:c.data,height:.5,width:.6});}
 reset(){this.items.length=0;this.ghosts.length=0;this.level=0;this.dashing=false;this.quads.count=0;if(this.ghostMesh)this.ghostMesh.count=0;this.uniforms.uKgLevel.value=0;}
 // ---- per frame
 update(dt,camera,hero){
  const B=this.config.body,c=this.config;this.time+=dt;
  // Dash: hold a glitch level and lay afterimages along the path (the pose is frozen once, a moment in).
  if(this.dashing&&hero){this.dashClock+=dt;if(this.dashClock>=c.dash.gap&&this.dashGhosts<c.dash.afterimages&&this.sources?.length){this.dashClock=0;const at=hero.root.position.clone();
    if(!this.dashFrozen){this.freeze(at);this.dashFrozen=true;}this.afterimage(at,c.dash.life);this.dashGhosts++;}}
  this.level=Math.max(this.dashing?B.dashHold:0,this.level*Math.exp(-B.decay*dt));if(this.level<.005)this.level=0;
  this.uniforms.uKgLevel.value=this.level;this.uniforms.uKgStep.value=Math.floor(this.time*B.rate);
  // Afterimages.
  if(this.ghostMesh){const life=this.ghostMesh.geometry.attributes.aLife,seed=this.ghostMesh.geometry.attributes.aSeed;this.ghosts=this.ghosts.filter(g=>(g.life-=dt)>0);
   this.ghosts.forEach((g,i)=>{this.dummy.position.copy(g.at);this.dummy.quaternion.identity();this.dummy.scale.setScalar(1);this.dummy.updateMatrix();this.ghostMesh.setMatrixAt(i,this.dummy.matrix);life.setX(i,g.life/g.max);seed.setX(i,g.seed);});
   this.ghostMesh.count=this.ghosts.length;this.ghostMesh.instanceMatrix.needsUpdate=life.needsUpdate=seed.needsUpdate=true;}
  // Overlay quads: camera-facing, grid-snapped, stepped flicker and sideways displacement.
  this.items=this.items.filter(q=>(q.life-=dt)>0);const step=Math.floor(this.time*30),grid=c.grid,right=V(1,0,0);
  if(camera){this.dummy.quaternion.copy(camera.quaternion);right.applyQuaternion(camera.quaternion);}
  const color=new THREE.Color();let n=0;
  for(const q of this.items){q.p.addScaledVector(q.drift,dt);q.drift.multiplyScalar(Math.exp(-5*dt));const t=q.life/q.max,on=hash(step+q.seed)>q.flicker;
   if(!on)continue;const shift=q.kind==='pixel'?0:(hash(step*1.7+q.seed*3)-.5)*q.w*.5;
   this.dummy.position.set(Math.round(q.p.x/grid)*grid,Math.round(q.p.y/grid)*grid,Math.round(q.p.z/grid)*grid).addScaledVector(right,shift);
   this.dummy.scale.set(q.w,q.h,1);this.dummy.updateMatrix();this.quads.setMatrixAt(n,this.dummy.matrix);
   color.copy(q.color).multiplyScalar((q.kind==='data'?.55:1)*Math.min(1,t*1.6));this.quads.setColorAt(n,color);n++;}
  this.quads.count=n;this.quads.instanceMatrix.needsUpdate=true;if(this.quads.instanceColor)this.quads.instanceColor.needsUpdate=true;
 }
 diagnostics(){return{level:+this.level.toFixed(3),quads:this.quads.count,items:this.items.length,ghosts:this.ghosts.length,...this.stats};}
}
