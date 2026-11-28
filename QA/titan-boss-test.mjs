// TITAN-06 boss: every attack on the real GLB rig and baked clips, its counters and weak points, with stand-in heroes
// that record hits and knockback. Run: node QA/titan-boss-test.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {registerHooks} from 'node:module';
registerHooks({resolve(name,ctx,next){return name==='three'?{url:new URL('../dist/vendor/three.module.js',import.meta.url).href,shortCircuit:true}:next(name,ctx);}});
const THREE=await import('../dist/vendor/three.module.js');
const {GLTFLoader}=await import('../dist/vendor/GLTFLoader.js');
const {UnitDamage,traceImpact}=await import('../dist/combat-collision.js?v=evac-performance-233');
const {TitanBoss}=await import('../dist/titan.js');
const {TITAN}=await import('../dist/titan-config.js');

const file=fs.readFileSync(new URL('../dist/city-assets/forge-mecha/titan-06-starfox.glb',import.meta.url));
async function loadModel(){const g=await new GLTFLoader().parseAsync(file.buffer.slice(file.byteOffset,file.byteOffset+file.length),'');return{scene:g.scene,animations:g.animations};}

function hero(name,x,z,{y=0,active=false}={}){
 const root=new THREE.Object3D();root.position.set(x,y,z);
 return{name,root,active,enabled:true,hits:[],knocks:[],motion:{velocity:new THREE.Vector3(),applyKnockback(v){this.owner.knocks.push(v.clone());}},
  receiveEyeHit(point,power){this.hits.push({point:new THREE.Vector3().copy(point),power});}};
}
async function arena({heroes,sections=[],config=TITAN,redirect=null,seed=1}={}){
 for(const h of heroes)h.motion.owner=h;
 let s=seed;const random=()=>{s=(s*16807)%2147483647;return (s-1)/2147483646;};
 const damage=new UnitDamage(unit=>unit.entity.destroy?.());
 const units=new Map();
 const getTargets=()=>heroes.filter(h=>h.enabled).map((h,i)=>{let u=units.get(h);if(!u){u={id:'hero-'+i,kind:'hero',entity:h};units.set(h,u);}u.alive=true;u.shapes=[{center:h.root.position.clone().add(new THREE.Vector3(0,1.4,0)),half:{x:.5,y:1,z:.5},rotation:h.root.quaternion.clone()}];return u;});
 const events=[];
 const titan=new TitanBoss(new THREE.Scene(),damage,await loadModel(),{random,getTargets,groundHeight:()=>0,bounds:{minX:-116,maxX:116,minZ:-116,maxZ:116},
  getBuildingBoxes:()=>sections.map(c=>({minX:c.body.position.x-c.size[0]/2,maxX:c.body.position.x+c.size[0]/2,minZ:c.body.position.z-c.size[2]/2,maxZ:c.body.position.z+c.size[2]/2})),
  trace:(a,b,owner,r)=>traceImpact(a,b,{sections,targets:getTargets(),radius:r}),redirect,onImpact:()=>{},onEvent:e=>events.push(e)},config);
 return{titan,damage,events,step:(seconds,dt=1/60,each=null)=>{for(let t=0;t<seconds;t+=dt){each?.(t);titan.update(dt,t);}}};
}
const until=(A,cond,max=30,dt=1/60,each=null)=>{for(let t=0;t<max;t+=dt){each?.(t);A.titan.update(dt);if(cond())return t;}throw Error('timed out: '+cond.toString().slice(0,120));};
const section=(x,y,z,sx,sy,sz)=>({body:{position:{x,y,z},quaternion:{x:0,y:0,z:0,w:1}},size:[sx,sy,sz]});
const report={};

