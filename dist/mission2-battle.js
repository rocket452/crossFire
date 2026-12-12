import * as THREE from './vendor/three.module.js';
import {DreadnoughtBruiser} from './dreadnought-bruiser.js?v=r238x';
import {RaiderEnergyEffects} from './raider-energy-effects.js?v=r238x';
import {scaledCount} from './mission-difficulty.js?v=r239x';
import {Dreadnought} from './dreadnought.js?v=r244x';
import {MissionMusic} from './mission-music.js?v=r234x';
import {Mission1Battle} from './mission1-battle.js?v=r239x';
import {MISSION2_MAP,MISSION2_ALLY_Z,MISSION2_HERO_START,mission2MovementBounds} from './mission2-map.js?v=r212x';
import {lodStep,perfTradeoffs} from './perf-tradeoffs.js?v=r207x';
// Mission 2 — Dreadnought fleet. Four DREADNOUGHT battleships cruise in from the open ground north of the city in
// formation. Each one joins the fight (its full boss AI) when it crosses its engagement line; the mission is won when
// all four are down.
export const MISSION2=Object.freeze({
 // Dreadnought weapon power after scaling, the same 10x City Liberation uses (without it the deck gun's .12 per round did almost nothing).
 heroPowerScale:10,
 // Formation: [x, start z, engage z]. Widely spread across the front and staggered in depth, so they engage one by one. The west ship
 // (x -92) flies down the mountain valley (MISSION2_VALLEY in mission2-map.js) before it engages.
 ships:[[18,-380,-214],[88,-410,-240],[-92,-455,-250],[158,-395,-226]],
 cruiseSpeed:6,health:4200,bruisers:2,
 openingLine:"We can't let them reach the city!",
 mopUpLine:'Defeat remaining enemies!',tipDelay:8,tipLine:'Target the dreadnought weapons and we can cripple them!',
 revealLine:'Dreadnoughts — four of them, heading straight for us!',
 intro:{dialogue:.3,turnAt:2.2,reveal:4.4,seconds:8.5},
 reportDelay:8,
 // Soft collision between flying ships: closer than `radius` (flat, centre to centre; a hull is ~59 m long) they are
 // eased apart, harder the deeper the overlap, with a velocity nudge so their own steering does not pull them back in.
 separation:{radius:68,push:1.6,nudge:.9,maxSpeed:9}
});
const ease=t=>t*t*(3-2*t);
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
 constructor({getFleetCenter,onLine=()=>{}}){Object.assign(this,{getFleetCenter,onLine});this.active=false;this.time=0;this.look=new THREE.Vector3();this.eye=new THREE.Vector3();}
 start(){this.active=true;this.time=0;this.spoke=0;this.showHint();}
 stop(){this.active=false;this.hideHint();}
 // Enter skips the fleet-reveal cinematic; a small message says so. Both are browser-only (tests run without a DOM).
 skip(){if(!this.active)return false;if(this.spoke<2)this.onLine(MISSION2.revealLine);this.spoke=2;this.active=false;this.hideHint();return true;}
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
  if(this.spoke===0&&this.time>=I.dialogue){this.spoke=1;this.onLine(MISSION2.openingLine);}
  if(this.spoke===1&&this.time>=I.reveal){this.spoke=2;this.onLine(MISSION2.revealLine);}
  if(this.time>=I.seconds){this.active=false;this.hideHint();}
 }
 // Camera pose for time t (also used by tests).
 pose(t,fleet=this.getFleetCenter()){
  const I=MISSION2.intro,z=MISSION2_ALLY_Z;
  const soldiersEye=new THREE.Vector3(9+t*.25,2.3,z-9),soldiersLook=new THREE.Vector3(-2,1.7,z+1);
  const fleetEye=new THREE.Vector3(2,12,z-16),fleetLook=fleet.clone().add(new THREE.Vector3(0,14,0)); // ships sit below the dialogue box
  if(t<I.turnAt)return {eye:soldiersEye,look:soldiersLook};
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
   const drones=this.energyEffects?Array.from({length:perfTradeoffs.fewerUnits?Math.ceil(scaledCount(MISSION2.bruisers)/2):scaledCount(MISSION2.bruisers)},(_,k)=>new DreadnoughtBruiser(scene,damage,options,{id:'mission2-carrier-bruiser-'+i+'-'+k,energyEffects:this.energyEffects})):[];
   this.carrierDrones.push(...drones);
   const ship=new Dreadnought(scene,damage,models[i],{getTargets:options.getTargets,trace:options.bruiser?.trace,redirect:options.drone?.redirect,visible:options.visible,
    groundHeight:options.groundHeight,rainLanding:options.pyroclastGround,getBuildingBoxes:options.mission2BuildingBoxes||options.titanBuildingBoxes,bounds,drones,
    onImpact:options.onDreadnoughtImpact,onDeath:options.bruiser?.onDeath,onEvent:()=>{},heroPowerScale:MISSION2.heroPowerScale});
   ship.id='evac-raider-dreadnought-'+(i+1);for(const d of drones)d.ground=(x,z)=>ship.impactGround(x,z);
   return {ship,spot,engaged:false,arrived:false};
  }):[];
  this.dreadnoughts=this.ships.map(s=>s.ship);
  this.members=this.carrierDrones.map(d=>d.b);this.flightDrones=[];
  this.intro=new Mission2Intro({getFleetCenter:()=>this.fleetCenter(),onLine:text=>this.showDialogue(text)});
  this.music=new MissionMusic('./audio/mecha-assault-run.mp3?v=1',{volume:.5});
  this.reset();
 }
 get bolts(){return this.carrierDrones.flatMap(d=>d.b.bolts||[]);}
 get started(){return this.phase!=='waiting';}
 reset(){
  this.music?.stop();this.phase='waiting';this.hero=null;this.result=null;this.reportIn=0;this.elapsed=0;this.tipIn=null;this.mopUp=false;
  this.banner?.remove();this.banner=null;this.dialogue?.remove();this.dialogue=null;this.intro?.stop();
  const walker=this.options.walker;
  if(walker){walker.dead=true;walker.root.visible=false;if(walker.combatUnit){walker.combatUnit.alive=false;walker.combatUnit.shapes=[];}}
  for(const s of this.ships||[]){s.ship.reset();s.engaged=false;s.arrived=false;this.placeApproach(s,0);s.ship.root.visible=false;}
  for(const d of this.carrierDrones||[])d.reset();this.energyEffects?.reset();
 }
 // Called when the player confirms a character: the fleet appears on the horizon and the opening plays.
 start(id,hero){
  this.hero=hero||null;
  if(this.phase!=='waiting')return false;
  this.phase='approach';this.elapsed=0;this.tipIn=null;this.mopUp=false;this.music.play();
  for(const s of this.ships){s.engaged=false;s.arrived=false;this.placeApproach(s,0);s.ship.root.visible=true;}
  this.intro.start();
  this.onEvent('Four Dreadnoughts are approaching the city from the north.');
  return true;
 }
 placeApproach(s,distance){
  const [x,z0,engage]=s.spot,z=Math.min(engage,z0+distance),ship=s.ship;
  const y=ship.stationHeight?.(x,z)??46;ship.root.position.set(x,y+Math.sin((this.elapsed||0)*.6+x)*.4,z);ship.root.rotation.set(0,0,0);
  ship.root.updateMatrixWorld(true);return z>=engage;
 }
 fleetCenter(){
  const live=this.ships.filter(s=>s.ship.root.visible);if(!live.length)return new THREE.Vector3(0,40,-380);
  const c=new THREE.Vector3();for(const s of live)c.add(s.ship.root.position);return c.multiplyScalar(1/live.length);
 }
 update(dt,time){
  this.time=time;this.intro.update(dt);
  if(this.phase==='waiting'){this.stepDialogue(dt);return;}
  this.elapsed+=dt;
  if(this.tipIn>0){this.tipIn-=dt;if(this.tipIn<=0){this.tipIn=null;this.showDialogue(MISSION2.tipLine);}}
  const targets=this.options.getTargets?.()||[];
  for(const s of this.ships){
   if(!s.arrived){
    if(s.ship.mode==='active'||!s.engaged){
     const arrived=this.placeApproach(s,this.elapsed*MISSION2.cruiseSpeed);s.ship.ship.setThrust?.(1,.15);
     // Once the cinematic ends every ship is damageable, still on its scripted approach (hold) until its engagement line.
     if(!s.engaged&&!this.intro.active){s.engaged=true;const p=s.ship.root.position;s.ship.spawn({x:p.x,z:p.z},0,{intro:'none',health:MISSION2.health});s.ship.hold=false;s.ship.scriptedFlight=true;this.placeApproach(s,this.elapsed*MISSION2.cruiseSpeed);}
     if(arrived&&s.engaged&&s.ship.mode==='active'){
      s.arrived=true;s.ship.hold=false;s.ship.scriptedFlight=false;
      if(this.ships.filter(o=>o.arrived).length===1){this.showDialogue('They’re in range — open fire!');this.tipIn=MISSION2.tipDelay;}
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
   if(this.enemiesLeft()>0){if(!this.mopUp){this.mopUp=true;this.tipIn=null;this.showDialogue(MISSION2.mopUpLine);}}
   else this.complete();
  }
  this.stepDialogue(dt);
  if(this.reportIn>0&&(this.reportIn-=dt)<=0)this.options.onMissionReport?.();
 }
 complete(){
  this.music?.stop(4);this.result='victory';this.phase='complete';this.onEvent('Mission complete — the Dreadnought fleet is destroyed.');
  this.showBanner('MISSION COMPLETE','The Dreadnought fleet is destroyed.');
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
 disable(unit){
  const s=this.ships.find(o=>o.ship.combatUnit===unit);if(s){s.ship.destroy();return true;}
  const drone=this.carrierDrones.find(d=>d.combatUnit===unit);if(drone){drone.destroy();return true;}
  return false;
 }
 syncWrecks(){for(const d of this.carrierDrones)d.syncWrecks?.();}
 waveAlerts(){return [];}
 getTarget(){return this.ships.find(s=>s.engaged&&s.ship.mode==='active')?.ship||this.carrierDrones.find(d=>d.combatUnit?.alive)||null;}
 playerUnit(){return Mission1Battle.prototype.playerUnit.call(this);}
 heroPosition(){const root=this.hero?.root||this.hero?.hero?.root;return root?new THREE.Vector3(root.position.x,0,root.position.z):new THREE.Vector3(MISSION2_HERO_START.x,0,MISSION2_HERO_START.z);}
 container(){return this.options.viewer||document.getElementById('viewport');}
 showDialogue(text){return Mission1Battle.prototype.showDialogue.call(this,text);}
 stepDialogue(dt){return Mission1Battle.prototype.stepDialogue.call(this,dt);}
 showBanner(title,subtitle){return Mission1Battle.prototype.showBanner.call(this,title,subtitle);}
 diagnostics(){return {mission:{phase:this.phase,result:this.result,intro:this.intro.active,ships:this.ships.map(s=>({engaged:s.engaged,mode:s.ship.mode,z:+s.ship.root.position.z.toFixed(1),health:s.ship.combatUnit?.health??null}))}};}
}
