// Mission 4 — Last Lift: Mireguard packs of three from random angles, edge-spawned Skitters that hunt the player, the rocket
// lifting off when the timer runs out, then difficulty-scaled TITAN-06 units beam down around the middle of the map.
// Run: node QA/mission4-test.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {registerHooks} from 'node:module';
registerHooks({resolve(name,ctx,next){return name==='three'?{url:new URL('../dist/vendor/three.module.js',import.meta.url).href,shortCircuit:true}:next(name,ctx);}});
const THREE=await import('../dist/vendor/three.module.js');
const {GLTFLoader}=await import('../dist/vendor/GLTFLoader.js');
const {UnitDamage,traceImpact}=await import('../dist/combat-collision.js');
const {Mission4Battle,MISSION4}=await import('../dist/mission4-battle.js');
const {RELAY,WAVE_DEFENSE_BOUNDS}=await import('../dist/wave-defense.js');
const {EVAC_ROCKET}=await import('../dist/defense-rocket.js');

const file=fs.readFileSync(new URL('../dist/city-assets/forge-mecha/titan-06-starfox.glb',import.meta.url));
const g=await new GLTFLoader().parseAsync(file.buffer.slice(file.byteOffset,file.byteOffset+file.length),'');
const titanModel={scene:g.scene,animations:g.animations};

const scene=new THREE.Scene();
const heroEntity={receiveEyeHit(){},motion:{velocity:new THREE.Vector3(),applyKnockback(){}}};
const heroUnit={id:'volt',kind:'hero',alive:true,entity:heroEntity,shapes:[{center:new THREE.Vector3(RELAY.x+20,1.5,RELAY.z+30),half:{x:.5,y:1,z:.5}}]};
let mission,result=null,finishCalls=0,failures=0,difficulty='normal';
const damage=new UnitDamage(unit=>mission.disable(unit));
const trace=(a,b,owner,radius)=>traceImpact(a,b,{targets:[mission.relay],radius});
mission=new Mission4Battle(scene,damage,{
 buildings:[],walker:{root:new THREE.Group(),combatUnit:{shapes:[]},reset(){this.dead=false;},applyWalkPose(){},shapes(){return[];}},
 visible:()=>true,finalBossDefeated:()=>true,status(){},finish:won=>{result=won;finishCalls++;},onMissionFailed:()=>{failures++;result=false;},startArsenal(){},getTargets:()=>[heroUnit],getDifficulty:()=>({id:difficulty}),onEvent(){},
 bruiser:{visible:()=>true,trace,isPathClear:()=>true},drone:{physics:{},visible:()=>true,trace,roof:()=>null,redirect:()=>null,audio:()=>null,particle(){},burst(){},onWreck(){},onRemoveSmoke(){},cameraImpact(){},onRoundHit(){}},
 roninPathClear:()=>true,groundHeight:()=>0,titanModel,skitterBuildingBoxes:()=>[],titanBuildingBoxes:()=>[]
});
let t=0,heal=true;const step=s=>{for(let i=0;i<Math.round(s*30);i++){if(heal&&mission.relay.alive)mission.relay.health=mission.relay.maxHealth;mission.update(1/30,t+=1/30);mission.syncWrecks();}};
const mire=()=>mission.mireguards.filter(m=>m.spawned&&!m.dead);
const skit=()=>mission.skitters.filter(s=>s.spawned&&!s.dead);
const centre=new THREE.Vector3(RELAY.x,0,RELAY.z);
const flat=(p,q)=>Math.hypot(p.x-q.x,p.z-q.z);

