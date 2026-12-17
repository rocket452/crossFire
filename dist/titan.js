import {TitanWreck} from './titan-wreck.js?v=legion-1';
import {HaywireFlight} from './titan-haywire.js?v=pinwheel-1';
import {sfx} from './sfx.js?v=legion-1';
import * as THREE from './vendor/three.module.js';
import {TargetAwareness,coverBlocked} from './target-awareness.js?v=r378x';
import {TITAN} from './titan-config.js?v=boots-1';
import {TitanFX,TITAN_HOT,TITAN_GOLD,TITAN_RED} from './titan-fx.js?v=pinwheel-1';
import {segmentBoxFraction} from './combat-collision.js?v=npc-1';
import {buildTitanMoves} from './titan-moves.js?v=489';
import {cyberpunkTitan} from './titan-cyber.js?v=titan-cobalt-1';

// TITAN-06: the FORGE super robot (github.com/RamonLinares/atlas-09, CC0) as a Combat Testing boss. Every attack is
// one of its baked clips, with the source viewer's own event windows:
//  - Rocket Fist (RocketPunch): the real right gauntlet launches along a telegraphed lane, then hunts its target for
//    9 s, smashing straight through buildings and re-hitting after a cooldown, before it flies home. The Titan keeps
//    attacking meanwhile (beam, backflip, stomps; the Knuckle Blaster is in the fist). Shooting the fist down
//    disarms the Titan (no Rocket Fist or Knuckle Blaster) for good.
//  - Chest Beam (ChestBeam): the lens charges (a weak point: enough damage overloads it), then a beam sweeps
//    across the target at their height. Cover, Violet's barrier, dashing under it or outrunning its ground line counter it.
//  - Knuckle Blaster (KneelFire): kneels and fires leading rounds that track flyers. Kneeling lowers the head and
//    lens, it turns slowly (flank it), and Rift's portals can send rounds back into it.
//  - Backflip Crush (Backflip): answers heroes crowding its feet: takeoff blast, a 20 m flip, a landing crush and a
//    jumpable shockwave ring. Flyers are immune.
//  - Stomps: every Run footfall shocks the ground around that foot.
// Leg damage builds a buckle meter that drops it to one knee; below half health it enters Overdrive.
const UP=new THREE.Vector3(0,1,0),Y=new THREE.Vector3(0,1,0);
const ease=t=>t*t*(3-2*t);
const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
const LEGS=new Set(['thighL','thighR','shinL','shinR','footL','footR']);
const PART_OF={head:'head',chest:'chest',pelvis:'pelvis',upper_armL:'arm',upper_armR:'arm',forearmL:'arm',handL:'arm',forearmR:'fist',handR:'fist'};
const flat=v=>new THREE.Vector3(v.x,0,v.z);

