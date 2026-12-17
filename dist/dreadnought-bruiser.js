import * as THREE from './vendor/three.module.js';
import {SpiderBruiser} from './spider-bruiser.js?v=legion-1';
// A Bruiser carried in a Dreadnought's hangar. It is shaped like the combat drones the hangar used to deploy (spawn(from), body,
// combatUnit, ingress ...), so the ship's launch sequence is unchanged: the bay opens and a Bruiser is dropped out of it. It falls under
// gravity (carrying the ship's velocity), lands, recovers for a moment, then walks at the nearest target and opens fire like any Bruiser.
export const BRUISER_DROP=Object.freeze({gravity:24,landingPause:1,approachDistance:20,moveSpeed:6,maxFall:60,probe:6,detours:[0,.4,.8,1.2,1.7,2.3,2.9],detourSeconds:1.5});
export class DreadnoughtBruiser {
 get isBoss(){return true;}// bosses: a vampire lunge drains 2 s, then backflips off
 // Elites and bosses ignore tag fear (see enemy-fear.js).
 get resistsFear(){return true;}
 constructor(scene,damage,options,{id,energyEffects}){
  this.label='Bruiser';this.falling=false;this.velocity=new THREE.Vector3();this.ground=()=>.1;this.stub={velocity:{set:(x,y,z)=>this.velocity.set(x,y,z)}};
  const self=this;
  this.b=new SpiderBruiser(scene,damage,{...options.bruiser,id,getTargets:options.getTargets,onBunkerShieldHit:options.onBunkerShieldHit||options.bruiser?.onBunkerShieldHit,energyEffects,moveSpeed:BRUISER_DROP.moveSpeed,initialCooldown:2,
   objective:()=>self.objective()});
 }
 // Walk to a firing position short of the nearest living target. Rocks and towers in the way no longer pin it in place: when the straight
 // line is blocked it tries headings further and further to either side (keeping the side it chose for a moment, so it does not dither),
 // and it keeps whichever way is open as it works round the obstacle.
 objective(){
  const at=this.b.root.position,targets=(this.b.getTargets?.(at)||[]).filter(u=>u.alive&&u.shapes?.length);let best=null,bestD=Infinity;
  for(const u of targets){const c=u.shapes[0].center,d=Math.hypot(c.x-at.x,c.z-at.z);if(d<bestD){best=c;bestD=d;}}
  if(!best)return new THREE.Vector3(at.x,.1,at.z);
  if(bestD<=BRUISER_DROP.approachDistance)return new THREE.Vector3(at.x,.1,at.z);
  const base=Math.atan2(best.x-at.x,best.z-at.z),clear=this.b.isPathClear||(()=>true),step=BRUISER_DROP.probe,pick=a=>{const x=at.x+Math.sin(a)*step,z=at.z+Math.cos(a)*step;return clear(at,{x,y:at.y,z})?new THREE.Vector3(x,.1,z):null;};
  const now=this.b.age;
  if(this.detour&&now<this.detour.until&&pick(this.detour.angle))return this.far(at,this.detour.angle);
  this.detour=null;
  if(pick(base)){this.side=0;return this.far(at,base);}
  const first=Math.random()<.5?-1:1,order=this.side?[this.side,-this.side]:[first,-first];
  for(const sign of order)for(const d of BRUISER_DROP.detours.slice(1)){
   const a=base+sign*d;if(pick(a)){this.side=sign;this.detour={angle:a,until:now+BRUISER_DROP.detourSeconds};return this.far(at,a);}
  }
  this.side=0;
  return new THREE.Vector3(at.x,.1,at.z);
 }
 far(at,a){return new THREE.Vector3(at.x+Math.sin(a)*20,.1,at.z+Math.cos(a)*20);}
 get spawned(){return this.b.spawned;}
 get dead(){return this.b.dead;}
 get root(){return this.b.root;}
 get body(){return this.b.spawned&&!this.b.dead?this.stub:null;}
 get combatUnit(){return this.b.combatUnit;}
 spawn(from){
  if(this.b.spawned&&!this.b.dead)return false;
  if(this.b.spawned)this.reset();
  this.b.spawn();this.b.root.position.set(from.x,from.y,from.z);this.velocity.set(0,0,0);this.falling=true;this.b.age=0;return true;
 }
 update(dt,time){
  const b=this.b;
  if(this.falling&&!b.dead){
   this.velocity.y-=BRUISER_DROP.gravity*dt;const p=b.root.position;p.x+=this.velocity.x*dt;p.z+=this.velocity.z*dt;p.y+=Math.max(this.velocity.y,-BRUISER_DROP.maxFall)*dt;
   const floor=this.ground(p.x,p.z)+.1;b.age=0;
   if(p.y<=floor){p.y=floor;this.falling=false;this.landed=true;this.velocity.set(0,0,0);b.age=3-BRUISER_DROP.landingPause;}
  }
  else if(this.landed&&!b.dead&&b.root.position.y>this.ground(b.root.position.x,b.root.position.z)+.5){this.falling=true;this.velocity.set(0,0,0);} // walked off a ledge
  b.update(dt,time);
 }
 syncWrecks(){this.b.syncWrecks();}
 destroy(){this.b.destroy();}
 reset(){this.b.reset();this.falling=false;this.landed=false;this.velocity.set(0,0,0);}
 diagnostics(){return{falling:this.falling,landed:!!this.landed,y:+this.b.root.position.y.toFixed(2),alive:!!this.b.combatUnit?.alive};}
}
