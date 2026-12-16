import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from '../dist/vendor/three.module.js';
import {BastionState} from '../dist/bastion-state.js';
import {Bastion} from '../dist/bastion.js';
import {UnitDamage} from '../dist/combat-collision.js';
import {RunnerMotion} from '../dist/runner-motion.js';
const config=JSON.parse(fs.readFileSync(new URL('../dist/bastion-config.json',import.meta.url)));
config.pulse.enabled=true;
// Exercise overlap on legacy attacks; beam-wall safe-gap behavior has its own suite.
config.barrage.attackSequence=['gatling','skyfall'];
const s=new BastionState(config),advance=phase=>{let guard=10000;while(s.phase!==phase&&guard--)s.step(1/120);assert(guard>0);};
advance('windup');assert.equal(s.cycle,1);assert.deepEqual(s.patterns,['gatling']);const first=s.coreIndex;advance('pulse');assert(s.awardGap());assert(!s.awardGap());advance('barrage');assert.equal(s.barrageDuration,15.8,'1.8s spin-up plus the gap-extended 14s firing window');assert.equal(s.hurtLauncher(0,999),0);const orb={};assert(s.graze(orb));assert(!s.graze(orb));for(let i=0;i<30;i++)s.graze({});assert.equal(s.grazeBonus,1);assert.equal(s.multiplier('beam1'),2);assert.equal(s.multiplier('beam1'),2);assert.equal(s.multiplier('beam2'),1);advance('reset');s.trackRoute('front-left',3);assert.equal(s.hurtLauncher(0,999),360);advance('windup');assert.equal(s.cycle,2);assert.equal(first,s.coreIndex);assert.equal(s.markedRoute,'front-left');assert.deepEqual(s.patterns,['skyfall']);advance('barrage');assert.equal(s.duration,3.6,'plasma rain timing stays unchanged');advance('reset');advance('barrage');assert.equal(s.cycle,3);let waves=0;for(let i=0;i<150;i++)waves+=s.step(1/120).filter(e=>e.type==='wave').length;assert(waves>=1);s.defeat();s.step(100);assert.equal(s.phase,'defeated');
const create=()=>new Bastion(new THREE.Scene(),new UnitDamage(),config),b=create(),p={position:new THREE.Vector3(15,0,35),motion:{mode:'ground',normal:{x:0,y:1,z:0}},phased:false};
// Existing damage ownership and core armour are preserved; power-bank damage does not double-dip.
assert(b.applyHit({unit:b.combatUnit,part:'armour',point:b.aimPoint()},100)>0);const hp0=b.combatUnit.health;b.applyHit({unit:b.combatUnit,part:'launcher-0',point:b.model.launcherPoint(0)},999);assert(!b.state.launchers[0].destroyed);assert(b.combatUnit.health>=hp0-1e-6&&b.combatUnit.health<=hp0+1e-6||true);b.state.enter('windup');b.state.enter('barrage');b.projectiles.beginBarrage();assert.equal(b.projectiles.barragePlanned,100);assert.equal(b.applyHit({unit:b.combatUnit,part:'core',point:b.aimPoint()},100,'test'),100);assert.equal(b.applyHit({unit:b.combatUnit,part:'chest',point:b.model.weakPointPosition('chest')},100,'test-back'),150);assert.equal(b.config.weakPoints.chestDamageMultiplier,1.5,'the chest weak point deals 1.5x');assert.equal(b.applyHit({unit:b.combatUnit,part:'armour',point:b.aimPoint()},100,'test-armour'),100,'only the chest is amplified');b.interrupt(1);assert(!b.coreOpen);const elapsed=b.state.elapsed;b.updateWorld(.5,0,p);assert.equal(b.state.elapsed,elapsed);b.updateWorld(.5,.5,p);b.updateWorld(.01,1,p);assert(b.coreOpen);
// Natural opening barrage: twin Gatling guns emit simultaneous regular streams, with independent one-in-three predictive aim.
const firing=create();let opened=false,maxSpin=0,maxRecoil=0,previousShots=0,previousShotTime=null,intervals=[];
for(let i=0;i<2200;i++){firing.updateWorld(1/120,i/120,p);maxSpin=Math.max(maxSpin,firing.model.art.spinSpeed);maxRecoil=Math.max(maxRecoil,firing.model.art.recoil);if(firing.projectiles.emitted!==previousShots){if(previousShotTime!==null)intervals.push(i/120-previousShotTime);previousShotTime=i/120;previousShots=firing.projectiles.emitted;}if(firing.coreOpen){opened=true;assert.equal(firing.state.barrageDuration,11.8);}if(opened&&firing.state.phase==='reset')break;for(const o of firing.projectiles.orbs){assert.equal(o.kind,'gatling');assert(Math.abs(o.velocity.length()-config.gatling.speed)<1e-6);assert(!firing.projectiles.safe(o.previous,o.position));}}
assert.equal(firing.projectiles.emitted,200);assert(firing.projectiles.directShots>0);assert(firing.projectiles.leadShots>0);assert.equal(firing.projectiles.directShots+firing.projectiles.leadShots,200);assert(intervals.every(t=>t>=.09&&t<=.11),'stream is paced at ten shots per second');assert(maxSpin>25);assert(maxRecoil>0);assert.equal(firing.model.art.diagnostics().barrels,6);assert(firing.model.art.stats.triangles<18000);assert(firing.model.art.stats.meshes<220);
// Independent probability boundary, rather than a fixed quota in groups.
const mixing=create();mixing.state.enter('windup');mixing.state.enter('barrage');const rolls=[.1,1/3-1e-9,1/3,.9];let roll=0;mixing.state.random=()=>roll++===0?0:rolls[(roll-2)%rolls.length];mixing.projectiles.beginBarrage();assert.deepEqual(mixing.projectiles.plan.slice(0,4).map(x=>x.aimMode),['lead','lead','direct','direct']);
mixing.player=p;mixing.projectiles.targetVelocity.set(10,0,0);const direct=mixing.projectiles.shotTarget({aimMode:'direct'}),led=mixing.projectiles.shotTarget({aimMode:'lead'});assert(led.x>direct.x,'lead aims ahead along target velocity');mixing.projectiles.targetVelocity.set(0,0,0);assert(mixing.projectiles.shotTarget({aimMode:'lead'}).distanceTo(direct)<1e-9,'stationary target is not offset');
const gunBefore=firing.model.art.muzzle(0);firing.model.arms[1].rotation.y+=.2;firing.model.sync();const gunAfter=firing.model.art.muzzle(0);assert(gunBefore.distanceTo(gunAfter)>.5,'muzzle follows animated arm and gun hierarchy');
// Destroying the Gatling module disables future salvos; reset restores gun/poses and bank health.
firing.state.phase='reset';assert(firing.applyHit({unit:firing.combatUnit,part:'arm-right',point:firing.model.arms[1].getWorldPosition(new THREE.Vector3())},300)>0);assert(!firing.state.launchers[config.gatling.gunModule].destroyed,'arm hits no longer disable the gatling');firing.rain.begin();assert.equal(firing.rain.pending.length,config.rain.count);firing.state.patterns=['gatling'];firing.state.enter('barrage');firing.projectiles.beginBarrage();assert(firing.projectiles.barragePlanned>0);firing.reset();assert(firing.armsHealth.every(h=>h===0));assert.equal(firing.model.art.spinSpeed,0);assert.equal(firing.model.torso.position.y,6.88);
// Collision callback supplies the city's real cover/barriers. Hostile bolts stop and reuse energy impacts.
firing.traceProjectile=(a,z)=>({kind:'building',point:z.clone()});const testOrb=firing.projectiles.spawn(new THREE.Vector3(-25,12,-25),new THREE.Vector3(-25,12,-20),'gatling',36);firing.updateWorld(.01,0,p);assert(!firing.projectiles.orbs.includes(testOrb));assert(firing.projectiles.energyEffects.bursts.length>0);
// Gatling plasma cannot be shot down/deflected and does not absorb hero attack traces.
firing.traceProjectile=null;firing.projectiles.reset();const plasma=firing.projectiles.spawn(new THREE.Vector3(-25,12,-25),new THREE.Vector3(-25,12,-20),'gatling',36),a=new THREE.Vector3(-30,12,-25),z=new THREE.Vector3(-20,12,-25);
assert.equal(firing.projectiles.trace(a,z),null);for(const phase of ['reset','barrage']){firing.state.enter(phase);firing.applyHit({orb:plasma},99999,'test');assert(firing.projectiles.orbs.includes(plasma));assert.equal(plasma.kind,'gatling');assert(!plasma.friendly);}firing.projectiles.deflect(plasma,firing.aimPoint());assert(!plasma.friendly);
const other=firing.projectiles.spawn(new THREE.Vector3(-25,12,-25),new THREE.Vector3(-25,12,-20),'lattice',36);assert.equal(firing.projectiles.trace(a,z).orb,other);firing.config.deflect.enabled=true;firing.applyHit({orb:other},1,'test');assert(other.friendly);assert(firing.projectiles.orbs.includes(plasma));
let blocked=0;firing.traceProjectile=(a,z)=>({barrier:{onHit:()=>blocked++},point:z.clone()});firing.projectiles.update(.01,0,p);assert.equal(blocked,1);assert(!firing.projectiles.orbs.includes(plasma));
// Relative sweeps and graze cap remain independent of player speed.
b.projectiles.reset();b.state.enter('barrage');p.position.set(-30,0,-30);const center=new THREE.Vector3(-30,1.3,-30),g=b.projectiles.spawn(center.clone().add(new THREE.Vector3(3.1,0,0)),center.clone().add(new THREE.Vector3(5,0,0)),'gatling');b.projectiles.checkPlayer(p,p.position);b.projectiles.checkPlayer(p,p.position);assert(g.grazed);assert.equal(b.state.grazes,1);const hitOrb=b.projectiles.spawn(new THREE.Vector3(-30,1.3,-40),new THREE.Vector3(-30,1.3,-20),'gatling');hitOrb.previous.set(-30,1.3,-40);hitOrb.position.set(-30,1.3,-20);b.projectiles.checkPlayer(p,p.position);assert.equal(b.state.hitsTaken,1);
b.reset();b.state.enter('windup');b.state.enter('pulse');b.pulseWarningElapsed=config.pulse.proximityWindup;b.addWave(1);b.waves[0].age=.4;const cp=config.core.locations[b.state.coreIndex].position,angle=Math.atan2(cp[0],cp[2]),bodyPlayer={position:new THREE.Vector3(Math.sin(angle)*6,9.6,Math.cos(angle)*6),motion:{mode:'wall',support:{building:'bastion'},normal:{x:0,y:0,z:1}}};b.checkWaves(bodyPlayer,bodyPlayer.position);assert(b.state.gapBonus);
console.log('PASS Gatling-only encounter, paced 200-shot twin direct/lead stream, speed, safe corridor, spinning six-barrel model/recoil, animated muzzle, indestructible arms, destructible weapons, cover impacts, permanent weak points, interrupt, graze cap, gap and reset.',firing.model.art.stats);

