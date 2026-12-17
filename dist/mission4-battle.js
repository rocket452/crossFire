import * as THREE from './vendor/three.module.js';
import {WAVE_DEFENSE_BOUNDS,RELAY} from './wave-defense.js?v=r378x';
import {DefenseRocket,EVAC_ROCKET} from './defense-rocket.js?v=427';
import {Mireguard} from './mireguard.js?v=merge-1';
import {Skitter} from './skitter.js?v=r378x';
import {SKITTER} from './skitter-config.js?v=521';
import {TitanBoss} from './titan.js?v=pinwheel-1';
import {BeamInFX} from './beam-in-fx.js?v=r378x';
import {RaiderEnergyEffects} from './raider-energy-effects.js?v=r378x';
import {cloneSkinned} from './humanoid-character.js?v=r378x';
import {MissionMusic} from './mission-music.js?v=r378x';
import {MissionDialogue} from './mission-dialogue.js?v=mission2-shield-dialogue-1';

// Mission 4 — Last Lift. The wave-defense map and rocket, with a different enemy script: packs of three Mireguards walk in
// from random angles toward the rocket, Skitters climb in from the map edges and hunt the player, and once the timer runs
// out and the rocket has lifted off, one to four TITAN-06 units beam down based on difficulty.
export const MISSION4=Object.freeze({
 music:'./audio/mission4-theme.mp3?v=1',
 prepSeconds:4,
 defendSeconds:150,                                // the rocket lifts off when this runs out
 mireguards:{headFlinchCooldown:4,aggro:90,rocketRange:.5,pool:15,size:3,first:6,gap:22,gapMin:12,gapShrink:1.5,cap:9,minRadius:140,maxRadius:175,edgeSpacing:14,walkSpeed:7,standoff:16,recycle:10},
 skitters:{pool:6,first:18,gap:12,gapMin:6.5,gapShrink:.6,cap:4,edgeInset:6,health:.8,recycle:6},
 titans:{count:4,ring:59.5,telegraph:2.5,health:2600,heroPowerScale:10,speedScale:1},
 victoryDelay:9
});
const TAU=Math.PI*2;
const TITAN_COUNT_BY_DIFFICULTY=Object.freeze({easy:1,normal:2,hard:3,'zero-hour':4});
const bounds=WAVE_DEFENSE_BOUNDS;
const centre=new THREE.Vector3(RELAY.x,0,RELAY.z);

