import {WalkerFall} from './walker-fall.js?v=collapse-2';
import {ENEMY_ALERT} from './enemy-alert.js?v=421';
import {WalkerWeapons,WALKER_WEAPON_HIT_MULTIPLIER} from './walker-weapons.js?v=r378x';
import {CannonTracking,CANNON_TRACKING} from './cannon-tracking.js?v=beam-tracking-150';
import * as THREE from './vendor/three.module.js';
import {trackedBeamWarningPlan} from './beam-aim.js?v=beam-tracking-61';
import {BeamCycle} from './beam-cycle.js?v=384';
import {WalkerGait,solveLegKnee,angleDelta,WALKER_TURN_SPEED} from './walker-gait.js?v=384';
import {sfx} from './sfx.js?v=merge-3';

const SNIPER_BARREL_Y=1.4;
const SNIPER_BARREL_BASE=1.9;
const SNIPER_MOUNT_OFFSET=1;
const SNIPER_YAW_LIMIT=THREE.MathUtils.degToRad(62);
// The sniper cannon turns like a heavy servo: capped speed, slow ramp up and braking (degrees per second / second).
export const SNIPER_SERVO=Object.freeze({yawRate:34,pitchRate:22,accel:70});
const SNIPER_HEAD_CLEARANCE=.08;
// Whole sniper cannon (receiver, barrel, hit boxes and muzzle) scaled about its shoulder pivot: 30% smaller.
const SNIPER_SCALE=.7;
const SNIPER_PARK_POSES=[[1.25,1],[1.25,1.35],[1.45,1.6],[.7,1.5],[1.5,.6],[-.5,1.3],[1.55,1.95]];

const BOX_FACES=[
 [0,1,3,2],[4,6,7,5],[0,4,5,1],[2,3,7,6],[0,2,6,4],[1,5,7,3]
];

function transformedBoxIntersects(source,transform,target,corners,triangle,bounds){
 if(!bounds.copy(source).applyMatrix4(transform).intersectsBox(target))return false;
 for(const [i,corner] of corners.entries()){
  corner.set(i&1?source.max.x:source.min.x,i&2?source.max.y:source.min.y,i&4?source.max.z:source.min.z)
   .applyMatrix4(transform);
 }
 return BOX_FACES.some(([a,b,c,d])=>target.intersectsTriangle(triangle.set(corners[a],corners[b],corners[c]))
  ||target.intersectsTriangle(triangle.set(corners[a],corners[c],corners[d])));
}

function shrinkSniperReceiver(geometry){
 geometry.translate(0,-SNIPER_BARREL_Y,0);
 geometry.scale(.73,.73,.72);
 geometry.translate(0,SNIPER_BARREL_Y,0);
 geometry.scale(SNIPER_SCALE,SNIPER_SCALE,SNIPER_SCALE);
}
const SNIPER_MUZZLE_Z=8.85;

function addSniperBarrel(receiver,cyberpunk){
 const steel=new THREE.MeshStandardMaterial({color:cyberpunk?0x566381:0x5b6269,metalness:.65,roughness:.42});
 const jacket=new THREE.MeshStandardMaterial({color:cyberpunk?0x292b49:0x262b30,metalness:.5,roughness:.52});
 const bore=new THREE.MeshStandardMaterial({color:0x0d1018,roughness:1,side:THREE.BackSide});
 const barrel=new THREE.Group();barrel.name='Sniper barrel assembly';barrel.scale.setScalar(SNIPER_SCALE);receiver.add(barrel);
 const attach=(name,geometry,material,z)=>{
  const part=new THREE.Mesh(geometry,material);
  part.name=name;
  part.position.set(0,SNIPER_BARREL_Y,z);
  part.castShadow=part.receiveShadow=true;
  barrel.add(part);
 };
 const tube=(name,frontRadius,backRadius,back,front,material,open=false)=>{
  const geometry=new THREE.CylinderGeometry(frontRadius,backRadius,front-back,8,1,open).rotateX(Math.PI/2);
  attach(name,geometry,material,(back+front)/2);
 };
 tube('Sniper barrel shroud',.47,.87,SNIPER_BARREL_BASE,4.28,jacket);
 tube('Sniper barrel',.32,.46,4.12,8.15,steel);
 tube('Sniper barrel collar',.52,.52,4.35,4.68,jacket);
 tube('Sniper muzzle housing',.61,.51,7.95,SNIPER_MUZZLE_Z,jacket,true);
 tube('Sniper bore',.25,.25,8.02,SNIPER_MUZZLE_Z,bore,true);
 attach('Sniper muzzle face',new THREE.RingGeometry(.25,.61,8),steel,SNIPER_MUZZLE_Z);
 attach('Recessed bore cap',new THREE.CircleGeometry(.25,8),jacket,8.02);
}

