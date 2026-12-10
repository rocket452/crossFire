import * as THREE from './vendor/three.module.js';
import {markVisibleProjectile} from './projectile-silhouette.js?v=charged-shuriken-130';

const forward=new THREE.Vector3(0,0,1);
const up=new THREE.Vector3(0,1,0);
const rad=THREE.MathUtils.degToRad;
const clamp=THREE.MathUtils.clamp;
const eyeQuat=new THREE.Quaternion(),muzzleQuat=new THREE.Quaternion(),aimTarget=new THREE.Vector3(),coneOrigin=new THREE.Vector3(),coneAxis=new THREE.Vector3(),coneTo=new THREE.Vector3();
// Targeting cone: a unit cone (tip at the origin, base of radius 1 at z=1), scaled per frame. One mesh and one material per drone.
let coneGeometry=null;
const COLORS={sweep:new THREE.Color('#ffd23a'),lock:new THREE.Color('#ff2d2d')};

export class DroneGun {
 constructor(scene,model,config,options){
  Object.assign(this,{model,config,options});
  const geometry=new THREE.BoxGeometry(.065,.065,1);
  const material=markVisibleProjectile(new THREE.MeshBasicMaterial({
   color:new THREE.Color('#ff343e').multiplyScalar(1.65)
  }));
  this.tracers=new THREE.InstancedMesh(geometry,material,config.projectileLimit);
  this.tracers.name='Drone minigun ammunition';this.tracers.frustumCulled=false;
  this.tracers.renderOrder=90;scene.add(this.tracers);
  this.dummy=new THREE.Object3D();
  if(!coneGeometry){coneGeometry=new THREE.ConeGeometry(1,1,16,1,true);coneGeometry.translate(0,-.5,0);coneGeometry.rotateX(-Math.PI/2);}
  this.cone=new THREE.Mesh(coneGeometry,new THREE.MeshBasicMaterial({color:COLORS.sweep.clone(),transparent:true,opacity:.1,depthWrite:false,
   blending:THREE.AdditiveBlending,side:THREE.DoubleSide,toneMapped:false,fog:false}));
  this.cone.name='Drone targeting cone';this.cone.visible=false;this.cone.frustumCulled=false;this.cone.renderOrder=89;this.cone.raycast=()=>{};
  // The cone starts at the drone's front eye and points along the turret's aim.
  (model.eye||model.muzzle).add(this.cone);this.coneFromEye=!!model.eye;this.coneState=null;
  this.reset();
 }
 reset(){
  this.stop();
  this.rounds=[];this.shots=this.hits=this.redirects=0;
  this.tracers.count=0;
  this.model.turret.rotation.y=0;this.model.pitch.rotation.x=rad(this.config.minDown);
  this.model.rotor.rotation.z=0;
 }
 stop(){
  this.phase='idle';this.elapsed=0;this.target=null;this.lockedPoint=null;this.spin=0;
  this.roundAccumulator=0;
  this.model.flash.visible=false;
  this.cone.visible=false;this.coneState=null;
 }
 // True when the target lies inside the targeting cone (widened by `slack` for the lock check and by the target's size).
 inCone(point,slack=1){
  const m=this.model,c=this.config;m.muzzle.updateWorldMatrix(true,false);
  coneOrigin.setFromMatrixPosition(m.muzzle.matrixWorld);coneAxis.set(0,0,1).transformDirection(m.muzzle.matrixWorld);
  coneTo.copy(point).sub(coneOrigin);const distance=coneTo.length()||1e-6;
  const angle=Math.acos(clamp(coneAxis.dot(coneTo)/distance,-1,1));
  return angle<=rad(c.coneDegrees)*slack+Math.atan(c.targetPadding/distance);
 }
 // The faint yellow cone sweeps toward the target; once it covers the target it flashes red until the burst starts.
 showCone(target){
  const c=this.config,cone=this.cone,show=!!target&&(this.phase==='sweep'||this.phase==='lock');
  if(cone.visible!==show)cone.visible=show;if(!show){this.coneState=null;return;}
  const material=cone.material,length=clamp(this.model.muzzle.getWorldPosition(coneOrigin).distanceTo(target)+6,8,c.range),radius=length*Math.tan(rad(c.coneDegrees));
  cone.scale.set(radius,radius,length);
  if(this.coneFromEye){const m=this.model;m.muzzle.updateWorldMatrix(true,false);m.eye.updateWorldMatrix(true,false);m.muzzle.getWorldQuaternion(muzzleQuat);m.eye.getWorldQuaternion(eyeQuat).invert();cone.quaternion.copy(eyeQuat.multiply(muzzleQuat));}
  if(this.coneState!==this.phase){this.coneState=this.phase;material.color.copy(COLORS[this.phase]);}
  material.opacity=this.phase==='lock'?(Math.sin(this.elapsed*46)>0?.62:.2):.1+.03*Math.sin(this.elapsed*6);
 }
 bearing(point){
  const local=this.model.turret.parent.worldToLocal(point.clone()).sub(this.model.turret.position);
  return {yaw:Math.atan2(local.x,local.z),pitch:Math.atan2(-local.y,Math.hypot(local.x,local.z))};
 }
 select(targets,preferred){
  const origin=this.model.turret.getWorldPosition(new THREE.Vector3()),c=this.config;
  let next=null,best=c.range**2;
  for(const unit of targets){
   const point=unit.shapes[0]?.center;
   if(!unit.alive||unit.dashPhased||!point)continue;
   const p=new THREE.Vector3().copy(point),range=origin.distanceToSquared(p);
   if(range>c.range**2||(unit.entity!==preferred&&range>best))continue;
   const a=this.bearing(p);
   if(Math.abs(a.yaw)>rad(c.yawLimit)||a.pitch<0||a.pitch>rad(c.maxDown+5)||!this.options.visible(origin,p))continue;
   if(preferred&&unit.entity===preferred)return unit;
   next=unit;best=range;
  }
  return next;
 }
 aim(point,dt){
  const c=this.config,m=this.model,limit=rad(this.phase==='fire'?c.firingDegrees:this.phase==='lock'?c.lockDegrees:c.sweepDegrees)*dt;
  const desired=this.bearing(point);
  const yaw=clamp(desired.yaw,-rad(c.yawLimit),rad(c.yawLimit));
  const pitch=clamp(desired.pitch,rad(c.minDown),rad(c.maxDown));
  const yawDelta=yaw-m.turret.rotation.y,pitchDelta=pitch-m.pitch.rotation.x;
  const scale=Math.min(1,limit/(Math.hypot(yawDelta,pitchDelta)||1));
  m.turret.rotation.y+=yawDelta*scale;m.pitch.rotation.x+=pitchDelta*scale;
 }
 fire(){
  const c=this.config,m=this.model,o=this.options;
  if(this.rounds.length>=c.projectileLimit)return;
  m.muzzle.updateWorldMatrix(true,false);
  const barrel=(this.shots%6)*Math.PI/3+m.rotor.rotation.z;
  const position=m.muzzle.localToWorld(new THREE.Vector3(.235*Math.cos(barrel),.235*Math.sin(barrel),0));
  const axis=forward.clone().transformDirection(m.muzzle.matrixWorld);
  const right=new THREE.Vector3().crossVectors(up,axis).normalize();
  const rise=new THREE.Vector3().crossVectors(axis,right);
  const angle=Math.random()*Math.PI*2,spread=Math.sqrt(Math.random())*Math.tan(rad(c.spreadDegrees));
  const direction=axis.addScaledVector(right,Math.cos(angle)*spread).addScaledVector(rise,Math.sin(angle)*spread).normalize();
  const pivot=m.pitch.getWorldPosition(new THREE.Vector3());
  if(o.blocked(pivot,position)||o.blocked(position,position.clone().addScaledVector(direction,8)))return;
  const number=++this.shots;
  this.rounds.push({position,direction,owner:o.owner,radius:c.bulletRadius,life:c.bulletLifetime,
   tracer:number%c.tracerEvery===1});
  m.flash.visible=true;m.flash.rotation.z=number*.73;
  if(number%c.tracerEvery===1)o.sound('shot',.09);
 }
 update(dt,targets,enabled,preferred){
  const c=this.config,m=this.model;
  m.flash.visible=false;
  if(!enabled)this.stop();
  if(enabled&&this.phase==='idle'){
   this.target=this.select(targets,preferred);
   if(this.target){this.phase='sweep';this.elapsed=0;}
  }
  const center=this.target?.alive?this.target.shapes[0]?.center:null,target=center?aimTarget.copy(center):null;
  // Once the lock flash ends the drone commits: the burst is fired at the point where the target was locked, not at wherever it moves next.
  if(this.phase==='fire'&&this.lockedPoint)this.aim(this.lockedPoint,dt);else if(target)this.aim(target,dt);
  if(this.phase!=='idle'){
   this.elapsed+=dt;
   if(this.phase==='sweep'){
    if(target&&this.inCone(target,1)){this.phase='lock';this.elapsed=0;this.options.sound('spin',c.lockSeconds);}
    else if(!target||this.elapsed>=c.sweepTimeout){this.phase='cooldown';this.elapsed=0;}
   }else if(this.phase==='lock'){
    // The cone keeps correcting during the flash; a target that breaks well clear of it sends the cone back to hunting.
    if(!target){this.phase='cooldown';this.elapsed=0;}
    else if(!this.inCone(target,3)){this.phase='sweep';this.elapsed=0;}
    else if(this.elapsed>=c.lockSeconds){this.phase='fire';this.elapsed=0;this.roundAccumulator=0;this.lockedPoint=(this.lockedPoint||new THREE.Vector3()).copy(target);}
   }else if(this.phase==='fire'){
    this.roundAccumulator+=Math.min(dt,Math.max(0,c.fire-this.elapsed+dt))*c.roundsPerSecond;
    while(this.roundAccumulator>=1-1e-8){this.roundAccumulator-=1;this.fire();}
    if(this.elapsed>=c.fire){
     this.phase='cooldown';this.elapsed=0;
     this.options.heat(m.muzzle.getWorldPosition(coneOrigin));
    }
   }else if(this.phase==='cooldown'&&this.elapsed>=c.cooldown)this.stop();
  }
  this.showCone(target);
  this.spin=this.phase==='fire'?1:this.phase==='lock'?clamp(this.elapsed/c.lockSeconds,0,1):
   this.phase==='cooldown'?Math.max(0,1-this.elapsed/c.cooldown):0;
  m.rotor.rotation.z+=dt*42*this.spin;
  this.advance(dt);
 }
 advance(dt){
  if(!(dt>0))return;
  const c=this.config,o=this.options;
  let count=0;
  for(let i=this.rounds.length-1;i>=0;i--){
   const round=this.rounds[i],from=round.position,end=from.clone().addScaledVector(round.direction,c.speed*dt);
   const transit=o.redirect(round,from,end);
   round.life-=dt;
   if(transit){
    from.copy(transit.position);round.direction.copy(transit.direction);this.redirects++;
   }else{
    const hit=o.trace(from,end,o.owner,c.bulletRadius);
    if(hit){this.hits++;o.onHit(hit,c.damage);round.life=0;}
    else from.copy(end);
   }
   if(round.life<=0){this.rounds.splice(i,1);continue;}
   this.dummy.position.copy(from);
   this.dummy.quaternion.setFromUnitVectors(forward,round.direction);
   const size=c.bulletVisualScale;
   this.dummy.scale.set(size,size,(round.tracer?1.35:.17)*size);
   this.dummy.updateMatrix();this.tracers.setMatrixAt(count++,this.dummy.matrix);
  }
  this.tracers.count=count;
  if(count)this.tracers.instanceMatrix.needsUpdate=true;
 }
}