const relayFlashSeconds=.24;
export class Mission4Battle {
 constructor(scene,damage,options){
  Object.assign(this,{scene,damage,options,onEvent:options.onEvent||(()=>{}),getTargets:options.getTargets,walker:options.walker});
  this.dialogue=options.dialogue||new MissionDialogue({host:options.viewer});
  this.music=new MissionMusic(MISSION4.music,{volume:.5});
  // The rocket and its relay unit are the wave-defense ones, but this mission needs no Bruiser squads or drones.
  this.members=[];this.flightDrones=[];this.drones=[];this.alerts=[];this.upgrades=new Set();this.upgradePending=false;this.wave=1;this.group=0;
  this.rocket=new DefenseRocket(scene,RELAY);
  this.relay=damage.add(RELAY.id,'structure',{root:this.rocket.root,evac:true},EVAC_ROCKET.health);
  this.relay.shapes=this.rocket.shapes;
  this.activeTitanCount=0;
  const K=MISSION4;
  this.energy=new RaiderEnergyEffects(scene);this.beamIn=new BeamInFX(scene);
  const common={...options.bruiser,getBuildings:()=>options.buildings||[],isMireguardPathClear:options.roninPathClear,isPathClear:options.roninPathClear||(()=>true),energyEffects:this.energy,onEvent:()=>{},bounds};
  this.mireguards=Array.from({length:K.mireguards.pool},(_,i)=>{
   const unit=new Mireguard(scene,damage,{...common,id:'mission4-mireguard-'+i,config:{walkSpeed:K.mireguards.walkSpeed,flinchDamage:Infinity,headFlinchCooldown:K.mireguards.headFlinchCooldown},getTargets:origin=>this.mireguardTargets(origin,unit)});
   unit.sensesHero=()=>true;   // awareness is just the aggro radius, not the front-facing vision cone
   unit.wander=dt=>this.marchToRocket(unit,dt);
   unit.arena={movementBounds:{...bounds},dashBounds:{...bounds}};   // Mireguard otherwise clamps to the +-112 m Combat Testing arena
   return unit;
  });
  this.skitters=Array.from({length:K.skitters.pool},(_,i)=>new Skitter(scene,damage,{...options.bruiser,id:'mission4-skitter-'+i,config:{...SKITTER,heroRange:Infinity,health:Math.round(SKITTER.health*K.skitters.health)},
   getTargets:options.getTargets,getBuildingBoxes:options.skitterBuildingBoxes||(()=>[]),groundHeight:options.groundHeight||(()=>.1),bounds,peers:()=>this.skitters,energyEffects:this.energy,onEvent:()=>{}}));
  for(const skitter of this.skitters)skitter.selectTarget=()=>{skitter.target=this.playerUnit();skitter.targetGrace=1;return skitter.target;};
  // Four independent TITAN-06 bodies: each gets its own skinned clone and its own materials, so one's hit flash is its own.
  this.titans=options.titanModel?Array.from({length:K.titans.count},(_,i)=>{
   const clone={...options.titanModel,scene:cloneSkinned(options.titanModel.scene)};
   clone.scene.traverse(o=>{if(o.isMesh)o.material=Array.isArray(o.material)?o.material.map(m=>m.clone()):o.material.clone();});
   return new TitanBoss(scene,damage,clone,{getTargets:options.getTargets,trace:options.bruiser?.trace,redirect:options.drone?.redirect,groundHeight:options.groundHeight,rainLanding:options.pyroclastGround,
    getBuildingBoxes:options.titanBuildingBoxes,bounds,onImpact:options.onTitanImpact,onDeath:options.bruiser?.onDeath,onEvent:()=>{},heroPowerScale:K.titans.heroPowerScale,rocketBoots:true,physics:options.physics});
  }):[];
  this.pool=[...this.mireguards,...this.skitters];
  this.reset();
 }
 reset(){
  this.dialogue?.clear();this.prepLineShown=false;this.exportLineShown=false;this.cleanupDialogueShown=false;
  this.relayFlashRemaining=0;this.relayFlash=0;this.banner?.remove();this.banner=null;this.rocket.reset();this.launchElapsed=0;this.launchSound?.stop?.();this.launchSound=null;this.victoryRemaining=null;this.activeTitanCount=0;this.upgrades.clear();
  this.relay.shapes=this.rocket.shapes;this.relay.health=this.relay.maxHealth;this.relay.alive=true;
  this.walker.dead=true;this.walker.root.visible=false;if(this.walker.combatUnit){this.walker.combatUnit.alive=false;this.walker.combatUnit.shapes=[];}
  if(!this.mireguards)return;
  for(const a of this.pool)a.reset();
  for(const t of this.titans)t.reset();
  this.energy.reset();this.beamIn?.clear();
  if(this.warnGroup)this.warnGroup.visible=false;
  this.diedAt=new Map();this.navReady=false;
  this.stage='prep';this.clock=0;this.defendLeft=MISSION4.defendSeconds;
  this.nextPack=MISSION4.mireguards.first;this.nextSkitter=MISSION4.skitters.first;this.packs=0;this.skitterSpawns=0;
  this.titanTimer=0;this.titansDropped=false;this.titanWarns=[];this.victoryRemaining=null;
  this.phase='waiting';this.remaining=0;
  this.options.status(this);
 }
 flashRelay(){if(!this.ended&&this.relayFlashRemaining===0)this.relayFlashRemaining=relayFlashSeconds;}
 updateRelayFlash(dt){
  if(this.relayFlashRemaining===0&&this.relayFlash===0)return false;
  this.relayFlash=Math.min(1,this.relayFlashRemaining/(relayFlashSeconds*.6));this.relayFlashRemaining=Math.max(0,this.relayFlashRemaining-dt);this.rocket.pose(this.relayFlash);return true;
 }
 get ended(){return this.phase==='lost'||this.phase==='won';}
 // The same banner the other missions flash when they fail.
 showBanner(title,subtitle){const parent=this.options.viewer||(typeof document!=='undefined'?document.getElementById('viewport'):null);if(!parent)return;this.banner?.remove();const box=document.createElement('div');box.className='mission-banner';box.innerHTML='<b></b><span></span>';box.querySelector('b').textContent=title;box.querySelector('span').textContent=subtitle;parent.append(box);this.banner=box;}
 finish(won){
  if(this.ended)return;
  this.phase=won?'won':'lost';
  this.music?.stop(3);
  if(!won){this.relay.entity.root.visible=false;this.relay.alive=false;this.relay.health=0;}
  this.options.status(this);
  if(!won&&this.options.onMissionFailed){this.showBanner('MISSION FAILED','The evacuation rocket was destroyed.');this.options.onMissionFailed('The evacuation rocket was destroyed.');}
  else this.options.finish(won);
 }
 // Heroes in sight, else the rocket.
 targets(origin,range,observer=null){
  const heroes=this.getTargets().filter(u=>{
   const point=u.shapes[0]?.center;
   if(!u.alive||u.dashPhased||!point)return false;
   const distance=origin.distanceTo(point);
   return (observer?.canAcquireHero?observer.canAcquireHero(u,distance):distance<=range)&&this.options.visible(origin,point);
  });
  return heroes.length?heroes:[this.relay];
 }

