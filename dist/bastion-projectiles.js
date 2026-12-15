import {sfx} from './sfx.js?v=r346x';
import {frontBarrierHit} from './hero-defense.js?v=390';
import {projectileIntercept} from './projectile-intercept.js?v=bastion-tracks-lead-145';
import {markVisibleProjectile} from './projectile-silhouette.js?v=charged-shuriken-130';
import {RaiderEnergyEffects} from './raider-energy-effects.js?v=r340x';
import * as THREE from './vendor/three.module.js';
import {pointSegment,segmentDistance,vector} from './bastion-geometry.js?v=bastion-122';
const plasmaCore=new THREE.Color('#ff3844').multiplyScalar(1.75);
const plasmaHalo=new THREE.Color('#f71932').multiplyScalar(1.6);
export class BastionProjectiles {
 constructor(boss){this.boss=boss;this.config=boss.config;this.cyberpunk=this.config.appearance==='cyberpunk';this.energyEffects=new RaiderEnergyEffects(boss.scene,this.cyberpunk?{intensity:1.8}:undefined);this.orbs=[];this.sequence=0;this.plan=[];this.emitted=0;this.clearedSafe=0;this.deflected=0;this.splits=0;this.curves=0;this.dummy=new THREE.Object3D();const geometry=new THREE.IcosahedronGeometry(1,1);this.mesh=new THREE.InstancedMesh(geometry,new THREE.MeshBasicMaterial({color:'#ffffff'}),this.config.barrage.maxProjectiles);this.halo=new THREE.InstancedMesh(geometry,new THREE.MeshBasicMaterial({color:'#ffffff',transparent:true,opacity:.15,depthWrite:false,blending:THREE.AdditiveBlending}),this.config.barrage.maxProjectiles);this.mesh.material=markVisibleProjectile(this.mesh.material);this.mesh.renderOrder=90;this.outline=new THREE.InstancedMesh(geometry,markVisibleProjectile(new THREE.MeshBasicMaterial({color:this.cyberpunk?'#18234d':this.config.gatling.outlineColor,side:THREE.BackSide,toneMapped:false,fog:false})),this.config.barrage.maxProjectiles);this.outline.name='Gatling plasma contrast outline';this.outline.renderOrder=91;this.outline.frustumCulled=false;this.outline.instanceMatrix.setUsage(THREE.DynamicDrawUsage);this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);this.halo.instanceMatrix.setUsage(THREE.DynamicDrawUsage);this.mesh.frustumCulled=this.halo.frustumCulled=false;this.debugMesh=new THREE.InstancedMesh(geometry,new THREE.MeshBasicMaterial({color:boss.config.debug.hitboxColor,wireframe:true,transparent:true,opacity:.6,depthTest:false}),this.config.barrage.maxProjectiles);this.debugMesh.frustumCulled=false;this.debugMesh.visible=false;boss.scene.add(this.mesh,this.outline,this.halo,this.debugMesh);this.mesh.count=this.outline.count=this.halo.count=this.debugMesh.count=0;this.reset();}
 reset(){this.energyEffects.reset();this.targetPrevious=null;this.targetVelocity=new THREE.Vector3();this.offAimShots=0;this.directShots=this.leadShots=0;this.orbs=[];this.plan=[];this.barragePlanned=0;this.emitted=this.clearedSafe=this.deflected=this.splits=this.curves=0;this.mesh.count=this.outline.count=this.halo.count=this.debugMesh.count=0;}
 beginBarrage(){
  const b=this.boss,s=b.state,c=this.config,g=c.gatling,gatling=s.patterns.includes('gatling'),windup=gatling?s.barrageWindup:0,fireDuration=Math.max(0,s.barrageDuration-windup);
  const gun=gatling?[g.gunModule,g.secondGunModule].find(i=>!s.launchers[i].destroyed):undefined;
  this.plan=[];
  if(gatling&&gun===undefined){this.barragePlanned=0;return;}
  const counts=gatling?(g.countByCycle??c.barrage.countByCycle):c.barrage.countByCycle;
  const base=counts[Math.min(s.cycle-1,counts.length-1)];
  const extra=s.markedRoute?Math.round(c.routes.extraShots*s.launchers.filter(l=>!l.destroyed).length/s.launchers.length):0;
  const mode=()=>s.random()<g.leadChance?'lead':'direct',phase=s.random()*Math.PI*2;
  for(let i=0;i<base;i++){
   const launcher=gun??i%s.launchers.length;
   if(s.launchers[launcher].destroyed)continue;
   this.plan.push({at:windup+i/base*fireDuration,index:i,launcher,pattern:s.patterns[i%s.patterns.length],aimMode:mode(),phase});
  }
  for(let i=0;i<extra;i++){
   this.plan.push({at:windup+(i+.5)/extra*fireDuration,index:i,launcher:gun??s.launchers.findIndex(l=>!l.destroyed),
    pattern:gatling?'gatling':'pressure',aimMode:mode(),phase});
  }
  this.plan.sort((a,b)=>a.at-b.at);
  this.barragePlanned=this.plan.length;
 }
 safe(a,b){const paths=this.boss.safePaths().safe.map(p=>this.boss.model.world(p)),radius=this.config.barrage.safeRadius+this.config.projectiles.radius;return paths.slice(1).some((q,i)=>segmentDistance(a,b,paths[i],q)<radius);}
 spawn(position,target,kind='gatling',speed=this.config.gatling.speed,extra={}){if(this.orbs.length>=this.config.barrage.maxProjectiles)return null;const direction=target.clone().sub(position).normalize(),orb={id:++this.sequence,position:position.clone(),previous:position.clone(),velocity:direction.clone().multiplyScalar(speed),direction,anchor:target.clone(),age:0,kind,grazed:false,split:false,warning:-1,turned:0,life:this.config.projectiles.life,...extra};if(this.safe(position,position)&&!orb.friendly){this.clearedSafe++;return null;}this.orbs.push(orb);return orb;}
 shotTarget(slot,origin=null){const b=this.boss,g=this.config.gatling,normal=b.player?.motion?.normal||{x:0,y:1,z:0},point=vector(b.player?.position||b.root.position).addScaledVector(vector(normal),this.config.projectiles.collisionHeight);if(slot?.aimMode==='lead'){origin??=b.model.art.muzzle(slot.index??b.model.art.shots);const predicted=projectileIntercept(origin,point,this.targetVelocity||new THREE.Vector3(),g.speed*this.config.projectiles.speedScale,Math.min(g.leadSeconds,this.config.projectiles.life));point.add(predicted.point.sub(point).clampLength(0,g.maxLeadDistance));}return point;}

 fire(slot){const b=this.boss,c=this.config,s=b.state,i=slot.index,angle=slot.phase+i*c.spiral.angleStep,origin=b.model.launcherPoint(slot.launcher);let local,extra={};if(slot.pattern==='gatling'){const g=c.gatling;for(const module of[g.gunModule,g.secondGunModule]){if(s.launchers[module].destroyed)continue;const origin=b.model.art.muzzle(i,module),target=this.shotTarget(slot,origin),desired=target.clone().sub(origin).normalize(),forward=b.model.art.gunDirection(module);const aligned=forward.dot(desired)>=Math.cos(g.alignment);if(!aligned)this.offAimShots++;const direction=(aligned?desired:forward).clone(),spread=g.spread*(slot.aimMode==='lead'?g.leadSpreadScale:1),right=new THREE.Vector3().crossVectors(direction,Math.abs(direction.y)>.98?new THREE.Vector3(1,0,0):new THREE.Vector3(0,1,0)).normalize(),up=new THREE.Vector3().crossVectors(right,direction).normalize();direction.addScaledVector(right,(s.random()-.5)*spread*2).addScaledVector(up,(s.random()-.5)*spread*2).normalize();const orb=this.spawn(origin,origin.clone().add(direction),'gatling',g.speed,{aimMode:slot.aimMode});this.emitted++;if(slot.aimMode==='lead')this.leadShots++;else this.directShots++;b.model.art.shot(i,module);if(orb)b.effects?.impact(origin,this.cyberpunk?'#a5f3ff':'#ffb565',.2);}return;}if(slot.pattern==='spiral'){const a=angle+(i%c.spiral.arms)*Math.PI*2/c.spiral.arms;local=[Math.sin(a)*c.spiral.ringRadius,(i%c.spiral.levels)*c.spiral.levelSpacing+1,Math.cos(a)*c.spiral.ringRadius];}
  if(slot.pattern==='lattice'){const a=slot.phase,x=(i%c.lattice.columns-(c.lattice.columns-1)/2)*c.lattice.spacing;local=[Math.sin(a)*c.lattice.radius+Math.cos(a)*x,1+(Math.floor(i/c.lattice.columns)%c.lattice.rows)*c.lattice.heightStep,Math.cos(a)*c.lattice.radius-Math.sin(a)*x];}
  if(slot.pattern==='mines'){local=[Math.sin(angle)*c.mines.placementRadius,1+(i%c.mines.levels)*c.mines.heightStep,Math.cos(angle)*c.mines.placementRadius];}
  if(slot.pattern==='curve'){const p=b.root.worldToLocal(vector(b.player.position));local=[p.x+Math.cos(angle)*c.curve.initialOffset,p.y+c.projectiles.collisionHeight,p.z+Math.sin(angle)*c.curve.initialOffset];extra.canCurve=s.cycle>=c.escalation.combineFromCycle;}
  if(slot.pattern==='pressure'){const left=s.markedRoute.includes('left')?-1:1,front=s.markedRoute.includes('front')?1:-1;local=[left*3.8,c.routes.pressureHeights[i%c.routes.pressureHeights.length],front*4.6];}
  if(this.spawn(origin,b.model.world(local),slot.pattern,c.projectiles.speed,extra))sfx.play('bastionVolley',{at:origin,rate:slot.pattern==='mines'?.68:1});this.emitted++;b.effects?.impact(origin,'#ffbc66',.35);
 }
 remove(orb){const i=this.orbs.indexOf(orb);if(i>=0)this.orbs.splice(i,1);}
 deflect(orb,target){if(orb.friendly||orb.kind==='gatling')return;orb.friendly=true;orb.kind='deflected';orb.velocity.copy(target).sub(orb.position).normalize().multiplyScalar(this.config.deflect.speed);orb.age=0;this.deflected++;this.boss.effects?.impact(orb.position,'#8affee');}
 split(orb,kind,count,speed,angle){this.remove(orb);for(let i=0;i<count;i++){const a=(i-(count-1)/2)*angle,dir=orb.direction.clone().applyAxisAngle(new THREE.Vector3(0,1,0),a);dir.y+=(i%2?1:-1)*.16;this.spawn(orb.position,orb.position.clone().add(dir),kind,speed);}this.splits++;}
 update(dt,time,player){const b=this.boss,c=this.config;if(b.dead)return;if(dt>0){const current=vector(player.position);const travel=this.targetPrevious?current.clone().sub(this.targetPrevious):null,velocity=player.motion?.velocity,valid=velocity&&['x','y','z'].every(k=>Number.isFinite(velocity[k]));if(travel&&travel.length()>Math.max(8,c.gatling.maxTrackedSpeed*dt))this.targetVelocity.set(0,0,0);else if(valid)this.targetVelocity.copy(velocity).multiplyScalar(1/(b.worldSpeedScale||1)).clampLength(0,c.gatling.maxTrackedSpeed);else if(travel)this.targetVelocity.lerp(travel.divideScalar(dt).clampLength(0,c.gatling.maxTrackedSpeed),1-Math.exp(-c.gatling.velocityResponse*dt));this.targetPrevious=current;}if(b.model.art)b.model.art.aimPoint=this.shotTarget(this.plan[0]);while(this.plan.length&&b.coreOpen&&this.plan[0].at<=b.state.elapsed)this.fire(this.plan.shift());if(!b.state.exposed)this.plan=[];
  const target=vector(player.position).add(new THREE.Vector3(0,c.projectiles.collisionHeight,0));for(const orb of [...this.orbs]){if(!this.orbs.includes(orb))continue;orb.previous.copy(orb.position);orb.age+=dt;if(orb.age>orb.life){this.remove(orb);continue;}
   if(orb.friendly){const core=b.aimPoint();orb.velocity.copy(core).sub(orb.position).normalize().multiplyScalar(c.deflect.speed);orb.position.addScaledVector(orb.velocity,dt*c.projectiles.speedScale);if(pointSegment(core,orb.previous,orb.position).distance<c.deflect.coreHitRadius){b.applyHit({unit:b.combatUnit,part:b.aimWeakPoint(),point:core},c.deflect.damage,'deflect-'+orb.id);this.remove(orb);}continue;}
   if((orb.kind==='lattice'||orb.kind==='mines')&&orb.position.distanceTo(orb.anchor)<orb.velocity.length()*dt*c.projectiles.speedScale+.2){orb.position.copy(orb.anchor);orb.stationary=true;}
   if(!orb.stationary)orb.position.addScaledVector(orb.velocity,dt*c.projectiles.speedScale);
   const distance=orb.position.distanceTo(target);
   if(orb.kind==='lattice'&&orb.stationary&&distance<c.lattice.splitProximity&&target.clone().sub(orb.position).dot(orb.direction)>c.lattice.passDistance){b.effects?.impact(orb.position,'#dbb0ff');this.split(orb,'shard',c.lattice.splitCount,c.lattice.splitSpeed,c.lattice.splitAngle);continue;}
   if(orb.kind==='mines'&&orb.stationary&&orb.age>=c.mines.armingSeconds){if(orb.warning<0&&(distance<c.mines.triggerDistance||orb.age>=c.mines.fuse))orb.warning=c.mines.triggerWindup;if(orb.warning>=0){orb.warning-=dt;if(orb.warning<=0){if(distance<c.mines.blastRadius&&!this.safe(target,target))b.playerHit(orb.position,c.projectiles.damage);b.effects?.impact(orb.position,'#ffad50',2);this.split(orb,'mine-shard',c.mines.burstCount,c.mines.burstSpeed,Math.PI*2/c.mines.burstCount);continue;}}}
   if(orb.canCurve){if(orb.warning<0&&distance<c.curve.triggerDistance){orb.warning=c.curve.warningSeconds;orb.curveTarget=target.clone();this.curves++;}else if(orb.warning>=0){orb.warning=Math.max(0,orb.warning-dt);if(orb.warning===0&&orb.turned<c.curve.turnSeconds){const direction=orb.velocity.clone().normalize(),desired=orb.curveTarget.clone().sub(orb.position).normalize(),angle=direction.angleTo(desired),axis=new THREE.Vector3().crossVectors(direction,desired).normalize();if(axis.lengthSq()>.01)direction.applyAxisAngle(axis,Math.min(angle,c.curve.turnRate*dt));const speed=orb.velocity.length();orb.velocity.copy(direction).multiplyScalar(Math.min(c.curve.maxSpeed,speed+c.curve.acceleration*dt));orb.turned+=dt;}}}
   const hit=dt>0?b.traceProjectile?.(orb.previous,orb.position,c.projectiles.radius):null;if(hit){this.energyEffects.impact(hit.point,orb.velocity.clone().normalize(),c.projectiles.radius);if(hit.barrier)hit.barrier.onHit?.(hit.point,c.projectiles.damage);if(hit.unit?.kind==='hero')b.playerHit(hit.point,c.projectiles.damage);b.onProjectileImpact?.(hit);this.remove(orb);continue;}
   if(this.safe(orb.previous,orb.position)){this.clearedSafe++;this.remove(orb);}
  }this.energyEffects.update(dt,this.orbs.filter(o=>o.kind==='gatling').map(o=>{o.energyView??={mesh:{position:o.position},radius:c.projectiles.radius,dir:new THREE.Vector3()};o.energyView.dir.copy(o.velocity).normalize();return o.energyView;}));this.render(time);
 }
 checkPlayer(player,previous){
  if(player.phased)return;
  const c=this.config,b=this.boss,up=vector(player.motion.normal),p=vector(player.position).addScaledVector(up,c.projectiles.collisionHeight),old=vector(previous).addScaledVector(up,c.projectiles.collisionHeight);
  const movement=p.clone().sub(old);
  for(const orb of [...this.orbs]){
   if(orb.friendly)continue;
   const distance=segmentDistance(old,p,orb.previous,orb.position);
   if(distance<c.projectiles.hitRadius+c.projectiles.radius){
    // Check the same front-facing disk from the moving hero's frame of reference.
    const from=orb.previous.clone().add(movement);
    let block=null;
    for(const barrier of player.entity?.barriers?.()||[]){
     block=frontBarrierHit(from,orb.position,barrier,c.projectiles.radius);
     if(block)break;
    }
    const point=block?.point||orb.position;
    if(block)block.barrier.onHit?.(point,c.projectiles.damage);else b.playerHit(point,c.projectiles.damage);
    this.energyEffects.impact(point,orb.velocity.clone().normalize(),c.projectiles.radius);
    b.effects?.impact(point,this.cyberpunk?'#ff40a3':'#ff7954');
    this.remove(orb);
   }else if(b.coreOpen&&distance<c.projectiles.hitRadius+c.projectiles.radius+c.projectiles.grazeMargin){
    if(b.state.graze(orb))b.effects?.impact(orb.position,'#8cfff4',.25);
   }
  }
 }
 trace(a,b,radius=0){a=vector(a);b=vector(b);let best=null;for(const orb of this.orbs){if(orb.friendly||orb.kind==='gatling')continue;const h=pointSegment(orb.position,a,b);if(h.distance<this.config.projectiles.radius+radius&&(!best||h.t<best.t))best={orb,kind:'bastion-orb',t:h.t,point:a.clone().lerp(b,h.t)};}return best;}
 render(time){const c=this.config;let i=0,outlined=0;for(const orb of this.orbs){const color=new THREE.Color(orb.friendly?'#79ffdd':orb.warning>0?'#ff8390':orb.kind==='mines'?'#df1833':'#ff414b');this.dummy.position.copy(orb.position);this.dummy.scale.setScalar(c.projectiles.radius*(orb.kind==='mines'?1.35:1));this.dummy.quaternion.identity();if(orb.kind==='gatling'){this.dummy.quaternion.setFromUnitVectors(new THREE.Vector3(0,0,1),orb.velocity.clone().normalize());this.dummy.scale.z*=c.gatling.trailLength;}this.dummy.updateMatrix();this.mesh.setMatrixAt(i,this.dummy.matrix);this.debugMesh.setMatrixAt(i,this.dummy.matrix);this.mesh.setColorAt(i,this.cyberpunk&&orb.kind==='gatling'?plasmaCore:color);if(orb.kind==='gatling'){this.dummy.scale.multiplyScalar(c.gatling.outlineScale);this.dummy.updateMatrix();this.outline.setMatrixAt(outlined++,this.dummy.matrix);this.dummy.scale.multiplyScalar(1/c.gatling.outlineScale);}this.dummy.scale.multiplyScalar((orb.kind==='gatling'?c.gatling.haloScale:2.1)+Math.sin(time*16+orb.id)*(orb.kind==='gatling'?.08:.18));this.dummy.updateMatrix();this.halo.setMatrixAt(i,this.dummy.matrix);this.halo.setColorAt(i,this.cyberpunk&&orb.kind==='gatling'?plasmaHalo:color);i++;}this.outline.count=outlined;this.outline.instanceMatrix.needsUpdate=true;this.mesh.count=this.halo.count=this.debugMesh.count=i;this.debugMesh.instanceMatrix.needsUpdate=true;this.mesh.instanceMatrix.needsUpdate=this.halo.instanceMatrix.needsUpdate=true;if(i){this.mesh.instanceColor.needsUpdate=this.halo.instanceColor.needsUpdate=true;}}
 diagnostics(){return{directShots:this.directShots,leadShots:this.leadShots,offAimShots:this.offAimShots,energy:this.energyEffects.diagnostics(),active:this.orbs.length,planned:this.barragePlanned||0,pending:this.plan.length,emitted:this.emitted,safeDissolves:this.clearedSafe,deflected:this.deflected,splits:this.splits,curves:this.curves,kinds:Object.fromEntries([...new Set(this.orbs.map(o=>o.kind))].map(k=>[k,this.orbs.filter(o=>o.kind===k).length]))};}
}