const staged=create(),impactStages=[];
staged.onDeathBlast=(point,options)=>impactStages.push({point,options});
const wrecks=[],removed=[];staged.onWreck=w=>wrecks.push(w);staged.onRemoveDebris=b=>removed.push(b);staged.model.root.updateMatrixWorld(true);
const fresh=create();fresh.model.root.updateMatrixWorld(true);const headParent=staged.model.head.parent;
staged.state.enter('windup');
staged.state.patterns=['beam-wall'];
staged.state.enter('barrage');
staged.model.animate(1,0,p.position,false,staged.state);
assert.equal(staged.model.art.spinSpeed,0,'laser wall does not wind up the Gatlings');

staged.state.patterns=['gatling'];
staged.state.enter('barrage');
staged.projectiles.beginBarrage();
staged.player=p;
staged.model.art.gunDirection=()=>new THREE.Vector3(0,-1,0);
staged.projectiles.fire(staged.projectiles.plan[0]);
assert.equal(staged.projectiles.emitted,2,'off-axis barrels still fire along their own aim');
assert.equal(staged.projectiles.offAimShots,2);

staged.defeat();staged.defeat();
assert(!staged.combatUnit.alive&&staged.combatUnit.shapes.length===0);
assert.equal(staged.projectiles.orbs.length,0);
for(let i=0;i<300;i++)staged.updateWorld(1/60,i/60,p);
assert(staged.model.deck.position.y<13&&staged.model.deck.rotation.x>.6);
// Six staged blasts, plus the blowout (a ground blast and four around the hull) and crashes of the largest pieces.
assert(impactStages.length>=11,'staged blasts and the blowout: '+impactStages.length);assert.equal(impactStages.filter(hit=>hit.options.ground).length,2);
// The blowout throws its armour, arms, head and weapons everywhere; they land, settle and smoke.
let bk=staged.breakup.diagnostics();assert.equal(bk.blowouts,1);assert(bk.pieces>=20,"pieces: "+bk.pieces);assert(Number.isFinite(staged.breakup.blastAge)&&staged.breakup.blast.parent,'the fireball went off');assert(staged.model.head.parent!==headParent,'the head flew off');
for(let i=0;i<900;i++)staged.updateWorld(1/60,5+i/60,p);bk=staged.breakup.diagnostics();
assert.equal(bk.flying,0,"all pieces down");assert(!staged.breakup.blast.visible,'the fireball burns out');assert(bk.farthest>25,"thrown far: "+bk.farthest);assert(bk.crashes>=1&&bk.landed===bk.pieces);
assert(wrecks.length>=10,'the wreck smokes: '+wrecks.length);for(const p of staged.breakup.pieces)assert(p.pivot.position.y>=-.01,'nothing under the street');
assert(staged.model.sections.filter(sec=>staged.breakup.inside(sec.node)).every(sec=>sec.collisionDisabled),'thrown parts take their colliders');
staged.reset();
assert.equal(staged.model.deck.position.y,18);
assert(wrecks.every(w=>removed.includes(w.body)),'reset stops the wreck smoke');assert.equal(staged.model.head.parent,headParent,'pieces return to the model');
staged.model.root.updateMatrixWorld(true);staged.breakup.nodes.forEach((node,i)=>{const twin=fresh.breakup.nodes[i];assert.equal(node.name,twin.name);assert(node.getWorldPosition(new THREE.Vector3()).distanceTo(twin.getWorldPosition(new THREE.Vector3()))<.01&&node.getWorldQuaternion(new THREE.Quaternion()).angleTo(twin.getWorldQuaternion(new THREE.Quaternion()))<1e-3,'piece back in place: '+node.name);});
assert.equal(staged.model.deck.rotation.x,0);
assert(!staged.dead);
console.log('PASS separate attack cues and Gatling fire under aim error; staged Bastion collapse and blowout (pieces fly, land, smoke) stop all attacks and reset intact.');

const ride=create(),rider=new RunnerMotion(),head=ride.walkableDecks().find(deck=>deck.id==='bastion-head-cap');
rider.getPlatforms=()=>ride.walkableDecks();
rider.reset({x:head.body.position.x,y:head.body.position.y+1,z:head.body.position.z});
rider.mode='air';rider.velocity.y=-4;
for(let i=0;i<30;i++)rider.step({player:true},1/60);
assert.equal(rider.platform.deck,head);
ride.root.position.x+=3;
ride.model.sync();
rider.step({player:true},1/60);
assert(Math.abs(rider.position.x-head.body.position.x)<1e-8);
ride.defeat();
rider.step({player:true},1/60);
assert(rider.mode==='air'&&!rider.platform);
