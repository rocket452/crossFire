import * as THREE from './vendor/three.module.js';
import {glowBillboard} from './lightning-kit.js?v=r207x';
// Pyroclast's flight jets. Two boot jets burn straight down to hold him in the air (they swell when he climbs or accelerates and
// lean against his motion), and short, hard lateral bursts shoot out of the hand or hip on the side opposite to a sharp change of
// direction. Each jet is a tapered cone of fire with scrolling noise and standing shock diamonds, so it reads as an exhaust, not
// a flame. Additive, unlit, pooled: 2 boot jets, 2 hand puffs and a small pool of burst jets, nothing is created while flying.
const vertex=`varying vec2 vUv;varying vec3 vN;varying vec3 vV;void main(){vUv=uv;vec4 w=modelMatrix*vec4(position,1.);vN=normalize(mat3(modelMatrix)*normal);vV=normalize(cameraPosition-w.xyz);gl_Position=projectionMatrix*viewMatrix*w;}`;
const fragment=`uniform float uTime;uniform float uSeed;uniform float uPower;uniform float uHeat;varying vec2 vUv;varying vec3 vN;varying vec3 vV;
float h21(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
void main(){
 float h=vUv.y,ang=vUv.x*6.2832;
 float face=pow(abs(dot(normalize(vN),normalize(vV))),1.15);                    // solid core, soft edge
 float swirl=ang*1.5+h*2.6-uTime*4.;
 float n=vn(vec2(swirl+uSeed,h*5.-uTime*15.))*.6+vn(vec2(ang*3.4-h*2.+uSeed*2.,h*12.-uTime*26.))*.4;
 float diamonds=(.72+.28*sin(h*32.-uTime*38.+uSeed))*(.85+.15*cos(h*14.-uTime*22.));  // standing Mach shock rings
 float sputter=uHeat<.5?smoothstep(.28,.65,vn(vec2(uTime*14.+uSeed,h*3.))):1.;       // broken flame when burned out / stunned
 float a=face*pow(1.-h,.78)*smoothstep(0.,.04,h)*(.52+.75*n)*diamonds*sputter*uPower*1.75;
 vec3 whiteHot=vec3(1.,.98,.86),hot=vec3(1.,.92,.65),mid=vec3(1.,.48,.11),cool=vec3(.78,.12,.03);
 float drive=clamp((uHeat-.8)/.7,0.,1.);
 vec3 core=mix(hot,whiteHot,drive);
 vec3 c=mix(mix(core,mid,smoothstep(.0,.34+drive*.12,h+(1.-face)*.38)),cool,smoothstep(.48,1.,h+(1.-n)*.28));
 gl_FragColor=vec4(c*(.95+.55*face+drive*.35),clamp(a,0.,1.));}`;
const coneGeo=new THREE.ConeGeometry(.5,1,16,6,true);coneGeo.translate(0,.5,0);   // wide nozzle at y=0, tip at y=1
// Remap v so it is 0 at the nozzle and 1 at the tip whatever the generator's convention.
{const uv=coneGeo.getAttribute('uv'),pos=coneGeo.getAttribute('position');for(let i=0;i<uv.count;i++)uv.setY(i,Math.min(1,Math.max(0,pos.getY(i))));}

const UP=new THREE.Vector3(0,1,0),DOWN_BIAS=new THREE.Vector3(0,-.08,0),A=new THREE.Vector3(),B=new THREE.Vector3(),C=new THREE.Vector3(),Q=new THREE.Quaternion();
export const JETS=Object.freeze({burstSeconds:.3,burstCooldown:.55,burstAccel:5.5,burstPool:4});

