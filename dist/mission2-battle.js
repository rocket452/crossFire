import * as THREE from './vendor/three.module.js';
import {sfx} from './sfx.js?v=r346x';
import {DreadnoughtBruiser} from './dreadnought-bruiser.js?v=r346x';
import {RaiderEnergyEffects} from './raider-energy-effects.js?v=r340x';
import {scaledCount} from './mission-difficulty.js?v=r340x';
import {Dreadnought} from './dreadnought.js?v=r346x';
import {MissionMusic} from './mission-music.js?v=r340x';
import {Mission1Battle} from './mission1-battle.js?v=r346x';
import {MissionDialogue} from './mission-dialogue.js?v=r341x';
import {MISSION2_MAP,MISSION2_ALLY_Z,MISSION2_HERO_START,mission2MovementBounds} from './mission2-map.js?v=r340x';
import {lodStep,perfTradeoffs} from './perf-tradeoffs.js?v=r340x';
import {buildHeavyMissile,flickerMissile,MissileSmoke,MISSILE_SCALE} from './mission2-missile.js?v=r340x';
import {segmentBoxFraction} from './combat-collision.js?v=r340x';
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
 missile:{first:10,interval:30,prep:5,speed:13,health:300},
 bunker:{x:0,z:-30,health:9000},
 reportDelay:10,
 // Soft collision between flying ships: closer than `radius` (flat, centre to centre; a hull is ~59 m long) they are
 // eased apart, harder the deeper the overlap, with a velocity nudge so their own steering does not pull them back in.
 separation:{radius:68,push:1.6,nudge:.9,maxSpeed:9}
});
const MISSION2_MISSILE_HIT_COLOR=new THREE.Color('#fff2c2');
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
   const drones=this.energyEffects?Array.from({length:perfTradeoffs.fewerUnits?Math.ceil(scaledCount(MISSION2.bruisers)/2):scaledCount(MISSION2.bruisers)},(_,k)=>new DreadnoughtBruiser(scene,damage,options,{id:'mission2-carrier-bruiser-'+i+'-'+k,energyEffects:this.energyEffects})):[];
   this.carrierDrones.push(...drones);
   const ship=new Dreadnought(scene,damage,models[i],{getTargets:options.getTargets,trace:options.bruiser?.trace,redirect:options.drone?.redirect,visible:options.visible,
    awareRange:MISSION2.awareRange,bunkerPoint:()=>this.bunker?.root.position,groundHeight:options.groundHeight,rainLanding:options.pyroclastGround,getBuildingBoxes:options.mission2BuildingBoxes||options.titanBuildingBoxes,bounds,drones,
    onImpact:options.onDreadnoughtImpact,onDeath:options.bruiser?.onDeath,onEvent:()=>{},heroPowerScale:MISSION2.heroPowerScale});
   ship.id='evac-raider-dreadnought-'+(i+1);for(const d of drones)d.ground=(x,z)=>ship.impactGround(x,z);
   return {ship,spot,engaged:false,arrived:false};
  }):[];
  for(const s of this.ships)s.bay=this.makeBay(s);
  this.dreadnoughts=this.ships.map(s=>s.ship);
  this.members=this.carrierDrones.map(d=>d.b);this.flightDrones=[];
  this.dialogue=options.dialogue||new MissionDialogue({host:options.viewer});this.bunker=this.makeBunker();this.missiles=[];this.nextMissile=MISSION2.missile.first;this.missileSequence=0;this.missileSmoke=new MissileSmoke(scene);this.random=options.random||Math.random;
  this.intro=new Mission2Intro({getFleetCenter:()=>this.fleetCenter(),getBunker:()=>this.bunker.root.position,onLine:text=>this.showDialogue(text)});
  this.music=new MissionMusic('./audio/mecha-assault-run.mp3?v=1',{volume:.5});
  this.reset();
 }
 get bolts(){return this.carrierDrones.flatMap(d=>d.b.bolts||[]);}
 get started(){return this.phase!=='waiting';}
 reset(){
  this.music?.stop();this.phase='waiting';this.hero=null;this.result=null;this.reportIn=0;this.elapsed=0;this.tipIn=null;this.mopUp=false;
  this.banner?.remove();this.banner=null;this.dialogue?.clear();this.intro?.stop();this.bunker?.reset();this.missiles?.forEach(m=>this.scene.remove(m.mesh));this.missiles=[];this.missileSmoke?.clear();this.nextMissile=MISSION2.missile.first;this.preparing=null;this.destroyedDreadnoughts=0;this.twoDownSpoken=false;
  const walker=this.options.walker;
  if(walker){walker.dead=true;walker.root.visible=false;if(walker.combatUnit){walker.combatUnit.alive=false;walker.combatUnit.shapes=[];}}
  for(const s of this.ships||[]){s.ship.reset();s.engaged=false;s.arrived=false;this.placeApproach(s,0);s.ship.root.visible=false;}
  for(const d of this.carrierDrones||[])d.reset();this.energyEffects?.reset();
 }
 // Called when the player confirms a character: the fleet appears on the horizon and the opening plays.
 start(id,hero){
  this.hero=hero||null;
  if(this.phase!=='waiting')return false;
  this.phase='approach';this.elapsed=0;this.missileWarned=false;this.nextMissile=MISSION2.missile.first;this.tipIn=null;this.mopUp=false;this.music.play();
  this.bunker.root.visible=true;this.bunker.showHud();this.bunker.updateHud();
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
  if(this.result){this.stepDialogue(dt);if(this.reportIn>0&&(this.reportIn-=dt)<=0)this.options.onMissionReport?.();return;}
  this.elapsed+=dt;
  this.updateMissiles(dt);
  if(this.tipIn>0){this.tipIn-=dt;if(this.tipIn<=0){this.tipIn=null;this.showDialogue(MissionDialogue.line('m2.tip'));}}
  const targets=this.options.getTargets?.()||[];
  for(const s of this.ships){
   if(!s.arrived){
    if(s.ship.mode==='active'||!s.engaged){
     const arrived=this.placeApproach(s,this.elapsed*MISSION2.cruiseSpeed);s.ship.ship.setThrust?.(1,.15);
     // Once the cinematic ends every ship is damageable, still on its scripted approach (hold) until its engagement line.
     if(!s.engaged&&!this.intro.active){s.engaged=true;const p=s.ship.root.position;s.ship.spawn({x:p.x,z:p.z},0,{intro:'none',health:MISSION2.health});s.ship.hold=false;s.ship.scriptedFlight=true;this.placeApproach(s,this.elapsed*MISSION2.cruiseSpeed);}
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
  return{root,health:MISSION2.bunker.health,maxHealth:MISSION2.bunker.health,hud:null,reset(){this.health=this.maxHealth;this.root.visible=false;this.hideHud();},showHud(){if(this.hud||typeof document==='undefined'||!document.createElement)return;const el=document.createElement('div');el.className='mission2-bunker-hud';el.innerHTML='<b>CIVILIAN EVACUATION BUNKER</b><span class="mission2-bunker-value"></span><i><em></em></i>'; (document.getElementById('viewport')||document.body).append(el);this.hud=el;},updateHud(){if(!this.hud)return;const pct=Math.max(0,this.health/this.maxHealth*100);this.hud.querySelector('em').style.width=pct+'%';this.hud.querySelector('.mission2-bunker-value').textContent=Math.ceil(pct)+'%';},hideHud(){this.hud?.remove();this.hud=null;}};
 }
 makeBay(s){
  const hull=s.ship.ship.hull,group=new THREE.Group();group.position.set(0,-.25,-6.72);group.rotation.x=-Math.PI/2;hull.add(group);
  const metal=new THREE.MeshStandardMaterial({color:'#252a4c',metalness:.85,roughness:.3}),steel=new THREE.MeshStandardMaterial({color:'#3d4478',metalness:.8,roughness:.28}),glow=new THREE.MeshBasicMaterial({color:'#ff2a9a',toneMapped:false});
  // Seat the bay into the Dreadnought's existing stern circle. The circle rim frames a rear-facing missile tube;
  // four iris petals uncover the opening so the launch hardware reads as part of the ship, not a top-deck add-on.
  const rim=new THREE.Mesh(new THREE.TorusGeometry(1.65,.16,8,32),steel);rim.position.y=.18;group.add(rim);
  const inner=new THREE.Mesh(new THREE.TorusGeometry(1.25,.08,6,32),glow);inner.position.y=.24;group.add(inner);
  const doors=Array.from({length:4},(_,i)=>{const a=i*Math.PI/2,hinge=new THREE.Group();hinge.position.set(Math.cos(a)*1.28,.24,-Math.sin(a)*1.28);hinge.rotation.y=a;group.add(hinge);const door=new THREE.Mesh(new THREE.BoxGeometry(1.3,.12,1.08),metal);door.position.x=-.65;hinge.add(door);const stripe=new THREE.Mesh(new THREE.BoxGeometry(.12,.035,.86),steel);stripe.position.set(-1.12,.08,0);hinge.add(stripe);return{hinge,side:1,angle:a};});
  const core=new THREE.Mesh(new THREE.CylinderGeometry(1.12,1.28,.22,16),metal);core.position.y=.05;group.add(core);
  const missile=buildHeavyMissile();missile.position.set(0,.3,0);group.add(missile);
  for(const f of missile.userData.flames)f.visible=false;missile.userData.halo.visible=false;   // no exhaust while it sits in the bay
  missile.visible=false;
  return{group,doors,missile,ship:s.ship};
 }
 updateMissiles(dt){
  const M=MISSION2.missile;
  this.missileSmoke.update(dt);
  if(!this.preparing&&this.elapsed>=this.nextMissile){const eligible=this.ships.filter(s=>s.bay&&s.ship.mode==='active'&&s.ship.combatUnit?.alive);this.nextMissile+=M.interval;if(eligible.length){const chosen=eligible[Math.min(eligible.length-1,Math.floor(this.random()*eligible.length))];this.preparing={bay:chosen.bay,time:0,unit:chosen.ship.combatUnit};this.preparing.bay.missile.visible=true;}}
  if(this.preparing){const p=this.preparing;p.time+=dt;const k=Math.min(1,p.time/M.prep);for(const d of p.bay.doors)d.hinge.rotation.y=d.angle+d.side*k*.9;p.bay.missile.position.y=.3+k*3.2;if(!p.unit.alive||p.bay.ship.mode!=='active'){p.bay.missile.visible=false;p.bay.doors.forEach(d=>d.hinge.rotation.y=d.angle);this.preparing=null;}else if(p.time>=M.prep){p.bay.group.updateWorldMatrix(true,false);const pos=p.bay.group.localToWorld(new THREE.Vector3(0,3.5,0));const mesh=buildHeavyMissile(),materials=[];mesh.traverse(o=>{if(!o.isMesh)return;o.material=Array.isArray(o.material)?o.material.map(m=>m.clone()):o.material.clone();for(const m of [].concat(o.material))if(m.color)materials.push({material:m,color:m.color.clone()});});mesh.position.copy(pos);const dir=new THREE.Vector3(MISSION2.bunker.x-pos.x,0,MISSION2.bunker.z-pos.z).normalize();mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),dir);this.scene.add(mesh);const missile={id:'mission2-bunker-missile-'+(++this.missileSequence),alive:true,health:M.health,position:mesh.position,previous:mesh.position.clone(),direction:dir,mesh,materials,radius:1.05,age:0,hitFlash:0,scale:1};this.missiles.push(missile);p.bay.missile.visible=false;p.bay.doors.forEach(d=>d.hinge.rotation.y=d.angle);this.preparing=null;this.onEvent('Dreadnought launched a heavy missile at the evacuation bunker!');sfx.play('missileAlarm',{volume:1,priority:true});if(!this.missileWarned){this.missileWarned=true;this.showDialogue(MissionDialogue.line('m2.missile.first'));}}}
  for(const m of this.missiles){if(!m.alive)continue;m.previous.copy(m.position);m.age+=dt;m.hitFlash=Math.max(0,m.hitFlash-dt);for(const entry of m.materials||[])entry.material.color.copy(entry.color).lerp(MISSION2_MISSILE_HIT_COLOR,Math.min(1,m.hitFlash/.16));m.scale=1+(MISSILE_SCALE-1)*Math.min(1,m.age/1.5);m.mesh.scale.setScalar(m.scale*(1+m.hitFlash*.35));m.radius=1.05*m.scale;flickerMissile(m.mesh,this.elapsed+m.age);const target=new THREE.Vector3(MISSION2.bunker.x,3.5,MISSION2.bunker.z),want=target.sub(m.position).normalize();m.direction.lerp(want,Math.min(1,dt*.45)).normalize();m.position.addScaledVector(m.direction,M.speed*dt);m.mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),m.direction);this.missileSmoke.emit(m,m.position.clone().addScaledVector(m.direction,-.5*m.scale),M.speed*dt,m.scale);if(m.position.distanceTo(new THREE.Vector3(MISSION2.bunker.x,3.5,MISSION2.bunker.z))<8){m.alive=false;this.scene.remove(m.mesh);this.bunker.health=Math.max(0,this.bunker.health-1800);this.bunker.updateHud();this.onEvent('Heavy missile struck the civilian bunker!');if(this.bunker.health<=0)this.failBunker();}}
 }
 traceMissile(from,to,radius=0){let best=null;for(const m of this.missiles){if(!m.alive)continue;const center=m.position.clone().addScaledVector(m.direction,4),previous=m.previous.clone().addScaledVector(m.direction,4),rotation=m.mesh.quaternion,half={x:m.radius,y:4.1,z:m.radius},t=segmentBoxFraction(from,to,center,half,rotation,radius,previous);if(t!==null&&(!best||t<best.t))best={kind:'missile',missile:m,t,point:{x:from.x+(to.x-from.x)*t,y:from.y+(to.y-from.y)*t,z:from.z+(to.z-from.z)*t}};}return best;}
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
  const s=this.ships.find(o=>o.ship.combatUnit===unit);if(s){s.ship.destroy();this.destroyedDreadnoughts++;if(this.destroyedDreadnoughts===2&&!this.twoDownSpoken){this.twoDownSpoken=true;this.dialogue.play([MissionDialogue.line('m2.two-down.1'),MissionDialogue.line('m2.two-down.2',{delay:4})]);}return true;}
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