// ---- rig, hit boxes and clip-derived aim ----------------------------------------------------------------
{
 const A=await arena({heroes:[hero('a',0,40)]});const T=A.titan;T.spawn({x:0,z:0},0);
 const parts=T.parts.map(p=>p.part);
 assert.equal(T.parts.length,16,'15 rigid bone parts plus the chest lens');
 for(const p of ['lens','head','chest','pelvis','arm','fist','legs'])assert(parts.includes(p),'hit part '+p);
 const shapes=T.combatUnit.shapes,lens=shapes.find(s=>s.part==='lens'),head=shapes.find(s=>s.part==='head');
 assert(lens.center.distanceTo(T.lensPosition())<1.2,'lens hit box sits on the Muzzle_Chest lens');
 assert(head.center.y>14&&head.center.y<19,'head box at the head ('+head.center.y.toFixed(1)+' m)');
 assert(Math.abs(T.armYaw+.52)<.25,'rocket fist launch axis measured from the clip, ~30 degrees off the facing ('+T.armYaw.toFixed(2)+')');
 report.rig={parts:T.parts.length,armYaw:+T.armYaw.toFixed(3)};
}

// ---- Rocket Fist: telegraphed lane, launch at the clip's 1.125 s, real gauntlet flies, hits, returns, docks ----
{
 const target=hero('target',8,40,{active:true}),A=await arena({heroes:[target]});const T=A.titan;T.spawn({x:0,z:0},0);
 A.step(.5);T.force('rocketPunch');
 until(A,()=>T.attack==='rocketPunch');
 until(A,()=>A.titan.fx.lane.visible);
 const launch=until(A,()=>T.fist.state==='out');
 assert(Math.abs(T.clipTime()-TITAN.rocketPunch.launchAt)<.05,'fist launches at the source clip time');
 const fore=T.bones.forearmR.getWorldPosition(new THREE.Vector3());
 let farthest=0;until(A,()=>{farthest=Math.max(farthest,T.bones.forearmR.getWorldPosition(new THREE.Vector3()).distanceTo(fore));return T.fist.state==='hover'||T.fist.state==='return';});
 assert(target.hits.length===1&&target.knocks[0].length()>15,'fist strikes the target once with a heavy knockback');
 assert(farthest>25,'the gauntlet bone itself flew out ('+farthest.toFixed(1)+' m)');
 until(A,()=>T.fist.state==='docked');until(A,()=>T.state.name==='idle');
 assert(T.bones.forearmR.position.distanceTo(new THREE.Vector3(0,3.19,0))<.6,'gauntlet back in its socket');
 report.rocketFist={launchAt:+launch.toFixed(2),flew:+farthest.toFixed(1),hits:target.hits.length};
}
// Sidestep after the aim locks: the lane is fixed and the homing is light, so a lateral dash avoids it.
{
 const target=hero('dodger',0,42,{active:true}),A=await arena({heroes:[target]});const T=A.titan;T.spawn({x:0,z:0},0);
 A.step(.3);T.force('rocketPunch');until(A,()=>T.punch?.locked);
 until(A,()=>T.state.name==='idle',12,1/60,()=>{if(T.fist.state!=='docked'||T.punch?.locked)target.root.position.x=Math.min(target.root.position.x+30/60,14);});
 assert.equal(target.hits.length,0,'a sidestep after the lock dodges the fist');
}
// Shoot the flying fist down: disarmed (no Rocket Fist or Knuckle Blaster) until it is recalled and docks.
{
 const target=hero('gunner',0,55,{active:true}),A=await arena({heroes:[target]});const T=A.titan;T.spawn({x:0,z:0},0);
 A.step(.3);T.force('rocketPunch');until(A,()=>T.fist.state==='out');A.step(.15);
 const fistShape=T.combatUnit.shapes.find(s=>s.part==='fist');
 for(let i=0;i<5;i++)A.damage.hurt(T.combatUnit,150,fistShape.center,'fist');
 A.step(.05);
 assert.equal(T.fist.state,'down','fist shot down');assert(T.disarmed,'Titan disarmed');assert.equal(T.stats.fistDowns,1);
 for(let i=0;i<200;i++)assert(!['rocketPunch','kneelFire'].includes(T.chooseAttack()),'no fist attacks while disarmed');
 const back=until(A,()=>T.fist.state==='docked',20);
 assert(back>TITAN.rocketPunch.downSeconds,'fist lies on the ground, then is recalled ('+back.toFixed(1)+' s)');
 report.disarm={recalledAfter:+back.toFixed(1)};
}

