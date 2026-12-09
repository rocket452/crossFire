import * as THREE from './vendor/three.module.js';
import {MissionEnemyWaves} from './mission-enemy-waves.js?v=r13as';
import {HeroEvolutionCombat} from './liberation-evolutions.js?v=439';
import {LiberationBuild} from './liberation-build.js?v=r190x';
import {LoadoutBuild,LoadoutSession,LoadoutCombat} from './loadout-run.js?v=r190x';
import {HealthPickups} from './health-pickups.js?v=r190x';
import {debugInvincible} from './loadout-store.js?v=r190x';
import {installLoadout} from './loadout-heroes.js?v=solar-cannon-2';
import {AstraRonin} from './astra-ronin.js?v=r13bi';
import {Pyroclast} from './pyroclast.js?v=lux-volley-1';
import {PYROCLAST} from './pyroclast-config.js?v=462';
import {TitanBoss} from './titan.js?v=513';
import {Dreadnought} from './dreadnought.js?v=r13an';
import {CombatDrone} from './combat-drone.js?v=477';
import {Skitter} from './skitter.js?v=r13bh';
import {SKITTER} from './skitter-config.js?v=520';
import {EvacuationNavigation} from './evacuation-navigation.js?v=evacuation-57';
import {escortMovementBounds} from './evac-approach.js?v=315';

export const DISTRICTS=[
 {seconds:600,gap:16,cap:8,packs:['BB','BD','BBD'],boss:'Siege Walker'},
 {seconds:490,gap:12,cap:15,packs:['BDD','BBBD','BBDD'],boss:'Bastion'}
];
const position=p=>new THREE.Vector3().copy(p);
const streetStep=24;
const entryBounds=escortMovementBounds(8);
const streetAxis=(min,max)=>Array.from(
 {length:Math.floor(max/streetStep)-Math.ceil(min/streetStep)+1},
 (_,i)=>(Math.ceil(min/streetStep)+i)*streetStep
);
const streetX=streetAxis(entryBounds.minX,entryBounds.maxX);
const streetZ=streetAxis(entryBounds.minZ,entryBounds.maxZ);
const walkerHomeZ=48;
// Kage's dash takes this share of a Bruiser's or drone's max health here (bosses keep the full hit).
export const LIBERATION_KAGE_DASH_FRACTION=.5;
// Hero this close to the district centre: every edge counts as the far side, deepest by distance.
// Spawn edges must lie at least this share of the deepest edge's distance past the centre; packs step
// round the far side by FAR_SIDE_STRIDE edges so consecutive packs arrive from different streets.
const FAR_SIDE_CENTRE=12,FAR_SIDE_DEPTH=.35,FAR_SIDE_STRIDE=3;
// Ground reinforcements cross town at a travel pace, easing to their combat walk inside the engagement band.
export const LIBERATION_APPROACH=Object.freeze({travelSpeed:7,engage:50,blend:35});
// Ground enemies sense a hero this close in any direction (not only ahead of them), and while approaching they
// re-plan their street route toward the hero's current position when the hero has moved this far from their goal.
export const LIBERATION_AWARENESS=Object.freeze({radius:70,replanSeconds:2.5,drift:24});
// A far straggler is recycled only after ten unseen seconds without closing this many metres.
const STRAGGLER_PROGRESS=8;
// District 1 plays as two stages (district seconds). Stage 1, Build your foundation: a small introduction, a first
// mini-boss at reduced health (where the elite Bruiser used to come), the first power-up, then an enemy surge.
// Stage 2, Build your identity: another mini-boss (a different kind from the first), a second power-up, more
// streets, then the Siege Walker (never while the mini-boss lives). Mini-bosses are picked at random.
export const LIBERATION_STAGES=Object.freeze({
 stage2:300,
 intro:{gap:15,cap:5,packs:['B','BD','BB']},
 elite:{at:85,health:5,scale:1.45,kageDashFraction:.12,tint:'#ffb020'},
 // Stage 1's first mini-boss replaces the elite Bruiser at elite.at, at a fraction of its Stage 2 health.
 firstMiniBoss:{healthScale:.55,bounty:30},
 surge:{count:12,gap:1.6,cap:14,packs:['BBB','BDB','BBD','BBB'],until:75},
 miniboss:{at:315,kinds:['ronin','pyroclast','titan','dreadnought'],trickle:{gap:24,cap:3,packs:['B','D']}},
 // Mini-boss tuning for City Liberation's 120 HP heroes (Combat Testing keeps the full RONIN values).
 ronin:{health:3900,swordDamage:16,overheadDamage:24,dashDamage:22,waveDamage:12,initialDelay:2.5,guardInitialDelay:6,flightStartRange:90},
 // Pyroclast: fireball 28, tornado 28 per tick, meteor 28 (finale 56) after heroPowerScale.
 pyroclast:{health:1820,heroPowerScale:28,openingDelay:3},
 // TITAN-06: fist 20, beam 15 per tick, blaster 10 a round (+6 splash), crush 30, ring 15, stomp 8 after heroPowerScale.
 titan:{health:3200,heroPowerScale:10},
 // DREADNOUGHT: photon torpedo 9 (+6 in its 7 m blast), deck gun 1.2 a round, missile 13, ion beam 15 per tick,
 // downwash 5, crash 30 after heroPowerScale.
 // Its hangar launches up to `drones` combat drones of its own (outside the street packs and their cap).
 dreadnought:{health:3800,heroPowerScale:10,drones:3,distance:55},
 // Skitters: wall-climbing melee hunters with perfect awareness of the player. From `first` seconds into Stage 1 one
 // enters every `gap` seconds (shrinking by gapPerMinute down to minGap) while fewer than the stage's cap are alive:
 // caps are Stage 1, Stage 2, then the second district. Each enters at a district edge street spawnMin-spawnMax
 // metres from the player, out of their sight where possible (else the far side), locks onto the player and climbs
 // straight over buildings to reach them.
 skitters:{first:20,gap:26,gapPerMinute:1.5,minGap:15,caps:[2,3,4],pool:4,spawnMin:45,spawnMax:120}
});
const clock=s=>Math.floor(s/60)+':'+String(Math.floor(s%60)).padStart(2,'0');


