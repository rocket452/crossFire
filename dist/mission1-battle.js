import * as THREE from './vendor/three.module.js';
import {MissionEnemyWaves} from './mission-enemy-waves.js?v=flare-1';
import {EvacRaiderSquad} from './evac-raider-squad.js?v=flare-1';
import {CombatDrone} from './combat-drone.js?v=flare-1';
import {COMBAT_DRONE} from './combat-drone-config.js?v=r378x';
import {AstraRonin} from './astra-ronin.js?v=flare-1';
import {BeamInFX} from './beam-in-fx.js?v=r378x';
import {Skitter} from './skitter.js?v=flare-1';
import {SKITTER} from './skitter-config.js?v=521';
import {mission1MovementBounds} from './evac-city-map.js?v=tall-lane';
import {EVACUATION_LANDING as center} from './evacuation-config.js?v=compact-evac-237';
import {MissionMusic} from './mission-music.js?v=flare-1';
import {MissionDialogue} from './mission-dialogue.js?v=mission2-shield-dialogue-1';
import {scaledCount} from './mission-difficulty.js?v=merge-1';
import {MissionCheckpoints} from './mission-checkpoints.js?v=ckpt-1';
import {perfTradeoffs,lodStep} from './perf-tradeoffs.js?v=r378x';

// Mission 1 — an EDF-style city battle. The Siege Walker stands in the middle of the district with Bruisers and
// Combat Drones, already fighting an allied force of tanks, soldiers and helicopters. The player joins from far away.
// Phase 1: defeat the Walker, the Bruisers and the Drones. Phase 2: an Astra Ronin with more Bruisers, Drones and
// The Skitters no longer come; two lines of Bruisers come straight for the player while the allies keep fighting. Defeat that force to win.
export const MISSION1=Object.freeze({
 reportDelay:4,bastionDelay:8,musicFadeSeconds:3,bastionMusicSwell:22,dialogueSeconds:5.5,postRollSeconds:14.5,bastionFadeExtra:3,
 // Seconds the field must stay clear before the next phase starts (so a last wreck does not flicker the state).
 clearDelay:2.5,firstClearLineDelay:2,openingDelay:.6,
 // Breathing room after the Walker force falls before the second force is spawned.
 reinforceDelay:10,
 // Phase 1 enemies, on the 24 m street grid around the Walker at the origin: [x, z] and drones [x, z, altitude].
 bruisers:[[-24,-24],[24,-24],[-24,0],[24,0],[0,-36],
  // Extra spots filled only on Zero Hour (more Bruisers), so the added ones do not stack on the first five.
  [-48,-12],[48,-12],[-24,-48],[24,-48]],
 basicBruisers:5,
 // spread across the street and down the length of the map (was a tight cluster 24-36 m apart; the map is only +-72 m wide)
 drones:[[-58,-24,34],[58,-64,38],[0,-104,44],[-48,-144,40],
  // Extra drones for Zero Hour.
  [40,-84,36],[-30,-60,42]],
 basicDrones:4,
 // Phase 2 arrives from the far northern edge of the map (see `corridor`).
 reinforcements:{bruisers:8,drones:4,skitters:0,minDistance:120,maxDistance:250,standoff:16,
  // The march from the north edge is ~460 m, so the Bruisers move at near the Ronin's speed (8 m/s) instead of the 3.2 m/s boulevard march.
  bruiserSpeed:7.5},
 // The second force spawns at the north edge of the map (z = bounds.minZ + edgeInset), on the clear lane through the middle of the city.
 corridor:{x:0,edgeInset:3,perRow:4,rowSpacing:7,bruiserSpread:9,skitterSpread:8},
 ronin:{health:3900,swordDamage:16,overheadDamage:24,dashDamage:22,waveDamage:12,initialDelay:2.5,guardInitialDelay:6,flightStartRange:90},
 standoff:16
});