function makeJet(parent,seed){
 const material=new THREE.ShaderMaterial({uniforms:{uTime:{value:0},uSeed:{value:seed},uPower:{value:1},uHeat:{value:1}},vertexShader:vertex,fragmentShader:fragment,
  transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,side:THREE.DoubleSide,toneMapped:false,fog:false});
 const mesh=new THREE.Mesh(coneGeo,material);mesh.frustumCulled=false;mesh.renderOrder=8;mesh.visible=false;
 const glow=glowBillboard('#ff8a2a',3);glow.visible=false;glow.renderOrder=8;
 parent.add(mesh,glow);return {mesh,glow,material,power:0};
}
// Aim a jet: base at `from`, pointing along unit `dir`, `length` long and `width` wide at the nozzle.
function place(jet,from,dir,length,width,power,time,heat=1){
 jet.mesh.visible=jet.glow.visible=power>.02;if(!jet.mesh.visible)return;
 jet.mesh.position.copy(from);Q.setFromUnitVectors(UP,dir);jet.mesh.quaternion.copy(Q);jet.mesh.scale.set(width,length,width);
 jet.material.uniforms.uTime.value=time;jet.material.uniforms.uPower.value=power;jet.material.uniforms.uHeat.value=heat;
 jet.glow.position.copy(from).addScaledVector(dir,length*.12);jet.glow.scale.setScalar(width*3.2*(.8+.4*power));jet.glow.material.uniforms.opacity.value=Math.min(1,power)*.72;
}
export class PyroclastJets {
 constructor(scene,scale=1){
  this.scale=scale;this.group=new THREE.Group();this.group.name='Pyroclast flight jets';scene.add(this.group);
  this.boots=[makeJet(this.group,1.3),makeJet(this.group,4.1)];
  this.hands=[makeJet(this.group,2.2),makeJet(this.group,5.7)];
  this.bursts=Array.from({length:JETS.burstPool},(_,i)=>({jet:makeJet(this.group,7+i*1.7),age:Infinity,from:new THREE.Vector3(),dir:new THREE.Vector3(0,1,0),size:1,heat:1}));
  this.accel=new THREE.Vector3();this.lastVel=new THREE.Vector3();this.cooldown=0;this.thrust=.6;this.handHeat=[0,0];this.phase=Math.random()*10;this.ready=false;this.burstsFired=0;
 }
 clear(){this.group.visible=false;for(const j of [...this.boots,...this.hands])j.mesh.visible=j.glow.visible=false;for(const b of this.bursts){b.age=Infinity;b.jet.mesh.visible=b.jet.glow.visible=false;}this.ready=false;this.cooldown=0;this.handHeat[0]=this.handHeat[1]=0;}
 // frame: {flying, velocity (world), bootL, bootR (world nozzle points), handL, handR, side (the body's right, world), fwd (world forward),
 //         pelvis (world), fury (0..1), dashing, burnedOut, spark(pos,count,speed,up,opts), onBurst(dir, localSide)}
 update(dt,t,f){
  this.group.visible=f.flying;if(!f.flying){this.ready=false;return;}
  const k=this.scale,time=t+this.phase;
  // Smoothed acceleration from the velocity change (the flight steers with a capped acceleration).
  if(!this.ready){this.lastVel.copy(f.velocity);this.accel.set(0,0,0);this.ready=true;}
  if(dt>0){A.copy(f.velocity).sub(this.lastVel).divideScalar(dt);this.accel.lerp(A,Math.min(1,dt*8));}this.lastVel.copy(f.velocity);
  const climb=THREE.MathUtils.clamp(this.accel.y/6+f.velocity.y/10,-.5,1),push=Math.min(1,this.accel.length()/9);
  const dashing=!!f.dashing,burnedOut=!!f.burnedOut,stunned=!!f.stunned;
  const target=dashing?1.42:burnedOut?.14+.12*Math.max(0,Math.sin(t*19)):stunned?.18+.1*Math.sin(t*23):THREE.MathUtils.clamp(.55+.35*climb+.25*push,.25,1.15);
  this.thrust+=(target-this.thrust)*Math.min(1,dt*(dashing?16:5));
  const flick=dashing?(1.05+.12*Math.sin(time*48)):(.9+.1*Math.sin(time*37)+.06*Math.sin(time*61));
  const jetHeat=dashing?1.45:(burnedOut||stunned)?.32:Math.max(.85,f.fury??1);
  // Boot jets: straight down, tilted against the motion so the thrust vector visibly pushes him along.
  const lean=B.copy(f.velocity).multiplyScalar(dashing?-.09:-.045).clampLength(0,dashing?1.45:.55);
  for(const [i,pt] of [f.bootL,f.bootR].entries()){
   const sputter=burnedOut?(.5+.5*Math.sin(time*(17+i*7))):1;
   const dir=A.set(0,-1,0).add(lean).normalize(),power=Math.min(1.45,this.thrust*flick*(i?1:.95)*sputter);
   place(this.boots[i],pt,dir,(1.8+3.6*this.thrust)*k*flick,.9*k*(.8+.32*this.thrust),power,time,jetHeat);
   if(Math.random()<dt*(dashing?36:14)*Math.max(.35,this.thrust)){
    C.copy(pt).addScaledVector(dir,.6*k);
    f.spark(C,dashing?2:1,dashing?4.5:1.5,burnedOut?-1:-5,{life:.45,size:dashing?.11:.07,sizeSpread:.06,gravity:burnedOut?16:8,spread:.15*k});
   }
  }
  // Hand puffs: the palms vent a little thrust that flares for a moment when a burst fires on that side or during dash.
  for(const [i,pt] of [f.handL,f.handR].entries()){
   this.handHeat[i]=dashing?Math.max(this.handHeat[i],.9):Math.max(0,this.handHeat[i]-dt*3);
   const power=burnedOut?0:Math.max(0,.22*this.thrust*flick+this.handHeat[i]);
   place(this.hands[i],pt,A.set(0,-1,0).add(lean).normalize(),(.55+1.45*this.handHeat[i])*k,.28*k*(dashing?1.35:1),power,time,jetHeat);
  }
  // Lateral bursts: a sharp horizontal change of direction fires a short hard jet out of the opposite side.
  this.cooldown=Math.max(0,this.cooldown-dt);
  const horiz=A.set(this.accel.x,0,this.accel.z),mag=horiz.length();
  if(!stunned&&!burnedOut&&this.cooldown<=0&&mag>JETS.burstAccel){
   const dirAccel=horiz.divideScalar(mag),sideAmt=dirAccel.dot(f.side),fwdAmt=dirAccel.dot(f.fwd);
   const exhaust=B.copy(dirAccel).multiplyScalar(-1).add(DOWN_BIAS).normalize();   // the jet points against the acceleration
   let from;
   if(Math.abs(sideAmt)>=Math.abs(fwdAmt)){const hand=sideAmt>0?0:1;from=C.copy(hand===0?f.handL:f.handR);this.handHeat[hand]=1.25;}
   else from=C.copy(f.pelvis).addScaledVector(f.fwd,fwdAmt>0?-.6*k:.6*k);
   this.fire(from,exhaust,Math.min(1.35,.72+mag/12),f,jetHeat);this.cooldown=JETS.burstCooldown;
  }
  for(const b of this.bursts){
   if(b.age===Infinity)continue;b.age+=dt;const u=b.age/JETS.burstSeconds;
   if(u>=1){b.age=Infinity;b.jet.mesh.visible=b.jet.glow.visible=false;continue;}
   const grow=Math.min(1,u*6),fade=(1-u)*(1-u),power=1.28*fade*(.8+.2*Math.sin(time*80));
   place(b.jet,b.from,b.dir,(.6+4.4*grow)*k*b.size,(.52+.35*(1-u))*k*b.size,power,time,b.heat);
  }
 }
 fire(from,dir,size,f,heat=1){
  const b=this.bursts.find(x=>x.age===Infinity)||this.bursts.reduce((m,x)=>x.age>m.age?x:m);
  b.age=0;b.from.copy(from);b.dir.copy(dir);b.size=size;b.heat=heat;this.burstsFired++;
  C.copy(from).addScaledVector(dir,1.2*this.scale);
  f.spark(C,16,5.5,1.5,{life:.42,size:.085,sizeSpread:.085,gravity:5});
  f.onBurst?.(dir);
 }
 dispose(){this.group.removeFromParent();for(const j of [...this.boots,...this.hands,...this.bursts.map(b=>b.jet)]){j.material.dispose();j.glow.material?.dispose?.();}}
}

