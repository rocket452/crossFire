import * as THREE from './vendor/three.module.js';
import {TargetAwareness,coverBlocked} from './target-awareness.js?v=r378x';
import {PYROCLAST} from './pyroclast-config.js?v=wave-1';
import {buildPyroclast} from './pyroclast-model.js?v=r378x';
import {PyroclastFX,FlameTornado,flame,meteorTail,fireballTail,FIRE} from './pyroclast-fx.js?v=r378x';
import {MeteorShowerFX} from './pyroclast-meteor-fx.js?v=r378x';
import {glowBillboard} from './lightning-kit.js?v=r378x';
import {PyroclastRig} from './pyroclast-rig.js?v=pyro-4';
import {applyTexturedPyroclast} from './pyroclast-textured.js?v=pyro-4';
import {PyroclastJets} from './pyroclast-jets.js?v=r378x';
import {modelOptions} from './model-options.js?v=r378x';
import {sfx} from './sfx.js?v=rocket-2';
import {PyroclastDuel} from './pyroclast-duel.js?v=scroll-1';

const moteGeometry=new THREE.SphereGeometry(1,6,4);
const UP=new THREE.Vector3(0,1,0),_vA=new THREE.Vector3(),_vB=new THREE.Vector3(),_vC=new THREE.Vector3();
// Horizontal clearance kept from building footprints while flying (he is ~4.5 m wide with the cape spread).
const FLIGHT_RADIUS=2.2;
const ease=t=>t*t*(3-2*t);

