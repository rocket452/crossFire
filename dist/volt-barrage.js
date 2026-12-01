import * as THREE from './vendor/three.module.js';

// Storm Bolts: hold to rapid-fire lightning while standing still. Every shot is hitscan, like Tracer's pistols in Overwatch: it
// strikes the instant it is fired, and a short bright streak is drawn along the line. Every number scales with Volt's current
// charge level (0..1 of the tank): fire rate, damage and streak thickness all shrink as the barrage drains the tank.
export const VOLT_BARRAGE=Object.freeze({
 key:'e',drainPerSecond:22,minStart:8,stopBelow:.5,
 minRate:3,maxRate:18,minDamage:8,maxDamage:45,minRadius:.07,maxRadius:.36,
 range:75,maxBolts:48,maxMoveSpeed:1.2,tracerSeconds:.09
});
export function barragePower(level,c=VOLT_BARRAGE){
 const p=THREE.MathUtils.clamp(level,0,1),lerp=(a,b)=>a+(b-a)*p;
 return{p,rate:lerp(c.minRate,c.maxRate),damage:lerp(c.minDamage,c.maxDamage),radius:lerp(c.minRadius,c.maxRadius)};
}
const FORWARD=new THREE.Vector3(0,0,1);

export class VoltBarrage {
 // trace(from,to,radius) -> hit|null; hit(hit,damage,power) applies damage and returns the damage dealt.
 constructor(scene,{trace,hit,impact=()=>{}},config=VOLT_BARRAGE){
  Object.assign(this,{scene,trace,hit,impact,config});
  this.group=new THREE.Group();this.group.name='VoltBarrage';scene.add(this.group);
  this.core=new THREE.MeshBasicMaterial({color:0xe9fcff,transparent:true,opacity:.95,depthWrite:false,blending:THREE.AdditiveBlending,toneMapped:false});
  this.glow=new THREE.MeshBasicMaterial({color:0x48deff,transparent:true,opacity:.55,depthWrite:false,blending:THREE.AdditiveBlending,toneMapped:false});
  this.geometry=new THREE.CylinderGeometry(1,1,1,8,1);this.geometry.rotateX(Math.PI/2);
  this.bolts=[];this.reset();
 }
 reset(){
  for(const b of this.bolts)this.group.remove(b.mesh);
  this.bolts.length=0;this.firing=false;this.carry=0;this.shots=0;this.hits=0;this.damage=0;this.power=barragePower(0,this.config);
 }
 cancel(){this.firing=false;this.carry=0;}
 get active(){return this.firing;}
 // `want` = trigger held and conditions allow it. Drains the tank while firing; returns the power used this frame.
 step(dt,want,energy,aim){
  const c=this.config;
  if(want&&!this.firing&&energy.amount>=c.minStart-1e-8)this.firing=true;
  if(!want||energy.amount<=c.stopBelow)this.cancel();
  if(this.firing&&aim){
   // Level is read before the drain so the first shot of a frame uses the charge it was fired at.
   const power=this.power=barragePower(energy.amount/100,c),drained=energy.drainBeam(c.drainPerSecond*dt);
   if(drained<=0&&energy.amount<=1e-8)this.cancel();
   this.carry+=power.rate*dt;
   while(this.carry>=1){this.carry-=1;this.spawn(aim,power);}
  }else if(!this.firing)this.carry=0;
  this.move(dt);
  return this.power;
 }
 // Instant hit: trace the whole line now, apply damage and the impact effect, then draw the streak.
 spawn({from,direction},power){
  const c=this.config,to=from.clone().addScaledVector(direction,c.range),hit=this.trace(from,to,power.radius);
  const end=hit?new THREE.Vector3().copy(hit.point):to,shot={radius:power.radius,damage:power.damage,p:power.p};
  if(hit){const dealt=this.hit(hit,power.damage,shot)||0;this.hits++;this.damage+=dealt||0;this.impact(hit.point,shot,dealt);}
  this.addTracer(from,end,power);this.shots++;
 }
 addTracer(from,end,power){
  if(this.bolts.length>=this.config.maxBolts)this.remove(0);
  const length=Math.max(.05,from.distanceTo(end)),mesh=new THREE.Group();
  const core=new THREE.Mesh(this.geometry,this.core),glow=new THREE.Mesh(this.geometry,this.glow);
  mesh.add(core,glow);mesh.position.copy(from).add(end).multiplyScalar(.5);mesh.quaternion.setFromUnitVectors(FORWARD,end.clone().sub(from).normalize());
  this.group.add(mesh);
  this.bolts.push({mesh,core,glow,radius:power.radius,length,life:this.config.tracerSeconds,max:this.config.tracerSeconds});this.sizeTracer(this.bolts.at(-1),1);
 }
 sizeTracer(t,k){t.core.scale.set(t.radius*.45*k,t.radius*.45*k,t.length);t.glow.scale.set(t.radius*k,t.radius*k,t.length);}
 remove(i){const [t]=this.bolts.splice(i,1);this.group.remove(t.mesh);}
 // Streaks thin out and vanish over a few frames.
 move(dt){
  for(let i=this.bolts.length-1;i>=0;i--){const t=this.bolts[i];t.life-=dt;if(t.life<=0){this.remove(i);continue;}this.sizeTracer(t,t.life/t.max);}
 }
 diagnostics(){return{firing:this.firing,shots:this.shots,hits:this.hits,damage:this.damage,live:this.bolts.length,power:this.power};}
}
