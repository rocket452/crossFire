import * as THREE from './vendor/three.module.js';
import {EvacRaider,RAIDER_COMBAT} from './evac-raider.js?v=legion-1';
import {SpiderRobotModel} from './spider-robot-model.js?v=r378x';
const angle=(a,b)=>Math.atan2(Math.sin(a-b),Math.cos(a-b));
// Bruiser reach is 30% shorter than it was (hero sight 100.8 -> 70.6 m, weapon 330 -> 231 m, rockets 55 -> 38.5 m).
const RANGE_SCALE=.7;
export const BRUISER_RANGE=Object.freeze({heroRange:RAIDER_COMBAT.heroRange*2.4*RANGE_SCALE,weaponRange:330*RANGE_SCALE,rocketRange:55*RANGE_SCALE});
// The next burst winds up during the last half-second of this firing gap.
const BURST_GAP_SECONDS=3;
// Once a burst starts, all its shots are fired. While its target stays in view the shots keep tracking it; if the
// target is lost midway (hidden, dash-phased, out of range or switched), the rest go to the last point aimed at.
// Only a stun, death or reset cuts a burst short.
export class SpiderBruiser extends EvacRaider {
 // Luxmancer's Light Volley: this many comets destroy a Bruiser outright.
 get cometsToKill(){return 2;}
 constructor(scene,damage,options){if(!options.spiderModel)throw Error('Bruiser SpiderBot asset missing');super(scene,damage,{heroRange:BRUISER_RANGE.heroRange,weaponRange:BRUISER_RANGE.weaponRange,projectileLifetime:10,maxHealth:350,...options,enhancedModel:false});this.isRooftopHero=options.isRooftopHero??(()=>false);this.root.clear();this.root.scale.setScalar(1);this.spider=new SpiderRobotModel(this.root,options.spiderModel);this.parts={body:this.spider.hip,head:this.spider.head};this.bodyHeight=this.parts.body.position.y;const helper=(name,parent)=>{const n=new THREE.Group();n.name='Bruiser '+name+' attachment';parent.add(n);this.parts[name]=n;return n;};helper('reactor',this.parts.body);helper('arm_l',this.parts.head);const arm=helper('arm_r',this.parts.head);this.barrel=helper('barrel',arm);this.root.updateWorldMatrix(true,true);const eye=new THREE.Box3().setFromObject(this.spider.eye).getCenter(new THREE.Vector3());this.barrel.position.copy(this.parts.head.worldToLocal(eye));this.barrel.position.z+=.08;this.tracks={root:this.spider.body,reset:()=>{},update:()=>{},diagnostics:()=>({type:'spider-legs',count:4})};this.root.add(this.warning);this.restMaterials=[];const seen=new Set();this.spider.body.traverse(o=>{if(o.isMesh)for(const m of[].concat(o.material))if(m.emissive&&!seen.has(m)){seen.add(m);this.restMaterials.push({m,color:m.color.clone(),emissive:m.emissive.clone(),intensity:m.emissiveIntensity});}});this.reset();}
 reset(){this.forceCancel=true;super.reset();this.forceCancel=false;this.burstAim=null;this.spider?.reset();this.spider?.head.rotation.reorder('YXZ');this.recoil=0;this.headshotSeconds=0;}
 canAcquireHero(unit,distance){
  const engaged=this.target&&this.target.entity===unit.entity;
  const retaliating=this.isAlertedTo(unit.entity);
  if(distance>this.weaponRange||!this.sensesHero(unit))return false;
  if(this.isRooftopHero(unit))return engaged||retaliating;
  if(engaged)return true;
  return super.canAcquireHero(unit,distance);
 }
 aimPoint(){if(!this.spider)return super.aimPoint();return this.spider.bodyMesh.getWorldPosition(new THREE.Vector3());}
 sync(){if(!this.spider)return super.sync();if(this.combatUnit)this.combatUnit.shapes=this.combatUnit.alive?this.spider.shapes():[];}
 stun(seconds){this.forceCancel=true;super.stun(seconds);this.forceCancel=false;}
 destroy(){this.forceCancel=true;super.destroy();this.forceCancel=false;}
 cancelBurst(){if(this.burstRemaining>0&&!this.forceCancel&&this.burstAim)return;super.cancelBurst();if(this.burstRemaining===0)this.burstAim=null;}
 // A committed burst whose target is gone: the head holds on the last point aimed at.
 heldAim(dt){const head=this.spider.head,rate=RAIDER_COMBAT.turnRate*dt,point=this.burstAim.clone();this.root.updateWorldMatrix(true,true);
  const local=head.parent.worldToLocal(point.clone()).sub(head.position),yaw=Math.atan2(local.x,local.z),pitch=THREE.MathUtils.clamp(-Math.atan2(local.y,Math.hypot(local.x,local.z)),-Math.PI/2,75*Math.PI/180);
  if(Math.hypot(local.x,local.z)>3)head.rotation.y+=THREE.MathUtils.clamp(angle(yaw,head.rotation.y),-rate,rate);head.rotation.x+=THREE.MathUtils.clamp(pitch-head.rotation.x,-rate,rate);head.updateWorldMatrix(true,true);
  const from=this.barrel.getWorldPosition(new THREE.Vector3()),direction=point.clone().sub(from).normalize();this.aimError=0;return{from,point,current:point.clone(),mode:'direct',leadSeconds:0,direction,held:true};}
 aimTorso(dt){if(this.burstRemaining>0&&this.burstAim&&this.target?.id!==this.burstTarget)return this.heldAim(dt);const head=this.spider.head,rate=RAIDER_COMBAT.turnRate*dt;if(this.target)this.lastAimedAt=this.targetClock||0;if(!this.target&&(this.targetClock||0)-(this.lastAimedAt??-Infinity)<1){this.aimError=null;return null;}/* sight is lost briefly behind cover edges: hold the aim a moment instead of snapping back to centre and away again */if(!this.target){head.rotation.y+=THREE.MathUtils.clamp(angle(0,head.rotation.y),-rate,rate);head.rotation.x+=THREE.MathUtils.clamp(-head.rotation.x,-rate,rate);this.aimError=null;return null;}this.prepareBurst();this.root.updateWorldMatrix(true,true);const point=this.shotPoint(this.barrel.getWorldPosition(new THREE.Vector3())).point,local=head.parent.worldToLocal(point.clone()).sub(head.position),yaw=Math.atan2(local.x,local.z),pitch=THREE.MathUtils.clamp(-Math.atan2(local.y,Math.hypot(local.x,local.z)),-Math.PI/2,75*Math.PI/180);if(Math.hypot(local.x,local.z)>3)head.rotation.y+=THREE.MathUtils.clamp(angle(yaw,head.rotation.y),-rate,rate);head.rotation.x+=THREE.MathUtils.clamp(pitch-head.rotation.x,-rate,rate);head.updateWorldMatrix(true,true);const from=this.barrel.getWorldPosition(new THREE.Vector3()),shot=this.shotPoint(from),direction=shot.point.clone().sub(from).normalize(),forward=new THREE.Vector3(0,0,1).transformDirection(this.barrel.matrixWorld);this.aimError=Math.acos(THREE.MathUtils.clamp(forward.dot(direction),-1,1));return{from,...shot,direction};}
 modifyDamage(power,point,part){if(this.dead)return 0;if(part==='head'&&power>0){this.headshots++;this.headshotSeconds=.35;this.energyEffects.impact(point||this.spider.eye.getWorldPosition(new THREE.Vector3()),new THREE.Vector3(0,1,0),.65);return power*RAIDER_COMBAT.headshotMultiplier;}return power;}
 updateWeapon(dt,aim,origin){
  if(this.burstRemaining>0&&this.burstAim){
   // Committed: finish the burst on its own timer, tracking the target while it is still the burst's target and
   // in view, otherwise at the last point aimed at.
   const live=aim&&!aim.held&&this.target?.id===this.burstTarget&&this.visible(aim.from,aim.current||aim.point);if(live)this.burstAim.copy(aim.point);
   this.cooldown=Math.max(0,this.cooldown-dt);this.burstTimer-=dt;if(this.burstTimer<=1e-8)this.fireBurstShot(live?aim:this.heldAim(0));return;
  }
  const rocket=this.target?.id==='evacuation-rocket'&&this.target.shapes[0]?.center;
  if(rocket&&Math.hypot(origin.x-rocket.x,origin.z-rocket.z)>BRUISER_RANGE.rocketRange)aim=null;
  super.updateWeapon(dt,aim,origin);
 }
 fireBurstShot(aim){
  if(aim?.point)(this.burstAim??=new THREE.Vector3()).copy(aim.point);
  super.fireBurstShot(aim);if(this.burstRemaining===0)this.burstAim=null;
  if(this.burstRemaining===0)this.cooldown=BURST_GAP_SECONDS-RAIDER_COMBAT.windup;
 }
 // A held shot has no live target: the bolt is tagged with the burst's target.
 fireBolt(aim){this.recoil=.12;const target=this.target;if(!target)this.target={id:this.burstTarget};try{return super.fireBolt(aim);}finally{this.target=target;}}
 breakApart(){if(this.spider)return this.spider.wreck(this);super.breakApart();}
 update(dt,time){const before=this.root.position.clone();super.update(dt,time);if(!this.spider||!this.spawned||this.dead)return;this.recoil=Math.max(0,this.recoil-dt);this.headshotSeconds=Math.max(0,this.headshotSeconds-dt);this.spider.animate(dt,time,{moving:before.distanceToSquared(this.root.position)>1e-10,goal:null,aimed:true,stunned:this.stunRemaining>0});this.parts.body.rotation.z=this.stunRemaining>0?Math.sin(time*28)*.035:0;if(this.recoil>0)this.parts.head.rotateX(-.04*Math.sin(this.recoil/.12*Math.PI));if(this.headshotSeconds>0){this.parts.head.rotateX(-.12*Math.sin(this.headshotSeconds/.35*Math.PI));this.spider.eye.material.emissiveIntensity=this.spider.eyeRestIntensity+8*this.headshotSeconds/.35;}this.eyeStatus();this.sync();}
 // The eye glows red while the Bruiser can fire (winding up or mid-burst) and yellow while it recovers after its burst, until it is ready again.
 eyeStatus(){const m=this.spider.eye.material;if(!m.emissive)return;const spent=this.burstRemaining===0&&this.cooldown>0;m.emissive.setHex(spent?0xffc21a:0xff1a1a);if(m.color&&m.color.getHex()!==0)m.color.setHex(spent?0xffc21a:0xff1a1a);this.eyeSpent=spent;}
 diagnostics(){return{...super.diagnostics(),modelScale:1,spider:this.spider?.diagnostics(),headshotRemaining:this.headshotSeconds,eye:this.eyeSpent?'yellow':'red'};}
}
