import assert from 'node:assert/strict';import * as THREE from '../dist/vendor/three.module.js';import{UnitDamage,traceImpact}from'../dist/combat-collision.js';import{Mireguard}from'../dist/mireguard.js';
function setup(config={health:2400,headHealth:1440}){const scene=new THREE.Scene(),damage=new UnitDamage(u=>u.entity.destroy()),target={id:'hero',kind:'hero',alive:true,entity:{velocity:new THREE.Vector3()},shapes:[{center:new THREE.Vector3(0,1.4,65),half:{x:.5,y:1,z:.5}}]},r=new Mireguard(scene,damage,{id:'evac-raider-mireguard-test',getTargets:()=>[target],visible:()=>true,trace:()=>null,isPathClear:()=>true,config});r.spawn();return{scene,damage,target,r};}
const hit=(f,id,power)=>{const s=f.r.combatUnit.shapes.find(s=>s.part===id);return f.damage.hurt(f.r.combatUnit,power,s?.center||f.r.aimPoint(),id);};
for(const dt of[1/30,1/60,1/120,.075]){const f=setup(),{r}=f;for(let t=0;t<8;t+=dt)r.update(dt,t);assert(r.shots>=24&&r.bursts>=1,'automatic rifle stream');assert(r.bolts.every(b=>b.speed===92&&b.damage===10&&b.radius===.24));const shots=r.shots;hit(f,'right-lower-arm',240);assert(!r.armWorking('right'));assert(!r.parts['right-lower-arm'].visible);assert(!r.combatUnit.shapes.some(s=>s.part==='right-lower-arm'));const hp=r.combatUnit.health;for(let t=0;t<5;t+=dt)r.update(dt,t+8);assert.equal(r.shots,shots,'lost weapon arm disables fire');for(let t=0;t<3;t+=dt)r.update(dt,t+13);assert(!r.armWorking('right'));assert.equal(r.shots,shots);assert.equal(r.combatUnit.health,hp,'damage remains permanent');hit(f,'right-upper-arm',240);assert(!r.parts['right-upper-arm'].visible&&!r.parts['right-lower-arm'].visible);for(let t=0;t<7.1;t+=dt)r.update(dt,t+16);assert(!r.armWorking('right'),'upper/lower remain destroyed');assert.equal(r.combatUnit.health,hp-240,'repeated repair never heals main HP');hit(f,'left-upper-leg',240);hit(f,'right-lower-leg',240);assert(!r.legWorking('left')&&!r.legWorking('right'));for(let t=0;t<1;t+=dt)r.update(dt,t+16);assert(r.model.frame.position.y<3,'both legs lost collapses body');assert(r.root.position.y===0,'no floating/stacking');r.reset();r.spawn();assert(r.armWorking('right')&&r.legWorking('left'));assert.equal(r.combatUnit.health,2400);assert.equal(r.bolts.length,0);assert(r.model.stats().triangles<10000);hit(f,'head',1440);assert(!r.combatUnit.alive&&r.dead,'head destruction is fatal');r.update(10,40);assert(!r.limbs.head.health,'dead robots do not regenerate');console.log('PASS',dt,'rifle, sever/disable, no main healing, permanent limb loss, leg collapse, fatal head, reset and budget',r.model.stats());}
const f=setup();const {r}=f;for(const id of['head','left-lower-arm','left-lower-leg']){const s=r.combatUnit.shapes.find(s=>s.part===id),from=s.center.clone().add(new THREE.Vector3(-8,0,8)),h=traceImpact(from,s.center,{targets:[r.combatUnit],ground:false,radius:.03});assert(h&&h.unit===r.combatUnit,'real hitboxes reachable');}r.stun(2);for(let t=0;t<1.5;t+=1/60)r.update(1/60,t);assert.equal(r.shots,0);console.log('PASS distinct articulated part shapes and hero stun integration');

const head=setup();head.r.burstRemaining=10;hit(head,'head',10);assert(head.r.headFlinch>0);assert.equal(head.r.burstRemaining,0);head.r.update(.05,0);assert(head.r.parts.head.rotation.x<-.1);assert(head.r.headshots===1);head.r.reset();assert.equal(head.r.headshots,0);console.log('PASS light headshot interrupts fire and recoils head, reset clears reaction');

