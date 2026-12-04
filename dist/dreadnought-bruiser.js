import * as THREE from './vendor/three.module.js';
import {SpiderBruiser} from './spider-bruiser.js?v=510';
// A Bruiser carried in a Dreadnought's hangar. It is shaped like the combat drones the hangar used to deploy (spawn(from), body,
// combatUnit, ingress ...), so the ship's launch sequence is unchanged: the bay opens and a Bruiser is dropped out of it. It falls under
// gravity (carrying the ship's velocity), lands, recovers for a moment, then walks at the nearest target and opens fire like any Bruiser.
export const BRUISER_DROP=Object.freeze({gravity:24,landingPause:1,approachDistance:20,moveSpeed:6,maxFall:60});
export class DreadnoughtBruiser {
 constructor(scene,damage,options,{id,energyEffects}){
  this.label='Bruiser';this.falling=false;this.velocity=new THREE.Vector3();this.ground=()=>.1;this.stub={velocity:{set:(x,y,z)=>this.velocity.set(x,y,z)}};
  const self=this;
  this.b=new SpiderBruiser(scene,damage,{...options.bruiser,id,getTargets:options.getTargets,energyEffects,moveSpeed:BRUISER_DROP.moveSpeed,initialCooldown:2,
   objective:()=>self.objective()});
 }
 // Walk to a firing position short of the nearest living target.
 objective(){
  const at=this.b.root.position,targets=(this.b.getTargets?.(at)||[]).filter(u=>u.alive&&u.shapes?.length);let best=null,bestD=Infinity;
  for(const u of targets){const c=u.shapes[0].center,d=Math.hypot(c.x-at.x,c.z-at.z);if(d<bestD){best=c;bestD=d;}}
  if(!best)return new THREE.Vector3(at.x,.1,at.z);
  const k=Math.max(0,bestD-BRUISER_DROP.approachDistance)/(bestD||1);
  return new THREE.Vector3(at.x+(best.x-at.x)*k,.1,at.z+(best.z-at.z)*k);
 }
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
  b.update(dt,time);
 }
 syncWrecks(){this.b.syncWrecks();}
 destroy(){this.b.destroy();}
 reset(){this.b.reset();this.falling=false;this.landed=false;this.velocity.set(0,0,0);}
 diagnostics(){return{falling:this.falling,landed:!!this.landed,y:+this.b.root.position.y.toFixed(2),alive:!!this.b.combatUnit?.alive};}
}