// The cannon mount sits on the right shoulder. Leave the torso to aim across
// the Walker's centerline instead of swinging the gun through the chest.
export const WALKER_CANNON_MAX_PITCH_DEG=36;
const WALKER_CANNON_MAX_SIN=Math.sin(THREE.MathUtils.degToRad(WALKER_CANNON_MAX_PITCH_DEG));
export function constrainWalkerCannon(localDirection){
 localDirection.x=Math.max(localDirection.x,-.085*Math.max(0,localDirection.z));
 // The beam arm may not lift past this angle above the chest's horizontal: beyond ~40deg it swings through the shoulder-mounted
 // sniper cannon (receiver and barrel) sitting above it, so the arm stops short of that with a margin.
 if(localDirection.lengthSq()>1e-8){
  localDirection.normalize();
  if(localDirection.y>WALKER_CANNON_MAX_SIN){const h=Math.hypot(localDirection.x,localDirection.z),flat=Math.sqrt(1-WALKER_CANNON_MAX_SIN**2);if(h<1e-6)localDirection.set(0,WALKER_CANNON_MAX_SIN,flat);else localDirection.set(localDirection.x/h*flat,WALKER_CANNON_MAX_SIN,localDirection.z/h*flat);}
 }
 return localDirection.lengthSq()>1e-8?localDirection.normalize():localDirection.set(0,0,1);
}
// Blender-built rigid components; combined weapon durability is the combat health pool.
// Two-axis servo with a speed cap and acceleration limit: it ramps up, cruises and brakes to stop on the mark.
class SniperServo{
 constructor(){this.yaw=0;this.pitch=0;this.vy=0;this.vp=0;}
 axis(pos,vel,want,rate,dt){
  const a=THREE.MathUtils.degToRad(SNIPER_SERVO.accel),max=THREE.MathUtils.degToRad(rate),err=want-pos;
  const goal=Math.sign(err)*Math.min(max,Math.sqrt(2*a*Math.abs(err)));
  vel+=THREE.MathUtils.clamp(goal-vel,-a*dt,a*dt);
  let next=pos+vel*dt;if((next-want)*(pos-want)<0){next=want;vel=0;}
  return [next,vel];
 }
 step(wantYaw,wantPitch,dt){
  [this.yaw,this.vy]=this.axis(this.yaw,this.vy,wantYaw,SNIPER_SERVO.yawRate,dt);
  [this.pitch,this.vp]=this.axis(this.pitch,this.vp,wantPitch,SNIPER_SERVO.pitchRate,dt);
 }
}
// Seconds into walker_beam_02.wav where the beam blast hits (the loud hit rises at 2.975 s and peaks at 3.035 s); the clip is started this long before the beam fires, a little over the onset to cover frame and audio-output latency.
const BEAM_FIRE_SOUND_LEAD=3.03;
export class SiegeWalker {
 get isBoss(){return true;}// bosses: a vampire lunge drains 2 s, then backflips off
 // Elites and bosses ignore tag fear (see enemy-fear.js).
 get resistsFear(){return true;}
 constructor(scene,gltf,spec,{onFire,onDebris,onEffect,onCrush=()=>{},onFootfall=()=>{},onBeam=()=>{},onDeath=null,onWeaponDestroyed=()=>{},onWreck=()=>{},onRemoveDebris=()=>{},getFallTarget=null,onTargetImpact=()=>{},weaponHealthMultiplier=1}){
  Object.assign(this,{scene,spec,onCrush,onFire,onDebris,onEffect,onFootfall,onBeam,onWreck,onRemoveDebris,onWeaponDestroyed,getFallTarget,onTargetImpact});this.onDeath=onDeath||((p)=>this.onEffect(p,false));
  this.root=new THREE.Group();this.root.name=spec.appearance?.name || 'Siege Walker';scene.add(this.root);
  this.nodes={};this.meshes={};this.boxes={};this.restPositions={};this.wrecks=[];this.gait=new WalkerGait();this.cannonTracking=new CannonTracking();this.weapon=new BeamCycle();
  this.ik={hip:new THREE.Vector3(),upper:new THREE.Vector3(),lower:new THREE.Vector3(),down:new THREE.Vector3(0,-1,0),axis:new THREE.Vector3(0,1,0),parent:new THREE.Quaternion(),yaw:new THREE.Quaternion(),rotation:new THREE.Quaternion()};
  this.idleGlow=spec.appearance?.idleGlow || '#ff6b17';
  this.chargeGlow=spec.appearance?.chargeGlow || '#2eabff';
  this.signalMeshes=new Map();
  gltf.scene.updateMatrixWorld(true);
  for(const p of spec.parts){
   const source=gltf.scene.getObjectByName(p.name);
   if(!source?.isMesh)throw Error('Missing robot component '+p.name);
   const pivot=new THREE.Vector3(...p.pivot),geometry=source.geometry.clone().applyMatrix4(source.matrixWorld);
   geometry.translate(-pivot.x,-pivot.y,-pivot.z);
   if(p.name==='plasma_cannon')shrinkSniperReceiver(geometry);
   geometry.computeBoundingBox();
   const material=source.material.clone();
   if(p.name==='reactor'||p.name==='visor'){material.emissive=new THREE.Color(this.idleGlow);material.emissiveIntensity=2;}
   const mesh=new THREE.Mesh(geometry,material);mesh.castShadow=mesh.receiveShadow=true;
   if(spec.appearance){
    const sourceSignal=gltf.scene.getObjectByName(p.name+'_signal');
    if(sourceSignal){
     const geometry=sourceSignal.geometry.clone().applyMatrix4(sourceSignal.matrixWorld);
     geometry.translate(-pivot.x,-pivot.y,-pivot.z);
     if(p.name==='plasma_cannon')shrinkSniperReceiver(geometry);
     const signal=new THREE.Mesh(geometry,new THREE.MeshBasicMaterial({vertexColors:true}));
     signal.material.color.setScalar(2.2);
     signal.name=p.name+' running lights';
     mesh.add(signal);
     this.signalMeshes.set(p.name,signal);
    }
   }
   const node=new THREE.Group();node.name=p.name;node.add(mesh);
   const parent=p.parent?this.nodes[p.parent]:this.root;
   const parentPivot=p.parent?new THREE.Vector3(...spec.parts.find(q=>q.name===p.parent).pivot):new THREE.Vector3();
   node.position.copy(pivot).sub(parentPivot);
   if(p.name==='plasma_cannon')node.position.add(new THREE.Vector3(SNIPER_MOUNT_OFFSET,.5,.3));
   parent.add(node);
   this.restPositions[p.name]=node.position.clone();this.nodes[p.name]=node;this.meshes[p.name]=mesh;
   const b=geometry.boundingBox;this.boxes[p.name]={center:b.getCenter(new THREE.Vector3()),size:b.getSize(new THREE.Vector3())};
  }
  if(this.meshes.plasma_cannon){
   addSniperBarrel(this.meshes.plasma_cannon,!!spec.appearance);
   const supportMaterial=new THREE.MeshStandardMaterial({
    color:spec.appearance?0x373e58:0x3e444a,metalness:.55,roughness:.55
   });
   const mount=this.nodes.plasma_cannon.position;
   const arm=new THREE.Mesh(new THREE.BoxGeometry(SNIPER_MOUNT_OFFSET+.8,1.54,1.38),supportMaterial);
   arm.name='Sniper traverse arm';
   arm.position.set(mount.x-SNIPER_MOUNT_OFFSET*.55,mount.y-.75,mount.z-.15);
   arm.castShadow=arm.receiveShadow=true;
   const socket=new THREE.Mesh(new THREE.CylinderGeometry(.68,.61,.65,8),supportMaterial);
   socket.name='Sniper pivot socket';
   socket.position.set(mount.x,mount.y+.05,mount.z);
   this.meshes.chest.add(arm,socket);
   this.sniperBarrelBox={
    center:new THREE.Vector3(0,SNIPER_BARREL_Y,(SNIPER_BARREL_BASE+SNIPER_MUZZLE_Z)/2).multiplyScalar(SNIPER_SCALE),
    size:new THREE.Vector3(1.74,1.74,SNIPER_MUZZLE_Z-SNIPER_BARREL_BASE).multiplyScalar(SNIPER_SCALE)
   };
  }
  this.detachedParts=new Set();
  this.decks=['chest','head','foot_l','foot_r'].filter(name=>this.meshes[name]).map(name=>{
   const box=this.boxes[name],center=box.center.clone();
   center.y+=box.size.y/2-.075;
   const deck={name,center,building:'siege-walker',state:'intact',type:'slab',isPlatform:true,
    size:[box.size.x*.9,.15,box.size.z*.9],body:{position:new THREE.Vector3(),quaternion:new THREE.Quaternion()}};
   deck.isActive=()=>this.root.visible&&!this.dead&&this.combatUnit?.alive&&this.isPartAvailable(name)
    &&1-2*(deck.body.quaternion.x**2+deck.body.quaternion.z**2)>.65;
   return deck;
  });
  this.weapons=new WalkerWeapons({healthMultiplier:weaponHealthMultiplier,onDestroyed:m=>this.destroyWeapon(m)});this.reset();
 }
 syncDecks(){
  for(const deck of this.decks){
   const mesh=this.meshes[deck.name];
   mesh.localToWorld(deck.body.position.copy(deck.center));
   mesh.getWorldQuaternion(deck.body.quaternion);
  }
 }
 // The decks are only the standable tops; the body itself is solid to the hero (HeroEnemyContact).
 solidBody=true;
 walkableDecks(){return this.decks.filter(deck=>deck.isActive());}
 noticeDamageFrom(hero){this.retaliation={hero,until:this.perceptionTime+ENEMY_ALERT.seconds};}
 isAlertedTo(hero){return !!hero&&this.retaliation?.hero===hero&&this.perceptionTime<this.retaliation.until;}
 reset({yaw=0}={}){this.fall=null;this.root.visible=true;this.retaliation=null;this.perceptionTime=0;
  for(const w of this.wrecks){this.onRemoveDebris(w.body);w.group.remove(w.mesh);this.nodes[w.name].add(w.mesh);w.mesh.position.set(0,0,0);w.mesh.quaternion.identity();this.scene.remove(w.group);}
  for(const signal of this.signalMeshes.values())signal.visible=true;
  this.wrecks=[];this.detachedParts.clear();this.weapons.reset();this.staggerPose=null;this.stunRemaining=0;this.stunKind=null;this.stuns=0;this.dead=false;this.deathTime=0;this.broken=false;this.hits={shell:0,rocket:0,infantry:0};this.damageByTeam=[0,0];this.heroDamage=0;this.returnShots=0;this.target=null;this.aiming=false;this.lastSmoke=-1;this.targetIndex=0;this.flash=0;this.podRecoil=0;this.plasmaRecoil=0;this.plasmaCharging=false;this.plasmaAim=null;this.beamAllowed=true;this.podWarning={active:false,progress:0,pulse:false};
  this.cannonTracking.reset();this.beamCue=false;this.weapon.reset();this.eyeTarget=null;this.gazeTarget=null;this.beamAim=null;this.beamSweepOrigin=null;this.onBeam(null);this.root.position.set(0,0,0);this.root.rotation.set(0,0,0,"XYZ");
  for(const [name,n]of Object.entries(this.nodes)){n.rotation.set(0,0,0);n.position.copy(this.restPositions[name]);}
  if(this.nodes.rocket_pod)this.nodes.rocket_pod.rotation.x=-Math.PI/4;if(this.nodes.plasma_cannon)this.nodes.plasma_cannon.rotation.x=0;
  this.walkPose=this.gait.reset(yaw);this.applyWalkPose(this.walkPose);
  for(const m of Object.values(this.meshes)){m.material.color.set('#ffffff');if(m.material.emissive)m.material.emissiveIntensity=m===this.meshes.reactor||m===this.meshes.visor?2:0;}
  this.root.updateMatrixWorld(true);
 }
 // Any hit on the body wears the Walker's health pool. A hit that lands on a working weapon mount costs the pool
 // WALKER_WEAPON_HIT_MULTIPLIER x as much and also wears that weapon down until it breaks; losing all three still defeats him.
 modifyDamage(power,point,part){if(this.dead)return 0;const worn=this.damageWeapon(power,point,part);if(this.weapons.remaining===0)return this.combatUnit?.health??power;return worn>0?power*WALKER_WEAPON_HIT_MULTIPLIER:power;}
 // Eyes are an auxiliary attack, not a durability-bearing mount.
 isWeaponWorking(id){return !this.dead&&(id==='eyes'||this.weapons.working(id));}
 isPartAvailable(part){return !this.detachedParts.has(part);}
 damageWeapon(power,point,part=null){
  this.lastWeaponHitPart=null;if(this.dead)return 0;
  // Tagged direct hits identify the first armor surface. Untagged splash only wears a
  // module if its impact is actually beside that module; global/core bursts have no point.
  if(!part&&point){
   this.root.updateMatrixWorld(true);
   for(const m of this.weapons.modules){if(m.destroyed)continue;const p=this.meshes[m.part].worldToLocal(new THREE.Vector3(point.x,point.y,point.z));if(this.hitBoxes(m.part).some(b=>['x','y','z'].every(a=>Math.abs(p[a]-b.center[a])<=b.size[a]/2+.4))){part=m.part;break;}}
  }
  const damage=this.weapons.hurt(part,power);if(damage>0)this.lastWeaponHitPart=part;return damage;
 }
 destroyWeapon(module){
  if(this.dead)return;
  if(module.id==='beam'){this.weapon.stop();this.aiming=false;this.target=null;this.onBeam(null);}
  if(module.id==='missiles'){this.podWarning={active:false,progress:0,pulse:false};this.podRecoil=0;}
  if(module.id==='plasma'){this.plasmaCharging=false;this.plasmaAim=null;this.sniperServo=null;this.plasmaRecoil=0;}
  const wreck=this.detachPart(module.part);if(wreck)this.onDeath(wreck.group.position.clone(),{large:false});
  this.onWeaponDestroyed(module);
 }
 aimPoint(from,variant=0){
  const modules=this.weapons.modules;let count=0;for(const m of modules)if(!m.destroyed)count++;if(count){const index=Math.floor(Math.abs(variant))%count;let seen=0,pick=null;for(const m of modules)if(!m.destroyed&&seen++===index){pick=m;break;}this.meshes[pick.part].updateWorldMatrix(true,false);return this.meshes[pick.part].localToWorld(this.boxes[pick.part].center.clone());}return this.root.position.clone().add(new THREE.Vector3(0,12.8,0));
 }
 recordHit(kind,team,amount){if(amount<=0)return;this.hits[kind]=(this.hits[kind]||0)+1;if(team===0||team===1)this.damageByTeam[team]+=amount;else this.heroDamage+=amount;}
 destroy(){if(this.dead)return;this.restoreStagger();this.stunRemaining=0;this.weapon.stop();this.onBeam(null);this.dead=true;this.deathTime=0;this.fall=new WalkerFall(this);this.onDeath(this.meshes.reactor.localToWorld(this.boxes.reactor.center.clone().add(new THREE.Vector3(0,0,this.boxes.reactor.size.z*.5+.4))),{large:true});}
 restoreStagger(){if(!this.staggerPose)return;for(const [name,q]of Object.entries(this.staggerPose))this.nodes[name].quaternion.copy(q);this.staggerPose=null;this.root.updateMatrixWorld(true);}
 stun(seconds=1,kind='electric'){
  if(this.dead)return false;
  if(kind==='weakpoint'&&!this.staggerPose){this.staggerPose=Object.fromEntries(['chest','head','upperarm_l','upperarm_r'].map(name=>[name,this.nodes[name].quaternion.clone()]));this.staggerAge=0;}
  this.stunKind=this.staggerPose?'weakpoint':kind;this.stunRemaining=Math.max(this.stunRemaining,seconds);this.stuns++;this.onBeam(null);return true;
 }
 animateStagger(dt,time){
  if(!this.staggerPose)return;this.staggerAge+=dt;
  const weight=THREE.MathUtils.smoothstep(this.staggerAge,0,.25)*THREE.MathUtils.smoothstep(this.stunRemaining,0,.4);
  for(const [name,q]of Object.entries(this.staggerPose)){
   const node=this.nodes[name];node.quaternion.copy(q);
   if(name==='chest'){node.rotateX(.28*weight);node.rotateZ(Math.sin(time*27)*.018*weight);}
   else if(name==='head')node.rotateX(.38*weight);
   else node.quaternion.slerp(new THREE.Quaternion().setFromEuler(new THREE.Euler(.12,0,name.endsWith('l')?.1:-.1)),weight*.85);
  }
  this.root.updateMatrixWorld(true);
 }
 // While the dying Walker stumbles, smoke pours and sparks burst from its whole body.
 stumbleFx(dt){if(!this.onEffect)return;const names=['chest','head','rocket_pod','plasma_cannon','waist','pelvis','upperarm_l','upperarm_r','forearm_l','forearm_r'].filter(n=>this.nodes?.[n]);if(!names.length)return;
  this.fxSmoke=(this.fxSmoke||0)+dt*26;this.fxSpark=(this.fxSpark||0)+dt*7;const at=()=>this.nodes[names[Math.floor(Math.random()*names.length)]].getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3((Math.random()-.5)*5,(Math.random()-.3)*5,(Math.random()-.5)*5));
  while(this.fxSmoke>=1){this.fxSmoke--;this.onEffect(at(),true);}
  while(this.fxSpark>=1){this.fxSpark--;this.onEffect(at(),false);}}
 update(dt,time,targets){this.perceptionTime+=dt;
  if(this.stunRemaining>0&&!this.dead){this.stunRemaining=Math.max(0,this.stunRemaining-dt);if(this.stunRemaining<1e-8)this.stunRemaining=0;this.animateStagger(dt,time);if(this.stunRemaining===0)this.restoreStagger();this.onBeam(null);return;}
  this.plasmaRecoil=Math.max(0,this.plasmaRecoil-dt*1.5);if(this.nodes.plasma_cannon)this.nodes.plasma_cannon.position.z=this.restPositions.plasma_cannon.z-this.plasmaRecoil;this.flash=Math.max(0,this.flash-dt);this.podRecoil=Math.max(0,this.podRecoil-dt*.8);if(this.nodes.rocket_pod)this.nodes.rocket_pod.position.z=this.restPositions.rocket_pod.z-this.podRecoil;
  if(this.dead){
   this.deathTime+=dt;
   this.fall?.update(dt);
   if(!this.broken)this.stumbleFx(dt);
   return;
  }
  const available=targets.filter(u=>u.alive&&!u.dashPhased&&u.kind!=='robot'&&u.id!==this.protectedUnit);
  const locked=['charging','firing'].includes(this.weapon.phase);
  if(!locked&&available.length&&(!this.target?.alive||!available.some(u=>u.id===this.target.id)||(this.weapon.phase==='ready'&&!this.aiming))){const index=this.targetIndex++,air=available.filter(u=>u.kind==='helicopter'),ground=available.filter(u=>u.kind!=='helicopter');this.target=this.targetSelector?this.targetSelector(available):index%2===0&&air.length?air[Math.floor(index/2)%air.length]:ground.length?ground[(index*3)%ground.length]:available[index%available.length];this.aiming=true;}
  // Visibility gates acquisition, not an attack already committed to this unit.
  // Registered units keep live shapes even when cover/eligibility hides them from
  // the selector. Retain that original unit instead of freezing at its last sighting.
  const liveTarget=available.find(u=>u.id===this.target?.id)||(locked&&this.target?.alive&&this.target.id!==this.protectedUnit?this.target:null);if(liveTarget)this.target=liveTarget;
  if(locked&&liveTarget?.shapes[0])this.beamAim={...liveTarget.shapes[0].center};
  let center=locked?this.beamAim:available.length?this.target?.shapes[0]?.center:null;
  if(this.plasmaCharging&&this.plasmaAim)center=this.plasmaAim;
  else if(!locked&&this.eyeTarget&&this.beamAllowed===false)center=this.eyeTarget;
  const origin=this.plasmaCharging?this.nodes.plasma_cannon.getWorldPosition(new THREE.Vector3()):this.root.position;const desiredYaw=center?Math.atan2(center.x-origin.x,center.z-origin.z):this.gait.yaw;
  this.walkPose=this.gait.update(dt,time,desiredYaw);this.applyWalkPose(this.walkPose);
  for(const step of this.walkPose.landings)this.onFootfall({...step,x:step.x+(this.spawnOrigin?.x||0),z:step.z+(this.spawnOrigin?.z||0)});
  const swing=Math.sin(time*Math.PI*2/this.gait.cycle);
  this.nodes.upperarm_l.rotation.x=-.10+swing*.18;this.nodes.forearm_l.rotation.x=-.23-Math.max(0,swing)*.08;
  this.nodes.chest.rotation.x=.025+this.walkPose.compression*.015;
  this.nodes.chest.rotation.z=-this.walkPose.roll*.55;
  let aligned=false;
  if(center){
   this.targetPoint=new THREE.Vector3(center.x,center.y,center.z);
   const horizontal=Math.hypot(center.x-this.root.position.x,center.z-this.root.position.z);
   const shoulderYaw=Math.asin(THREE.MathUtils.clamp(this.nodes.upperarm_r.position.x/Math.max(1,horizontal),0,.45));
   const cannonYaw=desiredYaw-(this.plasmaCharging?0:shoulderYaw);
   const relative=angleDelta(cannonYaw,this.root.rotation.y+this.nodes.pelvis.rotation.y);
   const twist=THREE.MathUtils.clamp(relative,-1.45,1.45);
   const waistStep=(twist-this.nodes.waist.rotation.y)*(1-Math.exp(-4*dt)),waistLimit=THREE.MathUtils.degToRad(CANNON_TRACKING.waistDegreesPerSecond)*dt;
   this.nodes.waist.rotation.y+=(locked||this.beamAllowed!==false)?THREE.MathUtils.clamp(waistStep,-waistLimit,waistLimit):waistStep;
   const aimError=angleDelta(cannonYaw,this.root.rotation.y+this.nodes.pelvis.rotation.y+this.nodes.waist.rotation.y);
   // Follow live positions without predicting ahead of an instantaneous beam.
   this.root.updateMatrixWorld(true);
   const shoulder=this.nodes.upperarm_r.getWorldPosition(new THREE.Vector3()),desired=this.targetPoint.clone().sub(shoulder).normalize();
   const chest=this.nodes.chest.getWorldQuaternion(new THREE.Quaternion()),inverse=chest.clone().invert();
   const safeAim=constrainWalkerCannon(desired.clone().applyQuaternion(inverse)).applyQuaternion(chest);
   const initial=new THREE.Vector3(0,-1,0).transformDirection(this.nodes.forearm_r.matrixWorld);
   const trackingSlowed=this.weapon.phase==='firing'||this.weapon.phase==='charging'&&this.weapon.elapsed+dt>=this.weapon.chargeSeconds-1e-9;
   const direction=this.cannonTracking.update(dt,safeAim,initial,trackingSlowed);
   const localDirection=direction.clone().applyQuaternion(inverse);
   const safeLocal=constrainWalkerCannon(localDirection.clone());
   if(safeLocal.dot(localDirection)<1-1e-10){
    // Let the chest yield to the mounted gun if the chassis turns faster than
    // the world-space tracking limit. The barrel retains its slew speed.
    this.nodes.chest.quaternion.multiply(new THREE.Quaternion().setFromUnitVectors(safeLocal,localDirection));
   }
   this.nodes.upperarm_r.quaternion.setFromUnitVectors(this.ik.down,safeLocal);this.nodes.forearm_r.rotation.set(0,0,0);
   aligned=Math.abs(aimError)<.25&&direction.angleTo(desired)<THREE.MathUtils.degToRad(CANNON_TRACKING.startErrorDegrees);
  }else{this.nodes.upperarm_r.rotation.x=-.10-swing*.18;this.cannonTracking.reset();}
  this.trackHead(center,dt);
  // The beam cannon's charge-up sound starts with the charge phase (once per attack cycle); the firing sound plays when the beam fires.
  if(!center||this.weapon.phase==='cooling'||this.weapon.phase==='off')this.beamCue=false;
  const state=this.weapon.step(dt,!!center&&aligned&&this.beamAllowed!==false&&this.isWeaponWorking('beam'));
  if(state.events.includes('charging')){this.beamAim={...center};this.beamSweepOrigin={x:this.root.position.x,y:this.root.position.y,z:this.root.position.z};}
  if(state.events.includes('firing')){this.returnShots++;this.onFire?.();}
  if(state.events.includes('cooling'))this.aiming=false;
  this.root.updateMatrixWorld(true);
  const muzzle=this.nodes.forearm_r.localToWorld(new THREE.Vector3(0,-3.9,0));
  if(state.events.includes('charging')&&!this.beamCue){this.beamCue=true;sfx.play('walkerBeamCharge',{at:muzzle,volume:1.3,priority:true,trimEnd:.5});}
  // walker_beam_02.wav is silent for ~2 s and its blast lands ~3 s in, so it starts that much before the beam fires (a clip started at
  // 'firing' put the bang three seconds after the beam appeared). If the beam fires before the cue ran, play it then.
  if(state.events.includes('charging'))this.beamFireCued=false;
  if(state.phase==='charging'&&!this.beamFireCued&&this.weapon.elapsed>=this.weapon.chargeSeconds-BEAM_FIRE_SOUND_LEAD){this.beamFireCued=true;sfx.play('walkerBeam',{at:muzzle,volume:1.3,priority:true});}
  if(state.events.includes('firing')){if(!this.beamFireCued)sfx.play('walkerBeam',{at:muzzle,volume:1.3,priority:true});this.beamFireCued=false;}
  const direction=new THREE.Vector3(0,-1,0).transformDirection(this.nodes.forearm_r.matrixWorld);
  const plan=state.phase==='charging'&&this.beamAim?trackedBeamWarningPlan(muzzle,direction,this.beamAim):null;
  this.onBeam({state,from:muzzle,direction,time,plan,aimTarget:this.targetPoint,targetUnit:this.target,attackId:this.weapon.bursts+(state.phase==='charging'?1:0),protectedUnit:this.protectedUnit});
  const hp=this.combatUnit?this.combatUnit.health/this.combatUnit.maxHealth:1;
  for(const [name,m]of Object.entries(this.meshes)){
   if(!this.isPartAvailable(name))continue;
   m.material.color.set('#ffffff');const module=this.weapons.forPart(name);if(module)m.material.color.multiplyScalar(.45+.55*module.health/module.maxHealth);
   if(name==='reactor'||name==='visor'){m.material.emissive.set(state.phase==='charging'||state.phase==='firing'?this.chargeGlow:this.idleGlow);m.material.emissiveIntensity=(1.5+Math.sin(time*4)*.4)*(hp<.3?1.8:1)+state.charge*3;}
  }
  if(this.plasmaAim)this.aimPlasma(this.plasmaAim);
  else this.parkSniper();
  if(hp<.4&&Math.floor(time*3)!==this.lastSmoke){this.lastSmoke=Math.floor(time*3);this.onEffect(this.root.localToWorld(new THREE.Vector3(1,15,1)),true);}
  this.root.updateMatrixWorld(true);
 }
 aimPlasma(target,dt=0){
  const node=this.nodes.plasma_cannon;
  if(target)this.plasmaAim={...target};
  node.parent.updateWorldMatrix(true,false);
  // Shots leave 3 cm in front of the (scaled) muzzle face.
  const muzzleOffset=new THREE.Vector3(0,SNIPER_BARREL_Y*SNIPER_SCALE,SNIPER_MUZZLE_Z*SNIPER_SCALE+.03);
  if(!target)return {position:node.localToWorld(muzzleOffset)};
  const pivot=node.getWorldPosition(new THREE.Vector3());
  const to=new THREE.Vector3().copy(target).sub(pivot);
  const forward=new THREE.Vector3(0,0,1).transformDirection(node.parent.matrixWorld);
  const heading=Math.atan2(forward.x,forward.z);
  const desiredYaw=Math.atan2(to.x,to.z);
  const yawError=angleDelta(desiredYaw,heading);
  const horizontal=Math.hypot(to.x,to.z);
  const offset=Math.asin(THREE.MathUtils.clamp(muzzleOffset.y/Math.max(.1,to.length()),-.99,.99));
  const desiredPitch=-Math.atan2(to.y,horizontal)+offset;
  const wantYaw=THREE.MathUtils.clamp(yawError,-SNIPER_YAW_LIMIT,SNIPER_YAW_LIMIT),wantPitch=THREE.MathUtils.clamp(desiredPitch,-1.25,1.4);
  const reachable=Math.abs(yawError)<=SNIPER_YAW_LIMIT&&desiredPitch>=-1.25&&desiredPitch<=1.4;
  // Servo: the barrel's offset from the body heading and its pitch chase the wanted angles at a capped, ramped speed.
  const servo=this.sniperServo??=new SniperServo();
  if(dt>0)servo.step(wantYaw,wantPitch,Math.min(dt,.1));
  const yaw=heading+servo.yaw,pitch=servo.pitch;
  const parentInverse=node.parent.getWorldQuaternion(new THREE.Quaternion()).invert();
  const localRotation=angle=>parentInverse.clone().multiply(
   new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch,angle,0,'YXZ')));
  const desiredRotation=localRotation(yaw);
  node.quaternion.copy(this.clearSniperHead(desiredRotation,localRotation(heading)));
  const position=node.localToWorld(muzzleOffset);
  const direction=new THREE.Vector3(0,0,1).transformDirection(node.matrixWorld);
  const aligned=direction.dot(new THREE.Vector3().copy(target).sub(position).normalize())>=Math.cos(.04);
  return{position,direction,aligned,reachable};
 }
 // Test both gun sections in the head's local frame,
 // including the cannon's recoil offset.
 clearSniperHead(desired,neutral){
  const head=this.nodes.head,cannon=this.nodes.plasma_cannon;
  head.updateMatrix();
  const headBounds=this.meshes.head.geometry.boundingBox.clone().expandByScalar(SNIPER_HEAD_CLEARANCE);
  const toHead=head.matrix.clone().invert();
  const muzzleBounds=new THREE.Box3().setFromCenterAndSize(this.sniperBarrelBox.center,this.sniperBarrelBox.size);
  const receiverBounds=this.meshes.plasma_cannon.geometry.boundingBox;
  const transform=new THREE.Matrix4(),bounds=new THREE.Box3();
  const corners=Array.from({length:8},()=>new THREE.Vector3());
  const triangle=new THREE.Triangle();
  const clear=rotation=>{
   transform.makeRotationFromQuaternion(rotation).setPosition(cannon.position).premultiply(toHead);
   return !transformedBoxIntersects(receiverBounds,transform,headBounds,corners,triangle,bounds)
    &&!transformedBoxIntersects(muzzleBounds,transform,headBounds,corners,triangle,bounds);
  };
  if(clear(desired))return desired;
  if(!clear(neutral)){
   neutral.identity();
   if(!clear(neutral)){
    // Park the muzzle outboard if the moving head blocks the forward rest pose: the first outboard pose
    // that really clears the head (the smaller cannon sits closer in, so one fixed pose is not enough).
    for(const [pitch,yaw] of SNIPER_PARK_POSES){neutral.setFromEuler(new THREE.Euler(pitch,yaw,0,'YXZ'));if(clear(neutral))break;}
   }
  }
  const fitted=neutral.clone();
  let low=0,high=1;
  for(let i=0;i<9;i++){
   const fraction=(low+high)/2;
   if(clear(fitted.copy(neutral).slerp(desired,fraction)))low=fraction;
   else high=fraction;
  }
  return fitted.copy(neutral).slerp(desired,low);
 }
 parkSniper(){
  if(!this.isWeaponWorking('plasma'))return;
  const rest=new THREE.Quaternion();
  this.nodes.plasma_cannon.quaternion.copy(this.clearSniperHead(rest,rest.clone()));
 }
 updatePlasmaWarning(active,time=0){
  if(!this.isWeaponWorking('plasma'))return;
  this.plasmaCharging=active;
  if(!active&&this.plasmaAim){
   this.plasmaAim=null;this.sniperServo=null;
   this.parkSniper();
  }
  const material=this.meshes.plasma_cannon?.material;
  if(material){material.emissive.set('#ff382f');material.emissiveIntensity=active?(.45+Math.sin(time*15)**2):0;}
 }
 updatePodWarning(state){if(!this.isWeaponWorking('missiles'))return;this.podWarning={...state};const m=this.meshes.rocket_pod?.material;if(!m)return;m.emissive.set('#ff3b0c');m.emissiveIntensity=state.active?(state.pulse?4.2:.1):0;}
 trackHead(target,dt){
  const head=this.nodes.head;let yaw=0,pitch=0;
  this.gazeTarget=target?{x:target.x,y:target.y,z:target.z}:null;
  if(target){
   head.parent.updateWorldMatrix(true,false);
   const local=head.parent.worldToLocal(new THREE.Vector3(target.x,target.y,target.z)).sub(head.position);
   yaw=THREE.MathUtils.clamp(Math.atan2(local.x,local.z),-1.15,1.15);
   pitch=THREE.MathUtils.clamp(-Math.atan2(local.y,Math.hypot(local.x,local.z)),-.65,.90);
  }
  const blend=1-Math.exp(-7*dt),limit=2.5*dt;
  const nextYaw=head.rotation.y+THREE.MathUtils.clamp(angleDelta(yaw,head.rotation.y)*blend,-limit,limit);
  const nextPitch=head.rotation.x+THREE.MathUtils.clamp((pitch-head.rotation.x)*blend,-limit,limit);
  head.rotation.set(nextPitch,nextYaw,0,'YXZ');
 }
 gazeDiagnostics(){
  const head=this.nodes.head,position=head.getWorldPosition(new THREE.Vector3()),direction=new THREE.Vector3(0,0,1).transformDirection(head.matrixWorld);
  const target=this.gazeTarget,desired=target?new THREE.Vector3(target.x,target.y,target.z).sub(position).normalize():null;
  return{target,yaw:head.rotation.y,pitch:head.rotation.x,direction:direction.toArray(),errorDegrees:desired?THREE.MathUtils.radToDeg(Math.acos(THREE.MathUtils.clamp(direction.dot(desired),-1,1))):null};
 }
 applyWalkPose(pose){
  const origin=this.spawnOrigin||{x:0,z:0};this.root.position.set(pose.x+origin.x,pose.y,pose.z+origin.z);this.root.rotation.y=pose.yaw;
  this.nodes.pelvis.position.x=this.restPositions.pelvis.x+pose.sway;
  this.nodes.pelvis.rotation.set(0,pose.twist,pose.roll);
  this.root.updateMatrixWorld(true);
  const k=this.ik;
  for(const foot of pose.feet){
   const thigh=this.nodes['thigh_'+foot.side],shin=this.nodes['shin_'+foot.side],ankle=this.nodes['foot_'+foot.side];
   thigh.getWorldPosition(k.hip);
   const heading=pose.yaw+angleDelta(foot.yaw,pose.yaw)*.5;
   const targetAnkle={x:foot.ankle.x+origin.x,y:foot.ankle.y,z:foot.ankle.z+origin.z};
   const knee=solveLegKnee(k.hip,targetAnkle,heading,shin.position.length(),ankle.position.length());
   k.upper.set(knee.x-k.hip.x,knee.y-k.hip.y,knee.z-k.hip.z).normalize();
   k.lower.set(targetAnkle.x-knee.x,targetAnkle.y-knee.y,targetAnkle.z-knee.z).normalize();
   k.yaw.setFromAxisAngle(k.axis,heading);
   // Local down vectors retain a consistent knee bend plane during a turn.
   k.upper.applyQuaternion(k.rotation.copy(k.yaw).invert());
   k.rotation.setFromUnitVectors(k.down,k.upper).premultiply(k.yaw);
   thigh.parent.getWorldQuaternion(k.parent).invert();thigh.quaternion.copy(k.parent).multiply(k.rotation);
   thigh.updateWorldMatrix(false,true);
   k.lower.applyQuaternion(k.rotation.copy(k.yaw).invert());
   k.rotation.setFromUnitVectors(k.down,k.lower).premultiply(k.yaw);
   thigh.getWorldQuaternion(k.parent).invert();shin.quaternion.copy(k.parent).multiply(k.rotation);
   shin.updateWorldMatrix(false,true);
   k.rotation.setFromEuler(new THREE.Euler(foot.pitch,foot.yaw,0,'YXZ'));
   shin.getWorldQuaternion(k.parent).invert();ankle.quaternion.copy(k.parent).multiply(k.rotation);
   ankle.updateWorldMatrix(false,true);
  }
 }
 hitBoxes(name){
  return name==='plasma_cannon'?[this.boxes[name],this.sniperBarrelBox]:[this.boxes[name]];
 }
 detachPart(name){
  if(this.detachedParts.has(name))return null;
  const signal=this.signalMeshes.get(name);if(signal)signal.visible=false;
  this.root.updateMatrixWorld(true);
  const mesh=this.meshes[name],bounds=mesh.geometry.boundingBox.clone();
  if(name==='plasma_cannon'){
   const {center,size}=this.sniperBarrelBox;
   bounds.union(new THREE.Box3().setFromCenterAndSize(center,size));
  }
  const box={center:bounds.getCenter(new THREE.Vector3()),size:bounds.getSize(new THREE.Vector3())};
  const center=mesh.localToWorld(box.center.clone()),rotation=mesh.getWorldQuaternion(new THREE.Quaternion());
  const group=new THREE.Group();group.position.copy(center);group.quaternion.copy(rotation);this.scene.add(group);
  mesh.removeFromParent();mesh.position.copy(box.center).negate();group.add(mesh);this.detachedParts.add(name);
  const body=this.onDebris({position:center,quaternion:rotation,size:box.size.toArray().map(v=>Math.max(.18,v*.93)),mass:Math.max(40,box.size.x*box.size.y*box.size.z*110)});
  const angle=this.wrecks.length*2.399,dx=center.x-this.root.position.x,dz=center.z-this.root.position.z,length=Math.hypot(dx,dz);body.velocity.set(length>.5?dx/length*3.4:Math.cos(angle)*2.4,2.8,length>.5?dz/length*3.4:Math.sin(angle)*2.4);body.angularVelocity.set(Math.sin(angle)*.8,.35,Math.cos(angle)*.8);mesh.material.color.multiplyScalar(.48);if(mesh.material.emissive)mesh.material.emissiveIntensity=0;
  const wreck={name,mesh,group,body,size:box.size.toArray(),half:{x:box.size.x/2,y:box.size.y/2,z:box.size.z/2}};this.wrecks.push(wreck);this.onWreck(wreck);return wreck;
 }
 syncWrecks(){for(const w of this.wrecks)if(!w.body.robotWreckExpired){w.group.position.copy(w.body.position);w.group.quaternion.copy(w.body.quaternion);}}
 shapes(){
  if(this.broken)return this.wrecks.filter(w=>!w.body.robotWreckExpired).map(w=>({center:{...w.body.position},half:w.half,rotation:{...w.body.quaternion}}));
  this.root.updateMatrixWorld(true);this.syncDecks();const result=[];
  for(const [name,mesh]of Object.entries(this.meshes)){
   if(name==='reactor'||name==='visor'||!this.isPartAvailable(name))continue;
   // The visor is visual only; the surrounding head remains ordinary armor.
   const q=mesh.getWorldQuaternion(new THREE.Quaternion());
   for(const [index,b] of this.hitBoxes(name).entries()){
    const c=mesh.localToWorld(b.center.clone());
    result.push({part:name,colliderId:index?name+'-barrel':name,center:{x:c.x,y:c.y,z:c.z},half:{x:b.size.x/2,y:b.size.y/2,z:b.size.z/2},rotation:{x:q.x,y:q.y,z:q.z,w:q.w}});
   }
  }return result;
 }
 plasmaForwardError(){const node=this.nodes.plasma_cannon;if(!node)return null;const a=new THREE.Vector3(0,0,1).transformDirection(node.matrixWorld),b=new THREE.Vector3(0,0,1).transformDirection(node.parent.matrixWorld);a.y=b.y=0;a.normalize();b.normalize();return THREE.MathUtils.radToDeg(Math.acos(THREE.MathUtils.clamp(a.dot(b),-1,1)));}
 diagnostics(){return{defeatCondition:'all-weapons',remainingWeapons:this.weapons.remaining,weapons:this.weapons.diagnostics(),cannonTracking:this.cannonTracking.diagnostics(),stunRemaining:this.stunRemaining,stuns:this.stuns,health:this.combatUnit?.health,maxHealth:this.combatUnit?.maxHealth,alive:!this.dead,position:this.root.position.toArray(),triangles:this.spec.triangles,parts:this.spec.parts.length,hits:{...this.hits},damageByTeam:[...this.damageByTeam],heroDamage:this.heroDamage,returnShots:this.returnShots,broken:this.broken,wreckBodies:this.wrecks.length,target:this.target?.id,gait:this.gait.diagnostics(),pod:{angleDegrees:45,warning:{...this.podWarning},emissive:this.meshes.rocket_pod?.material.emissiveIntensity},plasmaCannon:{charging:this.plasmaCharging,forwardErrorDegrees:this.plasmaForwardError(),angleDegrees:this.nodes.plasma_cannon?THREE.MathUtils.radToDeg(Math.asin(new THREE.Vector3(0,0,1).transformDirection(this.nodes.plasma_cannon.matrixWorld).y)):null},weapon:this.weapon.diagnostics(),gaze:this.gazeDiagnostics()};}
}
