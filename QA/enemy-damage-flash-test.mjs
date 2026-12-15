import assert from 'node:assert/strict';
import fs from 'node:fs';
import {registerHooks} from 'node:module';
registerHooks({resolve(s,c,n){return s==='three'?{url:new URL('../dist/vendor/three.module.js',import.meta.url).href,shortCircuit:true}:n(s,c);}});
import * as THREE from '../dist/vendor/three.module.js';
import {SiegeWalker} from '../dist/siege-walker.js';
import {VioletHero} from '../dist/violet-hero.js';
import {EnemyDamageFlash,ENEMY_FLASH} from '../dist/enemy-damage-flash.js';
import {kageDashCanFinish} from '../dist/kage-attacks.js';
import {NINJA} from '../dist/ninja-motion.js';
import {EvacRaider} from '../dist/evac-raider.js';
import {UnitDamage} from '../dist/combat-collision.js';
import {DestructionWorld} from '../dist/destruction.js';
import {shieldBeamIntersection} from '../dist/hero-defense.js';
const{GLTFLoader}=await import('../dist/vendor/GLTFLoader.js');async function glb(path){const b=fs.readFileSync(path);return new GLTFLoader().parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),'');}
const [robotModel,violetModel,humanoid]=await Promise.all([glb('dist/city-assets/siege-walker.glb'),glb('dist/city-assets/violet-sentinel.glb'),glb('dist/city-assets/licensed-characters/humanoid.glb')]);
for(const dt of[1/30,1/60,1/120]){
 const scene=new THREE.Scene(),physics=new DestructionWorld(),fx=new EnemyDamageFlash({enabled:true}),robot=new SiegeWalker(scene,robotModel,JSON.parse(fs.readFileSync('dist/city-assets/siege-walker.json')),{onEffect:()=>{},onDebris:s=>physics.addWreck(s)});const damage=new UnitDamage(u=>u.entity.destroy(),(u,p,point,part)=>{if(u.entity===robot&&u.health>0)robot.damageWeapon(p,point,part);fx.hit(u,p,u.entity===robot?robot.lastWeaponHitPart:part);}),boss=damage.add('boss','robot',robot,14400),raider=new EvacRaider(scene,damage,{onDebris:s=>physics.addWreck(s),getTargets:()=>[],visible:()=>true,trace:()=>null,spawnPosition:{x:25,y:.1,z:20}});raider.spawn();
 damage.hurt(boss,100,null,'chest');robot.recordHit('electric',null,100);robot.update(dt,dt,[]);fx.update(dt);assert.equal(fx.states.size,1,'body damage flashes the giant robot');assert.equal(robot.meshes.chest.material.emissive.getHex(),new THREE.Color(ENEMY_FLASH.color).getHex());fx.update(1);fx.beginFrame();assert.equal(fx.states.size,0);assert.equal(robot.meshes.chest.material.emissive.getHex(),0);
 for(const part of['forearm_r','rocket_pod','plasma_cannon']){
  fx.beginFrame();damage.hurt(boss,20,null,part);robot.update(dt,dt,[]);robot.updatePodWarning({active:true,pulse:true});robot.updatePlasmaWarning(true,1);fx.update(dt);const m=robot.meshes[part].material;assert.equal(m.emissive.getHex(),new THREE.Color(ENEMY_FLASH.color).getHex());assert(fx.diagnostics().targets.some(s=>s.part===part));assert.equal(robot.meshes.chest.material.emissive.getHex(),0);assert.notEqual(robot.meshes.reactor.material.emissive.getHex(),new THREE.Color(ENEMY_FLASH.color).getHex());fx.beginFrame();
 }
 // Warning owners change under the flash; expiry must restore their latest state.
 for(let i=0;i<30;i++){fx.beginFrame();robot.updatePodWarning({active:false,pulse:false});robot.updatePlasmaWarning(false,1);fx.update(dt);}assert.equal(robot.meshes.rocket_pod.material.emissiveIntensity,0);assert.equal(robot.meshes.plasma_cannon.material.emissiveIntensity,0);
 const unit=raider.combatUnit;fx.beginFrame();damage.hurt(unit,20);fx.update(dt);assert(fx.diagnostics().targets.some(s=>s.id===unit.id&&s.part===null));let painted=0;raider.root.traverse(o=>{if(o.isMesh&&o.material.emissive?.getHex()===new THREE.Color(ENEMY_FLASH.color).getHex())painted++;});assert(painted>=5,'small robot body parts flash red');for(let i=0;i<30;i++){fx.beginFrame();fx.update(dt);}assert.equal(fx.states.size,0);
 fx.beginFrame();damage.hurt(boss,1800,null,'forearm_r');fx.update(dt);assert(!robot.isWeaponWorking('beam'));assert(!fx.diagnostics().targets.some(s=>s.part==='forearm_r'));assert.equal(robot.meshes.forearm_r.material.emissiveIntensity,0);fx.clear();assert.equal(fx.states.size,0);
 boss.shapes=robot.shapes();
 const dashPower=NINJA.dashDamage;
 unit.health=dashPower+1;assert(!kageDashCanFinish(unit,dashPower));
 unit.health=dashPower;assert(kageDashCanFinish(unit,dashPower));
 assert(!kageDashCanFinish(boss,dashPower),'two mounted weapons still need separate hits');
 robot.weapons.hurt('rocket_pod',1e6);
 const last=robot.weapons.forPart('plasma_cannon');
 last.health=dashPower;assert(kageDashCanFinish(boss,dashPower),'last weapon is in dash range of damage');
 const cannon=robot.meshes.plasma_cannon.material,cannonBase=cannon.emissive.clone();
 const torsoBase=robot.meshes.chest.material.emissive.clone(),reactorBase=robot.meshes.reactor.material.emissive.clone();
 fx.paintDashTargets([boss],.125);
 assert.equal(cannon.emissive.getHex(),fx.dashColor.getHex());
 assert(robot.meshes.chest.material.emissive.equals(torsoBase));
 assert(robot.meshes.reactor.material.emissive.equals(reactorBase));
 fx.beginDashFrame();
 assert(cannon.emissive.equals(cannonBase));
 const body=raider.parts.body.children.find(node=>node.isMesh),material=body.material;
 const original=material.emissive.clone();
 fx.paintDashTargets([unit],.125);
 assert.deepEqual(fx.diagnostics().dashTargets,[unit.id]);
 assert.equal(material.emissive.getHex(),fx.dashColor.getHex());
 const peak=material.emissiveIntensity;
 fx.beginDashFrame();assert(material.emissive.equals(original));
 fx.paintDashTargets([unit],.375);
 assert(material.emissiveIntensity<peak,'yellow cue pulses');
 fx.beginDashFrame();fx.hit(unit,1);fx.update(dt);fx.paintDashTargets([unit],.125);
 assert.equal(body.material.emissive.getHex(),new THREE.Color(ENEMY_FLASH.color).getHex(),'red hit flash takes priority');
 assert(material.emissive.equals(original),'shared base color stays untouched');
 fx.clear();assert(material.emissive.equals(original));
 const targetRobot={root:new THREE.Group(),combatUnit:{alive:true},aimPoint:()=>new THREE.Vector3(0,13,0)},hero=new VioletHero(scene,violetModel,JSON.parse(fs.readFileSync('dist/city-assets/violet-sentinel.json')),{characterModel:humanoid,getRobot:()=>targetRobot,traceOrb:()=>null,onOrbHit:()=>0});hero.setEnabled(true);hero.root.position.set(0,12,24);const self={id:'violet-target',kind:'hero',entity:hero,alive:true},from=new THREE.Vector3(0,15,0),target=hero.root.position.clone().add(new THREE.Vector3(0,1.4,0)),direction=target.clone().sub(from).normalize(),payload={targetUnit:self,aimTarget:target,from,direction,state:{phase:'charging'},attackId:1};hero.receiveThreat(payload);const start=hero.root.position.clone();for(let i=0;i<Math.ceil(.3/dt);i++)hero.update(dt,i*dt);assert(hero.threat.self);assert.equal(hero.mode,'blocking');assert(hero.isShielding());assert(hero.root.position.distanceTo(start)<.01,'self-defense stays in place rather than flying toward an interception point');assert.equal(hero.policy.opportunities,0,'self defense never uses the probabilistic civilian rescue policy');assert.equal(hero.shots,0);assert.equal(hero.character.diagnostics().weighted,true);
 const barrier=hero.barriers()[0],end=from.clone().addScaledVector(direction,100),hit=shieldBeamIntersection(from,end,barrier);assert(hit,'barrier physically intercepts the incoming ray');assert(new THREE.Vector3().copy(hit.point).distanceTo(from)<target.distanceTo(from));hero.absorb(hit.point,30);assert.equal(hero.blockedDamage,30);assert.equal(hero.capacitor.amount,60);
 hero.capacitor.amount=1200;assert(hero.capacitor.start());hero.receiveThreat({...payload,attackId:2});assert.equal(hero.capacitor.remaining,0,'self preservation interrupts the active force beam');hero.update(dt,1);assert.equal(hero.mode,'blocking');hero.receiveThreat(null);for(let i=0;i<60;i++)hero.update(dt,2+i*dt);assert(!hero.threat);assert(!hero.isShielding());
 console.log('PASS',dt,'red whole-drone / weapon-only giant flashes, no hull flash, live warning ownership, destroyed weapon cleanup; weighted Violet self shields, physical beam interception, no offensive fire, capacitor charge, emergency force-beam cancellation and release');
}

