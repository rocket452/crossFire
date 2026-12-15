import {sfx} from './sfx.js?v=r359x';
// Digital Vampire Flyer (stages 1-5): free, momentum-based bat flight supports a blood-fueled ground and aerial offense.
// Feeding and claw hits replenish blood. Every balance value lives in VAMPIRE.
import * as T from './vendor/three.module.js';
import {ManualHeroControls} from './manual-hero-controls.js?v=r359x';
import {startFear,canFear,fearDirection} from './enemy-fear.js?v=r359x';
import {VampireCloak} from './vampire-cloak.js?v=r359x';
import {HumanoidCharacter,cloneSkinned} from './humanoid-character.js?v=overall-performance-238';
import {createVampireVisuals} from './vampire-visuals.js?v=r359x';

const F_BOOST=30;
export const VAMPIRE={
 fuel:{max:100,start:100,cruiseDrain:0,boostDrain:0,takeoffCost:0,groundRegen:0,debugRefill:true},
 flight:{throttleSpeed:29,strafeSpeed:16,strafeAccel:7,climbSpeed:13,energy:9,cruiseSpeed:22,boostSpeed:34,minSpeed:14,accel:18,turnRate:1.7,boostTurnRate:1.1,maxClimb:.75,ceiling:120,groundClearance:1.4},
 glide:{speed:15,sinkPitch:-.28,turnRate:1.2},
 dive:{cost:10,speed:46,turnRate:.6,minDownPitch:-.35,damage:140,radius:7,pullUpTime:.6,pullUpSpeed:20,
  missFuelPenalty:10,missStagger:.9,diveGivesFuel:true,diveFuelGain:22,cooldown:.8},
 harpoon:{cost:32,minCharge:.42,maxCharge:1.1,maxHold:2.4,cooldown:.55,speed:92,life:1.5,radius:1.05,baseDamage:55,speedBonus:105,diveBonus:145,alignmentBonus:35,hitRefund:8,markTime:7,markLeak:1.8},
 transform:{bob:.1,bats:34,batSize:1,batLife:1.3,batYaw:0,particles:36,life:.7,speed:9,spread:1.6,ringRadius:4,batScale:3.2,batHeight:1.1,bankScale:2.2,maxBank:.8},
 flightAnimation:{cruiseRate:.9,speedRate:.5,climbRate:.55,boostRate:.35,mistRate:1.8,glideHold:.28,diveHold:.08,holdSharpness:10,poseSharpness:7,bobLift:.14,bankSway:.08,flareMax:.35,wingFlex:.12,wingFlexRate:1.4,pitchAnticipation:.16,rollAnticipation:.1},
 // Cloak: a tiny Verlet cloth (cols x rows particles, one draw call), simulated only while the humanoid form is visible.
 cloak:{enabled:true,cols:7,rows:8,length:1.55,flare:1.6,hemSharpness:7,drape:.22,shoulderScale:1.15,backOffset:.16,color:0x16060b,hemColor:0xc01030,
  rate:60,maxSteps:3,iterations:3,shear:.35,gravity:14,damping:.985,flutter:6,bodyRadius:.36,bodyBottom:.35,bodyTop:1.85},
 ground:{walkSpeed:21,sprintScale:1.8,runAnimRate:1.6,sprintAnimRate:2.2,jumpSpeed:10,gravity:24,takeoffLift:14,takeoffSpeed:18,landRange:60,quickEscapeLaunch:false},
 defense:{groundDamageTaken:1.35,batDamageTaken:.7,takeoffWindow:.3,takeoffMultiplier:1.6,latchBreakKnockback:18},
 pounce:{cooldown:1.2,range:45,arcHeight:4.5,time:.5,invulnTime:.18,landStagger:.45,landRadius:4,chainWindow:1.2,cost:4,adjacentDistance:2.2,coneCos:.62,isolationRadius:9,tagPriority:.22,woundPriority:.16,isolationPriority:.12,aimScoreScale:8,distanceScoreScale:.012,woundedThreshold:.8,zeroVectorThreshold:.001,fallbackX:0,fallbackZ:-1,arcCoefficient:4},
 snowball:{cooldownRefund:1.2,comboExtension:1.1,exposureExtension:2.5,taggedKillPickups:2},
 feel:{finisherHitStop:.085,landingImpactRadius:3.8,landingShakeScale:.35,cameraLean:.055,cameraLeanSharpness:7,cameraLeanRate:60},
 hitStagger:.35,
 // Perch: standing still on a roof at least minHeight above the terrain (requireRoof false: any high ground counts).
 perch:{requireRoof:true,minHeight:6,settle:.4,trickleRegen:3},
 vision:{nearDeath:.25,pulseHz:3},
 // Perch rewards: the first attack after settling on a perch (patient first strike) hits harder, and a tag shot from a
 // perch leaves the target exposed (it takes extra damage from every Vampire attack) for a while.
 firstStrike:{mult:2},
 exposure:{mult:1.25,time:8,fromPerchOnly:true},
 // Ground claw combo: three quick swings, the last a heavy finisher.
 claw:{damage:26,range:3.8,arc:.2,swingTime:.32,hitDelay:.1,window:.8,finisherMult:2.2,finisherRecovery:.6,stun:.4,fuelOnHit:6,
  // Three-hit combo: each swing steps toward the target; the third is a wider, longer-reaching heavy strike that drains a burst of blood.
  step:[1.4,1.6,2.6],stepSpeed:14,stopDistance:1.8,finisherRange:4.8,finisherArc:-.25,finisherSwingTime:.5,finisherHitDelay:.2,finisherFuel:14,finisherBloodDrops:22,slashRoll:[-1.05,1.05,0]},
 // Drain bite: hold on the ground, rooted; drains the nearest robot in front into blood fuel.
 // Bite while flying: a fast lunge forward. Hitting a robot transforms him and latches on to drain it; hitting the ground only transforms him.
 groundDash:{speed:80,duration:.3,cooldown:1.5,stepLen:1.5},
 lunge:{cost:8,speed:142.5,bossDrain:1.5,bossBiteMult:2.2,bossTick:.2,bossBackflip:.6,turnRate:.45,duration:.8,cooldown:1.5,contact:2.2,latchMin:.8,landOnBuildings:true},
 bite:{groundDrain:false,stun:.6,range:4.2,dps:34,fuelPerSec:36,maxTime:3.5,tick:.25,latchClawInterval:.48,latchClawScale:.55,interruptOnHit:false},
 // Tag shot (air or ground, costs no fuel so it works while gliding): tagged robots leak blood pickups.
 tag:{requireLineOfSight:false,lockOn:{enabled:true,extraTolerance:6},fear:{enabled:true,speedScale:1.5,duration:15,cooldown:8,debugLine:16},range:160,aimTolerance:2.5,damage:4,duration:8,leakInterval:1.4,pickupFuel:7,pickupLife:12,pickupRadius:3,cooldown:.9},
 siphon:{range:55,fuelPerSec:2.5,additionalTargetScale:.55,requireLineOfSight:true},
 // Mist step: a short evasive dash that preserves the current form. A perfectly timed dodge refunds cooldown and fuel.
 mist:{cost:5,cooldown:4.5,distance:12,time:.16,invulnTime:.08,perfectWindow:.12,refundFraction:.7,refundFuel:10,exitSpeed:24},
 // Blood bomb ultimate (hold R in air): cost scales with charge when scaleCostWithCharge; chargeSlowsTurn is off by default.
 bomb:{scaleCostWithCharge:true,flatCost:50,minCost:25,maxCost:70,chargeTime:1.8,minRadius:7,maxRadius:20,minDamage:160,maxDamage:420,speed:75,maxRange:220,chargeSlowsTurn:false,chargeTurnScale:.5}
};

// Predator-vision outline colour for a health fraction: green → yellow → red, pulsing near death.
const healthy=new T.Color('#3dff6e'),hurt=new T.Color('#ffd21a'),dying=new T.Color('#ff1a2e'),flash=new T.Color('#ffffff');
export function predatorColor(f,time=0){
 f=T.MathUtils.clamp(f,0,1);const c=f>.5?hurt.clone().lerp(healthy,(f-.5)*2):dying.clone().lerp(hurt,f*2);
 if(f<=VAMPIRE.vision.nearDeath)c.lerp(flash,.45*(.5+.5*Math.sin(time*Math.PI*2*VAMPIRE.vision.pulseHz)));
 return c;
}

const UP=new T.Vector3(0,1,0);
function placeholder(){
 const g=new T.Group(),skin=new T.MeshStandardMaterial({color:0x2a1730,roughness:.6}),red=new T.MeshStandardMaterial({color:0xc0102a,emissive:0x600010});
 const body=new T.Mesh(new T.CapsuleGeometry(.38,1.1,4,10),skin);body.position.y=1.05;g.add(body);
 const head=new T.Mesh(new T.SphereGeometry(.28,12,10),skin);head.position.y=1.95;g.add(head);
 for(const s of [-1,1]){const eye=new T.Mesh(new T.SphereGeometry(.05,6,6),red);eye.position.set(s*.1,1.98,.24);g.add(eye);}
 const wingGeo=new T.BufferGeometry().setAttribute('position',new T.Float32BufferAttribute([0,0,0, 1.7,.35,-.2, 1.4,-.55,-.25, 0,0,0, 1.4,-.55,-.25, .5,-.8,-.15],3));wingGeo.computeVertexNormals();
 const wingMat=new T.MeshStandardMaterial({color:0x3b0a1a,side:T.DoubleSide,emissive:0x2a0008});
 const wings=[-1,1].map(s=>{const w=new T.Mesh(wingGeo,wingMat);w.position.set(s*.25,1.55,-.15);w.scale.x=s;g.add(w);return w;});
 return {group:g,wings,body};
}

