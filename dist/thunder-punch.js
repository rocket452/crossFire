import * as THREE from './vendor/three.module.js';

// Thunder Punch discharges ALL of Volt's charge (at least `cost`). Damage is perCharge per point discharged, plus up
// to fullBonus at a full fullCharge discharge (300 at 25 charge, 1,500 at 100). Reach, hit width and stun grow from
// the minimum values to the max* values with the overcharge share p = (spent - cost) / (fullCharge - cost), and so do
// the spectacle, hit-stop and camera kick.
export const THUNDER_PUNCH=Object.freeze({
 button:2,cost:25,damage:300,range:7.6,radius:.38,windup:.09,recovery:.75,hold:.4,stagger:.42,
 perCharge:12,fullCharge:100,fullBonus:.25,maxRange:12,maxRadius:.95,maxStagger:1.3,
 chargeRate:36,
 // Area blast: a sphere centred on Volt's fist that hurts every robot inside it; it grows with the charge discharged.
 blast:8,maxBlast:18
});
export function thunderPower(spent,c=THUNDER_PUNCH){
 const p=THREE.MathUtils.clamp((spent-c.cost)/(c.fullCharge-c.cost),0,1),lerp=(a,b)=>a+(b-a)*p;
 return{spent,p,damage:c.perCharge*spent*(1+c.fullBonus*p),range:lerp(c.range,c.maxRange),radius:lerp(c.radius,c.maxRadius),blast:lerp(c.blast,c.maxBlast),stagger:lerp(c.stagger,c.maxStagger)};
}

export class ThunderPunch {
 constructor(scene,config=THUNDER_PUNCH){
  this.config=config;
  this.wave=new THREE.Group();
  const rim=new THREE.RingGeometry(.81,1,36);
  this.glow=new THREE.MeshBasicMaterial({color:0x48deff,transparent:true,depthWrite:false,
   side:THREE.DoubleSide,blending:THREE.AdditiveBlending,toneMapped:false});
  this.rings=[0,1,2].map(i=>{
   const ring=new THREE.Mesh(rim,this.glow);
   ring.position.z=-i*.28;this.wave.add(ring);return ring;
  });
  scene.add(this.wave);this.reset();
 }
 reset(){this.cancel();this.attacks=0;this.power=thunderPower(this.config.cost,this.config);}
 cancel(){this.abortHold();this.age=Infinity;this.waveAge=Infinity;this.wave.visible=false;}
 get active(){return this.age<this.config.windup+this.config.recovery-1e-8;}
 get striking(){return this.age<this.config.windup-1e-8;}
 // Spends everything in the tank (needs at least `cost`); this.power describes the discharge.
 // Loadout variants may cap the charge spent (`max`) and hit as a different charge (`as(spent)`).
 start(energy,{max=Infinity,as=null}={}){
  const spent=Math.min(energy.amount,max);
  if(this.active||spent<this.config.cost-1e-8||!energy.spend(spent,{raw:true}))return false;
  this.power=thunderPower(as?as(spent):spent,this.config);this.power.spent=spent;this.age=0;this.attacks++;return true;
 }
 // Hold-to-charge: beginHold takes the base `cost` from the tank, stepHold keeps draining it into the punch while the
 // key is held (up to the full charge, or the loadout's cap), and releaseHold throws the punch with everything gathered.
 get holding(){return !!this.hold;}
 beginHold(energy,{max=Infinity,as=null}={}){
  if(this.active||this.hold||energy.amount<this.config.cost-1e-8||!energy.spend(this.config.cost,{raw:true}))return false;
  this.hold={energy,spent:this.config.cost,max:Math.max(this.config.cost,Math.min(max,this.config.fullCharge)),as,time:0};this.refresh();return true;
 }
 refresh(options){const h=this.hold;if(options&&'as'in options)h.as=options.as;this.power=thunderPower(h.as?h.as(h.spent):h.spent,this.config);this.power.spent=h.spent;this.power.held=h.time;}
 stepHold(dt,options){
  const h=this.hold;if(!h)return;h.time+=dt;
  const take=Math.min(h.max-h.spent,this.config.chargeRate*(options?.rate??1)*dt,h.energy.amount);
  if(take>1e-9){h.energy.amount=Math.max(0,h.energy.amount-take);h.energy.spent+=take;h.spent+=take;}
  this.refresh(options);
 }
 releaseHold(){if(!this.hold)return false;this.hold=null;this.age=0;this.attacks++;return true;}
 // Gives the charge gathered so far back to the tank (interrupted, stunned, paused or cancelled).
 abortHold(){const h=this.hold;if(!h)return;this.hold=null;h.energy.amount=Math.min(100,h.energy.amount+h.spent);h.energy.spent=Math.max(0,h.energy.spent-h.spent);}
 step(dt,strike){
  const pending=this.striking;
  this.age+=dt;
  if(pending&&!this.striking){
   this.age=this.config.windup;
   strike();
  }
  this.waveAge+=dt;
  const t=this.waveAge/.29;
  this.wave.visible=t<1;
  if(!this.wave.visible)return;
  this.wave.position.copy(this.origin).addScaledVector(this.direction,t*this.travel);
  this.glow.opacity=.92*(1-t);const grow=1+1.4*(this.power?.p||0);
  for(const [i,ring] of this.rings.entries())ring.scale.setScalar((.17+t*1.85)*(1-i*.21)*grow);
 }
 release(origin,end,direction){
  this.origin=origin.clone();this.direction=direction.clone();this.travel=origin.distanceTo(end);
  this.wave.quaternion.setFromUnitVectors(new THREE.Vector3(0,0,1),direction);
  this.waveAge=0;
 }
}
