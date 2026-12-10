import * as THREE from './vendor/three.module.js';
import {LightningKit,CYAN,WHITE,BLUE} from './lightning-kit.js?v=r207x';

// Thunder Punch spectacle: lightning gathers into Volt's fist, then the hit detonates in a white-hot
// flash with a fresnel shock dome, punch-facing shock rings, a cone of lightning spears driven through
// the target, branching radial arcs, arcs crawling over the enemy, a directional spark cone and an
// electric scorch on nearby ground. Everything scales with the charge discharged (0 at the 25-charge minimum, 1 at a
// full 100): a fuller charge-up, a bigger flash, dome, rings and scorch, more spears, arcs and sparks, and from a third
// of the way up it calls lightning down out of the sky onto the target, sends a shockwave racing across the ground
// and leaves the spot crackling. Pure visuals; damage and hit-stop live in speedster/battle.
const additive={transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,toneMapped:false,side:THREE.DoubleSide};
const domeFragment=`uniform float opacity;uniform vec3 color;varying vec3 vN;varying vec3 vV;void main(){
 float f=pow(1.-abs(dot(normalize(vN),normalize(vV))),2.2);gl_FragColor=vec4(mix(color,vec3(1.),f*.6)*f*opacity*1.6,1.);}`;
const domeVertex=`varying vec3 vN;varying vec3 vV;void main(){vec4 w=modelMatrix*vec4(position,1.);vN=normalize(mat3(modelMatrix)*normal);vV=cameraPosition-w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`;
const ringFragment=`uniform float opacity;uniform vec3 color;uniform float soft;varying vec2 vUv;void main(){
 float r=length(vUv-.5)*2.;float band=smoothstep(1.-soft,1.-soft*.35,r)*smoothstep(1.,.96,r);
 if(band<.003)discard;gl_FragColor=vec4(mix(color,vec3(1.),band*band*.7)*band*opacity*1.5,1.);}`;
const scorchFragment=`uniform float fade;uniform float seed;varying vec2 vUv;
float h(float n){return fract(sin(n*91.7+seed)*43758.5);}
void main(){vec2 p=vUv-.5;float r=length(p)*2.;if(r>1.)discard;float a=atan(p.y,p.x);
 float cracks=0.;for(int i=0;i<7;i++){float ang=h(float(i))*6.2832;float d=r*abs(sin(a-ang));cracks=max(cracks,smoothstep(.035,0.,d)*step(0.,cos(a-ang))*smoothstep(1.,.15,r)*(.6+.4*h(float(i)+3.)));}
 float core=smoothstep(.45,0.,r);
 vec3 c=mix(vec3(.15,.55,1.),vec3(.85,1.,1.),core);
 gl_FragColor=vec4(c*(cracks*1.3+core*.8)*fade,1.);}`;

