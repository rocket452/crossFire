import {mergeGeometries} from './vendor/BufferGeometryUtils.js';
import * as THREE from './vendor/three.module.js';
import {sfx} from './sfx.js?v=merge-4';
import {DreadnoughtBruiser} from './dreadnought-bruiser.js?v=merge-4';
import {RaiderEnergyEffects} from './raider-energy-effects.js?v=r378x';
import {scaledCount,missileInterval} from './mission-difficulty.js?v=merge-1';
import {Dreadnought} from './dreadnought.js?v=merge-4';
import {MissionMusic} from './mission-music.js?v=flare-1';
import {Mission1Battle} from './mission1-battle.js?v=merge-4';
import {MissionDialogue} from './mission-dialogue.js?v=mission2-shield-dialogue-1';
import {MISSION2_MAP,MISSION2_ALLY_Z,MISSION2_HERO_START,mission2MovementBounds,mission2Solids} from './mission2-map.js?v=gm-1';
import {lodStep,perfTradeoffs} from './perf-tradeoffs.js?v=r378x';
import {buildHeavyMissile,flickerMissile,MissileSmoke,MISSILE_SCALE} from './mission2-missile.js?v=blowup-1';
import {MissionCheckpoints} from './mission-checkpoints.js?v=ckpt-1';
import {segmentBoxFraction} from './combat-collision.js?v=merge-4';
// Mission 2 — Dreadnought fleet. Four DREADNOUGHT battleships cruise in from the open ground north of the city in
// formation. Each one joins the fight (its full boss AI) when it crosses its engagement line; the mission is won when
// all four are down.
export const MISSION2=Object.freeze({
 // Dreadnought weapon power after scaling, the same 10x City Liberation uses (without it the deck gun's .12 per round did almost nothing).
 heroPowerScale:10,
 // Formation: [x, start z, engage z]. Widely spread across the front and staggered in depth, so they engage one by one. The west ship
 // (x -92) flies down the mountain valley (MISSION2_VALLEY in mission2-map.js) before it engages.
 ships:[[18,-380,-214],[88,-410,-240],[-92,-455,-250],[158,-395,-226]],
 // Awareness: a ship only notices a hero within this flat range (the 150 m weapon range, 30% shorter).
 awareRange:105,
 cruiseSpeed:6,health:4200,bruisers:2,
 tipDelay:8,
 intro:{dialogueTimes:[.3,3,5.6],turnAt:2.8,seconds:8.5},
 bunkerAssault:{shieldLineAt:12.5},
 missile:{first:10,interval:60,prep:5,dropTime:.72,dropDistance:5.4,speed:13,health:300},
 bunker:{x:0,z:-30,health:9000},
 reportDelay:10,
 // Soft collision between flying ships: closer than `radius` (flat, centre to centre; a hull is ~59 m long) they are
 // eased apart, harder the deeper the overlap, with a velocity nudge so their own steering does not pull them back in.
 separation:{radius:68,push:1.6,nudge:.9,maxSpeed:9}
});
const MISSION2_MISSILE_HIT_COLOR=new THREE.Color('#ff2626');
const BUNKER_SHIELD_CENTER_Y=2.0,BUNKER_SHIELD_RADIUS=13.8,BUNKER_SHIELD_UP=new THREE.Vector3(0,1,0);
const MISSILE_GROUND_CLEARANCE=9,MISSILE_ROUTE_CELL=6,MISSILE_ROUTE_CLEARANCE=18,MISSILE_ROUTE_LOOKAHEAD=36;
const ease=t=>t*t*(3-2*t);
function planMissileRoute(start,target,solids,clearance=MISSILE_ROUTE_CLEARANCE){
 const cell=MISSILE_ROUTE_CELL,minX=MISSION2_MAP.minX+cell,maxX=MISSION2_MAP.maxX-cell,minZ=MISSION2_MAP.minZ+cell,maxZ=MISSION2_MAP.maxZ-cell;
 const width=Math.floor((maxX-minX)/cell)+1,height=Math.floor((maxZ-minZ)/cell)+1,size=width*height,blocked=new Uint8Array(size);
 const index=(x,z)=>z*width+x,coordinates=i=>({x:minX+i%width*cell,z:minZ+Math.floor(i/width)*cell});
 const cellAt=(x,z)=>({x:Math.round((x-minX)/cell),z:Math.round((z-minZ)/cell)});
 const inside=(x,z)=>x>=0&&x<width&&z>=0&&z<height;
 for(const s of solids){
  const c=Math.cos(s.yaw||0),si=Math.sin(s.yaw||0),halfX=Math.abs(c)*s.sx/2+Math.abs(si)*s.sz/2+clearance,halfZ=Math.abs(si)*s.sx/2+Math.abs(c)*s.sz/2+clearance;
  const low=cellAt(s.x-halfX,s.z-halfZ),high=cellAt(s.x+halfX,s.z+halfZ);
  for(let z=Math.max(0,low.z);z<=Math.min(height-1,high.z);z++)for(let x=Math.max(0,low.x);x<=Math.min(width-1,high.x);x++){
   const p=coordinates(index(x,z));if(Math.abs(p.x-s.x)<=halfX&&Math.abs(p.z-s.z)<=halfZ)blocked[index(x,z)]=1;
  }
 }
 const nearestOpen=point=>{
  const at=cellAt(point.x,point.z);if(!inside(at.x,at.z))throw new Error('Mission 2 missile route endpoint is outside the navigation area');
  if(!blocked[index(at.x,at.z)])return at;
  for(let radius=1;radius<=8;radius++)for(let z=-radius;z<=radius;z++)for(let x=-radius;x<=radius;x++){
   if(Math.max(Math.abs(x),Math.abs(z))!==radius)continue;const candidate={x:at.x+x,z:at.z+z};
   if(inside(candidate.x,candidate.z)&&!blocked[index(candidate.x,candidate.z)])return candidate;
  }
  throw new Error('Mission 2 missile route endpoint is enclosed by terrain');
 };
 const source=nearestOpen(start),destination=nearestOpen(target),sourceIndex=index(source.x,source.z),destinationIndex=index(destination.x,destination.z);
 const costs=new Float64Array(size);costs.fill(Infinity);costs[sourceIndex]=0;
 const cameFrom=new Int32Array(size);cameFrom.fill(-1);const closed=new Uint8Array(size),heap=[];
 const heuristic=(x,z)=>{const dx=Math.abs(x-destination.x),dz=Math.abs(z-destination.z);return Math.max(dx,dz)+(Math.SQRT2-1)*Math.min(dx,dz);};
 const push=(node,priority)=>{let i=heap.length;heap.push({node,priority});while(i){const parent=(i-1)>>1;if(heap[parent].priority<=priority)break;heap[i]=heap[parent];i=parent;}heap[i]={node,priority};};
 const pop=()=>{const first=heap[0],last=heap.pop();if(heap.length){let i=0;while(true){const left=i*2+1,right=left+1;if(left>=heap.length)break;const child=right<heap.length&&heap[right].priority<heap[left].priority?right:left;if(heap[child].priority>=last.priority)break;heap[i]=heap[child];i=child;}heap[i]=last;}return first;};
 push(sourceIndex,heuristic(source.x,source.z));
 const neighbors=[[-1,-1,Math.SQRT2],[-1,0,1],[-1,1,Math.SQRT2],[0,-1,1],[0,1,1],[1,-1,Math.SQRT2],[1,0,1],[1,1,Math.SQRT2]];
 while(heap.length){
  const current=pop(),i=current.node;if(closed[i])continue;if(i===destinationIndex)break;closed[i]=1;
  const x=i%width,z=Math.floor(i/width);
  for(const [dx,dz,step] of neighbors){const nx=x+dx,nz=z+dz;if(!inside(nx,nz))continue;const ni=index(nx,nz);if(blocked[ni]||closed[ni])continue;
   if(dx&&dz&&(blocked[index(x+dx,z)]||blocked[index(x,z+dz)]))continue;
   const next=costs[i]+step;if(next>=costs[ni])continue;costs[ni]=next;cameFrom[ni]=i;push(ni,next+heuristic(nx,nz));
  }
 }
 if(destinationIndex!==sourceIndex&&cameFrom[destinationIndex]<0)throw new Error('Mission 2 missile could not find a clear route to the bunker');
 const path=[];for(let i=destinationIndex;i!==-1;i=cameFrom[i]){path.push(coordinates(i));if(i===sourceIndex)break;}path.reverse();
 if(!path.length||path[0].x!==coordinates(sourceIndex).x||path[0].z!==coordinates(sourceIndex).z)throw new Error('Mission 2 missile route reconstruction failed');
 const nodes=[start,...path.slice(1,-1),target],clear=(a,b)=>{
  const steps=Math.ceil(Math.max(Math.abs(b.x-a.x),Math.abs(b.z-a.z))/(cell*.35));
  for(let i=0;i<=steps;i++){const t=steps?i/steps:0,p=cellAt(a.x+(b.x-a.x)*t,a.z+(b.z-a.z)*t);if(!inside(p.x,p.z)||blocked[index(p.x,p.z)])return false;}
  return true;
 };
 const route=[nodes[0]];let from=0;
 while(from<nodes.length-1){let furthest=from+1;for(let next=nodes.length-1;next>from+1;next--)if(clear(nodes[from],nodes[next])){furthest=next;break;}route.push(nodes[furthest]);from=furthest;}
 return route;
}
function missileRouteAim(missile){
 const route=missile.route;let next=missile.routeIndex||1;
 while(next<route.length-1){
  const previous=route[next-1],waypoint=route[next],segment=waypoint.clone().sub(previous),passed=missile.position.clone().sub(waypoint).dot(segment)>=0;
  if(!passed&&missile.position.distanceTo(waypoint)>10)break;next++;
 }
 missile.routeIndex=next;let remaining=MISSILE_ROUTE_LOOKAHEAD,cursor=missile.position.clone();
 for(let i=next;i<route.length;i++){const segment=route[i].clone().sub(cursor),distance=segment.length();if(distance>=remaining)return cursor.addScaledVector(segment,remaining/Math.max(distance,1e-6));remaining-=distance;cursor.copy(route[i]);}
 return route[route.length-1].clone();
}
// Pushes overlapping ships apart (in place). `ships`: objects with root.position and an optional vel (Vector3).
export function separateShips(ships,dt,S=MISSION2.separation){
 for(let i=0;i<ships.length;i++)for(let j=i+1;j<ships.length;j++){
  const a=ships[i],b=ships[j],pa=a.root.position,pb=b.root.position;
  let dx=pb.x-pa.x,dz=pb.z-pa.z,d=Math.hypot(dx,dz);if(d>=S.radius)continue;
  if(d<1e-3){dx=1;dz=0;d=1e-3;} // exactly stacked: split them sideways
  const nx=dx/d,nz=dz/d,depth=(S.radius-d)/S.radius,move=Math.min(S.radius-d,S.radius*depth*S.push*dt)/2;
  pa.x-=nx*move;pa.z-=nz*move;pb.x+=nx*move;pb.z+=nz*move;
  for(const [ship,sign] of [[a,-1],[b,1]]){const v=ship.vel;if(!v)continue;
   const along=v.x*nx*sign+v.z*nz*sign,add=Math.max(0,Math.min(S.maxSpeed*depth,S.maxSpeed)-along)*Math.min(1,S.nudge*dt*4);
   v.x+=nx*sign*add;v.z+=nz*sign*add;}
  a.root.updateMatrixWorld?.(true);b.root.updateMatrixWorld?.(true);
 }
}
// Opening camera: on the soldiers holding the city's edge, then it turns north onto the incoming fleet.
export class Mission2Intro{
 constructor({getFleetCenter,getBunker=()=>new THREE.Vector3(0,0,MISSION2.bunker.z),onLine=()=>{}}){Object.assign(this,{getFleetCenter,getBunker,onLine});this.active=false;this.time=0;this.look=new THREE.Vector3();this.eye=new THREE.Vector3();}
 start(){this.active=true;this.time=0;this.spoke=0;this.showHint();this.showProtect();}
 stop(){this.active=false;this.hideHint();this.hideProtect();}
 // Enter skips the fleet-reveal cinematic; a small message says so. Both are browser-only (tests run without a DOM).
 skip(){if(!this.active)return false;this.spoke=3;this.active=false;this.hideHint();this.hideProtect();return true;}
 showProtect(){if(typeof document==='undefined'||!document.createElement||this.protect)return;const host=document.getElementById?.('viewport')||document.body;this.protect=document.createElement('div');this.protect.className='mission-protect-callout';this.protect.innerHTML='<strong>PROTECT</strong><span>CIVILIAN EVACUATION BUNKER</span>';host.append(this.protect);}
 hideProtect(){this.protect?.remove();this.protect=null;}
 showHint(){
  if(typeof document==='undefined'||typeof document.createElement!=='function'||typeof window==='undefined'||typeof window.addEventListener!=='function'||this.hint)return;
  const host=document.getElementById?.('viewport')||document.body;
  this.hint=document.createElement('div');this.hint.className='skip-hint skip-hint-float';this.hint.innerHTML='Press <kbd>Enter</kbd> to skip';host.append(this.hint);
  this.onKey=e=>{if(e.code!=='Enter'&&e.code!=='NumpadEnter')return;e.preventDefault();e.stopImmediatePropagation();this.skip();};
  window.addEventListener('keydown',this.onKey,true);
 }
 hideHint(){if(this.hint){this.hint.remove();this.hint=null;}if(this.onKey){window.removeEventListener('keydown',this.onKey,true);this.onKey=null;}}
 update(dt){
  if(!this.active)return;const I=MISSION2.intro;this.time+=dt;
  const lines=['m2.opening.1','m2.opening.2','m2.opening.3'];while(this.spoke<lines.length&&this.time>=I.dialogueTimes[this.spoke])this.onLine(MissionDialogue.line(lines[this.spoke++]));
  if(this.time>=I.turnAt){this.hideProtect();}if(this.time>=I.seconds){this.active=false;this.hideHint();}
 }
 // Camera pose for time t (also used by tests).
 pose(t,fleet=this.getFleetCenter()){
  const I=MISSION2.intro,z=MISSION2_ALLY_Z;
  const bunker=this.getBunker();const bunkerEye=new THREE.Vector3(0,8,MISSION2.bunker.z+34),bunkerLook=bunker.clone().add(new THREE.Vector3(0,4,0));
  if(t<1.8)return{eye:bunkerEye,look:bunkerLook};
  const soldiersEye=new THREE.Vector3(9+t*.25,2.3,z-9),soldiersLook=new THREE.Vector3(-2,1.7,z+1);
  const fleetEye=new THREE.Vector3(2,12,z-16),fleetLook=fleet.clone().add(new THREE.Vector3(0,14,0)); // ships sit below the dialogue box
  if(t<I.turnAt)return {eye:bunkerEye.clone().lerp(soldiersEye,ease((t-1.8)/(I.turnAt-1.8))),look:bunkerLook.clone().lerp(soldiersLook,ease((t-1.8)/(I.turnAt-1.8)))};
  // Once turned, the camera rises and pushes out over the rocks toward the ships so they read through the haze.
  const k=ease(Math.min(1,(t-I.turnAt)/3.2)),push=Math.max(0,t-I.turnAt-1.6)*12;
  const eye=soldiersEye.clone().lerp(fleetEye,k);eye.z-=push;eye.y+=push*.1;
  return {eye,look:soldiersLook.clone().lerp(fleetLook,k)};
 }
 frame(camera,dt){
  const {eye,look}=this.pose(this.time);
  camera.position.copy(eye);camera.lookAt(look);
 }
}
export class Mission2Battle{
 constructor(scene,damage,options){
  Object.assign(this,{scene,damage,options,onEvent:options.onEvent||(()=>{})});
  const bounds=MISSION2_MAP;
  // The hangars carry Bruisers (dropped out of the bay) in place of the combat drones the ships used to deploy.
  // Performance switch 8a (fewer units) halves the Bruisers each hangar carries; read when the mission loads.
  this.carrierDrones=[];this.energyEffects=options.bruiser?.spiderModel?new RaiderEnergyEffects(scene):null;
  // Each ship needs its own copy of the hull scene (DreadnoughtModel adopts and restyles the scene it is given);
  // copies are taken up front, before the first ship converts the shared materials.
  const model=options.dreadnoughtModel,models=model?MISSION2.ships.map((_,i)=>i===0?model:{...model,scene:model.scene.clone(true)}):[];
  this.ships=model?MISSION2.ships.map((spot,i)=>{
   const drones=this.energyEffects?Array.from({length:perfTradeoffs.fewerUnits?Math.ceil(scaledCount(MISSION2.bruisers)/2):scaledCount(MISSION2.bruisers)},(_,k)=>new DreadnoughtBruiser(scene,damage,{...options,onBunkerShieldHit:(point,energy)=>this.hitBunkerShield(point,energy)},{id:'mission2-carrier-bruiser-'+i+'-'+k,energyEffects:this.energyEffects})):[];
   this.carrierDrones.push(...drones);
   const ship=new Dreadnought(scene,damage,models[i],{getTargets:()=>this.bunkerAssault&&this.assaultTarget?[this.assaultTarget]:options.getTargets?.()||[],trace:options.bruiser?.trace,redirect:options.drone?.redirect,visible:options.visible,traceBunkerShield:(from,to,radius)=>this.traceBunkerShield(from,to,radius),onBunkerShieldHit:(point,energy)=>this.hitBunkerShield(point,energy),
    groundHeight:options.groundHeight,rainLanding:options.pyroclastGround,getBuildingBoxes:options.mission2BuildingBoxes||options.titanBuildingBoxes,bounds,drones,
    onImpact:options.onDreadnoughtImpact,onDeath:options.bruiser?.onDeath,onEvent:()=>{},heroPowerScale:MISSION2.heroPowerScale});
   ship.id='evac-raider-dreadnought-'+(i+1);for(const d of drones)d.ground=(x,z)=>ship.impactGround(x,z);
   return {ship,spot,engaged:false,arrived:false};
  }):[];

  this.dreadnoughts=this.ships.map(s=>s.ship);
  this.members=this.carrierDrones.map(d=>d.b);this.flightDrones=[];
  this.dialogue=options.dialogue||new MissionDialogue({host:options.viewer});this.bunker=this.makeBunker();this.assaultTarget={id:'mission2-bunker-assault-target',kind:'building',entity:{active:false,root:this.bunker.root},alive:true,shapes:[{part:'bunker',center:this.bunker.root.position.clone().add(new THREE.Vector3(0,4.5,0)),half:{x:6.2,y:4.5,z:6.2},rotation:new THREE.Quaternion()}]};this.missiles=[];this.missileObstacles=mission2Solids();this.nextMissile=MISSION2.missile.first;this.missileSequence=0;this.missileSmoke=new MissileSmoke(scene);this.random=options.random||Math.random;
  this.intro=new Mission2Intro({getFleetCenter:()=>this.fleetCenter(),getBunker:()=>this.bunker.root.position,onLine:text=>this.showDialogue(text)});
  this.music=new MissionMusic('./audio/mecha-assault-run.mp3?v=1',{volume:.5});
  this.checkpoints=new MissionCheckpoints();this.reset();
 }
 get bolts(){return this.carrierDrones.flatMap(d=>d.b.bolts||[]);}
 get started(){return this.phase!=='waiting';}
 reset(){
  this.music?.stop();this.checkpoints?.reset();this.phase='waiting';this.hero=null;this.result=null;this.reportIn=0;this.elapsed=0;this.tipIn=null;this.mopUp=false;
  this.clearMissileBay();
  this.banner?.remove();this.banner=null;this.dialogue?.clear();this.intro?.stop();this.bunker?.reset();this.bunkerAssault=false;this.shieldHoldingSpoken=false;this.heavyMissileSpoken=false;this.missiles?.forEach(m=>this.scene.remove(m.mesh));this.missiles=[];this.missileSmoke?.clear();this.nextMissile=MISSION2.missile.first;this.preparing=null;this.destroyedDreadnoughts=0;this.twoDownSpoken=false;
  const walker=this.options.walker;
  if(walker){walker.dead=true;walker.root.visible=false;if(walker.combatUnit){walker.combatUnit.alive=false;walker.combatUnit.shapes=[];}}
  for(const s of this.ships||[]){s.ship.reset();s.engaged=false;s.arrived=false;s.approachVy=0;s.baseY=undefined;this.placeApproach(s,0);s.ship.root.visible=false;}
  for(const d of this.carrierDrones||[])d.reset();this.energyEffects?.reset();
 }
 // Called when the player confirms a character: the fleet appears on the horizon and the opening plays.
 start(id,hero){
  this.hero=hero||null;
  if(this.phase!=='waiting')return false;
  this.phase='approach';this.elapsed=0;this.tipIn=null;this.mopUp=false;this.music.play();
  this.bunker.root.visible=true;this.bunker.showHud();this.bunker.updateHud();this.bunkerAssault=true;
  for(const s of this.ships){s.engaged=false;s.arrived=false;s.approachVy=0;s.baseY=undefined;this.placeApproach(s,0);s.ship.root.visible=true;}
  this.intro.start();
  this.onEvent('Four Dreadnoughts are approaching the city from the north.');
  return true;
 }
 // Restart from a checkpoint (mission-checkpoints.js): called right after start(). The first N Dreadnoughts are already
 // down (they never appear); the bunker is repaired, and the opening cinematic is skipped.
 resume(id){
  const down={'two-down':2,'three-down':3}[id];if(!down)return false;
  this.ships.slice(0,down).forEach(s=>{s.engaged=true;s.arrived=true;s.ship.reset();s.ship.root.visible=false;});
  this.destroyedDreadnoughts=down;this.twoDownSpoken=true;this.intro.skip();this.dialogue.clear();
  return true;
 }
 placeApproach(s,distance,dt=0){
  const [x,z0,engage]=s.spot,ship=s.ship,p=ship.root.position,M=ship.config?.move;
  let progress=Math.min(engage-z0,distance);
  if(dt>0){progress=Math.min(progress,(s.approachDistance||0)+MISSION2.cruiseSpeed*dt);const nextZ=z0+progress,required=ship.stationHeight?.(x,nextZ)??46,baseY=s.baseY??p.y;if(required>baseY+Math.max(0,s.approachVy||0)*dt+.5)progress=s.approachDistance||0;s.approachDistance=progress;}else s.approachDistance=progress;
  const z=Math.min(engage,z0+progress),aheadEnd=engage;let target=ship.stationHeight?.(x,z)??46;
  // Sample the remaining approach and begin climbing before the hull reaches a roof; never snap to a newly intersected building's height.
  for(let sample=z+24;sample<=aheadEnd;sample+=24)target=Math.max(target,ship.stationHeight?.(x,sample)??target);target=Math.max(target,ship.stationHeight?.(x,aheadEnd)??target);
  const bob=Math.sin((this.elapsed||0)*.6+x)*.4;
  if(dt>0){if(s.baseY===undefined)s.baseY=p.y;const climb=M?.climb||1.4,accel=M?.climbAccel||.18,by=s.baseY,want=THREE.MathUtils.clamp((target-by)*.3,-climb,climb);s.approachVy=(s.approachVy||0)+THREE.MathUtils.clamp(want-(s.approachVy||0),-accel*dt,accel*dt);let y=by+s.approachVy*dt;if((target-by)*(target-y)<=0){y=target;s.approachVy=0;}s.baseY=y;if(ship.vel)ship.vel.y=s.approachVy;}
  else{s.baseY=target;s.approachVy=0;if(ship.vel)ship.vel.y=0;}
  p.x=x;p.y=s.baseY+bob;p.z=z;ship.root.rotation.set(0,0,0);
  ship.root.updateMatrixWorld(true);return z>=engage;
 }
 fleetCenter(){
  const live=this.ships.filter(s=>s.ship.root.visible);if(!live.length)return new THREE.Vector3(0,40,-380);
  const c=new THREE.Vector3();for(const s of live)c.add(s.ship.root.position);return c.multiplyScalar(1/live.length);
 }
 update(dt,time){
  this.time=time;this.intro.update(dt);this.bunker?.shield.update(dt);
  if(this.phase==='waiting'){this.stepDialogue(dt);return;}
  if(this.result){this.stepDialogue(dt);if(this.reportIn>0&&(this.reportIn-=dt)<=0)this.options.onMissionReport?.();return;}
  this.elapsed+=dt;
  if(!this.shieldHoldingSpoken&&this.elapsed>=MISSION2.bunkerAssault.shieldLineAt){this.shieldHoldingSpoken=true;this.showDialogue(MissionDialogue.line('m2.shield-holding'));}
  this.updateMissiles(dt);this.missileSmoke?.update(dt);
  if(this.tipIn>0){this.tipIn-=dt;if(this.tipIn<=0){this.tipIn=null;this.showDialogue(MissionDialogue.line('m2.tip'));}}
  const targets=this.options.getTargets?.()||[];
  for(const s of this.ships){
   if(!s.arrived){
    if(s.ship.mode==='active'||!s.engaged){
     const arrived=this.placeApproach(s,this.elapsed*MISSION2.cruiseSpeed,dt);s.ship.ship.setThrust?.(1,.15);
     // Once the cinematic ends every ship is damageable, still on its scripted approach (hold) until its engagement line.
     if(!s.engaged&&!this.intro.active){s.engaged=true;const p=s.ship.root.position,y=p.y,vy=s.approachVy||0;s.ship.spawn({x:p.x,z:p.z},0,{intro:'none',health:MISSION2.health});s.ship.root.position.y=y;s.ship.vel.y=vy;s.ship.hold=false;s.ship.scriptedFlight=true;s.ship.root.updateMatrixWorld(true);}
     if(arrived&&s.engaged&&s.ship.mode==='active'){
      s.arrived=true;s.ship.hold=false;s.ship.scriptedFlight=false;
      if(this.ships.filter(o=>o.arrived).length===1){this.showDialogue(MissionDialogue.line('m2.range'));this.tipIn=MISSION2.tipDelay;}
     }
    }
    if(s.engaged)s.ship.update(dt,time);
   }else s.ship.update(dt,time);
  }
  separateShips(this.ships.filter(s=>s.arrived&&s.ship.mode==='active').map(s=>s.ship),dt);
  for(const d of this.carrierDrones)if(d.spawned){const step=lodStep(d,dt);if(step)d.update(step,time);}
  this.energyEffects?.update(dt,this.bolts);
  if(this.phase==='approach'&&this.ships.every(s=>s.arrived||s.ship.mode!=='active'&&s.engaged))this.phase='battle';
  if(!this.result&&this.ships.length&&this.ships.every(s=>s.engaged&&s.ship.mode!=='active')){
   // With the fleet down, the mission only ends once every Bruiser that is still out there is dead too.
   if(this.enemiesLeft()>0){if(!this.mopUp){this.mopUp=true;this.tipIn=null;}}
   else this.complete();
  }
  this.stepDialogue(dt);
  if(this.reportIn>0&&(this.reportIn-=dt)<=0)this.options.onMissionReport?.();
 }
 makeBunker(){
  const root=new THREE.Group();root.name='Mission 2 evacuation bunker';root.position.set(MISSION2.bunker.x,.05,MISSION2.bunker.z);this.scene.add(root);
  const shell=new THREE.MeshStandardMaterial({color:'#c5dbec',metalness:.48,roughness:.3}),dark=new THREE.MeshStandardMaterial({color:'#192437',metalness:.65,roughness:.45}),stripe=new THREE.MeshStandardMaterial({color:'#30244d',metalness:.55,roughness:.35}),titanium=new THREE.MeshStandardMaterial({color:'#7e9cb8',metalness:.65,roughness:.32}),neon=new THREE.MeshBasicMaterial({color:new THREE.Color('#ff54aa').multiplyScalar(2),toneMapped:false}),glass=new THREE.MeshBasicMaterial({color:new THREE.Color('#80e6ff').multiplyScalar(1.8),toneMapped:false});
  const slab=new THREE.Mesh(new THREE.CylinderGeometry(8.4,9.2,1.5,12),shell);slab.position.y=.8;root.add(slab);
  const dome=new THREE.Mesh(new THREE.SphereGeometry(6.3,16,10,0,Math.PI*2,0,Math.PI/2),shell);dome.position.y=1.5;root.add(dome);
  for(const [radius,y,material,tube]of[[8.55,.34,neon,.16],[7.25,1.48,stripe,.3],[5.95,2.2,neon,.12]]){const ring=new THREE.Mesh(new THREE.TorusGeometry(radius,tube,6,40),material);ring.rotation.x=Math.PI/2;ring.position.y=y;root.add(ring);}
  const hatch=new THREE.Mesh(new THREE.CylinderGeometry(2.6,3.3,.45,12),dark);hatch.position.y=7.1;root.add(hatch);
  const hatchRing=new THREE.Mesh(new THREE.TorusGeometry(2.8,.12,6,24),neon);hatchRing.rotation.x=Math.PI/2;hatchRing.position.y=7.36;root.add(hatchRing);
  const beacon=new THREE.Mesh(new THREE.CylinderGeometry(.28,.4,2.8,8),stripe);beacon.position.set(0,8.4,0);root.add(beacon);
  const beaconTip=new THREE.Mesh(new THREE.SphereGeometry(.58,10,8),glass);beaconTip.position.set(0,9.85,0);root.add(beaconTip);
  for(let i=0;i<8;i++){const a=i*Math.PI/4,x=Math.cos(a)*7.1,z=Math.sin(a)*7.1,p=new THREE.Mesh(new THREE.BoxGeometry(.45,2.2,.45),titanium);p.position.set(x,1.8,z);root.add(p);const lamp=new THREE.Mesh(new THREE.BoxGeometry(.16,1.2,.5),neon);lamp.position.set(x,1.9,z);lamp.rotation.y=-a;root.add(lamp);}
  // Bake fixed, opaque parts in bunker space before adding the live shield.
  // All parts here own their geometry and share six material instances.
  for(const material of [shell,dark,stripe,titanium,neon,glass]){
   const parts=root.children.filter(part=>part.material===material);
   if(parts.length<2)continue;
   const geometry=mergeGeometries(parts.map(part=>{
    part.updateMatrix();
    return part.geometry.applyMatrix4(part.matrix);
   }));
   for(const part of parts){root.remove(part);part.geometry.dispose();}
   root.add(new THREE.Mesh(geometry,material));
  }
  for(const part of root.children){part.updateMatrix();part.matrixAutoUpdate=false;}
  root.updateMatrix();root.matrixAutoUpdate=false;
  const shield=this.makeBunkerShield(root);
  return{root,shield,health:MISSION2.bunker.health,maxHealth:MISSION2.bunker.health,hud:null,reset(){this.health=this.maxHealth;this.shield.reset();this.root.visible=false;this.hideHud();},showHud(){if(this.hud||typeof document==='undefined'||!document.createElement)return;const el=document.createElement('div');el.className='mission2-bunker-hud';el.innerHTML='<b>CIVILIAN EVACUATION BUNKER</b><span class="mission2-bunker-value"></span><i><em></em></i>'; (document.getElementById('viewport')||document.body).append(el);this.hud=el;},updateHud(){if(!this.hud)return;const pct=Math.max(0,this.health/this.maxHealth*100);this.hud.querySelector('em').style.width=pct+'%';this.hud.querySelector('.mission2-bunker-value').textContent=Math.ceil(pct)+'%';},hideHud(){this.hud?.remove();this.hud=null;}};
 }
 makeBunkerShield(root){
  const group=new THREE.Group();group.name='Mission 2 bunker energy shield';root.add(group);
  const domeGeo=new THREE.SphereGeometry(BUNKER_SHIELD_RADIUS,48,32,0,Math.PI*2,0,Math.PI*.56);
  const uniforms={
   uTime:{value:0},
   uFlash:{value:0},
   uHitPulse:{value:0},
   uHitPoint:{value:new THREE.Vector3(0,1,0)},
   uBaseColor:{value:new THREE.Color('#1fd2ff')},
   uEdgeColor:{value:new THREE.Color('#88f7ff')},
   uFlashColor:{value:new THREE.Color('#e8fcff')}
  };
  const domeMat=new THREE.ShaderMaterial({
   uniforms,
   transparent:true,
   depthWrite:false,
   blending:THREE.AdditiveBlending,
   side:THREE.DoubleSide,
   toneMapped:false,
   vertexShader:`
    varying vec3 vLocalPos;
    varying vec3 vWorldPos;
    varying vec3 vWorldNormal;
    void main(){
     vLocalPos=position;
     vec4 wp=modelMatrix*vec4(position,1.0);
     vWorldPos=wp.xyz;
     vWorldNormal=normalize(mat3(modelMatrix)*normal);
     gl_Position=projectionMatrix*viewMatrix*wp;
    }
   `,
   fragmentShader:`
    uniform float uTime;
    uniform float uFlash;
    uniform float uHitPulse;
    uniform vec3 uHitPoint;
    uniform vec3 uBaseColor;
    uniform vec3 uEdgeColor;
    uniform vec3 uFlashColor;
    varying vec3 vLocalPos;
    varying vec3 vWorldPos;
    varying vec3 vWorldNormal;
    float hexEdge(vec2 p){
     vec2 s=vec2(1.0,1.7320508);
     vec2 a=mod(p,s)-s*0.5;
     vec2 b=mod(p-s*0.5,s)-s*0.5;
     vec2 gv=dot(a,a)<dot(b,b)?a:b;
     float d=0.5-max(abs(gv.x),abs(gv.x)*0.5+abs(gv.y)*0.8660254);
     return smoothstep(0.07,0.015,d);
    }
    void main(){
     vec3 n=normalize(vLocalPos);
     vec3 wn=normalize(vWorldNormal);
     if(!gl_FrontFacing)wn=-wn;
     vec3 viewDir=normalize(cameraPosition-vWorldPos);
     float fresnel=pow(1.0-clamp(abs(dot(wn,viewDir)),0.0,1.0),2.05);
     vec3 w=pow(abs(n),vec3(6.0));
     w/=max(1e-4,w.x+w.y+w.z);
     float hex=hexEdge(vLocalPos.yz*0.42)*w.x+hexEdge(vLocalPos.xz*0.42)*w.y+hexEdge(vLocalPos.xy*0.42)*w.z;
     float scan=0.5+0.5*sin(vLocalPos.y*1.3-uTime*3.2+n.x*2.0);
     float hitAng=acos(clamp(dot(n,normalize(uHitPoint)),-1.0,1.0));
     float ripplePos=(1.0-uHitPulse)*2.2;
     float ripple=uHitPulse*(1.0-smoothstep(0.0,0.42,abs(hitAng-ripplePos)))*(0.65+0.35*hex);
     float groundMask=smoothstep(-2.35,-1.55,vLocalPos.y);
     float baseAlpha=0.055+fresnel*0.28+hex*(0.06+0.10*fresnel+0.04*scan);
     float flashGlow=uFlash*(0.42+0.58*hex+0.45*fresnel)+ripple*0.85;
     float alpha=clamp((baseAlpha+flashGlow)*groundMask,0.0,0.92);
     vec3 col=mix(uBaseColor,uEdgeColor,clamp(fresnel*0.75+hex*0.35,0.0,1.0));
     col=mix(col,uFlashColor,clamp(uFlash*0.78+ripple*0.7,0.0,1.0));
     gl_FragColor=vec4(col,alpha);
    }
   `
  });
  const dome=new THREE.Mesh(domeGeo,domeMat);dome.position.y=BUNKER_SHIELD_CENTER_Y;dome.renderOrder=8;group.add(dome);
  const groundR=Math.sqrt(Math.max(1,BUNKER_SHIELD_RADIUS*BUNKER_SHIELD_RADIUS-BUNKER_SHIELD_CENTER_Y*BUNKER_SHIELD_CENTER_Y));
  const groundRing=new THREE.Mesh(new THREE.TorusGeometry(groundR,.09,8,96),new THREE.MeshBasicMaterial({color:'#6eeeff',transparent:true,opacity:.32,depthWrite:false,blending:THREE.AdditiveBlending,toneMapped:false}));
  groundRing.rotation.x=Math.PI/2;groundRing.position.y=.08;groundRing.renderOrder=8;group.add(groundRing);
  const latticeMat={opacity:.12},bands=[groundRing];
  const bursts=Array.from({length:8},()=>{const root=new THREE.Group(),ring=new THREE.Mesh(new THREE.TorusGeometry(1,.07,8,40),new THREE.MeshBasicMaterial({color:'#b4fbff',transparent:true,opacity:0,depthWrite:false,blending:THREE.AdditiveBlending,toneMapped:false})),wave=new THREE.Mesh(new THREE.SphereGeometry(1,16,12),new THREE.MeshBasicMaterial({color:'#46dfff',transparent:true,opacity:0,depthWrite:false,blending:THREE.AdditiveBlending,toneMapped:false})),sparkMat=new THREE.MeshBasicMaterial({color:'#bdfaff',transparent:true,opacity:0,depthWrite:false,blending:THREE.AdditiveBlending,toneMapped:false}),sparks=Array.from({length:14},()=>{const mesh=new THREE.Mesh(new THREE.OctahedronGeometry(.11,0),sparkMat);root.add(mesh);return{mesh,velocity:new THREE.Vector3()};});root.add(ring,wave);group.add(root);return{root,ring,wave,sparks,age:1,life:.7};});
  return{group,domeMat,latticeMat,bands,groundRing,bursts,pulse:0,hitPulse:0,time:0,reset(){this.pulse=0;this.hitPulse=0;this.time=0;uniforms.uFlash.value=0;uniforms.uHitPulse.value=0;for(const b of this.bursts){b.age=b.life;b.root.visible=false;}this.group.visible=true;},hit(point,energy=1){let b=this.bursts.find(x=>x.age>=x.life);if(!b)b=this.bursts.reduce((old,x)=>x.age>old.age?x:old,this.bursts[0]);b.age=0;b.life=.7;b.root.visible=true;const local=root.worldToLocal(new THREE.Vector3().copy(point)),center=new THREE.Vector3(0,BUNKER_SHIELD_CENTER_Y,0),normal=local.clone().sub(center).normalize();if(normal.lengthSq()<.1)normal.copy(BUNKER_SHIELD_UP);uniforms.uHitPoint.value.copy(normal);this.hitPulse=1;uniforms.uHitPulse.value=1;b.ring.position.copy(local);b.ring.quaternion.setFromUnitVectors(new THREE.Vector3(0,0,1),normal);b.wave.position.copy(local);b.ring.scale.setScalar(.2);b.wave.scale.setScalar(.2);let tangent=new THREE.Vector3().crossVectors(normal,BUNKER_SHIELD_UP);if(tangent.lengthSq()<.01)tangent.set(1,0,0);tangent.normalize();const bitangent=new THREE.Vector3().crossVectors(normal,tangent).normalize();for(let i=0;i<b.sparks.length;i++){const a=i/b.sparks.length*Math.PI*2,radial=tangent.clone().multiplyScalar(Math.cos(a)).addScaledVector(bitangent,Math.sin(a));const s=b.sparks[i];s.mesh.position.copy(local);s.mesh.scale.setScalar(.8+Math.random()*.8);s.velocity.copy(radial).multiplyScalar((5+Math.random()*8)*energy).addScaledVector(normal,(2+Math.random()*5)*energy);}this.pulse=Math.min(1,this.pulse+.9*energy);uniforms.uFlash.value=this.pulse;},update(dt){this.time+=dt;this.pulse*=Math.exp(-5.5*dt);this.hitPulse=Math.max(0,this.hitPulse-dt*2.4);uniforms.uTime.value=this.time;uniforms.uFlash.value=this.pulse;uniforms.uHitPulse.value=this.hitPulse;this.domeMat.opacity=.08+this.pulse*.52;this.latticeMat.opacity=.12+this.pulse*.75;this.groundRing.material.opacity=.28+this.pulse*.68+.06*Math.sin(this.time*3);for(const b of this.bursts){if(b.age>=b.life)continue;b.age+=dt;const k=Math.min(1,b.age/b.life),fade=1-k;b.ring.scale.setScalar(.25+5.4*k);b.ring.material.opacity=.9*fade;b.wave.scale.setScalar(.25+3.6*k);b.wave.material.opacity=.34*fade;for(const s of b.sparks){s.mesh.position.addScaledVector(s.velocity,dt);s.velocity.multiplyScalar(Math.exp(-2.8*dt));s.mesh.material.opacity=.95*fade;s.mesh.scale.multiplyScalar(Math.exp(-1.8*dt));}if(k>=1)b.root.visible=false;}}};
 }
 clearMissileBay(){
  this.preparing?.mesh.removeFromParent();
  this.preparing?.ship.ship.setMissileBay(0);
  this.closingBay?.art.setMissileBay(0);
  this.preparing=this.closingBay=null;
 }
 prepareMissile(ship){
  const art=ship.ship,mesh=buildHeavyMissile();
  // The hangar is in scaled hull coordinates. Keep the model at world
  // scale and centre the full length (its local origin is at the tail).
  art.hangar.group.add(mesh);
  mesh.scale.setScalar(1/art.scale);
  mesh.rotation.x=Math.PI/2;
  mesh.position.set(0,0,-3.75/art.scale);
  mesh.visible=false;
  for(const flame of mesh.userData.flames)flame.visible=false;
  mesh.userData.halo.visible=false;
  this.preparing={ship,mesh,time:0,lastPosition:ship.root.position.clone(),drift:new THREE.Vector3()};
  sfx.play('doorOpen',{at:ship.root.position,rate:.75});
 }
 releaseMissile({ship,mesh,drift}){
  const art=ship.ship;
  this.scene.attach(mesh);
  const direction=new THREE.Vector3(0,1,0).applyQuaternion(mesh.quaternion);
  const materials=[];
  mesh.traverse(o=>{
   if(o.isMesh&&!mesh.userData.flames.includes(o))materials.push({material:o.material,color:o.material.color.clone()});
  });
  this.missiles.push({id:'mission2-bunker-missile-'+(++this.missileSequence),alive:true,health:MISSION2.missile.health,
   position:mesh.position,previous:mesh.position.clone(),direction,mesh,materials,radius:1.05,scale:1,age:0,hitFlash:0,
   falling:true,drift});
  this.closingBay={art,time:0};
  this.preparing=null;this.bunkerAssault=false;
  this.onEvent('Dreadnought launched a heavy missile at the evacuation bunker!');
  sfx.play('missileAlarm',{volume:1,priority:true});
  if(!this.heavyMissileSpoken){this.heavyMissileSpoken=true;this.showDialogue(MissionDialogue.line('m2.missile.first'));}
 }
 // Route the ignited missile around terrain and buildings (main's route planner) from wherever its bay drop ended.
 // Lowest the missile may fly over (x,z): terrain height plus clearance (clear of the ground everywhere but the final approach to the bunker).
 missileFloor(x,z){return (this.options.groundHeight?.(x,z)??0)+MISSILE_GROUND_CLEARANCE;}
 planMissileFlight(m){
  const pos=m.position,target=new THREE.Vector3(MISSION2.bunker.x,3.5,MISSION2.bunker.z);
  let route2d=null;
  // A tight pocket (valley mouth, ring of rocks) can be sealed off at full clearance: retry with less margin before giving up.
  for(const clearance of [MISSILE_ROUTE_CLEARANCE,12,7]){
   try{route2d=planMissileRoute(pos,target,this.missileObstacles,clearance);break;}catch(error){/* try a narrower margin */}
  }
  if(!route2d){
   // Still no route (e.g. a ship beyond the map edge): route from the nearest edge point, then fall back to a straight shot.
   const edge={x:THREE.MathUtils.clamp(pos.x,MISSION2_MAP.minX+MISSILE_ROUTE_CELL,MISSION2_MAP.maxX-MISSILE_ROUTE_CELL),z:THREE.MathUtils.clamp(pos.z,MISSION2_MAP.minZ+MISSILE_ROUTE_CELL,MISSION2_MAP.maxZ-MISSILE_ROUTE_CELL)};
   try{route2d=[{x:pos.x,z:pos.z},...planMissileRoute(new THREE.Vector3(edge.x,pos.y,edge.z),target,this.missileObstacles,7)];}
   catch(error){route2d=[{x:pos.x,z:pos.z},{x:target.x,z:target.z}];}
  }
  const total=route2d.slice(1).reduce((sum,point,i)=>sum+Math.hypot(point.x-route2d[i].x,point.z-route2d[i].z),0);
  let traveled=0;
  m.route=route2d.map((point,i)=>{
   if(i)traveled+=Math.hypot(point.x-route2d[i-1].x,point.z-route2d[i-1].z);
   // Straight descent from launch height to the bunker, but never below the ground it is crossing: it flies over ridges, it does not dive into them.
   const y=pos.y+(target.y-pos.y)*(total?traveled/total:1);
   return new THREE.Vector3(point.x,Math.max(y,i===route2d.length-1?target.y:this.missileFloor(point.x,point.z)),point.z);
  });
  m.routeIndex=1;
 }
 updateMissiles(dt){
  const M=MISSION2.missile;
  if(this.closingBay){
   const bay=this.closingBay;bay.time+=dt;
   bay.art.setMissileBay(1-THREE.MathUtils.smoothstep(bay.time,.55,1.5));
   if(bay.time>=1.5)this.closingBay=null;
  }
  if(!this.preparing&&this.elapsed>=this.nextMissile){
   const eligible=this.ships.filter(({ship})=>ship.mode==='active'&&ship.combatUnit?.alive&&!ship.ship.hangar.dead);
   this.nextMissile+=missileInterval(M.interval);
   if(eligible.length)this.prepareMissile(eligible[Math.min(eligible.length-1,Math.floor(this.random()*eligible.length))].ship);
  }
  const p=this.preparing;
  if(p){
   const art=p.ship.ship;
   if(!p.ship.combatUnit.alive||p.ship.mode!=='active'||art.hangar.dead)this.clearMissileBay();
   else{
    // Scripted fleet movement also translates the hull outside the ship AI.
    if(dt>0)p.drift.subVectors(p.ship.root.position,p.lastPosition).setY(0).multiplyScalar(1/dt);
    p.lastPosition.copy(p.ship.root.position);
    p.time+=dt;
    art.setMissileBay(Math.min(1,p.time/1.4));
    p.mesh.visible=p.time>=1.4;
    p.mesh.position.y=-2.45*THREE.MathUtils.smoothstep(p.time,1.4,M.prep)/art.scale;
    if(p.time>=M.prep)this.releaseMissile(p);
   }
  }
  for(const m of this.missiles){
   if(!m.alive)continue;
   const oldAge=m.age;
   m.previous.copy(m.position);m.age+=dt;m.hitFlash=Math.max(0,m.hitFlash-dt);
   for(const entry of m.materials||[])entry.material.color.copy(entry.color).lerp(MISSION2_MISSILE_HIT_COLOR,Math.min(1,m.hitFlash/.16));
   let powered=dt;
   if(m.falling){
    const a=Math.min(1,oldAge/M.dropTime),b=Math.min(1,m.age/M.dropTime);
    m.position.addScaledVector(m.drift,(b-a)*M.dropTime);
    m.position.y-=M.dropDistance*(b*b-a*a);
    if(b<1)continue;
    powered=m.age-M.dropTime;
    m.falling=false;
    for(const flame of m.mesh.userData.flames)flame.visible=true;
    m.mesh.userData.halo.visible=true;
    sfx.play('missileLaunch',{at:m.position,volume:1.25,rate:.72});
   }
   const burn=Math.max(0,m.age-M.dropTime);
   m.scale=Math.min(MISSILE_SCALE,1+burn*.5);
   m.mesh.scale.setScalar(m.scale*(1+m.hitFlash*.35));
   flickerMissile(m.mesh,(this.elapsed||0)+m.age);
   if(!m.route)this.planMissileFlight(m);
   const want=missileRouteAim(m).sub(m.position).normalize();
   m.direction.lerp(want,Math.min(1,powered*.45)).normalize();
   const step=M.speed*powered;m.position.addScaledVector(m.direction,step);
   {const toBunker=Math.hypot(m.position.x-MISSION2.bunker.x,m.position.z-MISSION2.bunker.z);if(toBunker>20){const floor=this.missileFloor(m.position.x,m.position.z);if(m.position.y<floor){m.position.y=floor;if(m.direction.y<0){m.direction.y=0;m.direction.normalize();}}}}
   if(!m.shieldHit){
    const crossing=this.traceBunkerShield(m.previous,m.position,m.radius*(m.scale||1));
    if(crossing){m.shieldHit=true;this.detonateMissileOnShield(m,crossing.point);continue;}
   }
   m.mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),m.direction);
   const tail=m.position.clone().addScaledVector(m.direction,-.6*m.scale);this.missileSmoke?.emit(m,tail,step,m.scale);
   if(m.position.distanceTo(new THREE.Vector3(MISSION2.bunker.x,3.5,MISSION2.bunker.z))<8){
    m.alive=false;this.scene.remove(m.mesh);this.hitBunkerShield(m.position,2.2);
    this.bunker.health=Math.max(0,this.bunker.health-1800);this.bunker.updateHud();this.onEvent('Heavy missile struck the civilian bunker!');
    if(this.bunker.health<=0)this.failBunker();
   }
  }
 }
 traceBunkerShield(from,to,radius=0){
  if(this.result||!this.bunker?.root.visible||!this.bunker.shield.group.visible)return null;
  const start=new THREE.Vector3().copy(from),end=new THREE.Vector3().copy(to),center=this.bunker.root.position.clone().add(new THREE.Vector3(0,BUNKER_SHIELD_CENTER_Y,0)),delta=end.sub(start),offset=start.sub(center),a=delta.lengthSq(),c=offset.lengthSq()-(BUNKER_SHIELD_RADIUS+radius)**2;
  if(!a||c<=0)return null;
  const b=offset.dot(delta),disc=b*b-a*c;if(disc<0)return null;
  const t=(-b-Math.sqrt(disc))/a;if(t<0||t>1)return null;
  return{bunkerShield:true,kind:'bunker-shield',t,point:new THREE.Vector3().copy(from).lerp(new THREE.Vector3().copy(to),t)};
 }
 hitBunkerShield(point,energy=1){this.bunker?.shield.hit(point,energy);}
 detonateMissileOnShield(m,point){
  m.alive=false;m.position.copy(point);this.scene.remove(m.mesh);this.hitBunkerShield(point,2.2);
  this.options.onMissileDestroyed?.(point,m);this.bunker.health=Math.max(0,this.bunker.health-1800);this.bunker.updateHud();
  this.onEvent('Heavy missile detonated against the bunker shield!');
  if(this.bunker.health<=0)this.failBunker();
 }
 playerAttackedDreadnought(unit,attacker){
  if(!unit||!this.ships.some(s=>s.ship.combatUnit===unit))return false;
  this.bunkerAssault=false;
  const targets=this.options.getTargets?.()||[];
  for(const s of this.ships){if(s.ship.mode!=='active')continue;const target=targets.find(u=>u.alive&&u.shapes?.length&&(u.entity===attacker||u.entity?.root===attacker?.root));if(target){s.ship.target=target;s.ship.retarget=3;}}
  return true;
 }
 traceMissile(from,to,radius=0){let best=null;for(const m of this.missiles){if(!m.alive)continue;const sc=m.scale||1,center=m.position.clone().addScaledVector(m.direction,4*sc),previous=m.previous.clone().addScaledVector(m.direction,4*sc),rotation=m.mesh.quaternion,half={x:m.radius*sc,y:4.1*sc,z:m.radius*sc},t=segmentBoxFraction(from,to,center,half,rotation,radius,previous);if(t!==null&&(!best||t<best.t))best={kind:'missile',missile:m,t,point:{x:from.x+(to.x-from.x)*t,y:from.y+(to.y-from.y)*t,z:from.z+(to.z-from.z)*t}};}return best;}
 hurtMissile(m,power){if(!m?.alive||!(power>0))return 0;const dealt=Math.min(m.health,power);m.health-=dealt;m.hitFlash=.16;if(m.health<=0){m.alive=false;const point=m.position.clone();this.scene.remove(m.mesh);this.options.onMissileDestroyed?.(point,m);this.onEvent('Heavy missile destroyed in a brilliant Sunlance detonation!');}return dealt;}
 failBunker(){if(this.result)return;this.result='defeat';this.phase='complete';this.music.stop(4);this.showBanner('MISSION FAILED','The civilian evacuation bunker was destroyed.');this.onEvent('Mission failed — the evacuation bunker was destroyed.');this.options.onMissionFailed?.();}
 complete(){
  this.music?.stop(4);this.result='victory';this.phase='complete';this.bunker.hideHud();this.onEvent('Mission complete — the Dreadnought fleet is destroyed.');
  this.showBanner('MISSION COMPLETE','The Dreadnought fleet is destroyed.');
  this.dialogue.play([MissionDialogue.line('m2.victory.1'),MissionDialogue.line('m2.victory.2',{delay:4})]);
  for(const d of this.carrierDrones)if(d.spawned&&!d.dead)d.destroy();
  this.options.onMissionComplete?.();this.reportIn=MISSION2.reportDelay;
 }
 enemiesLeft(){return this.carrierDrones.filter(d=>d.spawned&&!d.dead&&d.combatUnit?.alive).length;}
 remaining(){return this.ships.filter(s=>!s.engaged||s.ship.mode==='active').length;}
 // Combined fleet health for the boss bar.
 fleetHud(){
  let health=0,max=0;for(const s of this.ships){const u=s.ship.combatUnit;max+=MISSION2.health;health+=!s.engaged?MISSION2.health:s.ship.mode==='active'&&u?u.health:0;}
  return {combatUnit:{health,maxHealth:max||1},remaining:this.remaining(),total:this.ships.length};
 }
 bunkerHud(){return{health:this.bunker.health,maxHealth:this.bunker.maxHealth};}
 disable(unit){
  const s=this.ships.find(o=>o.ship.combatUnit===unit);if(s){s.ship.destroy();this.destroyedDreadnoughts++;if(this.destroyedDreadnoughts===2)this.checkpoints?.reach('two-down','Two Dreadnoughts destroyed');else if(this.destroyedDreadnoughts===3)this.checkpoints?.reach('three-down','Three Dreadnoughts destroyed');if(this.destroyedDreadnoughts===2&&!this.twoDownSpoken){this.twoDownSpoken=true;this.dialogue.play([MissionDialogue.line('m2.two-down.1'),MissionDialogue.line('m2.two-down.2',{delay:4})]);}return true;}
  const drone=this.carrierDrones.find(d=>d.combatUnit===unit);if(drone){drone.destroy();return true;}
  return false;
 }
 syncWrecks(){for(const d of this.carrierDrones)d.syncWrecks?.();}
 waveAlerts(){return [];}
 getTarget(){return this.ships.find(s=>s.engaged&&s.ship.mode==='active')?.ship||this.carrierDrones.find(d=>d.combatUnit?.alive)||null;}
 playerUnit(){return Mission1Battle.prototype.playerUnit.call(this);}
 heroPosition(){const root=this.hero?.root||this.hero?.hero?.root;return root?new THREE.Vector3(root.position.x,0,root.position.z):new THREE.Vector3(MISSION2_HERO_START.x,0,MISSION2_HERO_START.z);}
 container(){return this.options.viewer||document.getElementById('viewport');}
 showDialogue(text,speaker='UNIT 0262'){return Mission1Battle.prototype.showDialogue.call(this,text,speaker);}
 stepDialogue(dt){return Mission1Battle.prototype.stepDialogue.call(this,dt);}
 showBanner(title,subtitle){return Mission1Battle.prototype.showBanner.call(this,title,subtitle);}
 diagnostics(){return {mission:{phase:this.phase,result:this.result,intro:this.intro.active,bunker:this.bunkerHud(),missiles:this.missiles.filter(m=>m.alive).length,preparing:!!this.preparing,ships:this.ships.map(s=>({engaged:s.engaged,mode:s.ship.mode,z:+s.ship.root.position.z.toFixed(1),health:s.ship.combatUnit?.health??null}))}};}
}
