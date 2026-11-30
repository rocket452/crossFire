import * as THREE from './vendor/three.module.js';
import {COMBAT_ARENA} from './combat-arena-config.js?v=mireguard-pairs-260';
const V=()=>new THREE.Vector3(),flat=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const approach=(value,target,step)=>value+THREE.MathUtils.clamp(target-value,-step,step);
// Pursuit only: weapons remain inactive until the ground landing finishes.
export class RoninFlight {
 constructor(actor){this.actor=actor;this.reset();}
 reset(){this.state=null;this.count=0;}
 target(){const a=this.actor,units=a.getTargets(a.root.position).filter(u=>u.alive&&u.shapes.length&&(u.kind!=='hero'||a.sensesHero(u)&&(a.hunter||a.visible(a.aimPoint(),u.shapes[0].center))));return units.find(u=>u.entity?.active)||units.find(u=>u===a.target)||units.sort((x,y)=>flat(a.root.position,x.shapes[0].center)-flat(a.root.position,y.shapes[0].center))[0]||null;}
 // Cruise height for the way to `goal`: buildings near that path, and near the stretch he would coast through if he
 // braked now (his momentum carries him), set how high he must fly.
 height(goal,velocity=null){const a=this.actor,c=a.config,p=a.root.position,paths=[[goal.x-p.x,goal.z-p.z]];let y=c.flightHeight;
  const v=velocity?Math.hypot(velocity.x,velocity.z):0;if(v>1){const reach=v*v/(2*c.flightAcceleration*c.flightBrake)+10;paths.push([velocity.x/v*reach,velocity.z/v*reach]);}
  for(const [dx,dz] of paths){const length=dx*dx+dz*dz;
   for(const b of a.getBuildings()){const t=length?THREE.MathUtils.clamp(((b.x-p.x)*dx+(b.z-p.z)*dz)/length,0,1):0;
    if(Math.hypot(b.x-p.x-t*dx,b.z-p.z-t*dz)<c.flightBuildingMargin)y=Math.max(y,b.floors*3+c.flightClearance);}}
  return y;
 }
 landing(target){const a=this.actor,c=a.config,b=(a.arena?.movementBounds||COMBAT_ARENA.movementBounds),base=Math.atan2(a.root.position.x-target.x,a.root.position.z-target.z),candidates=[];
  for(const radius of[c.flightLandingRadius,c.flightLandingRadius+12,c.flightLandingRadius-12])for(let i=0;i<16;i++){
   const angle=base+(i%2?-1:1)*Math.ceil(i/2)*Math.PI/8,p=new THREE.Vector3(THREE.MathUtils.clamp(target.x+Math.sin(angle)*radius,b.minX,b.maxX),.1,THREE.MathUtils.clamp(target.z+Math.cos(angle)*radius,b.minZ,b.maxZ));
   if(a.isPathClear(p,p)&&flat(p,target)<a.config.dashRange)candidates.push(p);
  }
  // With momentum he needs room to stop: prefer a clear spot about his braking distance away, ahead of him.
  const v=this.state?.velocity,speed=v?Math.hypot(v.x,v.z):0,stop=speed*speed/(2*c.flightAcceleration*c.flightBrake)+3,here=a.root.position;
  const cost=p=>Math.abs(flat(p,here)-stop)+(speed>3&&((p.x-here.x)*v.x+(p.z-here.z)*v.z)<0?40:0);
  return candidates.sort((p,q)=>cost(p)-cost(q))[0]||null;
 }
 // Thrust-limited flight with momentum. Each step steers a velocity toward a wanted velocity, no faster than
 // flightAcceleration (horizontal) and flightVerticalAcceleration (vertical) allow, so he builds speed slowly, swings
 // round in wide arcs when the hero changes side, overshoots a little and brakes ahead of where he wants to stop
 // (wanted speed falls off as sqrt(2 * braking * distance)). He climbs to building clearance before he sets off, glides
 // down onto a clear landing spot, faces his direction of travel at speed, and reports his acceleration so the
 // animation pitches and banks with it.
 update(dt){const a=this.actor,c=a.config;if(!a.spawned||a.dead)return false;const unit=this.target();
  if(!this.state){if(a.swordState||a.stunRemaining>0||!unit||flat(a.root.position,unit.shapes[0].center)<=c.flightStartRange)return false;
   a.cancelBurst();this.state={phase:'takeoff',age:0,speed:0,landing:null,target:unit.id,velocity:V(),vertical:0,forwardAccel:0,lateralAccel:0};this.count++;
  }
  const s=this.state,p=a.root.position;s.age+=dt;a.age+=dt;a.cooldown=Math.max(0,a.cooldown-dt);a.flinch=Math.max(0,a.flinch-dt);a.stunRemaining=Math.max(0,a.stunRemaining-dt);a.moving=false;
  let goal=unit?V().copy(unit.shapes[0].center):p.clone();if(unit){a.target=unit;a.lastSeen=goal.clone();s.target=unit.id;}
  // Stunned: the thrusters cut out of the steering loop and he hangs in place.
  if(a.stunRemaining>0){s.velocity.set(0,0,0);s.vertical=0;s.speed=0;s.forwardAccel=s.lateralAccel=0;a.mode='flight-stunned';a.model.animate(dt,a.age,a);a.sync();return true;}
  if(!unit&&s.phase!=='landing'){s.landing=this.landing(p);if(s.landing){s.phase='landing';s.age=0;}}
  if(s.phase==='landing'&&unit&&flat(p,goal)>c.flightStartRange){s.phase='cruise';s.landing=null;s.age=0;}
  if(s.phase==='cruise'&&flat(p,goal)<=c.flightStopRange){const landing=this.landing(goal);if(landing){s.phase='landing';s.landing=landing;s.age=0;}}
  const destination=s.landing||goal,distance=flat(p,destination),clear=this.height(destination,s.velocity);
  // Landing: a gliding descent toward the spot (straight down once over it), unless a building on the way needs height.
  let height=clear;if(s.phase==='landing')height=distance<1?.1:clear>c.flightHeight+.5?clear:Math.min(clear,.1+distance*c.flightGlide);
  // ---- vertical: thrust-limited climb and descent that ease into the wanted height.
  const dy=height-p.y,climb=Math.sign(dy)*Math.min(dy>0?c.flightRiseSpeed:c.flightDescendSpeed,Math.sqrt(2*c.flightVerticalAcceleration*c.flightBrake*Math.abs(dy)));
  const vyBefore=s.vertical;s.vertical+=THREE.MathUtils.clamp(climb-s.vertical,-c.flightVerticalAcceleration*dt,c.flightVerticalAcceleration*dt);p.y+=s.vertical*dt;
  // Settle on the wanted height once he is slow enough to stop within this step's thrust.
  if(Math.abs(height-p.y)<.03&&Math.abs(vyBefore)<=c.flightVerticalAcceleration*dt){p.y=height;s.vertical=0;}
  if(s.phase==='landing'&&p.y<.1){p.y=.1;s.vertical=0;}
  if(s.phase==='takeoff'&&s.age>=c.flightTakeoffTime&&p.y>=height-.2){s.phase='cruise';s.age=0;}
  // ---- horizontal: wanted velocity toward the destination, braking ahead of the stop; no travel until clear height.
  const before=s.velocity.clone(),high=p.y>=height-1.5||s.phase==='landing';const want=V();
  if(s.phase!=='takeoff'&&high&&distance>.05){const stopAt=s.phase==='cruise'?c.flightStopRange*.8:0,room=Math.max(0,distance-stopAt);
   want.set(destination.x-p.x,0,destination.z-p.z).normalize().multiplyScalar(Math.min(c.flightSpeed,Math.sqrt(2*c.flightAcceleration*c.flightBrake*room)+(s.phase==='cruise'?6:0)));}
  const change=want.clone().sub(s.velocity);change.clampLength(0,c.flightAcceleration*dt);s.velocity.add(change);s.velocity.y=0;
  if(s.phase==='landing'&&distance<.6&&before.length()<=c.flightAcceleration*dt){p.x=destination.x;p.z=destination.z;s.velocity.set(0,0,0);}
  else{const b=(a.arena?.movementBounds||COMBAT_ARENA.movementBounds);p.addScaledVector(s.velocity,dt);
   if(p.x<b.minX||p.x>b.maxX){p.x=THREE.MathUtils.clamp(p.x,b.minX,b.maxX);s.velocity.x=0;}if(p.z<b.minZ||p.z>b.maxZ){p.z=THREE.MathUtils.clamp(p.z,b.minZ,b.maxZ);s.velocity.z=0;}}
  s.speed=s.velocity.length();
  // ---- heading: toward the hero while hovering, into the direction of travel at speed.
  const facing=goal.clone().sub(p).setY(0),targetYaw=Math.atan2(facing.x,facing.z),travelYaw=Math.atan2(s.velocity.x,s.velocity.z),wrap=x=>Math.atan2(Math.sin(x),Math.cos(x));
  const into=THREE.MathUtils.clamp((s.speed-8)/20,0,1),yaw=targetYaw+wrap(travelYaw-targetYaw)*into,turn=wrap(yaw-a.root.rotation.y);a.root.rotation.y+=THREE.MathUtils.clamp(turn,-c.flightTurnRate*dt,c.flightTurnRate*dt);
  // ---- felt acceleration in his own frame (forward, right), smoothed, for pitch and bank.
  const accel=s.velocity.clone().sub(before).divideScalar(Math.max(dt,1e-4)),r=a.root.rotation.y,k=1-Math.exp(-6*dt);
  s.forwardAccel+=(accel.x*Math.sin(r)+accel.z*Math.cos(r)-s.forwardAccel)*k;s.lateralAccel+=(accel.x*Math.cos(r)-accel.z*Math.sin(r)-s.lateralAccel)*k;
  a.mode='flight-'+s.phase;
  if(s.phase==='landing'&&distance<1&&p.y<=.12){p.copy(destination);this.state=null;a.cooldown=Math.max(a.cooldown,c.flightLandingRecovery);a.model.animation.cancelDash();a.mode='flight-landed';}
  a.model.animate(dt,a.age,a);a.sync();return true;
 }
 diagnostics(){const s=this.state;return{active:!!s,phase:s?.phase||'ground',speed:s?.speed||0,vertical:s?.vertical||0,forwardAccel:s?.forwardAccel||0,lateralAccel:s?.lateralAccel||0,target:s?.target||null,landing:s?.landing?.toArray()||null,count:this.count};}
}
