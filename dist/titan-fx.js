import * as THREE from './vendor/three.module.js';
import {PyroclastFX} from './pyroclast-fx.js?v=r378x';
import {glowBillboard} from './lightning-kit.js?v=r378x';

// TITAN-06 visuals: chest beam, lens charge, rocket-fist thruster, knuckle-blaster rounds, the rocket-punch aim line
// and the backflip shockwave ring. Explosions, telegraph/scorch decals, sparks and glows come from the shared
// PyroclastFX kit. Gameplay lives in titan.js.
// Cyberpunk palette (matches the makeover in titan-cyber.js): magenta beam, cyan thrusters, rounds and shockwave.
export const TITAN_GOLD=new THREE.Color('#ff3fd8'),TITAN_HOT=new THREE.Color('#ffe6ff'),TITAN_RED=new THREE.Color('#ff4a2a'),TITAN_CYAN=new THREE.Color('#3ff0ff');
const UP=new THREE.Vector3(0,1,0);
const additive={transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,toneMapped:false};

// Open cylinder whose alpha fades towards its top and bottom rims (uv.y), for the beam sheath and the shock ring.
function bandMaterial(color,{opacity=1,edge=.35}={}){
 return new THREE.ShaderMaterial({uniforms:{color:{value:new THREE.Color(color)},opacity:{value:opacity},time:{value:0}},side:THREE.DoubleSide,...additive,
  vertexShader:`varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader:`varying vec2 vUv;uniform vec3 color;uniform float opacity;uniform float time;void main(){
   float rim=smoothstep(0.,${edge.toFixed(2)},vUv.y)*smoothstep(1.,1.-${edge.toFixed(2)},vUv.y);
   float ripple=.8+.2*sin(vUv.x*40.+time*18.);gl_FragColor=vec4(color*rim*ripple*opacity,rim*opacity);}`});
}
// Ground strip with chevrons scrolling away from the Titan: the rocket fist's lane.
function laneMaterial(){
 return new THREE.ShaderMaterial({uniforms:{time:{value:0},opacity:{value:0},lock:{value:0}},side:THREE.DoubleSide,...additive,
  vertexShader:`varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader:`varying vec2 vUv;uniform float time;uniform float opacity;uniform float lock;void main(){
   float side=smoothstep(.5,.38,abs(vUv.x-.5));float edge=smoothstep(.5,.44,abs(vUv.x-.5))-smoothstep(.42,.36,abs(vUv.x-.5));
   float chevron=step(.55,fract(vUv.y*14.-abs(vUv.x-.5)*2.-time*(2.+4.*lock)));
   vec3 c=mix(vec3(1.,.55,.12),vec3(1.,.16,.08),lock);float a=(edge*.9+side*chevron*.45)*opacity*smoothstep(0.,.06,vUv.y);
   gl_FragColor=vec4(c*a,a);}`});
}