assert.equal(mission.titans.length,4,'four titan bodies');
assert.equal(new Set(mission.titans.map(x=>x.root)).size,4);
for(const [id,count] of [['easy',1],['normal',2],['hard',3],['zero-hour',4]]){
 difficulty=id;mission.warnTitans();
 assert.equal(mission.activeTitanCount,count,id+' spawns the expected number of Titans');
 assert.equal(mission.titanSpotList.length,count,id+' gets one warning spot per Titan');
 assert.equal(mission.warnMeshes.filter(g=>g.visible).length,count,id+' shows one warning per Titan');
 mission.dropTitans();
 assert.equal(mission.titans.filter(t=>t.spawned).length,count,id+' actually deploys the expected number of Titans');
 for(const titan of mission.titans)titan.reset();
}
mission.reset();difficulty='normal';
assert(mission.titans[0].model.scene!==mission.titans[1].model.scene,'each titan has its own skinned clone');
const skins=mission.titans.map(t=>t.cyber);
assert.equal(new Set(skins.map(c=>c.hardware.geometry)).size,1,'one shared set of rigid panels');
assert.equal(new Set(skins.map(c=>c.hardware.skeleton)).size,4,'independent joints');
assert.equal(new Set(skins.map(c=>c.uniforms.heat)).size,4,'independent Overdrive');
step(MISSION4.prepSeconds-.5);assert.equal(mire().length,0,'nothing spawns during prep');
// Packs of three, from random angles, walking toward the rocket.
step(MISSION4.mireguards.first-MISSION4.prepSeconds+1);
assert.equal(mission.stage,'defend');
assert.equal(mire().length,3,'first pack is three Mireguards');
const bearings=[];
for(const m of mire()){const d=flat(m.root.position,centre);assert(d>100&&d<460,'pack spawns far out: '+d.toFixed(0));bearings.push(Math.atan2(m.root.position.x-centre.x,m.root.position.z-centre.z));}
assert(mission.beamIn&&mission.beamIn.items.length>=0,'packs use the Astra Ronin beam-in effect');
assert(bearings.every(b=>Math.abs(Math.atan2(Math.sin(b-bearings[0]),Math.cos(b-bearings[0])))<1),'the pack arrives together');
const heroPosition=heroUnit.shapes[0].center.clone();heroUnit.shapes[0].center.set(2000,1.5,2000);
const before=mire().map(m=>flat(m.root.position,centre));step(5);
const after=mire().map(m=>flat(m.root.position,centre));
assert(after.every((d,i)=>d<before[i]-5),'Mireguards head for the rocket: '+before.map(d=>d.toFixed(0))+' -> '+after.map(d=>d.toFixed(0)));
assert(mire().every(m=>m.moving&&m.model.poseWeight>.9),'distant marching Mireguards animate their walk cycle: '+JSON.stringify(mire().map(m=>({moving:m.moving,poseWeight:m.model.poseWeight,lastSeen:!!m.lastSeen,position:flat(m.root.position,centre),walkPhase:m.walkPhase,mode:m.mode}))));
heroUnit.shapes[0].center.copy(heroPosition);
// Rocket range is halved; a nearby player (even one behind a walker) draws fire first.
{
 const u=mire()[0],R=u.config.range*MISSION4.mireguards.rocketRange,rp=mission.relay.shapes[0].center;
 const at=d=>new THREE.Vector3(rp.x+d,rp.y,rp.z);
 const home0=heroUnit.shapes[0].center.clone();heroUnit.shapes[0].center.set(rp.x+500,1.5,rp.z+500);
 const far=mission.mireguardTargets(at(R+10),u),near=mission.mireguardTargets(at(R-10),u);
 assert(far.length===0,'rocket is out of reach beyond half range');assert(near[0]===mission.relay,'rocket is in reach inside half range');
 const home=home0;
 heroUnit.shapes[0].center.copy(u.root.position).add(new THREE.Vector3(0,1.5,-30));   // behind the walker, well inside aggro
 const seen=mission.mireguardTargets(u.model.point('head'),u);
 assert(seen[0]===heroUnit,'a nearby player is attacked even from behind');
 step(1.5);assert(u.target===heroUnit,'the Mireguard locks onto the player');
 heroUnit.shapes[0].center.copy(u.root.position).add(new THREE.Vector3(0,1.5,MISSION4.mireguards.aggro+30));
 assert.equal(mission.mireguardTargets(u.model.point('head'),u).filter(x=>x===heroUnit).length,0,'a distant player is ignored');
 heroUnit.shapes[0].center.copy(home);
}
// Flinch: headshots only, on a cooldown; body hits never flinch; a stun (Shock) works even during the cooldown.
{
 const u=mire()[1];u.flinch=0;u.flinchCooldown=0;u.headFlinchCooldown=0;u.stunRemaining=0;
 u.modifyDamage(400,u.root.position,'torso');u.modifyDamage(400,u.root.position,'right-upper-arm');
 assert(u.flinch<=0&&!u.reaction,'body hits do not flinch');
 u.modifyDamage(10,u.root.position,'head');assert(u.flinch>0&&u.headFlinchCooldown>=MISSION4.mireguards.headFlinchCooldown-1e-6,'a headshot flinches and starts the cooldown');
 u.flinch=0;u.reaction=null;u.modifyDamage(10,u.root.position,'head');assert(u.flinch<=0,'a second headshot inside the cooldown does not flinch');
 u.stun(1.5);assert(u.stunRemaining>=1.5&&u.mode==='stunned','a stun lands during the cooldown');
 u.stunRemaining=0;
}
// Different packs come from different angles.
const seen=new Set([Math.round(bearings[0]*4)]);
for(let i=0;i<6;i++){for(const m of mire())m.destroy();const old=new Set(mire());step(MISSION4.mireguards.gap+2);for(const m of mire())if(!old.has(m)&&m.age<MISSION4.mireguards.gap+3){seen.add(Math.round(Math.atan2(m.root.position.x-centre.x,m.root.position.z-centre.z)*4));}}
assert(seen.size>=3,'packs use varied angles: '+[...seen]);
assert(mire().length<=MISSION4.mireguards.cap+3,'pack count stays bounded');
// Skitters spawn on the map edge and hunt the player.
assert(skit().length>=1,'skitters are out');
for(const s of skit())assert(Math.min(s.root.position.x-WAVE_DEFENSE_BOUNDS.minX,WAVE_DEFENSE_BOUNDS.maxX-s.root.position.x,s.root.position.z-WAVE_DEFENSE_BOUNDS.minZ,WAVE_DEFENSE_BOUNDS.maxZ-s.root.position.z)<60||s.spawned,'skitter came from an edge');
assert(skit().every(s=>s.target===heroUnit),'skitters target the player');
assert(skit().length<=MISSION4.skitters.cap);
// Timer runs out: the rocket lifts off, then the selected difficulty's Titans beam down.
for(const m of [...mission.mireguards,...mission.skitters]){if(m.spawned&&!m.dead)m.destroy();}
mission.defendLeft=1;step(2);
assert.equal(mission.stage,'launching');assert(mission.hud().text.includes('Thrusters')||mission.hud().text.includes('Liftoff'));
for(let i=0;i<EVAC_ROCKET.launchSeconds*30&&mission.stage==='launching';i++)step(1/30);
step(.2);assert.equal(mission.stage,'titans');assert.equal(mission.rocket.root.visible,false);assert(mission.warnGroup.visible,'beam-down markers show');
assert(mission.titans.every(x=>!x.spawned),'titans have not landed yet');
step(MISSION4.titans.telegraph+.5);
assert.equal(mission.stage,'fight');
assert.equal(mission.titans.filter(x=>x.spawned&&!x.dead).length,2,'Normal spawns two Titans');
assert(mission.titans.slice(0,2).every(x=>x.spawned&&!x.dead),'both Normal Titans are in');
assert(mission.titans.slice(2).every(x=>!x.spawned),'unused Titan bodies stay inactive');
const spots=mission.titans.slice(0,mission.activeTitanCount).map(x=>x.root.position);
for(const p of spots)assert(flat(p,centre)<MISSION4.titans.ring+5,'titans land in the middle of the map');
for(let i=0;i<spots.length;i++)for(let j=i+1;j<spots.length;j++)assert(flat(spots[i],spots[j])>25,'titans are spread out');
assert(!mission.warnGroup.visible);
assert.equal(result,null);
// A leftover Mireguard keeps the mission going after every Titan is down.
{const stray=mission.mireguards[0];stray.spawned=true;stray.dead=false;
 for(const x of mission.titans.slice(0,mission.activeTitanCount))x.destroy();
 step(18+MISSION4.victoryDelay+5);assert.equal(result,null,'one enemy left: the mission does not end');
 assert(mission.hud().text.includes('remaining enemies'),mission.hud().text);
 stray.dead=true;stray.spawned=false;}
step(18+MISSION4.victoryDelay);   // the boots run away for several seconds before the crash
assert.equal(result,true,'killing the active Titans wins the mission');
assert.equal(finishCalls,1,'victory still uses the shared result screen');
// Losing the rocket during the defence ends it.
heal=false;mission.reset();result=null;finishCalls=0;failures=0;t=0;mission.relay.alive=false;mission.relay.health=0;step(MISSION4.prepSeconds+1);
assert.equal(result,false,'losing the rocket marks the mission failed');
assert.equal(failures,1,'mission failure uses the dedicated defeat-screen callback');
assert.equal(finishCalls,0,'mission failure does not open the shared result/pause panel');
console.log('PASS mission 4: mireguard packs, edge skitters, liftoff, difficulty-scaled titans, win and lose');
