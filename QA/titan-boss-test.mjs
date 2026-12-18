// TITAN-06 boss: every attack on the real GLB rig and baked clips, its counters and weak points, with stand-in heroes
// that record hits and knockback. Run: node QA/titan-boss-test.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {registerHooks} from 'node:module';
registerHooks({resolve(name,ctx,next){return name==='three'?{url:new URL('../dist/vendor/three.module.js',import.meta.url).href,shortCircuit:true}:next(name,ctx);}});
const THREE=await import('../dist/vendor/three.module.js');
const {GLTFLoader}=await import('../dist/vendor/GLTFLoader.js');
const {UnitDamage,traceImpact}=await import('../dist/combat-collision.js?v=merge-4');
const {TitanBoss}=await import('../dist/titan.js');
const {TITAN}=await import('../dist/titan-config.js');
const {TITAN_MOVES}=await import('../dist/titan-moves.js');

const file=fs.readFileSync(new URL('../dist/city-assets/forge-mecha/titan-06-starfox.glb',import.meta.url));
async function loadModel(){const g=await new GLTFLoader().parseAsync(file.buffer.slice(file.byteOffset,file.byteOffset+file.length),'');return{scene:g.scene,animations:g.animations};}

function hero(name,x,z,{y=0,active=false}={}){
 const root=new THREE.Object3D();root.position.set(x,y,z);
 return{name,root,active,enabled:true,hits:[],knocks:[],downs:[],knockdown(v,o){this.downs.push({v:v.clone(),o});return true;},motion:{velocity:new THREE.Vector3(),applyKnockback(v){this.owner.knocks.push(v.clone());}},
  receiveEyeHit(point,power){this.hits.push({point:new THREE.Vector3().copy(point),power});}};
}
async function arena({heroes,sections=[],config=TITAN,redirect=null,seed=1,rainLanding=null,impacts=null}={}){
 for(const h of heroes)h.motion.owner=h;
 let s=seed;const random=()=>{s=(s*16807)%2147483647;return (s-1)/2147483646;};
 const damage=new UnitDamage(unit=>unit.entity.destroy?.());
 const units=new Map();
 const getTargets=()=>heroes.filter(h=>h.enabled).map((h,i)=>{let u=units.get(h);if(!u){u={id:'hero-'+i,kind:'hero',entity:h};units.set(h,u);}u.alive=true;u.shapes=[{center:h.root.position.clone().add(new THREE.Vector3(0,1.4,0)),half:{x:.5,y:1,z:.5},rotation:h.root.quaternion.clone()}];return u;});
 const events=[];
 const titan=new TitanBoss(new THREE.Scene(),damage,await loadModel(),{random,getTargets,groundHeight:()=>0,bounds:{minX:-116,maxX:116,minZ:-116,maxZ:116},
  getBuildingBoxes:()=>sections.map(c=>({minX:c.body.position.x-c.size[0]/2,maxX:c.body.position.x+c.size[0]/2,minZ:c.body.position.z-c.size[2]/2,maxZ:c.body.position.z+c.size[2]/2})),
  trace:(a,b,owner,r)=>traceImpact(a,b,{sections,targets:getTargets(),radius:r}),redirect,rainLanding,onImpact:(p,r,hit,extra)=>impacts?.push({y:p.y,hit:!!hit,power:extra?.power??null}),onEvent:e=>events.push(e)},config);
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

// ---- Rocket Fist: telegraphed lane, launch at the clip's 1.125 s, then the real gauntlet hunts its target ----------
// It comes back round for more hits (hitCooldown apart, up to maxHits), the Titan fights on meanwhile without the
// Knuckle Blaster, and it docks back in its socket once the hunt is over.
{
 const R=TITAN.rocketPunch,target=hero('target',8,40,{active:true}),A=await arena({heroes:[target]});const T=A.titan;T.spawn({x:0,z:0},0);
 A.step(.5);T.force('rocketPunch');
 until(A,()=>T.attack==='rocketPunch');
 until(A,()=>A.titan.fx.lane.visible);
 const launch=until(A,()=>T.fist.state==='out');
 assert(Math.abs(T.clipTime()-R.launchAt)<.05,'fist launches at the source clip time');
 assert(A.events.some(e=>/hunting you/.test(e)),'the hunt is announced');
 const fore=T.bones.forearmR.getWorldPosition(new THREE.Vector3());
 let farthest=0,fightsOn=null,last=0;const hitTimes=[];
 until(A,()=>{farthest=Math.max(farthest,T.bones.forearmR.getWorldPosition(new THREE.Vector3()).distanceTo(fore));
  if(T.fist.hits>last){hitTimes.push(T.fist.time);last=T.fist.hits;}
  if(T.fist.state==='out'&&T.attack&&T.attack!=='rocketPunch')fightsOn??=T.attack;
  return T.fist.state==='return';},20);
 assert(T.fist.hits>=2&&T.fist.hits<=R.maxHits&&T.fist.hits===T.stats.heroHits.rocketPunch,'the seeker comes back round for more: '+T.fist.hits+' fist hits');
 for(let i=1;i<hitTimes.length;i++)assert(hitTimes[i]-hitTimes[i-1]>=R.hitCooldown-1e-6,'re-hits only after the cooldown');
 assert(target.downs.length>=1&&target.downs[0].o.source==='titan-rocket-fist'&&target.downs[0].v.length()>15,'the rocket fist ragdolls the hero');
 assert(farthest>25,'the gauntlet bone itself flew out ('+farthest.toFixed(1)+' m)');
 assert(fightsOn&&!['rocketPunch','kneelFire'].includes(fightsOn),'the Titan fights on while its fist hunts: '+fightsOn);
 until(A,()=>T.fist.state==='docked',20);A.step(1/60);
 assert(T.bones.forearmR.position.distanceTo(new THREE.Vector3(0,3.19,0))<.6,'gauntlet back in its socket');
 report.rocketFist={launchAt:+launch.toFixed(2),flew:+farthest.toFixed(1),hits:T.fist.hits,hitTimes:hitTimes.map(t=>+t.toFixed(1)),fightsOn};
}
// A hero who keeps running rings round the Titan faster than the fist is hunted for the full chase, then it goes home.
{
 const R=TITAN.rocketPunch,target=hero('runner',0,40,{active:true}),A=await arena({heroes:[target]});const T=A.titan;T.spawn({x:0,z:0},0);
 let angle=0;const run=dt=>{angle+=22/40*dt;target.root.position.set(Math.sin(angle)*40,0,Math.cos(angle)*40);};
 A.step(.3,1/60,()=>run(1/60));T.force('rocketPunch');until(A,()=>T.fist.state==='out',10,1/60,()=>run(1/60));
 const launchDir=T.fist.dir.clone();let turned=0;
 const out=until(A,()=>{turned=Math.max(turned,T.fist.dir.angleTo(launchDir));return T.fist.state!=='out';},20,1/60,()=>run(1/60));
 if(T.fist.hits<R.maxHits)assert(out>=R.chaseSeconds-.1,'hunted for the full '+R.chaseSeconds+' s ('+out.toFixed(1)+' s)');
 assert(turned>2,'it chased the runner round ('+turned.toFixed(2)+' rad off its launch line)');
 assert(T.fist.travel>R.chaseSpeed*(R.chaseSeconds-1),'kept flying the whole time');
 until(A,()=>T.fist.state==='docked',20,1/60,()=>run(1/60));
 report.chase={seconds:+out.toFixed(1),turned:+turned.toFixed(2),hits:T.fist.hits};
}
// Buildings do not stop it: it smashes straight through a wall to reach the hero behind it.
{
 const target=hero('behind',0,40,{active:true}),A=await arena({heroes:[target],sections:[section(0,12,22,40,24,3)]});const T=A.titan;T.spawn({x:0,z:0},0);
 A.step(.3);T.force('rocketPunch');until(A,()=>T.fist.state==='out');
 until(A,()=>target.hits.length>0||T.fist.state!=='out',12);
 assert(T.fist.smashes>=1&&T.stats.worldImpacts>=1,'smashed through the wall ('+T.fist.smashes+' impacts)');
 assert(T.fist.hits>=1,'and still reached the hero behind it');
 report.smash={impacts:T.fist.smashes};
}
// A whole building in its path (roof 30 m up): the fist tunnels through at its own height, never popping up onto
// the roof (the street, not the rooftop, is its altitude floor), and each smash carries the tunnelling power.
{
 const block=section(0,15,24,16,30,10),inBlock=(x,z)=>Math.abs(x)<8&&Math.abs(z-24)<5,impacts=[];
 const target=hero('behind',0,44,{active:true}),A=await arena({heroes:[target],sections:[block],impacts,rainLanding:(x,z)=>inBlock(x,z)?{y:30}:null});const T=A.titan;T.spawn({x:0,z:0},0);
 A.step(.3);T.force('rocketPunch');until(A,()=>T.fist.state==='out');let peak=0,maxStep=0,last=T.fist.pos.clone();
 until(A,()=>{if(inBlock(T.fist.pos.x,T.fist.pos.z))peak=Math.max(peak,T.fist.pos.y);maxStep=Math.max(maxStep,T.fist.pos.distanceTo(last));last.copy(T.fist.pos);return target.hits.length>0||T.fist.state!=='out';},12);
 assert(peak>0&&peak<20,'flies through the building at its own height, not over the roof (peak '+peak.toFixed(1)+' m inside the footprint)');
 assert(maxStep<TITAN.rocketPunch.speed/60*1.5,'no jump in its flight ('+maxStep.toFixed(2)+' m in one frame)');
 const smash=impacts.filter(i=>i.hit);assert(smash.length>=2&&smash.every(i=>i.power===TITAN.rocketPunch.smashPower),'tunnelling smashes ('+smash.length+') at power '+TITAN.rocketPunch.smashPower);
 assert(T.fist.hits>=1,'and reaches the hero behind the building');
 report.tunnel={peak:+peak.toFixed(1),smashes:smash.length,maxStep:+maxStep.toFixed(2)};
}
// An indestructible landmark turns the fist back instead of letting it fly hidden inside.
{
 const wall=section(0,12,22,40,24,3);wall.indestructible=true;
 const target=hero('behind',0,40,{active:true}),A=await arena({heroes:[target],sections:[wall]});const T=A.titan;T.spawn({x:0,z:0},0);
 A.step(.3);T.force('rocketPunch');until(A,()=>T.fist.state==='out');
 until(A,()=>T.fist.state!=='out',12);
 assert(T.fist.state==='return'&&T.fist.pos.z<23&&target.hits.length===0,'glances off the landmark and flies home (z '+T.fist.pos.z.toFixed(1)+')');
}
// Shoot the flying fist down: disarmed (no Rocket Fist or Knuckle Blaster) for good.
{
 const target=hero('gunner',0,55,{active:true}),A=await arena({heroes:[target]});const T=A.titan;T.spawn({x:0,z:0},0);
 A.step(.3);T.force('rocketPunch');until(A,()=>T.fist.state==='out');A.step(.15);
 const fistShape=T.combatUnit.shapes.find(s=>s.part==='fist');
 for(let i=0;i<5;i++)A.damage.hurt(T.combatUnit,150,fistShape.center,'fist');
 A.step(.05);
 assert.equal(T.fist.state,'down','fist shot down');assert(T.disarmed,'Titan disarmed');assert.equal(T.stats.fistDowns,1);
 for(let i=0;i<200;i++)assert(!['rocketPunch','kneelFire'].includes(T.chooseAttack()),'no fist attacks while disarmed');
 A.step(TITAN.rocketPunch.downSeconds+25);
 assert.equal(T.fist.state,'down','destroyed fist is never recalled');assert(T.disarmed,'Titan stays disarmed');
 report.disarm={permanent:true};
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
 T.force('rocketPunch');until(A,()=>T.fist.state==='out',15);until(A,()=>T.fist.state==='docked',25);
 assert(a.hits.length>=1&&b.hits.length>=1&&T.fist.legs===1,'Overdrive fist ricochets into a second hero');
 T.force('chestBeam');until(A,()=>T.beam?.phase==='beam',8);
 assert.equal(T.beam.duration,TITAN.chestBeam.overdriveSeconds,'Overdrive beam sweeps across and back');
 A.damage.hurt(T.combatUnit,1e6,T.aimPoint(),'chest');
 assert.equal(T.mode,'dying');assert.equal(T.combatUnit.shapes.length,0,'no hit boxes once defeated');
 A.step(TITAN.deathSeconds+.2);assert.equal(T.mode,'dead');assert(Math.abs(T.root.rotation.x)>1.3,'toppled');
 assert(A.events.includes('TITAN-06 defeated.'));
}
// ---- Authored gaits: planted feet in Walk and the step-turns, soles on the ground ------------------------------
{
 const A=await arena({heroes:[hero('a',0,40)]});const T=A.titan;T.spawn({x:0,z:0},0);
 const get=n=>T.bones[n],skinned=[];T.model.scene.traverse(o=>{if(o.isSkinnedMesh&&o.name!=='TITAN-06 neon kit')skinned.push(o);});
 const feet={L:[],R:[]};for(const m of skinned){const p=m.geometry.attributes.position,j=m.geometry.attributes.skinIndex;for(let i=0;i<p.count;i++){const n=m.skeleton.bones[j.getX(i)].name;if(n==='footL'||n==='footR')feet[n.slice(-1)].push({m,i});}}
 const sole=s=>{let y=Infinity;const v=new THREE.Vector3();for(const {m,i} of feet[s]){v.fromBufferAttribute(m.geometry.attributes.position,i);m.applyBoneTransform(i,v);v.applyMatrix4(m.matrixWorld);y=Math.min(y,v.y);}return y;};
 const W=TITAN_MOVES.walk,Tn=TITAN_MOVES.turn,out={};
 for(const [name,speed,rate,stance] of [['Walk',W.speed,0,(s,f)=>{const p=s==='L'?f:(f+.5)%1;return p>.04&&p<W.stance-.04;}],['TurnL',0,Tn.rate,(s,f)=>{const p=s==='L'?f:(f+.5)%1;return p>Tn.swing+.04&&p<.96;}],['TurnR',0,-Tn.rate,(s,f)=>{const p=s==='L'?f:(f+.5)%1;return p>Tn.swing+.04&&p<.96;}]]){
  const a=T.actions[name],clip=a.getClip();T.mixer.stopAllAction();a.reset().play();let drift=0,low=Infinity;const anchor={};
  for(let i=0;i<=96;i++){const t=clip.duration*i/48;T.mixer.setTime(t);T.root.position.set(0,0,speed*t);T.root.rotation.set(0,rate*t,0);T.root.updateMatrixWorld(true);
   for(const sd of ['L','R']){const f=get('foot'+sd).getWorldPosition(new THREE.Vector3());if(stance(sd,(t/clip.duration)%1)){anchor[sd]??=f.clone();drift=Math.max(drift,Math.hypot(f.x-anchor[sd].x,f.z-anchor[sd].z));}else anchor[sd]=null;low=Math.min(low,sole(sd));}}
  assert(drift<.05,name+': planted foot stays put ('+drift.toFixed(3)+' m)');assert(low>-.06,name+': soles stay on the ground ('+low.toFixed(3)+' m)');out[name]={drift:+drift.toFixed(3),sole:+low.toFixed(3)};
 }
 report.gaits=out;
}
// Step-turns: a target behind it is faced by stepping round on the spot, without drifting.
{
 const target=hero('behind',0,-40,{active:true}),A=await arena({heroes:[target]});const T=A.titan;T.spawn({x:0,z:0},0);
 T.state.duration=10;const clips=new Set();A.step(Math.PI/TITAN_MOVES.turn.rate+.8,1/60,()=>clips.add(T.clip));
 assert(clips.has('TurnL')||clips.has('TurnR'),'turns with the stepping clip, not by sliding');
 assert(Math.abs(Math.atan2(Math.sin(T.root.rotation.y-Math.PI),Math.cos(T.root.rotation.y-Math.PI)))<.2,'faces the target');
 assert(Math.hypot(T.root.position.x,T.root.position.z)<1e-6,'turns on the spot');
}
// Walk near, run far.
for(const [z,gait] of [[72,'Walk'],[110,'Run']]){
 const target=hero('t',0,z,{active:true}),A=await arena({heroes:[target]});const T=A.titan;T.spawn({x:0,z:0},0);
 A.step(.2);T.force('rocketPunch');until(A,()=>T.state.name==='approach');A.step(.6);
 assert.equal(T.clip,gait,(z)+' m away: '+gait);
}
// Drop-in entrance: falls from the sky, lands with a knock-back ring, strikes the Taunt, then fights.
{
 const near=hero('near',0,12,{active:true}),A=await arena({heroes:[near]});const T=A.titan;T.spawn({x:0,z:0},0,{intro:'drop'});
 assert(T.root.position.y>50&&T.state.name==='intro','starts high in the sky');
 const land=until(A,()=>T.state.phase==='land');assert(Math.abs(land-TITAN.intro.fall)<.1&&Math.abs(T.root.position.y)<1e-6,'lands after the fall');
 until(A,()=>T.clip==='Taunt',4);until(A,()=>T.state.name==='idle',5);
 assert(near.hits.some(h=>h.power===TITAN.intro.ringPower),'landing shockwave knocks back a hero nearby');
 report.intro={landed:+land.toFixed(2)};
}
// Overdrive opens with a Taunt; damage throws the chest back (flinch spring); crowding during the flip cooldown backs it off.
{
 const a=hero('a',0,8,{active:true}),A=await arena({heroes:[a]});const T=A.titan;T.spawn({x:0,z:0},0);
 A.step(.5);const chest=T.bones.chest,before=chest.getWorldQuaternion(new THREE.Quaternion());
 A.damage.hurt(T.combatUnit,TITAN.health*.55,T.aimPoint(),'chest');A.step(.08);
 assert(chest.getWorldQuaternion(new THREE.Quaternion()).angleTo(before)>.05,'flinches on a heavy hit');
 assert(T.overdrive);until(A,()=>T.state.name==='taunt',20);assert.equal(T.clip,'Taunt','Overdrive roar');
 until(A,()=>T.state.name!=='taunt',5);
 {const y=T.root.rotation.y;a.root.position.set(T.root.position.x+Math.sin(y)*8,0,T.root.position.z+Math.cos(y)*8);}
 T.flipCooldown=8;T.crowd=3;T.state={name:'idle',t:0,duration:5};const back=T.root.position.clone(),away=new THREE.Vector3(-Math.sin(T.root.rotation.y),0,-Math.cos(T.root.rotation.y));
 until(A,()=>T.state.name==='retreat',2);A.step(1);
 assert(T.clip==='Walk'&&T.actions.Walk.timeScale<0,'backs off with the Walk played backwards');assert(T.root.position.clone().sub(back).dot(away)>2,'moves away from the hero');
}
// Death: kneels, then falls forward onto its face.
{
 const a=hero('a',0,40,{active:true}),A=await arena({heroes:[a]});const T=A.titan;T.spawn({x:0,z:0},0);A.step(.3);
 A.damage.hurt(T.combatUnit,1e6,T.aimPoint(),'chest');assert.equal(T.clip,'KneelFire','drops to a knee');
 A.step(TITAN.deathKneel*.9);assert(T.root.rotation.x<.05,'kneels before falling');
 A.step(TITAN.deathSeconds);assert.equal(T.mode,'dead');assert(T.root.rotation.x>1.25,'falls forward');
}
// Cobalt finish, rigid attachments and independent combat signals.
{
 const a=hero('a',0,50,{active:true}),A=await arena({heroes:[a]});const T=A.titan;T.spawn({x:0,z:0},0);
 const c=T.cyber.counts;for(const k of ['armor','navy','steel','amber','white','black','socket','lens'])assert(c[k]>0,'palette role '+k);

 const neon=T.cyber.neon;assert(neon.isSkinnedMesh&&neon.skeleton.bones.includes(T.bones.forearmR),'neon kit shares the skeleton');
 const lit=new Set(Array.from(neon.geometry.attributes.skinIndex.array).filter((_,i)=>i%4===0).map(i=>neon.skeleton.bones[i].name));
 assert.deepEqual(lit,new Set(['chest','upper_armL','upper_armR','forearmL','forearmR']),'lights stay on their armor');
 const fore=neon.skeleton.bones.indexOf(T.bones.forearmR),si=neon.geometry.attributes.skinIndex;let vi=-1;for(let i=0;i<si.count;i++)if(si.getX(i)===fore){vi=i;break;}
 assert(vi>=0,'forearm line exists');
 const hw=T.cyber.hardware,hs=hw.geometry.attributes.skinIndex;
 assert(hw.isSkinnedMesh&&hw.material===T.cyber.material,'panels share the armor shader');
 const attached=new Set();
 for(let i=0;i<hs.count;i++){
  assert.equal(hw.geometry.attributes.skinWeight.getX(i),1);
  attached.add(hw.skeleton.bones[hs.getX(i)].name);
 }
 for(const name of ['head','chest','pelvis','forearmR','forearmL','footL','footR','shinL','shinR'])assert(attached.has(name),name);
 const color=hw.geometry.attributes.color,swatches=new Set();
 for(let i=0;i<color.count;i++)swatches.add(new THREE.Color().fromBufferAttribute(color,i).getHexString());
 for(const hex of ['2455bd','ffad26','101926'])assert(swatches.has(hex),'missing finish '+hex);
 assert.equal(T.parts.length,16,'hardware adds no hit parts');assert.equal(T.cyber.emitters.length+T.cyber.decals.length,0,'no exhausts or decals');
 T.force('rocketPunch');until(A,()=>T.fist.state==='out'&&T.fist.travel>15);
 const v=new THREE.Vector3().fromBufferAttribute(neon.geometry.attributes.position,vi);neon.applyBoneTransform(vi,v);v.applyMatrix4(neon.matrixWorld);
 assert(v.distanceTo(T.bones.forearmR.getWorldPosition(new THREE.Vector3()))<6,'forearm neon flies with the fist');
 T.combatUnit.health-=300;A.step(1/60);assert(T.cyber.uniforms.hit.value>.5,'hit flash');A.step(1);assert(T.cyber.uniforms.hit.value<.05,'flash fades');
 T.combatUnit.health=T.combatUnit.maxHealth*.4;A.step(2.5);assert(T.overdrive&&T.cyber.uniforms.heat.value>.9,'overdrive heat: '+T.cyber.uniforms.heat.value);
 report.cyber={roles:c,lit:[...lit],panelTriangles:hs.count/3};
}
// Single centre eye: one glowing mono-eye on the head bone replaces the two eye pods; it slides across its visor slit
// towards the target (a hero on the Titan's left moves it left, +x), scans with no target and centres for the beam.
{
 const a=hero('a',30,30,{active:true}),A=await arena({heroes:[a]});const T=A.titan;T.spawn({x:0,z:0},0);
 const eye=T.cyber.eye,si=eye.geometry.attributes.skinIndex,head=eye.skeleton.bones.indexOf(T.bones.head),slide=eye.userData.slide;
 assert(eye.isSkinnedMesh&&eye.name==='TITAN-06 mono-eye'&&slide>.3,'one mono-eye with room to slide');for(let i=0;i<si.count;i++)assert.equal(si.getX(i),head,'eye rides the head');
 assert(!('eye' in T.cyber.counts),'the two source eyes are gone');
 A.step(.5);const left=T.cyber.uniforms.eyeX.value,rel=Math.atan2(Math.sin(T.bearing(T.heroPosition(T.target))-T.root.rotation.y),Math.cos(T.bearing(T.heroPosition(T.target))-T.root.rotation.y));
 assert(left>.1&&Math.abs(left-Math.min(slide,rel*.6))<.1,'looks left towards the hero: '+left.toFixed(2)+' for '+rel.toFixed(2)+' rad');
 a.enabled=false;T.target=null;const seen=[];for(let i=0;i<120;i++){A.step(1/30);seen.push(T.cyber.uniforms.eyeX.value);}
 assert(Math.max(...seen)-Math.min(...seen)>.4,'scans with no target');
 report.cyber.eye={slide:+slide.toFixed(2),left:+left.toFixed(2)};
}
// Frame-rate independence of the fist flight and the beam timing.
for(const hz of [30,120]){
 const target=hero('t',6,40,{active:true}),A=await arena({heroes:[target]});const T=A.titan;T.spawn({x:0,z:0},0);
 A.step(.3,1/hz);T.force('rocketPunch');until(A,()=>T.fist.state==='out',12,1/hz);until(A,()=>T.fist.state==='docked',25,1/hz);
 assert(T.fist.hits>=1&&T.fist.hits<=TITAN.rocketPunch.maxHits,'fist hits at '+hz+' Hz: '+T.fist.hits);
}
console.log('PASS TITAN-06 boss:',JSON.stringify(report));