export class TitanFX {
 constructor(scene){
  this.kit=new PyroclastFX(scene);this.group=this.kit.group;this.time=0;
  // Chest beam: sheath, white core, lens bloom and an impact glow.
  this.beam=new THREE.Mesh(new THREE.CylinderGeometry(1,1.15,1,18,1,true),bandMaterial(TITAN_GOLD,{edge:.02}));
  this.beamCore=new THREE.Mesh(new THREE.CylinderGeometry(.42,.5,1,10,1,true),new THREE.MeshBasicMaterial({color:'#ffffff',...additive,opacity:.95}));
  this.lensGlow=glowBillboard(TITAN_GOLD,8);this.lensHot=glowBillboard(TITAN_HOT,9);this.beamHit=glowBillboard(TITAN_GOLD,8);
  for(const m of [this.beam,this.beamCore]){m.frustumCulled=false;m.renderOrder=8;m.visible=false;}
  this.group.add(this.beam,this.beamCore,this.lensGlow,this.lensHot,this.beamHit);
  this.lensGlow.visible=this.lensHot.visible=this.beamHit.visible=false;
  // Lens sight line during the charge (thin, red): where the sweep will start.
  this.sight=new THREE.Mesh(new THREE.CylinderGeometry(.09,.09,1,6,1,true),new THREE.MeshBasicMaterial({color:'#ff3a1e',...additive,opacity:.7}));
  this.sight.frustumCulled=false;this.sight.visible=false;this.group.add(this.sight);
  // Rocket-fist thruster: flame cone, core and glow, pointing back along the fist's flight.
  this.flame=new THREE.Mesh(new THREE.ConeGeometry(1.25,1,16,2,true),new THREE.MeshBasicMaterial({color:'#42dfff',...additive,opacity:.82,side:THREE.DoubleSide}));
  this.flameCore=new THREE.Mesh(new THREE.ConeGeometry(.62,1,12,2,true),new THREE.MeshBasicMaterial({color:'#fff4cf',...additive,opacity:.98}));
  this.flameGlow=glowBillboard('#3ff0ff',8);
  for(const m of [this.flame,this.flameCore]){m.frustumCulled=false;m.renderOrder=8;}
  this.group.add(this.flame,this.flameCore,this.flameGlow);this.setThruster(null);
  // Knuckle-blaster rounds.
  this.bolts=Array.from({length:16},()=>{
   const g=new THREE.Group();g.visible=false;
   const body=new THREE.Mesh(new THREE.CylinderGeometry(.22,.22,3.2,8),new THREE.MeshBasicMaterial({color:'#b8fcff',...additive}));
   const glow=glowBillboard(TITAN_CYAN,8);glow.scale.setScalar(3.4);body.frustumCulled=false;g.add(body,glow);this.group.add(g);return{group:g,body,glow};
  });
  this.muzzleGlow=glowBillboard(TITAN_HOT,9);this.muzzleGlow.visible=false;this.group.add(this.muzzleGlow);this.muzzleAge=1;
  // Rocket-punch lane on the ground.
  this.lane=new THREE.Mesh(new THREE.PlaneGeometry(1,1),laneMaterial());this.lane.geometry.translate(0,.5,0);this.lane.rotation.order='YXZ';
  this.lane.frustumCulled=false;this.lane.renderOrder=5;this.lane.visible=false;this.group.add(this.lane);
  // Backflip shockwave: a low glowing wall that expands from the landing point.
  this.ring=new THREE.Mesh(new THREE.CylinderGeometry(1,1,1,64,1,true),bandMaterial('#5ff3ff',{edge:.45}));this.ring.geometry.translate(0,.5,0);
  this.ring.frustumCulled=false;this.ring.renderOrder=6;this.ring.visible=false;this.group.add(this.ring);
 }
 setEnabled(on){this.kit.setEnabled(on);}
 clear(){
  if(this.cloud){
   this.cloud.visible=false;this.cloudEnd=0;
   const burn=this.cloud.geometry.attributes.burn;burn.array.fill(0);burn.needsUpdate=true;
  }
  this.clearBoots();this.kit.clear();this.setBeam(null);this.setCharge(null);this.setSight(null);this.setThruster(null);this.setLane(null);this.setRing(null);for(const b of this.bolts)b.group.visible=false;this.muzzleGlow.visible=false;}
 // ---- chest beam ---------------------------------------------------------
 setCharge(point,level=0){
  const on=!!point&&level>0;this.lensGlow.visible=this.lensHot.visible=on;if(!on)return;
  this.lensGlow.position.copy(point);this.lensHot.position.copy(point);
  const flicker=.9+.1*Math.sin(this.time*47);
  this.lensGlow.scale.setScalar((2+7*level)*flicker);this.lensGlow.material.uniforms.opacity.value=.35+.5*level;
  this.lensHot.scale.setScalar((.8+2.6*level)*flicker);this.lensHot.material.uniforms.opacity.value=.5+.5*level;
 }
 setSight(from,to){
  this.sight.visible=!!from;if(!from)return;const d=to.clone().sub(from),l=d.length();
  this.sight.position.copy(from).addScaledVector(d,.5);this.sight.quaternion.setFromUnitVectors(UP,d.normalize());this.sight.scale.set(1,l,1);
 }
 setBeam(from,to,fade=1,radius=1.8){
  const on=!!from;this.beam.visible=this.beamCore.visible=this.beamHit.visible=on;if(!on)return;
  const d=to.clone().sub(from),l=Math.max(.1,d.length()),q=new THREE.Quaternion().setFromUnitVectors(UP,d.clone().normalize()),pulse=1+.1*Math.sin(this.time*55);
  for(const m of [this.beam,this.beamCore]){m.position.copy(from).addScaledVector(d,.5);m.quaternion.copy(q);}
  this.beam.scale.set(radius*.62*pulse*fade,l,radius*.62*pulse*fade);this.beam.material.uniforms.opacity.value=.95*fade;
  this.beamCore.scale.set(radius*.5*fade,l,radius*.5*fade);this.beamCore.material.opacity=.95*fade;
  this.beamHit.position.copy(to);this.beamHit.scale.setScalar(radius*5*pulse*fade);this.beamHit.material.uniforms.opacity.value=.85*fade;
  this.kit.flash(to,.55*fade);
 }
 // One pool of expanding billboards. Only spawn data is uploaded, the
 // shader advects each puff along its initial exhaust velocity and cools it.
 smoke(p,velocity,size,life,heat){
  if(!this.cloud){
   const count=96,plane=new THREE.PlaneGeometry(1,1),g=new THREE.InstancedBufferGeometry();
   g.setIndex(plane.index);g.setAttribute('position',plane.attributes.position);
   for(const key of ['originTime','windSize','burn'])g.setAttribute(key,new THREE.InstancedBufferAttribute(new Float32Array(count*4),4));
   g.instanceCount=count;
   const material=new THREE.ShaderMaterial({
    transparent:true,depthWrite:false,toneMapped:false,uniforms:{clock:{value:0}},
    vertexShader:`attribute vec4 originTime,windSize,burn;
     uniform float clock;varying vec2 v;varying vec3 info;
     void main(){
      float age=clock-originTime.w,t=age/max(.001,burn.x);
      if(t>=1.||t<0.||burn.x<=0.){gl_Position=vec4(2.,2.,2.,1.);return;}
      vec3 p=originTime.xyz+windSize.xyz*(1.-exp(-age*3.))*.33;
      p.y+=age*age*2.;
      vec4 view=modelViewMatrix*vec4(p,1.);
      view.xy+=position.xy*windSize.w*(.48+sqrt(t));
      gl_Position=projectionMatrix*view;
      v=position.xy*2.;info=vec3(t,burn.y,burn.z);
     }`,
    fragmentShader:`varying vec2 v;varying vec3 info;
     void main(){
      float t=info.x;
      vec2 q=v*5.+vec2(info.z,3.*t);
      float n=.11*sin(q.x+sin(q.y))+.09*cos(1.7*q.y+q.x)+.05*sin(3.*q.x-2.*q.y);
      float d=length(v)+n;
      float alpha=(1.-smoothstep(.43,1.,d))*(1.-smoothstep(.13,1.,t));
      float hot=info.y*(1.-smoothstep(.01,.52,t))*(1.-.65*d);
      vec3 c=mix(vec3(.09,.08,.13),vec3(.38,.34,.4),clamp(d*.72+v.y*.32,0.,1.));
      c=mix(c,vec3(1.,.23,.045),smoothstep(.08,.46,hot));
      c=mix(c,vec3(1.,.98,.74),smoothstep(.48,.92,hot));
      gl_FragColor=vec4(c,alpha*.86);
     }`});
   this.cloud=new THREE.Mesh(g,material);this.cloud.frustumCulled=false;
   this.cloud.renderOrder=3;this.group.add(this.cloud);this.cursor=0;
  }
  const g=this.cloud.geometry,i=this.cursor++%g.instanceCount,a=g.attributes;
  a.originTime.setXYZW(i,p.x,p.y,p.z,this.time);
  a.windSize.setXYZW(i,velocity.x,velocity.y,velocity.z,size);
  a.burn.setXYZW(i,life,heat,i*8.31,0);
  a.originTime.needsUpdate=a.windSize.needsUpdate=a.burn.needsUpdate=true;
  this.cloud.visible=true;this.cloudEnd=Math.max(this.cloudEnd||0,this.time+life);
 }
 // Two nested tapered flames per foot in one draw, allocated only on death.
 clearBoots(){
  if(!this.boots)return;
  this.boots.visible=false;
  this.nozzle.scale.setScalar(0);this.nozzle.updateMatrix();
  for(let i=0;i<4;i++)this.boots.setMatrixAt(i,this.nozzle.matrix);
 }
 bootPlume(index,p,dir,power,emit){
  if(!this.boots){
   const geo=new THREE.ConeGeometry(1,1,10,1,true);
   geo.translate(0,.5,0);
   const mat=new THREE.MeshBasicMaterial({...additive,opacity:.84});
   const mesh=this.boots=new THREE.InstancedMesh(geo,mat,4);
   mesh.frustumCulled=false;this.group.add(mesh);
   this.nozzle=new THREE.Object3D();this.clearBoots();
   for(let i=0;i<4;i++)mesh.setColorAt(i,i%2?TITAN_HOT:TITAN_RED);
  }
  const n=this.nozzle,m=this.boots;
  n.position.copy(p);n.quaternion.setFromUnitVectors(UP,dir);
  const length=power*(10+1.4*Math.sin(this.time*49+index));
  for(let k=0;k<2;k++){
   const w=Math.sqrt(power)*(k?.94:1.75);
   n.scale.set(w,length*(k?.68:1),w);n.updateMatrix();m.setMatrixAt(2*index+k,n.matrix);
  }
  m.instanceMatrix.needsUpdate=true;
  if(power<.05)return;
  m.visible=true;
  this.kit.kit.glow(p,{size:6*power,life:.08,color:TITAN_HOT,peak:.95});
  this.kit.kit.glow(p.clone().addScaledVector(dir,length*.56),{size:4*power,life:.13,color:TITAN_GOLD,peak:.72});
  if(emit)this.smoke(p.clone().addScaledVector(dir,length*.52),dir.clone().multiplyScalar(21),5,.88,.85);
 }
 // ---- rocket fist ----------------------------------------------------------
 setThruster(origin,direction,power=1){
  const on=!!origin&&power>0;this.flame.visible=this.flameCore.visible=this.flameGlow.visible=on;if(!on)return;
  const flicker=power*(.85+.15*Math.sin(this.time*70)*Math.sin(this.time*23)),back=direction.clone().negate(),q=new THREE.Quaternion().setFromUnitVectors(UP,direction);
  // Cones point +Y: aim the tip backwards (the flame trails the fist).
  for(const [m,len] of [[this.flame,8.8],[this.flameCore,6.1]]){m.quaternion.copy(q);m.scale.set(flicker,len*flicker,flicker);m.position.copy(origin).addScaledVector(back,len*flicker*.5);}
  this.flameGlow.position.copy(origin);this.flameGlow.scale.setScalar(9*flicker);this.flameGlow.material.uniforms.opacity.value=.9*power;
 }
 setLane(from,to,{opacity=1,lock=0,width=5.2}={}){
  this.lane.visible=!!from&&opacity>0;if(!this.lane.visible)return;
  const d=to.clone().sub(from);d.y=0;const l=Math.max(1,d.length());
  this.lane.position.set(from.x,from.y+.12,from.z);this.lane.rotation.set(Math.PI/2,Math.atan2(d.x,d.z),0); // strip +Y lies along +Z, then yaws onto the lane
  this.lane.scale.set(width,l,1);const u=this.lane.material.uniforms;u.opacity.value=opacity;u.lock.value=lock;
 }
 // ---- knuckle blaster --------------------------------------------------------
 bolt(){return this.bolts.find(b=>!b.group.visible)||null;}
 placeBolt(art,position,direction){art.group.visible=true;art.group.position.copy(position);art.body.quaternion.setFromUnitVectors(UP,direction);}
 muzzleFlash(position){this.muzzleGlow.visible=true;this.muzzleGlow.position.copy(position);this.muzzleAge=0;this.kit.kit.glow(position,{size:3.2,life:.14,color:TITAN_HOT,peak:.9});this.kit.flash(position,.6);}
 // ---- backflip ring --------------------------------------------------------------
 setRing(center,radius,height,opacity){
  this.ring.visible=!!center&&opacity>0;if(!this.ring.visible)return;
  this.ring.position.copy(center);this.ring.scale.set(radius,height,radius);this.ring.material.uniforms.opacity.value=opacity;
 }
 update(dt){
  this.time+=dt;
  if(this.cloud?.visible){
   this.cloud.material.uniforms.clock.value=this.time;
   this.cloud.visible=this.time<this.cloudEnd;
  }
  for(const m of [this.beam.material,this.ring.material,this.lane.material])m.uniforms.time.value=this.time;
  this.muzzleAge+=dt;if(this.muzzleGlow.visible){const t=this.muzzleAge/.12;if(t>=1)this.muzzleGlow.visible=false;else{this.muzzleGlow.scale.setScalar(3+5*t);this.muzzleGlow.material.uniforms.opacity.value=1-t;}}
  this.kit.update(dt);
 }
}