// Small flat bat silhouette (wings along X, head along +Z) for the digital transformation swarm.
function miniBatGeometry(){
 const sh=new T.Shape();sh.moveTo(0,.5);sh.lineTo(.12,.3);sh.lineTo(.2,.38);sh.lineTo(.3,.2);sh.lineTo(.95,.34);sh.lineTo(.8,.1);sh.lineTo(.62,.06);sh.lineTo(.48,-.14);sh.lineTo(.3,-.02);sh.lineTo(.14,-.3);sh.lineTo(0,-.16);
 sh.lineTo(-.14,-.3);sh.lineTo(-.3,-.02);sh.lineTo(-.48,-.14);sh.lineTo(-.62,.06);sh.lineTo(-.8,.1);sh.lineTo(-.95,.34);sh.lineTo(-.3,.2);sh.lineTo(-.2,.38);sh.lineTo(-.12,.3);sh.closePath();
 const g=new T.ShapeGeometry(sh);g.rotateX(Math.PI/2);return g;
}
export class VampireFlyer {
 constructor(scene,options={}){
  Object.assign(this,options);
  this.scene=scene;this.root=new T.Group();this.root.name='VampireFlyer';
  // options.model: the user-supplied vampire mesh skinned onto the humanoid rig (private build); else a primitive placeholder.
  if(options.model){
   this.visual=new T.Group();this.character=new HumanoidCharacter(options.model,{height:2.3});this.visual.add(this.character.root);this.wings=[];
   this.visual.updateMatrixWorld(true);
  }else{const art=placeholder();this.visual=art.group;this.wings=art.wings;this.character={root:art.group,clips:new Map()};}
  this.root.add(this.visual);scene.add(this.root);
  this.visualFx=createVampireVisuals(this.root);
  // Bat form: the user-supplied static bat mesh (flat, wings along X, head along +Y) laid flat so +Z is forward.
  this.bat=null;
  if(options.batModel){
   const inner=cloneSkinned(options.batModel.scene);this.batWingBones=[];inner.traverse(o=>{if(o.isMesh)o.frustumCulled=false;if(o.isBone&&/(?:wing|membrane)/i.test(o.name))this.batWingBones.push({bone:o,base:o.quaternion.clone(),side:/right/i.test(o.name)||/(?:[_.]r|R)$/.test(o.name)?-1:1});});const flyClip=options.batModel.animations?.[0];if(flyClip){this.batMixer=new T.AnimationMixer(inner);this.batAction=this.batMixer.clipAction(flyClip);this.batAction.play();}inner.rotation.x=Math.PI/2;inner.scale.setScalar(VAMPIRE.transform.batScale);
   const flip=new T.Group();flip.rotation.y=VAMPIRE.transform.batYaw;flip.add(inner);this.bat=new T.Group();this.bat.add(flip);this.bat.position.y=VAMPIRE.transform.batHeight;this.bat.visible=false;this.root.add(this.bat);
  }
  this.velocity=new T.Vector3();this.heading=new T.Vector3(0,0,-1);
  this.makeEffects(scene);
  this.cloak=VAMPIRE.cloak.enabled&&options.model&&this.character.nodes?.B_L_UpperArm?new VampireCloak(scene,this.character,VAMPIRE.cloak):null;
  this.motion={applyKnockback:(away,opts)=>this.applyKnockback(away,opts)};
  this.reset();this.setEnabled(false);
 }
 makeEffects(scene){
  const add=(m)=>{m.visible=false;scene.add(m);return m;};
  const glow=(c,o=.5)=>new T.MeshBasicMaterial({color:c,transparent:true,opacity:o,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false});
  this.fx={
   charge:add(new T.Mesh(new T.SphereGeometry(1,16,12),glow(0xff1a3a,.4))),
   harpoonChargeGroup:(()=>{const g=new T.Group(),core=new T.Mesh(new T.SphereGeometry(.26,10,8),glow(0xff1a3a,.7)),shaft=new T.Mesh(new T.CylinderGeometry(.04,.11,1.35,8),new T.MeshBasicMaterial({color:0xff2448,toneMapped:false})),tip=new T.Mesh(new T.ConeGeometry(.14,.75,8),new T.MeshBasicMaterial({color:0x0a0408,toneMapped:false})),ring=new T.Mesh(new T.TorusGeometry(.42,.03,6,24),glow(0xff4060,.9));shaft.rotation.x=Math.PI/2;tip.rotation.x=Math.PI/2;tip.position.z=.95;g.add(core,shaft,tip,ring);g.userData.ring=ring;return add(g);})(),
   reticle:add(new T.Mesh(new T.RingGeometry(.9,1,40),new T.MeshBasicMaterial({color:0xff2448,transparent:true,opacity:.85,side:T.DoubleSide,depthTest:false,toneMapped:false}))),
   tracer:add(new T.Line(new T.BufferGeometry().setFromPoints([new T.Vector3(),new T.Vector3(0,0,1)]),new T.LineBasicMaterial({color:0xff4060,toneMapped:false}))),
   bombGeo:new T.SphereGeometry(.6,12,10),bombMat:glow(0xff1a3a,.9),boomMat:glow(0xff2a48,.55),
   cube:new T.BoxGeometry(1,1,1),miniBat:miniBatGeometry(),digital:[0xff1a2e,0x07040a,0xff5a3c,0x15060c].map(c=>new T.MeshBasicMaterial({color:c,transparent:true,opacity:1,toneMapped:false,side:T.DoubleSide})),
   tagGeo:new T.OctahedronGeometry(.45),tagMat:glow(0xff3050,.9),fearMat:glow(0xffd21a,.95),fleeLine:add(new T.Line(new T.BufferGeometry().setFromPoints([new T.Vector3(),new T.Vector3(0,0,1)]),new T.LineBasicMaterial({color:0xffd21a,toneMapped:false,depthTest:false}))),orbGeo:new T.SphereGeometry(.35,10,8),orbMat:glow(0xff4a64,.95)
  };
  this.fx.reticle.rotation.x=-Math.PI/2;this.fx.reticle.renderOrder=20;
  this.tracerLife=0;this.aliveState=new Map();this.shards=[];this.upAxis=new T.Vector3(0,1,0);this.fwdAxis=new T.Vector3(0,0,1);this.trailT=0;this.batT=0;this.visDir=null;this.visQ=new T.Quaternion();this.bombs=[];this.harpoons=[];this.booms=[];this.pickups=[];this.tags=new Map();this.tagMarkers=new Map();this.siphonTethers=new Map();
 }
 reset(){
  this.form='ground';this.fuel=VAMPIRE.fuel.start;this.speed=0;this.diving=false;this.pullUp=0;this.stagger=0;this.diveCooldown=0;
  this.velocity.set(0,0,0);this.lastEvent='';this.perched=false;this.stillTime=0;this.visionToggle=false;
  Object.assign(this,{dead:false,biting:false,biteTime:0,biteTarget:null,biteTick:0,swingLock:0,clawDash:0,pendingHit:-1,pendingIdx:0,comboIdx:0,comboTimer:0,pounce:null,pounceCooldown:0,chainTimer:0,chainCount:0,hitStop:0,takeoffVulnerability:0,harpoonCooldown:0,harpoonCharge:0,harpoonHoldTime:0,harpoonRelease:0,latchClawTick:0,latchAge:0,
   tagCooldown:0,fearCooldown:0,fearUnit:null,backflip:null,mistCooldown:0,lunge:null,latched:null,lungeCooldown:0,mist:null,invuln:false,bombCharge:0,bombLocked:false,firstStrikeReady:false,swinging:0,stats:{bursts:0,claw:0,bite:0,tag:0,mist:0,perfect:0,bomb:0}});
  this.clearEffects?.();
 }
 clearEffects(){
  for(const b of this.shards.splice(0))this.scene.remove(b.mesh);
  for(const b of this.bombs.splice(0))this.scene.remove(b.mesh);
  for(const b of this.harpoons.splice(0))this.removeHarpoon(b);
  for(const b of this.booms.splice(0))this.scene.remove(b.mesh);
  for(const p of this.pickups.splice(0))this.scene.remove(p.mesh);
  for(const m of this.tagMarkers.values())this.scene.remove(m);
  for(const l of this.siphonTethers.values()){this.scene.remove(l);l.geometry.dispose();l.material.dispose();}
  this.tags.clear();this.tagMarkers.clear();this.siphonTethers.clear();
  this.fx.charge.visible=this.fx.harpoonChargeGroup.visible=this.fx.reticle.visible=this.fx.tracer.visible=false;
 }
 hideHarpoonCharge(){if(this.fx?.charge)this.fx.charge.visible=false;if(this.fx?.harpoonChargeGroup)this.fx.harpoonChargeGroup.visible=false;}
 removeHarpoon(s){this.scene.remove(s.mesh,s.trail);s.mesh.traverse?.(o=>{if(o.isMesh){o.geometry?.dispose?.();o.material?.dispose?.();}});s.trail.geometry.dispose();s.trail.material.dispose();}
 setEnabled(value){this.enabled=value;this.root.visible=value;if(!value){this.player?.exit();this.reset();}}
 receiveEyeHit(point,power,{ragdoll=false,knockback=false}={}){
  if(this.dead)return;
  if(this.latched&&(ragdoll||knockback))this.player?.unlatch(true);
  if(this.invuln){// mist step: the hit is dodged; a tight dodge refunds the cooldown and some fuel
   const M=VAMPIRE.mist;if(this.mist&&this.mist.age<=M.perfectWindow&&!this.mist.perfect){
    this.mist.perfect=true;this.mistCooldown*=1-M.refundFraction;this.fuel=Math.min(VAMPIRE.fuel.max,this.fuel+M.refundFuel);this.stats.perfect++;this.lastEvent='perfect mist: refund';}
   return;}
  const incoming=power*this.damageTakenMultiplier();
  if(this.onLiberationHit?.(incoming)===false)return;
  if(this.active){
   // Draining cannot be interrupted (bite.interruptOnHit false): he still takes the hit but keeps feeding, unstaggered.
   if(this.biting&&VAMPIRE.bite.interruptOnHit){this.biting=false;this.lastEvent='bite interrupted';}
  }
 }
 // Strong knockback/ragdoll attacks opt into this path; ordinary damage and stagger leave feeding intact.
 receiveRagdollHit(point,power,velocity=null){
  this.receiveEyeHit(point,power,{ragdoll:true});
  if(!this.dead&&!this.invuln&&velocity){this.form='falling';this.speed=0;this.velocity.set(velocity.x||0,Math.max(velocity.y||0,4),velocity.z||0);}
 }
 applyKnockback(away){
  if(this.dead||this.invuln||!away)return false;
  const mag=Math.hypot(away.x||0,away.y||0,away.z||0);
  if(mag<VAMPIRE.defense.latchBreakKnockback)return false;
  if(this.latched)this.player?.unlatch(true);
  this.biting=false;this.lunge=null;this.gdash=null;this.diving=false;this.harpoonCharge=0;this.harpoonHoldTime=0;
  if(this.player)this.player.harpoonWasHeld=false;
  this.hideHarpoonCharge();
  this.form='falling';this.speed=0;this.velocity.set(away.x||0,Math.max(away.y||0,4),away.z||0);this.root.position.y+=.05;
  this.lastEvent='knockback broke the latch';
  return true;
 }
 knockdown(velocity,options={}){
  if(this.dead||!this.enabled||this.invuln)return false;
  if(this.latched)this.player?.unlatch(true);
  this.biting=false;this.biteTime=0;this.biteTick=0;this.latchClawTick=0;this.lunge=null;this.gdash=null;this.diving=false;this.mist=null;this.invuln=false;
  this.harpoonCharge=0;this.harpoonHoldTime=0;this.harpoonRelease=0;
  if(this.player)this.player.harpoonWasHeld=false;
  this.hideHarpoonCharge();
  this.form='falling';this.speed=0;this.stagger=Math.max(this.stagger,VAMPIRE.hitStagger);
  if(velocity)this.velocity.set(velocity.x||0,Math.max(velocity.y||0,6),velocity.z||0);else this.velocity.set(0,6,0);
  this.root.position.y+=.05;this.lastEvent='knockback broke the latch';
  return true;
 }
 onDeath(){
  if(this.dead)return;this.player?.clear();if(this.latched)this.player?.unlatch(true);this.dead=true;this.biting=false;this.invuln=false;this.mist=null;this.lunge=null;this.gdash=null;this.diving=false;this.harpoonCharge=0;this.harpoonHoldTime=0;this.harpoonRelease=0;this.form='falling';this.speed=0;this.velocity.set(0,0,0);this.clearEffects();this.lastEvent='Vampire down';
 }
 get predatorVision(){return this.perched||this.visionToggle;}
 damageTakenMultiplier(){const D=VAMPIRE.defense,mode=this.latched?.entity?.isBoss?D.batDamageTaken:this.form==='air'?D.batDamageTaken:this.form==='ground'?D.groundDamageTaken:1;return mode*(this.takeoffVulnerability>0?D.takeoffMultiplier:1);}
 get gliding(){return this.form==='air'&&this.fuel<=0;}
 spendFuel(n){this.fuel=T.MathUtils.clamp(this.fuel-n,0,VAMPIRE.fuel.max);}
 // Damage robots near point; returns number of units hit.
 blast(point,radius,power,kind='vampire-dive'){
  let hits=0;
  for(const unit of this.getUnits?.()||[]){
   if(!unit.alive||unit.kind!=='robot'||unit.hidden)continue;
   let nearest=null,best=Infinity;
   for(const shape of unit.shapes||[]){const c=shape.center,reach=Math.max(shape.half?.x||0,shape.half?.y||0,shape.half?.z||0),d=c.distanceTo?c.distanceTo(point)-reach*.6:Infinity;if(d<best){best=d;nearest=c;}}
   if(!nearest||best>radius)continue;
   hits++;const p=new T.Vector3().copy(nearest);
   this.onHit?.({kind:'unit',unit,part:unit.shapes[0]?.part,point:p},p,power*this.damageMult(unit),kind);
  }
  return hits;
 }
 // Damage multiplier for a target: patient first strike (consumed by the caller) and exposure.
 damageMult(unit){const e=this.tags.get(unit);return e?.exposed?VAMPIRE.exposure.mult:1;}
 robots(){return(this.getUnits?.()||[]).filter(u=>u.alive&&u.kind==='robot'&&!u.hidden&&u.shapes?.length);}
 // Closest point of a unit's collision shapes to `ref`, with its approximate surface distance.
 nearestShape(unit,ref){
  let best=Infinity,point=null;
  for(const sh of unit.shapes||[]){const c=sh.center;if(!c)continue;const reach=Math.max(sh.half?.x||0,sh.half?.y||0,sh.half?.z||0),d=Math.hypot(c.x-ref.x,c.y-ref.y,c.z-ref.z)-reach*.6;if(d<best){best=d;point=c;}}
  return point?{point:new T.Vector3(point.x,point.y,point.z),dist:best}:null;
 }
 strike(unit,power,kind,point,{firstStrike=true,stun=true}={}){
  let mult=this.damageMult(unit);
  if(firstStrike&&this.firstStrikeReady){mult*=VAMPIRE.firstStrike.mult;this.firstStrikeReady=false;this.lastEvent='patient first strike x'+VAMPIRE.firstStrike.mult;}
  if(stun&&kind==='vampire-bite'&&VAMPIRE.bite.stun>0)unit.entity?.stun?.(VAMPIRE.bite.stun); // draining stuns the victim
  if(stun&&kind==='vampire-claw'&&VAMPIRE.claw.stun>0)unit.entity?.stun?.(VAMPIRE.claw.stun); // every claw strike briefly interrupts the target
  this.onHit?.({kind:'unit',unit,part:unit.shapes[0]?.part,point},point,power*mult,kind);
 }
 spawnPickup(at){
  const mesh=new T.Mesh(this.fx.orbGeo,this.fx.orbMat);mesh.position.copy(at);this.scene.add(mesh);
  this.pickups.push({mesh,life:VAMPIRE.tag.pickupLife,base:at.y});
 }
 // Red-and-black digital burst: voxel shards fly out, a scan ring flashes, then the form swaps.
 burst(at){
  const F=VAMPIRE.transform,mats=this.fx.digital;
  for(let i=0;i<F.particles;i++){
   const mesh=new T.Mesh(this.fx.cube,mats[i%mats.length]);const s=.12+Math.random()*.3;mesh.scale.set(s,s*(Math.random()<.3?4:1),s);
   mesh.position.copy(at).add(new T.Vector3((Math.random()-.5)*F.spread,(Math.random()-.5)*F.spread,(Math.random()-.5)*F.spread));
   const v=new T.Vector3(Math.random()-.5,Math.random()-.3,Math.random()-.5).normalize().multiplyScalar(F.speed*(.4+Math.random()*.8));
   this.scene.add(mesh);this.shards.push({mesh,v,age:0,life:F.life*(.6+Math.random()*.6),spin:new T.Vector3(Math.random()*8,Math.random()*8,Math.random()*8)});
  }
  for(let i=0;i<F.bats;i++){
   const mesh=new T.Mesh(this.fx.miniBat,mats[i%2?0:2]);const s=F.batSize*(.6+Math.random()*.8);mesh.scale.setScalar(s);
   const ang=Math.random()*Math.PI*2,up=Math.random()*.9+.1;
   mesh.position.copy(at).add(new T.Vector3(Math.cos(ang)*.4,(Math.random()-.5)*.8,Math.sin(ang)*.4));
   const v=new T.Vector3(Math.cos(ang),up*.8,Math.sin(ang)).normalize().multiplyScalar(5+Math.random()*7);
   this.scene.add(mesh);this.shards.push({mesh,bat:true,base:s,v,age:0,life:F.batLife*(.7+Math.random()*.6),phase:Math.random()*6.28,swirl:(Math.random()<.5?-1:1)*(1.5+Math.random()*2),spin:new T.Vector3()});
  }
  const ring=new T.Mesh(new T.RingGeometry(.85,1,32),this.fx.digital[0].clone());ring.material.side=T.DoubleSide;ring.position.copy(at);ring.rotation.x=-Math.PI/2;this.scene.add(ring);
  this.shards.push({mesh:ring,ring:true,age:0,life:.5,v:new T.Vector3(),spin:new T.Vector3()});
  this.lastBurst=performance.now();this.stats.bursts++;
 }
 // Crescent claw slash: a glowing arc swept in front of the chest; swings 1-2 cut diagonally either way, the finisher is a big overhead chop.
 slashFx(idx,yaw,at){
  const fin=idx===2,F=VAMPIRE.claw,len=fin?2.5:1.9,geo=new T.RingGeometry(.78,1,28,1,Math.PI-len/2,len);
  for(const [r,col,w] of [[fin?4.6:3.4,fin?0xff1a2e:0xff4a5c,1],[fin?4.0:3,0xffe6e6,.55]]){
   const mat=new T.MeshBasicMaterial({color:col,transparent:true,opacity:.95,side:T.DoubleSide,toneMapped:false,depthWrite:false}),mesh=new T.Mesh(geo,mat);
   const face=new T.Vector3(Math.sin(yaw),0,Math.cos(yaw)),q0=new T.Quaternion().setFromAxisAngle(new T.Vector3(0,1,0),yaw+Math.PI/2).premultiply(new T.Quaternion().setFromAxisAngle(face,F.slashRoll[idx]));
   mesh.position.copy(at).addScaledVector(face,-.6);mesh.position.y+=.1;mesh.quaternion.copy(q0);mesh.scale.setScalar(r*.7);mesh.renderOrder=15;this.scene.add(mesh);
   this.shards.push({mesh,slash:true,q0,base:r,dir:idx===1?-1:1,width:w,age:0,life:fin?.38:.26,v:new T.Vector3(),spin:new T.Vector3(),sharedGeo:true});
  }
  // Claw rake (Wolf-style): parallel tapered red streaks, one per claw, swept slightly ahead of the crescent with a short stagger.
  const claws=fin?4:3,face=new T.Vector3(Math.sin(yaw),0,Math.cos(yaw)),q0=new T.Quaternion().setFromAxisAngle(new T.Vector3(0,1,0),yaw+Math.PI/2).premultiply(new T.Quaternion().setFromAxisAngle(face,F.slashRoll[idx])),nrm=new T.Vector3(0,0,1).applyQuaternion(q0);
  const clawLen=fin?2.1:1.7,cg=new T.RingGeometry(.9,1,28,1,Math.PI-clawLen/2,clawLen);
  for(let i=0;i<claws;i++){
   const off=(i-(claws-1)/2)*(fin?.42:.38),r=fin?5.2:4,tint=i%2?0xff5a6a:0xff1030;
   const mat=new T.MeshBasicMaterial({color:tint,transparent:true,opacity:0,side:T.DoubleSide,toneMapped:false,depthWrite:false}),mesh=new T.Mesh(cg,mat);
   mesh.position.copy(at).addScaledVector(face,-.5).addScaledVector(nrm,off);mesh.position.y+=.1;mesh.quaternion.copy(q0);mesh.scale.set(r*.8,r*.8*(.85+.15*Math.cos(i)),1);mesh.renderOrder=16;mesh.visible=false;this.scene.add(mesh);
   this.shards.push({mesh,slash:true,claw:true,delay:i*.025,q0,base:r,dir:idx===1?-1:1,width:1.15,age:0,life:fin?.42:.3,v:new T.Vector3(),spin:new T.Vector3()});
  }
 }
 bloodSpray(at,n){
  if(!at)return;const mats=this.fx.digital;
  for(let i=0;i<n;i++){
   const mesh=new T.Mesh(this.fx.cube,mats[i%2?0:2]),sz=.06+Math.random()*.14;mesh.scale.set(sz,sz*(1+Math.random()*3),sz);mesh.position.copy(at);mesh.position.y+=.2;
   const v=new T.Vector3((Math.random()-.5)*2,Math.random()*1.4+.3,(Math.random()-.5)*2).normalize().multiplyScalar(4+Math.random()*7);
   this.scene.add(mesh);this.shards.push({mesh,v,age:0,life:.5+Math.random()*.5,spin:new T.Vector3(Math.random()*8,Math.random()*8,Math.random()*8),grav:14});
  }
 }
 // Wing cycle: flap harder to climb or boost, flap slowly when descending, spread and hold in a glide, swept back in a dive/lunge.
 flapBat(dt,on){
  const h=this;if(!on||!h.batMixer||!h.batAction)return;
  const dur=Math.max(.001,h.batAction.getClip().duration),F=VAMPIRE.transform,A=VAMPIRE.flightAnimation;
  const frameDt=T.MathUtils.clamp(dt,0,.05),up=h.heading.y;
  const chargingHarpoon=(h.harpoonCharge||0)>0,releasingHarpoon=(h.harpoonRelease||0)>0;
  const boost=h.speed>F_BOOST,fastDive=!!(h.diving||h.lunge||chargingHarpoon),glide=!!h.gliding||(!fastDive&&!releasingHarpoon&&up<-.48);
  // A bat should keep a readable wing rhythm in normal flight. Airspeed and climb
  // increase the beat frequency; boost adds a sharper, more urgent cadence.
  const speed01=T.MathUtils.clamp((h.speed-VAMPIRE.flight.minSpeed)/
   Math.max(1,VAMPIRE.flight.boostSpeed-VAMPIRE.flight.minSpeed),0,1);
  const climb01=T.MathUtils.clamp(up,0,1);
  const rate=A.cruiseRate+speed01*A.speedRate+climb01*A.climbRate+(boost?A.boostRate:0);
  const hold=fastDive?dur*A.diveHold:glide?dur*A.glideHold:null;
  const targetWeight=fastDive?.92:glide?.96:1;
  h.flapW=T.MathUtils.lerp(h.flapW??1,targetWeight,1-Math.exp(-A.poseSharpness*frameDt));
  h.batAction.setEffectiveWeight(h.flapW);
  if(hold!==null){
   // Ease into a tucked dive or a broad, nearly motionless glide pose instead
   // of abruptly snapping the animation clock to a single frame.
   const cur=((h.batT%dur)+dur)%dur;
   let delta=hold-cur;delta=Math.atan2(Math.sin(delta/dur*Math.PI*2),Math.cos(delta/dur*Math.PI*2))*dur/(Math.PI*2);
   h.batT+=delta*(1-Math.exp(-A.holdSharpness*frameDt));
  }else h.batT+=frameDt*(h.mist?A.mistRate:rate);
  h.batAction.time=((h.batT%dur)+dur)%dur;h.batMixer.update(0);
  const phase=h.batT/dur*Math.PI*2;
  // Add a restrained secondary bend to named wing bones after the authored clip pose.
  // This preserves the asset's animation while making power strokes feel less rigid.
  const flex=releasingHarpoon?A.wingFlex*1.35:hold===null?Math.sin(phase*A.wingFlexRate)*A.wingFlex:chargingHarpoon?-A.wingFlex*.8:fastDive?-A.wingFlex*.65:0;
  for(const entry of h.batWingBones||[]){
   const q=new T.Quaternion().setFromAxisAngle(new T.Vector3(0,0,1),flex*entry.side);
   entry.bone.quaternion.multiply(q);
  }
  const beat=hold===null?Math.sin(phase-.5):0;
  const lift=hold===null?Math.max(0,beat)*A.bobLift*(.55+speed01*.45):0;
  h.bat.position.y=F.batHeight+Math.cos(phase-.5)*F.bob*(hold===null?1:0)+lift;
  // Tiny lateral body sway sells each power stroke without fighting the flight
  // quaternion/bank controller in orient().
  h.bat.position.x=Math.sin(phase)*A.bankSway*(hold===null?1:0);
  h.flareTarget=T.MathUtils.clamp(((h.prevSpeed??h.speed)-h.speed)*.04,0,A.flareMax);h.prevSpeed=h.speed;
  // Emit wing-tip data streaks only during high-energy movement; glides stay clean.
  if((fastDive||boost||h.mist)&&!glide){
   h.trailT-=frameDt;
   if(h.trailT<=0){h.trailT=.035;this.trail();}
  }
 }
 trail(){
  const h=this,at=h.root.position,side=new T.Vector3().crossVectors(new T.Vector3(0,1,0),h.heading).normalize();
  for(const sg of[-1,1]){
   const m=new T.Mesh(h.fx.cube,h.fx.digital[Math.random()<.5?0:1]),sz=.05+Math.random()*.1;m.scale.set(sz,sz,sz*3);
   m.position.copy(at).addScaledVector(side,sg*(1.2+Math.random()*.9)).addScaledVector(h.heading,-.4);m.position.y+=VAMPIRE.transform.batHeight;
   m.quaternion.setFromUnitVectors(h.fwdAxis,h.heading);h.scene.add(m);
   h.shards.push({mesh:m,v:h.heading.clone().multiplyScalar(-4).add(new T.Vector3((Math.random()-.5),(Math.random()-.5),(Math.random()-.5))),age:0,life:.3+Math.random()*.2,spin:new T.Vector3()});
  }
 }
 boom(point,radius){const mesh=new T.Mesh(new T.SphereGeometry(1,16,12),this.fx.boomMat);mesh.position.copy(point);mesh.scale.setScalar(.5);this.scene.add(mesh);this.booms.push({mesh,age:0,radius});}
 robotKilled(unit){
  const tagged=this.tags.get(unit),at=unit.shapes?.[0]?.center;
  if(tagged&&at)for(let i=0;i<VAMPIRE.snowball.taggedKillPickups;i++)this.spawnPickup(new T.Vector3(at.x+(i%2?1:-1)*.6,Math.max(.6,at.y-(unit.shapes[0].half?.y||0)),at.z));
  const S=VAMPIRE.snowball;
  if(this.comboTimer>0||this.chainTimer>0||this.pounce){
   this.pounceCooldown=Math.max(0,this.pounceCooldown-S.cooldownRefund);
   this.comboTimer=Math.max(this.comboTimer,S.comboExtension);
   this.chainTimer=Math.max(this.chainTimer,S.comboExtension);
   for(const [other,e] of this.tags)if(other!==unit&&other.alive&&e.exposed)e.time+=S.exposureExtension;
   this.chainCount++;this.lastEvent='chain kill · pounce refunded';
  }
 }
 updateEffects(dt){
  const F=VAMPIRE,pos=this.root.position;
  for(const unit of this.getUnits?.()||[]){const alive=!!unit.alive,was=this.aliveState.get(unit);if(was===true&&!alive)this.robotKilled(unit);this.aliveState.set(unit,alive);}
  // Blood Siphon: marked enemies feed the Vampire remotely while he is active.
  // Additional simultaneous links remain useful, but each yields progressively less fuel.
  const S=F.siphon,origin=this.player?.chest?.()||pos.clone().add(new T.Vector3(0,1,0));
  const siphonTargets=[];
  if(this.active)for(const [unit,e] of this.tags){
   if(e.harpoonMark)continue;
   const c=unit.alive&&unit.shapes?.[0]?.center;if(!c)continue;
   const point=new T.Vector3(c.x,c.y,c.z),distance=origin.distanceTo(point);
   if(distance>S.range)continue;
   if(S.requireLineOfSight&&this.player?.lineOfSight&&!this.player.lineOfSight(origin,point))continue;
   siphonTargets.push({unit,point,distance});
  }
  siphonTargets.sort((a,b)=>a.distance-b.distance);
  const siphonRank=new Map(siphonTargets.map((entry,index)=>[entry.unit,index]));
  let fleeing=false;
  for(const [unit,e] of this.tags){
   e.time-=dt;e.leak-=dt;
   let marker=this.tagMarkers.get(unit);
   if(!unit.alive||e.time<=0){this.tags.delete(unit);if(marker){this.scene.remove(marker);this.tagMarkers.delete(unit);}const tether=this.siphonTethers.get(unit);if(tether){this.scene.remove(tether);tether.geometry.dispose();tether.material.dispose();this.siphonTethers.delete(unit);}continue;}
   const c=unit.shapes?.[0]?.center;
   const rank=siphonRank.get(unit);
   if(rank!==undefined&&c){
    const tether=this.siphonTethers.get(unit)||new T.Line(new T.BufferGeometry().setAttribute('position',new T.BufferAttribute(new Float32Array(6),3)),new T.LineBasicMaterial({color:0xff2448,transparent:true,opacity:.78,depthWrite:false,toneMapped:false}));
    if(!this.siphonTethers.has(unit)){this.scene.add(tether);this.siphonTethers.set(unit,tether);}
    {const pa=tether.geometry.attributes.position;pa.setXYZ(0,origin.x,origin.y,origin.z);pa.setXYZ(1,c.x,c.y,c.z);pa.needsUpdate=true;tether.geometry.computeBoundingSphere();}   // one preallocated buffer, rewritten in place
    tether.material.opacity=.78-.12*Math.min(rank,3);
    this.fuel=Math.min(F.fuel.max,this.fuel+S.fuelPerSec*dt*Math.pow(S.additionalTargetScale,rank));
    if(rank===0&&S.fuelPerSec>0)this.lastEvent='blood siphon +'+(S.fuelPerSec*dt).toFixed(1);
   }else{
    const tether=this.siphonTethers.get(unit);if(tether){this.scene.remove(tether);tether.geometry.dispose();tether.material.dispose();this.siphonTethers.delete(unit);}
   }
   if(!marker){marker=new T.Mesh(this.fx.tagGeo,this.fx.tagMat);this.scene.add(marker);this.tagMarkers.set(unit,marker);}
   if(c){marker.position.set(c.x,c.y+(unit.shapes[0].half?.y||1)+1.2,c.z);marker.rotation.y+=dt*3;}
   // Debug: a fleeing enemy gets a yellow marker plus a line along its flee direction (away from the hero).
   const flee=unit.entity?.fear?fearDirection(unit.entity):null;marker.material=flee?this.fx.fearMat:this.fx.tagMat;
   if(flee&&c){const l=this.fx.fleeLine,to=new T.Vector3(c.x,c.y,c.z).addScaledVector(flee,F.tag.fear.debugLine);l.geometry.setFromPoints([new T.Vector3(c.x,c.y,c.z),to]);l.visible=true;fleeing=true;}
   if(!e.harpoonMark&&e.leak<=0&&c){e.leak=F.tag.leakInterval;this.spawnPickup(new T.Vector3(c.x+(Math.random()-.5)*2,Math.max(.6,c.y-(unit.shapes[0].half?.y||0)),c.z+(Math.random()-.5)*2));}
  }
  if(!fleeing)this.fx.fleeLine.visible=false;
  // Blood pickups.
  for(let i=this.pickups.length-1;i>=0;i--){
   const p=this.pickups[i];p.life-=dt;p.mesh.position.y=p.base+Math.sin(performance.now()/300+i)*.15;p.mesh.scale.setScalar(p.life<3?.5+.5*Math.sin(performance.now()/60):1);
   const near=this.active&&Math.hypot(p.mesh.position.x-pos.x,p.mesh.position.y-(pos.y+1),p.mesh.position.z-pos.z)<F.tag.pickupRadius;
   if(near){this.fuel=Math.min(F.fuel.max,this.fuel+F.tag.pickupFuel);this.lastEvent='blood pickup +'+F.tag.pickupFuel;}
   if(near||p.life<=0){this.scene.remove(p.mesh);this.pickups.splice(i,1);}
  }
  // Falling blood bombs and explosions.
  for(let i=this.bombs.length-1;i>=0;i--){
   const b=this.bombs[i];b.mesh.position.addScaledVector(b.vel,dt);
   const floor=this.player?.surface(b.mesh.position.x,b.mesh.position.z,b.mesh.position.y+1)??0;
   const reached=b.target&&b.mesh.position.distanceTo(b.target)<F.bomb.speed*dt*.75;
   const contact=this.robots().some(u=>{const n=this.nearestShape(u,b.mesh.position);return n&&n.dist<=1.5;});
   const hitGround=b.mesh.position.y<=floor+.4;
   if(hitGround||reached||contact){
    const p=b.mesh.position.clone();if(hitGround&&!contact)p.y=floor+.4;this.scene.remove(b.mesh);this.bombs.splice(i,1);
    sfx.play('vampireBlast',{at:p,rate:.86});const hits=this.blast(p,b.radius,b.damage,'vampire-bomb');this.boom(p,b.radius);this.shake?.(2);this.lastEvent=`blood bomb hit ${hits} (r${b.radius.toFixed(0)})`;
   }
  }
  for(let i=this.harpoons.length-1;i>=0;i--){
   const s=this.harpoons[i],from=s.position.clone(),to=from.clone().addScaledVector(s.direction,F.harpoon.speed*dt);s.age+=dt;
   let hit=null,best=Infinity;
   for(const unit of this.robots())for(const shape of unit.shapes||[]){const c=shape.center;if(!c)continue;const half=shape.half||{},reach=Math.max(half.x||0,half.y||0,half.z||0),r=reach+F.harpoon.radius;const seg=to.clone().sub(from),len2=seg.lengthSq(),t=len2?T.MathUtils.clamp(new T.Vector3(c.x-from.x,c.y-from.y,c.z-from.z).dot(seg)/len2,0,1):0,q=from.clone().addScaledVector(seg,t),distCenter=q.distanceTo(c),d=distCenter-r;if(d<=0&&t<best){best=t;hit={unit,point:q,align:1-T.MathUtils.clamp(distCenter/Math.max(.4,r),0,1)};}}
   const end=hit?.point||to;s.mesh.position.copy(end);s.mesh.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),s.direction);
   s.history.unshift(end.clone());if(s.history.length>10)s.history.length=10;
   const trail=s.trail.geometry.attributes.position;for(let k=0;k<10;k++){const pt=s.history[Math.min(k,s.history.length-1)];trail.setXYZ(k,pt.x,pt.y,pt.z);}trail.needsUpdate=true;s.trail.geometry.computeBoundingSphere();
   if(!hit&&this.shards.length<180){const drop=new T.Mesh(this.fx.cube,this.fx.digital[Math.random()<.65?0:1]),sz=.06+Math.random()*.1;drop.scale.set(sz,sz,sz*2.5);drop.position.copy(end).add(new T.Vector3((Math.random()-.5)*.22,(Math.random()-.5)*.22,(Math.random()-.5)*.22));drop.quaternion.copy(s.mesh.quaternion);this.scene.add(drop);this.shards.push({mesh:drop,v:s.direction.clone().multiplyScalar(-3).add(new T.Vector3((Math.random()-.5)*2,(Math.random()-.5)*2,(Math.random()-.5)*2)),age:0,life:.26,spin:new T.Vector3(4,4,4)});}
   if(hit){const H=F.harpoon,speedFactor=T.MathUtils.clamp((s.launchSpeed-14)/(F.flight.boostSpeed+12-14),0,1),diveFactor=T.MathUtils.clamp((-s.direction.y-.15)/.75,0,1),alignFactor=hit.align??.5,damage=H.baseDamage+H.speedBonus*speedFactor+H.diveBonus*speedFactor*diveFactor+(H.alignmentBonus||0)*alignFactor;
    this.strike(hit.unit,damage,'vampire-harpoon',hit.point);this.tags.set(hit.unit,{time:H.markTime,leak:H.markLeak,exposed:this.tags.get(hit.unit)?.exposed||false,harpoonMark:true});this.fuel=Math.min(F.fuel.max,this.fuel+H.hitRefund);this.lastEvent=`Crimson Harpoon hit (${Math.round(damage)}) · blood mark`;this.boom(hit.point.clone(),2.8);this.bloodSpray(hit.point,18);this.burst(hit.point);sfx.play('vampireBlast',{at:hit.point,rate:1.2});this.shake?.(1.4);this.harpoonHits=(this.harpoonHits||0)+1;this.harpoons.splice(i,1);this.removeHarpoon(s);continue;
   }
   s.position.copy(to);s.life-=dt;if(s.life<=0){this.lastEvent='Crimson Harpoon missed';this.harpoons.splice(i,1);this.removeHarpoon(s);}
  }
  for(let i=this.booms.length-1;i>=0;i--){
   const b=this.booms[i];b.age+=dt;const k=b.age/.45;b.mesh.scale.setScalar(.5+b.radius*Math.min(1,k));b.mesh.material.opacity=.55*(1-k);
   if(k>=1){this.scene.remove(b.mesh);this.booms.splice(i,1);}
  }
  for(let i=this.shards.length-1;i>=0;i--){
   const s=this.shards[i];s.age+=dt;const k=Math.min(1,s.age/s.life);
   if(s.ring){s.mesh.scale.setScalar(.5+VAMPIRE.transform.ringRadius*k);s.mesh.material.opacity=1-k;}
   else if(s.slash&&s.claw&&s.age<s.delay){s.age-=0;}
   else if(s.slash){const e=1-(1-k)*(1-k);s.mesh.visible=true;s.mesh.scale.setScalar(s.base*(.7+.45*e));s.mesh.material.opacity=(s.claw?1:.95)*(1-k*k*k);if(s.claw)s.mesh.scale.z=1;s.mesh.quaternion.copy(s.q0).multiply(new T.Quaternion().setFromAxisAngle(this.fwdAxis,s.dir*(e-.5)*.9*s.width));}
   else if(s.bat){
    s.v.applyAxisAngle(this.upAxis,s.swirl*dt);s.v.y+=3*dt;s.v.multiplyScalar(Math.exp(-1.6*dt));s.mesh.position.addScaledVector(s.v,dt);
    const fl=Math.sin((s.age*22)+s.phase);s.mesh.scale.set(s.base*(.55+.45*Math.abs(fl)),s.base,s.base*(1-.35*k)).multiplyScalar(k>.7?1-(k-.7)/.3:1);
    if(s.v.lengthSq()>.01)s.mesh.quaternion.setFromUnitVectors(this.fwdAxis,s.v.clone().normalize());s.mesh.rotateZ(fl*.5);s.mesh.visible=Math.random()>.1*k;
   }
   else{if(s.grav)s.v.y-=s.grav*dt;s.mesh.position.addScaledVector(s.v,dt);s.v.multiplyScalar(Math.exp(-(s.grav?1:3)*dt));s.mesh.rotation.x+=s.spin.x*dt;s.mesh.rotation.y+=s.spin.y*dt;s.mesh.scale.multiplyScalar(1-.9*dt);s.mesh.visible=Math.random()>.12*k;}
   if(k>=1){this.scene.remove(s.mesh);if(s.ring||s.slash)s.mesh.material.dispose();this.shards.splice(i,1);}
  }
  if(this.fx.tracer.visible){this.tracerLife-=dt;if(this.tracerLife<=0)this.fx.tracer.visible=false;}
 }
 update(dt){
  this.updateEffects(dt);
  if(!this.enabled)return;
  if(this.active){this.player.step(dt);this.player.hurt.step(dt);}
  // Bat form in the air (and during mist step); burst of red/black digital effects on every transformation.
  const batNow=this.form==='air'||!!this.mist;
  if(this.active&&this.wasBat!==undefined&&batNow!==this.wasBat){const at=this.root.position.clone();at.y+=1.2;this.burst(at);}
  this.wasBat=batNow;
  if(this.backflip){this.backflip.t+=dt;if(this.backflip.t>=this.backflip.dur)this.backflip=null;}
  if(this.bat){this.bat.visible=batNow;this.visual.visible=!batNow;this.flapBat(dt,batNow);}
  // Wing flap: spread and still in flight, folded on the ground.
  const t=performance.now()/1000,spread=this.form==='air'?(this.diving?.25:1):.35;
  if(this.character.update){const clip=this.stagger>0?'Stunned':this.mist?'Roll':this.biting||this.swinging>0?(this.comboIdx%2?'Attack':'AttackLeft'):this.form==='air'?(this.diving?'Roll':'Fall'):this.form==='falling'?'Fall':this.walking?'Run':'Idle';this.character.update(clip,dt,{rate:clip==='Run'?(this.sprinting?VAMPIRE.ground.sprintAnimRate:VAMPIRE.ground.runAnimRate):1});}
  this.wings.forEach((w,i)=>{w.rotation.y=(i?1:-1)*(1-spread)*1.2;w.rotation.z=(i?1:-1)*(this.form==='air'&&!this.diving&&!this.gliding?Math.sin(t*9)*.25:0);});
  if(this.cloak){const batNow2=this.form==='air'||!!this.mist,show=this.enabled&&!(this.bat&&batNow2);this.cloak.setVisible(show);if(show){this.root.updateMatrixWorld(true);const p=this.root.position;this.cloak.update(dt,this.player?.surface?this.player.surface(p.x,p.z,p.y):p.y);}}
  this.visualFx?.update(dt,{active:this.enabled,air:batNow,boost:this.speed>F_BOOST,diving:this.diving,gliding:this.gliding,mist:!!this.mist});
 }
}