export class TitanBoss {
 get isBoss(){return true;}// bosses: a vampire lunge drains 2 s, then backflips off
 // Elites and bosses ignore tag fear (see enemy-fear.js).
 get resistsFear(){return true;}
 constructor(scene,damage,model,options={},config=TITAN){
  Object.assign(this,{scene,damage,options,config,id:'evac-raider-titan-06',type:'titan',evac:true});
  this.random=options.random||Math.random;
  this.model=model;this.root=new THREE.Group();this.root.name='TITAN-06 boss';this.root.rotation.order='YXZ';
  this.root.add(model.scene);this.root.visible=false;scene.add(this.root);
  this.bones={};model.scene.traverse(o=>{if(o.isBone||o.name.startsWith('Muzzle_'))this.bones[o.name]=o;});
  for(const name of ['root','chest','head','upper_armR','forearmR','handR','Muzzle_R','Muzzle_Chest','Muzzle_Rocket_R'])if(!this.bones[name])throw Error('TITAN-06 rig is missing '+name);
  // Walk, step-turns and the Taunt are authored on the rig (titan-moves.js); the cyberpunk look is applied at load.
  this.moves=buildTitanMoves(model.scene);
  this.cyber=options.cyber===false?null:cyberpunkTitan(model.scene);
  this.mixer=new THREE.AnimationMixer(model.scene);this.actions={};
  const loops=new Set(['Run','Sentinel','Walk','TurnL','TurnR']);
  for(const clip of [...model.animations,...this.moves.clips]){const a=this.mixer.clipAction(clip);if(!loops.has(clip.name)){a.setLoop(THREE.LoopOnce,1);a.clampWhenFinished=true;}this.actions[clip.name]=a;}
  for(const name of ['Sentinel','Run','RocketPunch','ChestBeam','KneelFire','Backflip'])if(!this.actions[name])throw Error('TITAN-06 is missing clip '+name);
  this.parts=this.measureParts();this.armYaw=this.measureArmYaw();this.forearmRest=this.bones.forearmR.position.clone();
  this.glow=[];if(!this.cyber)model.scene.traverse(o=>{if(o.isMesh)for(const m of [].concat(o.material))if(m.emissive&&m.emissive.getHex())this.glow.push({material:m,base:m.emissiveIntensity});});
  this.fx=new TitanFX(scene);this.fx.setEnabled(false);
  this.tmpQ=new THREE.Quaternion();this.tmpV=new THREE.Vector3();
  this.reset();
 }
 // Hit boxes: the rig is rigid (one bone per vertex), so each bone's vertices give a tight box in that bone's space.
 measureParts(){
  const boxes=new Map(),lens=new THREE.Box3();
  this.model.scene.traverse(o=>{
   if(!o.isSkinnedMesh||o.name.startsWith('TITAN-06 '))return;const g=o.geometry,pos=g.attributes.position,ji=g.attributes.skinIndex,w=g.attributes.skinWeight,sk=o.skeleton,isLens=/lens/i.test(o.userData.materialName||o.material.name||'');
   for(let i=0;i<pos.count;i++){
    let b=0;for(let k=1;k<4;k++)if(w.getComponent(i,k)>w.getComponent(i,b))b=k;const bone=ji.getComponent(i,b);
    const v=new THREE.Vector3().fromBufferAttribute(pos,i).applyMatrix4(o.bindMatrix).applyMatrix4(sk.boneInverses[bone]),name=sk.bones[bone].name;
    if(isLens&&name==='chest')lens.expandByPoint(v);
    if(!boxes.has(name))boxes.set(name,new THREE.Box3());boxes.get(name).expandByPoint(v);
   }
  });
  const parts=[];
  for(const [bone,box] of boxes){if(bone==='root')continue;parts.push({bone,part:LEGS.has(bone)?'legs':PART_OF[bone]||'armor',center:box.getCenter(new THREE.Vector3()),half:box.getSize(new THREE.Vector3()).multiplyScalar(.5)});}
  // The lens is small; its hit box is enlarged so it is a fair target, and sits just proud of the chest plate.
  if(!lens.isEmpty()){const c=lens.getCenter(new THREE.Vector3());c.z+=.25;parts.unshift({bone:'chest',part:'lens',center:c,half:new THREE.Vector3(1.1,.95,.55)});}
  return parts;
 }
 // Direction (yaw, in the Titan's frame) along which RocketPunch launches the gauntlet, measured from the clip.
 measureArmYaw(){
  const a=this.actions.RocketPunch,{launchAt,holdAt}=this.config.rocketPunch,fore=this.bones.forearmR;
  this.mixer.stopAllAction();a.reset().play();const at=t=>{this.mixer.setTime(t);this.model.scene.updateMatrixWorld(true);return fore.getWorldPosition(new THREE.Vector3());};
  const d=at(holdAt).sub(at(launchAt));a.stop();this.mixer.stopAllAction();this.mixer.setTime(0);
  return Math.atan2(d.x,d.z);
 }
 // ---- lifecycle ----------------------------------------------------------
 reset(){this._aware?.reset();
  this.wreck?.clear();this.wreck=null;
  this.damage.units=this.damage.units.filter(u=>u.entity!==this);this.combatUnit=null;
  this.spawned=false;this.mode='inactive';this.root.visible=false;this.fx.clear();this.fx.setEnabled(false);
  this.mixer.stopAllAction();this.current=null;this.clip=null;
  this.root.rotation.set(0,0,0);this.root.position.set(0,0,0);this.model.scene.position.set(0,0,0);
  this.state={name:'inactive',t:0,duration:0};this.attack=null;this.lastAttack=null;this.time=0;this.target=null;this.retarget=0;
  this.haywire=null;this.landBurn=0;this.rocketLanding=false;
  this.speed=0;this.crowd=0;this.flipCooldown=0;this.stunRemaining=0;this.overdrive=false;this.deathTime=0;
  this.legLog=[];this.buckleCooldown=0;this.pending=null;this.forced=null;this.lensCharging=false;this.overload=0;
  this.fist={state:'docked',pos:new THREE.Vector3(),vel:new THREE.Vector3(),dir:new THREE.Vector3(),q:new THREE.Quaternion(),damage:0,hit:new Set(),legs:0,timer:0,travel:0,
   time:0,hits:0,hitAt:new Map(),target:null,smashAt:0,smashes:0};
  this.beam=null;this.punch=null;this.barrage=null;this.flip=null;this.ring=null;this.rounds=[];this.hitClock=new Map();this.warn=null;
  this.stats={attacks:0,rocketPunch:0,chestBeam:0,kneelFire:0,backflip:0,stomps:0,rounds:0,redirectedRounds:0,redirectHits:0,heroHits:{},lensOverloads:0,buckles:0,fistDowns:0,worldImpacts:0,damageByPart:{}};
  for(const g of this.glow)g.material.emissiveIntensity=g.base;this.cyber?.setGlow(1);this.cyber?.setHeat(0);this.cyber?.look?.(0);this.heat=0;this.eyeX=0;
  this.flinch={a:0,v:0};this.prevHealth=null;this.pendingTaunt=false;this.turning=0;
 }
 // intro 'drop': it falls in from the sky on boot thrusters, lands on the Backflip clip's landing frames (with a
 // knock-back shockwave) and strikes the Taunt pose before it fights. 'none': it stands and scans (Sentinel).
 spawn(position=this.config.spawn,yaw=0,{intro='none',health=this.config.health}={}){
  this.reset();
  this.root.position.set(position.x,this.groundAt(position.x,position.z),position.z);this.root.rotation.y=yaw;
  this.combatUnit=this.damage.add(this.id,'robot',this,health);
  this.spawned=true;this.mode='active';this.root.visible=true;this.fx.setEnabled(true);
  if(intro==='drop'||intro==='rocket'){const I=this.config.intro;this.rocketLanding=intro==='rocket';this.setState('intro',Infinity,{phase:'fall'});this.root.position.y+=this.rocketLanding?this.config.rocketBoots.height:I.height;this.play('Backflip',{time:I.holdAt,timeScale:0,fade:0});}
  else{this.play('Sentinel',{fade:0});this.setState('opening',this.config.openingDelay);}
  this.mixer.update(0);this.root.updateMatrixWorld(true);this.sync();
  this.options.onEvent?.(intro==='drop'||intro==='rocket'?'TITAN-06 is dropping in!':'TITAN-06 is online.');
 }
 get dead(){return this.mode!=='active';}
 get disarmed(){return this.fist.state!=='docked';}
 get kneeling(){const s=this.state,ct=this.clipTime();return s.name==='stagger'||(this.attack==='kneelFire'&&ct>1.4&&ct<6.7);}
 recordHit(){}
 noticeDamageFrom(){}
 stun(seconds){if(this.mode==='active'&&this.attack!=='backflip')this.stunRemaining=Math.max(this.stunRemaining,seconds*this.config.staggerScale);}
 aimPoint(){return this.bones.chest.localToWorld(new THREE.Vector3(0,3,1.2));}
 lensPosition(){return this.bones.Muzzle_Chest.getWorldPosition(new THREE.Vector3());}
 // Weak points. Leg damage feeds the buckle meter; lens damage while charging feeds the overload; damage to the
 // flying fist can shoot it down.
 modifyDamage(power,point,part){
  if(this.mode!=='active')return 0;
  const c=this.config.parts,fistOut=['out','hover','return'].includes(this.fist.state);
  let scale=part==='lens'?(this.lensCharging?c.lensCharging:c.lens):part==='head'?c.head:part==='legs'?c.legs:part==='fist'?(fistOut?c.fist:c.armor):c.armor;
  if(this.kneeling)scale*=this.config.kneelBonus;
  const dealt=power*scale,key=part||'body';this.stats.damageByPart[key]=(this.stats.damageByPart[key]||0)+dealt;
  if(part==='legs')this.legLog.push({t:this.time,d:dealt});
  if(part==='lens'&&this.lensCharging){this.overload+=dealt;if(this.overload>=this.config.chestBeam.overloadFraction*this.combatUnit.maxHealth)this.pending??='overload';}
  if(part==='fist'&&fistOut){this.fist.damage+=dealt;if(this.fist.damage>=this.config.rocketPunch.fistFraction*this.combatUnit.maxHealth)this.pending??='fist';}
  return dealt;
 }
 destroy(){
  if(this.mode!=='active')return;
  this.endAttack(this.options.rocketBoots);this.mode='dying';this.deathTime=0;this.setState('dying',this.config.deathSeconds);
  if(this.combatUnit){this.combatUnit.alive=false;this.combatUnit.shapes=[];}
  if(['out','hover','return','recall'].includes(this.fist.state))this.dropFist();
  // Death: the knees give (KneelFire's kneel), then it falls forward onto its face.
  this.deathYaw=this.root.rotation.y;
  if(this.options.rocketBoots)this.beginHaywire();else this.play('KneelFire',{time:.9,timeScale:1.5,restart:true,fade:.2});
  this.options.onEvent?.('TITAN-06 is going down!');
 }
 // ---- helpers ------------------------------------------------------------
 groundAt(x,z){return this.options.groundHeight?.(x,z)??0;}
 impactGround(x,z){const p=this.options.rainLanding?.(x,z);return p?p.y:this.groundAt(x,z);}
 // Heroes out of sight for 15 s are forgotten (see target-awareness.js).
 targets(){return this.aware().filter((this.options.getTargets?.()||[]).filter(u=>u.alive&&u.shapes?.length));}
 aware(){return this._aware??=new TargetAwareness({blocked:coverBlocked((a,b,o,r)=>this.options.trace?.(a,b,o,r),this.id),origin:()=>({x:this.root.position.x,y:this.root.position.y+Math.max(2,this.config.eyeHeight||0),z:this.root.position.z})});}
 heroPosition(u){return u.shapes[0].center;}
 heroFeet(u){return u.entity?.root?.position.y??this.heroPosition(u).y-1.4;}
 grounded(u,height=1.4){const p=this.heroPosition(u);return this.heroFeet(u)-this.groundAt(p.x,p.z)<height;}
 flatDistance(p){return Math.hypot(p.x-this.root.position.x,p.z-this.root.position.z);}
 bearing(p){return Math.atan2(p.x-this.root.position.x,p.z-this.root.position.z);}
 pickTarget(){
  const list=this.targets();if(!list.length)return null;
  const active=list.find(u=>u.entity?.active);if(active&&this.random()<.75)return active;
  return list.reduce((a,b)=>this.flatDistance(this.heroPosition(a))<=this.flatDistance(this.heroPosition(b))?a:b);
 }
 hurtHero(u,point,power,{knock=10,lift=6,from=null,attack='other',ragdoll=false}={}){
  const h=u.entity;if(!h||h.isDamageProtected?.())return false;
  if(h.receiveEyeHit?.(point,power*(this.options.heroPowerScale??1),undefined,from||this.root.position)===false)return false;
  this.stats.heroHits[attack]=(this.stats.heroHits[attack]||0)+1;
  const c=this.heroPosition(u),away=c.clone().sub(from||point).setY(0);if(away.lengthSq()<1e-4)away.set(this.random()-.5,0,this.random()-.5);
  away.normalize().multiplyScalar(knock);away.y=lift;
  // A rocket fist strike flings the hero into a ragdoll knockdown where the hero supports it, otherwise the usual shove.
  if(ragdoll&&h.knockdown){h.knockdown(away.clone(),{point,source:'titan-rocket-fist'});return true;}
  (h.motion?.body||h.motion)?.applyKnockback?.(away,{duration:.5,drag:1.6});
  return true;
 }
 // Heroes within radius of point (optionally only those on the ground), once per key/interval.
 hurtArea(point,radius,power,{groundOnly=false,key=null,interval=0,exclude=null,...o}={}){
  let hits=0;
  for(const u of this.targets()){
   if(u===exclude)continue;
   const c=this.heroPosition(u);if(c.distanceTo(point)>radius+.6)continue;if(groundOnly&&!this.grounded(u))continue;
   if(key){const id=key+':'+u.id;if(this.time<(this.hitClock.get(id)||0))continue;this.hitClock.set(id,this.time+(interval||1e9));}
   if(this.hurtHero(u,point,power,o))hits++;
  }
  return hits;
 }
 impact(point,radius,hit=null,extra=null){this.stats.worldImpacts++;this.options.onImpact?.(point,radius,hit,extra);}
 setState(name,duration=0,extra={}){this.state={name,t:0,duration,...extra};}
 clipTime(){return this.current?this.current.time:0;}
 play(name,{time=0,timeScale=1,fade=this.config.fade,restart=false}={}){
  const next=this.actions[name];
  if(this.current===next&&!restart){next.timeScale=timeScale;return next;}
  if(this.current===next){next.time=time;next.timeScale=timeScale;next.paused=false;return next;}
  next.reset();next.time=time;next.timeScale=timeScale;next.setEffectiveWeight(1);next.play();
  if(this.current&&fade>0)next.crossFadeFrom(this.current,fade,false);else if(this.current)this.current.stop();
  this.current=next;this.clip=name;return next;
 }
 clipScale(){return this.overdrive?this.config.overdrive.clipScale:1;}
 turnTowards(yaw,rate,dt){const r=this.root.rotation;r.y+=THREE.MathUtils.clamp(wrap(yaw-r.y),-rate*dt,rate*dt);}
 // ---- update -----------------------------------------------------------------
 update(dt,time=0){
  if(!this.spawned)return;
  this.time+=dt;this.aware().update(dt);let runBefore=null;
  if(this.mode==='dying'||this.mode==='dead')this.updateDeath(dt);
  else{
   if(!this.overdrive&&this.combatUnit.health<=this.combatUnit.maxHealth*this.config.overdrive.at)this.enterOverdrive();
   if(this.pending)this.resolvePending();
   const stunned=this.stunRemaining>0;this.stunRemaining=Math.max(0,this.stunRemaining-dt);
   this.retarget-=dt;if(this.retarget<=0||!this.target?.alive||!this.target.shapes?.length){this.target=this.pickTarget();this.retarget=4;}
   this.updateCrowd(dt);this.flipCooldown-=dt;this.buckleCooldown-=dt;
   if(!stunned)this.updateBrain(dt);
   runBefore=this.clip==='Run'||this.clip==='Walk'?{clip:this.clip,time:this.actions[this.clip].time}:null;
   this.mixer.update(dt*(stunned?.15:1));
  }
  if(this.mode==='dying'||this.mode==='dead')this.mixer.update(dt);
  if(this.haywire)this.poseHaywire(dt);
  this.root.updateMatrixWorld(true);
  if(runBefore&&this.clip===runBefore.clip&&(this.state.name==='approach'||this.state.name==='retreat'))this.footfalls(runBefore.clip,runBefore.time);
  this.updateFlinch(dt);
  this.updateFist(dt);this.updateRounds(dt);this.updateRing(dt);this.updateGlow(dt);
  this.root.updateMatrixWorld(true);this.sync();this.fx.update(dt);
 }
 updateCrowd(dt){
  const near=this.targets().some(u=>this.grounded(u,6)&&this.flatDistance(this.heroPosition(u))<this.config.backflip.crowdRange);
  this.crowd=near?this.crowd+dt:Math.max(0,this.crowd-dt*.6);
 }
 resolvePending(){
  const p=this.pending;this.pending=null;
  if(p==='overload'&&this.attack==='chestBeam'){this.stats.lensOverloads++;this.fx.kit.explosion(this.lensPosition(),4.5,{ground:false});this.options.onEvent?.('Chest lens overloaded: TITAN-06 is reeling!');this.stagger(this.config.buckle.seconds);}
  if(p==='fist'&&['out','hover','return'].includes(this.fist.state)){this.stats.fistDowns++;this.dropFist();this.options.onEvent?.('Rocket fist shot down: TITAN-06 is disarmed!');if(this.attack==='rocketPunch'){this.endAttack();this.toIdle();}}
 }
 enterOverdrive(){
  this.overdrive=true;this.pendingTaunt=true;this.options.onEvent?.('TITAN-06 OVERDRIVE: faster attacks, double beam sweep, ricocheting fist.');
  this.fx.kit.explosion(this.aimPoint(),3,{ground:false});
 }
 updateBrain(dt){
  const s=this.state,c=this.config;s.t+=dt;
  // Leg damage within the window buckles a knee (not mid-flip, not while already down).
  this.legLog=this.legLog.filter(e=>this.time-e.t<=c.buckle.window);
  if(s.name!=='stagger'&&this.buckleCooldown<=0&&!(this.attack==='backflip'&&this.flip?.airborne)&&this.legLog.reduce((a,e)=>a+e.d,0)>=c.buckle.fraction*this.combatUnit.maxHealth){
   this.legLog=[];this.stats.buckles++;this.options.onEvent?.('Knee joints buckled: TITAN-06 drops to one knee!');this.endAttack();this.stagger(c.buckle.seconds);return;
  }
  const tp=this.target?this.heroPosition(this.target):null;
  switch(s.name){
   case 'opening':case 'idle':
    this.speed=0;if(!this.turnInPlace(dt,tp?this.bearing(tp):null))this.play('Sentinel',{timeScale:1});
    // Crowded while the Backflip recharges: back off a few strides.
    if(s.name==='idle'&&tp&&this.crowd>c.retreat.crowd&&this.flipCooldown>0&&this.flatDistance(tp)<c.backflip.crowdRange){this.setState('retreat',c.retreat.seconds);break;}
    if(s.t>=s.duration&&tp){const next=this.chooseAttack();if(next)this.approach(next);}
    break;
   case 'intro':this.updateIntro(dt);break;
   case 'taunt':this.speed=0;if(this.clipTime()>=this.actions.Taunt.getClip().duration-1e-3)this.toIdle();break;
   case 'retreat':{
    this.turnTowards(tp?this.bearing(tp):this.root.rotation.y,.6,dt);const speed=this.moves.walkSpeed*c.retreat.speed;
    this.play('Walk',{timeScale:-c.retreat.speed});this.moveForward(-speed*dt);
    if(s.t>=s.duration||!tp||this.flatDistance(tp)>c.backflip.crowdRange+6)this.toIdle();break;}
   case 'approach':this.updateApproach(dt,tp);break;
   case 'attack':this.updateAttack(dt,tp);break;
   case 'stagger':this.updateStagger(dt);break;
  }
 }
 // Next attack from the situation: crowding at its feet calls for the Backflip; flyers draw the Knuckle Blaster and
 // the beam; the fist needs to be docked for the Rocket Fist and the Knuckle Blaster. No attack twice in a row.
 chooseAttack(){
  if(this.forced){const f=this.forced;this.forced=null;return f;}
  const t=this.target;if(!t)return null;
  const p=this.heroPosition(t),d=this.flatDistance(p),air=this.heroFeet(t)-this.groundAt(p.x,p.z)>6,c=this.config;
  if(this.crowd>=c.backflip.crowdSeconds&&this.flipCooldown<=0)return 'backflip';
  const w={chestBeam:air?1.3:1,rocketPunch:this.disarmed?0:(d>=c.rocketPunch.range[0]?1.3:.5),kneelFire:this.disarmed?0:(air?1.7:d>=c.kneelFire.minRange*1.6?.9:.3),backflip:this.crowd>1&&this.flipCooldown<=0?.8:0};
  if(this.lastAttack&&w[this.lastAttack])w[this.lastAttack]*=.2;
  let total=0;for(const k in w)total+=w[k];if(total<=0)return 'chestBeam';
  let r=this.random()*total;for(const k in w){r-=w[k];if(r<=0)return k;}
  return 'chestBeam';
 }
 // Turn on the spot with stepping feet (TurnL/TurnR, matched to the turn rate) rather than sliding round.
 // Starts beyond walk.turnInPlace radians off the target, stops inside walk.turnStop. Returns true while turning.
 turnInPlace(dt,want){
  const W=this.config.walk;if(want==null){this.turning=0;return false;}
  const err=wrap(want-this.root.rotation.y);
  if(!this.turning&&Math.abs(err)>W.turnInPlace)this.turning=Math.sign(err);
  if(this.turning&&(Math.abs(err)<W.turnStop||Math.sign(err)!==this.turning))this.turning=0;
  if(!this.turning)return false;
  const rate=this.moves.turnRate*(this.overdrive?this.config.overdrive.speedScale:1);
  this.play(this.turning>0?'TurnL':'TurnR',{timeScale:rate/this.moves.turnRate});
  this.root.rotation.y+=this.turning*Math.min(Math.abs(err),rate*dt);return true;
 }
 // Entrance: fall from the sky on boot thrusters, land (Backflip's landing frames) with a knock-back ring, Taunt.
 updateIntro(dt){
  const s=this.state,I=this.config.intro,g=this.groundAt(this.root.position.x,this.root.position.z);
  if(this.landBurn>0){this.landBurn=Math.max(0,this.landBurn-dt);this.bootJets(dt,this.landBurn/this.config.rocketBoots.landBurn*.8,new THREE.Vector3(0,-1,0),{ground:true});}
  if(s.phase==='fall'&&this.rocketLanding){
   // Rocket boots: it drops fast and brakes all the way down, so the speed bleeds off to nothing exactly at touchdown.
   const R=this.config.rocketBoots,u=Math.min(1,s.t/R.fall),e=1-(1-u)*(1-u);this.root.position.y=g+R.height*(1-e);
   this.bootJets(dt,.45+.55*u,new THREE.Vector3(0,-1,0));
   if(u>=1){
    s.phase='land';this.landBurn=R.landBurn;this.root.position.y=g;this.play('Backflip',{time:I.resume,timeScale:1,restart:true,fade:0});
    const p=this.root.position.clone();sfx.play('titanLand',{at:p});this.fx.kit.explosion(p,7,{scorch:false});this.fx.kit.decal('scorch',p,6,5);this.impact(p,7,null);
    for(let i=0;i<10;i++){const a=i/10*Math.PI*2;this.fx.kit.puff(p.clone().add(new THREE.Vector3(Math.cos(a)*4,.6,Math.sin(a)*4)),4.2,1.2,2.5);}
    this.ring={center:p,radius:this.config.backflip.ring.start,hit:new Set(),power:I.ringPower};
    this.options.onEvent?.('TITAN-06 has landed!');
   }
  }else if(s.phase==='fall'){
   const u=Math.min(1,s.t/I.fall);this.root.position.y=g+I.height*(1-u*u);
   for(const f of ['footL','footR']){const p=this.bones[f].getWorldPosition(new THREE.Vector3());this.fx.kit.kit.glow(p,{size:3.4,life:.08,color:TITAN_HOT,peak:.9});if(Math.random()<dt*30)this.fx.kit.puff(p.clone().add(new THREE.Vector3(0,-1.5,0)),2.2,.35,-6);}
   if(u>=1){
    s.phase='land';this.root.position.y=g;this.play('Backflip',{time:I.resume,timeScale:1,restart:true,fade:0});
    const p=this.root.position.clone();sfx.play('titanLand',{at:p});this.fx.kit.explosion(p,9,{scorch:false});this.fx.kit.decal('scorch',p,6,5);this.impact(p,8,null);
    this.ring={center:p,radius:this.config.backflip.ring.start,hit:new Set(),power:I.ringPower};
    this.options.onEvent?.('TITAN-06 has landed!');
   }
  }else if(s.phase==='land'&&this.clipTime()>=this.actions.Backflip.getClip().duration-1e-3){s.phase='taunt';this.play('Taunt',{restart:true,fade:.2});}
  else if(s.phase==='taunt'&&this.clipTime()>=this.actions.Taunt.getClip().duration-1e-3)this.toIdle();
 }
 // A spring that throws the chest and head back when damage lands, added on top of whatever clip is playing.
 updateFlinch(dt){
  const F=this.config.flinch,f=this.flinch,hp=this.combatUnit?.health;
  this.flinchLock=Math.max(0,(this.flinchLock||0)-dt);
  if(this.mode==='active'&&this.prevHealth!=null&&hp<this.prevHealth){
   // The armour flash follows every hit; the body only staggers once per flinch cooldown.
   if(this.flinchLock<=0){f.v-=Math.min(F.max,(this.prevHealth-hp)/F.per);this.flinchLock=F.cooldown;}
   this.cyber?.hit(Math.min(1,.25+(this.prevHealth-hp)/400));}
  this.prevHealth=hp??null;
  f.v+=(-F.stiffness*f.a-F.damping*f.v)*dt;f.a=THREE.MathUtils.clamp(f.a+f.v*dt,-.35,.2);
  if(Math.abs(f.a)<1e-4||this.mode!=='active')return;
  const axis=new THREE.Vector3(1,0,0).applyQuaternion(this.root.quaternion);
  for(const [bone,k] of [[this.bones.chest,1],[this.bones.head,.7]]){
   const R=new THREE.Quaternion().setFromAxisAngle(axis,f.a*k),world=bone.getWorldQuaternion(new THREE.Quaternion()),parent=bone.parent.getWorldQuaternion(new THREE.Quaternion());
   bone.quaternion.copy(parent.invert().multiply(R.multiply(world)));bone.updateMatrixWorld(true);
  }
 }
 approach(name){
  const range=this.config[name].range,p=this.heroPosition(this.target);
  if(!range||this.flatDistance(p)<=range[1])return this.beginAttack(name);
  this.setState('approach',this.config.approachSeconds,{next:name});
 }
 updateApproach(dt,tp){
  const s=this.state,c=this.config;if(!tp){this.toIdle();return;}
  const range=c[s.next].range,d=this.flatDistance(tp);
  if(d<=range[1]*.92||s.t>=s.duration){this.speed=0;this.beginAttack(s.next);return;}
  const heading=this.steer(this.bearing(tp)),od=this.overdrive?c.overdrive.speedScale:1;
  // A target far off the nose: step round on the spot first.
  if(this.speed<1&&Math.abs(wrap(heading-this.root.rotation.y))>c.walk.turnFirst){s.t-=dt*.5;this.turnInPlace(dt,heading);return;}
  this.turning=0;
  // Far: run (Run clip, 12 m/s). Near: walk (authored Walk, ~5 m/s), both matched to their stride.
  const run=d>range[1]+c.walk.runBeyond,speed=(run?c.run.speed:this.moves.walkSpeed)*od;
  this.turnTowards(heading,run?c.run.turn:c.walk.turn,dt);const facing=Math.cos(wrap(heading-this.root.rotation.y));
  this.speed=THREE.MathUtils.damp(this.speed,speed*Math.max(.2,facing),c.run.accel*.4,dt);
  if(run)this.play('Run',{timeScale:Math.max(.35,this.speed/c.run.strideSpeed)});
  else this.play('Walk',{timeScale:Math.max(.3,this.speed/this.moves.walkSpeed)});
  this.moveForward(this.speed*dt);
 }
 moveForward(distance){
  const r=this.root,y=r.rotation.y,b=this.options.bounds,R=this.config.radius;
  r.position.x+=Math.sin(y)*distance;r.position.z+=Math.cos(y)*distance;
  if(b){r.position.x=THREE.MathUtils.clamp(r.position.x,b.minX+R,b.maxX-R);r.position.z=THREE.MathUtils.clamp(r.position.z,b.minZ+R,b.maxZ-R);}
  r.position.y=this.groundAt(r.position.x,r.position.z);
 }
 blocked(x,z){const R=this.config.radius+1;return (this.options.getBuildingBoxes?.()||[]).some(b=>x>b.minX-R&&x<b.maxX+R&&z>b.minZ-R&&z<b.maxZ+R);}
 // Steer around buildings: the clear heading closest to the desired one.
 steer(want){
  const p=this.root.position;
  for(const off of [0,.35,-.35,.7,-.7,1.05,-1.05,1.45,-1.45]){const a=want+off;if([8,16].every(r=>!this.blocked(p.x+Math.sin(a)*r,p.z+Math.cos(a)*r)))return a;}
  return want;
 }
 // Run and Walk footfalls (clip seconds) stomp the ground around that foot (either playback direction).
 footfalls(clip,before){
  const a=this.actions[clip],after=a.time,c=clip==='Run'?this.config.run:this.config.walk,forward=a.timeScale>=0;
  for(const [i,t] of c.footfalls.entries()){
   const crossed=forward?(after>=before?t>before&&t<=after:t>before||t<=after):(after<=before?t<before&&t>=after:t<before||t>=after);if(!crossed)continue;
   const foot=this.bones[i?'footR':'footL'].getWorldPosition(new THREE.Vector3());foot.y=this.groundAt(foot.x,foot.z);
   sfx.play('titanStep',{at:foot});this.stats.stomps++;this.fx.kit.puff(foot.clone().add(new THREE.Vector3(0,.4,0)),2.6,.5,2);this.fx.kit.decal('shock',foot,1.4,.4);
   this.hurtArea(foot,this.config.run.stompRadius,c.stompPower,{groundOnly:true,key:'stomp',interval:.5,knock:10,lift:6,attack:'stomp'});
   this.impact(foot,1.6,null);
  }
 }
 beginAttack(name){
  const c=this.config;this.attack=name;this.lastAttack=name;this.stats.attacks++;this.stats[name]++;this.speed=0;
  this.setState('attack',Infinity);const s=this.clipScale();
  if(name==='rocketPunch'){this.play('RocketPunch',{timeScale:s,restart:true});this.punch={aim:this.heroPosition(this.target).clone(),locked:false,launched:false};}
  if(name==='chestBeam'){this.play('ChestBeam',{timeScale:s,restart:true});this.beam={phase:'charge',worldClock:0,scorch:null};this.overload=0;this.lensCharging=true;}
  if(name==='kneelFire'){this.play('KneelFire',{timeScale:s,restart:true});this.barrage={fired:0};}
  if(name==='backflip'){this.play('Backflip',{timeScale:s,restart:true});this.flip=this.planFlip();this.crowd=0;this.flipCooldown=c.backflip.cooldown;
   this.warn=this.fx.kit.decal('warn',this.root.position.clone(),c.backflip.takeoffRadius,c.backflip.takeoffAt+.3);}
 }
 // Leave whatever attack is running cleanly (used by stagger and death).
 endAttack(keepPosition=false){
  this.lensCharging=false;this.fx.setCharge(null);this.fx.setSight(null);this.fx.setBeam(null);this.fx.setLane(null);
  if(this.warn){if(this.fx.kit.decals.includes(this.warn))this.fx.kit.removeDecal(this.warn);this.warn=null;}
  if(!keepPosition&&this.attack==='backflip'&&this.flip?.airborne&&!this.flip.landed)this.root.position.copy(this.flip.to);
  this.attack=null;this.beam=null;this.punch=null;this.barrage=null;this.flip=null;
 }
 toIdle(){
  const c=this.config,[a,b]=c.recover;this.attack=null;this.lensCharging=false;
  // Overdrive opens with a Taunt (roar) as soon as the current move ends.
  if(this.pendingTaunt){this.pendingTaunt=false;this.setState('taunt',Infinity);this.play('Taunt',{restart:true,fade:.2});return;}
  this.setState('idle',(a+(b-a)*this.random())*(this.overdrive?c.overdrive.recoverScale:1));
  if(this.random()<.3)this.retarget=0;
 }
 stagger(seconds){
  this.endAttack();this.setState('stagger',seconds,{phase:'down'});this.speed=0;
  this.play('KneelFire',{time:.9,timeScale:1.6,restart:true,fade:.15});
 }
 updateStagger(){
  const s=this.state,a=this.current,ct=a.time;
  if(s.phase==='down'&&ct>=2){a.timeScale=0;s.phase='hold';}
  if(s.phase==='hold'&&s.t>=s.duration){a.time=6.4;a.timeScale=1.3;s.phase='rise';}
  if(s.phase==='rise'&&ct>=a.getClip().duration-1e-3)this.toIdle();
 }
 updateAttack(dt,tp){
  const a=this.attack,ct=this.clipTime();
  if(a==='rocketPunch')this.updateRocketPunch(dt,tp,ct);
  else if(a==='chestBeam')this.updateChestBeam(dt,tp,ct);
  else if(a==='kneelFire')this.updateKneelFire(dt,tp,ct);
  else if(a==='backflip')this.updateBackflip(dt,ct);
  if(this.attack===a&&this.current&&ct>=this.current.getClip().duration-1e-3){this.endAttack();this.toIdle();}
 }
 // ---- Rocket Fist ------------------------------------------------------------------
 updateRocketPunch(dt,tp,ct){
  const c=this.config.rocketPunch,P=this.punch,act=this.current;
  if(!P.launched){
   const lockAt=c.launchAt-c.aimLock;
   if(tp&&ct<lockAt){
    const lead=this.target.entity?.motion?.velocity,d=this.flatDistance(tp),flight=Math.min(d,c.maxRange)/c.speed;
    P.aim.copy(tp);if(lead)P.aim.add(new THREE.Vector3(lead.x||0,0,lead.z||0).multiplyScalar(flight*.6));
    // Aim the body so the gauntlet's launch axis points at the target.
    this.turnTowards(this.bearing(P.aim)-this.armYaw,1.6,dt);
   }else P.locked=true;
   const from=this.bones.forearmR.getWorldPosition(new THREE.Vector3()),lane=P.aim.clone().sub(from).setY(0).normalize();
   const ground=this.root.position.clone();ground.y=this.groundAt(ground.x,ground.z);
   const start=ground.clone().add(new THREE.Vector3(Math.sin(this.root.rotation.y+this.armYaw),0,Math.cos(this.root.rotation.y+this.armYaw)).multiplyScalar(6));
   this.fx.setLane(start,start.clone().addScaledVector(lane.lengthSq()?lane:UP,Math.min(c.maxRange,start.distanceTo(flat(P.aim).setY(start.y))+6)),{opacity:Math.min(1,ct/.5),lock:P.locked?1:0});
   if(ct>=c.launchAt){
    sfx.play('titanFist',{at:this.root.position});P.launched=true;this.fx.setLane(null);const f=this.fist;
    f.state='out';f.pos.copy(from);f.dir.copy(P.aim).add(new THREE.Vector3(0,.6,0)).sub(from).normalize();f.travel=0;f.damage=0;f.hit.clear();f.legs=0;f.vel.set(0,0,0);
    f.time=0;f.hits=0;f.hitAt.clear();f.target=this.target;f.smashAt=0;f.smashes=0;
    this.options.onEvent?.('TITAN-06\'s rocket fist is hunting you!');
    this.fx.kit.explosion(this.bones.Muzzle_Rocket_R.getWorldPosition(new THREE.Vector3()),2.2,{ground:false});
   }
  }
  // The fist flies on its own: skip the extended hold and play the recovery, so the Titan fights on while it hunts.
  if(P.launched&&ct>=c.holdAt&&act.time<c.dockAt)act.time=c.dockAt;
 }
 socket(){return this.bones.upper_armR.localToWorld(new THREE.Vector3(.02,3.8,-.1));}
 dropFist(){const f=this.fist;f.state='down';f.vel.copy(f.dir).multiplyScalar(8).add(new THREE.Vector3(0,7,0));f.timer=this.config.rocketPunch.downSeconds;f.spin=new THREE.Vector3(this.random()*4-2,this.random()*4-2,this.random()*4-2);}
 updateFist(dt){
  const f=this.fist,c=this.config.rocketPunch,bone=this.bones.forearmR;
  if(f.state==='docked'){this.fx.setThruster(null);return;}
  const prev=f.pos.clone();let thrust=0;
  if(f.state==='out'){
   // Seeker: hunts its target for chaseSeconds, turning at turnRate (it flies straight on briefly after a hit).
   f.time+=dt;thrust=1;
   const target=f.target?.alive&&f.target.shapes?.length?f.target:null,last=f.hitAt.size?Math.max(...f.hitAt.values()):-Infinity;
   if(!target||f.time>=c.chaseSeconds||f.hits>=c.maxHits)f.state='return';
   else{
    // Turn towards the target at turnRate (a true rotation: a target dead astern after a pass gets a level U-turn).
    if(f.travel>6&&f.time-last>=c.overshoot){const want=this.heroPosition(target).clone().sub(f.pos).normalize(),angle=f.dir.angleTo(want);
     if(angle>1e-4){const axis=new THREE.Vector3().crossVectors(f.dir,want);if(axis.lengthSq()<1e-6)axis.copy(Math.abs(f.dir.y)<.95?UP:new THREE.Vector3(1,0,0));
      f.dir.applyAxisAngle(axis.normalize(),Math.min(angle,c.turnRate*dt)).normalize();}}
    const step=THREE.MathUtils.lerp(c.speed,c.chaseSpeed,Math.min(1,f.time))*dt;f.pos.addScaledVector(f.dir,step);f.travel+=step;
    const floor=this.groundAt(f.pos.x,f.pos.z)+c.minAltitude;if(f.pos.y<floor){f.pos.y=floor;if(f.dir.y<0){f.dir.y=0;f.dir.normalize();}}
    this.fistStrike(prev,f.pos);
   }
  }else if(f.state==='hover'){f.timer-=dt;thrust=.4;if(f.timer<=0)f.state='return';}
  else if(f.state==='return'||f.state==='recall'){
   const home=this.socket(),to=home.clone().sub(f.pos),d=to.length(),speed=f.state==='return'?c.returnSpeed:c.recallSpeed;
   thrust=f.state==='return'?.7:.55;
   // Docked: the gauntlet snaps back onto its elbow (clips other than RocketPunch do not key the forearm's position).
   if(d<=speed*dt+.3){f.state='docked';this.fx.setThruster(null);bone.position.copy(this.forearmRest);bone.updateMatrixWorld(true);return;}
   f.pos.addScaledVector(to.normalize(),speed*dt);f.time+=dt;
   // On the way home it still smashes through buildings and can catch a hero in its path.
   if(f.state==='return'){f.dir.copy(to);this.fistStrike(prev,f.pos);}
  }else if(f.state==='down'){
   f.vel.y-=22*dt;f.pos.addScaledVector(f.vel,dt);const g=this.impactGround(f.pos.x,f.pos.z)+1.4;
   if(f.pos.y<=g){if(f.vel.y<-3){this.fx.kit.explosion(f.pos.clone().setY(g-1.4),3);this.impact(f.pos.clone(),2.5,null);}f.pos.y=g;f.vel.set(0,0,0);f.spin.set(0,0,0);f.resting=true;}
   // A destroyed fist stays destroyed: it lies where it fell and is never recalled.
   if(f.resting&&Math.random()<dt*6)this.fx.kit.kit.spark(f.pos,6,3,2,{life:.4,size:.1});
  }
  // Orientation: the gauntlet points along its flight (away from the Titan on the way back); docking blends into the clip.
  const animQ=bone.getWorldQuaternion(new THREE.Quaternion()),animPos=bone.getWorldPosition(new THREE.Vector3());
  let q;
  if(f.state==='down'){q=f.q.multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(f.spin.x*dt,f.spin.y*dt,f.spin.z*dt))).clone();}
  else{const facing=f.state==='out'||f.state==='hover'?f.dir.clone():f.pos.clone().sub(this.socket()).normalize();q=new THREE.Quaternion().setFromUnitVectors(Y,facing);
   const near=f.state==='return'||f.state==='recall'?THREE.MathUtils.clamp(1-f.pos.distanceTo(this.socket())/6,0,1):0;if(near>0)q.slerp(animQ,near);f.q.copy(q);}
  const parent=bone.parent;parent.updateWorldMatrix(true,false);
  bone.position.copy(parent.worldToLocal(f.pos.clone()));bone.quaternion.copy(parent.getWorldQuaternion(this.tmpQ).invert().multiply(q));
  bone.updateMatrixWorld(true);
  const nozzle=this.bones.Muzzle_Rocket_R.getWorldPosition(new THREE.Vector3()),axis=Y.clone().applyQuaternion(q);
  this.fx.setThruster(thrust>0?nozzle:null,f.state==='return'||f.state==='recall'?axis.clone().negate():axis,thrust);
  if(thrust>0){const tail=nozzle.clone().addScaledVector(axis,-4.2);if(Math.random()<dt*24)this.fx.kit.puff(tail,1.8,.48,1.4);if(Math.random()<dt*32)this.fx.kit.kit.spark(tail,3,2.8,-1.5,{life:.4,size:.12,sizeSpread:.09,gravity:-1,spread:.35});}
  void animPos;
 }
 // Sweep the fist (gauntlet and hand, ~3 m ahead of the elbow pivot) from a to b. A hero takes a heavy knockback
 // hit, then is safe from it for hitCooldown s. Buildings do not stop it: it smashes through them (an impact every
 // smashInterval s). The ground lifts it; only Violet's barrier deflects it home. Returns true when it was deflected.
 fistStrike(a,b,world=true){
  const f=this.fist,c=this.config.rocketPunch,ahead=f.dir.clone().multiplyScalar(3),from=a.clone().add(ahead),to=b.clone().add(ahead);
  const seg=to.clone().sub(from),len2=Math.max(1e-6,seg.lengthSq());
  for(const u of this.targets()){
   if(f.time-(f.hitAt.get(u.id)??-Infinity)<c.hitCooldown)continue;const p=this.heroPosition(u),t=THREE.MathUtils.clamp(p.clone().sub(from).dot(seg)/len2,0,1),q=from.clone().addScaledVector(seg,t);
   if(q.distanceTo(p)<=c.radius+.7){f.hit.add(u.id);f.hitAt.set(u.id,f.time);f.hits++;this.hurtHero(u,q,c.power,{knock:c.knock,lift:c.lift,from:q.clone().addScaledVector(f.dir,-4),attack:'rocketPunch',ragdoll:true});this.fx.kit.explosion(q,2.4,{ground:false});
    // Overdrive: after a hit it peels off after another hero nearby (once per flight).
    if(this.overdrive&&f.state==='out'&&f.legs<1)this.ricochet();}
  }
  if(!world)return false;
  const hit=this.options.trace?.(from,to,this.id,1.2);
  if(!hit||hit.kind==='unit'||hit.kind==='ground')return false;
  const p=new THREE.Vector3().copy(hit.point);
  if(hit.kind==='shield'){this.fx.kit.explosion(p,4.2);this.impact(p,4,hit);this.options.onEvent?.('Violet\'s barrier deflects the rocket fist.');f.state='return';return true;}
  // A landmark that cannot break turns the fist back; anything else it tunnels straight through.
  if(hit.section?.indestructible){this.fx.kit.explosion(p,3.4);this.impact(p,c.smashRadius,hit);f.state='return';return true;}
  if(f.time>=f.smashAt){f.smashAt=f.time+c.smashInterval;f.smashes++;this.fx.kit.explosion(p,3.4);this.impact(p,c.smashRadius,hit,{power:c.smashPower});}
  return false;
 }
 // Overdrive: after a hit the seeker switches to one more hero nearby that it has not hit yet.
 ricochet(){
  const f=this.fist,c=this.config.rocketPunch,next=this.targets().filter(u=>!f.hit.has(u.id)&&this.heroPosition(u).distanceTo(f.pos)<c.ricochetRange)[0];
  if(!next)return false;f.legs++;f.target=next;f.dir.copy(this.heroPosition(next)).sub(f.pos).normalize();return true;
 }
 // ---- Chest Beam ---------------------------------------------------------------------
 updateChestBeam(dt,tp,ct){
  const c=this.config.chestBeam,B=this.beam,act=this.current,lens=this.lensPosition();
  if(B.phase==='charge'){
   if(tp)this.turnTowards(this.bearing(tp),1.4,dt);
   const level=Math.min(1,ct/c.chargeEnd);this.fx.setCharge(lens,level);
   if(tp){B.dist=this.flatDistance(tp);B.aimY=tp.y;B.sign=B.sign??(this.random()<.5?-1:1);
    const start=this.root.rotation.y-B.sign*c.sweep/2,sight=new THREE.Vector3(Math.sin(start)*B.dist,0,Math.cos(start)*B.dist).add(this.root.position);sight.y=B.aimY;this.fx.setSight(lens,sight);}
   if(ct>=c.beamStart){
    this.lensCharging=false;this.fx.setSight(null);sfx.play('titanBeam',{at:lens});B.phase='beam';B.t=0;B.duration=this.overdrive?c.overdriveSeconds:c.beamSeconds;
    B.center=tp?this.bearing(tp):this.root.rotation.y;B.sign=B.sign??1;B.dist=B.dist??30;B.aimY=B.aimY??this.root.position.y+1.5;
    act.timeScale=(c.beamEnd-c.beamStart)/B.duration;
   }
   return;
  }
  if(B.phase==='beam'){
   B.t+=dt;const u=Math.min(1,B.t/B.duration),half=c.sweep/2;
   // Normal: one sweep across the target. Overdrive: across and back.
   const sweep=this.overdrive?-Math.cos(u*Math.PI*2):(-1+2*ease(u));
   const yaw=B.center+B.sign*half*sweep;this.root.rotation.y=yaw;
   // Range and height lock when the beam fires and only drift slowly after the target: running in under it, back
   // beyond its ground line, jumping it or (flying) changing altitude all dodge it.
   if(tp){B.dist=THREE.MathUtils.damp(B.dist,Math.max(8,this.flatDistance(tp)),c.pitchLag,dt);B.aimY=THREE.MathUtils.damp(B.aimY,tp.y,c.pitchLag,dt);}
   const dir=new THREE.Vector3(Math.sin(yaw)*B.dist,B.aimY-lens.y,Math.cos(yaw)*B.dist).normalize(),end=lens.clone().addScaledVector(dir,c.length);
   const hit=this.options.trace?.(lens,end,this.id,.3),stop=hit?new THREE.Vector3().copy(hit.point):end;
   const fade=Math.min(1,B.t/.12)*Math.min(1,(B.duration-B.t)/.2+.05);this.fx.setBeam(lens,stop,fade,c.radius);
   // Heroes along the beam (up to where it stops) take ticking damage.
   const seg=stop.clone().sub(lens),len2=Math.max(1e-6,seg.lengthSq());
   for(const t of this.targets()){const p=this.heroPosition(t),k=THREE.MathUtils.clamp(p.clone().sub(lens).dot(seg)/len2,0,1),q=lens.clone().addScaledVector(seg,k);
    if(q.distanceTo(p)<=c.radius+.7){const id='beam:'+t.id;if(this.time>=(this.hitClock.get(id)||0)){this.hitClock.set(id,this.time+c.tick);this.hurtHero(t,q,c.power,{knock:c.knock,lift:c.lift,from:lens,attack:'chestBeam'});}}}
   B.worldClock-=dt;
   if(hit&&hit.kind!=='unit'&&B.worldClock<=0){B.worldClock=c.worldTick;this.fx.kit.kit.spark(stop,10,6,3,{life:.35,size:.12});
    if(hit.kind==='building')this.impact(stop,c.worldRadius,hit);
    if(hit.kind==='ground'&&(!B.scorch||B.scorch.distanceTo(stop)>1.6)){B.scorch=stop.clone();this.fx.kit.decal('scorch',stop,1.7,3.5);this.fx.kit.puff(stop,1.6,.45,2);}}
   if(u>=1){B.phase='done';this.fx.setBeam(null);this.fx.setCharge(null);act.timeScale=this.clipScale();}
   else this.fx.setCharge(lens,.8);
  }
 }
 // ---- Knuckle Blaster ---------------------------------------------------------------------
 updateKneelFire(dt,tp,ct){
  const c=this.config.kneelFire,K=this.barrage,interval=this.overdrive?c.overdriveInterval:c.interval;
  if(tp)this.turnTowards(this.bearing(tp),ct<c.fireStart?1.2:c.turn,dt);
  const muzzle=this.bones.Muzzle_R.getWorldPosition(new THREE.Vector3());
  if(ct<c.fireStart&&ct>1.2)this.fx.setCharge(null);
  while(ct>=c.fireStart+K.fired*interval&&c.fireStart+K.fired*interval<=c.fireEnd){K.fired++;this.fireRound(muzzle,tp);}
 }
 fireRound(muzzle,tp){
  const c=this.config.kneelFire;sfx.play('titanShot',{at:muzzle});this.stats.rounds++;this.fx.muzzleFlash(muzzle);
  let aim;
  if(tp&&this.flatDistance(tp)>=c.minRange){const v=this.target.entity?.motion?.velocity||this.target.entity?.velocity,t=muzzle.distanceTo(tp)/c.speed;aim=tp.clone();if(v)aim.add(new THREE.Vector3(v.x||0,v.y||0,v.z||0).multiplyScalar(t*c.lead));}
  else{const y=this.root.rotation.y;aim=this.root.position.clone().add(new THREE.Vector3(Math.sin(y),0,Math.cos(y)).multiplyScalar(c.minRange+6));}
  // The blaster arm only covers a cone ahead of the Titan: a hero who flanks its slow turn is out of the line of fire.
  const facing=this.root.rotation.y,yaw=Math.atan2(aim.x-muzzle.x,aim.z-muzzle.z),off=wrap(yaw-facing),cone=c.cone;
  if(Math.abs(off)>cone){const flatD=Math.hypot(aim.x-muzzle.x,aim.z-muzzle.z),y2=facing+Math.sign(off)*cone;aim.x=muzzle.x+Math.sin(y2)*flatD;aim.z=muzzle.z+Math.cos(y2)*flatD;}
  const dir=aim.sub(muzzle).normalize();dir.x+=(this.random()-.5)*c.spread*2;dir.y+=(this.random()-.5)*c.spread;dir.z+=(this.random()-.5)*c.spread*2;dir.normalize();
  const art=this.fx.bolt();if(!art)return;
  this.rounds.push({art,position:muzzle.clone().addScaledVector(dir,1.5),direction:dir,age:0,owner:this.id,redirected:false});
 }
 updateRounds(dt){
  const c=this.config.kneelFire;
  for(const r of [...this.rounds]){
   r.age+=dt;const from=r.position.clone(),to=from.clone().addScaledVector(r.direction,c.speed*dt);
   const transit=this.options.redirect?.(r,from,to);
   if(transit){r.position.copy(transit.position);r.direction.copy(transit.direction);if(!r.redirected){r.redirected=true;this.stats.redirectedRounds++;}this.fx.placeBolt(r.art,r.position,r.direction);continue;}
   let done=r.age>=c.life;
   if(r.redirected&&this.combatUnit?.alive){
    // A round sent back through Rift's portals hits the Titan itself.
    let best=null;for(const s of this.combatUnit.shapes){const t=segmentBoxFraction(from,to,s.center,s.half,s.rotation,c.radius);if(t!==null&&(!best||t<best.t))best={t,part:s.part};}
    if(best){const p=from.clone().lerp(to,best.t);this.stats.redirectHits++;this.damage.hurt(this.combatUnit,240,p,best.part);this.fx.kit.explosion(p,c.blast,{ground:false});this.removeRound(r);continue;}
   }
   const hit=this.options.trace?.(from,to,r.redirected?'titan-redirected':this.id,c.radius);
   if(hit){
    const p=new THREE.Vector3().copy(hit.point);
    const direct=hit.kind==='unit'&&hit.unit?.kind==='hero'?hit.unit:null;
    if(direct)this.hurtHero(direct,p,c.power,{knock:c.knock,lift:c.lift,from,attack:'kneelFire'});
    this.hurtArea(p,c.blast,c.power*.6,{knock:c.knock*.6,lift:c.lift*.6,attack:'kneelFire',exclude:direct});
    this.fx.kit.explosion(p,c.blast,{ground:hit.kind==='ground'||hit.kind==='building'});if(hit.kind==='building')this.impact(p,c.blast*.8,hit);
    done=true;
   }else r.position.copy(to);
   if(done){this.removeRound(r);continue;}
   this.fx.placeBolt(r.art,r.position,r.direction);
  }
 }
 removeRound(r){r.art.group.visible=false;this.rounds.splice(this.rounds.indexOf(r),1);}
 // ---- Backflip Crush ------------------------------------------------------------------------
 planFlip(){
  const c=this.config.backflip,from=this.root.position.clone(),heroes=this.targets(),R=this.config.radius,b=this.options.bounds;
  // Away from the heroes crowding it.
  const centroid=heroes.length?heroes.reduce((s,u)=>s.add(this.heroPosition(u)),new THREE.Vector3()).multiplyScalar(1/heroes.length):from.clone().add(new THREE.Vector3(0,0,1));
  const away=Math.atan2(from.x-centroid.x,from.z-centroid.z);let to=null;
  for(const off of [0,.4,-.4,.8,-.8,1.3,-1.3])for(const dist of [c.distance,c.distance*.6]){
   const a=away+off,x=from.x+Math.sin(a)*dist,z=from.z+Math.cos(a)*dist;
   if(b&&(x<b.minX+R||x>b.maxX-R||z<b.minZ+R||z>b.maxZ-R))continue;if(this.blocked(x,z))continue;to=new THREE.Vector3(x,this.groundAt(x,z),z);break;
  }
  // The clip flips backwards: face the heroes so the flip carries it away from them.
  to??=from.clone();return{from,to,yaw:wrap(Math.atan2(from.x-to.x,from.z-to.z)||this.root.rotation.y),airborne:false,landed:false,tookOff:false};
 }
 updateBackflip(dt,ct){
  const c=this.config.backflip,F=this.flip;
  if(!F.tookOff){this.turnTowards(F.yaw,2.5,dt);if(this.warn)this.warn.mesh.material.uniforms.progress.value=Math.min(1,ct/c.takeoffAt);
   if(Math.random()<dt*14)this.fx.kit.puff(this.root.position.clone().add(new THREE.Vector3((Math.random()-.5)*8,.5,(Math.random()-.5)*8)),2,.6,3);}
  if(!F.tookOff&&ct>=c.takeoffAt){
   F.tookOff=F.airborne=true;if(this.warn&&this.fx.kit.decals.includes(this.warn))this.fx.kit.removeDecal(this.warn);this.warn=null;
   const p=this.root.position.clone();this.fx.kit.explosion(p,c.takeoffRadius*.6,{scorch:false});this.impact(p,3,null);
   this.hurtArea(p.clone().add(new THREE.Vector3(0,1,0)),c.takeoffRadius,c.takeoffPower,{knock:20,lift:10,attack:'backflip'});
  }
  if(F.airborne&&!F.landed){
   const u=THREE.MathUtils.clamp((ct-c.takeoffAt)/(c.landAt-c.takeoffAt),0,1);this.root.position.lerpVectors(F.from,F.to,ease(u));
   this.root.position.y=this.groundAt(this.root.position.x,this.root.position.z);
   if(u>=1){
    F.landed=true;F.airborne=false;const p=F.to.clone();
    sfx.play('titanLand',{at:p});this.fx.kit.explosion(p,8,{scorch:false});this.fx.kit.decal('scorch',p,6,5);this.impact(p,7,null);
    this.hurtArea(p.clone().add(new THREE.Vector3(0,1,0)),c.crushRadius,c.crushPower,{groundOnly:true,knock:16,lift:12,attack:'backflip'});
    this.ring={center:p,radius:c.ring.start,hit:new Set()};
   }
  }
 }
 // The landing shockwave: a low glowing wall expanding over the ground. Jump it; flyers and rooftops are safe.
 updateRing(dt){
  const R=this.ring;if(!R){this.fx.setRing(null);return;}const c=this.config.backflip.ring;
  R.radius+=c.speed*dt;
  for(const u of this.targets()){
   if(R.hit.has(u.id))continue;const p=this.heroPosition(u),d=Math.hypot(p.x-R.center.x,p.z-R.center.z);
   if(Math.abs(d-R.radius)>c.band)continue;const feet=this.heroFeet(u)-this.groundAt(p.x,p.z);if(feet>c.height)continue;
   R.hit.add(u.id);this.hurtHero(u,p,R.power??c.power,{knock:c.knock,lift:c.lift,from:R.center,attack:'shockwave'});
  }
  if(R.radius>=c.max){this.ring=null;this.fx.setRing(null);return;}
  this.fx.setRing(R.center,R.radius,c.height,1-Math.pow(R.radius/c.max,2));
  if(Math.random()<dt*30){const a=Math.random()*Math.PI*2;this.fx.kit.puff(R.center.clone().add(new THREE.Vector3(Math.cos(a)*R.radius,.3,Math.sin(a)*R.radius)),1.6,.35,1.5);}
 }
 // ---- glow, hit shapes, death -------------------------------------------------------------
 updateGlow(dt=0){
  const charge=this.attack==='chestBeam'&&this.beam?.phase==='charge'?Math.min(1,this.clipTime()/this.config.chestBeam.chargeEnd):0;
  const taunt=this.clip==='Taunt'?Math.sin(Math.PI*Math.min(1,this.clipTime()/this.actions.Taunt.getClip().duration))*1.4:0;
  const k=this.mode==='active'?(this.overdrive?1.6+.45*Math.sin(this.time*9):1)+charge*1.5+taunt:Math.max(0,1-this.deathTime/this.config.deathSeconds);
  for(const g of this.glow)g.material.emissiveIntensity=g.base*k;
  if(this.cyber)this.updateCyber(dt,k);
 }
 // Cyberpunk skin: glow pulse, Overdrive heat (eased in over about a second) and the hit flash.
 updateCyber(dt,k){
  const C=this.cyber,heat=this.overdrive&&this.mode==='active'?1:0;
  this.heat=(this.heat??0)+(heat-(this.heat??0))*Math.min(1,dt*2.5);
  C.setGlow(k);C.setHeat(this.heat);C.update(this.time,dt);
  // The mono-eye slides across its visor slit towards the target (+x is the Titan's left), centres to fire the
  // beam, scans side to side with no target and drifts back to centre once it is down.
  let want=this.mode==='active'?Math.sin(this.time*1.3)*.4:0;
  if(this.mode==='active'&&this.target?.alive&&this.target.shapes?.length)want=wrap(this.bearing(this.heroPosition(this.target))-this.root.rotation.y)*.6;
  if(this.attack==='chestBeam')want=0;
  this.eyeX=THREE.MathUtils.damp(this.eyeX??0,want,7,dt);C.look?.(this.eyeX);
 }

 sync(){
  if(!this.combatUnit)return;
  if(!this.combatUnit.alive){this.combatUnit.shapes=[];return;}
  const old=this.combatUnit.shapes,shapes=[];
  for(const p of this.parts){
   const bone=this.bones[p.bone];if(!bone)continue;
   const center=bone.localToWorld(p.center.clone()),prev=old.find(s=>s.part===p.part&&s.bone===p.bone)?.center||center;
   shapes.push({part:p.part,bone:p.bone,center,half:p.half,rotation:bone.getWorldQuaternion(new THREE.Quaternion()),previousCenter:prev});
  }
  this.combatUnit.shapes=shapes;
 }
 // Landing burn. The failing boots get independent plumes in poseHaywire.
 bootJets(dt,pw,dir,{ground=false}={}){
  const J=this.config.rocketBoots.jet;
  for(const f of ['footL','footR']){
   if(pw<=.02||!this.bones[f])continue;
   const p=this.bones[f].getWorldPosition(new THREE.Vector3());
   for(let i=0;i<3;i++){const along=p.clone().addScaledVector(dir,i*J.length*.18*pw);this.fx.kit.kit.glow(along,{size:J.size*pw*(1-i*.22),life:.08,color:i===0?TITAN_HOT:i===1?TITAN_GOLD:TITAN_RED,peak:.9});}
   if(Math.random()<dt*28*pw)this.fx.kit.puff(p.clone().addScaledVector(dir,J.length*.3),2.6*pw+.8,.9,ground?1.5:-3);
   if(Math.random()<dt*40*pw)this.fx.kit.kit.spark(p.clone().addScaledVector(dir,1.2),5,16*pw,0,{life:.4,gravity:10});
  }
 }
 // A jammed valve makes the Titan fight its own boots.
 beginHaywire(){
  const h=this.haywire=new HaywireFlight(this);
  h.pose=['head','upper_armL','upper_armR','forearmL','forearmR','thighL','thighR','shinL','shinR']
   .map(name=>({bone:this.bones[name],rest:this.bones[name].quaternion.clone()}));
  h.popAt=.67;h.shedAt=0;
  this.play('Sentinel',{restart:true,fade:.24});
  this.ring=null;this.fx.setRing(null);this.fx.setThruster(null);
  sfx.play('titanFist',{at:this.root.position});
  const p=this.root.position;
  if(p.y-this.groundAt(p.x,p.z)<2)this.fx.kit.explosion(p,6,{scorch:false});
 }
 updateHaywire(dt){
  const h=this.haywire,hit=h.advance(this,dt);
  if(hit&&this.options.physics?.addWreck)this.wreck=new TitanWreck(this,h,hit);
  // The mixer skips constant tracks. Remove the last additive pose first.
  for(const {bone,rest} of h.pose)bone.quaternion.copy(rest);
  this.deathTime+=dt;
  if(!hit)return;
  const p=new THREE.Vector3().copy(hit.point),ground=hit.kind==='ground';
  const speed=h.vel.length(),radius=11+4*speed/this.config.rocketBoots.haywire.maxSpeed;
  this.mode='dead';this.haywire=null;this.fx.clearBoots();
  // Blow the armour apart at contact rather than snapping an upright wreck
  // to street level on a rooftop or façade hit.
  this.root.visible=false;this.root.position.copy(p);
  this.fx.kit.explosion(p,radius,{ground,scorch:ground});
  this.fx.kit.explosion(h.center,6,{ground:false});
  this.fx.kit.kit.glow(p,{size:radius*2,life:.24,grow:1.9,color:TITAN_HOT,peak:1});
  for(let i=0;i<8;i++){
   const a=i*Math.PI/4;
   const dust=p.clone().add(new THREE.Vector3(Math.cos(a)*7,1,Math.sin(a)*7));
   this.fx.smoke(dust,new THREE.Vector3(Math.cos(a)*16,10,Math.sin(a)*16),14,1.65,1.25);
   this.fx.smoke(p,new THREE.Vector3(Math.cos(a)*22,8+i*5,Math.sin(a)*22),18,1.25,1.72);
  }
  sfx.play('titanLand',{at:p});
  this.impact(p,12,ground?null:hit);
  this.options.onDeath?.(p.clone().setY(p.y+2),{large:true});
  this.options.onEvent?.('TITAN-06 defeated.');
 }
 // Layer frantic counter-swings over the mixer pose before reading the actual
 // boot positions. A firing leg straightens while the loose one kicks out.
 poseHaywire(dt){
  const h=this.haywire,t=h.t,flail=Math.min(1,t*3)*(.55+.45*Math.min(1,h.ang.length()/3));
  const b=this.bones;
  for(const {bone,rest} of h.pose)rest.copy(bone.quaternion);
  for(const [i,side] of ['L','R'].entries()){
   const {sign,power}=h.boots[i],phase=t*8+sign*1.4;
   b['upper_arm'+side].rotateX(flail*1.37*Math.sin(phase));
   b['upper_arm'+side].rotateZ(sign*flail*(.55+.38*Math.cos(phase*1.6)));
   b['forearm'+side].rotateX(flail*.62*Math.sin(phase-.8));
   const loose=flail*Math.max(0,1-power);
   b['thigh'+side].rotateX(loose*.68*Math.sin(phase));
   b['shin'+side].rotateX(loose*.78);
  }
  b.head.rotateY(.48*flail*Math.sin(t*11));
  this.root.updateMatrixWorld(true);
  this.fx.clearBoots();
  for(let i=0;i<2;i++){
   const boot=h.boots[i],dir=boot.axis.clone().applyQuaternion(this.root.quaternion).negate();
   const p=(i?b.footR:b.footL).getWorldPosition(new THREE.Vector3()).addScaledVector(dir,1.4);
   this.fx.bootPlume(i,p,dir,boot.power,t>=h.shedAt);
  }
  // Emit on a clock so a faster frame rate doesn't fill the particle pool.
  if(t>=h.shedAt){
   h.shedAt=t+.045;
   this.fx.smoke(h.center,h.vel.clone().multiplyScalar(.23),5,1.15,.3);
   this.fx.kit.kit.spark(h.center,5,12,1,{life:.46});
  }
  if(t>=h.popAt){
   const p=(h.lead?b.upper_armL:b.upper_armR).getWorldPosition(new THREE.Vector3());
   this.fx.kit.explosion(p,3.5,{ground:false});
   if(t<this.config.rocketBoots.haywire.seconds)sfx.play('titanFist',{at:p,volume:.52});
   h.popAt+=.88+.28*Math.sin(h.phase+t*4);
  }
 }
 // Drops to one knee, then falls forward onto its face showering sparks; stays as a wreck until reset.
 updateDeath(dt){
  if(this.mode==='dead'){
   if(this.wreck&&!this.wreck.update(dt)){this.wreck.clear();this.wreck=null;}
   this.fx.setThruster(null);return;
  }
  if(this.haywire)return this.updateHaywire(dt);
  this.deathTime+=dt;const D=this.config.deathSeconds,K=this.config.deathKneel,u=Math.min(1,this.deathTime/D);
  if(this.clip==='KneelFire'&&this.clipTime()>=2)this.current.timeScale=0;
  const fall=Math.max(0,(this.deathTime-K)/(D-K));this.root.rotation.x=fall*fall*1.32;
  if(Math.random()<dt*10){const p=this.aimPoint().add(new THREE.Vector3((Math.random()-.5)*8,(Math.random()-.5)*6,(Math.random()-.5)*8));this.fx.kit.explosion(p,2.4,{ground:false});}
  if(u>=1){
   const forward=new THREE.Vector3(Math.sin(this.deathYaw),0,Math.cos(this.deathYaw)),p=this.root.position.clone().addScaledVector(forward,10);
   this.fx.kit.explosion(p,11,{scorch:true});this.impact(p,10,null);this.options.onDeath?.(p.clone().setY(p.y+2),{large:true});
   this.mode='dead';this.fx.setRing(null);this.options.onEvent?.('TITAN-06 defeated.');
  }
 }
 // Combat Testing / QA hook: the next attack the brain chooses.
 force(name){this.forced=name;if(this.state.name==='idle'||this.state.name==='opening')this.state.t=this.state.duration;}
 diagnostics(){
  return{spawned:this.spawned,mode:this.mode,state:this.state.name,attack:this.attack,clip:this.clip,clipTime:+this.clipTime().toFixed(3),
   health:Math.round(this.combatUnit?.health??0),maxHealth:this.combatUnit?.maxHealth??this.config.health,overdrive:this.overdrive,kneeling:this.kneeling,crowd:+this.crowd.toFixed(2),
   fist:{state:this.fist.state,damage:Math.round(this.fist.damage),time:+this.fist.time.toFixed(1),hits:this.fist.hits,smashes:this.fist.smashes},rounds:this.rounds.length,ring:this.ring?+this.ring.radius.toFixed(1):null,
   position:this.root.position.toArray().map(v=>+v.toFixed(2)),yaw:+this.root.rotation.y.toFixed(3),stats:JSON.parse(JSON.stringify(this.stats))};
 }
}