// ---- Chest Beam: lens charge (weak point), sweep across the target at their height, cover and dodges -------
{
 const target=hero('target',0,30,{active:true}),A=await arena({heroes:[target]});const T=A.titan;T.spawn({x:0,z:0},0);
 A.step(.3);T.force('chestBeam');until(A,()=>T.attack==='chestBeam');
 assert(T.lensCharging,'lens charging');assert.equal(T.modifyDamage(100,null,'lens'),TITAN.parts.lensCharging*100,'charging lens takes x'+TITAN.parts.lensCharging);
 const start=until(A,()=>T.beam?.phase==='beam');
 assert(Math.abs(T.clipTime()-TITAN.chestBeam.beamStart)<.05,'beam fires at the source clip time');
 assert(!T.lensCharging&&T.modifyDamage(100,null,'lens')===TITAN.parts.lens*100,'lens x'+TITAN.parts.lens+' outside the charge');
 until(A,()=>T.state.name==='idle');
 assert(target.hits.length>=1,'beam sweeps across the target');
 report.beam={startedAt:+start.toFixed(2),hits:target.hits.length};
}
{
 // Same shot, but a building stands between the Titan and the hero: the beam stops at it.
 const target=hero('covered',0,30,{active:true}),A=await arena({heroes:[target],sections:[section(0,12,22,40,24,3)]});const T=A.titan;T.spawn({x:0,z:0},0);
 A.step(.3);T.force('chestBeam');until(A,()=>T.state.name==='idle'&&T.lastAttack==='chestBeam',20);
 assert.equal(target.hits.length,0,'cover blocks the beam');
}
{
 // Running in under the beam once it fires: the range is locked, so it passes overhead.
 const target=hero('under',0,34,{active:true}),A=await arena({heroes:[target]});const T=A.titan;T.spawn({x:0,z:0},0);
 A.step(.3);T.force('chestBeam');until(A,()=>T.beam?.phase==='beam');
 until(A,()=>T.state.name==='idle',12,1/60,()=>{const p=target.root.position;if(p.length()>11)p.multiplyScalar(1-30/60/p.length());});
 assert.equal(target.hits.length,0,'dashing in under the locked beam dodges it');
}
{
 // A flyer is targeted at its altitude; climbing out of the beam line dodges it.
 const flyer=hero('flyer',0,32,{y:22,active:true}),A=await arena({heroes:[flyer]});const T=A.titan;T.spawn({x:0,z:0},0);
 A.step(.3);T.force('chestBeam');until(A,()=>T.state.name==='idle',12);
 assert(flyer.hits.length>=1,'beam pitches up to hit a flyer');
 const dodge=hero('climber',0,32,{y:22,active:true}),B=await arena({heroes:[dodge]});B.titan.spawn({x:0,z:0},0);
 B.step(.3);B.titan.force('chestBeam');until(B,()=>B.titan.beam?.phase==='beam');
 until(B,()=>B.titan.state.name==='idle',12,1/60,()=>{dodge.root.position.y=Math.min(36,dodge.root.position.y+10/60);});
 assert.equal(dodge.hits.length,0,'a flyer that changes altitude dodges it');
}
// Lens overload: enough damage to the charging lens interrupts the beam and drops the Titan to one knee.
{
 const target=hero('sniper',0,40,{active:true}),A=await arena({heroes:[target]});const T=A.titan;T.spawn({x:0,z:0},0);
 A.step(.3);T.force('chestBeam');until(A,()=>T.attack==='chestBeam');A.step(.3);
 const lens=T.combatUnit.shapes.find(s=>s.part==='lens');for(let i=0;i<4;i++)A.damage.hurt(T.combatUnit,100,lens.center,'lens');
 A.step(.1);
 assert.equal(T.state.name,'stagger','overloaded lens staggers the Titan');assert.equal(T.stats.lensOverloads,1);assert(!T.beam,'beam cancelled');
 A.step(1);assert(T.kneeling,'kneeling while staggered');
 assert.equal(T.modifyDamage(100,null,'head'),100*TITAN.parts.head*TITAN.kneelBonus,'kneeling head takes x'+(TITAN.parts.head*TITAN.kneelBonus));
 const head=T.combatUnit.shapes.find(s=>s.part==='head');assert(head.center.y<14,'head lowered within reach while kneeling ('+head.center.y.toFixed(1)+' m)');
 until(A,()=>T.state.name==='idle',10);
 report.overload={headWhileKneeling:+head.center.y.toFixed(1)};
}