// Flying flame supervillain for Combat Testing. Registers one damage unit with head/torso/leg
// shapes, cycles three attacks and hurts heroes through their existing receiveEyeHit reaction.
const ARENA_BOUNDS=Object.freeze({minX:-105,maxX:105,minZ:-105,maxZ:105});
export class Pyroclast {
 get isBoss(){return true;}// bosses: a vampire lunge drains 2 s, then backflips off
 // Elites and bosses ignore tag fear (see enemy-fear.js).
 get resistsFear(){return true;}
 constructor(scene,damage,options={},config=PYROCLAST){
  Object.assign(this,{scene,damage,options,config,id:'evac-raider-pyroclast',type:'pyroclast',evac:true});
  this.model=buildPyroclast(config.height);
  // The user-supplied textured body (private asset) replaces the rigid parts when it is loaded.
  if(options.texturedModel)try{applyTexturedPyroclast(this.model,options.texturedModel,config.height);this.setModelLook(modelOptions.get('pyroclast'));}catch(e){console.warn('Pyroclast textured body unavailable:',e.message);}
  this.rig=new PyroclastRig(this.model);this.root=this.model.root;this.root.visible=false;scene.add(this.root);
  this.fx=new PyroclastFX(scene);this.fx.setEnabled(false);this.jets=new PyroclastJets(scene,config.height/5.4);this.meteorFX=new MeteorShowerFX(this.fx);
  this.tornadoPool=Array.from({length:config.tornadoes.count},()=>new FlameTornado(this.fx.group,config.tornadoes));
  // Fireball art pool: hot spinning magma orb, halo, flames, and a blazing tail.
  this.fireballCoreGeo=new THREE.IcosahedronGeometry(config.fireballs.radius*.52,1);
  this.fireballCoreMat=new THREE.MeshBasicMaterial({color:FIRE.hot});
  this.fireballArt=Array.from({length:config.fireballs.count+1},()=>{
   const g=new THREE.Group();g.visible=false;this.fx.group.add(g);
   const halo=glowBillboard(FIRE.orange,6),core=glowBillboard(FIRE.hot,8);halo.scale.setScalar(config.fireballs.radius*4.4);core.scale.setScalar(config.fireballs.radius*2.05);
   const orb=new THREE.Mesh(this.fireballCoreGeo,this.fireballCoreMat);
   const tail=fireballTail(config.fireballs.radius*4.2,config.fireballs.radius*.78);
   const flames=[0,1,2,3].map(i=>{const f=flame(config.fireballs.radius*2.2,config.fireballs.radius*2.6,{speed:6.5});f.position.set((i%2-.5)*.6,-config.fireballs.radius*.9,(i>>1)-.5);g.add(f);return f;});
   g.add(orb,tail,halo,core);return {group:g,orb,tail,halo,core,flames};
  });
  // Charge-up fireball in the hand and a body aura.
  this.charge=this.fireballArt.pop();this.charge.tail.visible=false;
  // Start the held flames inside the orb so the growing meteor leaves his
  // face and raised arms visible. Travelling fireballs keep their full trail.
  this.charge.flames.forEach((fl,i)=>{
   fl.position.y=config.fireballs.radius*(-.23+.055*i);
   fl.scale.x*=.57;fl.scale.y*=.72;
   fl.material.uniforms.intensity.value=.68;
  });
  // Embers that stream into his hands while he gathers fire for the fireball combo.
  this.motes=Array.from({length:90},()=>{const m=new THREE.Mesh(moteGeometry,new THREE.MeshBasicMaterial({color:0xff8a2a,transparent:true,opacity:.9,blending:THREE.AdditiveBlending,depthWrite:false,toneMapped:false}));m.visible=false;m.frustumCulled=false;scene.add(m);return {mesh:m,age:0,life:1,from:new THREE.Vector3(),hand:'L',on:false};});this.moteCursor=0;
  // The body aura and head glow are gone: he flies on boot and hand jets (see pyroclast-jets.js).
  this.aura=glowBillboard('#ff5a14',3);this.aura.visible=false;this.fx.group.add(this.aura);
  this.headGlow=glowBillboard('#ffb12c',4);this.headGlow.visible=false;this.fx.group.add(this.headGlow);
  this.meteorArt=Array.from({length:10},()=>{
   const g=new THREE.Group();g.visible=false;this.fx.group.add(g);
   const rock=this.meteorFX.rock(1.9);
   const glow=glowBillboard(FIRE.orange,6);glow.scale.setScalar(9);glow.material.uniforms.opacity.value=.8;const hot=glowBillboard(FIRE.yellow,7);hot.scale.setScalar(4.2);
   const trail=meteorTail(22,2.1);
   g.add(rock,glow,hot,trail);return {group:g,rock,trail};
  });
  // The duel kit (Heat, burnout, Flare Dash) is on only when the config carries `duel` (Mission 3). Without it nothing below changes.
  this.duel=config.duel?new PyroclastDuel(config.duel):null;this.duelActive=true;
  this.tmp=new THREE.Vector3();this.reset();
 }
 // ---- lifecycle --------------------------------------------------------
 reset(){this._aware?.reset();
  this.damage.units=this.damage.units.filter(u=>u.entity!==this);this.combatUnit=null;
  this.spawned=false;this.mode='inactive';this.root.visible=false;this.fx.clear();this.fx.setEnabled(false);this.jets?.clear();
  for(const t of this.tornadoPool)t.root.visible=false;for(const a of [...this.fireballArt,this.charge,...this.meteorArt])a.group.visible=false;
  this.aura.visible=this.headGlow.visible=false;this.meteorFX?.clear();this.hideMotes();
  this.fireballs=[];this.tornadoes=[];this.meteors=[];this.pendingMeteors=[];this.hitClock=new Map();this.tornadoWarns=[];this.tornadoSpots=null;this.tornadoFocus=null;
  this.velocity=new THREE.Vector3();this.goal=new THREE.Vector3();this.time=0;this.retarget=0;this.orbitAngle=Math.random()*Math.PI*2;
  this.state={name:'idle',t:0,duration:0};this.cycleIndex=0;this.goalSpot=null;this.goalClock=0;this.stunRemaining=0;this.overheatLeft=0;this.deathTime=0;
  this.stats={fireballs:0,tornadoes:0,meteors:0,heroHits:0,explosions:0,attacks:0};this.target=null;
  this.nextHand='R';this.lastThrow=null;this.prevHealth=null;this.flinchClock=0;this.recoil=0;this.reigniteClock=0;this.enraged=false;this.rig?.reset();
  this.clearTrail();this.clearFinaleFires();this.clearShockwaves();this.scriptedDash=null;this.duel?.reset();this.duelHealth=null;
 }
 spawn(position=this.config.spawn){
  this.reset();
  this.root.position.set(position.x,position.y,position.z);this.goal.copy(this.root.position);
  this.combatUnit=this.damage.add(this.id,'robot',this,this.config.health);
  this.spawned=true;this.mode='flying';this.root.visible=true;this.fx.setEnabled(true);this.aura.visible=this.headGlow.visible=false;
  this.state={name:'pause',t:0,duration:this.config.openingDelay};this.sync();
 }
 get dead(){return this.mode!=='flying';}
 recordHit(){}
 noticeDamageFrom(){}
 // After the final meteor he spends himself: he sinks to just above the street, stunned and smoking, for overheat.seconds.
 hideMotes(){for(const m of this.motes||[]){m.on=false;m.mesh.visible=false;}}
 // Fire gathering at both hands: embers spawn in a ring around each hand and spiral in, quickening as the windup ends.
 updateMotes(dt,gather,k){
  const M=this.config.fireballs.gather;
  if(gather&&this.mode==='flying'){for(const hk of ['L','R']){if(Math.random()<dt*M.rate*(.4+.6*k)){const m=this.motes[this.moteCursor];this.moteCursor=(this.moteCursor+1)%this.motes.length;const a=Math.random()*Math.PI*2,e=(Math.random()-.3)*1.1,r=M.radius*(.6+.5*Math.random());m.from.set(Math.cos(a)*Math.cos(e),Math.sin(e),Math.sin(a)*Math.cos(e)).multiplyScalar(r);m.hand=hk;m.age=0;m.life=M.life*(.7+.5*Math.random());m.on=true;m.mesh.visible=true;}}}
  for(const m of this.motes){if(!m.on)continue;m.age+=dt;const u=m.age/m.life;if(u>=1||this.mode!=='flying'){m.on=false;m.mesh.visible=false;continue;}const e=u*u,hp=this.handPosition(m.hand);m.mesh.position.copy(hp).addScaledVector(m.from,1-e);m.mesh.scale.setScalar(.13*(1-.6*u));m.mesh.material.opacity=.9*Math.min(1,u*6)*(1-.3*u);}
 }
 setEnraged(flag){this.enraged=!!flag;if(this.duel)this.duel.enraged=this.enraged;}
 overheat(){const o=this.config.overheat;this.overheatLeft=o.seconds;this.stunRemaining=Math.max(this.stunRemaining,o.seconds);this.stats.overheats=(this.stats.overheats||0)+1;this.options.onEvent?.('Pyroclast has overheated!');}
 stun(seconds){this.stunRemaining=Math.max(this.stunRemaining,seconds*this.config.stunScale);}
 modifyDamage(power,point,part){return (part==='head'?power*1.5:power)*(this.duel?.damageScale()??1);}   // burned out: he takes extra
 aimPoint(){return this.model.parts.torso.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0,.4*this.model.scale,0));}
 destroy(){
  if(this.mode!=='flying')return;
  this.mode='dying';this.deathTime=0;this.state={name:'dying',t:0,duration:this.config.deathSeconds};
  if(this.combatUnit){this.combatUnit.alive=false;this.combatUnit.shapes=[];}
  this.charge.group.visible=false;this.clearTornadoWarnings();this.hideMotes();
  this.options.onEvent?.('Pyroclast is falling!');
 }
 // ---- hit shapes -------------------------------------------------------
 sync(){
  if(!this.combatUnit)return;
  this.root.updateMatrixWorld(true);
  if(!this.combatUnit.alive){this.combatUnit.shapes=[];return;}
  const S=this.model.scale,P=this.model.parts,q=this.root.quaternion.clone(),old=this.combatUnit.shapes;
  const shape=(part,node,offset,half)=>{const center=node.localToWorld(new THREE.Vector3(...offset));return {part,center,half:new THREE.Vector3(...half).multiplyScalar(S),rotation:q.clone(),previousCenter:old.find(s=>s.part===part)?.center||center};};
  const H=this.model.hitShapes;this.combatUnit.shapes=H?H.map(([part,joint,offset,half])=>shape(part,P[joint],offset,half)):[shape('head',P.head,[0,.08,0],[.17,.2,.17]),shape('torso',P.torso,[0,.22,0],[.3,.34,.2]),shape('legs',P.pelvis,[0,-.45,0],[.2,.5,.15])];
 }
 // Looks: 'textured' (the supplied body, when it loaded) or 'original' (the rigid-part model).
 setModelLook(value){const t=this.model.textured;if(!t)return 'original';t.set(value!=='original');return value==='original'?'original':'textured';}
 get texturedAvailable(){return !!this.model.textured;}
 // ---- helpers ----------------------------------------------------------
 // Heroes out of sight for 15 s are forgotten (see target-awareness.js).
 targets(){return this.aware().filter((this.options.getTargets?.()||[]).filter(u=>u.alive&&u.shapes?.length));}
 aware(){return this._aware??=new TargetAwareness({blocked:coverBlocked((a,b,o,r)=>this.options.trace?.(a,b,o,r),this.id),origin:()=>({x:this.root.position.x,y:this.root.position.y+Math.max(2,this.config.eyeHeight||0),z:this.root.position.z})});}
 // Targets are heroes (Vector3 centres) or army units (plain {x,y,z} centres): always hand back a Vector3.
 heroPosition(u){const c=u.shapes[0].center;return c.isVector3?c:new THREE.Vector3(c.x,c.y,c.z);}
 pickTarget(){
  const list=this.targets();if(!list.length)return null;
  const active=list.find(u=>u.entity?.active);if(active)return active;
  return list.reduce((a,b)=>a.shapes[0].center.distanceToSquared(this.root.position)<b.shapes[0].center.distanceToSquared(this.root.position)?a:b);
 }
 ground(x,z){const p=this.options.rainLanding?.(x,z);return p?p.y:0;}
 // Street level under a point — never a rooftop. Flight is kept off roofs so crossing a building never snaps him
 // up onto it; `ground` still returns rooftops for where attacks and ragdoll landings meet the world.
 street(x,z){const g=this.options.groundHeight?.(x,z);return Number.isFinite(g)?g:0;}
 // Building footprints the flight must not pass through (axis-aligned boxes with a `top`).
 boxes(){return this.options.getBuildingBoxes?.()||[];}
 // A footprint blocks only while the flight level is below its roof: with a rooftop goal above it he climbs over.
 blockedAt(x,z,boxes,ceiling=this.goal.y){
  for(const b of boxes){if(ceiling>=(b.top??Infinity))continue;
   if(x>b.minX-FLIGHT_RADIUS&&x<b.maxX+FLIGHT_RADIUS&&z>b.minZ-FLIGHT_RADIUS&&z<b.maxZ+FLIGHT_RADIUS)return true;}
  return false;
 }
 // Steer round a building rather than climbing onto it: keep the clear heading closest to the one we want.
 steer(want){
  const boxes=this.boxes(),flat=Math.hypot(want.x,want.z);if(!boxes.length||flat<.05)return want;
  const p=this.root.position,base=Math.atan2(want.x,want.z);
  for(const off of [0,.35,-.35,.7,-.7,1.05,-1.05,1.45,-1.45,1.85,-1.85,2.25,-2.25]){
   const a=base+off;
   if([6,12,18].every(r=>!this.blockedAt(p.x+Math.sin(a)*r,p.z+Math.cos(a)*r,boxes))){want.x=Math.sin(a)*flat;want.z=Math.cos(a)*flat;break;}
  }
  return want;
 }
 // Safety net: if he is already inside a footprint (spawn, zip or a tight corner), slide him out sideways and drop
 // the inward velocity instead of lifting him onto the roof.
 slideOutOfBuildings(p){
  const boxes=this.boxes();if(!boxes.length)return;
  for(const b of boxes){
   if(p.y>=(b.top??Infinity)-1)continue;
   if(p.x<=b.minX-FLIGHT_RADIUS||p.x>=b.maxX+FLIGHT_RADIUS||p.z<=b.minZ-FLIGHT_RADIUS||p.z>=b.maxZ+FLIGHT_RADIUS)continue;
   const left=p.x-(b.minX-FLIGHT_RADIUS),right=(b.maxX+FLIGHT_RADIUS)-p.x,back=p.z-(b.minZ-FLIGHT_RADIUS),front=(b.maxZ+FLIGHT_RADIUS)-p.z;
   const m=Math.min(left,right,back,front);
   if(m===left){p.x=b.minX-FLIGHT_RADIUS;if(this.velocity.x>0)this.velocity.x=0;}
   else if(m===right){p.x=b.maxX+FLIGHT_RADIUS;if(this.velocity.x<0)this.velocity.x=0;}
   else if(m===back){p.z=b.minZ-FLIGHT_RADIUS;if(this.velocity.z>0)this.velocity.z=0;}
   else{p.z=b.maxZ+FLIGHT_RADIUS;if(this.velocity.z<0)this.velocity.z=0;}
  }
 }
 hurtHeroes(point,radius,power,{knock=10,lift=6,key=null,interval=0,ragdoll=false}={}){
  let hits=0;
  for(const u of this.targets()){
   const c=this.heroPosition(u);if(c.distanceTo(point)>radius+.6)continue;
   const h=u.entity;if(!h||h.isDamageProtected?.())continue;
   if(key){const id=key+':'+u.id,next=this.hitClock.get(id)||0;if(this.time<next)continue;this.hitClock.set(id,this.time+interval);}
   // options.heroPowerScale turns attack power into hero damage where heroes have hit points (City Liberation, Mission 3).
   if(h.receiveEyeHit?.(point,power*(this.options.heroPowerScale??1))===false)continue;hits++;this.stats.heroHits++;
   const away=c.clone().sub(point).setY(0);if(away.lengthSq()<1e-4)away.set(Math.random()-.5,0,Math.random()-.5);
   away.normalize().multiplyScalar(knock);away.y=lift;(h.motion?.body||h.motion)?.applyKnockback?.(away,{duration:.5,drag:1.6});
   if(ragdoll)h.knockdown?.(away.clone());   // a direct finale hit knocks the hero down into a ragdoll
  }
  return hits;
 }
 impactWorld(point,radius,hit,power=26){this.options.onImpact?.(point,radius,hit||null,power);}
 // ---- attacks ----------------------------------------------------------
 beginAttack(name){
  const c=this.config[name];const windup=this.enraged&&name==='fireballs'?c.windup*.8:c.windup;this.stats.attacks++;this.attack=name;this.state={name:'windup',t:0,duration:windup};this.duel?.spend(name);
  if(name==='meteors'){this.meteorQueue=[];{const pumps=Math.max(1,Math.round(c.spawnSeconds/c.pumpPeriod)),per=Math.max(1,Math.round(c.count/pumps));for(let i=0;i<c.count;i++)this.meteorQueue.push(Math.min(pumps-1,Math.floor(i/per))*c.pumpPeriod+c.pumpPeriod*.45+(c.pumpApexLag||0));}this.finaleSpawned=false;this.finaleSlammed=false;this.pumpSparked=-1;
   // A burning rift tears open high above the target area; every meteor falls out of it.
   const focus=this.target||this.pickTarget(),hero=focus?this.heroPosition(focus):this.root.position;
   const center=hero.clone().lerp(this.root.position,.35);center.y=this.ground(hero.x,hero.z)+c.riftHeight;this.meteorFX.openRift(center,c.riftRadius);}
  if(name==='tornadoes'){this.clearTornadoWarnings();this.tornadoSpots=this.planTornadoSpots();this.tornadoWarns=this.tornadoSpots.map(p=>this.fx.decal('warn',p,c.radius,c.windup+.5));}
  this.fired=0;if(name==='fireballs'){this.nextHand='R';this.lastThrow=null;}
 }
 handPosition(key='R'){return this.model.parts['hand'+key].localToWorld(new THREE.Vector3(0,-.11,-.05));}
 launchFireball(){
  const c=this.config.fireballs,t=this.target||this.pickTarget();if(!t)return;
  const hand=this.nextHand||'R',from=this.handPosition(hand),to=this.heroPosition(t).clone();
  const v=t.entity?.motion?.velocity;if(v)to.add(new THREE.Vector3(v.x||0,0,v.z||0).multiplyScalar(c.lead*from.distanceTo(to)/c.speed));
  const art=this.fireballArt.find(a=>!a.group.visible);if(!art)return;
  art.group.visible=true;art.group.position.copy(from);
  this.fireballs.push({art,target:t,position:from.clone(),velocity:to.sub(from).normalize().multiplyScalar(c.speed),life:c.life,closest:Infinity});
  this.stats.fireballs++;this.fx.kit.glow(from,{size:4.4,life:.26,grow:1.15,color:FIRE.hot,peak:.9});this.fx.flash(from,.65);
  this.fx.kit.spark?.(from,14,7,1.5,{life:.38,size:.12,sizeSpread:.14,gravity:3});
  // The supplied fireball clip is thrown with the projectile and pans with the hand that releases it.
  sfx.play('pyroclastFireball',{at:from,volume:hand==='R'?.9:.8});
  this.lastThrow={hand,time:this.time};this.nextHand=hand==='R'?'L':'R';this.rig.kick('torso',-2.2,0,0);this.rig.kick('pelvis',-1.2,0,0);
 }
 explodeFireball(f,point,hit){
  const c=this.config.fireballs,g=this.ground(point.x,point.z),radius=c.blastRadius*.75;
  this.fx.explosion(point,radius,{ground:true,groundY:g});
  // A second hot core flash and a broad ground shock ring make ordinary throws read as
  // molten fireballs, with a short ember burst and smoke left hanging over the impact.
  this.fx.explosion(point.clone().add(new THREE.Vector3(0,.7,0)),radius*.82,{ground:false});
  this.fx.decal('shock',_vA.set(point.x,g,point.z),radius*.82,.62);
  this.fx.kit.glow(point,{size:radius*3.4,life:.42,grow:.45,color:FIRE.orange,peak:.72});
  this.fx.kit.spark(point,72,radius*2.6,radius*1.5,{life:.9,lifeSpread:.45,size:.14,sizeSpread:.17,gravity:9});
  this.meteorFX.puffSmoke(point.clone().add(new THREE.Vector3(0,.6,0)),radius*.62,1.4,new THREE.Vector3(0,2,0),{peak:.52,grow:2.5,dark:.55});
  sfx.play('lowFrequency_explosion',{at:point,volume:.68,rate:.92});this.stats.explosions++;
  this.hurtHeroes(point,c.blastRadius,c.power,{knock:14,lift:7});this.impactWorld(point,c.blastRadius*.6,hit,c.buildingPower);
  f.art.group.visible=false;
 }
 // Ring of spots around the hero, nudged off rooftops onto the same street level.
 planTornadoSpots(){
  const c=this.config.tornadoes,focus=this.target||this.pickTarget();
  const center=focus?this.heroPosition(focus).clone():this.root.position.clone(),floor=this.ground(center.x,center.z),base=Math.random()*Math.PI*2,spots=[];
  for(let i=0;i<c.count;i++){
   let pick=null;
   for(const r of [c.spawnRadius,c.spawnRadius*.75,c.spawnRadius*1.3])for(const off of [0,.3,-.3,.6,-.6,.9,-.9]){
    if(pick)break;const a=base+i*Math.PI*2/c.count+off;
    const x=THREE.MathUtils.clamp(center.x+Math.cos(a)*r,-110,110),z=THREE.MathUtils.clamp(center.z+Math.sin(a)*r,-110,110),g=this.ground(x,z);
    if(g<1.5||Math.abs(g-floor)<1.5)pick=new THREE.Vector3(x,g,z);
   }
   if(!pick){const a=base+i*Math.PI*2/c.count,x=center.x+Math.cos(a)*c.spawnRadius,z=center.z+Math.sin(a)*c.spawnRadius;pick=new THREE.Vector3(x,this.ground(x,z),z);}
   spots.push(pick);
  }
  this.tornadoFocus=focus;return spots;
 }
 clearTornadoWarnings(){for(const w of this.tornadoWarns||[])if(this.fx.decals.includes(w))this.fx.removeDecal(w);this.tornadoWarns=[];}
 spawnTornadoes(){
  const c=this.config.tornadoes,spots=this.planTornadoSpots(),focus=this.tornadoFocus?.alive?this.tornadoFocus:this.pickTarget();
  this.clearTornadoWarnings();this.tornadoSpots=null;this.rig.kick('torso',4.2,0,0);
  _vA.set(this.root.position.x,this.root.position.y+2,this.root.position.z);
  this.fx.flash(_vA,.75);this.fx.kit.glow(_vA,{size:6.5,life:.32,grow:1.4,color:FIRE.orange,peak:.75});
  sfx.play('pyroclastTornado',{at:this.root.position,priority:true});this.wallAge=0;this.wallFocus=focus;
  {const pc=focus?this.heroPosition(focus):this.root.position;this.wallAway=new THREE.Vector3(this.root.position.x-pc.x,0,this.root.position.z-pc.z);if(this.wallAway.lengthSq()<1e-4)this.wallAway.set(Math.sin(this.root.rotation.y),0,Math.cos(this.root.rotation.y));this.wallAway.normalize();
   const side=new THREE.Vector3(-this.wallAway.z,0,this.wallAway.x);spots.sort((a,b)=>a.clone().sub(pc).dot(side)-b.clone().sub(pc).dot(side));}   // left-to-right, so each funnel takes the slot nearest it and none cross
  spots.forEach((start,i)=>{
   const art=this.tornadoPool[i];if(!art)return;
   const goal=focus?this.heroPosition(focus):this.root.position,heading=Math.atan2(goal.x-start.x,goal.z-start.z);
   art.root.visible=true;art.root.position.copy(start);art.root.scale.setScalar(.2);
   this.tornadoes.push({art,position:start.clone(),heading,target:focus,age:0,wander:Math.random()*6,buildingClock:0,slot:i});this.stats.tornadoes++;
   this.fx.explosion(_vB.set(start.x,start.y+1,start.z),c.radius*1.25,{scorch:false,groundY:start.y});
   this.fx.decal('shock',start,c.radius*1.1,.5);
  });
 }
 // Mild tracking: until just before the rock appears, the finale's landing ring creeps toward its hero (then locks, so a moving hero can still step out).
 // Right before the finale meteor launches, re-read the target's position and aim straight at it.
 snapFinaleToTarget(m){
  const u=m.target;if(!u?.alive||!u.shapes?.length)return;
  const p=this.heroPosition(u);m.landing.x=p.x;m.landing.z=p.z;m.landing.y=this.ground(m.landing.x,m.landing.z);
  m.warn.mesh.position.set(m.landing.x,m.landing.y+.09,m.landing.z);if(m.beam)m.beam.mesh.position.copy(m.landing);
 }
 trackFinale(m,dt){
  const F=this.config.meteors.finale,u=m.target;
  return;   // aim is taken once, at launch (snapFinaleToTarget); the old slow tracking lagged behind a moving player
  if(!u?.alive||!u.shapes?.length||m.age>=m.telegraph-F.lockSeconds)return;
  const p=this.heroPosition(u),dx=p.x-m.landing.x,dz=p.z-m.landing.z,d=Math.hypot(dx,dz);if(d<1e-4)return;
  const step=Math.min(d,F.trackSpeed*dt);m.landing.x=THREE.MathUtils.clamp(m.landing.x+dx/d*step,-110,110);m.landing.z=THREE.MathUtils.clamp(m.landing.z+dz/d*step,-110,110);m.landing.y=this.ground(m.landing.x,m.landing.z);
  m.warn.mesh.position.set(m.landing.x,m.landing.y+.09,m.landing.z);if(m.beam)m.beam.mesh.position.copy(m.landing);
 }
 spawnMeteor(index,finale=false){
  const c=this.config.meteors,F=c.finale,list=this.targets();
  const focus=list.find(u=>u===this.target)||list[index%Math.max(1,list.length)];
  const base=focus?this.heroPosition(focus).clone():this.root.position.clone();
  // Small meteors target the hero's current position. Their warning gives players
  // time to dodge; long velocity leads overshoot sharply when movement changes.
  const spread=finale?0:c.aimSpread,a=Math.random()*Math.PI*2,r=Math.sqrt(Math.random())*spread;
  const x=base.x+Math.cos(a)*r,z=base.z+Math.sin(a)*r;   // meteors have unlimited range: they land wherever the target is
  const landing=new THREE.Vector3(x,this.ground(x,z),z);
  const radius=finale?F.radius:c.radius,telegraph=finale?c.gatherSeconds+.05:c.telegraph,fall=finale?F.fall:c.fall;
  const scale=finale?F.scale:index<3?1.25:.8+Math.random()*.35;
  const warn=this.fx.decal('warn',landing,radius,telegraph+fall+.1);
  const beam=this.meteorFX.beam(landing,radius);
  if(finale){warn.mesh.visible=false;if(beam)beam.mesh.visible=false;} // finale: no telegraph until it launches
  const start=this.meteorFX.rift.visible?this.meteorFX.riftPoint(finale?.1:.6):landing.clone().add(new THREE.Vector3(0,c.startHeight,0));
  this.meteors.push({landing,warn,beam,start,age:0,art:null,target:focus,radius,telegraph,fall,scale,finale,power:finale?F.power:1,buildingPower:finale?F.buildingPower:c.buildingPower});this.stats.meteors++;
 }
 // ---- update -----------------------------------------------------------
 update(dt,time=0){
  if(!this.spawned)return;
  this.time+=dt;this.aware().update(dt);const c=this.config;
  if(this.mode==='dying')this.updateDeath(dt);
  else if(this.mode==='flying'){
   if(this.ragdoll){this.updateRagdoll(dt);if(this.duel&&this.duelActive)this.duelDamage();}else{
   if(this.duel)this.stepDuel(dt);
   const stunned=this.stunRemaining>0||!!this.duel?.burnedOut;this.stunRemaining=Math.max(0,this.stunRemaining-dt);if(this.overheatLeft>0){this.overheatLeft=Math.max(0,this.overheatLeft-dt);this.overheatSmoke(dt);}
   this.retarget-=dt;if(this.retarget<=0||!this.target?.alive){this.target=this.pickTarget();this.retarget=c.flight.retargetSeconds;}
   if(!stunned&&!this.duel?.dash)this.updateBrain(dt);
   this.updateFlight(dt,stunned);}
  }
  this.updateFireballs(dt);this.updateTornadoes(dt);this.updateMeteors(dt);this.updateFinaleFires(dt);this.updateShockwaves(dt);if(this.duel)this.updateTrail(dt);
  this.animate(dt);this.sync();
  if(this.fx.flashLevel<.05){this.fx.flashPos.copy(this.root.position);this.fx.flashPos.y+=c.height*.6;}
  this.fx.baseLight=this.mode==='flying'?90:0;
  this.fx.update(dt);
 }
 // A Thunder Punch at or above ragdoll.minCharge knocks him out of his flight: he is flung, goes limp and tumbles under
 // gravity, bouncing off the ground, then rights himself and resumes. Returns true when it took.
 punchRagdoll(velocity,power=1){
  if(this.mode!=='flying'||this.ragdoll||power<this.config.ragdoll.minCharge)return false;
  const R=this.config.ragdoll;this.ragdoll={t:0,duration:R.seconds*(.8+.4*power),spin:new THREE.Vector3((Math.random()-.5)*9,(Math.random()-.5)*6,(Math.random()-.5)*9)};
  this.velocity.copy(velocity);this.attack=null;this.clearTornadoWarnings();this.tornadoSpots=null;this.state={name:'pause',t:0,duration:1};if(this.duel){this.duel.cancelDash();this.duel.pending=0;}this.rig.flinch(1.5);this.hitFlash=1;this.flinchClock=this.config.flinchCooldown;this.ragdolls=(this.ragdolls||0)+1;
  this.fx.flash(this.root.position.clone().setY(this.root.position.y+this.config.height*.5),.8);return true;
 }
 updateRagdoll(dt){
  const r=this.ragdoll,R=this.config.ragdoll,p=this.root.position,v=this.velocity,b=this.config.bounds||ARENA_BOUNDS;r.t+=dt;
  v.y-=R.gravity*dt;v.x*=1-.8*dt;v.z*=1-.8*dt;p.addScaledVector(v,dt);
  p.x=THREE.MathUtils.clamp(p.x,b.minX,b.maxX);p.z=THREE.MathUtils.clamp(p.z,b.minZ,b.maxZ);
  const floor=this.ground(p.x,p.z)+this.config.height*.35;
  if(p.y<floor){p.y=floor;if(v.y<0){v.y*=-.35;v.x*=.6;v.z*=.6;if(Math.abs(v.y)<2)v.y=0;}}
  const k=Math.max(0,1-r.t/r.duration);this.root.rotation.x+=r.spin.x*dt*k;this.root.rotation.y+=r.spin.y*dt*k;this.root.rotation.z+=r.spin.z*dt*k;
  if(r.t>=r.duration){
   // Right himself: wrap the tumble back to the nearest upright angle (flight then eases him level) and resume.
   for(const axis of ['x','z']){const a=this.root.rotation[axis];this.root.rotation[axis]=Math.atan2(Math.sin(a),Math.cos(a));}
   this.ragdoll=null;this.state={name:'pause',t:0,duration:this.config.pauseSeconds};this.goalSpot=null;this.goalClock=0;
  }
 }
 // ---- duel kit (Mission 3): Heat, burnout, Flare Dash ----------------------
 // Runs every frame while he is flying and not in a ragdoll. The rules live in pyroclast-duel.js; this does the flying and the fire.
 stepDuel(dt){
  const d=this.duel,cu=this.combatUnit;if(!cu)return;
  // The mission switches the kit off while it is moving him around (descent, volcano): no regen, no dash, and a burnout ends.
  if(!this.duelActive){if(d.burnedOut)d.endBurnout();d.cancelDash();d.pending=0;this.duelHealth=cu.health;return;}
  this.duelDamage();
  const t=this.target?.alive&&this.target.shapes?.length?this.heroPosition(this.target):null;
  if(d.step(dt,{distance:t?Math.hypot(t.x-this.root.position.x,t.z-this.root.position.z):Infinity}).burnoutEnded){
   this.state={name:'pause',t:0,duration:this.config.pauseSeconds*.5};this.reigniteClock=.55;
   _vA.set(this.root.position.x,this.root.position.y+this.config.height*.5,this.root.position.z);
   this.fx.flash(_vA,.85);this.fx.explosion(_vA,3.8,{ground:false});this.rig.kick('torso',-3.4,0,0);
   this.options.onEvent?.('Pyroclast has reignited!');
  }
  if(d.dash){this.stepDash(dt);return;}
  // He only thinks about dashing between moves, not in the middle of one.
  const calm=(this.state.name==='pause'||this.state.name==='recover')&&this.stunRemaining<=0&&!d.burnedOut;
  if(!calm){d.pending=0;return;}
  if(d.pending>0){
   d.pending-=dt;
   if(Math.random()<dt*28){_vA.set(this.root.position.x,this.root.position.y+this.config.height*.45,this.root.position.z);this.fx.kit.spark(_vA,2,3.5,.5,{life:.25,size:.12,gravity:-4,spread:1.1});}
   if(d.pending<=0){d.pending=0;const plan=this.planDash(t);if(plan)this.beginDash(plan);else d.dashCooldown=1;}
  }else if(d.wantsDash()){
   d.pending=d.t.dash.reaction;   // the tell: a flare and a lean back before he goes, so a sharp player can see it coming
   _vA.set(this.root.position.x,this.root.position.y+this.config.height*.5,this.root.position.z);
   this.fx.flash(_vA,.55);this.fx.kit.glow(_vA,{size:4.2,life:.32,grow:.9,color:FIRE.yellow,peak:.75});
   this.fx.kit.spark(_vA,12,4,1,{life:.32,size:.12,gravity:-3,spread:.9});this.rig.kick('torso',-2.4,0,0);
  }
 }
 // Damage taken pressures him and builds Heat; filling it is a burnout.
 duelDamage(){
  const cu=this.combatUnit;if(!cu)return;
  if(this.duelHealth!=null&&cu.health<this.duelHealth&&this.duel.hurt(this.duelHealth-cu.health,this.config.health))this.beginBurnout();
  this.duelHealth=cu.health;
 }
 // Where to dash: away from the hero (or strafing off to the side), along a path clear of buildings, ending near his usual orbit distance.
 planDash(t){
  const c=this.duel.t.dash,f=this.config.flight,p=this.root.position,b=this.config.bounds||ARENA_BOUNDS,boxes=this.boxes();
  const away=t?new THREE.Vector3(p.x-t.x,0,p.z-t.z):new THREE.Vector3(-Math.sin(this.root.rotation.y),0,-Math.cos(this.root.rotation.y));
  if(away.lengthSq()<1e-4)away.set(1,0,0);away.normalize();
  const base=Math.atan2(away.x,away.z),orbit=(f.orbitMin+f.orbitMax)/2;let best=null,bestScore=-Infinity;
  for(const off of [0,.6,-.6,1.2,-1.2,1.8,-1.8]){
   const a=base+off,dir=new THREE.Vector3(Math.sin(a),0,Math.cos(a)),end=p.clone().addScaledVector(dir,c.distance);
   if(end.x<b.minX+2||end.x>b.maxX-2||end.z<b.minZ+2||end.z>b.maxZ-2)continue;
   let clear=true;for(let r=3;r<=c.distance+3&&clear;r+=3)if(this.blockedAt(p.x+dir.x*r,p.z+dir.z*r,boxes,p.y))clear=false;
   if(!clear)continue;
   const endDist=t?Math.hypot(end.x-t.x,end.z-t.z):orbit;
   let score=-Math.abs(endDist-orbit)-Math.abs(off)*4;
   if(t&&this.options.visible&&!this.options.visible(new THREE.Vector3(end.x,p.y,end.z),t.clone().add(new THREE.Vector3(0,1.2,0))))score-=15;
   if(score>bestScore){bestScore=score;best=dir;}
  }
  return best;
 }
 beginDash(dir){
  sfx.play('pyroDash',{at:this.root.position});const d=this.duel;d.beginDash(this.root.position,dir);this.stats.dashes=(this.stats.dashes||0)+1;
  _vA.set(this.root.position.x,this.root.position.y+this.config.height*.5,this.root.position.z);
  this.fx.flash(_vA,.95);this.fx.kit.glow(_vA,{size:6,life:.32,grow:1.6,color:FIRE.hot,peak:.9});
  this.fx.kit.spark(_vB.set(this.root.position.x,this.root.position.y+1.2,this.root.position.z),26,8.5,2,{life:.52,size:.16,sizeSpread:.18,gravity:-2});
  this.fx.puff(_vA,2.8,.45,2.2);
  this.rig.kick('torso',3.4,0,0);
 }
 // A mission can send him somewhere with the same Flare Dash look (flash, lean, jet burst, sparks) and the same dash speed
 // as his duel dash. It only draws the dash; the mission moves him. dir is the flat heading.
 beginScriptedDash(dir){
  sfx.play('pyroDash',{at:this.root.position});this.scriptedDash={x:dir.x,z:dir.z};
  _vA.set(this.root.position.x,this.root.position.y+this.config.height*.5,this.root.position.z);
  this.fx.flash(_vA,.95);this.fx.kit.glow(_vA,{size:6,life:.32,grow:1.6,color:FIRE.hot,peak:.9});this.fx.puff(_vA,2.8,.45,2.2);this.rig.kick('torso',3.4,0,0);
 }
 stepScriptedDash(){
  if(!this.scriptedDash)return;
  _vA.set(this.root.position.x,this.root.position.y+this.config.height*.45,this.root.position.z);
  this.fx.kit.spark(_vA,3,5.5,.8,{life:.38,size:.16,sizeSpread:.14,gravity:-1,spread:.7});
  if(Math.random()<.55)this.fx.puff(_vA,2.1,.32,1.6);
 }
 endScriptedDash(){this.scriptedDash=null;}
 // The duel dash's average speed, in metres per second.
 dashSpeed(){const d=this.duel?.t?.dash;return d?d.distance/d.seconds:70;}
 stepDash(dt){
  const d=this.duel,r=d.stepDash(dt);
  _vA.set(this.root.position.x,this.root.position.y+this.config.height*.45,this.root.position.z);
  this.fx.kit.spark(_vA,3,5.5,.8,{life:.38,size:.16,sizeSpread:.14,gravity:-1,spread:.7});
  if(Math.random()<.55)this.fx.puff(_vA,2.1,.32,1.6);
  // Lay the fire trail on the ground under the path, as far as he has flown.
  for(const at of d.patchesDue()){
   const y=this.ground(at.x,at.z),patch=d.addPatch(at.x,y,at.z),c=d.t.dash;
   patch.decal=this.fx.decal('scorch',_vB.set(at.x,y,at.z),c.trailRadius*1.05,c.trailSeconds+.6);
   this.impactWorld(_vB,c.trailRadius,null,c.trailBuildingPower);
   _vB.set(at.x,y+.4,at.z);this.fx.kit.glow(_vB,{size:c.trailRadius*1.9,life:.55,grow:.85,color:FIRE.orange,peak:.68});this.fx.puff(_vB,c.trailRadius*1.15,.62,2.8);
  }
  if(r.burnout)this.beginBurnout();
 }
 // The Heat ran out: whatever he was doing stops, he sputters and drifts down, and he takes extra damage until the timer ends.
 beginBurnout(){
  this.attack=null;this.clearTornadoWarnings();this.tornadoSpots=null;this.meteorQueue=[];this.finaleSpawned=true;
  this.state={name:'pause',t:0,duration:1e9};this.stats.burnouts=(this.stats.burnouts||0)+1;
  _vA.set(this.root.position.x,this.root.position.y+this.config.height*.5,this.root.position.z);
  this.fx.flash(_vA,.9);this.rig.flinch(1.4);this.hitFlash=1;
  this.fx.kit.spark(this.aimPoint(),34,3,2,{life:.85,size:.14,gravity:8,spread:1.5});
  this.meteorFX?.puffSmoke?.(_vA,3.2,1.4,_vB.set(0,2.2,0),{peak:.6,grow:2.2,dark:.8});
  this.options.onEvent?.('Pyroclast has burned out — hit him now!');
 }
 // Fire patches left by the dash hurt a hero standing in them (once per interval however many overlap) and burn out after a few seconds.
 updateTrail(dt){
  const d=this.duel;if(!d.patches.length)return;const c=d.t.dash;
  for(const patch of d.patches){
   const at=new THREE.Vector3(patch.x,patch.y+.5,patch.z),fade=Math.min(1,(patch.life-patch.age)/.8);
   if(fade>0.05){this.fx.kit.spark(at,Math.random()<.5*fade?2:1,c.trailRadius*.8,3,{life:.7,size:.15,sizeSpread:.14,gravity:-2});if(Math.random()<.22*fade)this.fx.puff(at,c.trailRadius*1.1,.5,2);}
   this.hurtHeroes(at,c.trailRadius,c.trailPower,{knock:c.trailKnock,lift:c.trailLift,key:'trail',interval:c.trailInterval});
  }
  d.stepPatches(dt);
 }
 // The final meteor leaves a fire where it landed. It burns until the mission ends (reset clears it) and scorches any hero who touches it.
 igniteFinaleFire(at){
  const F=this.config.meteors.finale.fire,y=this.ground(at.x,at.z),fire={x:at.x,y,z:at.z,radius:F.radius};
  fire.decal=this.fx.decal('scorch',_vB.set(at.x,y,at.z),F.radius*1.15,1e6);(this.finaleFires||=[]).push(fire);
 }
 updateFinaleFires(dt){
  const F=this.config.meteors.finale.fire;if(!this.finaleFires?.length)return;
  for(const f of this.finaleFires){
   for(let i=0;i<F.sparks;i++){const a=Math.random()*Math.PI*2,r=Math.sqrt(Math.random())*f.radius;_vA.set(f.x+Math.cos(a)*r,f.y+.3,f.z+Math.sin(a)*r);this.fx.kit.spark(_vA,1,1.2,3.2,{life:.9,size:.2,sizeSpread:.16,gravity:-3});
    if(Math.random()<F.puffChance){this.fx.puff(_vA,2.4,.9,4);}}
   _vA.set(f.x,f.y+.5,f.z);this.hurtHeroes(_vA,f.radius,F.power,{knock:F.knock,lift:F.lift,key:'finalefire',interval:F.interval});
  }
 }
 // The finale's ground shockwave: a low wall of fire that rolls outward from the crater. It hurts a hero it touches but can be jumped.
 spawnShockwave(at){
  const c=this.config.meteors.finale.shockwave;if(!c)return;
  this.shockGeometry??=new THREE.CylinderGeometry(1,1,1,72,1,true).translate(0,.5,0);
  const mat=new THREE.MeshBasicMaterial({color:0xff7a22,transparent:true,opacity:.8,side:THREE.DoubleSide,depthWrite:false,blending:THREE.AdditiveBlending,toneMapped:false});
  const mesh=new THREE.Mesh(this.shockGeometry,mat);mesh.position.set(at.x,at.y,at.z);mesh.frustumCulled=false;this.scene.add(mesh);
  const core=new THREE.Mesh(this.shockGeometry,new THREE.MeshBasicMaterial({color:0xffe9a8,transparent:true,opacity:.9,side:THREE.DoubleSide,depthWrite:false,blending:THREE.AdditiveBlending,toneMapped:false}));core.scale.set(1,.35,1);mesh.add(core);
  (this.shockwaves||=[]).push({mesh,core,x:at.x,y:at.y,z:at.z,r:c.startRadius,age:0,hit:new Set()});
 }
 updateShockwaves(dt){
  const c=this.config.meteors.finale.shockwave;if(!c||!this.shockwaves?.length)return;
  for(const w of [...this.shockwaves]){
   w.age+=dt;w.r+=c.speed*dt;
   const fade=Math.max(0,Math.min(1,(c.maxRadius-w.r)/(c.maxRadius*.35)));
   const pulse=.1+.9*(.5+.5*Math.sin(w.age*Math.PI*3));
   w.mesh.scale.set(w.r,c.height,w.r);w.mesh.material.opacity=.8*fade*pulse;w.core.material.opacity=.9*fade*pulse;
   for(const u of this.targets()){
    if(w.hit.has(u.id)||!u.alive||!u.shapes?.length)continue;
    const p=this.heroPosition(u),d=Math.hypot(p.x-w.x,p.z-w.z);
    if(Math.abs(d-w.r)>c.thickness*.5+.6)continue;
    if(Math.abs(this.ground(p.x,p.z)-w.y)>c.streetTolerance)continue;   // rooftops and upper floors sit above the wave
    if(p.y-1>w.y+c.height)continue;                                     // jumped clear: the hero's feet are above the wall
    w.hit.add(u.id);
    this.hurtHeroes(_vA.set(w.x,p.y,w.z),d,c.power,{knock:c.knock,lift:c.lift});   // pushed outward, away from the crater
   }
   if(w.r>=c.maxRadius){this.scene.remove(w.mesh);w.mesh.material.dispose();w.core.material.dispose();this.shockwaves.splice(this.shockwaves.indexOf(w),1);}
  }
 }
 clearShockwaves(){for(const w of this.shockwaves||[]){this.scene.remove(w.mesh);w.mesh.material.dispose();w.core.material.dispose();}this.shockwaves=[];}
 clearFinaleFires(){for(const f of this.finaleFires||[])if(f.decal&&this.fx?.decals?.includes(f.decal))this.fx.removeDecal(f.decal);this.finaleFires=[];}
 clearTrail(){if(!this.duel)return;for(const p of this.duel.patches)if(p.decal&&this.fx?.decals?.includes(p.decal))this.fx.removeDecal(p.decal);this.duel.patches=[];}

 updateBrain(dt){
  const c=this.config,s=this.state;s.t+=dt;
  if(s.name==='pause'&&s.t>=s.duration){
   if(!this.duel){this.beginAttack(c.cycle[this.cycleIndex++%c.cycle.length]);return;}
   // Duel: the next attack in the cycle he can pay for; if none, he waits for his Heat to come back.
   const pick=this.duel.pickAttack(c.cycle,this.cycleIndex);
   if(pick){this.cycleIndex+=pick.advance;this.beginAttack(pick.name);}else this.state={name:'pause',t:0,duration:this.duel.t.heat.restSeconds};
   return;
  }
  if(s.name==='windup'&&this.attack==='tornadoes'){
   const prog=Math.min(1,s.t/s.duration);
   for(const w of this.tornadoWarns||[])w.mesh.material.uniforms.progress.value=prog;
   for(const spot of this.tornadoSpots||[])if(Math.random()<dt*16*(.4+prog)){
    const a=this.time*5+spot.x,rad=c.tornadoes.radius*.75;
    _vA.set(spot.x+Math.cos(a)*rad,spot.y+.25,spot.z+Math.sin(a)*rad);
    this.fx.kit.spark(_vA,1,1.6,5.5,{life:.55,size:.11,sizeSpread:.1,gravity:-3});
   }
  }
  if(s.name==='windup'&&s.t>=s.duration){this.state={name:'attack',t:0,duration:this.attackDuration()};if(this.attack==='tornadoes')this.spawnTornadoes();return;}
  if(s.name==='attack'){
   if(this.attack==='fireballs'){const f=c.fireballs,total=this.enraged?f.count+1:f.count;while(this.fired<total&&s.t>=this.fired*f.interval){this.launchFireball();this.fired++;}}
   if(this.attack==='meteors'){while(this.meteorQueue.length&&s.t>=this.meteorQueue[0]){const pump=Math.round((this.meteorQueue.shift()-c.meteors.pumpPeriod*.45-(c.meteors.pumpApexLag||0))/c.meteors.pumpPeriod);if(pump!==this.pumpSparked){this.pumpSparked=pump;this.pumpSpark(pump%2?'R':'L');}this.spawnMeteor(this.fired++);}
    if(!this.meteorQueue.length&&!this.finaleSpawned&&s.t>=c.meteors.spawnSeconds){this.finaleSpawned=true;this.spawnMeteor(this.fired++,true);}
    if(this.finaleSpawned&&!this.finaleSlammed&&s.t>=c.meteors.spawnSeconds+c.meteors.gatherSeconds){this.finaleSlammed=true;this.finaleSlam();}}
   if(s.t>=s.duration){this.state={name:'recover',t:0,duration:c[this.attack].recover};}
   return;
  }
  if(s.name==='recover'&&s.t>=s.duration){const wasMeteors=this.attack==='meteors',wasTornadoes=this.attack==='tornadoes';this.attack=null;const basePause=wasTornadoes&&c.tornadoRecoverPause!=null?c.tornadoRecoverPause:c.pauseSeconds;this.state={name:'pause',t:0,duration:basePause*(this.enraged?.72:1)};if(wasMeteors&&c.overheat)this.overheat();}
 }
 // Hover over open street with a clear view of the target, near the drifting orbit angle.
 chooseSpot(center){
  const f=this.config.flight,chest=center.clone().add(new THREE.Vector3(0,1.2,0));let best=null,bestScore=-Infinity;
  for(let k=0;k<20;k++)for(const r of [f.orbitMin,(f.orbitMin+f.orbitMax)/2,f.orbitMax]){
   const a=this.orbitAngle+k*Math.PI*2/20,x=THREE.MathUtils.clamp(center.x+Math.cos(a)*r,-105,105),z=THREE.MathUtils.clamp(center.z+Math.sin(a)*r,-105,105);
   const g=this.ground(x,z);if(g>1.5)continue;
   const spot=new THREE.Vector3(x,g+f.minAltitude+2,z);if(this.options.visible&&!this.options.visible(spot,chest))continue;
   const turn=Math.abs(Math.atan2(Math.sin(a-this.orbitAngle),Math.cos(a-this.orbitAngle)));
   const score=-turn*3-spot.distanceTo(this.root.position)*.03;
   if(score>bestScore){bestScore=score;best={x,z,ground:g,angle:a};}
  }
  if(best)this.orbitAngle=best.angle;
  return best;
 }
 attackDuration(){const c=this.config,fbCount=this.enraged?c.fireballs.count+1:c.fireballs.count;return this.attack==='fireballs'?fbCount*c.fireballs.interval+.2:this.attack==='meteors'?c.meteors.spawnSeconds+c.meteors.gatherSeconds+c.meteors.slamSeconds+.3:.5;}
 pumpSpark(hand){const p=this.handPosition(hand);this.fx.kit.glow?.(p,{size:1.4,life:.28,grow:1.6,color:FIRE.hot,peak:.9});this.fx.kit.spark(p,16,4,1.2,{life:.45,size:.14,sizeSpread:.1,gravity:-2,spread:.3});this.rig.kick('torso',-.8,0,0);}
 finaleSlam(){const a=this.handPosition('L'),b=this.handPosition('R');_vA.copy(a).add(b).multiplyScalar(.5);this.fx.kit.glow?.(_vA,{size:6,life:.5,grow:2,color:FIRE.hot,peak:1});this.fx.kit.spark(_vA,40,9,2,{life:.8,size:.2,sizeSpread:.15,gravity:6,spread:.6});this.rig.kick('torso',4.2,0,0);}
 overheatSmoke(dt){
  const m=this.meteorFX;if(!m?.puffSmoke)return;const o=this.config.overheat,p=this.root.position;
  if(Math.random()<dt*o.smokeRate){_vA.set(p.x+(Math.random()-.5)*1.4,p.y+this.config.height*(.3+Math.random()*.7),p.z+(Math.random()-.5)*1.4);_vB.set((Math.random()-.5)*.8,1.8+Math.random(),(Math.random()-.5)*.8);m.puffSmoke(_vA,1.6+Math.random(),2.2+Math.random(),_vB,{peak:.5,grow:2.4});}
  if(Math.random()<dt*10){_vA.set(p.x,p.y+this.config.height*.5,p.z);this.fx.kit.spark?.(_vA,2,2.5,.6,{life:.5,size:.1,gravity:-2,spread:1});}
 }
 updateFlight(dt,stunned){
  const f=this.config.flight,p=this.root.position,t=this.target;
  const center=t?this.heroPosition(t):new THREE.Vector3(0,0,60);
  const meteor=this.attack==='meteors'&&this.state.name!=='recover';
  const holding=this.state.name==='windup'||(this.state.name==='attack'&&this.attack==='fireballs');
  if(!holding)this.orbitAngle+=dt*.22;
  const altitude=meteor?f.meteorAltitude:THREE.MathUtils.lerp(f.minAltitude,f.maxAltitude,.5+.5*Math.sin(this.time*.37+1));
  this.goalClock-=dt;if(!holding&&!this.wallActive()&&(this.goalClock<=0||!this.goalSpot)){this.goalSpot=this.chooseSpot(center);this.goalClock=1.4;}
  const behind=this.wallBehindSpot(),spot=behind||this.goalSpot||center;this.goal.set(spot.x,(spot.ground??this.ground(center.x,center.z))+altitude,spot.z);
  const b=this.config.bounds||ARENA_BOUNDS;this.goal.x=THREE.MathUtils.clamp(this.goal.x,b.minX,b.maxX);this.goal.z=THREE.MathUtils.clamp(this.goal.z,b.minZ,b.maxZ);
  const want=this.goal.clone().sub(p);const dist=want.length();
  const burned=!!this.duel?.burnedOut&&this.mode==='flying';
  want.setLength(Math.min(f.maxSpeed*(holding?.35:1),dist*1.2));if(stunned)want.set(0,this.overheatLeft>0?-this.config.overheat.descendSpeed:burned?-Math.max(5.5,(this.config.overheat?.descendSpeed??14)*.45):-1.5,0);else this.steer(want);
  const dv=want.sub(this.velocity),step=f.acceleration*dt;if(dv.length()>step)dv.setLength(step);this.velocity.add(dv);
  if(this.duel?.dash){const v=this.duel.dash.velocity;this.velocity.set(v.x,0,v.z);}   // Flare Dash: the burst replaces the steering
  p.addScaledVector(this.velocity,dt);
  this.slideOutOfBuildings(p);
  // Street floor only: a rooftop under the flight path must not lift him onto it.
  p.y=Math.max(p.y,this.street(p.x,p.z)+(burned?1.8:3));
  // Face the target; lean into motion.
  const look=t?center.clone().sub(p):this.velocity.clone();
  const yaw=Math.atan2(look.x,look.z);let d=yaw-this.root.rotation.y;d=Math.atan2(Math.sin(d),Math.cos(d));this.root.rotation.y+=d*Math.min(1,dt*3);
  const local=this.velocity.clone().applyAxisAngle(UP,-this.root.rotation.y);
  const la=this.jets.accel.clone().applyAxisAngle(UP,-this.root.rotation.y);
  this.root.rotation.x=THREE.MathUtils.lerp(this.root.rotation.x,THREE.MathUtils.clamp(local.z*.03+la.z*.012,-.35,.35),Math.min(1,dt*3));
  this.root.rotation.z=THREE.MathUtils.lerp(this.root.rotation.z,THREE.MathUtils.clamp(-local.x*.026-la.x*.012,-.3,.3),Math.min(1,dt*3));
 }
 updateFireballs(dt){
  const c=this.config.fireballs;
  for(const f of [...this.fireballs]){
   f.life-=dt;const from=f.position.clone();
   // Gentle homing while still closing on the target, so leaping heroes are not trivially dodged.
   const tc=f.target?.alive&&f.target.shapes?.length?this.heroPosition(f.target):null;
   if(tc){const want=tc.clone().sub(f.position),dist=want.length(),dir=f.velocity.clone().normalize();want.normalize();
    if(dir.dot(want)>0){const angle=Math.min(dir.angleTo(want),c.homing*dt);if(angle>1e-5){const axis=dir.clone().cross(want).normalize();if(axis.lengthSq()>.5)f.velocity.applyAxisAngle(axis,angle);}}
    if(dir.dot(want)<=0)f.passed=true;f.closest=Math.min(f.closest,dist);}
   // A fireball that has overshot its target drops into the street rather than climbing away.
   if(f.passed||!tc)f.velocity.y-=c.dropGravity*dt;
   f.position.addScaledVector(f.velocity,dt);
   let hit=this.options.trace?.(from,f.position,this.id,c.radius*.7)||null,point=hit?.point?new THREE.Vector3().copy(hit.point):null;
   const g=this.ground(f.position.x,f.position.z);if(!point&&f.position.y<=g+.2){point=f.position.clone();point.y=g;}
   if(!point){for(const u of this.targets())if(this.heroPosition(u).distanceTo(f.position)<c.radius+1.2){point=f.position.clone();break;}}
   // Proximity fuse: a near miss bursts as it starts to pull away instead of sailing off.
   if(!point&&tc&&f.closest<c.blastRadius*c.fuse&&tc.distanceTo(f.position)>f.closest+.05)point=f.position.clone();
   if(point||f.life<=0){this.explodeFireball(f,point||f.position,hit);this.fireballs.splice(this.fireballs.indexOf(f),1);continue;}
   f.art.group.position.copy(f.position);
   if(f.art.orb){f.art.orb.rotation.x+=dt*11;f.art.orb.rotation.y+=dt*8;}
   if(f.art.tail){_vA.copy(f.velocity).normalize().negate();f.art.tail.quaternion.setFromUnitVectors(UP,_vA);f.art.tail.material.uniforms.time.value=this.time;}
   for(const fl of f.art.flames)fl.material.uniforms.time.value=this.time;
   this.fx.kit.spark(f.position,4,3.5,.6,{life:.52,size:.15,sizeSpread:.16,gravity:2});
   if(Math.random()<.55)this.fx.puff(_vA.copy(f.position).addScaledVector(f.velocity,-.03),c.radius*1.35,.4,1.6);
  }
 }
 // The funnels form a wall between Pyroclast and the hero: a line across the line of sight, closing in slowly, with Pyroclast hovering behind it.
 wallActive(){return this.tornadoes.length>0&&!!this.wallFocus?.alive&&!!this.wallFocus.shapes?.length&&!!this.wallAway;}
 wallGeometry(){
  const c=this.config.tornadoes,pc=this.heroPosition(this.wallFocus),away=this.wallAway,side=new THREE.Vector3(-away.z,0,away.x);
  const dist=THREE.MathUtils.lerp(c.wallDistance,c.wallDistanceEnd,Math.min(1,this.wallAge/c.life));
  return{pc,away,side,dist,center:pc.clone().addScaledVector(away,dist)};
 }
 wallSlot(index,count,g=this.wallGeometry()){const c=this.config.tornadoes;return g.center.clone().addScaledVector(g.side,(index-(count-1)/2)*c.wallSpacing);}
 // Where Pyroclast hovers: on the far side of the wall from the hero.
 wallBehindSpot(){
  if(!this.wallActive())return null;const g=this.wallGeometry(),c=this.config.tornadoes,at=g.pc.clone().addScaledVector(g.away,g.dist+c.wallBehind);
  at.x=THREE.MathUtils.clamp(at.x,-112,112);at.z=THREE.MathUtils.clamp(at.z,-112,112);at.ground=this.ground(at.x,at.z);return at;
 }
 updateTornadoes(dt){
  const c=this.config.tornadoes;
  if(this.tornadoes.length){this.wallAge+=dt;if(this.wallActive()){const pc=this.heroPosition(this.wallFocus),dx=this.root.position.x-pc.x,dz=this.root.position.z-pc.z;if(dx*dx+dz*dz>1){this.wallAway.set(dx,0,dz).normalize();}}}   // the wall always stays between them as the hero circles
  const wall=this.wallActive()?this.wallGeometry():null;
  for(const t of [...this.tornadoes]){
   t.age+=dt;const life=t.age/c.life;if(t.age>=c.life){t.art.root.visible=false;this.tornadoes.splice(this.tornadoes.indexOf(t),1);continue;}
   // Steer toward the assigned hero with a lazy wander so they sweep the street.
   // Every few seconds each funnel rolls a new course: half the time it hunts its hero, otherwise it drifts off in a random direction.
   if(t.nextRoll===undefined||t.age>=t.nextRoll){t.nextRoll=(t.nextRoll??0)+c.redirectSeconds;t.chase=Math.random()<c.chaseChance;t.randomHeading=Math.random()*Math.PI*2;}
   if(wall){
    // Wall mode: slide into this funnel's slot in the line, then hold it as the line creeps toward the hero.
    const slot=this.wallSlot(t.slot,this.tornadoPool.filter((_,i)=>this.tornadoes.some(o=>o.slot===i)).length||this.tornadoes.length,wall),dx=slot.x-t.position.x,dz=slot.z-t.position.z,d=Math.hypot(dx,dz);
    if(d>1e-4){const step=Math.min(d,(d>2?c.formSpeed:c.formSpeed*.6)*dt);t.position.x=THREE.MathUtils.clamp(t.position.x+dx/d*step,-112,112);t.position.z=THREE.MathUtils.clamp(t.position.z+dz/d*step,-112,112);t.heading=Math.atan2(dx,dz);}
   }else{
   const goal=t.target?.alive&&t.target.shapes?.length?this.heroPosition(t.target):this.root.position;
   const want=t.chase?Math.atan2(goal.x-t.position.x,goal.z-t.position.z)+Math.sin(this.time*.9+t.wander)*.35:t.randomHeading;
   let d=want-t.heading;d=Math.atan2(Math.sin(d),Math.cos(d));t.heading+=THREE.MathUtils.clamp(d,-c.turn*dt,c.turn*dt);
   t.position.x=THREE.MathUtils.clamp(t.position.x+Math.sin(t.heading)*c.speed*dt,-112,112);
   t.position.z=THREE.MathUtils.clamp(t.position.z+Math.cos(t.heading)*c.speed*dt,-112,112);}
   t.position.y=0; // street level: never snap onto rooftops
   t.buildingClock-=dt;
   if(t.buildingClock<=0){t.buildingClock=c.buildingInterval;this.impactWorld(t.position,c.radius*.8,null,c.buildingPower);}
   const intensity=Math.min(1,t.age/.6)*Math.min(1,(c.life-t.age)/.8);
   t.art.root.position.copy(t.position);t.art.root.scale.setScalar(.25+.75*Math.min(1,t.age/.6));t.art.update(dt,this.time,intensity);
   this.fx.kit.spark(t.position.clone().add(new THREE.Vector3((Math.random()-.5)*c.radius*2,.3,(Math.random()-.5)*c.radius*2)),2,2.5,9,{life:.9,size:.12,sizeSpread:.14,gravity:-2});
   // Heroes inside the funnel (and below its top) are caught: hurt and thrown upward.
   for(const u of this.targets()){
    const p=this.heroPosition(u),dx=p.x-t.position.x,dz=p.z-t.position.z;
    if(Math.hypot(dx,dz)<c.radius*1.15&&p.y-t.position.y<c.height)this.hurtHeroes(p,.1,1,{knock:4,lift:c.lift,key:'tornado'+this.tornadoPool.indexOf(t.art),interval:c.hitInterval});
   }
  }
 }
 updateMeteors(dt){
  const c=this.config.meteors;
  for(const m of [...this.meteors]){
   m.age+=dt;if(m.finale)this.trackFinale(m,dt);const warnT=Math.min(1,m.age/m.telegraph);m.warn.mesh.material.uniforms.progress.value=warnT;this.meteorFX.setBeam(m.beam,warnT);
   if(m.finale&&m.age>=m.telegraph&&!m.shown){m.shown=true;this.snapFinaleToTarget(m);m.warn.mesh.visible=true;if(m.beam)m.beam.mesh.visible=true;m.warn.mesh.material.uniforms.progress.value=1;}
   if(m.age>=m.telegraph&&!m.art){
    // Lock each ordinary meteor to the hero's position when this rock fires from the rift.
    // Meteors are queued over several seconds, so using spawnMeteor's earlier snapshot made
    // later rocks fall behind a moving hero. The warning remains visible during the fall.
    if(!m.finale&&m.target?.alive&&m.target.shapes?.length){
     const aim=this.heroPosition(m.target);m.landing.set(aim.x,this.ground(aim.x,aim.z),aim.z);
     m.warn.mesh.position.set(m.landing.x,m.landing.y+.09,m.landing.z);if(m.beam)m.beam.mesh.position.copy(m.landing);
    }
    m.art=this.meteorArt.find(a=>!a.group.visible)||null;
    if(m.art){m.art.group.visible=true;m.art.group.scale.setScalar(m.scale);this.fx.kit.glow(m.start,{size:8*m.scale,life:.35,grow:1,color:FIRE.hot,peak:.8});}}
   if(m.art){
    const f=Math.min(1,(m.age-m.telegraph)/m.fall),pos=m.start.clone().lerp(m.landing,f*f);
    m.art.group.position.copy(pos);m.art.rock.rotation.x+=dt*5;m.art.rock.rotation.y+=dt*3;
    const dir=m.start.clone().sub(m.landing).normalize();
    m.art.trail.quaternion.setFromUnitVectors(UP,dir);m.art.trail.material.uniforms.time.value=this.time;
    // Burning trail: sparks, flame puffs and a dark smoke wake behind the rock.
    this.fx.kit.spark(pos,Math.round(5*m.scale),4,.5*m.scale,{life:.7,size:.25,sizeSpread:.25,gravity:-1});
    if(Math.random()<.24)this.meteorFX.puffSmoke(pos.clone().addScaledVector(dir,2.5*m.scale),2*m.scale,1.4,dir.clone().multiplyScalar(2).add(new THREE.Vector3((Math.random()-.5)*2,1,(Math.random()-.5)*2)),{peak:.6,grow:2.4});
    if(Math.random()<.3)this.fx.puff(pos.clone().addScaledVector(dir,1.4*m.scale),1.5*m.scale,.35,1);
   }
   if(m.age>=m.telegraph+m.fall){
    const g=m.landing.y;
    this.fx.explosion(m.landing,m.radius*1.25,{groundY:g,shock:!m.finale});this.stats.explosions++;
    this.meteorFX.impact(m.landing,m.radius,g,{ring:!m.finale});
    if(!m.finale)sfx.play('pyroclastMeteor',{at:m.landing});
    if(m.finale){this.fx.explosion(m.landing.clone().add(new THREE.Vector3(0,3,0)),m.radius*1.65,{ground:false});
     this.spawnShockwave(m.landing);
     this.fx.kit.glow?.(m.landing,{size:m.radius*3,life:.55,grow:1.4,color:FIRE.hot,peak:1});
     this.fx.kit.spark?.(m.landing,48,14,10,{life:1.1,size:.22,sizeSpread:.2,gravity:10,spread:m.radius*.5});
     // The supplied impact clip belongs to the arrival of the last, oversized meteor, so it lands with the blast.
     sfx.play('pyroclastMeteorFinale',{at:m.landing,volume:1,priority:true});}
    this.hurtHeroes(m.landing.clone().add(new THREE.Vector3(0,1,0)),m.radius,m.power,{knock:m.finale?20:12,lift:m.finale?13:9,ragdoll:!!m.finale});
    if(m.finale)this.igniteFinaleFire(m.landing);
    this.impactWorld(m.landing,m.radius*(m.finale?1.1:.8),null,m.buildingPower);if(m.finale)this.impactWorld(m.landing.clone().add(new THREE.Vector3(0,8,0)),m.radius,null,m.buildingPower);
    this.options.onMeteorLand?.(m.landing,!!m.finale);
    if(m.art)m.art.group.visible=false;this.fx.removeDecal(m.warn);this.meteorFX.releaseBeam(m.beam);this.meteors.splice(this.meteors.indexOf(m),1);
   }
  }
  if(this.meteorFX.riftState.target>0&&((!this.meteors.length&&(this.attack!=='meteors'||this.finaleSpawned))||this.mode!=='flying'))this.meteorFX.closeRift();
  this.meteorFX.update(dt);
 }
 updateDeath(dt){
  this.deathTime+=dt;const p=this.root.position;
  this.velocity.y-=14*dt;this.velocity.x*=.98;this.velocity.z*=.98;p.addScaledVector(this.velocity,dt);
  this.root.rotation.z+=dt*2.2;this.root.rotation.x+=dt*1.2;
  if(Math.random()<.6)this.fx.explosion(p.clone().add(new THREE.Vector3((Math.random()-.5)*3,Math.random()*3+1,(Math.random()-.5)*3)),2.2,{ground:false});
  const g=this.ground(p.x,p.z);
  if(this.deathTime>=this.config.deathSeconds||p.y<=g+.3){
   this.fx.explosion(p.clone().setY(g),9);this.options.onDeath?.(p.clone().setY(g+1.5),{large:true});
   this.root.visible=false;this.jets.clear();this.aura.visible=this.headGlow.visible=false;this.mode='dead';this.fx.baseLight=0;
   for(const t of this.tornadoes)t.art.root.visible=false;this.tornadoes=[];
   this.options.onEvent?.('Pyroclast defeated.');
  }
 }
 // ---- procedural animation and persistent fire -------------------------
 animate(dt){
  const P=this.model.parts,s=this.state,t=this.time,a=this.attack,c=this.config;
  // Flinch when damage lands (throttled so sustained fire reads as a stagger, not a seizure).
  const hp=this.combatUnit?.health;this.flinchClock-=dt;this.hitFlash=Math.max(0,(this.hitFlash||0)-dt*3.2);this.recoil=Math.max(0,(this.recoil||0)-dt*3.4);this.reigniteClock=Math.max(0,(this.reigniteClock||0)-dt);
  // Damage flashes him red and makes him flinch, but not again until the flinch cooldown has run out.
  if(this.prevHealth!==null&&hp<this.prevHealth&&this.mode==='flying'&&this.flinchClock<=0){
   const hit=this.prevHealth-hp;
   this.rig.flinch(.35+Math.min(1.15,hit/300));this.flinchClock=c.flinchCooldown;this.hitFlash=1;this.recoil=1;this.flinches=(this.flinches||0)+1;
   // Embers burst off the chest so the recoil reads even when the camera is far from the boss.
   this.fx.kit.spark(this.aimPoint(),12,2.4,1,{life:.5,size:.11,gravity:-3,spread:1.2});
  }
  this.model.flash?.(this.hitFlash);this.model.textured?.flash?.(this.hitFlash);
  this.prevHealth=hp??null;
  // Where the hero is, relative to the head, in body space (root already yaws to face them).
  let look={pitch:.25,yaw:0};const tgt=this.target?.alive&&this.target.shapes?.length?this.heroPosition(this.target):null;
  if(tgt){const l=this.root.worldToLocal(_vA.copy(tgt));const dy=l.y-c.height*.84,flat=Math.hypot(l.x,l.z)||1;look={pitch:THREE.MathUtils.clamp(Math.atan2(-dy,flat),-.6,.9),yaw:THREE.MathUtils.clamp(Math.atan2(l.x,l.z),-.7,.7)};}
  const localVel=_vA.copy(this.velocity).applyAxisAngle(UP,-this.root.rotation.y);
  const fb=c.fireballs,fbTotal=this.enraged?fb.count+1:fb.count,untilNext=s.name==='windup'?s.duration-s.t:s.name==='attack'&&this.fired<fbTotal?this.fired*fb.interval-s.t:Infinity;
  const localAccel=_vB.copy(this.jets.accel).applyAxisAngle(UP,-this.root.rotation.y);
  const burnedOut=!!this.duel?.burnedOut&&this.mode==='flying';
  const dashing=(!!this.duel?.dash||!!this.scriptedDash)&&this.mode==='flying';
  const dashPending=this.mode==='flying'?(this.duel?.pending??0):0;
  const dashDir=this.duel?.dash?.dir||this.scriptedDash,dashLocalDir=dashing&&dashDir?_vC.set(dashDir.x,0,dashDir.z).applyAxisAngle(UP,-this.root.rotation.y):null;
  const reignite=this.mode==='flying'?this.reigniteClock/.55:0;
  const cloth=this.rig.update(dt,{t,meteors:c.meteors,mode:this.ragdoll?'dying':this.mode,state:s,attack:a,volcanoPose:!!this.volcanoPose,stunned:(this.stunRemaining>0||burnedOut)&&this.mode==='flying',
   burnedOut,dashing,dashPending,dashLocalDir,reignite,localVel,localAccel,thrust:this.jets.thrust,look,
   throw:{last:this.lastThrow,next:this.nextHand,untilNext,remaining:a==='fireballs'?fbTotal-this.fired:0}});
  if(this.model.textured?.body.visible)this.model.textured.limitLegs();
  this.model.body.position.y=Math.sin(t*1.7)*c.flight.bob+Math.sin(t*5.3)*.05*this.jets.thrust+this.recoil*.28;this.model.body.position.z=this.recoil*.55;
  this.model.body.rotation.x=-this.recoil*.24;this.model.body.rotation.z=Math.sin(t*.9)*.025+Math.sin(t*2.9)*.012*this.jets.thrust;
  // Fire: crown flares during attacks, Flare Dash, and reignition; dims to smoldering embers when burned out.
  const activeAttack=s.name==='windup'||s.name==='attack';
  const fury=this.mode==='flying'?(dashing||reignite>0?1.45:dashPending>0?1.3:activeAttack?1.28:1):Math.max(0,1-this.deathTime/c.deathSeconds);
  const heatLevel=fury*(burnedOut?.28:this.stunRemaining>0?.52:1);
  this.model.update(t,{heat:heatLevel,flow:cloth.flow,sway:cloth.sway,rim:(.8+.4*fury)*(burnedOut?.4:1)});
  this.model.textured?.updateHeat?.(heatLevel);
  for(const f of this.model.flames){f.material.uniforms.time.value=t;f.material.uniforms.intensity.value=heatLevel;}
  if(burnedOut&&Math.random()<dt*16){
   _vA.set(this.root.position.x+(Math.random()-.5)*1.2,this.root.position.y+c.height*.45,this.root.position.z+(Math.random()-.5)*1.2);
   this.fx.kit.spark(_vA,1,1.2,-1,{life:.45,size:.09,gravity:10});
  }
  // Flight jets: boot jets hold him up, hard direction changes fire a short lateral burst (no body aura, no trail ribbon).
  if(this.mode==='flying'||this.jets.group.visible){
   this.root.updateMatrixWorld(true);const yaw=this.root.rotation.y,fwd=new THREE.Vector3(Math.sin(yaw),0,Math.cos(yaw)),side=new THREE.Vector3(-Math.cos(yaw),0,Math.sin(yaw));
   const boot=k=>P['ankle'+k].localToWorld(new THREE.Vector3(0,-.15,.04));
   this.jets.update(dt,t,{flying:this.mode==='flying',stunned:this.stunRemaining>0||!!this.ragdoll,burnedOut,dashing,fury:heatLevel,velocity:this.velocity,bootL:boot('L'),bootR:boot('R'),handL:this.handPosition('L'),handR:this.handPosition('R'),
    pelvis:P.pelvis.getWorldPosition(this.tmp).clone(),fwd,side,spark:(...args)=>this.fx.kit.spark(...args),
    onBurst:dir=>{const l=dir.clone().applyAxisAngle(UP,-yaw),ax=-l.x,az=-l.z;   // acceleration in body space is opposite the exhaust
     this.rig.kick('torso',az*3.2,0,-ax*3.2);this.rig.kick('head',-az*1.4,0,0);this.rig.kick('hipL',az*2.6,0,0);this.rig.kick('hipR',az*2.6,0,0);
     this.rig.kick(l.x>0?'shoulderL':'shoulderR',0,0,(l.x>0?1:-1)*2.4);this.rig.kick('cape',az*-2,0,0);}});
  }
  // Charge fireball grows in the cocked hand between throws with coalescing ember sparks.
  const mt=c.meteors,gathering=a==='meteors'&&s.name==='attack'&&s.t>=mt.spawnSeconds&&s.t<mt.spawnSeconds+mt.gatherSeconds+.05;
  if(a==='meteors'&&s.name==='attack'&&s.t<mt.spawnSeconds&&this.mode==='flying'){const hk=Math.floor(s.t/mt.pumpPeriod)%2?'R':'L',u=(s.t/mt.pumpPeriod)%1;if(u<.6&&Math.random()<dt*50)this.fx.kit.spark(this.handPosition(hk),1,2,1.6,{life:.3,size:.1,gravity:-2,spread:.15});}
  const charging=a==='fireballs'&&(s.name==='windup'||(s.name==='attack'&&this.fired<fbTotal));
  // Fire Tornado windup: energy gathers in both hands like the volcano spell cast (embers spiral in, glow and sparks swell as the slam nears).
  const tornadoGather=a==='tornadoes'&&s.name==='windup'&&this.mode==='flying',tk=tornadoGather?ease(Math.min(1,s.t/s.duration)):0;
  // The build-up sound runs only through the windup; the moment the tornadoes appear it is released and fades out.
  if(tornadoGather)sfx.loop(this,'pyroTornadoCharge',{at:this.root.position});else sfx.stopLoop(this);
  this.updateMotes(dt,(a==='fireballs'&&s.name==='windup')||tornadoGather,a==='fireballs'&&s.name==='windup'?Math.min(1,s.t/s.duration):tk);
  if(tornadoGather)for(const hand of ['L','R']){const p=this.handPosition(hand);this.fx.kit.glow?.(p,{size:1.2+1.8*tk,life:.2,grow:1.5,color:FIRE.orange,peak:.35+.5*tk});if(Math.random()<dt*(20+60*tk))this.fx.kit.spark(p,2,2.2,-1.4,{life:.4,size:.12,sizeSpread:.1,gravity:-1,spread:.38});}
  this.charge.group.visible=(charging||gathering)&&this.mode==='flying';
  if(this.volcanoPose&&this.mode==='flying')for(const hand of ['L','R']){const p=this.handPosition(hand);this.fx.kit.glow?.(p,{size:2.4,life:.2,grow:1.5,color:FIRE.orange,peak:.8});this.fx.kit.spark(p,2,2.2,-1.4,{life:.4,size:.12,sizeSpread:.1,gravity:-1,spread:.38});}
  if(gathering&&this.charge.group.visible){const g=ease(Math.min(1,(s.t-mt.spawnSeconds)/mt.gatherSeconds));_vA.copy(this.handPosition('L')).add(this.handPosition('R')).multiplyScalar(.5);_vA.y+=.7*g;this.charge.group.position.copy(_vA);this.charge.group.scale.setScalar(.25+1.3*g);if(this.charge.orb){this.charge.orb.rotation.x+=dt*9;this.charge.orb.rotation.y+=dt*13;}this.charge.halo.material.uniforms.opacity.value=.65+.35*Math.sin(t*24)*g;if(Math.random()<dt*60*g)this.fx.kit.spark(_vA,2,2.6,-1.5,{life:.4,size:.1,gravity:-1,spread:1.8});for(const fl of this.charge.flames)fl.material.uniforms.time.value=t;}
  if(this.charge.group.visible&&!gathering){
   const grow=s.name==='windup'?ease(Math.min(1,s.t/s.duration)):.35+.55*Math.min(1,(t-(this.lastThrow?.time??t))/fb.interval);
   const handPos=this.handPosition(this.nextHand);
   this.charge.group.position.copy(handPos);this.charge.group.scale.setScalar(.18+.42*grow);
   if(this.charge.orb){this.charge.orb.rotation.x+=dt*9;this.charge.orb.rotation.y+=dt*13;}
   this.charge.halo.material.uniforms.opacity.value=.65+.35*Math.sin(t*24)*grow;
   if(Math.random()<dt*22*(.4+grow))this.fx.kit.spark(handPos,1,2.2,.4,{life:.24,size:.09,gravity:-2,spread:.55});
   for(const fl of this.charge.flames)fl.material.uniforms.time.value=t;
  }
  for(const art of this.fireballArt)if(art.group.visible)art.halo.material.uniforms.opacity.value=.92;
 }
 diagnostics(){
  return {spawned:this.spawned,mode:this.mode,state:this.state.name,attack:this.attack||null,health:this.combatUnit?.health??0,maxHealth:this.config.health,
   flinches:this.flinches||0,flinchCooldown:this.config.flinchCooldown,flinchClock:+(this.flinchClock||0).toFixed(2),recoil:+(this.recoil||0).toFixed(2),
   position:this.root.position.toArray().map(v=>+v.toFixed(2)),fireballs:this.fireballs.length,tornadoes:this.tornadoes.length,meteors:this.meteors.length,stats:{...this.stats},
   duel:this.duel?{heat:+this.duel.heat.toFixed(1),burnedOut:this.duel.burnedOut,dashing:!!this.duel.dash,patches:this.duel.patches.length,...this.duel.stats}:null};
 }
}