// A large robot may repeat two source materials across dozens of parts.
// One flash can share both copies. Other targets keep independent lifetimes.
{
 const fx=new EnemyDamageFlash(),panel=new THREE.MeshStandardMaterial(),trim=new THREE.MeshBasicMaterial();
 const box=new THREE.BoxGeometry();
 function target(id){
  const root=new THREE.Group();
  for(let i=0;i<48;i++)root.add(new THREE.Mesh(box,i%2?[panel,trim]:panel));
  return {id,kind:'robot',health:100,alive:true,entity:{root}};
 }
 const a=target('a'),b=target('b'),c=target('c');
 fx.hit(a,1);fx.hit(b,1);fx.update(.02);
 const parts=a.entity.root.children,copies=new Set(parts.flatMap(m=>m.material));
 assert.equal(copies.size,2);
 assert.ok(!copies.has(panel)&&!copies.has(trim));
 assert.ok(!copies.has(b.entity.root.children[0].material));
 assert.equal(c.entity.root.children[0].material,panel);
 let disposed=0;
 for(const m of copies)m.addEventListener('dispose',()=>disposed++);
 fx.beginFrame();fx.hit(a,1);fx.update(.02);
 assert.ok(copies.has(parts[0].material));
 assert.equal(disposed,0);
 a.alive=false;fx.update(.02);
 assert.equal(disposed,2);assert.equal(parts[0].material,panel);
 assert.notEqual(b.entity.root.children[0].material,panel);
 fx.clear();assert.equal(b.entity.root.children[0].material,panel);
}