export class CityLiberation extends MissionEnemyWaves {
 constructor(scene,damage,options){
  // Street robots (the squad) also see loadout decoys near them; mini-bosses and Skitters never do.
  let run=null;
  super(scene,damage,{...options,formationSize:8,getTargets:origin=>[...options.getTargets(origin),...(run?.decoyUnits(origin)||[])]});run=this;
  this.options=options;this.damage=damage;
  // Defeated enemies may drop a green health orb (see health-pickups.js): bigger enemies drop bigger orbs more often.
  this.pickups=new HealthPickups(scene,{groundHeight:options.groundHeight,random:options.random});
  this.actors=[...this.members,...this.flightDrones];
  this.navigation=new EvacuationNavigation({isClear:(a,b)=>options.bruiser.isPathClear(
   new THREE.Vector3(a.x,.12,a.z),new THREE.Vector3(b.x,.12,b.z)
  )});
  this.navigation.nodes=streetX.flatMap(x=>streetZ.map(z=>new THREE.Vector3(x,.12,z)));
  for(const actor of this.members){
   const senses=actor.sensesHero.bind(actor);
   actor.sensesHero=unit=>senses(unit)||!!unit.shapes?.[0]&&actor.root.position.distanceTo(unit.shapes[0].center)<=LIBERATION_AWARENESS.radius;
  }
  // Stage 2 mini-bosses. The Astra Ronin is bounded to the district and navigates its street grid.
  this.ronin=new AstraRonin(scene,damage,{...options.bruiser,id:'liberation-astra-ronin',hunter:true,vanguardModel:options.vanguardModel,texturedModel:options.roninTexturedModel,config:LIBERATION_STAGES.ronin,getTargets:options.getTargets,
   getBuildings:()=>options.buildings||[],onBuildingStrike:options.onRoninBuildingStrike,isMireguardPathClear:options.roninPathClear,energyEffects:this.bruisers.energyEffects,
   arena:{movementBounds:entryBounds,dashBounds:entryBounds},navigationNodes:streetX.flatMap(x=>streetZ.map(z=>({x,z}))),onEvent:()=>{}});
  // Pyroclast flies over the district, kept inside its bounds; meteors and tornadoes land on the real rooftops/streets.
  const P=LIBERATION_STAGES.pyroclast;
  this.pyroclast=new Pyroclast(scene,damage,{texturedModel:options.pyroclastTexturedModel,getTargets:options.getTargets,trace:options.bruiser.trace,visible:options.visible,rainLanding:options.pyroclastGround,groundHeight:options.groundHeight,getBuildingBoxes:options.titanBuildingBoxes,
   onImpact:options.onPyroclastImpact,onDeath:options.bruiser.onDeath,onEvent:()=>{},heroPowerScale:P.heroPowerScale},
   {...PYROCLAST,health:P.health,openingDelay:P.openingDelay,bounds:entryBounds});
  // TITAN-06 drops into the streets (needs its model; battle.js loads it for City Liberation). It steers round the
  // buildings and the arcology and shells them with its fist and beam.
  const T=LIBERATION_STAGES.titan;
  this.titan=options.titanModel?new TitanBoss(scene,damage,options.titanModel,{getTargets:options.getTargets,trace:options.bruiser.trace,redirect:options.drone?.redirect,
   groundHeight:options.groundHeight,rainLanding:options.pyroclastGround,getBuildingBoxes:options.titanBuildingBoxes,bounds:entryBounds,onImpact:options.onTitanImpact,
   onDeath:options.bruiser.onDeath,onEvent:()=>{},heroPowerScale:T.heroPowerScale}):null;
  // The DREADNOUGHT descends over the district (needs its model, loaded by battle.js); its keel clears the roofs and
  // the arcology. Its carrier drones are its own pool: updated, rewarded and disabled here like street drones.
  const DN=LIBERATION_STAGES.dreadnought;
  this.carrierDrones=options.dreadnoughtModel&&options.drone?Array.from({length:DN.drones},(_,i)=>new CombatDrone(scene,damage,{...options.drone,id:'evac-raider-carrier-drone-'+i,bounds:entryBounds,onEvent:()=>{}})):[];
  this.dreadnought=options.dreadnoughtModel?new Dreadnought(scene,damage,options.dreadnoughtModel,{getTargets:options.getTargets,trace:options.bruiser.trace,redirect:options.drone?.redirect,visible:options.visible,
   groundHeight:options.groundHeight,rainLanding:options.pyroclastGround,getBuildingBoxes:options.dreadnoughtBuildingBoxes||options.titanBuildingBoxes,bounds:entryBounds,drones:this.carrierDrones,
   onImpact:options.onDreadnoughtImpact,onDeath:options.bruiser.onDeath,onEvent:()=>{},heroPowerScale:DN.heroPowerScale}):null;
  // Skitters lock onto the player on spawn (unlimited range, through walls and dash phasing) and keep them as target.
  const K=LIBERATION_STAGES.skitters;
  this.skitters=Array.from({length:K.pool},(_,i)=>new Skitter(scene,damage,{...options.bruiser,id:'liberation-skitter-'+i,config:{...SKITTER,heroRange:Infinity},
   getTargets:options.getTargets,getBuildingBoxes:options.skitterBuildingBoxes||(()=>[]),groundHeight:options.groundHeight||(()=>.1),bounds:entryBounds,
   peers:()=>this.skitters,energyEffects:this.bruisers.energyEffects,onEvent:()=>{}}));
  for(const skitter of this.skitters)skitter.selectTarget=()=>{skitter.target=this.playerUnit();skitter.targetGrace=1;return skitter.target;};
  this.packActors=this.actors;this.actors=[...this.packActors,...this.skitters,...this.carrierDrones];
  this.miniBosses={ronin:{actor:this.ronin,name:'Astra Ronin'},pyroclast:{actor:this.pyroclast,name:'Pyroclast'},...(this.titan?{titan:{actor:this.titan,name:'TITAN-06'}}:{}),...(this.dreadnought?{dreadnought:{actor:this.dreadnought,name:'DREADNOUGHT'}}:{})};
  this.reset();
 }
 reset(){
  // City Liberation Loadout: bank what this mission earned and remove the build's hooks from the hero.
  if(this.session){this.session.commit(this.options.loadoutStore);for(const h of this.combat?.handlers||[])h.dispose?.();this.session=null;}
  if(this.hero)for(const object of [this.hero,this.hero.motion,this.hero.storm,this.hero.shuriken,this.hero.energy])if(object&&typeof object==='object')delete object.liberation;
  this.combat=null;this.menu=null;this.loadoutCommitted=false;
  super.reset();
  this.stage=0;this.elapsed=0;this.stageTime=0;this.nextPack=1;this.pack=0;this.phase='briefing';
  this.hero=null;this.build=null;this.retired=new Map();this.pickups?.reset();
  const walker=this.options.walker;
  walker.dead=true;walker.root.visible=false;walker.combatUnit.alive=false;walker.combatUnit.shapes=[];
  this.nextScan=0;this.stragglers=new Map();this.options.ui.reset();
  this.beat='intro';this.beatTime=0;this.elite=null;this.surgeLeft=0;this.surgeStart=0;this.miniBossKind=null;this.firstMiniBossKind=null;this.miniBossDown=false;this.ronin?.reset();this.pyroclast?.reset();this.titan?.reset();this.dreadnought?.reset();for(const drone of this.carrierDrones||[])drone.reset();
  for(const skitter of this.skitters||[])skitter.reset();this.nextSkitter=0;this.skittersAnnounced=false;
  for(const actor of this.bruiserPoolActors())this.setElite(actor,false);
 }
 // City Liberation Loadout (options.loadoutMode): the hero deploys with a fixed build (`loadout`); there is no
 // XP, level, credit, shop, evolution or relic progression. Mastery and mission stats go to options.loadoutStore.
 get loadoutMode(){return !!this.options.loadoutMode;}
 start(id,hero,loadout=null){
  this.hero=hero;this.phase='streets';
  if(this.loadoutMode){
   if(!loadout)throw Error('City Liberation Loadout needs a loadout');
   this.build=new LoadoutBuild(id);this.session=new LoadoutSession(id,loadout);this.session.stats.deployments=1;
  }else{this.build=new LiberationBuild(id);this.build.levelHold=true;}
  if(id==='volt')hero.energy.amount=75;
  this.combat=this.loadoutMode?new LoadoutCombat(this,this.session):new HeroEvolutionCombat(this);
  if(this.loadoutMode)installLoadout(this.combat,id,hero);
  for(const object of [hero,hero.motion,hero.storm,hero.shuriken,hero.energy])if(object&&typeof object==='object')object.liberation=this.combat;
  this.options.ui.bind?.(this);
  this.options.ui.sync(this);
 }
 get ended(){return this.phase==='lost'||this.phase==='won';}
 // Loadout progression milestones: counted and written to the store straight away.
 loadoutMilestone(stat){if(!this.session)return;this.session.stats[stat]=(this.session.stats[stat]||0)+1;this.commitLoadout();}
 commitLoadout(){if(!this.session)return null;this.session.stats.kills=this.build.kills;return this.session.commit(this.options.loadoutStore);}
 // The kind of enemy a unit is, for mastery, passives that spare bosses, and stagger eligibility.
 enemyTier(unit){const e=unit?.entity;if(!e)return 'street';
  if(Object.values(this.miniBosses).some(m=>m.actor.combatUnit===unit))return 'miniboss';
  if(e.elite)return 'elite';if(this.skitters.includes(e))return 'skitter';if(this.flightDrones.includes(e)||this.carrierDrones.includes(e))return 'drone';
  if(this.packActors.includes(e))return 'street';return 'boss';}
 // Decoys (loadout passives/variants) that street robots near `origin` may target.
 decoyUnits(origin){return this.combat?.decoyUnits?.(origin)||[];}
 get upgradePending(){return !!(this.menu||this.build?.rewards.length)&&!this.ended;}
 get district(){return DISTRICTS[this.stage];}
 hitHero(power){
  if(!this.hero||this.ended||this.phase==='cleared'||this.upgradePending)return false;
  if(debugInvincible())return false; // debug option on the hero-selection screen
  const result=this.build.hurt(Math.min(45,power??12));
  if(result)this.combat.events.emit(result==='ward'?'shielded':result==='evaded'?'evaded':'damageReceived',{power,result});
  if(result==='ward'){
   const p=this.hero.root.position;this.options.ring(p,3,'#9eeeff');
   for(const target of this.nearby(p,36).slice(0,4))this.combat.bolt(p,target,80,null,'Phase Buffer');
  }
  if(this.build.hp<=0){this.phase='lost';this.commitLoadout();this.options.ui.sync(this);}
  return result===true;
 }
 attackPower(hit,power,kind){return this.combat?.before(hit,power,kind)??power;}
 beamRange(base){return this.combat?.beamRange?.(base)??base;}
 onHit(hit,amount){this.combat?.after(hit,amount);}
 nearby(origin,radius,exclude){
  const units=[...this.actors.map(a=>a.combatUnit),...(this.options.bossUnits?.()||[]),this.miniBoss?.spawned?this.miniBoss.combatUnit:null];
  const hits=[];
  for(const unit of new Set(units)){
   if(!unit?.alive||unit.entity===exclude||unit.hidden||unit.entity.dead)continue;
   let best=null;
   for(const shape of unit.shapes){
    const point=position(shape.center),distance=point.distanceToSquared(origin);
    if(distance>radius*radius||best&&distance>=best.distance)continue;
    if(unit.entity.armsHealth&&shape.part!=='chest'&&!(this.combat.partHP({unit,part:shape.part})>0))continue;
    const weapon=unit.entity.weapons?.forPart(shape.part);
    if(unit.entity.weapons&&(!weapon||weapon.destroyed))continue;
    if(!this.options.visible(origin,point))continue;
    best={unit,actor:unit.entity,point,part:shape.part,distance};
   }
   if(best)hits.push(best);
  }
  return hits.sort((a,b)=>a.distance-b.distance);
 }
 chainTargets(origin,radius,hit){
  const normal=this.nearby(origin,radius,hit.unit.entity);
  const e=hit.unit.entity;
  if(!e.weapons&&!e.armsHealth&&!e.engines)return normal;
  const parts=new Map();
  for(const shape of hit.unit.shapes){
   if(!shape.part||shape.part===hit.part||this.combat.partHP({unit:hit.unit,part:shape.part})<=0||
    this.combat.partHP({unit:hit.unit,part:shape.part})===undefined)continue;
   const point=position(shape.center),distance=point.distanceToSquared(origin);
   if(distance<=radius*radius&&(!parts.has(shape.part)||parts.get(shape.part).distance>distance)&&this.options.visible(origin,point))
    parts.set(shape.part,{unit:hit.unit,actor:e,part:shape.part,point,distance});
  }
  return normal.concat([...parts.values()]).sort((a,b)=>a.distance-b.distance);
 }
 collect(){
  for(const actor of this.actors){
   const u=actor.combatUnit;
   if(!u||!actor.spawned||this.retired.has(actor)||(!actor.dead&&u.alive))continue;
   this.retired.set(actor,this.elapsed);const hp=this.build.hp,shield=this.build.shield;this.build.reward(this.flightDrones.includes(actor)||this.carrierDrones.includes(actor),!!actor.elite);
   if(actor===this.elite&&this.beat==='elite')this.firstPowerUp();
   if(this.build.hp>hp)this.combat.events.emit('heal',{amount:this.build.hp-hp});
   if(this.build.shield>shield)this.combat.events.emit('shieldGained',{amount:this.build.shield-shield});

  }
 }
 // Reinforcements enter on the opposite side of the district: street edges across the map centre from
 // the hero, so every pack crosses the city to reach them. Successive packs sweep around that far side.
 streetSpawns(){
  const {minX,maxX,minZ,maxZ}=entryBounds,hero=this.hero.root.position;
  const cx=(minX+maxX)/2,cz=(minZ+maxZ)/2,hx=hero.x-cx,hz=hero.z-cz,offCentre=Math.hypot(hx,hz);
  const edgePoints=[
   ...streetX.flatMap(x=>[[x,minZ],[x,maxZ]]),
   ...streetZ.flatMap(z=>[[minX,z],[maxX,z]])
  ];
  const spots=[];
  for(const [x,z] of edgePoints){
   const distance=Math.hypot(x-hero.x,z-hero.z);
   if(distance<18)continue;
   const point=new THREE.Vector3(x,.12,z);
   if(!this.options.openStreet(point))continue;
   if(this.actors.some(actor=>actor.spawned&&!actor.dead&&Math.hypot(
    x-actor.root.position.x,z-actor.root.position.z
   )<7))continue;
   // How far past the centre this edge lies, measured away from the hero (any direction at the centre).
   const across=offCentre>FAR_SIDE_CENTRE?-((x-cx)*hx+(z-cz)*hz)/offCentre:distance;
   spots.push({point,across,bearing:Math.atan2(x-cx,z-cz)});
  }
  const deepest=Math.max(0,...spots.map(spot=>spot.across));
  const far=spots.filter(spot=>spot.across>0&&spot.across>=deepest*FAR_SIDE_DEPTH).sort((a,b)=>a.bearing-b.bearing);
  if(!far.length)return [];
  const first=far.splice(this.pack*FAR_SIDE_STRIDE%far.length,1)[0];
  return [first,...far].map(spot=>spot.point);
 }
 // Open street node nearest a point (open-street traces are cached for a second).
 rallyNear(point){
  if(!this.openNodes||this.elapsed>=this.openNodesAt){this.openNodes=this.navigation.nodes.filter(p=>this.options.openStreet(p));this.openNodesAt=this.elapsed+1;}
  let best=null,d=Infinity;for(const p of this.openNodes){const q=p.distanceToSquared(point);if(q<d){d=q;best=p;}}return best;
 }
 groundApproach(actor,start,rally){
  this.navigation.landing=rally;
  const path=this.navigation.route(start);
  if(!path)return null;
  let route=path.map(([x,z])=>new THREE.Vector3(x,.12,z)),next=0,goal=rally,replanAt=this.elapsed+LIBERATION_AWARENESS.replanSeconds;
  const objective=()=>{
   const target=actor.target?.shapes[0]?.center;
   if(target){
    const feet=new THREE.Vector3(target.x,.12,target.z);
    if(this.navigation.isClear(actor.root.position,feet))return feet;
   }
   // Gravitate toward the hero: follow them across the district instead of holding the old rally point.
   const hero=this.hero?.root.position;
   if(hero&&this.elapsed>=replanAt){
    replanAt=this.elapsed+LIBERATION_AWARENESS.replanSeconds;
    if(goal.distanceTo(hero)>LIBERATION_AWARENESS.drift){
     const fresh=this.rallyNear(hero);
     if(fresh&&fresh!==goal){this.navigation.landing=fresh;const p=this.navigation.route(actor.root.position);
      if(p){route=p.map(([x,z])=>new THREE.Vector3(x,.12,z));next=0;goal=fresh;objective.replans++;}}
    }
   }
   while(next<route.length&&actor.root.position.distanceToSquared(route[next])<=2.25)next++;
   return route[next]||goal;
  };
  objective.replans=0;objective.goal=()=>goal;
  return objective;
 }
 droneIngress(start,rally,altitude){
  const dx=rally.x-start.x,dz=rally.z-start.z,distanceSquared=dx*dx+dz*dz;
  let height=altitude;
  for(const building of this.options.buildings||[]){
   const t=distanceSquared?THREE.MathUtils.clamp(((building.x-start.x)*dx+(building.z-start.z)*dz)/distanceSquared,0,1):0;
   const clearance=(building.footprint??10)/Math.SQRT2+6;
   if(Math.hypot(building.x-start.x-t*dx,building.z-start.z-t*dz)<clearance)height=Math.max(height,building.floors*3+9);
  }
  return new THREE.Vector3(rally.x,height,rally.z);
 }
 recycleStragglers(){
  // Unseen packs left across town should not consume all reinforcement slots. Units still closing on the
  // hero are left alone: only one that has made no headway for a while is recycled.
  for(const actor of this.actors){
   const distance=actor.root.position.distanceTo(this.hero.root.position);
   if(!actor.spawned||actor.dead||actor.elite||(actor.age??actor.clock)<30||distance<100){
    this.stragglers.delete(actor);continue;
   }
   const record=this.stragglers.get(actor);
   if(!record||distance<record.best-STRAGGLER_PROGRESS)this.stragglers.set(actor,{since:this.elapsed,best:distance});
   else if(this.elapsed-record.since>=10&&!this.options.visible(actor.root.position,this.hero.root.position)){
    actor.reset();this.stragglers.delete(actor);
   }
  }
 }
 paceApproach(){
  const {travelSpeed,engage,blend}=LIBERATION_APPROACH,hero=this.hero.root.position;
  for(const actor of this.members){
   if(!actor.spawned||actor.dead)continue;
   actor.walkSpeed??=actor.moveSpeed;
   const far=THREE.MathUtils.clamp((Math.hypot(actor.root.position.x-hero.x,actor.root.position.z-hero.z)-engage)/blend,0,1);
   actor.moveSpeed=actor.walkSpeed+(Math.max(actor.walkSpeed,travelSpeed)-actor.walkSpeed)*far;
  }
 }
 bruiserPoolActors(){return this.members||[];}
 // The Stage 1 elite: a larger, gold-lit Bruiser with five times the health that resists Kage's dash.
 setElite(actor,on){const E=LIBERATION_STAGES.elite;actor.elite=on;actor.root.scale.setScalar(on?E.scale:1);if(!on)return;
  const gold=new THREE.Color(E.tint);for(const s of actor.restMaterials||[]){s.m.color.lerp(gold,.22);if(s.m.emissive){s.m.emissive.set(gold);s.m.emissiveIntensity=Math.max(1.2,(s.intensity||1)*1.8);}}}
 spawnPack(config=this.district){
  const pattern=config.packs[this.pack%config.packs.length];let entered=0;
  let slots=config.cap-this.packActors.filter(a=>a.spawned&&!a.dead).length;
  if(slots<=0)return 0;
  const streets=this.streetSpawns();
  if(!streets.length)return 0;
  const origin=streets[0],hero=this.hero.root.position;
  const rally=this.navigation.nodes.filter(p=>this.options.openStreet(p))
   .sort((a,b)=>a.distanceToSquared(hero)-b.distanceToSquared(hero))[0];
  if(!rally)return 0;
  streets.sort((a,b)=>a.distanceToSquared(origin)-b.distanceToSquared(origin));
  for(const type of pattern){
   if(slots<=0)break;
   const air=type==='D',pool=air?this.flightDrones:this.members;if(type==='E'&&this.elite?.spawned&&!this.elite.dead)continue;
   const actor=pool.find(a=>!a.spawned)||pool.find(a=>this.elapsed-(this.retired.get(a)??Infinity)>6&&(!air||a.mode==='wreck'));
   if(!actor)continue;
   let p=streets.shift(),approach;
   if(!air){
    while(p&&!(approach=this.groundApproach(actor,p,rally)))p=streets.shift();
   }
   if(!p)break;
   this.retired.delete(actor);this.combat.status.delete(actor.combatUnit);
   if(air){
    const altitude=this.drones.find(d=>d.actor===actor).start.y;
    const ingress=this.droneIngress(p,rally,altitude);
    actor.options.ingress=ingress;
    actor.options.cruiseAltitude=altitude;
    p.y=ingress.y;actor.spawn(p);
   }else{
    actor.objective=approach;
    actor.spawnPosition=p;actor.reset();this.setElite(actor,type==='E');
    const first=actor.objective();
    actor.root.rotation.y=Math.atan2(first.x-p.x,first.z-p.z);
    actor.spawn();actor.cooldown=1.2;
   }
   const u=actor.combatUnit;
   u.maxHealth=u.health=Math.ceil(u.maxHealth*(this.stage===0?.7:1));
   u.kageDashFraction=LIBERATION_KAGE_DASH_FRACTION;
   if(type==='E'){u.maxHealth=u.health=Math.ceil(u.maxHealth*LIBERATION_STAGES.elite.health);u.kageDashFraction=LIBERATION_STAGES.elite.kageDashFraction;this.elite=actor;}
   slots--;entered++;
  }
  this.pack++;return entered;
 }
 // ---- Skitters ----------------------------------------------------------------------------------------
 // The player's combat unit, whatever it is doing (Skitters ignore range, walls and dash phasing).
 playerUnit(){const units=this.options.getTargets?.()||[],hero=this.hero;
  return units.find(u=>u.alive&&u.shapes?.length&&hero&&(u.entity===hero||u.entity?.root===hero.root))||units.find(u=>u.alive&&u.kind==='hero'&&u.shapes?.length)||null;}
 // A district edge street in the spawn band, out of the player's sight if possible; else the nearest far-side edge.
 skitterSpot(){
  const K=LIBERATION_STAGES.skitters,hero=this.hero.root.position,eye=hero.clone().add(new THREE.Vector3(0,1.6,0)),flat=p=>Math.hypot(p.x-hero.x,p.z-hero.z);
  const {minX,maxX,minZ,maxZ}=entryBounds;
  const band=[...streetX.flatMap(x=>[[x,minZ],[x,maxZ]]),...streetZ.flatMap(z=>[[minX,z],[maxX,z]])].map(([x,z])=>new THREE.Vector3(x,.12,z))
   .filter(p=>flat(p)>=K.spawnMin&&flat(p)<=K.spawnMax&&this.options.openStreet(p)&&!this.actors.some(a=>a.spawned&&!a.dead&&Math.hypot(p.x-a.root.position.x,p.z-a.root.position.z)<7));
  const hidden=band.filter(p=>!this.options.visible(eye,p.clone().setY(1.6))),list=hidden.length?hidden:band;
  if(list.length)return list[Math.floor(Math.random()*list.length)%list.length];
  const far=this.streetSpawns();return far.filter(p=>flat(p)>=K.spawnMin).sort((a,b)=>flat(a)-flat(b))[0]||far[0]||null;
 }
 skitterCap(){const caps=LIBERATION_STAGES.skitters.caps;return this.stage>0?caps[2]:this.stageTime>=LIBERATION_STAGES.stage2?caps[1]:caps[0];}
 spawnSkitter(){
  const K=LIBERATION_STAGES.skitters,hero=this.hero.root.position;
  const skitter=this.skitters.find(s=>!s.spawned)||this.skitters.find(s=>s.dead&&!s.root.visible&&this.elapsed-(this.retired.get(s)??Infinity)>1);
  if(!skitter)return false;
  const spot=this.skitterSpot();if(!spot)return false;
  this.retired.delete(skitter);if(skitter.combatUnit)this.combat?.status.delete(skitter.combatUnit);
  skitter.spawnPosition={x:spot.x,y:0,z:spot.z};skitter.reset();skitter.spawn();
  skitter.heading.set(hero.x-spot.x,0,hero.z-spot.z).normalize();skitter.target=this.playerUnit();skitter.pounceCooldown=1.5;
  const u=skitter.combatUnit;u.maxHealth=u.health=Math.ceil(u.maxHealth*(this.stage===0?.7:1));u.kageDashFraction=LIBERATION_KAGE_DASH_FRACTION;
  if(!this.skittersAnnounced){this.skittersAnnounced=true;this.onEvent('Skitters are hunting you — they climb straight over buildings.');}
  return true;
 }
 updateSkitters(dt,time){
  for(const skitter of this.skitters)skitter.update(dt,time);
  const K=LIBERATION_STAGES.skitters;
  if(!this.hero||(this.phase!=='streets'&&this.phase!=='boss')||this.stage===0&&this.stageTime<K.first||this.elapsed<this.nextSkitter)return;
  if(this.skitters.filter(s=>s.spawned&&!s.dead).length>=this.skitterCap()){this.nextSkitter=this.elapsed+2;return;}
  this.nextSkitter=this.elapsed+(this.spawnSkitter()?Math.max(K.minGap,K.gap-K.gapPerMinute*this.stageTime/60):2);
 }
 // ---- stage director ------------------------------------------------------------------------------
 setBeat(beat){this.beat=beat;this.beatTime=0;}
 announce(title,subtitle){this.options.ui.announce?.(title,subtitle);this.onEvent(subtitle?title+' — '+subtitle:title);}
 // The mini-boss actor of this run (null until Stage 2 picks one).
 get miniBoss(){return this.miniBossKind?this.miniBosses[this.miniBossKind].actor:null;}
 get miniBossName(){return this.miniBossKind?this.miniBosses[this.miniBossKind].name:'';}
 get miniBossActive(){return (this.beat==='miniboss'||this.beat==='first-miniboss')&&!!this.miniBoss?.spawned&&!this.miniBossDown;}
 // Compatibility with the first mini-boss checks.
 get roninDown(){return this.miniBossKind==='ronin'&&this.miniBossDown;}
 // Random kind, never the one already fought this run when another is available.
 chooseMiniBoss(exclude=this.firstMiniBossKind){const all=LIBERATION_STAGES.miniboss.kinds.filter(k=>this.miniBosses[k]),kinds=all.filter(k=>k!==exclude).length?all.filter(k=>k!==exclude):all;return kinds[Math.floor(Math.random()*kinds.length)%kinds.length];}
 firstPowerUp(){this.build.releaseFirstPowerUp(this.firstMiniBossKind?this.miniBossName:null,LIBERATION_STAGES.firstMiniBoss.bounty);this.setBeat('power-up');
  if(this.loadoutMode){this.loadoutMilestone('miniBosses');this.announce('MINI-BOSS DOWN','The surge is coming');}else this.announce('FIRST POWER-UP','Choose one of three upgrades');}
 spawnElite(){this.setBeat('elite');const n=this.spawnPack({packs:['E'],cap:99});if(!n){this.beat='intro';return;}this.announce('ELITE INBOUND','Elite Bruiser');}
 startSurge(){const S=LIBERATION_STAGES.surge;this.setBeat('surge');this.surgeLeft=S.count;this.surgeStart=this.stageTime;this.nextPack=this.elapsed+1;this.announce('ENEMY SURGE','Test your new power against the crowd');}
 spawnMiniBoss(kind=this.chooseMiniBoss(),{first=false}={}){this.miniBossKind=kind;this.miniBossDown=false;if(first)this.firstMiniBossKind=kind;
  const spot=this.streetSpawns()[0]||new THREE.Vector3(entryBounds.minX+12,.1,entryBounds.minZ+12);
  if(kind==='ronin'){const r=this.ronin;r.spawnPosition={x:spot.x,y:.1,z:spot.z};r.reset();r.spawn();}
  else if(kind==='titan'){const h=this.hero?.root.position||new THREE.Vector3();this.titan.spawn(spot,Math.atan2(h.x-spot.x,h.z-spot.z),{intro:'drop',health:LIBERATION_STAGES.titan.health});}
  else if(kind==='dreadnought'){
   // It comes down between the player and the far-side street, within sight, bow towards them.
   const h=this.hero?.root.position||new THREE.Vector3(),D=LIBERATION_STAGES.dreadnought,{x,z}=this.dreadnought.bestStation(h,new THREE.Vector3(spot.x-h.x,0,spot.z-h.z),D.distance);
   this.dreadnought.spawn({x,z},Math.atan2(h.x-x,h.z-z),{intro:'descend',health:D.health});}
  else this.pyroclast.spawn({x:spot.x,y:(this.options.pyroclastGround?.(spot.x,spot.z)?.y??0)+18,z:spot.z});
  const unit=this.miniBoss.combatUnit;if(first&&unit){unit.maxHealth=unit.health=Math.ceil(unit.maxHealth*LIBERATION_STAGES.firstMiniBoss.healthScale);}
  this.setBeat(first?'first-miniboss':'miniboss');this.announce(first?'MINI-BOSS INBOUND':'MINI-BOSS',this.miniBossName);}
 spawnRonin(){this.spawnMiniBoss('ronin');}
 // Which reinforcements flow during the current beat (null: none).
 spawnPlan(){const d=this.district,S=LIBERATION_STAGES;
  if(this.stage>0||this.phase==='boss')return{packs:d.packs,cap:d.cap,gap:d.gap*(this.phase==='boss'?1.8:1)-Math.min(3,this.stageTime/45)};
  switch(this.beat){
   case 'intro':return S.intro;
   case 'elite':case 'first-miniboss':case 'power-up':return null;
   case 'surge':return this.surgeLeft>0?S.surge:null;
   case 'miniboss':return S.miniboss.trickle;
   default:return{packs:d.packs,cap:d.cap,gap:d.gap-Math.min(3,this.stageTime/90)};
  }}
 updateStages(dt){const S=LIBERATION_STAGES,t=this.stageTime;this.beatTime+=dt;
  if(this.beat==='intro'&&t>=S.elite.at)this.spawnMiniBoss(this.chooseMiniBoss(null),{first:true});
  else if(this.beat==='first-miniboss'&&this.miniBossDown)this.firstPowerUp();
  else if(this.beat==='elite'&&this.elite&&!this.elite.spawned)this.firstPowerUp();
  else if(this.beat==='power-up'&&!this.upgradePending)this.startSurge();
  else if(this.beat==='surge'&&(this.surgeLeft<=0&&this.packActors.filter(a=>a.combatUnit?.alive).length<=3||t-this.surgeStart>=S.surge.until))this.setBeat('hold');
  else if(this.beat==='hold'&&t>=S.stage2){this.setBeat('stage2');this.announce('STAGE 2','Build your identity');}
  else if(this.beat==='stage2'&&t>=S.miniboss.at)this.spawnMiniBoss();
  else if(this.beat==='miniboss'&&this.miniBossDown){this.build.miniBossReward(this.miniBossName);this.setBeat('identity');if(this.loadoutMode){this.loadoutMilestone('miniBosses');this.announce('MINI-BOSS DEFEATED','Hold the district');}else this.announce('MINI-BOSS DEFEATED','Choose another upgrade');}
 }
 objective(){const S=LIBERATION_STAGES,t=this.stageTime,left=s=>clock(Math.max(0,Math.ceil(s-t)));
  if(this.phase==='cleared')return 'Bastion defeated';if(this.phase==='boss')return 'Defeat '+this.district.boss;
  if(this.stage>0)return this.district.boss+' in '+left(this.district.seconds);
  switch(this.beat){
   case 'intro':return 'Stage 1 · Build your foundation · Mini-boss in '+left(S.elite.at);
   case 'first-miniboss':return 'Stage 1 · Defeat '+(this.miniBossKind==='ronin'?'the ':'')+this.miniBossName;
   case 'elite':return 'Stage 1 · Defeat the Elite Bruiser';
   case 'power-up':return 'Stage 1 · Choose your first power-up';
   case 'surge':return 'Stage 1 · Enemy surge';
   case 'hold':return 'Stage 1 · Stage 2 in '+left(S.stage2);
   case 'stage2':return 'Stage 2 · Build your identity · Mini-boss in '+left(S.miniboss.at);
   case 'miniboss':return 'Stage 2 · Defeat '+(this.miniBossKind==='ronin'?'the ':'')+this.miniBossName;
   default:return 'Stage 2 · '+this.district.boss+' in '+left(this.district.seconds);
  }}
 // Defeated robots roll their tier's drop table; a hit boss tier always drops.
 dropHealth(unit){if(!this.build||this.ended||unit?.kind!=='robot'||!unit.entity?.root)return;this.pickups.drop(this.enemyTier(unit),unit.entity.root.position);}
 collectPickup(amount){const healed=this.build.heal(amount);if(healed>0)this.combat?.events?.emit('heal',{amount:healed});}
 disable(unit){this.dropHealth(unit);const boss=this.miniBoss;if(boss&&unit===boss.combatUnit){boss.destroy();this.miniBossDown=true;return true;}
  const skitter=this.skitters.find(s=>s.combatUnit===unit);if(skitter){skitter.destroy();return true;}
  const carrier=this.carrierDrones.find(d=>d.combatUnit===unit);if(carrier){carrier.destroy();return true;}return super.disable(unit);}
 syncWrecks(){super.syncWrecks();this.ronin?.syncWrecks();for(const drone of this.carrierDrones)drone.syncWrecks();}
 boss(){
  this.phase='boss';
  if(this.stage===0){
   const walker=this.options.walker;
   walker.spawnOrigin={x:0,z:entryBounds.maxZ};walker.reset({yaw:Math.PI});walker.root.visible=true;
   walker.applyWalkPose(walker.walkPose);
   walker.combatUnit.alive=true;walker.combatUnit.health=walker.combatUnit.maxHealth;
   walker.combatUnit.shapes=walker.shapes();this.options.startArsenal();
  }
  this.onEvent(this.district.boss+' inbound.');
 }
 update(dt,time){
  if(!this.build||this.ended||this.upgradePending)return;
  this.time=time;this.elapsed+=dt;this.stageTime+=dt;
  if(this.phase==='cleared'){
   if(this.elapsed-this.clearedAt>=5){this.phase='won';if(this.loadoutMode)this.loadoutMilestone('wins');}
   this.options.ui.sync(this);return;
  }
  const b=this.build;b.tick(dt);this.combat.step(dt);
  this.paceApproach();this.bruisers.update(dt,time);const boss=this.miniBoss;if(boss?.spawned){boss.update(dt,time);if(boss.combatUnit&&!boss.combatUnit.alive)this.miniBossDown=true;}
  const targets=this.getTargets();
  for(const actor of this.flightDrones)if(actor.spawned)actor.update(dt,targets);
  for(const actor of this.carrierDrones)if(actor.spawned)actor.update(dt,targets);
  this.updateSkitters(dt,time);
  if(this.ended)return;
  this.collect();
  if(this.hero)this.pickups.update(dt,this.hero.root.position,amount=>this.collectPickup(amount));
  if(this.stage===0&&this.phase==='boss'&&!this.options.walker.dead){
   const origin=this.options.walker.spawnOrigin;
   origin.z=Math.max(walkerHomeZ,origin.z-dt*4);
  }
  if(this.stage===0&&this.phase==='streets')this.updateStages(dt);
  if(this.phase==='streets'&&this.stageTime>=this.district.seconds&&(this.stage>0||!this.miniBoss?.spawned||this.miniBossDown))this.boss();
  if(this.phase==='boss'&&(this.stage===0?this.options.walker.dead:this.options.finalBossDefeated())){
   b.bossReward(this.stage===1);if(this.loadoutMode)this.loadoutMilestone('districts');
   if(this.stage===1){
    this.clearedAt=this.elapsed;this.phase='cleared';

   }
   else{this.stage++;this.stageTime=0;this.pack=0;this.phase='streets';this.nextPack=this.elapsed+4;}
  }
  if(this.elapsed>=this.nextScan){this.recycleStragglers();this.nextScan=this.elapsed+1;}
  const plan=this.phase==='cleared'?null:this.spawnPlan();
  if(plan&&this.elapsed>=this.nextPack){
   const entered=this.spawnPack(plan);if(this.beat==='surge'&&this.stage===0)this.surgeLeft-=entered;this.nextPack=this.elapsed+Math.max(1,plan.gap);
  }
  this.options.ui.sync(this);
 }
}
