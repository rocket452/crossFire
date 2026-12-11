import * as THREE from './vendor/three.module.js';
// Volt's Charged Orb (basic): hold left click to move charge from the tank into an orb in his hand, release to fire it as a
// very fast lightning orb. Damage, blast size and stagger grow with the charge spent (10 minimum, up to 60).
export const CHARGED_ORB=Object.freeze({cost:10,max:60,chargeRate:30,perCharge:16,speed:140,range:260,radius:3,maxRadius:7,stagger:.5,maxStagger:1.4,cooldown:.5,trailLength:18});
export function orbPower(spent,c=CHARGED_ORB){
 const p=THREE.MathUtils.clamp((spent-c.cost)/(c.max-c.cost),0,1);
 return{spent,p,damage:c.perCharge*spent*(1+.25*p),radius:c.radius+(c.maxRadius-c.radius)*p,stagger:c.stagger+(c.maxStagger-c.stagger)*p,scale:.35+.65*p};
}
export class ChargedOrb{
 constructor(scene,{collide=null,config=CHARGED_ORB}={}){
  Object.assign(this,{collide,config});this.root=new THREE.Group();this.root.visible=false;scene.add(this.root);
  const m=(color,opacity=1)=>new THREE.MeshBasicMaterial({color,transparent:true,opacity,depthWrite:false,blending:THREE.AdditiveBlending,toneMapped:false});
  this.core=new THREE.Mesh(new THREE.SphereGeometry(.5,24,16),m('#f2fbff'));this.halo=new THREE.Mesh(new THREE.SphereGeometry(.95,24,16),m('#3fb0ff',.45));
  this.orb=new THREE.Group();this.orb.add(this.core,this.halo);this.orb.visible=false;this.root.add(this.orb);
  this.held=new THREE.Group();this.held.add(this.core.clone(),this.halo.clone());this.held.visible=false;this.root.add(this.held);
  this.trails=[];this.shots=[];this.bursts=[];this.cooldown=0;this.spent=0;this.charging=false;this.onImpact=null;
  this.light=new THREE.PointLight('#73d6ff',0,40,2);this.root.add(this.light);
  this.ringGeo=new THREE.RingGeometry(.7,1,48);
 }
 get ready(){return this.cooldown<=0&&!this.charging;}
 // Held charge: a growing orb at the hand.
 gather(position,spent,time=0){
  const power=orbPower(spent,this.config);this.charging=true;this.spent=spent;this.root.visible=true;this.held.visible=true;this.held.position.copy(position);
  this.held.scale.setScalar((.25+.75*power.scale)*(1+.08*Math.sin(time*30)));this.light.position.copy(position);this.light.intensity=30+70*power.p;
 }
 cancelGather(){this.charging=false;this.held.visible=false;this.light.intensity=0;this.spent=0;}
 // `speed` and `cooldown` default to the charged orb's; the Snap Orb variant overrides both.
 fire(origin,direction,spent,{speed=this.config.speed,cooldown=this.config.cooldown}={}){
  const power=orbPower(spent,this.config);this.cancelGather();this.cooldown=cooldown;
  const n=this.config.trailLength,geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.BufferAttribute(new Float32Array(n*3),3));
  const trail=new THREE.Line(geo,new THREE.LineBasicMaterial({color:'#8fe0ff',transparent:true,opacity:.9,blending:THREE.AdditiveBlending,depthWrite:false}));trail.frustumCulled=false;this.root.add(trail);
  const body=this.orb.clone(true);body.visible=true;body.scale.setScalar(.4+.9*power.scale);this.root.add(body);
  this.shots.push({position:origin.clone(),direction:direction.clone().normalize(),power,speed,travel:0,body,trail,points:[origin.clone()]});this.root.visible=true;return power;
 }
 step(shot,dt){
  const c=this.config,dist=Math.min((shot.speed||c.speed)*dt,c.range-shot.travel),from=shot.position.clone(),to=from.clone().addScaledVector(shot.direction,dist);
  const hit=this.collide?.(from,to);if(hit?.point){shot.position.set(hit.point.x,hit.point.y,hit.point.z);shot.travel+=from.distanceTo(shot.position);return true;}
  shot.position.copy(to);shot.travel+=dist;return shot.travel>=c.range-1e-6;
 }
 impact(shot){
  const {power}=shot,at=shot.position.clone();
  const flash=new THREE.Mesh(new THREE.SphereGeometry(1,16,12),new THREE.MeshBasicMaterial({color:'#ffffff',transparent:true,opacity:.95,depthWrite:false,blending:THREE.AdditiveBlending,toneMapped:false}));
  const ring=new THREE.Mesh(this.ringGeo,new THREE.MeshBasicMaterial({color:'#7fd6ff',transparent:true,opacity:.9,depthWrite:false,blending:THREE.AdditiveBlending,side:THREE.DoubleSide,toneMapped:false}));
  flash.position.copy(at);ring.position.copy(at);ring.lookAt(at.clone().sub(shot.direction));this.root.add(flash,ring);this.bursts.push({flash,ring,t:0,r:power.radius});
  this.light.position.copy(at);this.light.intensity=180;this.onImpact?.(at,power,shot.direction);
 }
 update(dt){
  this.cooldown=Math.max(0,this.cooldown-dt);const n=this.config.trailLength;
  for(let i=this.shots.length-1;i>=0;i--){
   const s=this.shots[i],done=this.step(s,dt);s.body.position.copy(s.position);s.halo?.scale.setScalar(1);
   s.points.unshift(s.position.clone());if(s.points.length>n)s.points.pop();
   const arr=s.trail.geometry.attributes.position.array;for(let k=0;k<n;k++){const q=s.points[Math.min(k,s.points.length-1)];arr[k*3]=q.x+(k?(Math.random()-.5)*.25:0);arr[k*3+1]=q.y+(k?(Math.random()-.5)*.25:0);arr[k*3+2]=q.z+(k?(Math.random()-.5)*.25:0);}
   s.trail.geometry.attributes.position.needsUpdate=true;
   if(done){this.impact(s);this.dropShot(s);this.shots.splice(i,1);}
  }
  for(let i=this.bursts.length-1;i>=0;i--){
   const b=this.bursts[i];b.t+=dt;const u=Math.min(1,b.t/.45),e=1-Math.pow(1-u,3);
   b.flash.scale.setScalar(Math.max(.01,b.r*.45*(.3+.7*e)));b.flash.material.opacity=.95*(1-u)*(1-u);
   b.ring.scale.setScalar(Math.max(.01,b.r*(.2+.8*e)));b.ring.material.opacity=.9*(1-u);
   if(u>=1){b.flash.removeFromParent();b.ring.removeFromParent();b.flash.geometry.dispose();b.flash.material.dispose();b.ring.material.dispose();this.bursts.splice(i,1);}
  }
  if(!this.charging)this.light.intensity=Math.max(0,this.light.intensity-dt*600);
  if(!this.charging&&!this.shots.length&&!this.bursts.length&&this.light.intensity<=0)this.root.visible=false;
 }
 dropShot(s){s.body.removeFromParent();s.trail.removeFromParent();s.trail.geometry.dispose();s.trail.material.dispose();}
 reset(){for(const s of this.shots)this.dropShot(s);this.shots.length=0;for(const b of this.bursts){b.flash.removeFromParent();b.ring.removeFromParent();}this.bursts.length=0;this.cancelGather();this.cooldown=0;this.root.visible=false;}
}
