import * as THREE from './vendor/three.module.js';
import {DREADNOUGHT} from './dreadnought-config.js?v=merge-4';
import {DreadnoughtModel} from './dreadnought-model.js?v=merge-4';
import {DreadnoughtFX} from './dreadnought-fx.js?v=merge-4';
import {TargetAwareness,coverBlocked} from './target-awareness.js?v=r378x';
import {DreadnoughtDebris} from './dreadnought-debris.js?v=r378x';
import {HullSplit} from './dreadnought-split.js?v=r378x';
import {segmentBoxFraction} from './combat-collision.js?v=merge-4';
import {sfx} from './sfx.js?v=merge-4';
import {COMBAT_DRONE} from './combat-drone-config.js?v=r378x';
import {BunkerBarrage} from './dreadnought-bunker-fire.js?v=merge-4';
// DREADNOUGHT battleship boss. It descends from the sky onto station above the rooftops and fights with every
// battery at once: four ventral turrets launch slow photon torpedoes with a wide blast, two dorsal gatling deck
// guns hose any hero who lands on its walkable upper deck (knocking them off), and the main attacks take turns:
// - VLS missile ripple: hatches open, micro-missiles climb and dive on marked points around the target;
// - keel ion cannon: bow-on, it charges (sight line) and then sweeps a beam after the target, burning through
//   buildings; hits on the cannon while it charges overload it, blowing the shot and stunning the ship;
// - drone launch: it drops to `deploy` height, opens the hangar (a weak point while open) and launches combat
//   drones that fly down to the target.
// Turrets can be destroyed one by one. At `overdrive.at` health it goes to battle stations (faster batteries,
// bigger ripples, longer sweeps, more drones). Destroyed, it noses over, burns and crashes into the city.
const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
const ease=t=>t*t*(3-2*t);
const UP=new THREE.Vector3(0,1,0);
const ATTACKS=['cannon','missiles','drones'];
// 2D footprint geometry (x, z): the hull as an oriented rectangle, buildings as axis-aligned boxes.
function hullCorners(x,z,yaw,hl,hw){const c=Math.cos(yaw),s=Math.sin(yaw);return [[hw,hl],[-hw,hl],[-hw,-hl],[hw,-hl]].map(([a,b])=>[x+a*c+b*s,z-a*s+b*c]);}
const boxCorners=b=>[[b.minX,b.minZ],[b.maxX,b.minZ],[b.maxX,b.maxZ],[b.minX,b.maxZ]];
function segDist(p,a,b){const dx=b[0]-a[0],dz=b[1]-a[1],l=dx*dx+dz*dz,t=l?Math.max(0,Math.min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dz)/l)):0;return Math.hypot(p[0]-a[0]-dx*t,p[1]-a[1]-dz*t);}
function separated(P,Q){for(const poly of [P,Q])for(let i=0;i<4;i++){const a=poly[i],b=poly[(i+1)%4],nx=b[1]-a[1],nz=a[0]-b[0];let pmin=Infinity,pmax=-Infinity,qmin=Infinity,qmax=-Infinity;
 for(const v of P){const d=v[0]*nx+v[1]*nz;pmin=Math.min(pmin,d);pmax=Math.max(pmax,d);}for(const v of Q){const d=v[0]*nx+v[1]*nz;qmin=Math.min(qmin,d);qmax=Math.max(qmax,d);}if(pmax<qmin||qmax<pmin)return true;}return false;}
// Gap between the hull footprint and a building footprint (0 when they overlap).
// Distance between the hull's axis-aligned bounds and a building box: a cheap lower bound on footprintGap (the hull
// lies inside its bounds), so a building whose bound is already past a threshold can be skipped without the exact test.
function hullBounds(P){let minX=Infinity,maxX=-Infinity,minZ=Infinity,maxZ=-Infinity;for(const v of P){if(v[0]<minX)minX=v[0];if(v[0]>maxX)maxX=v[0];if(v[1]<minZ)minZ=v[1];if(v[1]>maxZ)maxZ=v[1];}return{minX,maxX,minZ,maxZ};}
function apart(a,b){
 return b.minX>a.maxX||a.minX>b.maxX||b.minZ>a.maxZ||a.minZ>b.maxZ;
}
function boundsGap(a,b){const dx=Math.max(0,b.minX-a.maxX,a.minX-b.maxX),dz=Math.max(0,b.minZ-a.maxZ,a.minZ-b.maxZ);return Math.hypot(dx,dz);}
function footprintGap(P,b){const Q=boxCorners(b);if(!separated(P,Q))return 0;let d=Infinity;for(let i=0;i<4;i++){for(const v of P)d=Math.min(d,segDist(v,Q[i],Q[(i+1)%4]));for(const v of Q)d=Math.min(d,segDist(v,P[i],P[(i+1)%4]));}return d;}