 // Mireguards: a hero inside the aggro radius is attacked; otherwise the rocket, but only from half their usual weapon range.
 mireguardTargets(origin,unit){
  const K=MISSION4.mireguards,heroes=this.getTargets().filter(u=>{
   const point=u.shapes[0]?.center;
   return u.alive&&!u.dashPhased&&point&&origin.distanceTo(point)<=K.aggro&&this.options.visible(origin,point);
  });
  if(heroes.length)return heroes;
  const point=this.relay.shapes[0]?.center;
  return this.relay.alive&&point&&origin.distanceTo(point)<=unit.config.range*K.rocketRange&&this.options.visible(origin,point)?[this.relay]:[];
 }
 // With nothing in sight a Mireguard just marches on its stand-off spot beside the rocket.
 marchToRocket(unit,dt){
  if(unit.dead||unit.targetVisible||unit.lastSeen||unit.stunRemaining>0||!unit.objective)return;
  const goal=unit.objective(),legs=Number(unit.legWorking('left'))+Number(unit.legWorking('right'));
  if(!legs)return;
  const speed=legs===2?unit.config.walkSpeed:unit.config.crippledSpeed;
  if(unit.moveToward(goal,speed,dt)){
   unit.moving=true;
   const yaw=Math.atan2(goal.x-unit.root.position.x,goal.z-unit.root.position.z),d=Math.atan2(Math.sin(yaw-unit.root.rotation.y),Math.cos(yaw-unit.root.rotation.y)),max=unit.config.turnRate*dt;
   unit.root.rotation.y+=Math.max(-max,Math.min(max,d));
  }
 }
 walkerTargets(){return [];}
 // Mireguards and Skitters still alive: the mission only ends once every enemy, not just the Titans, is down.
 stragglers(){return this.pool.filter(u=>u.spawned&&!u.dead).length;}
 // The HUD (battle.js defenseStatus) reads this instead of the wave labels.
 hud(){
  if(!this.titans)return {text:'EVAC ROCKET',countdown:'',takeoff:0};
  const stage=this.stage;
  const alive=this.titans.filter(t=>t.spawned&&!t.dead).length;
  const state=stage==='prep'?'Preparing':stage==='defend'?'Defend the rocket':stage==='launching'?(this.launchElapsed<EVAC_ROCKET.ignition?'Thrusters igniting':'Liftoff'):stage==='titans'?'Titans inbound':(alive===0&&this.stragglers()>0?'Clear the remaining enemies: '+this.stragglers():'Titans: '+alive+' / '+this.activeTitanCount+(this.stragglers()?' · +'+this.stragglers()+' others':''));
  const text='EVAC ROCKET · '+state;
  const K=MISSION4,takeoff=stage==='prep'?0:stage==='defend'?(K.defendSeconds-this.defendLeft)/K.defendSeconds:stage==='launching'?1:1;
  const countdown=stage==='defend'?'Liftoff in '+Math.ceil(this.defendLeft)+'s':stage==='titans'?'Titans beam down in '+Math.ceil(Math.max(0,this.titanTimer))+'s':'';
  return {text,countdown,takeoff};
 }
 playerUnit(){
  const units=this.options.getTargets?.()||[];
  return units.find(u=>u.alive&&u.kind==='hero'&&u.shapes?.length)||null;
 }
 // ---- spawning ---------------------------------------------------------------------------------------
 clamp(p,inset=5){p.x=THREE.MathUtils.clamp(p.x,bounds.minX+inset,bounds.maxX-inset);p.z=THREE.MathUtils.clamp(p.z,bounds.minZ+inset,bounds.maxZ-inset);return p;}
 free(actor,wait){
  if(!actor.spawned)return true;
  if(!actor.dead)return false;
  if(!this.diedAt.has(actor))this.diedAt.set(actor,this.clock);
  return this.clock-this.diedAt.get(actor)>wait;
 }
 // Street nodes for the Mireguards' path-finding: a loose grid over the map, kept where a 13 m walker fits.
 buildNavigation(){
  const clear=this.options.roninPathClear,nodes=[],step=26;
  for(let x=bounds.minX+10;x<=bounds.maxX-10;x+=step)for(let z=bounds.minZ+10;z<=bounds.maxZ-10;z+=step){const a=new THREE.Vector3(x,.1,z);if(!clear||clear(a,a))nodes.push({x,z});}
  for(const m of this.mireguards)m.navigation.nodes=nodes;
  this.navReady=true;
 }
 spawnPack(){
  const K=MISSION4.mireguards,free=this.mireguards.filter(a=>this.free(a,K.recycle));
  if(free.length<K.size)return false;
  if(!this.navReady)this.buildNavigation();
  // Packs beam in along a random edge of the map (the Astra Ronin's beam-in), never inside a building, then march on the rocket.
  const inset=MISSION4.skitters.edgeInset,anchor=this.edgePoint(),side=anchor.x<=bounds.minX+inset+.5?'minX':anchor.x>=bounds.maxX-inset-.5?'maxX':anchor.z<=bounds.minZ+inset+.5?'minZ':'maxZ';
  const along=side==='minX'||side==='maxX'?new THREE.Vector3(0,0,1):new THREE.Vector3(1,0,0);
  free.slice(0,K.size).forEach((unit,i)=>{
   const off=(i-(K.size-1)/2)*K.edgeSpacing,p=this.clamp(anchor.clone().addScaledVector(along,off),inset);p.y=.1;
   const heading=Math.atan2(centre.x-p.x,centre.z-p.z),bearing=Math.atan2(p.x-centre.x,p.z-centre.z);
   // Each walker stops on its own spot of a ring round the rocket, so the pack spreads out instead of stacking.
   const stop=centre.clone().add(new THREE.Vector3(Math.sin(bearing+(i-1)*.7),0,Math.cos(bearing+(i-1)*.7)).multiplyScalar(K.standoff));stop.y=.1;
   this.diedAt.delete(unit);
   unit.objective=()=>stop;unit.spawnPosition={x:p.x,y:.1,z:p.z};unit.reset();unit.spawn();unit.root.rotation.y=heading;unit.cooldown=2+i*.4;
   this.beamIn.spawn({x:p.x,y:0,z:p.z},{radius:5.5});
  });
  this.packs++;
  this.onEvent(this.packs===1?'Mireguards approaching the rocket!':'Another Mireguard pack is inbound.');
  return true;
 }
 // A point on the very edge of the map, any side.
 edgePoint(){
  const inset=MISSION4.skitters.edgeInset,w=bounds.maxX-bounds.minX,d=bounds.maxZ-bounds.minZ,t=Math.random()*2*(w+d);
  const p=new THREE.Vector3(0,0,0);
  if(t<w){p.set(bounds.minX+t,0,bounds.minZ+inset);}else if(t<w+d){p.set(bounds.maxX-inset,0,bounds.minZ+(t-w));}else if(t<2*w+d){p.set(bounds.maxX-(t-w-d),0,bounds.maxZ-inset);}else{p.set(bounds.minX+inset,0,bounds.maxZ-(t-2*w-d));}
  return this.clamp(p,inset);
 }
 spawnSkitter(){
  const K=MISSION4.skitters,skitter=this.skitters.find(s=>this.free(s,K.recycle));
  if(!skitter)return false;
  const spot=this.edgePoint(),hero=this.playerUnit()?.shapes[0]?.center;
  this.diedAt.delete(skitter);
  skitter.spawnPosition={x:spot.x,y:0,z:spot.z};skitter.reset();skitter.spawn();
  if(hero)skitter.heading.set(hero.x-spot.x,0,hero.z-spot.z).normalize();
  skitter.target=this.playerUnit();skitter.pounceCooldown=1.5;
  this.skitterSpawns++;
  if(this.skitterSpawns===1)this.onEvent('Skitters are hunting you — they climb straight over buildings.');
  return true;
 }
 // Spots spread round the middle of the map, clear of the (now departed) rocket pad.
 titanSpots(){
  const T=MISSION4.titans,count=this.activeTitanCount||T.count,offset=Math.random()*TAU;
  return Array.from({length:count},(_,i)=>{const a=offset+i*TAU/count;return this.clamp(new THREE.Vector3(centre.x+Math.sin(a)*T.ring,0,centre.z+Math.cos(a)*T.ring),20);});
 }
 warnTitans(){
  const difficulty=this.options.getDifficulty?.()?.id||'normal';
  this.activeTitanCount=TITAN_COUNT_BY_DIFFICULTY[difficulty]??TITAN_COUNT_BY_DIFFICULTY.normal;
  this.titanSpotList=this.titanSpots();
  this.showWarnings(true);
  this.onEvent('TITAN-06 units are beaming down!');
 }
 dropTitans(){
  const hero=this.playerUnit()?.shapes[0]?.center||centre,T=MISSION4.titans;
  this.titans.slice(0,this.activeTitanCount).forEach((titan,i)=>{
   const p=this.titanSpotList[i];if(!p)return;
   titan.spawn({x:p.x,z:p.z},Math.atan2(hero.x-p.x,hero.z-p.z),{intro:'rocket',health:T.health});
  });
  this.titansDropped=true;this.showWarnings(false);
 }
 // A pulsing ring and a light column mark each beam-down spot during the countdown.
 showWarnings(on){
  if(!this.warnGroup){
   this.warnGroup=new THREE.Group();this.scene.add(this.warnGroup);
   const mat=c=>new THREE.MeshBasicMaterial({color:c,transparent:true,opacity:.7,blending:THREE.AdditiveBlending,depthWrite:false,side:THREE.DoubleSide,toneMapped:false});
   this.warnMeshes=Array.from({length:MISSION4.titans.count},()=>{const g=new THREE.Group(),ring=new THREE.Mesh(new THREE.RingGeometry(.82,1,48).rotateX(-Math.PI/2),mat('#ff7a3d')),col=new THREE.Mesh(new THREE.CylinderGeometry(1,1,90,24,1,true).translate(0,45,0),mat('#ffb36b'));g.add(ring,col);g.ring=ring;g.col=col;this.warnGroup.add(g);return g;});
  }
  this.warnGroup.visible=on;
  if(on)this.warnMeshes.forEach((g,i)=>{const p=this.titanSpotList[i];g.visible=!!p;if(!p)return;g.position.set(p.x,(this.options.groundHeight?.(p.x,p.z)??0)+.15,p.z);g.ring.scale.setScalar(9);g.col.scale.set(9,1,9);});
 }
 // ---- update -----------------------------------------------------------------------------------------
 update(dt,time){
  if(this.dialogue)this.dialogue.skippable=!!this.ended;
  if(this.ended){this.dialogue?.update(dt);return;}
  this.dialogue?.update(dt);
  this.time=time;this.clock+=dt;
  if(!this.relay.alive&&this.stage!=='launching'&&this.stage!=='titans'&&this.stage!=='fight'){this.finish(false);return;}
  const K=MISSION4;
  if(this.stage==='prep'){
   if(!this.prepLineShown&&this.clock>=.5){this.prepLineShown=true;this.dialogue.show(MissionDialogue.line('m4.prep'));}
   if(this.clock>=K.prepSeconds){this.stage='defend';this.phase='active';this.onEvent('Hold the rocket for '+K.defendSeconds+' seconds.');}
  }else if(this.stage==='defend'){
   this.defendLeft=Math.max(0,this.defendLeft-dt);
   if(this.clock>=this.nextPack)this.nextPack=this.clock+(this.spawnPack()?Math.max(K.mireguards.gapMin,K.mireguards.gap-K.mireguards.gapShrink*this.packs):3);
   if(this.clock>=this.nextSkitter){
    const alive=this.skitters.filter(s=>s.spawned&&!s.dead).length;
    this.nextSkitter=this.clock+(alive>=K.skitters.cap||!this.spawnSkitter()?2:Math.max(K.skitters.gapMin,K.skitters.gap-K.skitters.gapShrink*this.skitterSpawns));
   }
   if(this.defendLeft<=0){this.stage='launching';this.phase='launching';this.launchElapsed=0;this.launchSound=this.options.onRocketLaunch?.();this.onEvent('Timer up · evacuation rocket igniting.');}
  }else if(this.stage==='launching'){
   this.launchElapsed+=dt;this.rocket.climb(this.launchElapsed);
   {const {ignition,launchSeconds}=EVAC_ROCKET,t=this.launchElapsed,rise=Math.min(1,t/ignition),fade=1-Math.min(1,Math.max(0,(t-ignition)/(launchSeconds-ignition)))*.6;this.options.onRocketShake?.(.1+.35*rise*fade);}  // minor rumble: builds through ignition, eases off as the rocket climbs away
   if(this.launchElapsed>=EVAC_ROCKET.launchSeconds){
    this.relay.alive=false;this.relay.shapes=[];this.rocket.root.visible=false;this.rocket.padExhaust.visible=false;
    this.stage='titans';this.phase='titans';this.titanTimer=K.titans.telegraph;this.warnTitans();
    this.onEvent('Evacuation rocket cleared the city.');
    if(!this.exportLineShown){this.exportLineShown=true;this.dialogue.show(MissionDialogue.line('m4.export'));}
   }
  }else if(this.stage==='titans'){
   this.titanTimer-=dt;{const k=1-Math.max(0,this.titanTimer)/MISSION4.titans.telegraph;for(const g of this.warnMeshes||[]){g.col.scale.x=g.col.scale.z=9*(1-.85*k);g.col.material.opacity=.25+.55*k;g.ring.material.opacity=.4+.4*Math.sin(this.clock*14);}}
   if(this.titanTimer<=0&&!this.titansDropped){this.dropTitans();this.stage='fight';this.phase='fight';}
  }else if(this.stage==='fight'){
   const active=this.titans.slice(0,this.activeTitanCount),done=active.length>0&&active.every(t=>t.spawned&&t.mode==='dead')&&this.stragglers()===0;
   if(done){
    if(this.victoryRemaining===null){this.victoryRemaining=K.victoryDelay;if(!this.cleanupDialogueShown){this.cleanupDialogueShown=true;this.dialogue.play([MissionDialogue.line('m4.cleanup.1'),MissionDialogue.line('m4.cleanup.2',{delay:3})]);}}else this.victoryRemaining=Math.max(0,this.victoryRemaining-dt);
    if(this.victoryRemaining<=1e-8){this.finish(true);return;}
   }
  }
  const bolts=[];
  for(const a of this.pool){if(!a.spawned)continue;a.update(dt,time);bolts.push(...(a.bolts||[]));}
  this.energy.update(dt,bolts);this.beamIn?.update(dt);
  for(const t of this.titans)if(t.spawned)t.update(dt,time);
  this.options.status(this);
 }
 // ---- plumbing battle.js expects from a mission controller -------------------------------------------
 get bolts(){return this.pool.flatMap(a=>a.bolts||[]);}
 syncWrecks(){for(const a of this.pool)a.syncWrecks?.();}
 disable(unit){
  if(unit===this.relay){this.finish(false);return true;}
  const actor=this.pool.find(a=>a.combatUnit===unit)||this.titans.find(t=>t.combatUnit===unit);
  if(actor){actor.destroy();return true;}
  return false;
 }
 getTarget(){return this.pool.find(a=>a.combatUnit?.alive)||null;}
 diagnostics(){
  return {mission:4,stage:this.stage,clock:+this.clock.toFixed(1),defendLeft:Math.ceil(this.defendLeft),packs:this.packs,skitterSpawns:this.skitterSpawns,
   mireguards:this.mireguards.filter(a=>a.spawned&&!a.dead).length,skitters:this.skitters.filter(a=>a.spawned&&!a.dead).length,
   titans:this.titans.slice(0,this.activeTitanCount||this.titans.length).map(t=>({spawned:t.spawned,dead:t.dead,health:t.combatUnit?.health||0})),relay:this.relay.health,alerts:[]};
 }
 waveAlerts(){return [];}
}