// The phase machine, kept free of scene objects so it can be tested on its own.
export class Mission1Flow {
 constructor({clearDelay=MISSION1.clearDelay,reinforceDelay=MISSION1.reinforceDelay}={}){this.clearDelay=clearDelay;this.reinforceDelay=reinforceDelay;this.reset();}
 reset(){this.phase='waiting';this.timer=0;this.elapsed=0;}
 start(){if(this.phase==='waiting'){this.phase='battle';this.timer=0;this.elapsed=0;return true;}return false;}
 // Returns 'reinforce' once phase 1 has stayed clear, 'complete' once phase 2 has, otherwise null.
 step(dt,{firstAlive=false,secondSpawned=false,secondAlive=false}={}){
  if(this.phase==='waiting'||this.phase==='complete')return null;
  this.elapsed+=dt;
  const alive=this.phase==='battle'?firstAlive:(!secondSpawned||secondAlive);
  if(alive){this.timer=0;return null;}
  this.timer+=dt;
  if(this.timer<(this.phase==='battle'?this.reinforceDelay:this.clearDelay))return null;
  this.timer=0;
  if(this.phase==='battle'){this.phase='reinforcements';return 'reinforce';}
  this.phase='complete';return 'complete';
 }
}

const streetStep=24;
const streetAxis=(min,max)=>Array.from({length:Math.floor(max/streetStep)-Math.ceil(min/streetStep)+1},(_,i)=>(Math.ceil(min/streetStep)+i)*streetStep);
const bounds=mission1MovementBounds(8);
const streetX=streetAxis(bounds.minX,bounds.maxX),streetZ=streetAxis(bounds.minZ,bounds.maxZ);
const flat=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);