export class VampirePlayer extends ManualHeroControls {
 constructor(hero,options){
  super(hero,{...options,cameraDistance:7.5,cameraHeight:3.4},{
   hint:'AIR (bat): mouse steer · W throttle · S brake · A/D strafe · Space/Ctrl climb/sink · hold/release LMB Crimson Harpoon · Q dive bomb · RMB bite lunge (latches and drains) · T tag shot · hold R blood bomb · E land · C take off  |  GROUND: WASD · LMB pounce / claw combo · RMB bite lunge · Space jump · Alt run · Shift mist dash · C takeoff · perch on roofs  |  V vision · K refuel (debug)',
   actions:[['Strike / Harpoon','Fire'],['Dive','KeyQ'],['Bite','Shield'],['Bomb','KeyR'],['Mist','ShiftLeft'],['Boost','AltLeft'],['Land','KeyE'],['Jump','Space'],['Fly','KeyC'],['Vision','KeyV'],['Tag','KeyT']],
   codes:['KeyW','KeyS','KeyA','KeyD','KeyQ','Space','KeyE','KeyK','KeyV','KeyR','KeyT','KeyC','ShiftLeft','ShiftRight','AltLeft','AltRight','ControlLeft','ControlRight']
  });
  this.rightButton='Shield';
  this.hud.classList.add('vampire-player');
  const meter=document.createElement('div');meter.className='vampire-fuel';
  meter.style.cssText='position:absolute;left:50%;bottom:70px;transform:translateX(-50%);width:260px;height:12px;border:1px solid #ff6b81;background:#1a0008cc;border-radius:6px;overflow:hidden';
  meter.innerHTML='<b style="display:block;height:100%;width:100%;background:linear-gradient(90deg,#7a0016,#ff2448)"></b>';
  this.hud.append(meter);this.fuelBar=meter.firstChild;
  const debug=document.createElement('pre');debug.className='vampire-debug';
  debug.style.cssText='position:absolute;right:10px;top:70px;margin:0;padding:6px 8px;font:11px/1.35 monospace;color:#ffd0d8;background:#0009;border-radius:6px;pointer-events:none';
  this.hud.append(debug);this.debug=debug;
 }
 press(key){
  this.keys.add(key);
  const h=this.hero;
  if(key==='KeyQ'||(key==='Fire'&&this.hero.form==='ground'))this.diveTap=true;
  if(key==='KeyT')this.tagTap=true;
  if(key==='Shield'&&(h.form==='air'||h.form==='ground'))this.lungeTap=true;
  if(key==='ShiftLeft'||key==='ShiftRight')this.mistTap=true;
  if(key==='KeyE'&&h.form==='air'&&!h.diving)this.land();
  if(key==='KeyC'&&(h.form==='ground'||h.form==='falling'))this.takeoff();
  if(key==='Space'&&h.form==='ground')this.jump();
  if(key==='KeyK'&&VAMPIRE.fuel.debugRefill)h.fuel=VAMPIRE.fuel.max;
  if(key==='KeyV')h.visionToggle=!h.visionToggle;
 }
 clear(){super.clear();this.diveTap=this.tagTap=this.mistTap=this.lungeTap=false;this.harpoonWasHeld=false;this.hero.harpoonCharge=0;this.hero.harpoonHoldTime=0;this.hero.harpoonRelease=0;if(this.hero.biting&&!this.hero.latched)this.hero.biting=false;this.hero.bombCharge=0;this.hero.hideHarpoonCharge?.();}
 enter(intro={yaw:Math.PI},respawn=true){
  this.clear();const h=this.hero;
  if(!h.active)this.savedLens={fov:this.camera.fov,near:this.camera.near};
  this.camera.fov=68;this.camera.near=.08;this.camera.updateProjectionMatrix();
  h.active=true;this.hud.hidden=false;this.controls.enabled=false;
  if(respawn){h.reset();const s=this.spawn;h.root.position.set(s.x,this.terrain(s.x,s.z),s.z);}
  this.yaw=intro.yaw??Math.PI;this.pitch=intro.pitch??-.15;h.heading.set(Math.sin(this.yaw),0,Math.cos(this.yaw));
  this.frame();this.lock();
 }
 exit(){
  const h=this.hero;if(!h.active)return;
  h.active=false;if(this.savedLens){Object.assign(this.camera,this.savedLens);this.camera.updateProjectionMatrix();}
  this.controls.enabled=true;this.hud.hidden=true;
  if(document.pointerLockElement===this.canvas)document.exitPointerLock();
  this.clear();this.hurt.clear();
 }
 // Highest walkable surface under (x,z) at or below y: terrain or a building roof.
 surface(x,z,y=Infinity){
  let top=this.terrain(x,z);
  for(const b of this.getBoxes?.()||[])if(x>=b.minX&&x<=b.maxX&&z>=b.minZ&&z<=b.maxZ&&b.top<=y+.5&&b.top>top)top=b.top;
  return top;
 }
 aimDirection(){return new T.Vector3(Math.sin(this.yaw)*Math.cos(this.pitch),Math.sin(this.pitch),Math.cos(this.yaw)*Math.cos(this.pitch)).normalize();}
 // Space: a plain hop on the ground (C takes off into bat flight, also from mid-jump).
 jump(){
  const h=this.hero,F=VAMPIRE;
  if(h.stagger>0||h.biting||h.latched||h.swinging>0)return;
  const k=this.keys,f=Number(k.has('KeyW'))-Number(k.has('KeyS'))+this.stick.value.y,r=Number(k.has('KeyD'))-Number(k.has('KeyA'))+this.stick.value.x;
  const run=k.has('AltLeft')||k.has('AltRight'),sp=F.ground.walkSpeed*(run?F.ground.sprintScale:1);
  h.velocity.set((Math.sin(this.yaw)*f-Math.cos(this.yaw)*r)*sp,F.ground.jumpSpeed,(Math.cos(this.yaw)*f+Math.sin(this.yaw)*r)*sp);
  if(h.velocity.x||h.velocity.z){const l=Math.hypot(h.velocity.x,h.velocity.z);if(l>sp){h.velocity.x*=sp/l;h.velocity.z*=sp/l;}}
  h.form='falling';h.root.position.y+=.05;h.lastEvent='jump';
 }
 takeoff(){
  const h=this.hero,F=VAMPIRE;
  if(h.latched){this.unlatch(false);}
  const quick=F.ground.quickEscapeLaunch&&(h.stagger>0||h.biting);
  if((h.stagger>0&&!quick)||(h.biting&&!quick)||h.fuel<F.fuel.takeoffCost){h.lastEvent=h.fuel<F.fuel.takeoffCost?'not enough fuel to take off':'cannot take off now';return;}
  h.biting=false;h.stagger=0;
  h.spendFuel(F.fuel.takeoffCost);h.form='air';h.takeoffVulnerability=F.defense.takeoffWindow;h.speed=F.ground.takeoffSpeed;
  h.heading.copy(this.aimDirection());h.heading.y=Math.max(h.heading.y,.5);h.heading.normalize();
  h.root.position.y+=.5;h.lastEvent='take off';
 }
 land(){
  const h=this.hero,p=h.root.position;
  if(p.y-this.surface(p.x,p.z,p.y)>VAMPIRE.ground.landRange){h.lastEvent='too high to land';return;}
  h.form='falling';h.velocity.set(h.heading.x*h.speed*.4,0,h.heading.z*h.speed*.4);h.speed=0;h.lastEvent='landing';
 }
 startDive(){
  const h=this.hero,D=VAMPIRE.dive;
  if(h.diveCooldown>0||h.fuel<D.cost||h.form!=='air'||h.gliding)return;
  sfx.play('vampireDive',{at:h.root.position});h.spendFuel(D.cost);h.diving=true;
  const dir=this.aimDirection();dir.y=Math.min(dir.y,D.minDownPitch);h.heading.copy(dir.normalize());h.speed=D.speed;h.lastEvent='dive!';
 }
 endDive(point,hitEnemy){
  const h=this.hero,D=VAMPIRE.dive;
  h.diving=false;h.diveCooldown=D.cooldown;
  sfx.play('vampireBlast',{at:point});const hits=h.blast(point,D.radius,D.damage);
  if(hits||hitEnemy){
   if(D.diveGivesFuel)h.fuel=Math.min(VAMPIRE.fuel.max,h.fuel+D.diveFuelGain);
   h.pullUp=D.pullUpTime;h.speed=D.pullUpSpeed;h.heading.set(h.heading.x,0,h.heading.z).normalize().lerp(UP,.6).normalize();
   h.shake?.(1.2);h.lastEvent=`dive hit ${hits}`;
  }else{
   h.spendFuel(D.missFuelPenalty);h.form='ground';h.stagger=D.missStagger;h.speed=0;h.velocity.set(0,0,0);
   h.shake?.(.6);h.lastEvent='dive missed: stagger';
  }
 }
 step(dt){
  const h=this.hero,F=VAMPIRE,p=h.root.position;
  if(this.paused())return;
  if(h.dead){this.refreshHud();return;}
  h.stagger=Math.max(0,h.stagger-dt);h.diveCooldown=Math.max(0,h.diveCooldown-dt);h.harpoonCooldown=Math.max(0,h.harpoonCooldown-dt);h.pullUp=Math.max(0,h.pullUp-dt);
  h.tagCooldown=Math.max(0,h.tagCooldown-dt);h.fearCooldown=Math.max(0,(h.fearCooldown||0)-dt);h.mistCooldown=Math.max(0,h.mistCooldown-dt);h.swingLock=Math.max(0,h.swingLock-dt);h.swinging=Math.max(0,h.swinging-dt);
  h.comboTimer=Math.max(0,h.comboTimer-dt);h.chainTimer=Math.max(0,h.chainTimer-dt);h.pounceCooldown=Math.max(0,h.pounceCooldown-dt);h.takeoffVulnerability=Math.max(0,h.takeoffVulnerability-dt);
  h.harpoonRelease=Math.max(0,(h.harpoonRelease||0)-dt);
  if(h.hitStop>0){h.hitStop=Math.max(0,h.hitStop-dt);this.refreshHud();return;}
  if(h.comboTimer<=0&&h.pendingHit<0)h.comboIdx=0;if(h.chainTimer<=0&&!h.pounce)h.chainCount=0;
  // Mist is a short bat escape. Resolve its transformation before attacks so simultaneous inputs cannot fire through it.
  if(this.mistTap){this.mistTap=false;this.startMist();}
  if(h.mist){this.mistStep(dt);p.x=T.MathUtils.clamp(p.x,this.bounds.minX,this.bounds.maxX);p.z=T.MathUtils.clamp(p.z,this.bounds.minZ,this.bounds.maxZ);this.refreshHud();return;}
  if(this.diveTap){this.diveTap=false;if(h.form==='air')this.startDive();else if(h.form==='ground')this.groundAttack();}
  const H=VAMPIRE.harpoon,canStartHarpoon=h.form==='air'&&!h.diving&&!h.mist&&h.harpoonCooldown<=0&&h.fuel>=H.cost;
  let firing=this.keys.has('Fire')&&(this.harpoonWasHeld?(h.form==='air'&&!h.diving&&!h.mist&&h.harpoonCharge>0):canStartHarpoon);
  if(this.keys.has('Fire')&&!this.harpoonWasHeld&&h.form==='air'&&!h.diving&&!h.mist&&!canStartHarpoon&&h.fuel<H.cost)h.lastEvent='not enough blood for Crimson Harpoon';
  if(firing){
   if(!this.harpoonWasHeld){h.harpoonCharge=0;h.harpoonHoldTime=0;}
   h.harpoonCharge=Math.min(H.maxCharge,h.harpoonCharge+dt);h.harpoonHoldTime=(h.harpoonHoldTime||0)+dt;
   if(h.harpoonHoldTime>=(H.maxHold||2.4)){const charge=h.harpoonCharge;h.harpoonCharge=0;h.harpoonHoldTime=0;h.hideHarpoonCharge();this.launchHarpoon(charge);firing=false;}
   else{const c=T.MathUtils.clamp(h.harpoonCharge/H.maxCharge,0,1),at=this.chest(),hd=h.heading.clone().normalize();h.fx.charge.visible=true;h.fx.charge.position.copy(at);h.fx.charge.scale.setScalar(.2+c*.42);h.fx.charge.material.opacity=.22+.52*c;const cg=h.fx.harpoonChargeGroup;cg.visible=true;cg.position.copy(at).addScaledVector(hd,.95+.35*c);cg.quaternion.setFromUnitVectors(new T.Vector3(0,0,1),hd);cg.scale.setScalar(.45+.75*c);cg.userData.ring.rotation.z+=dt*(6+10*c);h.lastEvent=`charging Crimson Harpoon ${Math.round(c*100)}%`;}
  }else if(this.harpoonWasHeld){const charge=h.harpoonCharge||0;h.harpoonCharge=0;h.harpoonHoldTime=0;h.hideHarpoonCharge();if(h.harpoonCooldown<=0&&charge>0)this.launchHarpoon(charge);}
  else if(!h.bombCharge)h.hideHarpoonCharge();
  this.harpoonWasHeld=firing;
  // Holding the primary attack continuously chains the three-hit ground combo as soon as each swing recovers.
  if(h.form==='ground'&&this.keys.has('Fire')&&h.swingLock<=0&&!h.pounce)this.groundAttack();
  h.lungeCooldown=Math.max(0,(h.lungeCooldown||0)-dt);if(!h.mist)h.invuln=!!h.lunge||!!h.gdash;// the lunge dash is invincible
  if(this.lungeTap){this.lungeTap=false;this.startLunge();}
  if(this.tagTap){this.tagTap=false;this.tagShot();}
  if(h.pendingHit>=0){h.pendingHit-=dt;if(h.pendingHit<0)this.clawHit();}
  if(h.pounce){this.pounceStep(dt);this.refreshHud();return;}
  if(h.clawDash>0){// each claw swing steps forward, stopping short of enemies and walls
   const C=F.claw,d=Math.min(h.clawDash,C.stepSpeed*dt),nx=p.x+Math.sin(this.yaw)*d,nz=p.z+Math.cos(this.yaw)*d,top=h.form==='ground'?this.surface(nx,nz,p.y):NaN;
   const close=h.robots().some(u=>{const n=h.nearestShape(u,this.chest());return n&&n.dist<C.stopDistance;});
   if(h.form!=='ground'||close||!(Math.abs(top-p.y)<.6))h.clawDash=0;else{p.x=nx;p.z=nz;p.y=top;h.clawDash-=d;}
  }
  this.bombStep(dt);
  this.biteStep(dt);
  if(h.form!=='ground')h.perched=false,h.stillTime=0;
  if(h.form!=='air'){h.roll=0;h.strafe=h.lift=0;}if(h.form!=='ground')h.gdash=null;
  if(h.form==='air')this.fly(dt);else if(h.form==='falling')this.fall(dt);else this.walk(dt);
  if(h.perched&&!h.wasPerched)h.firstStrikeReady=true;if(!h.perched)h.firstStrikeReady=false;h.wasPerched=h.perched;
  p.x=T.MathUtils.clamp(p.x,this.bounds.minX,this.bounds.maxX);p.z=T.MathUtils.clamp(p.z,this.bounds.minZ,this.bounds.maxZ);
  this.refreshHud();
 }
 fly(dt){
  const h=this.hero,F=VAMPIRE,p=h.root.position,k=this.keys;
  // Falcon-style jet flight: the mouse steers freely toward the crosshair; W throttle, S air brake, A/D strafe and bank, Space/Ctrl climb and sink, Shift afterburner.
  const FL=F.flight,sy=this.stick.value.y,sx=this.stick.value.x;
  const boost=(k.has('AltLeft')||k.has('AltRight'))&&h.fuel>0&&!h.diving,throttle=(k.has('KeyW')||sy>.3)&&!h.diving,slow=(k.has('KeyS')||sy<-.3)&&!h.diving;
  const sideIn=Number(k.has('KeyD'))-Number(k.has('KeyA'))+sx,liftIn=Number(k.has('Space'))-Number(k.has('ControlLeft')||k.has('ControlRight'));
  h.strafe=T.MathUtils.lerp(h.strafe||0,T.MathUtils.clamp(sideIn,-1,1)*FL.strafeSpeed,1-Math.exp(-FL.strafeAccel*dt));
  h.lift=T.MathUtils.lerp(h.lift||0,liftIn*FL.climbSpeed,1-Math.exp(-FL.strafeAccel*dt));
  h.roll=T.MathUtils.lerp(h.roll||0,T.MathUtils.clamp(sideIn,-1,1)*.75,1-Math.exp(-6*dt));
  let target,turn;
  if(h.lunge){target=this.aimDirection();turn=F.lunge.turnRate;}
  else if(h.diving){target=this.aimDirection();target.y=Math.min(target.y,F.dive.minDownPitch);turn=F.dive.turnRate;}
  else if(h.gliding){target=this.aimDirection();target.y=F.glide.sinkPitch;turn=F.glide.turnRate;}
  else{target=this.aimDirection();target.y=T.MathUtils.clamp(target.y,-1,F.flight.maxClimb);turn=boost?F.flight.boostTurnRate:F.flight.turnRate;}
  if(h.bombCharge>0&&F.bomb.chargeSlowsTurn)turn*=F.bomb.chargeTurnScale;
  target.normalize();
  // Limited turn radius: rotate the heading toward the aim by at most turn*dt radians.
  const angle=h.heading.angleTo(target),stepA=Math.min(angle,turn*dt);
  if(angle>1e-4){const axis=new T.Vector3().crossVectors(h.heading,target);if(axis.lengthSq()<1e-8)axis.set(0,1,0);h.heading.applyAxisAngle(axis.normalize(),stepA).normalize();}
  // Energy exchange: climbing trades speed for height, descending gains speed back.
  const energy=(h.lunge||h.diving)?0:-h.heading.y*F.flight.energy;
  const goal=(h.lunge?F.lunge.speed:h.diving?F.dive.speed:h.gliding?F.glide.speed:boost?F.flight.boostSpeed:throttle?F.flight.throttleSpeed:slow?F.flight.minSpeed:F.flight.cruiseSpeed)+energy;
  h.speed+=T.MathUtils.clamp(goal-h.speed,-F.flight.accel*dt,F.flight.accel*dt);
  if(!h.diving&&h.pullUp<=0)h.speed=Math.max(h.speed,h.gliding?F.glide.speed*.8:F.flight.minSpeed);
  if(h.lunge){h.lunge.t-=dt;h.speed=Math.max(h.speed,F.lunge.speed*.8);}
  if(!h.diving&&!h.lunge)h.spendFuel((boost?F.fuel.boostDrain:F.fuel.cruiseDrain)*dt);
  const next=p.clone().addScaledVector(h.heading,h.speed*dt);
  if(!h.lunge&&!h.diving&&(h.strafe||h.lift)){// jet-style sideslip and vertical thrust
   const side=new T.Vector3().crossVectors(UP,h.heading).normalize().multiplyScalar(-1);next.addScaledVector(side,(h.strafe||0)*dt);next.y+=(h.lift||0)*dt;
  }
  const floor=this.surface(next.x,next.z,p.y);
  if(h.lunge){
   // Sweep the path in ~1.5 m steps so a 95-speed lunge cannot tunnel through a rooftop, a wall or a robot.
   const seg=next.clone().sub(p),steps=Math.max(1,Math.ceil(seg.length()/1.5)),q=new T.Vector3();
   for(let k=1;k<=steps;k++){
    q.copy(p).addScaledVector(seg,k/steps);
    const hit=this.lungeContact(q);
    if(hit){p.copy(q);return this.latch(hit);}
    const fl=this.surface(q.x,q.z,p.y),roof=F.lunge.landOnBuildings?this.buildingAt(q):null;
    if(roof){q.y=roof.top;p.copy(q);h.lunge=null;h.form='ground';h.speed=0;h.velocity.set(0,0,0);h.lastEvent='lunge landed on a rooftop';return;}
    if(q.y<=fl+.3){q.y=fl;p.copy(q);h.lunge=null;h.form='ground';h.speed=0;h.velocity.set(0,0,0);h.lastEvent='lunge hit the ground: transformed';return;}
   }
   if(h.lunge.t<=0){h.lunge=null;h.lastEvent='lunge ended';}
  }else if(h.diving){
   if(this.diveContact(next))return this.endDive(next,true);
   if(next.y<=floor+.3){next.y=floor;p.copy(next);return this.endDive(next,false);}
  }else if(next.y<floor+F.flight.groundClearance){
   if(h.gliding){next.y=floor;p.copy(next);h.form='ground';h.speed=0;h.lastEvent='glided down';return;}
   next.y=floor+F.flight.groundClearance;if(h.heading.y<0){h.heading.y=0;h.heading.normalize();}
  }
  next.y=Math.min(next.y,F.flight.ceiling);
  p.copy(next);
  this.orient(h.heading,dt);
  if(!h.bat)h.visual.rotation.set((h.diving?1.2:.9)-h.heading.y*.6,Math.atan2(h.heading.x,h.heading.z),0,'YXZ');
 }
 // The building box a point is inside (below its roof, above the terrain), if any.
 buildingAt(q){
  for(const b of this.getBoxes?.()||[])if(q.x>=b.minX&&q.x<=b.maxX&&q.z>=b.minZ&&q.z<=b.maxZ&&q.y<b.top&&q.y>this.terrain(q.x,q.z)+.5)return b;
  return null;
 }
 startLunge(){
  const h=this.hero,L=VAMPIRE.lunge;
  const fromGround=h.form==='ground';
  if((h.form!=='air'&&!fromGround)||h.diving||h.lunge||h.mist||h.latched||(h.lungeCooldown||0)>0||(!fromGround&&h.fuel<L.cost))return;
  if(fromGround){// human form: an invincible ground dash (like Kage's) along the aim that latches onto the first enemy it touches
   if(h.swingLock>0||h.stagger>0||h.gdash)return;
   const d=this.aimDirection();d.y=0;if(d.lengthSq()<1e-6)d.set(Math.sin(this.yaw),0,Math.cos(this.yaw));d.normalize();
   sfx.play('vampireLunge',{at:h.root.position});h.gdash={t:VAMPIRE.groundDash.duration,dir:d};h.heading.copy(d);h.biting=false;h.lungeCooldown=VAMPIRE.groundDash.cooldown;h.lastEvent='ground dash';h.visual.rotation.set(0,Math.atan2(d.x,d.z),0);
   return;
  }else h.spendFuel(L.cost);
  sfx.play('vampireLunge',{at:h.root.position});h.lunge={t:L.duration};h.lungeCooldown=L.cooldown;h.lastEvent='bite lunge';
 }
 lungeContact(point){
  for(const unit of this.hero.robots()){const n=this.hero.nearestShape(unit,point);if(n&&n.dist<=VAMPIRE.lunge.contact)return unit;}
  return null;
 }
 // The lunge connected: he transforms in place, clings to the robot and drains it.
 latch(unit){
  const h=this.hero;h.lunge=null;h.gdash=null;h.form='ground';h.speed=0;h.velocity.set(0,0,0);h.latched=unit;h.latchKeys=null;h.biting=true;h.biteTime=0;h.biteTick=0;h.latchClawTick=0;h.latchAge=0;h.lastEvent='latched on: draining';h.shake?.(1);
 }
 // Boss drain is over: backflip off the boss and resume flight, climbing away from it.
 backflipOff(near){
  const h=this.hero,p=h.root.position,away=new T.Vector3(p.x-near.point.x,0,p.z-near.point.z);
  if(away.lengthSq()<1e-4)away.set(-Math.sin(this.yaw),0,-Math.cos(this.yaw));
  away.normalize();h.heading.set(away.x*.6,.8,away.z*.6).normalize();
  h.latched=null;h.latchKeys=null;h.biting=false;h.form='air';h.speed=VAMPIRE.flight.cruiseSpeed;h.velocity.set(0,0,0);h.lunge=null;
  h.backflip={t:0,dur:VAMPIRE.lunge.bossBackflip};h.lastEvent='boss drained: backflip, back to flight';h.shake?.(.6);
 }
 unlatch(forced=false){const h=this.hero;if(!h.latched)return;h.latched=null;h.latchKeys=null;h.biting=false;h.biteTarget=null;h.biteTime=0;h.biteTick=0;h.latchClawTick=0;h.latchAge=0;h.form='falling';h.velocity.set(0,0,0);h.invuln=false;h.lunge=null;h.gdash=null;h.swinging=0;h.walking=false;if(forced){h.stagger=0;h.lastEvent='knockback broke the latch';}}
 launchHarpoon(charge){
  const h=this.hero,H=VAMPIRE.harpoon;if(h.form!=='air'||h.diving||h.mist||charge<H.minCharge||h.fuel<H.cost){h.lastEvent=h.fuel<H.cost?'not enough blood for Crimson Harpoon':'Harpoon charge cancelled';return false;}
  h.spendFuel(H.cost);h.harpoonCooldown=H.cooldown;h.harpoonRelease=.28;const dir=h.heading.clone().normalize(),from=this.chest(),scale=T.MathUtils.clamp(charge/H.maxCharge,0,1);
  const mesh=new T.Group(),core=new T.Mesh(new T.CylinderGeometry(.055,.12,1.65,8),new T.MeshBasicMaterial({color:0x12040a,toneMapped:false})),blade=new T.Mesh(new T.ConeGeometry(.16,.85,8),new T.MeshBasicMaterial({color:0xff1a38,toneMapped:false})),aura=new T.Mesh(new T.CylinderGeometry(.11,.24,1.5,8),new T.MeshBasicMaterial({color:0xff3050,transparent:true,opacity:.55,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false}));
  blade.position.y=1.1;mesh.add(core,blade,aura);
  for(const sg of[-1,1]){const fin=new T.Mesh(new T.BoxGeometry(.03,.42,.24),new T.MeshBasicMaterial({color:0xff2448,toneMapped:false}));fin.position.set(sg*.13,-.45,0);fin.rotation.z=sg*.35;mesh.add(fin);}
  const pts=new Float32Array(30);for(let k=0;k<10;k++){pts[k*3]=from.x;pts[k*3+1]=from.y;pts[k*3+2]=from.z;}
  const trailGeo=new T.BufferGeometry().setAttribute('position',new T.BufferAttribute(pts,3)),trail=new T.Line(trailGeo,new T.LineBasicMaterial({color:0xff2848,transparent:true,opacity:.95,toneMapped:false}));
  mesh.scale.setScalar(.85+.4*scale);mesh.position.copy(from);mesh.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),dir);h.scene.add(mesh,trail);
  sfx.play('vampireCast',{at:from,rate:1.35});h.bloodSpray(from,8);h.shake?.(.45);
  h.harpoons.push({mesh,trail,history:[from.clone()],position:from,direction:dir,speed:H.speed,launchSpeed:h.speed,life:H.life,age:0,charge});h.stats.harpoon=(h.stats.harpoon||0)+1;h.lastEvent='Crimson Harpoon away';return true;
 }
 diveContact(point){
  for(const unit of this.hero.getUnits?.()||[]){
   if(!unit.alive||unit.kind!=='robot'||unit.hidden)continue;
   for(const s of unit.shapes||[]){const c=s.center,r=Math.max(s.half?.x||1,s.half?.y||1,s.half?.z||1)+1.2;if(c&&Math.abs(c.x-point.x)<r&&Math.abs(c.y-point.y)<r&&Math.abs(c.z-point.z)<r)return true;}
  }
  return false;
 }
 fall(dt){
  const h=this.hero,F=VAMPIRE,p=h.root.position;
  h.velocity.y-=F.ground.gravity*dt;p.addScaledVector(h.velocity,dt);
  const floor=this.surface(p.x,p.z,p.y-h.velocity.y*dt);
  if(p.y<=floor){p.y=floor;h.velocity.set(0,0,0);h.form='ground';h.lastEvent='landed';}
  h.visual.rotation.set(0,this.yaw,0);
 }
 // Ground dash: sweeps along the floor in short steps, stops at walls, and latches onto the first enemy it touches.
 dashStep(dt){
  const h=this.hero,G=VAMPIRE.groundDash,p=h.root.position,g=h.gdash;
  const seg=g.dir.clone().multiplyScalar(G.speed*dt),steps=Math.max(1,Math.ceil(seg.length()/G.stepLen)),q=new T.Vector3();
  h.walking=true;h.visual.rotation.set(0,Math.atan2(g.dir.x,g.dir.z),0);
  for(let i=1;i<=steps;i++){
   q.copy(p).addScaledVector(seg,i/steps);
   const top=this.surface(q.x,q.z,p.y);
   if(top>p.y+.6||top<p.y-.6){h.gdash=null;h.lastEvent='dash blocked';return;}
   q.y=top;
   const hit=this.lungeContact(new T.Vector3(q.x,q.y+1.2,q.z));
   if(hit){p.copy(q);return this.latch(hit);}
  }
  p.addScaledVector(seg,1);p.y=this.surface(p.x,p.z,p.y);
  h.trail?.();
  g.t-=dt;if(g.t<=0){h.gdash=null;h.lastEvent='dash ended';}
 }
 walk(dt){
  const h=this.hero,F=VAMPIRE,p=h.root.position,k=this.keys;
  if(h.latched){h.walking=false;return;}
  if(h.gdash)return this.dashStep(dt);
  if(F.fuel.groundRegen)h.fuel=Math.min(F.fuel.max,h.fuel+F.fuel.groundRegen*dt);
  const rooted=h.stagger>0||h.biting,f=rooted?0:Number(k.has('KeyW'))-Number(k.has('KeyS'))+this.stick.value.y,r=rooted?0:Number(k.has('KeyD'))-Number(k.has('KeyA'))+this.stick.value.x;
  const runKey=k.has('AltLeft')||k.has('AltRight');
  const move=new T.Vector3(Math.sin(this.yaw)*f-Math.cos(this.yaw)*r,0,Math.cos(this.yaw)*f+Math.sin(this.yaw)*r).clampLength(0,1).multiplyScalar(F.ground.walkSpeed*(runKey?F.ground.sprintScale:1)*dt);
  h.sprinting=!rooted&&runKey&&(f||r);
  const next=p.clone().add(move);
  const top=this.surface(next.x,next.z,p.y);
  if(top>p.y+.6)next.copy(p);// wall
  else if(top<p.y-.6){p.copy(next);h.form='falling';h.velocity.set(0,0,0);return;}
  else next.y=top;
  h.walking=move.lengthSq()>1e-8;
  if(h.walking)h.visual.rotation.set(0,Math.atan2(move.x,move.z),0);
  else if(h.biting||h.swinging>0)h.visual.rotation.set(0,this.yaw,0);
  p.copy(next);
  const P=F.perch,high=p.y-this.terrain(p.x,p.z)>=P.minHeight,onRoof=!P.requireRoof||(this.getBoxes?.()||[]).some(b=>p.x>=b.minX&&p.x<=b.maxX&&p.z>=b.minZ&&p.z<=b.maxZ&&Math.abs(b.top-p.y)<.6);
  h.stillTime=move.lengthSq()>1e-8||h.stagger>0?0:h.stillTime+dt;
  const was=h.perched;h.perched=high&&onRoof&&h.stillTime>=P.settle;
  if(h.perched&&!was)h.lastEvent='perched: predator vision';
  if(h.perched)h.fuel=Math.min(F.fuel.max,h.fuel+P.trickleRegen*dt);
 }

 // Point the bat along `dir`, banking into turns.
 orient(dir,dt){
  const h=this.hero;if(!h.bat)return;
  const F=VAMPIRE.transform,A=VAMPIRE.flightAnimation;
  // The body trails the heading a little (lazy nose), banks into turns in proportion to yaw rate, and flares up when slowing.
  if(!h.visDir)h.visDir=dir.clone();
  const before=h.visDir.clone();h.visDir.lerp(dir,1-Math.exp(-9*dt)).normalize();
  const yaw=Math.atan2(h.visDir.x,h.visDir.z);let d=yaw-(h.lastYaw??yaw);d=Math.atan2(Math.sin(d),Math.cos(d));h.lastYaw=yaw;
  const yawRate=d/Math.max(dt,1e-3);
  h.bank=T.MathUtils.lerp(h.bank||0,T.MathUtils.clamp(-yawRate*F.bankScale*.3+(h.roll||0)*.7,-F.maxBank,F.maxBank),1-Math.exp(-7*dt));
  const q=new T.Quaternion().setFromUnitVectors(new T.Vector3(0,0,1),h.visDir);
  q.multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(0,0,1),h.bank));
  if(h.backflip)q.multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(1,0,0),-Math.min(1,h.backflip.t/h.backflip.dur)*Math.PI*2));
  const flare=h.diving||h.lunge?0:T.MathUtils.clamp((h.flareTarget||0),0,.35);
  // Anticipate acceleration and vertical manoeuvres with a subtle nose lead;
  // braking flares the body while dives tuck it forward.
  const speedDelta=(h.speed-(h.prevOrientSpeed??h.speed))/Math.max(dt,1e-3);h.prevOrientSpeed=h.speed;
  const accelPitch=T.MathUtils.clamp(speedDelta/35,-1,1)*A.pitchAnticipation;
  const climbPitch=T.MathUtils.clamp(dir.y,-1,1)*A.pitchAnticipation*.45;
  const harpoonPitch=h.harpoonRelease>0?A.pitchAnticipation*1.35*(h.harpoonRelease/.28):h.harpoonCharge>0?-A.pitchAnticipation*.55*T.MathUtils.clamp(h.harpoonCharge/VAMPIRE.harpoon.maxCharge,0,1):0;
  const divePitch=(h.diving||h.lunge)?-A.pitchAnticipation*.8:harpoonPitch;
  q.multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(1,0,0),-flare+accelPitch+climbPitch+divePitch));
  q.multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(0,0,1),T.MathUtils.clamp(yawRate/5,-1,1)*A.rollAnticipation));
  h.bat.parent.updateWorldMatrix(true,false);h.bat.quaternion.copy(q).premultiply(h.bat.parent.getWorldQuaternion(new T.Quaternion()).invert());
 }
 chest(){const p=this.hero.root.position;return new T.Vector3(p.x,p.y+1.2,p.z);}
 // --- ground chain assassin: select prey in the crosshair cone, pounce if outside claw reach.
 selectPounceTarget(){
  const h=this.hero,P=VAMPIRE.pounce,origin=this.chest(),dir=this.aimDirection();let best=null;
  const robots=h.robots();
  for(const unit of robots){const n=h.nearestShape(unit,origin);if(!n||n.dist>P.range)continue;
   const v=n.point.clone().sub(origin),distance=v.length();if(distance<P.zeroVectorThreshold)continue;const dot=dir.dot(v.multiplyScalar(1/distance));if(dot<P.coneCos)continue;
   const tagged=h.tags.has(unit),entity=unit.entity||{},hp=Number(entity.health??entity.hp??unit.health),max=Number(entity.maxHealth??entity.maxHp??unit.maxHealth),wounded=Number.isFinite(hp)&&Number.isFinite(max)&&max>0&&hp/max<P.woundedThreshold;
   const nearby=robots.filter(other=>other!==unit&&h.nearestShape(other,n.point)?.dist<P.isolationRadius).length,isolation=nearby===0;
   const score=(1-dot)*P.aimScoreScale+n.dist*P.distanceScoreScale-(tagged?P.tagPriority:0)-(wounded?P.woundPriority:0)-(isolation?P.isolationPriority:0);
   if(!best||score<best.score)best={unit,point:n.point.clone(),dist:n.dist,score};
  }
  return best;
 }
 groundAttack(){
  const h=this.hero,P=VAMPIRE.pounce;if(h.swingLock>0||h.stagger>0||h.biting||h.gdash||h.pounce)return;
  const target=this.selectPounceTarget();
  if(target&&target.dist>VAMPIRE.claw.range&&h.pounceCooldown<=0&&h.fuel>=P.cost){
   const from=h.root.position.clone(),away=from.clone().sub(target.point).setY(0);if(away.lengthSq()<P.zeroVectorThreshold)away.set(P.fallbackX,0,P.fallbackZ);away.normalize();
   const landing=target.point.clone().addScaledVector(away,P.adjacentDistance);landing.y=this.surface(landing.x,landing.z,from.y);
   sfx.play('vampireLunge',{at:from,rate:1.3});h.pounce={age:0,from,to:landing,target:target.unit};h.pounceCooldown=P.cooldown;h.spendFuel(P.cost);if(h.comboTimer<=0)h.comboIdx=0;h.comboTimer=Math.max(h.comboTimer,P.chainWindow);h.chainTimer=Math.max(h.chainTimer,P.chainWindow);h.invuln=false;h.lastEvent='pounce';return;
  }
  this.claw();
 }
 pounceStep(dt){
  const h=this.hero,P=VAMPIRE.pounce,p=h.root.position,a=h.pounce;a.age+=dt;const t=T.MathUtils.clamp(a.age/P.time,0,1);
  p.lerpVectors(a.from,a.to,t);p.y+=P.arcCoefficient*P.arcHeight*t*(1-t);
  const invStart=(P.time-P.invulnTime)*.5;h.invuln=a.age>=invStart&&a.age<=invStart+P.invulnTime;
  h.visual.rotation.set(0,Math.atan2(a.to.x-a.from.x,a.to.z-a.from.z),0);
  if(t>=1){p.copy(a.to);h.pounce=null;h.invuln=false;const landing=this.chest();
   for(const unit of h.robots()){const n=h.nearestShape(unit,landing);if(n&&n.dist<=P.landRadius)unit.entity?.stun?.(P.landStagger);}
   h.boom(p.clone(),VAMPIRE.feel.landingImpactRadius);h.shake?.(VAMPIRE.feel.landingImpactRadius*VAMPIRE.feel.landingShakeScale);
   if(h.comboTimer<=0)h.comboIdx=0;h.comboTimer=Math.max(h.comboTimer,P.chainWindow);h.chainTimer=Math.max(h.chainTimer,P.chainWindow);this.claw();
  }
 }
 updatePounceCameraLean(){
  const P=VAMPIRE.pounce,C=VAMPIRE.feel,target=this.hero.form==='ground'&&this.hero.pounceCooldown<=0?this.selectPounceTarget():null;
  if(!this.camera)return;let lean=0;
  if(target){const right=new T.Vector3(1,0,0).applyQuaternion(this.camera.quaternion),to=target.point.clone().sub(this.camera.position).normalize();lean=T.MathUtils.clamp(right.dot(to),-1,1)*C.cameraLean;}
  this.camera.rotation.z=T.MathUtils.lerp(this.camera.rotation.z,lean,1-Math.exp(-C.cameraLeanSharpness/C.cameraLeanRate));
 }
 // --- ground claw combo (LMB on the ground): three swings, the last a heavy finisher.
 claw(){
  const h=this.hero,C=VAMPIRE.claw;
  if(h.swingLock>0||h.stagger>0||h.biting||h.gdash)return;
  const idx=h.comboTimer>0?h.comboIdx:0;
  const fin=idx===2;
  sfx.play(fin?'vampireFinish':'vampireClaw',{at:h.root.position,rate:1+.055*idx});
  h.pendingIdx=idx;h.pendingHit=fin?C.finisherHitDelay:C.hitDelay;h.swinging=fin?C.finisherSwingTime:C.swingTime;h.swingLock=fin?C.finisherRecovery:C.swingTime;h.clawDash=C.step[idx];
  h.slashFx(idx,this.yaw,this.chest());
  h.comboIdx=(idx+1)%3;h.comboTimer=idx===2?0:C.window+C.swingTime;h.chainTimer=Math.max(h.chainTimer,C.window+C.swingTime);h.lastEvent='claw '+(idx+1);
  h.visual.rotation.set(0,this.yaw,0);
 }
 clawHit(){
  const h=this.hero,C=VAMPIRE.claw,face=new T.Vector3(Math.sin(this.yaw),0,Math.cos(this.yaw)),origin=this.chest();
  let hits=0;
  const fin=h.pendingIdx===2,range=fin?C.finisherRange:C.range,arc=fin?C.finisherArc:C.arc;let last=null;
  for(const unit of h.robots()){
   const n=h.nearestShape(unit,origin);if(!n||n.dist>range)continue;
   const to=n.point.clone().sub(origin).setY(0).normalize();if(face.dot(to)<arc)continue;
   h.strike(unit,C.damage*(fin?C.finisherMult:1),'vampire-claw',n.point);hits++;last=n.point;
  }
  if(hits){
   h.fuel=Math.min(VAMPIRE.fuel.max,h.fuel+C.fuelOnHit*hits+(fin?C.finisherFuel:0));h.stats.claw+=hits;h.shake?.(fin?2.2:.5);
   h.bloodSpray(last,fin?C.finisherBloodDrops:6);
   if(fin){h.stats.finisher=(h.stats.finisher||0)+1;h.boom(last,2.2);h.hitStop=VAMPIRE.feel.finisherHitStop;}
  }
  h.lastEvent=`claw ${h.pendingIdx+1}: ${hits} hit`;h.pendingHit=-1;
 }
 // --- drain bite (hold RMB on the ground): rooted channel on the nearest robot in front.
 biteStep(dt){
  const h=this.hero,B=VAMPIRE.bite;
  if(h.latched){
   const u=h.latched;h.latchAge+=dt;
   const n=u.alive?h.nearestShape(u,this.chest()):null;
   // The latched drain channels until the target dies or the player acts (any new key/button press or stick input).
   if(!h.latchKeys)h.latchKeys=new Set(this.keys);
   const boss=!!u.entity?.isBoss;// bosses: a fixed-length drain, then a backflip off
   const acted=!boss&&h.latchAge>.25&&([...this.keys].some(k=>k!=='Shield'&&!h.latchKeys.has(k))||Math.hypot(this.stick.value.x,this.stick.value.y)>.5);
   for(const k of h.latchKeys)if(!this.keys.has(k))h.latchKeys.delete(k);
   if(boss&&n&&h.biting&&h.latchAge>=VAMPIRE.lunge.bossDrain)return this.backflipOff(n);
   if(!n||!h.biting||acted)return this.unlatch();
   h.biteTime+=dt;h.visual.rotation.set(0,Math.atan2(n.point.x-h.root.position.x,n.point.z-h.root.position.z),0);
   const tick=boss?(VAMPIRE.lunge.bossTick||B.tick):B.tick,mult=boss?(VAMPIRE.lunge.bossBiteMult||1):1;
   h.fuel=Math.min(VAMPIRE.fuel.max,h.fuel+B.fuelPerSec*mult*dt);h.biteTick+=dt;
   if(h.biteTick>=tick){sfx.play('vampireDrain',{at:n.point});h.biteTick-=tick;h.strike(u,B.dps*tick*mult,'vampire-bite',n.point,{stun:!boss});h.onBiteHeal?.(boss?2.5:1.5);h.stats.bite++;}
   h.latchClawTick=(h.latchClawTick||0)+dt;
   const clawInterval=B.latchClawInterval||.48;
   if(h.latchClawTick>=clawInterval){
    h.latchClawTick-=clawInterval;
    const idx=h.comboIdx%3;h.comboIdx=(idx+1)%3;h.swinging=.22;
    const latchYaw=Math.atan2(n.point.x-h.root.position.x,n.point.z-h.root.position.z);
    h.slashFx(idx,latchYaw,this.chest());h.bloodSpray(n.point,idx===2?9:5);
    sfx.play('vampireClaw',{at:n.point,rate:1.05+.05*idx});
    h.strike(u,VAMPIRE.claw.damage*(B.latchClawScale||.55),'vampire-claw',n.point,{firstStrike:false,stun:false});
    h.fuel=Math.min(VAMPIRE.fuel.max,h.fuel+VAMPIRE.claw.fuelOnHit*.5);h.stats.claw++;
   }
   return;
  }
  const want=VAMPIRE.bite.groundDrain&&h.form==='ground'&&this.keys.has('Shield')&&h.stagger<=0&&h.swingLock<=0&&h.fuel<VAMPIRE.fuel.max+1;
  if(!want){if(h.biting){h.biting=false;h.biteTime=0;}if(!this.keys.has('Shield'))h.biteLocked=false;return;}
  if(h.biteLocked)return;
  const face=new T.Vector3(Math.sin(this.yaw),0,Math.cos(this.yaw)),origin=this.chest();
  let best=null;
  for(const unit of h.robots()){const n=h.nearestShape(unit,origin);if(!n||n.dist>B.range)continue;if(face.dot(n.point.clone().sub(origin).setY(0).normalize())<.2&&n.dist>1.5)continue;if(!best||n.dist<best.dist)best={unit,...n};}
  if(!best){if(h.biting)h.biting=false;return;}
  h.biting=true;h.biteTime+=dt;h.biteTarget=best.unit;h.visual.rotation.set(0,Math.atan2(best.point.x-origin.x,best.point.z-origin.z),0);
  h.fuel=Math.min(VAMPIRE.fuel.max,h.fuel+B.fuelPerSec*dt);
  h.biteTick+=dt;
  if(h.biteTick>=B.tick){sfx.play('vampireDrain',{at:best.point});h.biteTick-=B.tick;h.strike(best.unit,B.dps*B.tick,'vampire-bite',best.point);h.onBiteHeal?.(1.5);h.stats.bite++;}
  if(h.biteTime>=B.maxTime){h.biting=false;h.biteTime=0;h.biteLocked=true;h.lastEvent='bite finished';}
 }
 // --- tag shot (RMB in the air / T): works with zero fuel; tagged robots leak blood pickups.
 // Straight line from a to b is clear of every building box (sampled every 2 m).
 lineOfSight(a,b){
  const len=a.distanceTo(b),n=Math.max(1,Math.ceil(len/2)),q=new T.Vector3();
  for(let i=1;i<n;i++){q.lerpVectors(a,b,i/n);if(this.buildingAt(q))return false;}
  return true;
 }
 tagShot(){
  const h=this.hero,T_=VAMPIRE.tag;
  if(h.tagCooldown>0||h.stagger>0||h.biting)return;
  const origin=this.camera.position.clone(),dir=this.aimDirection();
  if(!this.camera.position.lengthSq())origin.copy(this.chest());
  // Predator vision shows every robot (through cover). While it is on, tagging locks on: the aim tolerance widens and the target
  // closest to the crosshair wins, so anything the vision shows is a valid tag target (also from a perch). Hitscan, no projectile.
  const vision=h.predatorVision&&T_.lockOn.enabled,tol=T_.aimTolerance+(vision?T_.lockOn.extraTolerance:0);
  let best=null;
  for(const unit of h.robots())for(const sh of unit.shapes){
   const c=sh.center;if(!c)continue;const reach=Math.max(sh.half?.x||0,sh.half?.y||0,sh.half?.z||0)*.8;
   const v=new T.Vector3(c.x-origin.x,c.y-origin.y,c.z-origin.z),t=v.dot(dir);if(t<0||t>T_.range)continue;
   const off=v.sub(dir.clone().multiplyScalar(t)).length()-reach;if(off>tol)continue;
   if(T_.requireLineOfSight&&!this.lineOfSight(origin,c))continue;
   const score=vision?off:t;
   if(!best||score<best.score)best={unit,t,score,point:new T.Vector3(c.x,c.y,c.z)};
  }
  h.tagCooldown=T_.cooldown;
  const from=this.chest(),to=best?best.point:from.clone().addScaledVector(dir,40);
  sfx.play('vampireTag',{at:from});h.fx.tracer.geometry.setFromPoints([from,to]);h.fx.tracer.visible=true;h.tracerLife=.12;
  if(!best){h.lastEvent='tag missed';return;}
  const fromPerch=h.firstStrikeReady;
  h.strike(best.unit,T_.damage,'vampire-tag',best.point);
  const ex=VAMPIRE.exposure;
  h.tags.set(best.unit,{time:T_.duration,leak:T_.leakInterval*.5,exposed:!ex.fromPerchOnly||fromPerch||h.tags.get(best.unit)?.exposed});
  h.stats.tag++;h.lastEvent='tagged'+(h.tags.get(best.unit).exposed?' (exposed)':'');
  // Tag fear: one enemy at a time runs away from the hero; elites and bosses resist (resistsFear on the enemy type).
  const F=T_.fear;
  if(F.enabled){
   if(best.unit.entity?.resistsFear)h.lastEvent+=' · resists fear';
   else if(h.fearCooldown>0||(h.fearUnit&&h.fearUnit.entity?.fear))h.lastEvent+=' · fear on cooldown';
   else if(canFear(best.unit.entity)){startFear(best.unit.entity,h.root.position,F.duration,F.speedScale);h.fearUnit=best.unit;h.fearCooldown=F.cooldown;h.stats.fear=(h.stats.fear||0)+1;h.lastEvent+=' · fleeing';}
  }
 }
 // --- mist step (Shift): short invulnerable dash that preserves the current movement form.
 startMist(){
  const h=this.hero,M=VAMPIRE.mist;
  if(h.mistCooldown>0||h.mist||h.diving||(h.biting&&!h.latched)||h.fuel<M.cost){return;}
  if(h.latched){this.unlatch(false);h.form='air';}
  h.harpoonCharge=0;h.harpoonHoldTime=0;h.harpoonRelease=0;this.harpoonWasHeld=false;h.hideHarpoonCharge();h.bombCharge=0;
  h.spendFuel(M.cost);
  const k=this.keys,f=Number(k.has('KeyW'))-Number(k.has('KeyS'))+this.stick.value.y,r=Number(k.has('KeyD'))-Number(k.has('KeyA'))+this.stick.value.x;
  const dir=(f||r)?new T.Vector3(Math.sin(this.yaw)*f-Math.cos(this.yaw)*r,0,Math.cos(this.yaw)*f+Math.sin(this.yaw)*r).normalize():this.aimDirection();
  const fromGround=h.form==='ground';
  dir.y=fromGround?0:T.MathUtils.clamp(dir.y,-.3,.3);dir.normalize();
  sfx.play('vampireMist',{at:h.root.position});h.mist={age:0,dir,perfect:false,fromGround,fromForm:h.form};h.invuln=true;h.mistCooldown=M.cooldown;h.biting=false;h.stats.mist++;h.lastEvent='mist step';
  h.stagger=0;
 }
 mistStep(dt){
  const h=this.hero,M=VAMPIRE.mist,p=h.root.position,m=h.mist;
  m.age+=dt;
  if(m.age<=M.time){
   const next=p.clone().addScaledVector(m.dir,M.distance/M.time*dt),floor=this.surface(next.x,next.z,p.y);
   if(m.fromGround)next.y=floor;else if(next.y<floor+1)next.y=floor+1;p.copy(next);
  }
  this.orient(m.dir,dt);
  if(!h.bat&&!m.fromGround)h.visual.rotation.set(1.1,Math.atan2(m.dir.x,m.dir.z),0,'YXZ');
  if(m.age>=M.invulnTime)h.invuln=false;
  if(m.age>=M.time){h.mist=null;h.heading.copy(m.dir);if(!m.fromGround)h.speed=M.exitSpeed;h.lastEvent='mist dash complete';}
 }
 // --- blood bomb ultimate (hold R in flight, release to drop): glow while charging, reticle on the ground.
 bombCost(c){const B=VAMPIRE.bomb;return B.scaleCostWithCharge?T.MathUtils.lerp(B.minCost,B.maxCost,c):B.flatCost;}
 bombStep(dt){
  const h=this.hero,B=VAMPIRE.bomb,held=this.keys.has('KeyR')&&h.form==='air'&&!h.diving&&!h.mist&&h.fuel>=(B.scaleCostWithCharge?B.minCost:B.flatCost)&&!h.bombLocked;
  if(!this.keys.has('KeyR'))h.bombLocked=false;
  const fx=h.fx;
  if(held){
   // Charge, capped by what the fuel can pay for.
   const afford=B.scaleCostWithCharge?T.MathUtils.clamp((h.fuel-B.minCost)/(B.maxCost-B.minCost),0,1):1;
   h.bombCharge=Math.min(afford,h.bombCharge+dt/B.chargeTime);
   const c=h.bombCharge,p=h.root.position;
   fx.charge.visible=true;fx.charge.position.set(p.x,p.y+1.2,p.z);fx.charge.scale.setScalar(1.2+c*1.6);fx.charge.material.opacity=.25+.5*c;
   const g=this.bombTarget();fx.reticle.visible=true;fx.reticle.position.copy(g);fx.reticle.scale.setScalar(T.MathUtils.lerp(B.minRadius,B.maxRadius,c));
   h.lastEvent=`charging bomb ${(c*100).toFixed(0)}% cost ${this.bombCost(c).toFixed(0)}`;
   return;
  }
  if(!(h.harpoonCharge>0))h.hideHarpoonCharge();fx.reticle.visible=false;
  if(h.bombCharge>0){
   const c=h.bombCharge;h.bombCharge=0;
   if(h.form==='air'&&this.keys.has('KeyR')===false&&c>.03){
    h.spendFuel(this.bombCost(c));
    const p=h.root.position,mesh=new T.Mesh(fx.bombGeo,fx.bombMat);mesh.position.set(p.x,p.y+1,p.z);mesh.scale.setScalar(1+c);this.scene_add(mesh);
    const from=mesh.position.clone(),aim=this.bombTarget(),dir=aim.clone().sub(from).normalize();
    sfx.play('vampireCast',{at:from,rate:1.15-c*.35});h.bombs.push({mesh,target:aim,vel:dir.multiplyScalar(B.speed),radius:T.MathUtils.lerp(B.minRadius,B.maxRadius,c),damage:T.MathUtils.lerp(B.minDamage,B.maxDamage,c)});
    h.stats.bomb++;h.lastEvent=`bomb away (cost ${this.bombCost(c).toFixed(0)})`;
   }else if(this.keys.has('KeyR')&&h.form==='air')h.bombLocked=true;
  }
 }
 scene_add(mesh){this.hero.scene.add(mesh);}
 // Ground point the reticle sits on: where the crosshair ray (from the chest along the camera aim) first meets a surface.
 bombTarget(){
  const h=this.hero,B=VAMPIRE.bomb,o=this.chest(),d=this.aimDirection(),p=new T.Vector3();
  for(let t=2;t<=B.maxRange;t+=2){
   p.copy(o).addScaledVector(d,t);
   for(const u of h.robots()){const n=h.nearestShape(u,p);if(n&&n.dist<=4.5)return n.point;}
   const floor=this.surface(p.x,p.z,p.y+2);if(p.y<=floor+.2)return new T.Vector3(p.x,floor+.15,p.z);
  }
  p.copy(o).addScaledVector(d,B.maxRange);return new T.Vector3(p.x,this.surface(p.x,p.z,p.y)+.15,p.z);
 }
 refreshHud(){
  const h=this.hero,F=VAMPIRE;
  this.fuelBar.style.width=`${100*h.fuel/F.fuel.max}%`;
  this.output.textContent=`${h.form==='air'?(h.diving?'DIVE':h.gliding?'GLIDE':'AIR'):h.form==='falling'?'LANDING':h.perched?'PERCHED':'GROUND'} · Blood ${Math.round(h.fuel)}`;
  this.updatePounceCameraLean();
  this.debug.textContent=`form   ${h.form}${h.diving?' (dive)':''}${h.gliding?' (glide)':''}\nfuel   ${h.fuel.toFixed(1)}/${F.fuel.max}\nspeed  ${h.speed.toFixed(1)}\nalt    ${(h.root.position.y-this.surface(h.root.position.x,h.root.position.z,h.root.position.y)).toFixed(1)}\nperch  ${h.perched?'yes':'no'}  vision ${h.predatorVision?'on':'off'}\nstagger ${h.stagger.toFixed(2)}\ncd tag ${h.tagCooldown.toFixed(1)} mist ${h.mistCooldown.toFixed(1)}  tags ${h.tags.size}\nfear ${h.fearUnit?.entity?.fear?h.fearUnit.entity.fear.remaining.toFixed(1)+'s':'-'} cd ${h.fearCooldown.toFixed(1)}\npounce ${h.pounceCooldown.toFixed(1)}s  chain ${h.chainCount}  combo ${h.comboIdx}  bite ${h.biting?'on':'off'}\nharpoon ${((h.harpoonCharge||0)/F.harpoon.maxCharge*100).toFixed(0)}% cd ${h.harpoonCooldown.toFixed(1)}  bomb ${(h.bombCharge*100).toFixed(0)}%\nevent  ${h.lastEvent}`;
 }
}