const grounded=setup();hit(grounded,'torso',130);for(let t=0;t<2;t+=1/120){grounded.r.update(1/120,t);assert(!grounded.r.roll);assert(Math.abs(grounded.r.model.frame.rotation.z)<.15);}console.log('PASS body hits flinch without evasive rolls or somersault rotation');

const reaction=setup();const gunBefore=reaction.r.model.rifle.getWorldPosition(new THREE.Vector3());hit(reaction,'head',10);reaction.r.update(.08,.08);assert(reaction.r.parts.head.rotation.x<-.5);assert(reaction.r.parts.torso.rotation.x<-.2);assert(reaction.r.model.rifle.getWorldPosition(new THREE.Vector3()).distanceTo(gunBefore)>.1);for(let t=0;t<1;t+=1/120)reaction.r.update(1/120,t+.08);assert.equal(reaction.r.reaction,null);assert.equal(reaction.r.parts.head.rotation.x,0);assert.equal(reaction.r.parts.head.rotation.z,0);console.log('PASS multi-joint head/torso/weapon recoil, finite recovery and neutral pose restoration');

const search=setup();let seen=true;search.r.visible=()=>seen;search.target.shapes[0].center.set(0,1.4,20);search.r.update(.02,0);seen=false;const mark=search.r.lastSeen.clone(),shots=search.r.shots;search.target.shapes[0].center.set(70,1.4,80);for(let t=0;t<8;t+=1/120)search.r.update(1/120,t);assert(search.r.lastSeen.equals(mark),'no hidden-position tracking');assert(search.r.root.position.z>17,'investigates inside normal engagement range');assert(search.r.searchGoal);assert.equal(search.r.shots,shots,'no blind firing');seen=true;search.r.update(.02,9);assert(search.r.targetVisible&&search.r.lastSeen.x===70);assert.equal(search.r.searchGoal,null);search.r.reset();assert.equal(search.r.lastSeen,null);console.log('PASS persistent last-seen pursuit, local searching, no hidden tracking/fire, immediate reacquisition and reset');

const direct=setup();for(const velocity of[new THREE.Vector3(50,0,0),new THREE.Vector3(-50,20,0),new THREE.Vector3(0,0,-60)]){direct.target.entity.motion={velocity};direct.target.shapes[0].center.add(new THREE.Vector3(2,0,-1));direct.r.burstRemaining=12;direct.r.chooseTarget(1/60);assert(direct.r.desiredPoint.equals(direct.target.shapes[0].center),'moving target is aimed at its current position');direct.r.chooseTarget(1/60);assert(direct.r.desiredPoint.equals(direct.target.shapes[0].center),'no prediction during burst');}console.log('PASS Mireguard uses current target position for moving/jumping/reversing targets, including during bursts');

// Each robot has one visible hand. The other elbow drives the whole gun arm.
{
 const a=setup(),b=setup(),{model,parts}=a.r;
 assert.deepEqual(Object.keys(parts).filter(id=>id.endsWith('-hand')),['left-hand']);
 assert.equal(parts['left-hand'].parent,parts['left-lower-arm']);
 assert.equal(model.rifle.parent,parts['right-lower-arm']);
 assert.equal(model.muzzle.parent,model.rifle);
 assert.equal(model.hitParts.filter(h=>h.id==='right-lower-arm').length,1);
 const armor=r=>r.parts.torso.children.find(m=>m.isMesh);
 assert.equal(armor(a.r).geometry,armor(b.r).geometry,'squads share shell geometry');
 assert.notEqual(armor(a.r).material,armor(b.r).material,'damage flashes stay local');
 const {meshes,triangles}=model.stats();
 assert.ok(meshes<=20&&triangles<=2872,'stay below the previous model budget');
 for(const yaw of [-.8,0,.9]){
  a.r.root.rotation.y=yaw;
  a.r.targetPoint=new THREE.Vector3(7,1.5,54);
  a.r.gunDirection.set(.15,-.21,1).normalize();
  model.animate(1/60,.6,a.r);
  const tip=model.point('muzzle'),elbow=model.point('right-lower-arm');
  assert.ok(tip.sub(elbow).normalize().dot(a.r.gunDirection)>.9999,'forearm follows the game direction');
 }
 hit(a,'right-lower-arm',240);
 assert.ok(!model.visible(model.muzzle)&&model.visible(parts['left-hand']));
 assert.ok(b.r.model.visible(b.r.model.muzzle));
 console.log('PASS single integrated arm, elbow tracking, surviving hand and independent squad materials');
}