export class Mission1Battle extends MissionEnemyWaves {
 constructor(scene,damage,options){
  // Performance switch 8a (fewer units): about half of each enemy group, read when the mission loads.
  const fewer=perfTradeoffs.fewerUnits,half=n=>fewer?Math.ceil(n/2):n;
  // Zero Hour fields more Bruisers and Drones (mission-difficulty.js `enemies`); "fewer units" then halves the result.
  const nB=Math.min(MISSION1.bruisers.length,scaledCount(MISSION1.basicBruisers)),nD=Math.min(MISSION1.drones.length,scaledCount(MISSION1.basicDrones));
  super(scene,damage,{...options,formationSize:half(nB),droneCount:half(nD),droneBounds:mission1MovementBounds(4)});
  this.options=options;this.damage=damage;this.scene=scene;this.flow=new Mission1Flow();this.checkpoints=new MissionCheckpoints();this.dialogue=options.dialogue||new MissionDialogue({host:options.viewer});this.music=new MissionMusic('./audio/hyperchrome-assault.mp3?v=1',{volume:.5});this.bastionMusic=new MissionMusic('./audio/iron-seraph-clash.mp3?v=1',{volume:.55});this.taken=[];
  const R={...MISSION1.reinforcements,bruisers:half(scaledCount(MISSION1.reinforcements.bruisers)),drones:half(scaledCount(MISSION1.reinforcements.drones))};
  this.reinforcements=new EvacRaiderSquad(scene,damage,{
   ...options.bruiser,idPrefix:'mission-reinforcement',landing:center,count:R.bruisers,lanes:[-4,4],stopZ:center.z,
   label:'the district edge',getHelicopter:()=>null,getTargets:options.getTargets
  });
  this.reinforcementDrones=Array.from({length:R.drones},(_,i)=>new CombatDrone(scene,damage,{
   ...options.drone,id:'combat-drone-mission-reinforcement-'+i,bounds:mission1MovementBounds(4),onEvent:options.onEvent
  }));
  this.beamIn=new BeamInFX(scene);
  this.ronin=new AstraRonin(scene,damage,{...options.bruiser,id:'mission-astra-ronin',hunter:true,heroPriority:true,rallyPoint:new THREE.Vector3(0,.1,30),vanguardModel:options.vanguardModel,texturedModel:options.roninTexturedModel,config:MISSION1.ronin,
   getTargets:options.getTargets,getBuildings:()=>options.buildings||[],onBuildingStrike:options.onRoninBuildingStrike,isMireguardPathClear:options.roninPathClear,
   energyEffects:this.bruisers.energyEffects,arena:{movementBounds:bounds,dashBounds:bounds},
   navigationNodes:streetX.flatMap(x=>streetZ.map(z=>({x,z}))),onEvent:()=>{}});
  this.skitters=Array.from({length:R.skitters},(_,i)=>new Skitter(scene,damage,{...options.bruiser,id:'mission-skitter-'+i,config:{...SKITTER,heroRange:Infinity},
   getTargets:options.getTargets,getBuildingBoxes:options.skitterBuildingBoxes||(()=>[]),groundHeight:options.groundHeight||(()=>.1),bounds,
   peers:()=>this.skitters,energyEffects:this.bruisers.energyEffects,onEvent:()=>{}}));
  for(const skitter of this.skitters)skitter.selectTarget=()=>{skitter.target=this.playerUnit();skitter.targetGrace=1;return skitter.target;};
  for(const member of this.reinforcements.members)member.moveSpeed=R.bruiserSpeed;
  this.phase1Members=this.bruisers.members;
  this.members=[...this.bruisers.members,...this.reinforcements.members];
  for(const [i,member] of this.bruisers.members.entries())this.place(member,MISSION1.bruisers[i%MISSION1.bruisers.length],false);
  this.reset();
 }
 get bolts(){return [...this.bruisers.bolts,...this.reinforcements.bolts];}
 get phase(){return this.flow.phase;}
 get started(){return this.flow.phase!=='waiting';}
 reset(){
  super.reset?.();this.checkpoints?.reset();
  this.music?.stop();this.bastionMusic?.stop();
  this.flow?.reset();this.dialogue?.clear();this.postRollOverlay?.remove();this.postRollOverlay=null;this.postRollElapsed=0;this.postRollReported=false;this.walkerWasAlive=false;this.walkerDefeatSpoken=false;this.firstClearElapsed=0;this.taken=[];this.hero=null;this.secondSpawned=false;this.bastionReleased=false;this.bastionIn=0;this.announced=false;this.reportIn=0;this.result=null;this.banner?.remove();this.banner=null;
  this.reinforcements?.reset();
  for(const drone of this.reinforcementDrones||[])drone.reset();
  this.beamIn?.clear();
  this.ronin?.reset();
  for(const skitter of this.skitters||[])skitter.reset();
  if(this.bruisers)for(const [i,member] of this.bruisers.members.entries())this.place(member,MISSION1.bruisers[i%MISSION1.bruisers.length],false);
 }
 // Called when the player confirms a character: the fight is already on, so everything spawns at once.
 start(id,hero){
  this.hero=hero||null;
  if(!this.flow.start())return false;
  this.walkerWasAlive=!!this.options.walker?.combatUnit?.alive;this.walkerDefeatSpoken=false;
  this.music.play();
  this.taken=[];
  for(const [i,member] of this.bruisers.members.entries())this.place(member,MISSION1.bruisers[i%MISSION1.bruisers.length],false);
  this.bruisers.spawn();
  for(const [i,{actor}] of this.drones.entries()){const [x,z,y]=MISSION1.drones[i%MISSION1.drones.length];actor.spawn({x:THREE.MathUtils.clamp(x*(this.options.spread||1),bounds.minX,bounds.maxX),y,z:THREE.MathUtils.clamp(z*(this.options.spread||1),bounds.minZ,bounds.maxZ)});actor.ingress=null;}
  this.onEvent('Robots are attacking! Help the allied force.');
  this.showDialogue(MissionDialogue.line('m1.opening'));
  return true;
 }
 // Restart from a checkpoint (mission-checkpoints.js): called right after start(), it fast-forwards the battle.
 // The phase-1 force (Walker, Bruisers, Drones) is removed; allied units and destroyed buildings are not restored.
 resume(id){
  if(id!=='walker'&&id!=='reinforcements')return false;
  const walker=this.options.walker;
  // `broken` skips the collapse animation: the Walker is already a hidden wreck when the mission resumes.
  if(walker){walker.dead=true;walker.broken=true;walker.deathPose??={y:0,chest:0,head:0,thigh:0,shin:0};walker.root.visible=false;if(walker.combatUnit){walker.combatUnit.alive=false;walker.combatUnit.shapes=[];}}
  for(const m of this.bruisers.members)try{m.reset?.();}catch{}
  for(const {actor} of this.drones)try{actor.reset?.();}catch{}
  this.walkerWasAlive=true;this.walkerDefeatSpoken=true;this.dialogue?.clear();
  if(id==='walker'){this.flow.phase='reinforcements';this.spawnReinforcements();return true;}
  // 'reinforcements': the Ronin wave is already beaten; go straight to the quiet before the Bastion's dropship.
  this.flow.phase='complete';this.secondSpawned=true;this.secondForceDefeated();this.bastionIn=Math.min(this.bastionIn||0,3);
  return true;
 }
 // Each Bruiser walks to a firing position short of its nearest target and shoots whatever it can see.
 place(member,at,player,spread=true){
  const k=spread?(this.options.spread||1):1,spot=this.options.openSpot?.(at[0]*k,at[1]*k,this.taken)||{x:at[0]*k,z:at[1]*k};this.taken.push(spot);
  member.spawnPosition={x:spot.x,y:.1,z:spot.z};member.reset?.();
  member.objective=()=>this.advance(member,player);
 }
 focus(origin,preferPlayer){
  const targets=(this.options.getTargets?.(origin)||[]).filter(u=>u.alive&&!u.dashPhased&&u.shapes?.length);
  if(preferPlayer){const unit=this.playerUnit();if(unit)return unit.shapes[0].center;}
  let best=null,bestD=Infinity;
  for(const u of targets){const c=u.shapes[0].center,d=flat(origin,c);if(u.kind==='hero'&&d>110)continue;if(d<bestD){best=c;bestD=d;}}
  return best||this.heroPosition();
 }
 advance(member,player){
  const pos=member.root.position,target=this.focus(pos,player),dx=pos.x-target.x,dz=pos.z-target.z,d=Math.hypot(dx,dz)||1,gap=MISSION1.standoff;
  if(d<=gap+1.5)return new THREE.Vector3(pos.x,.1,pos.z);
  return new THREE.Vector3(target.x+dx/d*gap,.1,target.z+dz/d*gap);
 }
 playerUnit(){
  const units=this.options.getTargets?.()||[],hero=this.hero;
  return units.find(u=>u.alive&&u.shapes?.length&&hero&&(u.entity===hero||u.entity?.player===hero||(hero.root&&u.entity?.root===hero.root)))||units.find(u=>u.alive&&u.kind==='hero'&&u.shapes?.length)||null;
 }
 // The player's position: their combat unit when it is listed, otherwise the controller's root, otherwise the start.
 heroPosition(){
  const unit=this.playerUnit(),c=unit?.shapes?.[0]?.center;if(c)return new THREE.Vector3(c.x,0,c.z);
  const root=this.hero?.root||this.hero?.hero?.root;return root?new THREE.Vector3(root.position.x,0,root.position.z):new THREE.Vector3(0,0,96);
 }
 // ---- phase 2
 spots(count,minDistance,maxDistance){
  const hero=this.heroPosition(),o=this.options,out=[];
  const all=streetX.flatMap(x=>streetZ.map(z=>new THREE.Vector3(x,.12,z))).filter(p=>{const d=flat(p,hero);return d>=minDistance&&d<=maxDistance&&(o.openStreet?.(p)??true);});
  for(let i=all.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[all[i],all[j]]=[all[j],all[i]];}
  for(const p of all){if(out.every(q=>flat(p,q)>=14))out.push(p);if(out.length>=count)break;}
  // Fall back to the farthest streets rather than failing to spawn.
  if(out.length<count){const far=streetX.flatMap(x=>streetZ.map(z=>new THREE.Vector3(x,.12,z))).sort((a,b)=>flat(b,hero)-flat(a,hero));for(const p of far){if(out.length>=count)break;if(!out.includes(p))out.push(p);}}
  return out;
 }
 // Phase 2 arrives together from the far map edge at the end of the cleared northern corridor, behind the Walker's street:
 // the Ronin stands at the very edge and his escorts form up in rows just ahead of him.
 corridorSpots(count,rowSpacing,spread,firstRow=1){
  const C=MISSION1.corridor,out=[];
  for(let k=0;k<count;k++){const row=firstRow+Math.floor(k/C.perRow),col=k%C.perRow,cols=Math.min(C.perRow,count-(row-firstRow)*C.perRow),x=C.x+(col-(cols-1)/2)*spread;
   out.push({x:THREE.MathUtils.clamp(x,bounds.minX,bounds.maxX),z:THREE.MathUtils.clamp(bounds.minZ+C.edgeInset+row*rowSpacing,bounds.minZ,bounds.maxZ)});}
  return out;
 }
 // Where the Astra Ronin beams in (the north edge): the Bastion's laser walls sweep toward it.
 roninEdge(){const C=MISSION1.corridor;return {x:C.x,z:bounds.minZ+C.edgeInset};}
 spawnReinforcements(){
  const R=MISSION1.reinforcements,C=MISSION1.corridor;
  const ronin=this.ronin,edge={x:C.x,z:bounds.minZ+C.edgeInset};ronin.spawnPosition={x:edge.x,y:.1,z:edge.z};ronin.reset();ronin.spawn();this.beamIn.spawn({x:edge.x,y:0,z:edge.z},{radius:3.6});
  const bruiserSpots=this.corridorSpots(this.reinforcements.members.length,C.rowSpacing,C.bruiserSpread,1);
  this.reinforcements.members.forEach((member,k)=>{const s=bruiserSpots[k];this.place(member,[s.x,s.z],true,false);this.beamIn.spawn({x:s.x,y:0,z:s.z},{radius:2.4});});
  this.reinforcements.spawn();
  const skitterSpots=this.corridorSpots(this.skitters.length,C.rowSpacing*.8,C.skitterSpread,3);
  this.skitters.forEach((skitter,k)=>{const s=skitterSpots[k];skitter.spawnPosition={x:s.x,y:0,z:s.z};skitter.reset();skitter.spawn();
   skitter.target=this.playerUnit();skitter.pounceCooldown=1.5;{const h=this.heroPosition();skitter.heading.set(h.x-s.x,0,h.z-s.z).normalize();}});
  // The drones hover in one level line across the corridor, like the Bruisers' rows, just behind them.
  {const n=this.reinforcementDrones.length;for(const [i,drone] of this.reinforcementDrones.entries()){const x=C.x+(i-(n-1)/2)*C.bruiserSpread;const at={x:THREE.MathUtils.clamp(x,bounds.minX,bounds.maxX),y:COMBAT_DRONE.flight.altitude+22,z:bounds.minZ+C.edgeInset+2};drone.spawn(at);this.beamIn.spawn({x:at.x,y:at.y-6,z:at.z},{radius:2.6});}}
 // The player's camera swings round to the edge where he appears (he is outlined through the buildings).
 this.options.onRoninSpawn?.(new THREE.Vector3(edge.x,2.5,edge.z));
 this.secondSpawned=true;
  this.onEvent('Reinforcements! An Astra Ronin, two lines of Bruisers and Drones are coming for you.');
  this.showDialogue(MissionDialogue.line('m1.reinforcements'));
 }
 firstAlive(){
  const walker=this.options.walker;
  return !!walker?.combatUnit?.alive||this.bruisers.members.some(m=>m.combatUnit?.alive)||this.flightDrones.some(d=>d.spawned&&d.combatUnit?.alive);
 }
 secondAlive(){
  return !!this.ronin.combatUnit?.alive||this.reinforcements.members.some(m=>m.combatUnit?.alive)||this.reinforcementDrones.some(d=>d.spawned&&d.combatUnit?.alive)||this.skitters.some(s=>s.spawned&&s.combatUnit?.alive);
 }
 update(dt,time){
  this.time=time;
  this.beamIn?.update(dt);
  if(!this.started)return;
  // 'How... how did I get here?' waits until the whole first force (Walker, Bruisers, Drones) is down, then MISSION1.firstClearLineDelay seconds.
  if(this.firstAlive()){this.walkerWasAlive=true;this.firstClearElapsed=0;}else if(this.walkerWasAlive&&!this.walkerDefeatSpoken){this.firstClearElapsed=(this.firstClearElapsed||0)+dt;if(this.firstClearElapsed>=MISSION1.firstClearLineDelay){this.walkerDefeatSpoken=true;this.showDialogue(MissionDialogue.line('m1.walkerDown'));}}
  this.bruisers.update(dt,time);this.reinforcements.update(dt,time);
  const targets=this.getTargets();
  // Performance switch 4 (distant unit LOD) can skip far units for a frame; lodStep hands them the skipped time later.
  for(const drone of [...this.flightDrones,...this.reinforcementDrones])if(drone.spawned){const step=lodStep(drone,dt);if(step)drone.update(step,targets);}
  if(this.ronin.spawned)this.ronin.update(dt,time);
  for(const skitter of this.skitters)if(skitter.spawned){const step=lodStep(skitter,dt);if(step)skitter.update(step,time);}
  const event=this.flow.step(dt,{firstAlive:this.firstAlive(),secondSpawned:this.secondSpawned,secondAlive:this.secondSpawned&&this.secondAlive()});
  if(event==='reinforce'){this.checkpoints?.reach('walker','Siege Walker destroyed');this.spawnReinforcements();}
  else if(event==='complete'){if(this.options.hasBastion)this.checkpoints?.reach('reinforcements','Reinforcement wave defeated');this.secondForceDefeated();}
  // A breather after the second force falls, then the Bastion's dropship is called in.
  if(this.bastionIn>0&&(this.bastionIn-=dt)<=0)this.releaseBastion();
  // The Bastion is the last stage: the mission ends when it falls.
  if(this.bastionReleased&&!this.result&&this.options.bastionDefeated?.())this.complete('The Bastion is destroyed.');
  this.stepDialogue(dt);this.updatePostRoll(dt);
  if(this.reportIn>0&&(this.reportIn-=dt)<=0)this.options.onMissionReport?.();
 }
 // The second force is down. With a Bastion transport available (the same drop-in cinematic as Wave Defense), it is called
 // in to the Walker's wreck and the mission continues until it is destroyed.
 secondForceDefeated(){
  // The Ronin wave is beaten: the battle track fades out and a few seconds of quiet follow before the Bastion's theme.
  if(this.options.hasBastion){this.music.stop(MISSION1.musicFadeSeconds);this.bastionIn=MISSION1.bastionDelay;return;}
  this.complete('The second force is defeated.');
 }
 releaseBastion(){
  // The Bastion's theme starts here, silent, and swells over the dropship's approach (about 17 s to touch-down).
  this.bastionMusic.play({fadeIn:MISSION1.bastionMusicSwell});
  this.bastionIn=0;this.bastionReleased=true;this.onEvent('Heavy transport inbound · Bastion reinforcement detected.');
  this.showDialogue(MissionDialogue.line('m1.bastion'));
 }
 complete(subtitle='The second force is defeated.'){
  this.music?.stop(4);this.bastionMusic?.stop(4);
  this.result='victory';this.onEvent('Mission complete — the city is secure.');this.options.onMissionComplete?.();this.reportIn=0;this.postRollElapsed=0;this.postRollReported=false;this.dialogue?.clear();
  const parent=this.container();if(parent){this.postRollOverlay=document.createElement('div');this.postRollOverlay.className='mission1-post-roll';this.postRollOverlay.setAttribute('aria-hidden','true');parent.append(this.postRollOverlay);}
  this.dialogue.play([MissionDialogue.line('m1.after.1',{delay:3}),MissionDialogue.line('m1.after.2',{delay:3}),MissionDialogue.line('m1.after.3',{delay:3})]);
  this.showBanner('MISSION COMPLETE',subtitle);
 }
 // ---- HUD
 container(){return this.options.viewer||document.getElementById('viewport');}
 showDialogue(line,speaker='UNIT 0262'){this.dialogue?.show(typeof line==='string'?{speaker,text:line,seconds:MISSION1.dialogueSeconds}:{seconds:MISSION1.dialogueSeconds,...line});}
 stepDialogue(dt){if(this.dialogue)this.dialogue.skippable=!!this.result;this.dialogue?.update(dt);}
 updatePostRoll(dt){if(!this.postRollOverlay||this.postRollReported)return;this.postRollElapsed+=dt;const extra=this.options.hasBastion?MISSION1.bastionFadeExtra:0;if(this.postRollElapsed>=1.5+extra-1e-8){this.banner?.remove();this.banner=null;this.postRollOverlay.classList.add('is-fading');}if(this.postRollElapsed>=MISSION1.postRollSeconds+extra-1e-8){this.postRollReported=true;this.postRollOverlay.remove();this.postRollOverlay=null;this.options.onMissionReport?.();}}
 showBanner(title,subtitle){
  const parent=this.container();if(!parent)return;this.banner?.remove();
  const box=document.createElement('div');box.className='mission-banner';box.innerHTML='<b></b><span></span>';
  box.querySelector('b').textContent=title;box.querySelector('span').textContent=subtitle;parent.append(box);this.banner=box;
 }
 // ---- shared enemy bookkeeping
 disable(unit){
  if(unit===this.ronin.combatUnit){this.ronin.destroy();return true;}
  const skitter=this.skitters.find(s=>s.combatUnit===unit);if(skitter){skitter.destroy();return true;}
  const drone=this.reinforcementDrones.find(d=>d.combatUnit===unit);if(drone){drone.destroy();return true;}
  if(this.reinforcements.disable(unit))return true;
  return super.disable(unit);
 }
 syncWrecks(){
  super.syncWrecks();this.reinforcements.syncWrecks();this.ronin.syncWrecks?.();
  for(const drone of this.reinforcementDrones)drone.syncWrecks();
 }
 waveAlerts(){return [];}
 getTarget(){return super.getTarget()||this.reinforcements.getTarget();}
 diagnostics(){
  return {...super.diagnostics(),mission:{phase:this.phase,bastionReleased:!!this.bastionReleased,result:this.result,firstAlive:this.firstAlive(),secondSpawned:this.secondSpawned,secondAlive:this.secondSpawned&&this.secondAlive()}};
 }
}
