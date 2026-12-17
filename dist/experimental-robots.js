import {sfx} from './sfx.js?v=legion-1';
import * as THREE from './vendor/three.module.js';
import {EvacRaider,RAIDER_COMBAT} from './evac-raider.js?v=legion-1';
// Simulation seconds, metres and damage. Each type owns exactly one special.
export const ROBOT_EXPERIMENTS=Object.freeze({
 aegis:{health:900,speed:1.5,turn:Math.PI/2,shieldReduction:.9,coverage:120,range:32,damage:14,cooldown:1.25},
 scythe:{health:650,speed:1.4,turn:Math.PI/2,telegraph:1.5,duration:2,arc:120,cooldown:5,range:25,radius:.22,damagePerSecond:90}
});
const delta=(a,b)=>Math.atan2(Math.sin(a-b),Math.cos(a-b));
const limit=(v,n)=>Math.max(-n,Math.min(n,v));
export class ExperimentalRobot extends EvacRaider {
 constructor(scene,damage,options){if(!ROBOT_EXPERIMENTS[options.type])throw Error('Unknown experimental robot: '+options.type);super(scene,damage,{...options,enhancedModel:false,shotModes:['direct','direct','direct'],projectileSpeed:options.type==='aegis'?72:RAIDER_COMBAT.projectileSpeed});this.type=options.type;this.config=ROBOT_EXPERIMENTS[this.type];this.root.clear();this.root.scale.setScalar(1);this.root.name=this.type.toUpperCase()+' experimental robot';this.parts={};this.legs=[];this.specialReady=true;this.phaseClock=0;this.specialShots=0;
  const color={aegis:'#30587a',scythe:'#643039'}[this.type],glow={aegis:'#36aeff',scythe:'#ff304b'}[this.type];this.armor=new THREE.MeshStandardMaterial({color,roughness:.65,metalness:.55});this.steel=new THREE.MeshStandardMaterial({color:'#25343d',metalness:.7,roughness:.5});this.energy=new THREE.MeshStandardMaterial({color:glow,emissive:glow,emissiveIntensity:1.5});this.box=new THREE.BoxGeometry(1,1,1);this.ball=new THREE.IcosahedronGeometry(1,1);
  this.makeModel();this.deathSparks=new THREE.InstancedMesh(this.ball,new THREE.MeshBasicMaterial({color:glow,transparent:true,opacity:.9,depthWrite:false}),24);this.deathSparks.frustumCulled=false;this.deathSparks.count=0;this.scene.add(this.deathSparks);this.sparkDummy=new THREE.Object3D();this.restMaterials=[];const seen=new Set();this.root.traverse(o=>{if(o.isMesh)for(const m of[].concat(o.material))if(!seen.has(m)&&m.emissive){seen.add(m);this.restMaterials.push({m,color:m.color.clone(),emissive:m.emissive.clone(),intensity:m.emissiveIntensity});}});this.reset();
 }
 node(name,parent,p){const g=new THREE.Group();g.position.set(...p);parent.add(g);this.parts[name]=g;return g;}
 block(parent,p,size,material=this.armor,geometry=this.box){const m=new THREE.Mesh(geometry,material);m.position.set(...p);m.scale.set(...size);m.castShadow=m.receiveShadow=true;parent.add(m);return m;}
 makeModel(){
  const t=this.type,body=this.node('body',this.root,[0,t==='aegis'?2.9:t==='scythe'?3.4:1.4,0]);this.bodyHeight=body.position.y;
  this.node('reactor',body,[0,0,.6]);this.block(this.parts.reactor,[0,0,0],[.35,.45,.15],this.energy);this.block(body,[0,0,0],t==='aegis'?[2.5,1.8,1.3]:t==='scythe'?[.85,1.6,.8]:[2.6,1.1,2.2]);
  const head=this.node('head',body,[0,t==='aegis'?1.3:t==='scythe'?1.1:.45,0]);this.block(head,[0,0,0],t==='aegis'?[1.15,.75,.8]:[.7,.5,.65],this.steel);this.block(head,[0,0,.43],[.5,.12,.12],this.energy);
  const left=this.node('arm_l',body,[t==='aegis'?-1.7:-.7,-.3,.3]),right=this.node('arm_r',body,[t==='aegis'?1.6:0,t==='scythe'?-2.15:-.2,.4]);
  this.block(left,[0,-.5,0],t==='aegis'?[.95,1.9,1.2]:[.25,.6,.4],this.steel);this.block(left,[0,-.35,.65],t==='aegis'?[.7,.8,.3]:[.2,.3,.2],this.energy);
  if(t==='aegis'){for(const x of[-1.5,1.5])this.block(body,[x,.6,0],[.9,.7,1.5]);this.block(right,[0,-.35,0],[.6,1.4,.7]);}
  const barrel=this.barrel=this.node('barrel',right,[0,0,.5]);this.block(barrel,[0,0,.25],t==='scythe'?[2.8,.6,.9]:[.55,.55,1.3],this.steel);this.block(barrel,[0,0,t==='scythe'?.8:1],[t==='scythe'?2.5:.55,.3,.15],this.energy);this.muzzleZ=t==='scythe'?.9:1.1;
  const legs=new THREE.Group();this.root.add(legs);const count=t==='aegis'?2:t==='scythe'?3:4;
  for(let i=0;i<count;i++){const g=new THREE.Group();if(t==='aegis')g.position.set(i? .7:-.7,2.2,0);else if(t==='scythe'){const a=i*Math.PI*2/3;g.position.set(Math.sin(a)*.5,2.9,Math.cos(a)*.5);g.rotation.y=a;}else g.position.set(i%2?1.15:-1.15,1.1,i<2?.85:-.85);legs.add(g);this.block(g,[0,-.55,t==='scythe'?.6:0],t==='aegis'?[.75,1.4,.85]:[.35,1.3,.4],this.steel);const joint=this.block(g,[0,-1.05,t==='scythe'?1.1:0],[.27,.27,.27],this.energy,this.ball);this.block(g,[0,t==='aegis'?-1.6:t==='scythe'?-2:-.9,t==='scythe'?1.5:.15],t==='aegis'?[.85,1,.95]:t==='scythe'?[.3,1.8,.35]:[.45,.65,.75]);this.legs.push(g);}
  this.tracks={root:legs,reset:()=>{for(const g of this.legs)g.rotation.x=0;},update:()=>{},diagnostics:()=>({type:this.type+'-legs',count:this.legs.length})};
  this.warning=new THREE.Mesh(new THREE.RingGeometry(1.8,1.9,32),new THREE.MeshBasicMaterial({color:'#ff6a37',transparent:true,opacity:.6,side:THREE.DoubleSide,depthWrite:false}));this.warning.rotation.x=-Math.PI/2;this.warning.position.y=.13;this.root.add(this.warning);
  this.flash=new THREE.Mesh(this.ball,new THREE.MeshBasicMaterial({color:this.type==='aegis'?'#55baff':'#c9f1ff',transparent:true,opacity:1,depthWrite:false}));this.flash.scale.setScalar(.22);this.root.add(this.flash);
  if(t==='aegis'){this.shield=new THREE.Mesh(new THREE.CylinderGeometry(2.5,2.5,3.8,20,1,true,-THREE.MathUtils.degToRad(this.config.coverage)/2,THREE.MathUtils.degToRad(this.config.coverage)),new THREE.MeshBasicMaterial({color:'#208aff',transparent:true,opacity:.3,side:THREE.DoubleSide,depthWrite:false}));this.shield.position.set(0,2.5,.6);this.root.add(this.shield);}

  this.beam=new THREE.Mesh(new THREE.CylinderGeometry(1,1,1,8),new THREE.MeshBasicMaterial({color:'#ff2546',transparent:true,opacity:.9,depthWrite:false}));sceneAdd(this.scene,this.beam);this.beam.renderOrder=3;
  this.arc=new THREE.Mesh(new THREE.RingGeometry((this.config.range||25)-.2,this.config.range||25,48,1,-THREE.MathUtils.degToRad(this.config.arc||120)/2,THREE.MathUtils.degToRad(this.config.arc||120)),new THREE.MeshBasicMaterial({color:'#ff304b',transparent:true,opacity:.18,side:THREE.DoubleSide,depthWrite:false}));this.arc.rotation.x=-Math.PI/2;this.root.add(this.arc);this.arc.position.y=.12;
 }
 reset(){super.reset();this.phase='recover';this.phaseClock=0;this.specialCooldown=this.initialCooldown??1;this.impactFlash=0;this.specialShots=0;this.suppressDamageFlash=false;this.recoil=0;this.deathLife=0;if(this.deathSparks)this.deathSparks.count=0;if(this.specialReady){this.parts.body.position.y=this.bodyHeight;this.hideSpecial();}}
 hideSpecial(){if(this.beam)this.beam.visible=false;if(this.arc)this.arc.visible=false;if(this.shield)this.shield.visible=!this.dead;if(this.flash)this.flash.visible=false;}
 spawn(){const ok=super.spawn();if(ok){this.combatUnit.maxHealth=this.combatUnit.health=this.config.health;this.sync();}return ok;}
 aimPoint(){return this.root.localToWorld(new THREE.Vector3(0,this.bodyHeight||2.9,0));}
 sync(){if(!this.specialReady){super.sync();return;}this.root.updateMatrixWorld(true);if(!this.combatUnit)return;const shapes=[],q=this.root.quaternion.clone(),add=(p,h,part='hull',rotation=q)=>shapes.push({center:this.root.localToWorld(new THREE.Vector3(...p)),half:{x:h[0],y:h[1],z:h[2]},rotation,part});
  if(this.type==='aegis'){add([0,2.7,0],[1.35,2.5,.8]);add([0,3.5,0],[2,.5,.8]);for(const x of[-1.6,1.6])add([x,2.3,.3],[.55,1.1,.75]);for(let i=0;i<7;i++){const coverage=THREE.MathUtils.degToRad(this.config.coverage),a=-coverage/2+i*coverage/6,rotation=q.clone().multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,1,0),a));add([Math.sin(a)*2.5,2.5,.6+Math.cos(a)*2.5],[2.5*Math.sin(coverage/12)*1.1,1.9,.12],'shield',rotation);}}
  else if(this.type==='scythe'){add([0,3.5,0],[.65,1.2,.65]);shapes.push({center:this.barrel.localToWorld(new THREE.Vector3(0,0,.25)),half:{x:1.5,y:.4,z:.7},rotation:this.barrel.getWorldQuaternion(new THREE.Quaternion()),part:'hull'});for(let i=0;i<3;i++){const a=i*Math.PI*2/3;add([Math.sin(a)*1.5,1.5,Math.cos(a)*1.5],[.4,1.4,.4]);}}

  this.combatUnit.shapes=this.combatUnit.alive?shapes:[];
 }
 modifyDamage(power,point,part){this.suppressDamageFlash=!!(this.type==='aegis'&&(part==='shield'||!part&&point&&point.y<this.root.position.y+4.5&&Math.abs(delta(Math.atan2(point.x-this.root.position.x,point.z-this.root.position.z),this.root.rotation.y))<=THREE.MathUtils.degToRad(this.config.coverage)/2));if(this.suppressDamageFlash){this.impactFlash=.18;if(point)this.flash.position.copy(this.root.worldToLocal(new THREE.Vector3().copy(point)));return power*(1-this.config.shieldReduction);}
  return power;
 }
 stun(seconds){super.stun(seconds);this.phase='recover';this.phaseClock=0;this.specialCooldown=this.config?.cooldown||2;this.hideSpecial();}
 destroy(){if(this.dead)return;this.deathOrigin=this.aimPoint();this.deathLife=1.2;this.hideSpecial();super.destroy();if(this.shield)this.shield.visible=false;this.beam.visible=this.arc.visible=false;this.energyEffects.impact(this.aimPoint(),new THREE.Vector3(0,1,0),this.type==='scythe'?1.8:1.2);}
 drawBeam(from,direction,range,radius){const far=from.clone().addScaledVector(direction,range),hit=this.trace(from,far,this.id,radius),end=hit?new THREE.Vector3().copy(hit.point):far,vector=end.clone().sub(from);this.beam.visible=true;this.beam.position.copy(from).lerp(end,.5);this.beam.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),vector.clone().normalize());this.beam.scale.set(radius,vector.length(),radius);return hit;}
 fireBolt(aim){const bolt=super.fireBolt(aim);if(this.type==='aegis')bolt.damage=this.config.damage;this.recoil=.16;return bolt;}
 fireBurstShot(aim){super.fireBurstShot(aim);if(this.type==='aegis'&&this.burstRemaining===0)this.cooldown=this.config.cooldown;}
 aimBasic(dt){const point=new THREE.Vector3().copy(this.target.shapes[0].center);point.y=Math.max(point.y,1.52);this.root.updateMatrixWorld(true);const arm=this.parts.arm_r,local=this.parts.body.worldToLocal(point.clone()).sub(arm.position);arm.rotation.x+=limit(-Math.atan2(local.y,Math.hypot(local.x,local.z))-arm.rotation.x,Math.PI/2*dt);this.root.updateMatrixWorld(true);const from=this.barrel.localToWorld(new THREE.Vector3(0,0,this.muzzleZ)),direction=point.clone().sub(from).normalize(),forward=new THREE.Vector3(0,0,1).transformDirection(this.barrel.matrixWorld);this.aimError=Math.acos(THREE.MathUtils.clamp(forward.dot(direction),-1,1));return{from,point,direction};}
 update(dt,time){if(!this.spawned)return;this.age+=dt;this.impactFlash=Math.max(0,this.impactFlash-dt);this.stunRemaining=Math.max(0,this.stunRemaining-dt);this.specialCooldown=Math.max(0,this.specialCooldown-dt);this.beam.visible=this.arc.visible=false;
  if(this.dead){this.deathLife=Math.max(0,this.deathLife-dt);this.deathSparks.count=this.deathLife>0?24:0;const age=1.2-this.deathLife;for(let i=0;i<this.deathSparks.count;i++){const a=i*2.399,speed=3,dy=this.type==='scythe'?Math.sin(a*.4):Math.sin(a)*2+1;this.sparkDummy.position.copy(this.deathOrigin).add(new THREE.Vector3(Math.cos(a)*speed*age,dy*age+1.5*age-age*age,Math.sin(a)*speed*age));this.sparkDummy.scale.setScalar(.13*this.deathLife);this.sparkDummy.updateMatrix();this.deathSparks.setMatrixAt(i,this.sparkDummy.matrix);}this.deathSparks.instanceMatrix.needsUpdate=true;this.syncWrecks();this.updateBolts(dt);return;}
  const origin=this.aimPoint(),committed=['warning','firing'].includes(this.phase);if(!committed)this.selectTarget(origin);const goal=this.target?.shapes[0]?.center;let moving=false;
  if(goal&&!committed&&!this.stunRemaining){const yaw=Math.atan2(goal.x-this.root.position.x,goal.z-this.root.position.z);this.root.rotation.y+=limit(delta(yaw,this.root.rotation.y),this.config.turn*dt);const distance=Math.hypot(goal.x-this.root.position.x,goal.z-this.root.position.z);if(distance>(this.type==='scythe'?18:20)){const next=this.root.position.clone().addScaledVector(new THREE.Vector3(Math.sin(this.root.rotation.y),0,Math.cos(this.root.rotation.y)),this.config.speed*dt);if(this.isPathClear(this.root.position,next)){this.root.position.copy(next);moving=true;}}}
  this.parts.body.position.y=this.bodyHeight+Math.sin(time*3)*.025;for(let i=0;i<this.legs.length;i++)this.legs[i].rotation.x=moving?Math.sin(time*7+i*Math.PI)*.24:Math.sin(time*2+i)*.025;
  this.flash.visible=this.impactFlash>0;this.warning.visible=committed;this.warning.material.opacity=.25+.35*Math.sin(time*12)**2;
  if(this.shield){this.shield.visible=true;this.shield.material.opacity=this.impactFlash>0?.65:.28;this.shield.material.color.set(this.impactFlash>0?'#65cfff':'#208aff');}
  if(this.type==='aegis'){this.recoil=Math.max(0,this.recoil-dt);this.parts.arm_r.position.z=.4-this.recoil;this.warning.visible=this.windup>0||this.burstRemaining>0;if(goal&&!this.stunRemaining&&origin.distanceTo(new THREE.Vector3().copy(goal))<=this.config.range)this.updateWeapon(dt,this.aimBasic(dt),origin);else{this.windup=0;this.cancelBurst();}}
  else this.special(dt,time,goal);
  this.sync();this.updateBolts(dt);
 }
 special(dt,time,goal){const c=this.config;
  if(this.stunRemaining){this.windup=0;this.parts.body.rotation.z=Math.sin(time*28)*.13;return;}this.parts.body.rotation.z=0;
  if(this.phase==='recover'&&this.specialCooldown<=0&&goal&&this.aimPoint().distanceTo(new THREE.Vector3().copy(goal))<=c.range){this.phase='warning';this.phaseClock=0;this.lockedPoint=new THREE.Vector3().copy(goal);this.lockedYaw=Math.atan2(goal.x-this.root.position.x,goal.z-this.root.position.z);this.sweepStart=this.lockedYaw-THREE.MathUtils.degToRad(c.arc||0)/2;}
  this.phaseClock+=dt;this.windup=['warning'].includes(this.phase)?this.phaseClock+.001:0;
  if(this.type==='scythe'&&['warning','firing'].includes(this.phase)){
   const warning=this.phase==='warning',yaw=this.sweepStart+(warning?0:Math.min(1,this.phaseClock/c.duration)*THREE.MathUtils.degToRad(c.arc));this.parts.body.rotation.y=yaw-this.root.rotation.y;this.arc.visible=warning;this.arc.rotation.z=this.lockedYaw-this.root.rotation.y-Math.PI/2;this.root.updateMatrixWorld(true);const from=this.barrel.localToWorld(new THREE.Vector3(0,0,this.muzzleZ)),direction=new THREE.Vector3(Math.sin(yaw),0,Math.cos(yaw)),hit=this.drawBeam(from,direction,c.range,warning?.025:c.radius);this.beam.material.opacity=warning?.45:1;
   if(!warning&&hit){const power=c.damagePerSecond*dt;if(hit.barrier)hit.barrier.onHit?.(hit.point,power);else if(hit.unit?.alive){if(hit.unit.kind==='hero'){this.heroHits++;this.onHeroHit(hit.unit,hit.point,power,this.root.position);}else this.damage.hurt(hit.unit,power,hit.point);}}
   if(warning&&this.phaseClock>=c.telegraph){sfx.play('scytheBeam',{at:from});this.phase='firing';this.phaseClock=0;this.specialShots++;}else if(!warning&&this.phaseClock>=c.duration){this.phase='recover';this.phaseClock=0;this.specialCooldown=c.cooldown;this.beam.visible=false;}
  }

 }
 diagnostics(){return{...super.diagnostics(),type:this.type,maxHealth:this.config.health,modelScale:1,phase:this.phase,phaseSeconds:this.phaseClock,config:{...this.config},specialShots:this.specialShots,lockedPoint:this.lockedPoint?.toArray(),sweepStart:this.sweepStart};}
}
function sceneAdd(scene,mesh){scene.add(mesh);mesh.visible=false;}
