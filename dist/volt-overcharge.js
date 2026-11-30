import * as THREE from './vendor/three.module.js';
// Volt's overcharge: above 75% charge he visibly brims with lightning, building to a full-charge peak.
// Intensity s = (charge - threshold) / (1 - threshold), from 0 at 75% to 1 at 100%. Layers:
//  - Aura: a crisp fresnel capsule around his body with lightning streaks climbing it, flickering in steps.
//  - Body arcs: branching arcs jumping between his hands, feet, head and chest (drawn by RunnerElectric's arcs).
//  - Ground arcs: while he stands on something, bolts lash from his limbs to the street around him.
//  - Sparks: a capped pool of small blue-white shards spitting off him.
//  - Light: his electric point light flickers brighter.
//  - Full charge (100%): a lightning bolt from the sky strikes him, a shock ring runs out along the ground and the
//    aura flares. It fires once each time the tank fills.
export const VOLT_OVERCHARGE=Object.freeze({
 threshold:.75,
 aura:{radius:.58,height:2.05,color:'#43d9ff',core:'#eaffff',opacity:[.22,.62],flare:.9,steps:18},
 // [at 75%, at 100%] pairs.
 arcs:{interval:[.11,.035],perBurst:[1,3],life:.12,width:[.012,.03],amp:[.12,.24]},
 ground:{interval:[1.1,.3],reach:[1.3,3.4],life:.17,width:.022},
 sparks:{pool:56,rate:[8,46],speed:[2.2,5],life:.36,gravity:9},
 light:{boost:[2.5,9],flicker:.55},
 full:{at:.995,bolt:{height:26,life:.32,width:.06,amp:1.1},ring:{radius:6,life:.55},flare:.6}
});
// The capsule-shaped shell around Volt is switched off; the arcs, sparks, ground bolts and light still scale with charge.
const A_SHOWN=false;
const lerp=(a,b,t)=>a+(b-a)*t,range=(pair,s)=>lerp(pair[0],pair[1],s);
const LIMBS=['B_Head','B_L_Hand','B_R_Hand','B_L_Foot','B_R_Foot','B_Spine2','B_Spine1','B_Pelvis'];