// ---- Knuckle Blaster: kneel, rounds in the source window, leading shots that track flyers, a flank cone, portals ----
{
 const flyer=hero('flyer',0,45,{y:24,active:true}),A=await arena({heroes:[flyer]});const T=A.titan;T.spawn({x:0,z:0},0);
 A.step(.3);T.force('kneelFire');until(A,()=>T.attack==='kneelFire');
 const first=until(A,()=>T.stats.rounds>0);
 assert(Math.abs(T.clipTime()-TITAN.kneelFire.fireStart)<.05,'first round at the source clip time');
 until(A,()=>T.state.name==='idle',12);
 const expected=Math.floor((TITAN.kneelFire.fireEnd-TITAN.kneelFire.fireStart)/TITAN.kneelFire.interval)+1;
 assert.equal(T.stats.rounds,expected,'one round per source interval');
 assert(flyer.hits.length>=expected-3,'rounds track a flyer ('+flyer.hits.length+'/'+expected+')');
 report.blaster={firstRound:+first.toFixed(2),rounds:T.stats.rounds,flyerHits:flyer.hits.length};
}
{
 // Flank: start behind its right shoulder and keep circling faster than it turns while kneeling.
 const flanker=hero('flanker',0,0,{active:true}),A=await arena({heroes:[flanker]});const T=A.titan;T.spawn({x:0,z:0},0);
 let angle=Math.PI*.6;const place=()=>flanker.root.position.set(Math.sin(T.root.rotation.y+angle)*24,0,Math.cos(T.root.rotation.y+angle)*24);place();
 A.step(.2);T.force('kneelFire');until(A,()=>T.state.name==='idle'&&T.lastAttack==='kneelFire',14,1/60,place);
 assert(T.stats.rounds>0,'it still fires');assert.equal(flanker.hits.length,0,'a hero flanking its slow turn is outside the blaster cone');
}
{
 // Rift's portals: a round redirected back crosses into the Titan and damages it.
 const target=hero('target',0,40,{active:true});let made=false;
 const redirect=(round,from,to)=>{if(made||round.redirected||to.z<20)return null;made=true;return{position:new THREE.Vector3(0,12,25),direction:new THREE.Vector3(0,0,-1)};};
 const A=await arena({heroes:[target],redirect});const T=A.titan;T.spawn({x:0,z:0},0);
 A.step(.3);T.force('kneelFire');const before=T.combatUnit.health;until(A,()=>T.stats.redirectHits>0,12);
 assert(T.combatUnit.health<before,'redirected round hurts the Titan');assert.equal(T.stats.redirectedRounds,1);
}

// ---- Backflip Crush: crowding triggers it; takeoff blast, flight away, landing crush, jumpable ring ----------
{
 const hugger=hero('hugger',0,7,{active:true}),runner=hero('runner',-14,40),jumper=hero('jumper',14,40),flyer=hero('flyer',0,40,{y:20});
 const A=await arena({heroes:[hugger,runner,jumper,flyer]});const T=A.titan;T.spawn({x:0,z:0},0);
 const start=until(A,()=>T.attack==='backflip',15);
 assert(start>=1&&start<=TITAN.openingDelay+1.5,'crowding at its feet calls the backflip as soon as it acts ('+start.toFixed(2)+' s)');
 until(A,()=>T.flip?.tookOff);
 assert(hugger.hits.length>=1&&hugger.knocks.at(-1).length()>15,'takeoff blast throws the hugger');
 const from=T.flip.from.clone();
 // Park the others where the ring will pass; the jumper is airborne when it does.
 until(A,()=>T.flip?.landed);
 const land=T.root.position.clone();
 assert(land.distanceTo(from)>12,'flips well away from the crowd ('+land.distanceTo(from).toFixed(1)+' m)');
 for(const [h,r] of [[runner,14],[jumper,14],[flyer,14]]){const a=Math.atan2(h.root.position.x-land.x,h.root.position.z-land.z);h.root.position.x=land.x+Math.sin(a)*r;h.root.position.z=land.z+Math.cos(a)*r;}
 until(A,()=>!T.ring,5,1/60,()=>{jumper.root.position.y=T.ring&&Math.abs(T.ring.radius-14)<4?3:0;});
 assert(runner.hits.some(h=>h.power===TITAN.backflip.ring.power),'shockwave ring hits a grounded hero');
 assert.equal(jumper.hits.length,0,'jumping the ring avoids it');assert.equal(flyer.hits.length,0,'flyers are immune');
 report.backflip={calledAfter:+start.toFixed(1),flew:+land.distanceTo(from).toFixed(1)};
}

