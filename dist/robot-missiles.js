import {buildCyberMissileModel} from './cyber-missile-model.js?v=neon-missiles-318';
import {projectileSilhouette} from './projectile-silhouette.js?v=charged-shuriken-130';
import * as THREE from './vendor/three.module.js';
import {sfx} from './sfx.js?v=sfx-pyro-finale-1';
import {segmentBoxFraction} from './combat-collision.js?v=robot-experiments-108';

import {terrainHeight} from './runner-motion.js?v=424';

export const WALKER_SALVO_SIZE=12;
export const WALKER_MISSILE_BLAST_RADIUS=7.6;
export const WALKER_MISSILE_UNIT_BLAST_RADIUS=WALKER_MISSILE_BLAST_RADIUS+3.6;
const MISSILE_SPEED=27.2;
const GUIDANCE_REFERENCE_SPEED=17;
// Missiles are 30% less agile than the original tuning: steering gain is scaled by 0.7 (so the turn radius is about 43% wider).
const STEERING_SCALE=.7;
const FINAL_APPROACH_HEIGHT=3;
const MIN_DIVE_SLOPE=Math.tan(THREE.MathUtils.degToRad(10));
const MAX_ACTIVE_MISSILES=2*WALKER_SALVO_SIZE;

// Bounded, swept-collision missiles. An intercepted warhead has no damaging blast.
export class RobotMissiles {
 constructor(scene,model,{redirect=()=>null,getMuzzles,getTargets,isRobotAlive,traceWorld,onImpact,onBurst=()=>{},onTrail=()=>{},onLaunch=()=>{},onSalvo=()=>{},autoFire=true,canLaunch=()=>true,cyberpunk=false}){
  Object.assign(this,{redirect,scene,getMuzzles,getTargets,isRobotAlive,traceWorld,onImpact,onBurst,onTrail,onLaunch,onSalvo,autoFire,canLaunch});
  this.template=cyberpunk?buildCyberMissileModel():model.scene;
  this.forward=new THREE.Vector3(0,0,1);
  this.flameGeometry=new THREE.ConeGeometry(.24,cyberpunk?2.6:1.3,6);
  this.flameGeometry.rotateX(-Math.PI/2);
  if(cyberpunk)this.flameGeometry.translate(0,0,-1.3);
  const exhaust=new THREE.Color(cyberpunk?'#30dcff':'#ffaf39');
  if(cyberpunk)exhaust.multiplyScalar(2.5);
  this.flameMaterial=new THREE.MeshBasicMaterial({color:exhaust,toneMapped:false});
  this.flameOffset=cyberpunk?-.84:-1.35;
  this.tipOffset=new THREE.Box3().setFromObject(this.template).max.z;
  this.tipGeometry=new THREE.SphereGeometry(.13,8,6);
  this.tipMaterial=new THREE.MeshBasicMaterial({color:new THREE.Color('#ff4d65').multiplyScalar(3),toneMapped:false});
  this.tipHaloMaterial=new THREE.MeshBasicMaterial({
   color:'#ff234e',toneMapped:false,transparent:true,opacity:.23,
   blending:THREE.AdditiveBlending,depthWrite:false
  });
  this.reset();
 }
 reset(){for(const m of this.missiles||[])this.scene.remove(m.mesh);this.missiles=[];this.clock=0;this.cooldown=5.2;this.pending=0;this.launchClock=0;this.launched=0;this.salvos=0;this.intercepted=0;this.impacts=0;this.expired=0;this.byHero={violet:0,volt:0,solara:0,other:0};this.sequence=0;this.targetIndex=0;}
 beginSalvo(){if(!this.canLaunch()||!this.isRobotAlive()||this.pending||this.missiles.filter(m=>m.alive).length+WALKER_SALVO_SIZE>MAX_ACTIVE_MISSILES||!this.getTargets().length)return false;this.pending=WALKER_SALVO_SIZE;this.launchClock=0;this.salvos++;this.onSalvo();return true;}
 launch(){
  if(!this.canLaunch())return;
  const targets=this.getTargets().filter(u=>u.alive&&u.shapes?.length);if(!targets.length)return;
  const index=this.targetIndex++,target=targets[index%targets.length],muzzles=this.getMuzzles(),rail=(WALKER_SALVO_SIZE-this.pending)%muzzles.length,muzzle=muzzles[rail];if(!muzzle)return;
  sfx.play('missileLaunch',{at:muzzle.position,volume:.9});const mesh=this.template.clone(true);const parts=[];mesh.traverse(o=>{if(o.isMesh)parts.push(o);});for(const part of parts)projectileSilhouette(part,'#ffad54');mesh.position.copy(muzzle.position);const flame=new THREE.Mesh(this.flameGeometry,this.flameMaterial);flame.position.z=this.flameOffset;mesh.add(flame);
  if(Number.isFinite(this.tipOffset)){
   const tip=new THREE.Mesh(this.tipGeometry,this.tipMaterial);
   tip.name='Glowing missile tip';
   tip.position.z=this.tipOffset;
   const halo=new THREE.Mesh(this.tipGeometry,this.tipHaloMaterial);
   halo.scale.setScalar(1.9);
   tip.add(halo);
   mesh.add(tip);
  }
  this.scene.add(mesh);
  const m={id:'siege-missile-'+(++this.sequence),alive:true,health:18,age:0,life:22,speed:MISSILE_SPEED,radius:.36,position:mesh.position,previous:mesh.position.clone(),direction:muzzle.direction.clone().normalize(),velocity:new THREE.Vector3(),origin:mesh.position.clone(),target,targetPoint:new THREE.Vector3().copy(target.shapes[0].center),mesh,flame,trail:0,claim:null,claimUntil:0};
  mesh.quaternion.setFromUnitVectors(this.forward,m.direction);
  this.missiles.push(m);this.launched++;this.onLaunch(m.position);return m;
 }
 hurt(m,damage,hero='other'){
  if(!m?.alive||!(damage>0))return 0;const dealt=Math.min(m.health,damage);m.health-=dealt;
  if(m.health<=0){m.alive=false;this.intercepted++;this.byHero[hero]=(this.byHero[hero]||0)+1;this.onBurst(m.position,hero);this.scene.remove(m.mesh);}
  return dealt;
 }
 claim(m,hero,seconds=1.1){if(m?.alive){m.claim=hero;m.claimUntil=this.clock+seconds;}}
 trace(from,to,radius=0){
  let best=null;for(const m of this.missiles){if(!m.alive)continue;const half={x:m.radius,y:m.radius,z:m.radius};const t=segmentBoxFraction(from,to,m.position,half,undefined,radius,m.previous);if(t!==null&&(!best||t<best.t))best={kind:'missile',missile:m,t,point:{x:from.x+(to.x-from.x)*t,y:from.y+(to.y-from.y)*t,z:from.z+(to.z-from.z)*t}};}
  return best;
 }
 selectThreat(from,hero,canSee=()=>true){
  const candidates=this.missiles.filter(m=>m.alive&&from.distanceToSquared(m.position)<110*110&&canSee(m));
  candidates.sort((a,b)=>{const score=m=>(m.claim&&m.claim!==hero&&m.claimUntil>this.clock?30:0)+m.position.distanceTo(m.targetPoint)/m.speed+from.distanceTo(m.position)*.035;return score(a)-score(b);});return candidates[0]||null;
 }
 update(dt,time){
  this.clock+=dt;
  if(this.isRobotAlive()){
   if(this.autoFire)this.cooldown-=dt;if(this.autoFire&&this.cooldown<=0){if(this.beginSalvo())this.cooldown=19;else this.cooldown=.5;}
   this.launchClock-=dt;while(this.pending&&this.canLaunch()&&this.launchClock<=0){this.launch();this.pending--;this.launchClock+=.43;}
  }else this.pending=0;
  for(const m of this.missiles){
   if(!m.alive)continue;m.previous.copy(m.position);m.age+=dt;m.life-=dt;
   if(!m.lockLost&&m.target.alive&&m.target.shapes[0])m.targetPoint.copy(m.target.shapes[0].center);
   // Clear the shoulder and climb above most roofs before steering down at a target.
   // Keep the climb length and turn radius stable as projectile speed changes.
   const guidanceScale=m.speed/GUIDANCE_REFERENCE_SPEED,travelAge=m.age*guidanceScale;
   const goal=travelAge<2.25?m.origin.clone().lerp(m.targetPoint,.35).setY(Math.max(32,m.origin.y+12)):m.targetPoint;
   // Commit the final metres of a low attack to its dive. Homing on a
   // moving target's centre can otherwise flatten the path above the street.
   if(!m.finalDive&&!m.lockLost&&travelAge>=2.25&&m.direction.y<0
      &&m.position.y-terrainHeight(m.position.x,m.position.z)<=FINAL_APPROACH_HEIGHT
      &&m.targetPoint.y-terrainHeight(m.targetPoint.x,m.targetPoint.z)<=FINAL_APPROACH_HEIGHT){
    m.finalDive=true;
    m.direction.y=Math.min(m.direction.y,-MIN_DIVE_SLOPE*Math.hypot(m.direction.x,m.direction.z));
    m.direction.normalize();
   }
   if(!m.finalDive){
    const desired=goal.clone().sub(m.position).normalize();
    m.direction.lerp(desired,1-Math.exp(-(travelAge<.5?1.4:2.4)*STEERING_SCALE*dt*guidanceScale)).normalize();
   }
   m.velocity.copy(m.direction).multiplyScalar(m.speed);
   const end=m.position.clone().addScaledVector(m.velocity,dt),transit=this.redirect(m,m.position,end);if(transit){m.position.copy(transit.position);m.previous.copy(m.position);m.direction.copy(transit.direction);m.velocity.copy(m.direction).multiplyScalar(m.speed);m.lockLost=true;m.finalDive=false;m.age=Math.max(3,m.age);m.targetPoint.copy(m.position).addScaledVector(m.direction,150);m.mesh.quaternion.setFromUnitVectors(this.forward,m.direction);continue;}const hit=this.traceWorld(m.position,end,m.radius);
   if(hit){m.position.set(hit.point.x,hit.point.y,hit.point.z);m.alive=false;this.impacts++;this.scene.remove(m.mesh);this.onImpact(m.position,hit,m.id);continue;}
   m.position.copy(end);m.mesh.quaternion.setFromUnitVectors(this.forward,m.direction);m.flame.scale.setScalar(.8+Math.sin(time*27+m.age*3)*.2);
   m.trail-=dt;if(m.trail<=0){this.onTrail(m.position,m.direction);m.trail=.09;}
   if(m.life<=0){m.alive=false;this.expired++;this.scene.remove(m.mesh);this.onBurst(m.position,'expired');}
  }
  this.missiles=this.missiles.filter(m=>m.alive);
 }
 diagnostics(){return{salvos:this.salvos,launched:this.launched,pending:this.pending,active:this.missiles.filter(m=>m.alive).length,intercepted:this.intercepted,impacts:this.impacts,expired:this.expired,byHero:{...this.byHero},cooldown:this.cooldown,missiles:this.missiles.filter(m=>m.alive).map(m=>({id:m.id,position:m.position.toArray(),health:m.health,speed:m.speed,age:m.age,lockLost:!!m.lockLost,target:m.target.id,claim:m.claim}))};}
}