export class VoltOvercharge{
 constructor(scene,fx,config=VOLT_OVERCHARGE){
  this.config=config;this.fx=fx;this.root=new THREE.Group();this.root.name='Volt overcharge';scene.add(this.root);
  const A=config.aura;
  this.auraUniforms={uTime:{value:0},uLevel:{value:0},uColor:{value:new THREE.Color(A.color)},uCore:{value:new THREE.Color(A.core)},uSteps:{value:A.steps}};
  const capsule=new THREE.CapsuleGeometry(A.radius,A.height-2*A.radius,4,12).translate(0,A.height/2,0);
  this.aura=new THREE.Mesh(capsule,new THREE.ShaderMaterial({uniforms:this.auraUniforms,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,side:THREE.DoubleSide,toneMapped:false,
   vertexShader:`varying vec3 vN;varying vec3 vV;varying vec3 vP;void main(){vP=position;vec4 mv=modelViewMatrix*vec4(position,1.0);vN=normalize(normalMatrix*normal);vV=normalize(-mv.xyz);gl_Position=projectionMatrix*mv;}`,
   fragmentShader:`uniform float uTime;uniform float uLevel;uniform vec3 uColor;uniform vec3 uCore;uniform float uSteps;varying vec3 vN;varying vec3 vV;varying vec3 vP;
float h(float n){return fract(sin(n*12.9898)*43758.5453);}
void main(){float rim=pow(1.0-abs(dot(normalize(vN),normalize(vV))),2.8);float a=atan(vP.z,vP.x);float st=floor(uTime*uSteps);
 float lane=floor((a+3.1416)*1.75);float climb=fract(vP.y*1.6-uTime*2.4+h(lane+st*.13)*.8);float streak=step(0.86,climb)*step(0.45,h(lane*3.1+st));
 float flick=0.75+0.25*h(st);float alpha=uLevel*flick*(rim*0.85+streak*(0.35+rim));vec3 c=mix(uColor,uCore,clamp(streak+rim*rim*0.6,0.0,1.0));
 gl_FragColor=vec4(c*alpha,1.0);}`}));
  this.aura.renderOrder=4;this.aura.frustumCulled=false;this.aura.visible=false;this.root.add(this.aura);
  // Sparks.
  const S=config.sparks,spark=new THREE.BoxGeometry(1,1,1);
  this.sparks=new THREE.InstancedMesh(spark,new THREE.MeshBasicMaterial({color:'#dffbff',transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,toneMapped:false}),S.pool);
  this.sparks.count=0;this.sparks.frustumCulled=false;this.root.add(this.sparks);this.sparkList=[];this.sparkClock=0;
  // Full-charge shock ring.
  this.ring=new THREE.Mesh(new THREE.RingGeometry(.86,1,48).rotateX(-Math.PI/2),new THREE.MeshBasicMaterial({color:'#7cecff',transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,side:THREE.DoubleSide,toneMapped:false}));
  this.ring.visible=false;this.ring.frustumCulled=false;this.root.add(this.ring);
  this.dummy=new THREE.Object3D();this.up=new THREE.Vector3(0,1,0);this.reset();
 }
 reset(){this.level=0;this.s=0;this.time=0;this.arcClock=0;this.groundClock=0;this.flare=0;this.ringAge=Infinity;this.wasFull=true;this.sparkList.length=0;this.sparks.count=0;this.aura.visible=false;this.ring.visible=false;
  this.stats={arcs:0,groundArcs:0,sparks:0,fullStrikes:0};this.lightBoost=0;}
 // Points on his body: real bones when the character has them, otherwise points on the aura capsule.
 points(character,position,normal){
  const out=[];if(character?.nodes)for(const name of LIMBS)if(character.nodes[name])out.push(character.world(name));
  if(out.length<4){const q=new THREE.Quaternion().setFromUnitVectors(this.up,normal);for(let i=0;i<6;i++){const a=Math.random()*Math.PI*2,y=.2+Math.random()*1.7;out.push(new THREE.Vector3(Math.cos(a)*.32,y,Math.sin(a)*.32).applyQuaternion(q).add(position));}}
  return out;
 }
 spawnSpark(from,normal,s){
  const S=this.config.sparks;if(this.sparkList.length>=S.pool)this.sparkList.shift();
  const d=new THREE.Vector3(Math.random()-.5,Math.random()*.9,Math.random()-.5).normalize().addScaledVector(normal,.35).normalize();
  this.sparkList.push({p:from.clone(),v:d.multiplyScalar(range(S.speed,s)*(.6+Math.random()*.6)),life:S.life*(.6+Math.random()*.6),max:S.life});this.stats.sparks++;
 }
 // energy: 0..1. grounded: whether he stands on something (for ground arcs).
 update(dt,time,{position,normal=this.up,energy=0,character=null,grounded=true,visible=true}){
  const c=this.config;this.time+=dt;const s=visible&&energy>c.threshold?THREE.MathUtils.clamp((energy-c.threshold)/(1-c.threshold),0,1):0;this.s=s;
  // Full-charge strike, once per fill.
  const full=visible&&energy>=c.full.at;if(full&&!this.wasFull)this.fullStrike(position,normal,character);this.wasFull=full;
  this.flare=Math.max(0,this.flare-dt*2.2);
  // Aura.
  const target=s>0?range(c.aura.opacity,s):0;this.level+=(Math.max(target,this.flare*c.aura.flare)-this.level)*Math.min(1,dt*10);if(this.level<.004)this.level=0;
  this.aura.visible=A_SHOWN&&this.level>0;if(this.aura.visible){this.aura.position.copy(position);const hip=character?.nodes?.B_Pelvis?character.world('B_Pelvis'):null;if(hip){const d=hip.sub(position);d.addScaledVector(normal,-d.dot(normal));if(d.length()<.6)this.aura.position.add(d);}this.aura.quaternion.setFromUnitVectors(this.up,normal);const breathe=1+.04*Math.sin(time*9)+.05*this.flare;this.aura.scale.set(breathe,1+.03*this.flare,breathe);}
  this.auraUniforms.uTime.value=this.time;this.auraUniforms.uLevel.value=this.level;
  if(s>0&&this.fx){
   const pts=this.points(character,position,normal);
   // Body arcs.
   this.arcClock-=dt;while(this.arcClock<=0){this.arcClock+=range(c.arcs.interval,s);const n=Math.round(range(c.arcs.perBurst,s));
    for(let i=0;i<n;i++){const a=pts[Math.floor(Math.random()*pts.length)],b=pts[Math.floor(Math.random()*pts.length)];if(a===b)continue;
     this.fx.addArc(a.clone(),b.clone().addScaledVector(normal,(Math.random()-.5)*.2),time+Math.random()*9,c.arcs.life*(.7+Math.random()*.6),range(c.arcs.width,s),range(c.arcs.amp,s));this.stats.arcs++;}}
   // Ground arcs.
   if(grounded){this.groundClock-=dt;if(this.groundClock<=0){this.groundClock=range(c.ground.interval,s)*(.6+Math.random()*.8);const from=pts[Math.floor(Math.random()*pts.length)],ang=Math.random()*Math.PI*2,r=range(c.ground.reach,s)*(.6+Math.random()*.4);
     const side=new THREE.Vector3(Math.cos(ang),0,Math.sin(ang)).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(this.up,normal)),to=position.clone().addScaledVector(side,r).addScaledVector(normal,.03);
     this.fx.addArc(from.clone(),to,time+Math.random()*7,c.ground.life,c.ground.width,.3);this.stats.groundArcs++;for(let i=0;i<3;i++)this.spawnSpark(to,normal,s);}}
   // Sparks.
   this.sparkClock+=dt*range(c.sparks.rate,s);while(this.sparkClock>=1){this.sparkClock-=1;this.spawnSpark(pts[Math.floor(Math.random()*pts.length)],normal,s);}
  }else{this.arcClock=0;this.sparkClock=0;}
  // Spark motion.
  this.sparkList=this.sparkList.filter(p=>(p.life-=dt)>0);let k=0;
  for(const p of this.sparkList){p.v.addScaledVector(normal,-c.sparks.gravity*dt);p.p.addScaledVector(p.v,dt);const t=p.life/p.max;
   this.dummy.position.copy(p.p);this.dummy.quaternion.setFromUnitVectors(new THREE.Vector3(0,0,1),p.v.clone().normalize());const w=.028*(.5+t);this.dummy.scale.set(w,w,.06+.12*t);this.dummy.updateMatrix();this.sparks.setMatrixAt(k++,this.dummy.matrix);}
  this.sparks.count=k;this.sparks.instanceMatrix.needsUpdate=true;
  // Shock ring.
  this.ringAge+=dt;const R=c.full.ring,rt=this.ringAge/R.life;this.ring.visible=rt<1;
  if(this.ring.visible){this.ring.position.copy(this.ringAt).addScaledVector(normal,.06);this.ring.quaternion.setFromUnitVectors(this.up,normal);this.ring.scale.setScalar(.4+R.radius*(1-(1-rt)**2));this.ring.material.opacity=.85*(1-rt);}
  // Light boost (applied by the hero onto its electric light).
  this.lightBoost=s>0||this.flare>0?(range(c.light.boost,s)+this.flare*8)*(1-c.light.flicker*Math.random()):0;
 }
 fullStrike(position,normal,character){
  const F=this.config.full;this.stats.fullStrikes++;this.flare=1;this.ringAge=0;this.ringAt=position.clone();
  if(!this.fx)return;const head=character?.nodes?.B_Head?character.world('B_Head'):position.clone().addScaledVector(normal,1.8);
  const sky=head.clone().addScaledVector(normal,F.bolt.height).add(new THREE.Vector3((Math.random()-.5)*4,0,(Math.random()-.5)*4));
  // A long jagged bolt, made from a few arcs so it kinks on the way down, plus two forks into the street.
  let a=sky;for(let i=1;i<=3;i++){const b=i===3?head:sky.clone().lerp(head,i/3).add(new THREE.Vector3((Math.random()-.5)*2.2,0,(Math.random()-.5)*2.2));this.fx.addArc(a,b.clone(),this.time*3+i,F.bolt.life,F.bolt.width,F.bolt.amp*(1-i*.25));a=b;}
  for(let i=0;i<2;i++){const ang=Math.random()*Math.PI*2;this.fx.addArc(head.clone(),position.clone().add(new THREE.Vector3(Math.cos(ang)*2.4,.03,Math.sin(ang)*2.4)),this.time+i*5,F.bolt.life*.8,F.bolt.width*.5,.35);}
  for(let i=0;i<14;i++)this.spawnSpark(position.clone().addScaledVector(normal,.2+Math.random()*1.6),normal,1);
 }
 diagnostics(){return{s:+this.s.toFixed(3),level:+this.level.toFixed(3),aura:this.aura.visible,liveSparks:this.sparks.count,ring:this.ring.visible,lightBoost:+this.lightBoost.toFixed(2),...this.stats};}
}