export class Dreadnought {
 get isBoss(){return true;}// bosses: a vampire lunge drains 2 s, then backflips off
 // Elites and bosses ignore tag fear (see enemy-fear.js).
 get resistsFear(){return true;}
 constructor(scene,damage,model,options={},config=DREADNOUGHT){
  Object.assign(this,{scene,damage,options,config,id:'evac-raider-dreadnought',type:'dreadnought',evac:true});
  this.random=options.random||Math.random;
  this.ship=new DreadnoughtModel(model,config);this.root=this.ship.root;this.root.visible=false;scene.add(this.root);
  this.fx=new DreadnoughtFX(scene);this.fx.setEnabled(false);
  // It loses track of a hero it has not seen for 7 s and keeps flying the way it last saw them (see target-awareness.js).
  this.aware=new TargetAwareness({blocked:coverBlocked((a,b,o,r)=>this.options.trace?.(a,b,o,r),this.id),origin:()=>this.ship.point([0,2,2]),seconds:7});
  this.split=new HullSplit(scene,{groundAt:(x,z)=>this.impactGround(x,z),random:()=>this.random(),smoke:(p,s,l,r)=>this.fx.smoke(p,s,l,r),blast:(p,r)=>this.fx.explosion(p,r,{ground:false})});
  this.debris=new DreadnoughtDebris(scene,{groundAt:(x,z)=>this.groundAt(x,z),random:()=>this.random(),smoke:(p,s,l,r)=>this.fx.smoke(p,s,l,r)});
  // Combat drones the hangar launches. Their owner (Combat Testing / City Liberation) updates them.
  this.drones=options.drones||[];
  this.keel=1.95*config.scale; // hull centre to the bottom of the turrets
  // Walkable upper deck: slabs heroes can land, walk and ride on (moving platforms, see heroPlatforms in battle.js).
  const D=config.deck;this.decks=D.slabs.map(([x,top,z,w,l],i)=>({isPlatform:true,type:'slab',state:'intact',id:'dreadnought-deck-'+i,local:new THREE.Vector3(x,top,z),
   size:[w*config.scale,D.thickness,l*config.scale],body:{position:new THREE.Vector3(),quaternion:new THREE.Quaternion()},isActive:()=>this.mode==='active'&&this.state.name!=='intro'}));
  this.reset();
 }
 reset(){
  this.damage.units=this.damage.units.filter(u=>u.entity!==this);this.combatUnit=null;
  this.spawned=false;this.mode='inactive';this.lastImpact=null;this.aware.reset();this.root.visible=false;this.debris?.clear();this.split?.clear();this.fx.clear();this.fx.setEnabled(false);
  this.root.position.set(0,0,0);this.root.rotation.set(0,0,0);this.ship.body.position.set(0,0,0);this.ship.body.rotation.set(0,0,0);
  this.vel=new THREE.Vector3();this.blockAt=Infinity;this.yawRate=0;this.lean=0;this.dip=0;this.prevAlong=undefined;this.time=0;this.target=null;this.retarget=0;
  this.state={name:'inactive',t:0,duration:0};this.attack=null;this.lastAttack=null;this.forced=null;
  this.overdrive=false;this.stunRemaining=0;this.overload=0;this.charging=false;this.pending=null;this.deploying=false;
  // fx.clear() above hid every bolt, missile and decal.
  this.slide=null;this.wrecks=[];this.pops=[];this.rounds=[];this.missiles=[];this.tracers=[];this.hitClock=new Map();this.droneCooldown=0;this.warn=null;this.stationAt=null;this.stationClock=0;this.deathTime=0;this.crashed=false;this.sinkTime=0;
  this.turrets=this.ship.turrets.map((art,i)=>{this.ship.reviveTurret(art);return {art,id:art.id,health:this.config.turrets.health,dead:false,shots:0};});this.battery=this.config.turrets.firstDelay;this.turretTurn=0;
  this.sys={cannon:{health:this.config.systems.cannon,dead:false},hangar:{health:this.config.systems.hangar,dead:false},vls:this.ship.vls.map((v,i)=>{this.ship.reviveVLS(v);v.id='vls-'+i;return{v,id:v.id,health:this.config.systems.vls,dead:false};})};this.ship.reviveCannon();this.ship.reviveHangar();
  for(const old of this.gatlings||[])if(old.cone){this.scene.remove(old.cone);old.cone.geometry.dispose();old.cone.material.dispose();}
  this.gatlings=this.ship.gatlings.map(art=>{this.ship.reviveGatling(art);return {art,id:art.id,health:this.config.gatlings.health,dead:false,state:'idle',clock:0,fireAt:0,spin:0,shots:0,target:null};});
  this.ship.setHatches(0);this.ship.setBay(0);this.ship.setThrust(.5,.25);this.ship.setGlow(1);this.ship.setHeat(0);this.ship.cannon.pitch=.25;this.ship.cannon.yaw=0;this.ship.cannon.pivot.rotation.set(.25,0,0);
  this.stats={attacks:0,cannon:0,missileVolleys:0,missiles:0,launches:0,dronesLaunched:0,turretShots:0,turretsDestroyed:0,gatlingShots:0,gatlingsDestroyed:0,overloads:0,beamTicks:0,
   heroHits:{},worldImpacts:0,damageByPart:{},redirectedRounds:0,redirectHits:0};
  for(const d of this.drones)if(d.spawned)d.reset();
 }
 // intro 'descend': from intro.height above station down onto it (eased), lift thrusters blazing, a target ring
 // on the street below; 'none': it is simply on station.
 spawn(position={x:0,z:0},yaw=0,{intro='descend',health=this.config.health}={}){
  this.reset();this.hold=false;this.scriptedFlight=false;
  const x=position.x,z=position.z;this.root.position.set(x,this.stationHeight(x,z),z);this.root.rotation.y=yaw;
  this.combatUnit=this.damage.add(this.id,'robot',this,health);
  this.spawned=true;this.mode='active';this.root.visible=true;this.fx.setEnabled(true);
  this.droneCooldown=this.config.drones.firstDelay; // it opens with its guns; the hangar follows
  if(intro==='descend'){
   const I=this.config.intro;this.introTo=this.root.position.y;this.root.position.y+=I.height;this.setState('intro',I.seconds);
   this.warn=this.fx.kit.decal('warn',new THREE.Vector3(x,this.groundAt(x,z),z),I.downwashRadius,1e9);
  }else this.setState('opening',this.config.openingDelay);
  this.root.updateMatrixWorld(true);this.sync();
  this.options.onEvent?.(intro==='descend'?'A DREADNOUGHT battleship is descending on the city!':'The DREADNOUGHT is on station.');
 }
 get dead(){return this.mode!=='active';}
 recordHit(){}
 noticeDamageFrom(){}
 stun(seconds){if(this.mode==='active'&&this.state.name!=='intro')this.stunRemaining=Math.max(this.stunRemaining,seconds*.3);}
 // ---- helpers ------------------------------------------------------------------
 groundAt(x,z){return this.options.groundHeight?.(x,z)??0;}
 impactGround(x,z){const p=this.options.rainLanding?.(x,z);return p?p.y:this.groundAt(x,z);}
 targets(){const R=this.options.awareRange??Infinity;return this.aware.filter((this.options.getTargets?.()||[]).filter(u=>u.alive&&u.shapes?.length&&(R===Infinity||this.flatDistance(this.heroPosition(u))<=R)));}
 // Always a Vector3: allied soldiers (Missions 1 and 2) carry plain {x,y,z} shape centres.
 heroPosition(u){return new THREE.Vector3().copy(u.shapes[0].center);}
 heroFeet(u){return u.entity?.root?.position.y??this.heroPosition(u).y-1.4;}
 grounded(u,height=1.4){const p=this.heroPosition(u);return this.heroFeet(u)-this.impactGround(p.x,p.z)<height;}
 flatDistance(p){return Math.hypot(p.x-this.root.position.x,p.z-this.root.position.z);}
 bearing(p){return Math.atan2(p.x-this.root.position.x,p.z-this.root.position.z);}
 forward(){const y=this.root.rotation.y;return new THREE.Vector3(Math.sin(y),0,Math.cos(y));}
 pickTarget(){
  const list=this.targets();if(!list.length)return null;
  const active=list.find(u=>u.entity?.active);if(active)return active;
  return list.reduce((a,b)=>this.flatDistance(this.heroPosition(a))<=this.flatDistance(this.heroPosition(b))?a:b);
 }
 // Hull centre height on station over (x,z): the keel clears every roof within half a hull length by
 // `clearance`, and never drops under `cruise` (or `deploy` while launching drones).
 // The roofs that count are those under the hull's footprint (an oriented 59 x 25 m rectangle at `yaw`, the current
 // heading by default, plus a metre). With `cap`, roofs that would need the hull above it are left out (the flight
 // steers round those instead).
 hull(x,z,yaw=this.root.rotation.y,margin=1){const S=this.config.scale;return hullCorners(x,z,yaw,9.3*S+margin,3.9*S+margin);}
 needs(b){return (b.top??36)+this.config.clearance+this.keel;}
 stationHeight(x,z,deploy=false,cap=Infinity,yaw=this.root.rotation.y){
  const P=this.hull(x,z,yaw),PB=hullBounds(P);let roof=this.groundAt(x,z);
  for(const b of this.options.getBuildingBoxes?.()||[]){
   // footprintGap(P,b)>0 exactly when the footprints are separated; apart bounds are always separated.
   if((b.top??36)<=roof||apart(PB,b)||this.needs(b)>cap||separated(P,boxCorners(b)))continue;roof=Math.max(roof,b.top??36);
  }
  return Math.max(this.groundAt(x,z)+(deploy?this.config.deploy:this.config.cruise),roof+this.config.clearance+this.keel);
 }
 hurtHero(u,point,power,{knock=10,lift=6,from=null,attack='other'}={}){
  const h=u.entity;if(!h||h.isDamageProtected?.())return false;
  if(h.receiveEyeHit?.(point,power*(this.options.heroPowerScale??1),undefined,from||this.root.position)===false)return false;
  this.stats.heroHits[attack]=(this.stats.heroHits[attack]||0)+1;
  const c=this.heroPosition(u),away=c.clone().sub(from||point).setY(0);if(away.lengthSq()<1e-4)away.set(this.random()-.5,0,this.random()-.5);
  away.normalize().multiplyScalar(knock);away.y=lift;(h.motion?.body||h.motion)?.applyKnockback?.(away,{duration:.5,drag:1.6});
  return true;
 }
 // Solid cover between a point and a hero (a tower, rock or wall): the cannon does not burn through it. The beam's damage is checked from the
 // muzzle itself, so the splash around the burn point cannot leak round a corner onto a hero who is hiding from the gun.
 covered(from,c){
  if(this.hullBlocks(from,c))return true;
  const hit=this.options.trace?.(from,c,this.id,.15);
  return !!hit&&hit.kind==='building'&&hit.t<.97;
 }
 hurtArea(point,radius,power,{groundOnly=false,key=null,interval=0,exclude=null,sight=null,...o}={}){
  let hits=0;
  for(const u of this.targets()){
   if(u===exclude)continue;const c=this.heroPosition(u);if(c.distanceTo(point)>radius+.6)continue;if(sight&&this.covered(sight,c))continue;if(groundOnly&&!this.grounded(u))continue;
   if(key){const id=key+':'+u.id;if(this.time<(this.hitClock.get(id)||0))continue;this.hitClock.set(id,this.time+(interval||1e9));}
   if(this.hurtHero(u,point,power,o))hits++;
  }
  return hits;
 }
 // World impacts (building damage + debris physics) are merged: a second one inside the same blast radius within a short window
 // is skipped, so a burst of bolts on one spot costs one destruction pass instead of many. Crash and ground impacts differ in place or time, so they pass.
 impact(point,radius,hit=null){
  const last=this.lastImpact,near=last&&this.time-last.t<.18&&Math.hypot(point.x-last.x,point.y-last.y,point.z-last.z)<Math.max(radius,last.radius)*.5;
  if(near){this.stats.mergedImpacts=(this.stats.mergedImpacts||0)+1;return;}
  this.lastImpact={x:point.x,y:point.y,z:point.z,radius,t:this.time};this.stats.worldImpacts++;this.options.onImpact?.(point,radius,hit);
 }
 setState(name,duration=0,extra={}){this.state={name,t:0,duration,...extra};}
 // Weak points: hit part -> damage multiplier. A turret also loses its own health; cannon damage while it charges
 // builds the overload; the hangar is only soft while its doors are open.
 // Individually damageable hardware flashes red when hit; plain hull does not.
 flashNodes(part){if(this.mode!=='active')return null;const t=this.turrets.find(x=>x.id===part);if(t)return t.dead?null:[t.art.mount];const g=this.gatlings.find(x=>x.id===part);if(g)return g.dead?null:[g.art.mount];const v=this.sys.vls.find(x=>x.id===part);if(v)return v.dead?null:[v.v.group];if(part==='cannon')return this.sys.cannon.dead?null:[this.ship.cannon.pivot,...this.ship.cannon.fixed];if(part==='hangar')return !this.sys.hangar.dead&&this.ship.bay>.5?[this.ship.hangar.group]:null;
  // Hits on the main body (hull, prow, bridge, engines) flash the hull plating red.
  if(['hull','prow','bridge','engine'].includes(part)&&this.ship.meshes?.length)return this.ship.meshes;return null;}
 modifyDamage(power,point,part){
  if(this.mode!=='active')return 0;
  const P=this.config.parts,turret=this.turrets.find(t=>t.id===part),gatling=this.gatlings.find(g=>g.id===part);
  const vls=this.sys.vls.find(x=>x.id===part);
  let scale=vls?P.vls:turret?P.turret:gatling?P.gatling:part==='cannon'?(this.charging?P.cannonCharging:P.cannon):part==='hangar'?(this.ship.bay>.5?P.hangar:P.hull):(P[part]??P.hull);
  const dealt=power*scale,key=turret?'turret':part||'hull';this.stats.damageByPart[key]=(this.stats.damageByPart[key]||0)+dealt;
  if(part==='cannon'&&this.charging){this.overload+=dealt;if(this.overload>=this.config.cannon.overloadFraction*this.combatUnit.maxHealth)this.pending??='overload';}
  if(turret&&!turret.dead){turret.health-=dealt;if(turret.health<=0)this.killTurret(turret);}
  if(gatling&&!gatling.dead){gatling.health-=dealt;if(gatling.health<=0)this.killGatling(gatling);}
  if(vls&&!vls.dead){vls.health-=dealt;if(vls.health<=0)this.killVLS(vls);}
  if(part==='cannon'&&!this.sys.cannon.dead){this.sys.cannon.health-=dealt;if(this.sys.cannon.health<=0)this.killSystem('cannon');}
  if(part==='hangar'&&!this.sys.hangar.dead&&this.ship.bay>.5){this.sys.hangar.health-=dealt;if(this.sys.hangar.health<=0)this.killSystem('hangar');}
  this.ship.hit(Math.min(1,dealt/160));
  return dealt;
 }
 // Full health of the hardpoint a hit part belongs to (0 for the hull, bridge, prow, engine and hangar).
 hardpointHealth(part){
  if(!part)return 0;const C=this.config;
  if(this.turrets.some(t=>t.id===part))return C.turrets.health;
  if(this.gatlings.some(g=>g.id===part))return C.gatlings.health;
  if(part==='cannon')return C.systems.cannon;
  if(this.sys.vls.some(x=>x.id===part))return C.systems.vls;
  return 0;
 }
 // A destroyed weapon goes up in a blast (sparks and debris too) and its nub smokes until the ship is gone or reset.
 wreck(at,size,anchor=null){
  this.fx.weaponBlast(at,size);this.pops.push({at:at.clone(),size:size*.6,t:.16});
  if(anchor)this.wrecks.push({anchor,t:0});
 }
 updateWrecks(dt){
  // Once the wreck is out of sight and its debris is gone, stop the wreck smoke and any queued blasts too.
  if(this.mode==='dead'&&!this.root.visible&&!(this.debris?.pieces.length)){this.wrecks.length=0;this.pops.length=0;}
  for(const q of [...this.pops]){q.t-=dt;if(q.t>0)continue;this.pops.splice(this.pops.indexOf(q),1);this.fx.weaponBlast(q.at,q.size);}
  for(const w of this.wrecks){w.t-=dt;if(w.t>0)continue;w.t=.16+this.random()*.12;const p=w.anchor();this.fx.smoke(p,1.6+this.random()*.8);if(this.random()<.25)this.fx.kit.kit.spark(p,3,2.5,1.5,{life:.5,size:.1,gravity:8});}
 }
 killTurret(t){
  t.dead=true;this.stats.turretsDestroyed++;this.ship.killTurret(t.art);if(this.combatUnit)this.combatUnit.shapes=this.combatUnit.shapes.filter(s=>s.part!==t.id);
  const p=t.art.yaw.getWorldPosition(new THREE.Vector3());this.wreck(p,4,()=>t.art.yaw.getWorldPosition(new THREE.Vector3()));
  const left=this.turrets.filter(x=>!x.dead).length;
  this.options.onEvent?.(left?'Dreadnought turret destroyed: '+left+' left.':'All Dreadnought turrets destroyed!');
 }
 // Cannon / hangar / VLS destruction: the weapon is gone for good, and an attack that needs it is called off.
 killSystem(name){
  const s=this.sys[name];s.dead=true;this.stats.systemsDestroyed=(this.stats.systemsDestroyed||0)+1;
  const at=name==='cannon'?this.ship.cannonMuzzle():this.ship.hangarLaunch();
  if(name==='cannon'){this.ship.killCannon();this.fx.setBeam(null);this.fx.setCharge(null);this.fx.setSight(null);this.charging=false;}else this.ship.killHangar();
  if(this.combatUnit)this.combatUnit.shapes=this.combatUnit.shapes.filter(x=>x.part!==name);
  this.wreck(at,5,()=>this.ship.cannonMuzzle());this.options.onEvent?.(name==='cannon'?'Dreadnought keel ion cannon destroyed!':'Dreadnought hangar destroyed: no more drones!');
  if(this.attack===(name==='cannon'?'cannon':'drones'))this.toIdle();
 }
 killVLS(x){
  x.dead=true;this.stats.systemsDestroyed=(this.stats.systemsDestroyed||0)+1;this.ship.killVLS(x.v);
  if(this.combatUnit)this.combatUnit.shapes=this.combatUnit.shapes.filter(s=>s.part!==x.id);
  this.wreck(this.ship.vlsCell(x.v,0),4,()=>this.ship.vlsCell(x.v,0));
  const left=this.sys.vls.filter(y=>!y.dead).length;this.options.onEvent?.(left?'Dreadnought missile block destroyed.':'All Dreadnought missile blocks destroyed!');
  if(!left&&this.attack==='missiles')this.toIdle();
 }
 killGatling(g){
  g.dead=true;g.state='idle';if(g.cone)g.cone.visible=false;this.stats.gatlingsDestroyed++;this.ship.killGatling(g.art);if(this.combatUnit)this.combatUnit.shapes=this.combatUnit.shapes.filter(s=>s.part!==g.id);
  this.wreck(g.art.mount.getWorldPosition(new THREE.Vector3()),4,()=>g.art.mount.getWorldPosition(new THREE.Vector3()));this.options.onEvent?.('Dreadnought deck gun destroyed.');
 }
 // Hull-local (source units) position of a world point, and whether it is on or over the walkable deck.
 // The ship's own armour between two points: its guns hang under the keel, so they cannot fire through the hull at someone on top of it.
 hullBlocks(from,to){
  const shapes=this.combatUnit?.shapes;if(!shapes)return false;
  for(const s of shapes){if(!['hull','prow','bridge','engine'].includes(s.part))continue;const f=segmentBoxFraction(from,to,s.center,s.half,s.rotation,.15);if(f!==null&&f<.97)return true;}
  return false;
 }
 gatlingEye(){const g=this.gatlings[0];return g?g.art.muzzle.getWorldPosition(new THREE.Vector3()):this.root.position.clone();}
 // A hero standing on the upper deck (within a few metres of it).
 riding(u){if(!u?.shapes?.length)return false;const f=u.entity?.root?.position;if(!f)return false;const l=this.ship.hull.worldToLocal(f.clone());return Math.abs(l.x)<4.2&&l.z>-7.2&&l.z<12.2&&l.y>.9&&l.y<2+3/this.config.scale;}
 overDeck(point,{rear=false}={}){const l=this.ship.hull.worldToLocal(point.clone()),G=this.config.gatlings,above=G.above/this.config.scale;return Math.abs(l.x)<4.2&&l.z>-7.2&&l.z<(rear?G.rearZ??12.2:12.2)&&l.y>.9&&l.y<2+above;}
 // A wreck can still be stood on (falling, crashed or sinking) until it has disappeared.
 walkableDecks(){return this.spawned&&this.root.visible&&(this.mode==='active'?this.state.name!=='intro':this.mode==='dying'||this.mode==='dead')?this.decks:[];}
 updateDecks(){const q=this.ship.hull.getWorldQuaternion(new THREE.Quaternion()),down=new THREE.Vector3(0,-1,0).applyQuaternion(q);
  for(const d of this.decks){this.ship.point(d.local,d.body.position).addScaledVector(down,d.size[1]/2);d.body.quaternion.copy(q);}}
 aimPoint(from){
  const pts=[];
  // From above (a hero on or over the deck) only the topside counts: the deck guns and the bridge dome.
  if(from&&from.y>this.root.position.y+2){for(const g of this.gatlings)if(!g.dead)pts.push(g.art.yaw.getWorldPosition(new THREE.Vector3()));pts.push(this.ship.point([0,1.9,-1]));}
  else{
   if(this.ship.bay>.5)pts.push(this.ship.hangarLaunch());
   if(this.charging)pts.push(this.ship.cannonMuzzle());
   for(const t of this.turrets)if(!t.dead)pts.push(t.art.yaw.getWorldPosition(new THREE.Vector3()));
   pts.push(this.ship.point([0,-1.2,2.6]));
  }
  if(!from)return pts[0];
  return pts.reduce((a,b)=>a.distanceToSquared(from)<=b.distanceToSquared(from)?a:b);
 }
 destroy(){
  if(this.mode!=='active')return;
  this.endAttack();this.mode='dying';this.deathTime=0;this.setState('dying',this.config.death.seconds);
  if(this.combatUnit){this.combatUnit.alive=false;this.combatUnit.shapes=[];}
  if(this.warn){this.fx.kit.removeDecal(this.warn);this.warn=null;}
  this.options.onEvent?.('The DREADNOUGHT is going down!');
 }
 // ---- main loop --------------------------------------------------------------------
 update(dt,time=0){
  if(!this.spawned)return;
  this.debris.update(dt);
  this.time+=dt;this.aware.update(dt);
  // Quiet engine bed while the ship is alive; it fades out on its own once it starts dying.
  if(this.mode==='active')sfx.loop('dreadnought-engine','dreadnoughtEngine',{at:this.root.position,volume:1});
  if(this.mode==='dying'||this.mode==='dead')this.updateDeath(dt);
  else{
   if(!this.overdrive&&this.combatUnit.health<=this.combatUnit.maxHealth*this.config.overdrive.at)this.enterOverdrive();
   this.updateDamageState(dt);
   if(this.pending)this.resolvePending();
   const stunned=this.stunRemaining>0;this.stunRemaining=Math.max(0,this.stunRemaining-dt);
   this.retarget-=dt;if(this.retarget<=0||!this.target?.alive||!this.target.shapes?.length||this.aware.lost(this.target)){this.target=this.pickTarget();this.retarget=3;}
   this.droneCooldown-=dt;
   // `hold`: neither flies nor fires. `scriptedFlight`: a scripted fly-in (Mission 2) owns the hull's position, but it targets and fires normally.
   if(!this.hold){this.updateBrain(dt,stunned);if(!this.scriptedFlight)this.updateFlight(dt,stunned);}
   this.root.updateMatrixWorld(true);
   if(!this.hold){this.updateTurrets(dt,stunned);this.updateGatlings(dt,stunned);}
  }
  this.root.updateMatrixWorld(true);this.updateWrecks(dt);
  this.updateRounds(dt);this.updateMissiles(dt);this.updateTracers(dt);
  if(this.options.bunkerPoint)(this.bunkerFire||=new BunkerBarrage(this)).update(dt);
  this.ship.update(dt);this.updateDecks();this.sync();this.fx.update(dt);
 }
 enterOverdrive(){
  this.overdrive=true;this.ship.setGlow(1.5);
  this.options.onEvent?.('DREADNOUGHT BATTLE STATIONS: faster batteries, bigger missile ripples, more drones.');
  this.fx.explosion(this.ship.point([0,1.6,-1]),4,{ground:false});
 }
 resolvePending(){
  const p=this.pending;this.pending=null;
  if(p==='overload'){
   this.stats.overloads++;this.fx.explosion(this.ship.cannonMuzzle(),6,{ground:false});
   this.options.onEvent?.('Ion cannon overloaded: the DREADNOUGHT is reeling!');
   this.endAttack();this.stunRemaining=Math.max(this.stunRemaining,this.config.cannon.stun);this.setState('idle',this.config.cannon.stun+1);
  }
 }
 updateBrain(dt,stunned){
  const s=this.state;s.t+=dt;
  if(s.name==='intro'){this.updateIntro(dt);return;}
  if(stunned)return;
  if(s.name==='opening'||s.name==='idle'){if(s.t>=s.duration&&this.target){const forced=!!this.forced,next=this.chooseAttack();if(next&&!forced&&this.skipsFire()){s.t=0;}else if(next)this.beginAttack(next);}}
  else if(s.name==='attack')this.updateAttack(dt);
 }
 // A weapon that would fire has a skipChance (30%) of holding its fire until its next normal opportunity.
 skipsFire(){const hold=this.random()<(this.config.skipChance??0);if(hold)this.stats.skippedShots=(this.stats.skippedShots||0)+1;return hold;}
 freeDrone(){return this.drones.find(d=>!d.spawned||!d.body)||null;}
 aliveDrones(){return this.drones.filter(d=>d.spawned&&d.combatUnit?.alive).length;}
 droneCap(){return this.overdrive?this.config.drones.overdriveCap:this.config.drones.cap;}
 // Next main attack: drones when the hangar is ready and short of the cap, otherwise the cannon and the missile
 // ripple in turn (never the same attack twice running).
 chooseAttack(){
  if(this.forced){const f=this.forced;this.forced=null;return f;}
  // Someone standing on its back: the keel guns cannot reach them, so the ship rains missiles down on its own deck to drive them off.
  if(this.target&&this.riding(this.target)&&this.sys.vls.some(x=>!x.dead))return 'missiles';
  const options=ATTACKS.filter(a=>a!==this.lastAttack&&(a!=='cannon'||!this.sys.cannon.dead)&&(a!=='missiles'||this.sys.vls.some(x=>!x.dead))&&(a!=='drones'||(!this.sys.hangar.dead&&this.drones.length&&this.droneCooldown<=0&&this.aliveDrones()<this.droneCap()&&this.freeDrone())));
  if(options.includes('drones'))return 'drones';
  if(options.length)return options[Math.floor(this.random()*options.length)];
  // Only the attack that just ran may be left (everything else destroyed): repeat it, or stand down.
  return ATTACKS.find(a=>(a==='cannon'&&!this.sys.cannon.dead)||(a==='missiles'&&this.sys.vls.some(x=>!x.dead)))||null;
 }
 beginAttack(name){
  this.attack=name;this.lastAttack=name;this.stats.attacks++;this.setState('attack',Infinity,{phase:'start'});
  if(name==='cannon'){this.stats.cannon++;const tp=this.target?this.groundPoint(this.heroPosition(this.target)):this.root.position.clone();
   const back=this.root.position.clone().sub(tp).setY(0);if(back.lengthSq()<1)back.copy(this.forward()).negate();back.normalize();
   // The sweep starts short of the target (between it and the ship) and chases it.
   const start=this.groundPoint(tp.clone().addScaledVector(back,9));this.beam={aim:start,phase:'aim',t:0,worldAt:0,scorchAt:0,end:null};this.overload=0;}
  if(name==='missiles'){this.stats.missileVolleys++;this.volley={phase:'open',t:0,launched:0,next:0,count:this.overdrive?this.config.missiles.overdriveCount:this.config.missiles.count};
   this.options.onEvent?.('Missile ripple incoming: watch the red rings!');}
  if(name==='drones'){sfx.play('doorOpen',{at:this.root.position,volume:1.3,rate:.7});this.stats.launches++;this.launch={phase:'descend',t:0,launched:0,next:0};this.deploying=true;this.options.onEvent?.('The DREADNOUGHT is dropping to launch drones: its hangar is exposed!');}
 }
 endAttack(){
  if(this.attack==='cannon'){this.fx.setBeam(null);this.fx.setCharge(null);this.fx.setSight(null);this.charging=false;}
  if(this.attack==='missiles')this.ship.setHatches(0);
  if(this.attack==='drones'){this.ship.setBay(0);this.deploying=false;this.droneCooldown=this.config.drones.cooldown;}
  this.attack=null;this.beam=null;this.volley=null;this.launch=null;
 }
 toIdle(){const r=this.overdrive?this.config.overdriveRest:this.config.rest;this.endAttack();this.setState('idle',r[0]+this.random()*(r[1]-r[0]));}
 groundPoint(p){return new THREE.Vector3(p.x,this.impactGround(p.x,p.z),p.z);}
 updateIntro(dt){
  const s=this.state,I=this.config.intro,u=Math.min(1,s.t/s.duration),k=1-Math.pow(1-u,3);
  this.root.position.y=this.introTo+I.height*(1-k);
  this.ship.setThrust(.25,.7+.6*u);
  if(this.warn)this.warn.mesh.material.uniforms.progress.value=u;
  // Thruster wash kicks up smoke under the hull on the way down.
  if(u>.55&&this.random()<dt*14){const g=this.groundPoint(this.root.position.clone().add(new THREE.Vector3((this.random()-.5)*40,0,(this.random()-.5)*50)));this.fx.kit.puff(g,4+this.random()*3,.9,3);}
  if(u>=1){
   const p=this.groundPoint(this.root.position);if(this.warn){this.fx.kit.removeDecal(this.warn);this.warn=null;}
   this.fx.kit.decal('shock',p,I.downwashRadius*.4,.8);for(let i=0;i<10;i++){const a=i/10*Math.PI*2;this.fx.kit.puff(p.clone().add(new THREE.Vector3(Math.cos(a)*14,0,Math.sin(a)*14)),6,1.1,2);}
   this.hurtArea(p,I.downwashRadius,I.downwashPower,{groundOnly:true,knock:16,lift:5,attack:'downwash'});
   this.options.onEvent?.('The DREADNOUGHT is on station!');this.setState('opening',this.config.openingDelay);
  }
 }
 // ---- flight ---------------------------------------------------------------------------
 // Holds `standoff` from the target bow-on (closer while launching drones), banks into turns, bobs, and keeps
 // its keel above the roofs. Stunned, it drifts and lists.
 // Heavy flight. It holds `standoff` from the target bow-on (closer while launching drones), but every motion has
 // mass: thrust is capped (move.accel), braking is planned (it eases into station instead of overshooting), turns
 // build up and die away slowly (move.turn, move.turnAccel) and so do climbs (move.climbAccel). It watches the roofs
 // along its path (move.lookAhead seconds out) and starts climbing early, and steers away from any building it could
 // not clear at its present height, so the hull never ploughs into the skyline. Stunned, it drifts and lists.
 updateFlight(dt,stunned){
  if(this.state.name==='intro')return;
  const M=this.config.move,p=this.root.position,b=this.options.bounds,tp=this.target?this.heroPosition(this.target):null;
  let want=p.clone(),wantYaw=this.root.rotation.y;
  if(tp&&!stunned){
   const standoff=this.attack==='drones'?M.standoff*.55:this.attack==='cannon'?M.standoff*1.25:M.standoff;
   this.stationClock-=dt;if(this.stationClock<=0||!this.stationAt){this.stationClock=1.2;this.stationAt=this.bestStation(tp,new THREE.Vector3(p.x-tp.x,0,p.z-tp.z),standoff);}
   want.copy(this.stationAt).setY(p.y);
   wantYaw=this.attack==='cannon'&&this.beam?this.bearing(this.beam.aim):this.bearing(tp);
  }
  else if(!tp&&!stunned){
   // No target because it lost sight of every hero for 7 s: keep flying the way it last saw one.
   const h=this.aware.heading((this.options.getTargets?.()||[]).filter(u=>u.alive&&u.shapes?.length));
   if(h){want.set(p.x+h.x*60,p.y,p.z+h.z*60);wantYaw=Math.atan2(h.x,h.z);}
  }
  if(b){const m=M.boundsMargin;want.x=THREE.MathUtils.clamp(want.x,b.minX+m,b.maxX-m);want.z=THREE.MathUtils.clamp(want.z,b.minZ+m,b.maxZ-m);}
  // Horizontal: speed limited by what it can still brake from (v^2 = 2 a d), plus a push away from obstacles.
  const to=want.sub(p).setY(0),dist=to.length(),slow=this.attack==='cannon'&&this.beam?.phase!=='aim'?.35:1;
  const speed=stunned?0:Math.min(M.speed*slow,Math.sqrt(2*M.accel*.8*Math.max(0,dist-1)));
  const desired=dist>.01?to.multiplyScalar(speed/dist):new THREE.Vector3(),push=this.avoidance(M,desired);
  // A tower ahead that it will not climb over: brake so it could stop short of it while the push slides it round.
  if(this.blockAt<Infinity){const free=Math.max(0,this.blockAt-4);desired.clampLength(0,Math.max(.6,Math.sqrt(2*M.accel*.7*free)));}
  // Roofs or rock ahead that it has to climb: slow down so the (slow) climb gets there in time, instead of ramming the terrain
  // and being lifted out of it. It may need only (rise / climb rate) seconds, so the forward speed is capped at what allows that.
  {const hv=Math.hypot(desired.x,desired.z);if(hv>.05){const dx=desired.x/hv,dz=desired.z/hv,reach=this.groundAt(p.x,p.z)+this.config.cruise+M.climbOver;let limit=Infinity;
   for(let d=10;d<=120;d+=10){const rise=this.stationHeight(p.x+dx*d,p.z+dz*d,this.deploying,reach)-p.y-1;if(rise>0)limit=Math.min(limit,M.climb*.6*d/rise);}
   if(limit<hv)desired.setLength(Math.max(.7,limit));}}
  desired.add(push).clampLength(0,M.speed);
  const dv=desired.sub(new THREE.Vector3(this.vel.x,0,this.vel.z)),step=M.accel*dt*(stunned?.4:1);if(dv.length()>step)dv.setLength(step);
  this.vel.x+=dv.x;this.vel.z+=dv.z;
  // Vertical: the highest station along the path ahead, reached with limited climb rate and acceleration.
  // Roofs along the path are climbed for early; towers well above cruise are left to the avoidance (the floor below
  // is only a safety net).
  let alt=this.stationHeight(p.x,p.z,this.deploying);const cap=this.groundAt(p.x,p.z)+this.config.cruise+M.climbOver;
  for(let k=1;k<=4;k++){const t=M.lookAhead*k/4;alt=Math.max(alt,this.stationHeight(p.x+this.vel.x*t,p.z+this.vel.z*t,this.deploying,cap));}
  if(this.stationAt&&dist<M.standoff*2)alt=Math.max(alt,this.stationHeight(this.stationAt.x,this.stationAt.z,this.deploying));
  const wantClimb=THREE.MathUtils.clamp((alt-p.y)*.3,-M.climb,M.climb);
  this.vel.y+=THREE.MathUtils.clamp(wantClimb-this.vel.y,-M.climbAccel*dt,M.climbAccel*dt);
  p.addScaledVector(this.vel,dt);
  // Safety net only (the look-ahead normally keeps it clear): never sink into a roof under the hull.
  const floor=this.stationHeight(p.x,p.z,true);if(p.y<floor){
   // Clipped a tower it chose not to climb: slide out sideways instead of being hoisted onto its roof.
   const lim=this.groundAt(p.x,p.z)+this.config.cruise+M.climbOver+this.config.clearance+this.keel;
   let out=false;
   if(floor>lim){const P=this.hull(p.x,p.z,this.root.rotation.y),PB=hullBounds(P);
    for(const b of this.options.getBuildingBoxes?.()||[]){if((b.top??36)<=lim||apart(PB,b))continue;
     const cx=(b.minX+b.maxX)/2,cz=(b.minZ+b.maxZ)/2,dx=p.x-cx,dz=p.z-cz,l=Math.hypot(dx,dz)||1;
     p.x+=dx/l*M.speed*1.5*dt;p.z+=dz/l*M.speed*1.5*dt;this.vel.x=dx/l*M.speed;this.vel.z=dz/l*M.speed;out=true;break;}}
   if(!out){p.y=Math.min(floor,p.y+Math.max(M.climb*2,3)*dt);this.vel.y=Math.max(this.vel.y,0);}
  } // a bounded emergency lift, never a snap to the roof
  // Yaw with angular inertia: the turn rate eases toward what the heading error asks for.
  const err=wrap(wantYaw-this.root.rotation.y),wantRate=stunned?0:THREE.MathUtils.clamp(err*.45,-M.turn,M.turn);
  this.yawRate+=THREE.MathUtils.clamp(wantRate-this.yawRate,-M.turnAccel*dt,M.turnAccel*dt);this.root.rotation.y+=this.yawRate*dt;
  // A heavy hull leans into turns and dips its bow as it accelerates, all slowly.
  const fwd=this.forward(),along=this.vel.x*fwd.x+this.vel.z*fwd.z,body=this.ship.body,accel=this.prevAlong===undefined?0:(along-this.prevAlong)/Math.max(dt,1e-4);this.prevAlong=along;
  this.lean=THREE.MathUtils.damp(this.lean||0,-this.yawRate*M.bank*14,1.2,dt);this.dip=THREE.MathUtils.damp(this.dip||0,-accel*M.pitch*.8,1.5,dt);
  body.rotation.z=this.lean+Math.sin(this.time*.31)*.014+(stunned?.07*Math.sin(this.time*1.6):0);
  body.rotation.x=this.dip-this.vel.y*.006+(stunned?.04:0)+Math.sin(this.time*.23)*.01;
  body.position.y=Math.sin(this.time*.42)*this.config.bob;
  const moving=Math.hypot(this.vel.x,this.vel.z)/M.speed;
  this.ship.setThrust(stunned?.15+.15*Math.random():.35+.55*moving+Math.min(.3,Math.abs(accel)*.25)+(this.overdrive?.15:0),.25+Math.max(0,this.vel.y)/M.climb*.6+(this.deploying?.25:0));
  if(stunned&&this.random()<dt*6)this.fx.kit.kit.spark(this.ship.point([(this.random()-.5)*7,1,(this.random()-.5)*16]),14,3,2,{life:.6,size:.12,gravity:10});
 }
 // Steering (horizontal velocity) round buildings the hull could not clear at its present height:
 // - close by, each pushes the hull away, harder as the gap between the footprints closes inside move.avoidRange;
 // - ahead, the path is sampled up to move.lookAhead seconds out: a tower it will not climb over (more than
 //   move.climbOver above cruise) that the hull would meet there pushes it sideways, away from the tower's centre,
 //   early enough for the heavy hull to drift clear instead of stalling in front of it.
 avoidance(M,desired){
  const p=this.root.position,push=new THREE.Vector3(),dir=desired.lengthSq()>1e-4?desired.clone().normalize():null,boxes=this.options.getBuildingBoxes?.()||[];
  const cap=this.groundAt(p.x,p.z)+this.config.cruise+M.climbOver,P=this.hull(p.x,p.z),PB=hullBounds(P);this.blockAt=Infinity;
  const side=(b,k)=>{if(!dir)return;const ox=(b.minX+b.maxX)/2-p.x,oz=(b.minZ+b.maxZ)/2-p.z,s=Math.sign(dir.x*oz-dir.z*ox)||1;push.x+=dir.z*s*k;push.z+=-dir.x*s*k;};
  // All obstacles use the same seven predictions for this steering step.
  let predictions;
  for(const b of boxes){
   const need=this.needs(b);if(need<p.y-1)continue;
   const gap=boundsGap(PB,b)>=M.avoidRange?Infinity:footprintGap(P,b);// the bound already rules the push out
   if(gap<M.avoidRange){const k=(1-gap/M.avoidRange)**2*M.speed*2,nx=THREE.MathUtils.clamp(p.x,b.minX,b.maxX),nz=THREE.MathUtils.clamp(p.z,b.minZ,b.maxZ);
    let dx=p.x-nx,dz=p.z-nz;if(Math.hypot(dx,dz)<.01){dx=p.x-(b.minX+b.maxX)/2;dz=p.z-(b.minZ+b.maxZ)/2;}const l=Math.hypot(dx,dz)||1;push.x+=dx/l*k;push.z+=dz/l*k;side(b,k);}
   if(need<=cap||!dir)continue;
   if(!predictions){
    predictions=[];
    const speed=Math.max(2,Math.hypot(this.vel.x,this.vel.z));
    for(let i=1;i<=7;i++){
     const t=M.lookAhead*i/7,hull=this.hull(p.x+dir.x*speed*t,p.z+dir.z*speed*t);
     predictions.push({t,hull,bounds:hullBounds(hull),distance:speed*t});
    }
   }
   for(const sample of predictions){
    if(boundsGap(sample.bounds,b)>=2||footprintGap(sample.hull,b)>=2)continue;
    side(b,M.speed*1.8*(1-sample.t/(M.lookAhead*1.3)));
    this.blockAt=Math.min(this.blockAt,sample.distance);
    break;
   }
  }
  return push;
 }
 // Where to hold station round a target: `standoff` metres out, at the bearing (near the current one) with the
 // lowest roofs under the hull, so it does not park over the arcology or a tower block when a street is free.
 bestStation(tp,away,standoff){
  const b=this.options.bounds,m=this.config.move.boundsMargin,base=away.lengthSq()<1?Math.atan2(-this.forward().x,-this.forward().z):Math.atan2(away.x,away.z);
  let best=null;
  for(const turn of [0,.45,-.45,.9,-.9,1.5,-1.5,2.3,-2.3]){
   const a=base+turn,q=new THREE.Vector3(tp.x+Math.sin(a)*standoff,0,tp.z+Math.cos(a)*standoff);
   if(b){q.x=THREE.MathUtils.clamp(q.x,b.minX+m,b.maxX-m);q.z=THREE.MathUtils.clamp(q.z,b.minZ+m,b.maxZ-m);}
   const cost=this.stationHeight(q.x,q.z)+Math.abs(turn)*3;if(!best||cost<best.cost)best={cost,q};
  }
  return best.q;
 }
 // ---- turrets ---------------------------------------------------------------------------
 updateTurrets(dt,stunned){
  // One battery: the next torpedo goes `spacing` s after the last, from whichever live turret is aimed (turns rotate).
  const C=this.config.turrets,u=this.target,tp=u?this.heroPosition(u):null;this.battery=(this.battery??C.firstDelay)-dt;
  const live=this.turrets.filter(t=>!t.dead);if(!live.length)return;
  const ready=[];
  for(const t of live){
   if(!tp||stunned||this.state.name==='intro')continue;
   const muzzle=this.ship.muzzle(t.art,0);if(muzzle.distanceTo(tp)>C.range||this.hullBlocks(muzzle,tp))continue;
   const v=u.entity?.motion?.velocity||u.entity?.velocity,aim=tp.clone();if(v)aim.add(new THREE.Vector3(v.x||0,v.y||0,v.z||0).multiplyScalar(muzzle.distanceTo(tp)/C.speed*C.lead));
   if(this.ship.aimTurret(t.art,aim,dt,C.turnRate,{pitchMin:C.pitchMin,pitchMax:C.pitchMax})&&(!this.options.visible||this.options.visible(muzzle,tp)))ready.push({t,aim});
  }
  if(this.battery>0||!ready.length)return;
  // Skipped rotation: the weapon holds its fire and waits for its next normal firing opportunity.
  if(this.skipsFire()){this.battery=(this.overdrive?C.overdriveSpacing:C.spacing)+(this.random()-.5)*C.jitter;return;}
  const turn=this.turretTurn||0,pick=ready.sort((a,b)=>((this.turrets.indexOf(a.t)-turn+8)%4)-((this.turrets.indexOf(b.t)-turn+8)%4))[0];
  this.fireRound(pick.t,pick.aim);pick.t.shots++;this.turretTurn=(this.turrets.indexOf(pick.t)+1)%4;
  this.battery=(this.overdrive?C.overdriveSpacing:C.spacing)+(this.random()-.5)*C.jitter;
 }
 // Photon torpedo detonation: a wide flash, fireball and shock ring; buildings in the blast take damage.
 torpedoBlast(p,ground,hit,shield=false){const C=this.config.turrets;this.fx.explosion(p,C.blast,{ground});this.fx.kit.kit.glow(p,{size:C.blast*2.6,life:.35,grow:1.4,color:new THREE.Color('#ff6ad0'),peak:.8});
  if(ground)this.fx.kit.decal('shock',this.groundPoint(p),C.blast*.45,.6);if(!shield&&(hit||p.y-this.groundAt(p.x,p.z)>2))this.impact(p,C.worldRadius,hit);}
 fireRound(t,aim){
  const C=this.config.turrets,muzzle=this.ship.muzzle(t.art,t.shots),dir=aim.clone().sub(muzzle).normalize();
  dir.x+=(this.random()-.5)*C.spread*2;dir.y+=(this.random()-.5)*C.spread;dir.z+=(this.random()-.5)*C.spread*2;dir.normalize();
  const art=this.fx.bolt();if(!art)return;this.stats.turretShots++;this.fx.muzzle(muzzle,4.5);sfx.play('photonTorpedo',{at:muzzle,volume:1.2});
  this.rounds.push({art,position:muzzle.clone().addScaledVector(dir,1.2),direction:dir,age:0,owner:this.id,redirected:false});
 }
 updateRounds(dt){
  const C=this.config.turrets;
  for(const r of [...this.rounds]){
   r.age+=dt;const from=r.position.clone(),to=from.clone().addScaledVector(r.direction,C.speed*dt);
   const transit=this.options.redirect?.(r,from,to);
   if(transit){r.position.copy(transit.position);r.direction.copy(transit.direction);if(!r.redirected){r.redirected=true;this.stats.redirectedRounds++;}this.fx.placeBolt(r.art,r.position,r.direction);continue;}
   let done=r.age>=C.life;
   if(r.redirected&&this.combatUnit?.alive){
    // A bolt sent back through Rift's portals hits the battleship itself.
    let best=null;for(const s of this.combatUnit.shapes){const f=segmentBoxFraction(from,to,s.center,s.half,s.rotation,C.radius);if(f!==null&&(!best||f<best.t))best={t:f,part:s.part};}
    if(best){const p=from.clone().lerp(to,best.t);this.stats.redirectHits++;this.damage.hurt(this.combatUnit,180,p,best.part);this.fx.explosion(p,C.blast,{ground:false});this.removeRound(r);continue;}
   }
   let hit=this.options.trace?.(from,to,r.redirected?'dreadnought-redirected':this.id,C.radius);
   // Torpedoes never hurt other enemy robots (no friendly fire), but they do burst against them instead of flying through.
   if(!r.redirected){let best=null;for(const u of this.damage.units){if(u===this.combatUnit||!u.alive||u.kind!=='robot'||!u.shapes?.length)continue;
     for(const sh of u.shapes){const f=segmentBoxFraction(from,to,sh.center,sh.half,sh.rotation,C.radius);if(f!==null&&(best===null||f<best))best=f;}}
    if(best!==null&&(!hit||best<(hit.t??1)))hit={kind:'ally-robot',point:from.clone().lerp(to,best),t:best};}
   if(hit){
    const p=new THREE.Vector3().copy(hit.point),direct=hit.kind==='unit'&&hit.unit?.kind==='hero'?hit.unit:null;
    if(direct)this.hurtHero(direct,p,C.power,{knock:C.knock,lift:C.lift,from,attack:'turret'});
    this.hurtArea(p,C.blast,C.blastPower,{knock:C.knock*.7,lift:C.lift*.7,attack:'turret',exclude:direct,from:p});
     if(hit.kind==='bunker-shield')this.options.onBunkerShieldHit?.(p,1.1);
     this.torpedoBlast(p,hit.kind==='ground'||hit.kind==='building',hit.kind==='building'?hit:null,hit.kind==='bunker-shield');
    done=true;
   }else r.position.copy(to);
   if(done){this.removeRound(r);continue;}
   this.fx.placeBolt(r.art,r.position,r.direction);
  }
 }
 // ---- gatling deck guns ------------------------------------------------------------------------
 // Each gun picks the nearest hero on or over the deck within range, spins up, fires for a while, cools, and repeats
 // while someone is up there. Off-deck heroes are never engaged (the hull hides them).
 // The drones' targeting cone (same geometry, colours and flicker), one per gun, drawn in world space while the gun acquires.
 gatlingCone(g){
  if(g.cone)return g.cone;
  const geometry=new THREE.ConeGeometry(1,1,16,1,true);geometry.translate(0,-.5,0);geometry.rotateX(-Math.PI/2);
  g.cone=new THREE.Mesh(geometry,new THREE.MeshBasicMaterial({color:'#ffd23a',transparent:true,opacity:.1,depthWrite:false,blending:THREE.AdditiveBlending,side:THREE.DoubleSide,toneMapped:false,fog:false}));
  g.cone.name='Dreadnought gatling targeting cone';g.cone.visible=false;g.cone.frustumCulled=false;g.cone.renderOrder=89;g.cone.raycast=()=>{};this.scene.add(g.cone);return g.cone;
 }
 showGatlingCone(g,muzzle,show){
  const cone=g.cone||(show?this.gatlingCone(g):null);if(!cone)return;
  if(cone.visible!==show)cone.visible=show;if(!show)return;
  const D=COMBAT_DRONE.gun,target=this.heroPosition(g.target),length=THREE.MathUtils.clamp(muzzle.distanceTo(target)+6,8,this.config.gatlings.range+10),radius=length*Math.tan(D.coneDegrees*Math.PI/180);
  cone.position.copy(muzzle);cone.quaternion.setFromUnitVectors(new THREE.Vector3(0,0,1),this.ship.gatlingForward(g.art));cone.scale.set(radius,radius,length);
  const lock=g.sub==='lock';cone.material.color.set(lock?'#ff2d2d':'#ffd23a');
  cone.material.opacity=lock?(Math.sin((this.time||0)*46)>0?.62:.2):.1+.03*Math.sin((this.time||0)*6);
 }
 updateGatlings(dt,stunned){
  const G=this.config.gatlings,on=this.targets().filter(u=>this.overDeck(this.heroPosition(u))&&!this.hullBlocks(this.gatlingEye(),this.heroPosition(u)));
  for(const g of this.gatlings){
   if(g.dead){if(g.cone)g.cone.visible=false;continue;}const muzzle=g.art.muzzle.getWorldPosition(new THREE.Vector3());
   g.target=on.filter(u=>this.heroPosition(u).distanceTo(muzzle)<=G.range).sort((a,b)=>this.heroPosition(a).distanceTo(muzzle)-this.heroPosition(b).distanceTo(muzzle))[0]||null;
   // Wind-up: during 'spin' the barrels accelerate along an ease-in curve (slow turn -> blur) so the threat reads.
   const top=G.spinRate??30,want=g.state==='fire'?top:g.state==='spin'?top*(g.sub==='lock'?.25+.75*Math.pow(THREE.MathUtils.clamp(1-g.clock/COMBAT_DRONE.gun.lockSeconds,0,1),1.2):.25):0;
   g.spin=want>g.spin?Math.min(want,g.spin+top*2*dt):THREE.MathUtils.damp(g.spin,want,1.2,dt);g.art.cluster.rotation.z+=g.spin*dt;
   if(g.art.glow)g.art.glow.scale.setScalar(1+g.spin/top*.6);
   if(stunned||this.state.name==='intro'){if(g.state==='fire'||g.state==='spin')g.state='cool',g.clock=G.cooldown;if(g.cone)g.cone.visible=false;continue;}
   // Acquisition is the combat drone's: a yellow cone sweeps toward the target at the drone's rate, flashes red for the drone's lock time, then the burst fires.
   const D=COMBAT_DRONE.gun,aimOpts={pitchMin:G.pitchMin,pitchMax:G.pitchMax},aimAt=target=>this.heroPosition(target),deg=Math.PI/180;
   if(g.target){const rate=(g.state==='fire'?D.firingDegrees:g.sub==='lock'?D.lockDegrees:D.sweepDegrees)*deg;this.ship.aimGatling(g.art,aimAt(g.target),dt,rate,aimOpts);}
   g.clock-=dt;
   this.showGatlingCone(g,muzzle,g.state==='spin'&&!!g.target);
   const covers=slack=>g.target&&this.ship.gatlingError(g.art,aimAt(g.target),aimOpts)<=deg*D.coneDegrees*slack+Math.atan(D.targetPadding/Math.max(1,aimAt(g.target).distanceTo(muzzle)));
   if(g.state==='idle'){if(g.target){g.state='spin';g.sub='sweep';g.clock=D.sweepTimeout;}}
   else if(g.state==='spin'){
    if(!g.target)g.state='idle';
    else if(g.sub==='sweep'){if(covers(1)){g.sub='lock';g.clock=D.lockSeconds;g.lockStart=this.time;}else if(g.clock<=0){g.state='cool';g.clock=G.cooldown;}}
    else if(!covers(3)){g.sub='sweep';g.clock=D.sweepTimeout;}
    else if(g.clock<=0){if(this.skipsFire()){g.state='cool';g.clock=G.cooldown;continue;}g.state='fire';g.clock=G.fire;g.fireAt=0;if(!this.stats.gatlingBursts)this.options.onEvent?.('Deck guns firing: get off the DREADNOUGHT!');this.stats.gatlingBursts=(this.stats.gatlingBursts||0)+1;}}
   else if(g.state==='fire'){
    g.fireAt-=dt;while(g.fireAt<=0&&g.target){this.fireTracer(g);g.fireAt+=1/G.rate;}
    if(g.clock<=0||!g.target){g.state='cool';g.clock=G.cooldown;}
   }else if(g.state==='cool'&&g.clock<=0){g.state=g.target?'spin':'idle';g.sub='sweep';g.clock=D.sweepTimeout;}
  }
 }
 fireTracer(g){
  const G=this.config.gatlings,from=g.art.muzzle.getWorldPosition(new THREE.Vector3()),dir=this.heroPosition(g.target).clone().sub(from).normalize();
  dir.x+=(this.random()-.5)*G.spread*2;dir.y+=(this.random()-.5)*G.spread*2;dir.z+=(this.random()-.5)*G.spread*2;dir.normalize();
  const mesh=this.fx.tracer();g.shots++;this.stats.gatlingShots++;if(g.shots%2===0)sfx.play('gatlingShot',{at:from,volume:1});if(this.random()<.35)this.fx.muzzle(from,1.4);if(!mesh)return;
  this.tracers.push({mesh,position:from.clone(),direction:dir,age:0});
 }
 updateTracers(dt){
  const G=this.config.gatlings,center=this.root.position;
  for(const r of [...this.tracers]){
   r.age+=dt;const from=r.position.clone(),to=from.clone().addScaledVector(r.direction,G.speed*dt);
   const hit=this.options.trace?.(from,to,this.id,G.radius);let done=r.age>=G.life;
   if(hit){const p=new THREE.Vector3().copy(hit.point);
    // Hits shove the hero outward from the hull's centre line: off the deck.
    if(hit.kind==='unit'&&hit.unit?.kind==='hero')this.hurtHero(hit.unit,p,G.power,{knock:G.knock,lift:G.lift,from:new THREE.Vector3(center.x,p.y,center.z),attack:'gatling'});
    else{if(hit.kind==='bunker-shield')this.options.onBunkerShieldHit?.(p,.55);this.fx.kit.kit.spark(p,6,2,1,{life:.3,size:.08,gravity:10});}done=true;}
   else r.position.copy(to);
   if(done){r.mesh.visible=false;this.tracers.splice(this.tracers.indexOf(r),1);continue;}
   this.fx.placeTracer(r.mesh,r.position,r.direction);
  }
 }
 removeRound(r){r.art.group.visible=false;this.rounds.splice(this.rounds.indexOf(r),1);}
 // ---- main attacks ---------------------------------------------------------------------------
 updateAttack(dt){
  if(this.attack==='cannon')this.updateCannon(dt);
  else if(this.attack==='missiles')this.updateVolley(dt);
  else if(this.attack==='drones')this.updateLaunch(dt);
 }
 updateCannon(dt){
  const C=this.config.cannon,B=this.beam,tp=this.target?this.groundPoint(this.heroPosition(this.target)):null;B.t+=dt;
  const muzzle=this.ship.cannonMuzzle(),sweep=this.overdrive?C.overdriveSweep:C.sweepSpeed;
  if(tp){const d=tp.clone().sub(B.aim).setY(0),step=(B.phase==='fire'?sweep:sweep*.5)*dt;if(d.length()>step)d.setLength(step);B.aim.add(d);B.aim.y=this.impactGround(B.aim.x,B.aim.z);}
  this.ship.aimCannon(B.aim,dt,1.1,C.pitchMax);
  if(B.phase==='aim'){
   if(B.t>2.6||Math.abs(wrap(this.bearing(B.aim)-this.root.rotation.y))<C.maxYaw*.5){B.phase='charge';B.t=0;this.charging=true;sfx.play('forceField',{at:muzzle,rate:.5,volume:1.4});this.options.onEvent?.('Ion cannon charging: hit the keel cannon to overload it!');}
   return;
  }
  if(B.phase==='charge'){
   const k=Math.min(1,B.t/C.charge);this.fx.setCharge(muzzle,k);this.fx.setSight(muzzle,B.aim);
   if(B.t>=C.charge){B.phase='fire';B.t=0;this.charging=false;sfx.play('beamCannon',{at:muzzle,volume:1.4,priority:true});this.fx.setCharge(null);this.fx.setSight(null);this.fx.explosion(muzzle,3,{ground:false});}
   return;
  }
  // Firing: the beam runs from the muzzle through the aim point to whatever it hits first.
  if((B.pulse=(B.pulse||0)-dt)<=0){B.pulse=.45;sfx.play('laserLarge',{at:muzzle,rate:.5,volume:1.1});}
  const span=this.overdrive?C.overdriveFire:C.fire,fade=Math.min(1,B.t/.15,(span-B.t)/.25);
  const dir=B.aim.clone().sub(muzzle).normalize(),far=muzzle.clone().addScaledVector(dir,C.range);
  const hit=this.beamHit(muzzle,far,dir,C),end=hit?new THREE.Vector3().copy(hit.point):B.aim.clone();B.end=end;
  this.fx.setBeam(muzzle,end,Math.max(0,fade),C.beamRadius);
  // Heroes under the beam: near its burn point, or crossing the beam line itself.
  const ticked=this.hurtArea(end,C.radius,C.power,{key:'beam',interval:C.tick,knock:C.knock,lift:C.lift,attack:'cannon',sight:muzzle});
  for(const u of this.targets()){const c=this.heroPosition(u),line=new THREE.Line3(muzzle,end).closestPointToPoint(c,true,new THREE.Vector3());
   if(c.distanceTo(line)<=C.beamRadius+.6&&!this.covered(muzzle,c)){const id='beam:'+u.id;if(this.time>=(this.hitClock.get(id)||0)){this.hitClock.set(id,this.time+C.tick);if(this.hurtHero(u,c,C.power,{knock:C.knock,lift:C.lift,from:line,attack:'cannon'}))this.stats.beamTicks++;}}}
  if(ticked)this.stats.beamTicks+=ticked;
   if(B.t>=B.worldAt&&hit&&(hit.kind==='building'||hit.kind==='ground'||hit.kind==='bunker-shield')){B.worldAt=B.t+C.worldTick;if(hit.kind==='building')this.impact(end,C.worldRadius,hit);if(hit.kind==='bunker-shield')this.options.onBunkerShieldHit?.(end,1.35);this.fx.kit.kit.spark(end,16,6,3,{life:.5,size:.14,gravity:10});}
  if(B.t>=B.scorchAt){B.scorchAt=B.t+.2;if(hit?.kind!=='bunker-shield')this.fx.kit.decal('scorch',end.clone(),2.6,5);this.fx.kit.puff(end,2.4,.5,4);}
  if(B.t>=span)this.toIdle();
 }
 // The beam is 2.4 m in radius, so a single thin trace let it sweep through the edges and corners of towers and rocks: the centre line
 // and four lines offset by most of the beam radius are traced, and the nearest solid hit on any of them stops it.
 beamHit(muzzle,far,dir,C){
  const trace=this.options.trace;if(!trace)return null;let hit=trace(muzzle,far,this.id,.6);
  const right=new THREE.Vector3().crossVectors(dir,new THREE.Vector3(0,1,0));if(right.lengthSq()<1e-4)right.set(1,0,0);right.normalize();const up=new THREE.Vector3().crossVectors(right,dir).normalize(),r=C.beamRadius*.75,range=far.distanceTo(muzzle);
  for(const [x,y] of [[1,0],[-1,0],[0,1],[0,-1]]){
   const off=right.clone().multiplyScalar(x*r).addScaledVector(up,y*r),h=trace(muzzle.clone().add(off),far.clone().add(off),this.id,.25);
   if(h&&(h.kind==='building'||h.kind==='bunker-shield')&&(!hit||h.t<hit.t-.002)){const t=h.t,point=muzzle.clone().addScaledVector(dir,t*range);hit={...h,point:{x:point.x,y:point.y,z:point.z},t};}
  }
  return hit;
 }
 updateVolley(dt){
  const M=this.config.missiles,V=this.volley;V.t+=dt;
  if(V.phase==='open'){this.ship.setHatches(Math.min(1,V.t/M.openSeconds));if(V.t>=M.openSeconds){V.phase='fire';V.t=0;}return;}
  if(V.phase==='fire'){
   V.next-=dt;
   while(V.next<=0&&V.launched<V.count){this.launchMissile(V.launched);V.launched++;V.next+=M.gap;}
   if(V.launched>=V.count&&V.t>V.count*M.gap+.35){V.phase='close';V.t=0;}
   return;
  }
  this.ship.setHatches(Math.max(0,1-V.t/M.closeSeconds));if(V.t>=M.closeSeconds)this.toIdle();
 }
 launchMissile(i){
  const M=this.config.missiles,art=this.fx.missile();if(!art)return;this.stats.missiles++;sfx.play('missileLaunch',{at:this.root.position,volume:1});
  const live=this.ship.vls.filter(v=>!v.dead);if(!live.length)return;const vls=live[i%live.length],from=this.ship.vlsCell(vls,Math.floor(i/2)),u=this.target;
  let goal=u?this.heroPosition(u).clone():this.root.position.clone().addScaledVector(this.forward(),30);
  if(u&&i===0){const v=u.entity?.motion?.velocity||u.entity?.velocity;if(v)goal.add(new THREE.Vector3(v.x||0,0,v.z||0).multiplyScalar(M.lead*(M.climbSeconds+M.flight)));}
  else if(u){const a=this.random()*Math.PI*2,r=M.spread*(.35+.65*Math.sqrt(this.random()));goal.x+=Math.cos(a)*r;goal.z+=Math.sin(a)*r;}
  const rider=!!u&&this.riding(u);
  if(rider){ // aimed at the hero's feet on the deck, with a tight scatter around them; the goal rides along with the hull
   goal=this.heroPosition(u).clone();goal.y=u.entity.root.position.y;if(i>0){const a=this.random()*Math.PI*2,r=M.deckSpread*(.3+.7*Math.sqrt(this.random()));goal.x+=Math.cos(a)*r;goal.z+=Math.sin(a)*r;}
  }else goal=this.groundPoint(goal);
  const out=from.clone().sub(this.root.position).setY(0).normalize();
  const m={art,pos:from.clone(),vel:new THREE.Vector3(out.x*4,M.speed*.5,out.z*4),phase:'climb',t:0,goal,apex:null,
   decal:this.fx.kit.decal('warn',goal,M.radius*.8,1e9),life:M.climbSeconds+M.flight+.6,rel:rider?this.ship.hull.worldToLocal(goal.clone()):null};
  this.missiles.push(m);this.fx.placeMissile(art,m.pos,UP);this.fx.muzzle(from,3);
 }
 updateMissiles(dt){
  const M=this.config.missiles;
  for(const m of [...this.missiles]){
   m.t+=dt;const from=m.pos.clone();
   if(m.phase==='climb'){
    m.vel.y+=M.speed*1.2*dt;m.pos.addScaledVector(m.vel,dt);
    if(m.t>=M.climbSeconds){m.phase='dive';m.t=0;m.apex=m.pos.clone();m.control=m.apex.clone().add(new THREE.Vector3(0,M.climb*.6,0)).lerp(m.goal,.25);m.control.y=Math.max(m.control.y,m.apex.y+4);}
   }else{
    if(m.rel){this.ship.hull.localToWorld(m.goal.copy(m.rel));m.decal?.mesh.position.copy(m.goal);}
    const k=Math.min(1,m.t/M.flight),q=1-k;m.pos.copy(m.apex).multiplyScalar(q*q).addScaledVector(m.control,2*q*k).addScaledVector(m.goal,k*k);
   }
   if(m.decal)m.decal.mesh.material.uniforms.progress.value=m.phase==='dive'?Math.min(1,m.t/M.flight):0;
   const step=m.pos.clone().sub(from),dir=step.lengthSq()>1e-8?step.clone().normalize():UP;
   const hit=step.lengthSq()>1e-8?this.options.trace?.(from,m.pos,this.id,.35):null;
   if(hit||(m.phase==='dive'&&m.t>=M.flight)||m.t>m.life){this.explodeMissile(m,hit);continue;}
   this.fx.placeMissile(m.art,m.pos,dir);
  }
 }
 explodeMissile(m,hit){
  const M=this.config.missiles,p=hit?new THREE.Vector3().copy(hit.point):m.pos.clone(),direct=hit?.kind==='unit'&&hit.unit?.kind==='hero'?hit.unit:null;
   if(hit?.kind==='bunker-shield')this.options.onBunkerShieldHit?.(p,1.2);
  if(direct)this.hurtHero(direct,p,M.power,{knock:M.knock,lift:M.lift,attack:'missiles'});
  this.hurtArea(p,M.radius,M.power,{knock:M.knock,lift:M.lift,attack:'missiles',exclude:direct});
  this.fx.explosion(p,M.radius,{ground:true,groundY:m.rel?p.y:this.impactGround(p.x,p.z)});
  if(hit?.kind!=='bunker-shield'&&!m.rel&&(hit?.kind==='building'||p.y-this.groundAt(p.x,p.z)>2))this.impact(p,M.worldRadius,hit);
  this.removeMissile(m);
 }
 removeMissile(m){m.art.group.visible=false;if(m.decal){this.fx.kit.removeDecal(m.decal);m.decal=null;}const i=this.missiles.indexOf(m);if(i>=0)this.missiles.splice(i,1);}
 updateLaunch(dt){
  const D=this.config.drones,L=this.launch;L.t+=dt;
  if(L.phase==='descend'){if(L.t>=D.descend||Math.abs(this.root.position.y-this.stationHeight(this.root.position.x,this.root.position.z,true))<1.5){L.phase='open';L.t=0;}return;}
  if(L.phase==='open'){this.ship.setBay(Math.min(1,L.t/D.open));if(L.t>=D.open){L.phase='launch';L.t=0;L.next=0;}return;}
  if(L.phase==='launch'){
   L.next-=dt;
   if(L.next<=0){if(L.launched<D.perLaunch&&this.aliveDrones()<this.droneCap()&&this.launchDrone()){L.launched++;L.next=D.gap;}else{L.phase='close';L.t=0;}}
   return;
  }
  this.ship.setBay(Math.max(0,1-L.t/D.close));if(L.t>=D.close)this.toIdle();
 }
 launchDrone(){
  const d=this.freeDrone();if(!d)return false;
  const from=this.ship.hangarLaunch(),u=this.target,tp=u?this.heroPosition(u):this.root.position;
  const a=this.random()*Math.PI*2,ring=10+this.random()*8;
  d.spawn(from);d.ingress=new THREE.Vector3(tp.x+Math.cos(a)*ring,this.groundAt(tp.x,tp.z)+this.config.drones.ingressAltitude,tp.z+Math.sin(a)*ring);
  d.body?.velocity.set(this.vel.x,this.vel.y-this.config.drones.launchSpeed,this.vel.z);
  this.stats.dronesLaunched++;this.fx.kit.kit.glow(from,{size:6,life:.3,color:new THREE.Color('#3ff0ff'),peak:.8});
  this.options.onEvent?.((d.label||'Combat drone')+' '+(d.label?'dropped':'launched')+' from the DREADNOUGHT hangar.');
  return true;
 }
 // ---- hit boxes ------------------------------------------------------------------------
 sync(){
  if(!this.combatUnit)return;
  if(!this.combatUnit.alive){this.combatUnit.shapes=[];return;}
  const old=this.combatUnit.shapes,shapes=[],add=(part,box,i=0)=>{const key=part+':'+i,prev=old.find(s=>s.key===key)?.center||box.center;shapes.push({part,key,...box,previousCenter:prev});};
  for(const part of ['hull','prow','bridge','engine'])this.ship.boxes(part).forEach((b,i)=>add(part,b,i));
  if(!this.sys.cannon.dead)this.ship.boxes('cannon').forEach((b,i)=>add('cannon',b,i));
  for(const x of this.sys.vls)if(!x.dead)add(x.id,this.ship.vlsBox(x.v));
  if(!this.sys.hangar.dead&&this.ship.bay>.5)this.ship.boxes('hangar').forEach((b,i)=>add('hangar',b,i));
  for(const t of this.turrets)if(!t.dead)add(t.id,this.ship.turretBox(t.art));
  for(const g of this.gatlings)if(!g.dead)this.ship.gatlingBox(g.art).forEach((b,i)=>add(g.id,b,i));
  this.combatUnit.shapes=shapes;
 }
 // ---- death ----------------------------------------------------------------------------
 // Burning, it noses over and falls (still drifting forward), smashing through whatever is under it, then
 // crashes in a long blast, settles and sinks out of sight.
 /* Wreck fire: towering black smoke columns and rolling flames along the hull; `k` scales how much. */
 burn(dt,k,explode=true){
  const n=dt*k*13,m=Math.floor(n)+(this.random()<n%1?1:0);
  for(let i=0;i<m;i++){const q=this.ship.point([(this.random()-.5)*7,.5+this.random()*2,(this.random()-.5)*18]);this.fx.smoke(q,9+this.random()*9,5+this.random()*3,6+this.random()*4);}
  if(explode&&this.random()<dt*k*3.5){const q=this.ship.point([(this.random()-.5)*6,.8+this.random()*1.5,(this.random()-.5)*16]);this.fx.weaponBlast(q,3+this.random()*3);}
 }
 // Below half health the hull smokes and burns, worse the lower it gets, and its trim runs red and flickers.
 damageSeverity(){const u=this.combatUnit;return u&&u.maxHealth>0?Math.max(0,Math.min(1,1-u.health/(u.maxHealth*this.config.damageState.at))):0;}
 updateDamageState(dt){
  const sev=this.damageSeverity();this.damageLevel=sev;this.ship.setHeat(sev>0?.18+.5*sev:0);
  if(sev>0)this.burn(dt,.12+.5*sev,false); // smoke only: the inner explosions belong to the death
 }
 // A Thunder Punch is sized so two full-charge punches destroy a hull: each deals `punch.fraction` of max health through the hull
 // (damage scales with the charge spent; hardpoints keep their own small health pools and are left alone).
 punchPower(power,part){
  const P=this.config.parts,k=this.config.punch;
  if(this.mode!=='active'||part&&!['hull','prow','bridge','engine'].includes(part))return power;
  return Math.max(power,this.combatUnit.maxHealth*k.fraction*Math.min(1,power/k.full)/(P[part]??P.hull));
 }
 updateDeath(dt){
  const D=this.config.death,p=this.root.position,body=this.ship.body;
  if(this.mode==='dead'){
   if(this.split.active){ // two wrecks tumble and settle on their own, then sink
    this.split.update(dt);p.copy(this.split.centre());this.sinkTime+=dt;
    if(this.sinkTime>D.sinkAfter){const k=Math.min(1,(this.sinkTime-D.sinkAfter)/D.sinkSeconds);this.split.sink=k*(this.keel+6);if(k>=1){this.root.visible=false;this.split.hide();}}
    return;}
   /* A hull this heavy does not bounce: it ploughs forward on its keel, grinding to a stop, and settles nose-down without rebounding. */
   if(this.slide){const k=Math.exp(-dt*1.3);p.x+=this.slide.x*dt;p.z+=this.slide.z*dt;this.slide.multiplyScalar(k);body.rotation.x+=(.07-body.rotation.x)*Math.min(1,dt*1.2);body.rotation.z+=(.05-body.rotation.z)*Math.min(1,dt*.8);if(this.random()<dt*14*Math.min(1,this.slide.length()/3))this.fx.kit.puff(this.ship.point([(this.random()-.5)*7,-1.4,(this.random()-.5)*18]),6,1.8,5);if(this.slide.length()<.05)this.slide=null;}
   if(this.sinkTime<D.sinkAfter){ // the keel cannon struck first: the hull drops the last metre onto the street
    const n=this.ship.point([0,-1.7,9]),t=this.ship.point([0,-1.7,-6.5]),gap=Math.min(n.y-this.groundAt(n.x,n.z),t.y-this.groundAt(t.x,t.z));
    if(gap>.05){const d=Math.min(gap,dt*14);p.y-=d;this.restY=p.y;}
    this.burn(dt,.7);
   }
   this.sinkTime+=dt;if(this.sinkTime>D.sinkAfter){const k=Math.min(1,(this.sinkTime-D.sinkAfter)/D.sinkSeconds);p.y=this.restY-k*(this.keel+6);if(k>=1)this.root.visible=false;}
   if(this.sinkTime<D.sinkAfter+D.sinkSeconds&&this.random()<dt*5)this.fx.kit.puff(this.ship.point([(this.random()-.5)*6,1.5,(this.random()-.5)*16]),5,1.6,5);
   return;
  }
  this.deathTime+=dt;this.ship.setHeat(Math.min(1,this.deathTime/1.2));this.ship.setThrust(this.random()<.5?.05:.4,this.random()<.4?0:.3);
  body.rotation.x=Math.min(.32,body.rotation.x+dt*.12);body.rotation.z+=(.22-body.rotation.z)*dt*.6;
  const fwd=this.forward();this.vel.x+=(fwd.x*16-this.vel.x)*dt*1.1;this.vel.z+=(fwd.z*16-this.vel.z)*dt*1.1;
  if(this.deathTime>.8)this.vel.y-=D.fallAccel*dt;else this.vel.y*=.9;
  p.addScaledVector(this.vel,dt);
  if(this.random()<dt*7){const q=this.ship.point([(this.random()-.5)*7,(this.random()-.3)*2.5,(this.random()-.5)*17]);this.fx.explosion(q,4+this.random()*5,{ground:false});}
  this.burn(dt,1);
  // Falling through the skyline: every building the hull reaches takes a hit.
  if(this.random()<dt*6){const q=this.ship.point([(this.random()-.5)*6,-1.2,(this.random()-.5)*16]),top=this.options.rainLanding?.(q.x,q.z);if(top&&q.y-top.y<4)this.impact(q,6,null);}
  const nose=this.ship.point([0,-1.2,9]),tail=this.ship.point([0,-1.2,-6.5]),low=this.split.active?this.split.clearance():Math.min(nose.y-this.groundAt(nose.x,nose.z),tail.y-this.groundAt(tail.x,tail.z));
  const gun=this.split.active||this.sys.cannon.dead?null:this.ship.cannonMuzzle(),gunLow=gun?gun.y-this.groundAt(gun.x,gun.z):Infinity; // the keel cannon hangs well below the hull: it strikes first
  if(low<=0||gunLow<=0||this.deathTime>D.seconds*3){
   this.crashBreakup(); // the keel hits the street: guns shear off, then the bow digs in and the stern's momentum snaps the back
   this.slide=this.split.active?null:new THREE.Vector3(this.vel.x,0,this.vel.z).multiplyScalar(.9);this.mode='dead';this.crashed=true;this.vel.set(0,0,0);this.restY=p.y;this.sinkTime=0;
   for(const q of this.split.active?this.split.points(3):[8,1.5,-5].map(z=>this.ship.point([0,-1.2,z]))){q.y=this.groundAt(q.x,q.z);this.fx.explosion(q,D.crashRadius*.7,{scorch:true});this.impact(q,D.crashRadius*.6,null);}
   const c=this.groundPoint(p);this.hurtArea(c,D.crashRadius,D.crashPower,{groundOnly:true,knock:22,lift:9,attack:'crash'});
   this.options.onDeath?.(c.clone().setY(c.y+3),{large:true});this.options.onEvent?.('DREADNOUGHT destroyed.');
  }
 }
 // On impact the hull breaks its back: two rigid halves (dreadnought-split.js) carry on from the ship's momentum.
 breakApart(){this.split.start(this.ship.hull,this.config.death.splitAt,this.vel,{fwd:this.forward(),keel:this.config.death.keel});}
 // The impact shears off every gun still standing (turrets, deck guns and the keel cannon) so the wreck settles on its hull, not on a barrel.
 crashBreakup(){
  for(const t of this.turrets)if(!t.dead)this.killTurret(t);
  for(const g of this.gatlings)if(!g.dead)this.killGatling(g);
  if(!this.sys.cannon.dead)this.killSystem('cannon');
  this.breakApart(); // after the guns are gone, so the halves are cloned without their barrels
  this.throwDebris();
 }
 // The hull sheds hot plates and the gun mounts (fake, scripted ballistics: see dreadnought-debris.js).
 throwDebris(){
  const split=this.split.active,pts=split?this.split.points(18):[];if(!split)for(const z of [8,5,2,-1,-4,-7])for(const x of [-4,0,4])pts.push(this.ship.point([x,.2,z]));
  const detach=split?[]:[...this.turrets.map(t=>t.art.yaw),...this.gatlings.map(g=>g.art.yaw)];
  this.debris.spawn(this.ship.hullMaterial,this.root.position,pts,detach,this.config.death.debris);
 }
 // Combat Testing / QA hook: the next main attack.
 force(name){this.forced=name;if(this.state.name==='idle'||this.state.name==='opening')this.state.t=this.state.duration;}
 diagnostics(){
  return{spawned:this.spawned,mode:this.mode,state:this.state.name,attack:this.attack,phase:this.beam?.phase||this.volley?.phase||this.launch?.phase||null,
   health:Math.round(this.combatUnit?.health??0),maxHealth:this.combatUnit?.maxHealth??this.config.health,overdrive:this.overdrive,stunned:+this.stunRemaining.toFixed(2),
   altitude:+(this.root.position.y-this.groundAt(this.root.position.x,this.root.position.z)).toFixed(1),position:this.root.position.toArray().map(v=>+v.toFixed(2)),yaw:+this.root.rotation.y.toFixed(3),
   turrets:this.turrets.map(t=>({id:t.id,dead:t.dead,health:Math.round(t.health)})),gatlings:this.gatlings.map(g=>({id:g.id,dead:g.dead,state:g.state,target:g.target?.id??null,shots:g.shots})),systems:{cannon:this.sys.cannon.dead,hangar:this.sys.hangar.dead,vls:this.sys.vls.map(x=>x.dead)},hatches:+this.ship.hatch.toFixed(2),bay:+this.ship.bay.toFixed(2),charging:this.charging,
   rounds:this.rounds.length,missiles:this.missiles.length,drones:this.aliveDrones(),stats:JSON.parse(JSON.stringify(this.stats))};
 }
}
