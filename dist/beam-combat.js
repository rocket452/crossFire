import {shieldBeamIntersection} from './hero-defense.js?v=hero-5';
import {traceImpact} from './combat-collision.js?v=robot-experiments-108';
// The lance can push loose debris along its path without stopping on it.
export class BeamCombat {
 constructor({instantKinds=[],physics,units,onSection=()=>{},onImpact=()=>{},onDebris=()=>{},getBarriers=()=>[],getTerrainHit=()=>null,getHeroTargets=()=>[],onHeroHit=()=>{}}){Object.assign(this,{instantKinds,physics,units,onSection,onImpact,onDebris,getBarriers,getTerrainHit,getHeroTargets,onHeroHit});this.range=140;this.radius=1.05;this.reset();}
 reset(){this.shieldHits=0;this.blockedDamage=0;this.ticks=0;this.buildingHits=0;this.debrisHits=0;this.unitDamage=0;this.unitKills=0;this.lastHit=null;this.lastEnd=null;}
 update(from,direction,damageSeconds=0,protectedUnit=null){
  const far={x:from.x+direction.x*this.range,y:from.y+direction.y*this.range,z:from.z+direction.z*this.range};
  let collision=traceImpact(from,far,{sections:this.physics.chunks.filter(c=>c.state==='intact'),targets:this.units.units.filter(u=>u.alive&&u.kind!=='robot'&&u.id!==protectedUnit).concat(this.getHeroTargets()),radius:this.radius});
  const terrain=this.getTerrainHit(from,far,this.radius);if(terrain&&(!collision||terrain.t<collision.t))collision=terrain;
  for(const barrier of this.getBarriers()){const fraction=barrier.trace?.(from,far,this.radius),hit=barrier.trace?(fraction===null?null:{t:fraction,point:{x:from.x+(far.x-from.x)*fraction,y:from.y+(far.y-from.y)*fraction,z:from.z+(far.z-from.z)*fraction}}):shieldBeamIntersection(from,far,barrier,this.radius);if(hit&&(!collision||hit.t<collision.t))collision={kind:'shield',barrier,...hit};}
  const end=collision?.point||far;this.lastEnd={...end};this.lastHit=collision?.section?.building||collision?.unit?.id||collision?.kind||null;
  if(damageSeconds>0)this.debrisHits+=this.physics.sweepBeamDebris(from,end,direction,this.radius,damageSeconds,this.onDebris);
  if(damageSeconds>0&&collision){
   this.ticks++;
   if(collision.kind==='shield'){const power=300*damageSeconds;this.shieldHits++;this.blockedDamage+=power;collision.barrier.onHit?.(end,power);this.onImpact(end,collision,[]);return{end,collision};}
   if(collision.unit?.kind==='hero')this.onHeroHit(collision.unit,end,300*damageSeconds);
   this.physics.impact(end,35,3.4,collision.section||null,{beam:true,source:'siege-walker'});
   if(collision.section){this.buildingHits++;this.onSection(collision.section);}
   const damage=this.units.blast(end,{direct:collision.unit||null,power:300*damageSeconds,radius:3.8,exclude:protectedUnit,filter:u=>u.kind!=='robot'});
   // Mission 1: the Walker's beam destroys allied tanks and helicopters outright.
   for(const d of damage){if(this.instantKinds.includes(d.unit.kind)&&d.unit.alive){const extra=this.units.hurt(d.unit,d.unit.health,end);d.damage+=extra;d.disabled=true;}this.unitDamage+=d.damage;if(d.disabled)this.unitKills++;}
   this.onImpact(end,collision,damage);
  }
  return{end,collision};
 }
 diagnostics(){return{shieldHits:this.shieldHits,blockedDamage:Math.round(this.blockedDamage),ticks:this.ticks,buildingHits:this.buildingHits,debrisHits:this.debrisHits,unitDamage:Math.round(this.unitDamage),unitKills:this.unitKills,lastHit:this.lastHit,end:this.lastEnd,range:this.range,radius:this.radius};}
}