export class ThunderPunchFX {
 constructor(scene){
  this.group=new THREE.Group();this.group.name='Thunder Punch FX';scene.add(this.group);
  this.kit=new LightningKit(this.group,{arcs:72,glows:30,sparks:1100,bigArcs:28,sparkColor:new THREE.Color(.35,.85,1)});
  this.dome=new THREE.Mesh(new THREE.SphereGeometry(1,28,18),new THREE.ShaderMaterial({uniforms:{opacity:{value:0},color:{value:CYAN.clone()}},vertexShader:domeVertex,fragmentShader:domeFragment,...additive}));
  this.dome.visible=false;this.dome.frustumCulled=false;this.dome.renderOrder=6;this.group.add(this.dome);
  const ringGeo=new THREE.PlaneGeometry(2,2);
  this.rings=[[.16,6,.32,.18],[.25,4,.42,.3],[.42,7.5,.6,.12]].map(([life,radius,soft,delay])=>{
   const m=new THREE.Mesh(ringGeo,new THREE.ShaderMaterial({uniforms:{opacity:{value:0},color:{value:CYAN.clone()},soft:{value:soft}},vertexShader:`varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,fragmentShader:ringFragment,...additive}));
   m.visible=false;m.frustumCulled=false;m.renderOrder=6;this.group.add(m);return {mesh:m,life,radius,delay,age:Infinity};
  });
  // Ground shockwave for bigger discharges: a flat ring racing out across the ground.
  this.groundRing={mesh:new THREE.Mesh(new THREE.PlaneGeometry(2,2).rotateX(-Math.PI/2),new THREE.ShaderMaterial({uniforms:{opacity:{value:0},color:{value:CYAN.clone()},soft:{value:.22}},vertexShader:`varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,fragmentShader:ringFragment,...additive})),age:Infinity,life:.55,radius:0};
  this.groundRing.mesh.visible=false;this.groundRing.mesh.frustumCulled=false;this.groundRing.mesh.renderOrder=5;this.group.add(this.groundRing.mesh);
  this.scorch=new THREE.Mesh(new THREE.PlaneGeometry(1,1).rotateX(-Math.PI/2),new THREE.ShaderMaterial({uniforms:{fade:{value:0},seed:{value:0}},vertexShader:`varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,fragmentShader:scorchFragment,...additive}));
  this.scorch.visible=false;this.scorch.frustumCulled=false;this.scorch.renderOrder=4;this.group.add(this.scorch);
  this.reset();
 }
 reset(){this.kit.clear();this.age=Infinity;this.chargeAge=Infinity;this.crawl=null;this.residual=null;this.chargePower=0;this.groundRing.age=Infinity;this.groundRing.mesh.visible=false;this.dome.visible=false;this.scorch.visible=false;this.scorchAge=Infinity;for(const r of this.rings){r.age=Infinity;r.mesh.visible=false;}this.impacts=0;}
 // Lightning converges into the fist during the wind-up; a fuller discharge draws more, longer arcs and a bigger glow.
 charge(fist,charge=0){
  fist=new THREE.Vector3().copy(fist);this.chargeAge=0;this.fist=fist;this.chargePower=charge;
  this.kit.glow(fist,{size:1.4*(1+1.4*charge),life:.16+.1*charge,grow:-.4,color:WHITE,peak:.9});
  if(charge>.3)this.kit.glow(fist,{size:4+6*charge,life:.2,grow:-.6,color:BLUE,peak:.45*charge});
  for(let i=0;i<5+Math.round(15*charge);i++){const from=fist.clone().add(new THREE.Vector3(Math.random()-.5,Math.random()-.5,Math.random()-.5).normalize().multiplyScalar((1.4+Math.random()*.8)*(1+1.3*charge)));
   this.kit.arc(from,fist,{life:.12,jag:.2,width:.6+.5*charge,color:i%4===0&&charge>.3?WHITE:CYAN});}
 }
 // Held charge: energy converges on the fist and brightens with the charge share p (0..1).
 gather(dt,fist,p){
  this.gatherClock=(this.gatherClock??0)-dt;
  this.kit.glow(fist,{size:.45+2.2*p,life:.07,grow:0,color:p>.55?WHITE:CYAN,peak:.45+.45*p});
  if(p>.4)this.kit.glow(fist,{size:2+5*p,life:.09,grow:0,color:BLUE,peak:.3*p});
  if(this.gatherClock>0)return;this.gatherClock=.05-.028*p;
  for(let i=0;i<1+Math.round(3*p);i++){const from=fist.clone().add(new THREE.Vector3(Math.random()-.5,Math.random()-.5,Math.random()-.5).normalize().multiplyScalar((.9+Math.random()*.6)*(1+1.2*p)));
   this.kit.arc(from,fist,{life:.1,jag:.18,width:.35+.5*p,color:i%3===0&&p>.4?WHITE:CYAN});}
  if(p>.6&&Math.random()<.5)this.kit.spark(fist,3,3,1,{life:.25,size:.06});
 }
 impact(point,direction,{connected=true,detonated=false,unit=null,groundY=null,charge=0,blast=0}={}){
  const p=new THREE.Vector3().copy(point),d=new THREE.Vector3().copy(direction).normalize(),k=(detonated?1.45:connected?1:.55)*(1+1.5*charge);this.impacts++;
  this.age=0;this.blast=blast;this.point=p;this.direction=d;this.power=k;this.discharge=charge;
  const up=Math.abs(d.y)>.95?new THREE.Vector3(1,0,0):new THREE.Vector3(0,1,0),side=new THREE.Vector3().crossVectors(d,up).normalize(),lift=new THREE.Vector3().crossVectors(side,d).normalize();
  // Flash stack: white-hot core, cyan bloom and a lingering blue halo.
  this.kit.glow(p,{size:1.5*k,life:.1,grow:1.3,color:WHITE,peak:1});
  this.kit.glow(p,{size:3.6*k,life:.26,grow:.8,color:CYAN,peak:.75});
  this.kit.glow(p.clone().addScaledVector(d,1.2*k),{size:6*Math.min(k,1.8),life:.45,grow:.4,color:BLUE,peak:.35});
  // Shock dome and punch-facing rings.
  this.dome.visible=true;this.dome.position.copy(p);this.dome.material.uniforms.color.value.copy(detonated?WHITE:CYAN);
  for(const r of this.rings){r.age=-r.delay*.3;r.mesh.position.copy(p);r.mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0,0,1),d);r.k=Math.min(k,1.45+.25*charge);}
  // Lightning spears driven through the target, fanning in a cone.
  const spears=(connected?7:4)+Math.round(14*charge),flat=new THREE.Vector3(d.x,d.y*.3,d.z).normalize();
  for(let i=0;i<spears;i++){
   const a=Math.random()*Math.PI*2,spread=.1+Math.random()*.2,len=(5+Math.random()*5)*k;
   const dir=flat.clone().addScaledVector(side,Math.cos(a)*spread*1.4).addScaledVector(lift,Math.sin(a)*spread*.7).normalize();
   this.kit.bigArc(p,p.clone().addScaledVector(dir,len),{life:.2+Math.random()*.12+.15*charge,jag:.35,width:(i<2?1.6:1.05)*(1+.6*charge),color:i<2?WHITE:CYAN,maxJag:5+6*charge});
  }
  // Branching radial arcs.
  for(let i=0;i<(connected?8:4)+Math.round(18*charge);i++){
   const dir=new THREE.Vector3(Math.random()-.5,Math.random()-.5,Math.random()-.5).normalize().addScaledVector(d,-.35).normalize();
   const mid=p.clone().addScaledVector(dir,(1.4+Math.random()*1.6)*k),end=mid.clone().add(new THREE.Vector3(Math.random()-.5,Math.random()-.5,Math.random()-.5).multiplyScalar(2.2*k));
   this.kit.arc(p,mid,{life:.16+Math.random()*.1,jag:.3,width:.9,color:CYAN});
   if(Math.random()<.7)this.kit.arc(mid,end,{life:.12+Math.random()*.08,jag:.3,width:.6,color:BLUE});
  }
  // Directional spark cone plus a ring of slower embers.
  this.coneSparks(p,d,side,lift,(connected?110:45)+Math.round(300*charge),24*k);
  this.kit.spark(p,(connected?60:20)+Math.round(160*charge),7*k,2,{life:.45+.4*charge,lifeSpread:.5,size:.12+.06*charge,sizeSpread:.14,gravity:9});
  // Bigger discharges call lightning down out of the sky onto the target and flash the street white.
  if(charge>=.3){const bolts=1+Math.round(3*(charge-.3)/.7),ground=groundY??p.y-1.5;
   for(let i=0;i<bolts;i++){const sky=p.clone().add(new THREE.Vector3((Math.random()-.5)*8,26+Math.random()*16,(Math.random()-.5)*8)),hitAt=i?p.clone().add(new THREE.Vector3((Math.random()-.5)*5*k,0,(Math.random()-.5)*5*k)).setY(ground):p.clone();
    this.kit.bigArc(sky,hitAt,{life:.28+.12*Math.random(),jag:.45,width:2.4+1.4*charge,color:WHITE,maxJag:9});this.kit.glow(hitAt,{size:4*k,life:.3,grow:.6,color:WHITE,peak:.8});}
   this.kit.glow(p,{size:14*charge*k,life:.5,grow:.3,color:BLUE,peak:.35+.3*charge});}
  // Ground shockwave and a crackling residual field.
  if(charge>=.2&&groundY!==null){const g=this.groundRing;g.age=0;g.radius=6+18*charge;g.mesh.position.set(p.x,groundY+.1,p.z);g.mesh.visible=true;}
  this.residual=charge>=.25?{clock:0,until:.4+.9*charge,radius:2.5+4*charge,ground:groundY??p.y}:null;
  // Arcs keep crawling over the struck enemy for a moment.
  this.crawl=connected&&unit?.shapes?.length?{unit,clock:0,until:.45*k}:null;
  // Electric scorch on nearby ground.
  if(groundY!==null&&p.y-groundY<3.2){this.scorch.visible=true;this.scorch.position.set(p.x,groundY+.07,p.z);this.scorch.scale.setScalar(6.5*k);this.scorch.material.uniforms.seed.value=Math.random()*10;this.scorchAge=0;}
 }
 coneSparks(p,d,side,lift,count,speed){
  const kit=this.kit;
  for(let n=0;n<count;n++){
   const i=kit.sparkCursor;kit.sparkCursor=(kit.sparkCursor+1)%kit.sparkCount;
   const a=Math.random()*Math.PI*2,spread=Math.random()*.55;
   const v=d.clone().addScaledVector(side,Math.cos(a)*spread).addScaledVector(lift,Math.sin(a)*spread).normalize().multiplyScalar(speed*(.35+Math.random()*.75));
   kit.sparkPos.setXYZ(i,p.x,p.y,p.z);kit.sparkVel.set([v.x,v.y,v.z],i*3);kit.sparkGravity[i]=12;
   kit.sparkAge[i]=0;kit.sparkMax[i]=.25+Math.random()*.35;kit.sparkSize.setX(i,.1+Math.random()*.16);kit.sparkLife.setX(i,1);
  }
  kit.sparkSize.needsUpdate=true;
 }
 update(dt,{fist=null,recovering=false,charge=this.chargePower||0}={}){
  this.kit.step(dt);
  if(fist&&this.chargeAge<.12){this.chargeAge+=dt;for(let n=0;n<1+Math.round(3*charge);n++)if(Math.random()<.6)this.kit.arc(fist.clone().add(new THREE.Vector3(Math.random()-.5,Math.random()-.5,Math.random()-.5).multiplyScalar(1.6*(1+charge))),fist,{life:.06,jag:.25,width:.5+.4*charge});}
  // Recovery: the fist keeps crackling with short arcs and sparks.
  if(fist&&recovering&&this.age<.8&&Math.random()<.55){const o=new THREE.Vector3(Math.random()-.5,Math.random()-.5,Math.random()-.5).multiplyScalar(.7);
   this.kit.arc(fist,fist.clone().add(o),{life:.07,jag:.35,width:.45});if(Math.random()<.4)this.kit.spark(fist,3,2.5,.8,{life:.25,size:.06});}
  if(this.age===Infinity)return;
  this.age+=dt;const k=this.power;
  const td=this.age/(this.blast>0?.38:.22);this.dome.visible=td<1;
  if(this.dome.visible){const e=1-Math.pow(1-td,3);this.dome.scale.setScalar(this.blast>0?Math.max(.3,e*this.blast):(.3+2.2*e)*Math.min(k,1.6+.4*(this.discharge||0)));this.dome.material.uniforms.opacity.value=(1-td)*(1-td)*.7;}
  for(const r of this.rings){r.age+=dt;const t=r.age/r.life;r.mesh.visible=t>=0&&t<1;if(!r.mesh.visible)continue;
   const e=1-Math.pow(1-t,2.4);r.mesh.scale.setScalar(Math.max(.05,e*r.radius*r.k));r.mesh.material.uniforms.opacity.value=(1-t)*.95;}
  if(this.crawl){const c=this.crawl;c.clock+=dt;
   if(c.clock<c.until&&c.unit.shapes?.length&&Math.random()<.65){const s=c.unit.shapes[Math.floor(Math.random()*c.unit.shapes.length)],h=s.half||{x:1,y:1,z:1};
    const rnd=()=>new THREE.Vector3((Math.random()-.5)*2*(h.x||1),(Math.random()-.5)*2*(h.y||1),(Math.random()-.5)*2*(h.z||1));
    const a=new THREE.Vector3().copy(s.center).add(rnd()),b=new THREE.Vector3().copy(s.center).add(rnd());this.kit.arc(a,b,{life:.08,jag:.3,width:.7,color:Math.random()<.3?WHITE:CYAN});}
   if(c.clock>=c.until)this.crawl=null;}
  const g=this.groundRing;if(g.age!==Infinity){g.age+=dt;const t=g.age/g.life;if(t>=1){g.age=Infinity;g.mesh.visible=false;}else{const e=1-Math.pow(1-t,2.2);g.mesh.scale.setScalar(Math.max(.05,e*g.radius));g.mesh.material.uniforms.opacity.value=(1-t)*(1-t)*1.1;}}
  if(this.residual){const r=this.residual;r.clock+=dt;
   if(r.clock<r.until&&Math.random()<.7){const a=Math.random()*Math.PI*2,d=Math.random()*r.radius,to=new THREE.Vector3(this.point.x+Math.cos(a)*d,r.ground+.1,this.point.z+Math.sin(a)*d);
    this.kit.arc(this.point,to,{life:.07+.05*Math.random(),jag:.4,width:.55+.5*(this.discharge||0),color:Math.random()<.3?WHITE:CYAN});if(Math.random()<.3)this.kit.spark(to,4,3,1.2,{life:.3,size:.08});}
   if(r.clock>=r.until)this.residual=null;}
  if(this.scorchAge!==Infinity){this.scorchAge+=dt;const t=this.scorchAge/1.6;this.scorch.material.uniforms.fade.value=t<.05?t/.05:Math.max(0,1-t)*(1-t);if(t>=1){this.scorch.visible=false;this.scorchAge=Infinity;}}
  if(this.age>1.6&&!this.crawl&&!this.residual&&this.groundRing.age===Infinity&&this.scorchAge===Infinity)this.age=Infinity;
 }
}