// ---- Movement, stomps, knee buckle, Overdrive, death ---------------------------------------------------
{
 const far=hero('far',0,100,{active:true}),feet=hero('feet',0,0),A=await arena({heroes:[far,feet]});const T=A.titan;T.spawn({x:0,z:0},0);
 A.step(.2);T.force('rocketPunch');
 until(A,()=>T.state.name==='approach');
 let stomps=0;until(A,()=>T.state.name==='attack',8,1/60,()=>{const f=T.bones[T.stats.stomps%2?'footR':'footL'].getWorldPosition(new THREE.Vector3());feet.root.position.set(f.x+2,0,f.z);stomps=T.stats.stomps;});
 assert(T.root.position.z>30,'runs to range ('+T.root.position.z.toFixed(1)+' m)');assert(stomps>=2,'footfalls stomp');assert(feet.hits.length>=1,'standing at its feet gets stomped');
 report.run={reached:+T.root.position.z.toFixed(1),stomps};
}
{
 const target=hero('volt',0,8,{active:true}),A=await arena({heroes:[target]});const T=A.titan;T.spawn({x:0,z:0},0);
 const shin=T.combatUnit.shapes.find(s=>s.part==='legs');
 for(let i=0;i<20;i++){A.damage.hurt(T.combatUnit,90,shin.center,'legs');A.step(.1);}
 assert.equal(T.stats.buckles,1,'sustained leg damage buckles a knee');assert.equal(T.state.name,'stagger');
 A.step(1.2);const lens=T.combatUnit.shapes.find(s=>s.part==='lens');assert(lens.center.y<11,'lens lowered within reach ('+lens.center.y.toFixed(1)+' m)');
 report.buckle={lensWhileKneeling:+lens.center.y.toFixed(1)};
}
{
 const a=hero('a',0,36,{active:true}),b=hero('b',14,40),A=await arena({heroes:[a,b]});const T=A.titan;T.spawn({x:0,z:0},0);
 A.damage.hurt(T.combatUnit,TITAN.health*.55,T.aimPoint(),'chest');A.step(.1);
 assert(T.overdrive,'Overdrive below half health');assert(A.events.some(e=>/OVERDRIVE/.test(e)));
 T.force('rocketPunch');until(A,()=>T.state.name==='idle'&&T.lastAttack==='rocketPunch',15);
 assert(a.hits.length===1&&b.hits.length===1,'Overdrive fist ricochets into a second hero');
 T.force('chestBeam');until(A,()=>T.beam?.phase==='beam',8);
 assert.equal(T.beam.duration,TITAN.chestBeam.overdriveSeconds,'Overdrive beam sweeps across and back');
 A.damage.hurt(T.combatUnit,1e6,T.aimPoint(),'chest');
 assert.equal(T.mode,'dying');assert.equal(T.combatUnit.shapes.length,0,'no hit boxes once defeated');
 A.step(TITAN.deathSeconds+.2);assert.equal(T.mode,'dead');assert(Math.abs(T.root.rotation.x)>1.3,'toppled');
 assert(A.events.includes('TITAN-06 defeated.'));
}
// Frame-rate independence of the fist flight and the beam timing.
for(const hz of [30,120]){
 const target=hero('t',6,40,{active:true}),A=await arena({heroes:[target]});const T=A.titan;T.spawn({x:0,z:0},0);
 A.step(.3,1/hz);T.force('rocketPunch');until(A,()=>T.state.name==='idle'&&T.lastAttack==='rocketPunch',12,1/hz);
 assert.equal(target.hits.length,1,'fist hits at '+hz+' Hz');assert.equal(T.fist.state,'docked');
}
console.log('PASS TITAN-06 boss:',JSON.stringify(report));
