import assert from 'node:assert/strict';
// Deterministic randomness (orbit angle, meteor scatter) so runs are repeatable.
let seed=12345;Math.random=()=>((seed=Math.imul(seed^seed>>>15,2246822507)+1013904223>>>0)/4294967296);
const root=new URL('../dist/',import.meta.url).href;
const T=await import(root+'vendor/three.module.js');
const {UnitDamage}=await import(root+'combat-collision.js');
const {DestructionWorld}=await import(root+'destruction.js?v=merge-4');
const {PYROCLAST}=await import(root+'pyroclast-config.js?v=461');
const {Pyroclast}=await import(root+'pyroclast.js?v=merge-4');

function fixture({protectedHero=false,dt=1/60}={}){
 const scene=new T.Scene(),events=[],impacts=[],worldImpacts=[],deaths=[];let pyro;
 const damage=new UnitDamage(u=>{if(u.entity===pyro)pyro.destroy();});
 const hero={hits:0,knock:[],motion:{velocity:{x:0,z:0},applyKnockback(v){hero.knock.push(v.clone());}},
  isDamageProtected:()=>protectedHero,receiveEyeHit(){hero.hits++;return true;},active:true};
 const heroUnit={id:'volt',kind:'hero',alive:true,entity:hero,shapes:[{center:new T.Vector3(0,1.48,10),half:{x:.55,y:1,z:.55}}]};
 pyro=new Pyroclast(scene,damage,{getTargets:()=>[heroUnit],trace:()=>null,visible:()=>true,rainLanding:(x,z)=>new T.Vector3(x,0,z),
  onImpact:(p,r,hit,power)=>{impacts.push(r);worldImpacts.push({radius:r,power});},onDeath:(p,o)=>deaths.push(o),onEvent:e=>events.push(e)});
 const step=s=>{for(let i=0;i<Math.round(s/dt);i++)pyro.update(dt);};
 return {scene,damage,pyro,hero,heroUnit,events,impacts,worldImpacts,deaths,step};
}

// Spawn registers one boss unit with head/torso/leg hit shapes and lights the fire FX.
{
 const f=fixture(),{pyro,damage}=f;
 assert.equal(pyro.spawned,false);assert.equal(pyro.root.visible,false);assert.equal(damage.units.length,0);
 pyro.spawn();
 assert.equal(damage.units.length,1);assert.equal(pyro.combatUnit.health,PYROCLAST.health);
 assert.deepEqual(pyro.combatUnit.shapes.map(s=>s.part),['head','torso','legs']);
 assert(pyro.id.startsWith('evac-raider'),'own projectiles skip the boss');
 assert(pyro.root.visible&&pyro.fx.enabled!==false&&!pyro.aura.visible&&!pyro.headGlow.visible);
 assert(pyro.model.flames.length>=7,'persistent head/body flames');assert(!pyro.model.parts.jetL&&!pyro.model.parts.jetR,'no boot jets');assert(pyro.jets&&pyro.jets.boots.length===2&&pyro.jets.bursts.length>=2,'boot jets and lateral burst jets exist');assert(!pyro.fieryAura&&!pyro.fireTrail,'the body aura and fire trail ribbon are gone');assert(pyro.model.capes.length>=3,'burning cape panels');
 assert.equal(PYROCLAST.fireballs.speed,60);assert.equal(pyro.modifyDamage(100,null,'head'),150);assert.equal(pyro.modifyDamage(100,null,'torso'),100);
 const head=pyro.combatUnit.shapes[0].center,legs=pyro.combatUnit.shapes[2].center;assert(head.y>legs.y+1.5,'upright hit boxes');
 console.log('PASS spawn: one boss unit, 3 hit shapes, head ×1.5, persistent flames');
}

// A fireball impact applies its configured power to real building-section health.
{
 const f=fixture(),world=new DestructionWorld(),section=world.addChunk({building:'pyroclast-test',type:'wall',floor:0,x:0,y:12,z:0,size:[2.5,2.72,.32]});
 f.pyro.options.onImpact=(point,radius,hit,power)=>world.impact(point,power,radius,hit?.section||null,{source:'pyroclast'});
 f.pyro.spawn();f.pyro.explodeFireball({art:{group:{visible:true}}},new T.Vector3(0,12,0),{section});
 assert.equal(section.hp,0,'fireball damage reaches and destroys a building section');
 assert.equal(section.scorch,.72,'the hit leaves the destruction system scorch response');
}

// A full cycle flies above ground and runs fireballs → tornadoes → fireballs → meteors at any frame rate.
for(const dt of [1/30,1/60,1/120]){
 const f=fixture({dt}),{pyro,hero,step}=f;pyro.spawn();
 let minClear=Infinity,sawWarn=0,warnBeforeImpact=true,maxTornadoes=0,lifted=false;
 const seen=new Set();
 for(let i=0;i<Math.round(40/dt);i++){
  if(pyro.stats.attacks>4)break;pyro.update(dt);seen.add(pyro.attack);
  const p=pyro.root.position;minClear=Math.min(minClear,p.y-pyro.ground(p.x,p.z));
  maxTornadoes=Math.max(maxTornadoes,pyro.tornadoes.length);
  const warns=pyro.fx.decals.filter(d=>d.kind==='warn').length;sawWarn=Math.max(sawWarn,warns);
  for(const m of pyro.meteors){if(m.art&&!pyro.fx.decals.includes(m.warn))warnBeforeImpact=false;
   if(m.age<m.telegraph&&m.art)warnBeforeImpact=false;}
  if(hero.knock.some(v=>v.y>=PYROCLAST.tornadoes.lift-.01))lifted=true;
 }
 const s=pyro.stats;
 assert(['fireballs','tornadoes','meteors'].every(a=>seen.has(a)),'all three attacks used: '+[...seen]);
 assert(s.fireballs>=PYROCLAST.fireballs.count&&s.fireballs%PYROCLAST.fireballs.count===0);assert.equal(s.tornadoes,PYROCLAST.tornadoes.count);assert.equal(s.meteors,PYROCLAST.meteors.count+1,'16 meteors plus the finale');
 assert.equal(maxTornadoes,PYROCLAST.tornadoes.count,'moving tornado hazards');
 assert(sawWarn>=3,'several meteor landing rings telegraphed at once');assert(warnBeforeImpact,'each meteor waits for its warning ring');
 assert(minClear>=3,'stays airborne: clearance '+minClear.toFixed(2));
 assert(s.heroHits>0&&hero.hits>0,'attacks hurt the hero');assert(lifted,'tornado throws the hero upward');
 assert(f.impacts.length>=s.fireballs,'fireballs and meteors break the world');
 assert(f.worldImpacts.some(i=>i.power===PYROCLAST.fireballs.buildingPower),'fireballs carry configured building-impact power');
 assert(f.worldImpacts.some(i=>i.power===PYROCLAST.tornadoes.buildingPower),'tornadoes periodically damage nearby buildings');
 assert(f.worldImpacts.some(i=>i.power===PYROCLAST.meteors.buildingPower),'meteors damage nearby buildings');
 assert(f.worldImpacts.some(i=>i.power===PYROCLAST.meteors.finale.buildingPower),'the finale meteor has stronger building damage');
 assert.equal(pyro.meteors.length,0);assert.equal(pyro.fx.decals.filter(d=>d.kind==='warn').length,0,'warning rings removed after impact');
 console.log('PASS cycle @'+Math.round(1/dt)+'fps:',JSON.stringify(s),'min clearance',minClear.toFixed(1));
}

// Tornadoes are telegraphed by warning rings, then rise in a ring around the hero (not at the boss) and close in.
{
 const f=fixture(),{pyro,heroUnit}=f;pyro.spawn();const c=PYROCLAST.tornadoes,hero=heroUnit.shapes[0].center;
 let warned=0;while(pyro.stats.tornadoes===0&&pyro.time<20){pyro.update(1/60);if(pyro.attack==='tornadoes'&&pyro.state.name==='windup')warned=Math.max(warned,pyro.fx.decals.filter(d=>d.kind==='warn').length);}
 assert.equal(warned,c.count,'one warning ring per tornado during the wind-up');
 assert.equal(pyro.fx.decals.filter(d=>d.kind==='warn').length,0,'tornado warnings cleared on spawn');
 const starts=pyro.tornadoes.map(t=>t.position.clone()),dist=starts.map(p=>Math.hypot(p.x-hero.x,p.z-hero.z));
 assert(dist.every(d=>Math.abs(d-c.spawnRadius)<1),'spawn ring radius '+dist.map(d=>d.toFixed(1)));
 const angles=starts.map(p=>Math.atan2(p.z-hero.z,p.x-hero.x)).sort((a,b)=>a-b),gaps=angles.map((a,i)=>((angles[(i+1)%angles.length]-a)+Math.PI*2)%(Math.PI*2));
 assert(gaps.every(g=>Math.abs(g-Math.PI*2/c.count)<.05),'evenly surround the hero');
 assert(pyro.tornadoes.every(t=>t.target===heroUnit));
 assert.equal(pyro.tornadoPool[0].outer.geometry.parameters.height,c.height);assert.equal(c.radius,4.6);assert.equal(c.height,24);
 // They arrange into a wall between Pyroclast and the hero, and Pyroclast hovers behind it.
 for(let i=0;i<60*4;i++)pyro.update(1/60);
 {const away=pyro.wallAway,side={x:-away.z,z:away.x},rel=pyro.tornadoes.map(t=>({a:(t.position.x-hero.x)*away.x+(t.position.z-hero.z)*away.z,s:(t.position.x-hero.x)*side.x+(t.position.z-hero.z)*side.z}));
  assert(rel.length===c.count,'all funnels alive');
  assert(Math.max(...rel.map(r=>r.a))-Math.min(...rel.map(r=>r.a))<1.5,'in a straight line across the line of sight: '+rel.map(r=>r.a.toFixed(1)));
  const ss=rel.map(r=>r.s).sort((x,y)=>x-y);assert(ss.every((v,i)=>i===0||Math.abs(v-ss[i-1]-c.wallSpacing)<1.5),'evenly spaced: '+ss.map(v=>v.toFixed(1)));
  const lineA=rel[0].a,py=(pyro.root.position.x-hero.x)*away.x+(pyro.root.position.z-hero.z)*away.z;
  assert(lineA>c.wallDistanceEnd-1&&lineA<c.wallDistance+1,'the wall stands between them: '+lineA.toFixed(1));assert(py>lineA+3,'and Pyroclast hovers behind it: '+py.toFixed(1)+' vs '+lineA.toFixed(1));}
 assert.equal(c.life,15,'tornadoes last twice as long');assert.equal(c.redirectSeconds,2);assert.equal(c.chaseChance,.8);
 {const t=pyro.tornadoes[0],first=t.nextRoll;let seq=[.9,.25];const rnd=Math.random;Math.random=()=>seq.length?seq.shift():.5;t.age=t.nextRoll;pyro.update(1/60);Math.random=rnd;
  assert.equal(t.chase,false,'a roll above the chase chance drifts in a random direction');assert(Math.abs(t.randomHeading-.25*Math.PI*2)<1e-6);assert(Math.abs(t.nextRoll-(first+2))<1e-9,'next course change is 2 s later');}
 assert(f.worldImpacts.some(i=>i.power===c.buildingPower),'tornadoes apply periodic world impacts');
 console.log('PASS tornado warnings, ring spawn around hero at',dist.map(d=>d.toFixed(1)).join(','),'→ wall');
}

// Fireballs do not track: they fly the straight line they were thrown along (horizontal heading never changes), whatever the hero does.
{
 const f=fixture(),{pyro,heroUnit}=f;pyro.spawn();const c=PYROCLAST.fireballs;assert.equal(c.homing,0,'homing is off');
 const center=heroUnit.shapes[0].center,heading=new Map();let t=0,drift=0,seen=0;
 for(let i=0;i<Math.round(9/(1/60));i++){t+=1/60;center.set(Math.sin(t*.9)*24,6+Math.abs(Math.sin(t*1.3))*20,20+Math.cos(t*.9)*12);f.hero.motion.velocity={x:Math.cos(t*.9)*21.6,z:-Math.sin(t*.9)*10.8};pyro.update(1/60);
  for(const fb of pyro.fireballs){const h=Math.atan2(fb.velocity.x,fb.velocity.z);if(!heading.has(fb))heading.set(fb,h);else{seen++;drift=Math.max(drift,Math.abs(Math.atan2(Math.sin(h-heading.get(fb)),Math.cos(h-heading.get(fb)))));}}}
 assert(seen>20,'fireballs were observed in flight');assert(drift<1e-6,'fireballs hold their heading, no tracking: '+drift);
 console.log('PASS fireballs fly straight, no tracking, max heading drift',drift.toExponential(1));
}

// Animation rig: alternating-hand volley, readable attack poses, stun slump, flinch and streaming cloth.
{
 const f=fixture(),{pyro}=f;pyro.spawn();const P=pyro.model.parts,hands=[];
 const orig=pyro.launchFireball.bind(pyro);pyro.launchFireball=()=>{hands.push(pyro.nextHand);return orig();};
 const seen={};const watch=()=>{const s=pyro.state.name,a=pyro.attack;
  if(a==='meteors'&&s==='windup'&&pyro.state.t>pyro.state.duration*.95)seen.meteorArms=Math.max(P.shoulderL.rotation.x,P.shoulderR.rotation.x);
  if(a==='tornadoes'&&s==='windup'&&pyro.state.t>pyro.state.duration*.95)seen.tornadoRaise=Math.min(P.shoulderL.rotation.z,-P.shoulderR.rotation.z);
  if(a==='tornadoes'&&s==='attack'&&pyro.state.t>.2)seen.slam=Math.max(seen.slam??-9,P.torso.rotation.x);
  if(a==='fireballs'&&s==='windup')seen.cock=Math.min(seen.cock??0,P.elbowR.rotation.x);};
 for(let i=0;i<40*60;i++){pyro.update(1/60);watch();}
 assert.deepEqual(hands.slice(0,3),['R','L','R'],'fireballs alternate hands');
 assert(seen.cock<-1.5,'throwing elbow cocked back: '+seen.cock);
 assert(seen.tornadoRaise>1.6,'arms sweep up to summon tornadoes: '+seen.tornadoRaise);
 assert(seen.slam>.25,'aerial slam hunches the torso: '+seen.slam);
 assert(seen.meteorArms<-2.2,'both arms raised to call meteors: '+seen.meteorArms);
 const g=fixture(),q=g.pyro;q.spawn();for(let i=0;i<60;i++)q.update(1/60);q.stun(3);for(let i=0;i<60;i++)q.update(1/60);
 assert(q.model.parts.head.rotation.x>.4&&q.model.parts.torso.rotation.x>.3,'stunned boss slumps');
 const h=fixture(),r=h.pyro;r.spawn();for(let i=0;i<90;i++)r.update(1/60);const before=r.model.parts.torso.rotation.x;
 h.damage.hurt(r.combatUnit,600,null,'torso');for(let i=0;i<5;i++)r.update(1/60);
 assert(r.model.parts.torso.rotation.x<before-.08,'damage flinch snaps the torso back');
 const k=fixture(),c=k.pyro;c.spawn();c.velocity.set(0,0,0);c.rig.update(1/60,{t:0,mode:'flying',state:{name:'pause',t:0,duration:1},attack:null,stunned:false,localVel:new T.Vector3(0,0,0),look:{pitch:0,yaw:0},throw:{}});
 for(let i=0;i<120;i++)c.rig.update(1/60,{t:i/60,mode:'flying',state:{name:'pause',t:0,duration:1},attack:null,stunned:false,localVel:new T.Vector3(0,0,13),look:{pitch:0,yaw:0},throw:{}});
 assert(c.rig.flow>.7&&c.model.parts.cape.rotation.x>.4,'cape streams back at speed');
 assert(pyro.model.root.children.length&&pyro.model.trims.length>10&&pyro.model.capes.length===3);
 console.log('PASS rig: hands',hands.slice(0,3).join(''),'poses',JSON.stringify(Object.fromEntries(Object.entries(seen).map(([a,b])=>[a,+b.toFixed(2)]))));
}

// The finale meteor takes its aim once, right before it launches: it fires at where the hero is at that moment.
{
 const f=fixture(),{pyro,heroUnit}=f;pyro.spawn();const center=heroUnit.shapes[0].center;
 pyro.target=heroUnit;pyro.spawnMeteor(0,true);const m=pyro.meteors.find(x=>x.finale);assert(m,'finale spawned');
 assert(m.warn.mesh.visible===false,'no telegraph before launch');
 const run=(sec)=>{for(let i=0;i<Math.round(sec*60);i++)pyro.updateMeteors(1/60);};
 const start=m.landing.clone();center.set(start.x+40,5,start.z-25);run(m.telegraph-.2);
 assert(m.landing.distanceTo(start)<1e-6,'does not chase the hero while gathering');
 center.set(start.x-35,5,start.z+30);run(.3);
 assert(m.shown&&Math.hypot(m.landing.x-center.x,m.landing.z-center.z)<1e-3,'aims at the hero position taken at launch');
 assert(m.warn.mesh.visible,'telegraph appears at launch at the new spot');
 console.log('PASS finale meteor aims at the launch-time hero position');
}

// Fireball combo: embers gather into his hands during the windup, before the first throw, and clear afterwards.
{
 const f=fixture(),{pyro}=f;pyro.spawn();pyro.state={name:'pause',t:0,duration:0};pyro.beginAttack('fireballs');
 f.step(.7);
 const live=pyro.motes.filter(m=>m.on&&m.mesh.visible);
 assert(pyro.state.name==='windup'&&pyro.stats.fireballs===0,'still winding up');
 assert(live.length>=8,'embers are gathering during the windup: '+live.length);
 const m=live.sort((a,b)=>b.age-a.age)[0],d0=m.mesh.position.distanceTo(pyro.handPosition(m.hand)),age0=m.age;f.step(.1);
 assert(!m.on||m.age<=age0||m.mesh.position.distanceTo(pyro.handPosition(m.hand))<d0,'embers move toward the hands');
 f.step(3);assert(pyro.motes.every(m=>!m.on),'embers gone once the combo is thrown');
 console.log('PASS fireball combo: fire gathers at the hands during the windup');
}

// Fire Tornado: energy also gathers in his hands during the windup, then clears once the tornadoes are summoned.
{
 const f=fixture(),{pyro}=f;pyro.spawn();pyro.state={name:'pause',t:0,duration:0};pyro.beginAttack('tornadoes');
 f.step(1.2);
 assert(pyro.state.name==='windup'&&pyro.stats.tornadoes===0,'tornado still winding up');
 const live=pyro.motes.filter(m=>m.on&&m.mesh.visible);
 assert(live.length>=8,'embers are gathering during the tornado windup: '+live.length);
 f.step(4);assert(pyro.motes.every(m=>!m.on),'embers gone once the tornadoes are summoned');
 console.log('PASS fire tornado: energy gathers at the hands during the windup');
}

// Overheat: after the final meteor attack he sinks to just above the street, stunned and smoking, for 4 s, then flies again.
{
 const f=fixture(),{pyro}=f;pyro.spawn();pyro.state={name:'pause',t:0,duration:0};pyro.beginAttack('meteors');
 let guard=0;while(!(pyro.state.name==='pause'&&pyro.attack===null)&&guard++<20*60)f.step(1/60);
 assert.equal(pyro.stats.overheats,1,'overheats after the meteor attack');
 assert(Math.abs(pyro.stunRemaining-PYROCLAST.overheat.seconds)<.1,'stunned for 4 s');
 const y0=pyro.root.position.y;f.step(3);
 const floor=pyro.street(pyro.root.position.x,pyro.root.position.z);
 assert(pyro.root.position.y<y0&&pyro.root.position.y-floor<3.6,'floats close to the ground');
 assert(pyro.meteorFX.smoke.some(s=>s.mesh.visible),'smoke while overheated');
 f.step(1.3);assert.equal(pyro.stunRemaining,0);assert.equal(pyro.overheatLeft,0);
 console.log('PASS overheat after the final meteor: descend, stunned and smoking 4 s');
}

// Meteor spectacle: sky rift, target beams, meteors falling out of the rift, a giant finale, debris and crater fires.
{
 const f=fixture(),{pyro,heroUnit}=f;pyro.spawn();const c=PYROCLAST.meteors,FX=pyro.meteorFX,hero=heroUnit.shapes[0].center;
 let riftOpen=0,maxBeams=0,fromRift=true,finale=null,debris=0,fires=0,smoke=0;
 let after=0;for(let i=0;i<60*60&&after<6*60;i++){pyro.update(1/60);if(finale&&!pyro.meteors.includes(finale))after++;
  riftOpen=Math.max(riftOpen,FX.riftState.open);maxBeams=Math.max(maxBeams,FX.beams.filter(b=>b.active).length);
  for(const m of pyro.meteors){if(m.start.y<c.riftHeight-5)fromRift=false;if(m.finale)finale=m;}
  debris=Math.max(debris,FX.debris.filter(d=>d.mesh.visible).length);fires=Math.max(fires,FX.fires.filter(d=>d.mesh.visible).length);smoke=Math.max(smoke,FX.smoke.filter(d=>d.mesh.visible).length);}
 assert(riftOpen>.9,'rift opens over the target area');assert(fromRift,'meteors fall out of the rift');
 assert(maxBeams>=3,'each telegraphed meteor raises a target beam');
 assert(finale&&finale.radius===c.finale.radius&&Math.hypot(finale.landing.x-hero.x,finale.landing.z-hero.z)<.01,'giant finale meteor lands on the hero');
 assert(debris>5&&fires>=3&&smoke>10,'impacts throw debris, leave crater fires and smoke: '+[debris,fires,smoke]);
 assert(FX.riftState.target===0&&FX.beams.every(b=>!b.active),'rift closes and beams clear after the shower');
 // Dying mid-shower closes the rift.
 const g=fixture(),q=g.pyro;q.spawn();while(!(q.attack==='meteors'&&q.state.name==='attack'))q.update(1/60);
 g.damage.hurt(q.combatUnit,1e6,null,'torso');for(let i=0;i<8*60;i++)q.update(1/60);
 assert.equal(q.meteorFX.riftState.target,0,'rift closes when Pyroclast falls');
 console.log('PASS meteor spectacle: rift',riftOpen.toFixed(2),'beams',maxBeams,'debris',debris,'fires',fires,'smoke',smoke);
}

// Damage-protected heroes are not hurt; stun pauses attacks.
{
 const f=fixture({protectedHero:true}),{pyro,hero,step}=f;pyro.spawn();step(24);
 assert.equal(hero.hits,0);assert.equal(pyro.stats.heroHits,0);
 const g=fixture(),q=g.pyro;q.spawn();q.stun(20);g.step(6);assert.equal(q.stats.attacks,0,'stunned boss does not attack');
 console.log('PASS protection and stun');
}

// Killing him through the shared damage system: falls, explodes, reports defeat, and reset clears him.
{
 const f=fixture(),{pyro,damage,step}=f;pyro.spawn();step(3);
 damage.hurt(pyro.combatUnit,PYROCLAST.health*.25,null,'torso');assert.equal(pyro.mode,'flying');assert.equal(pyro.combatUnit.health,PYROCLAST.health*.75);
 damage.hurt(pyro.combatUnit,1e6,null,'head');
 assert.equal(pyro.mode,'dying');assert.equal(pyro.combatUnit.alive,false);assert.equal(pyro.combatUnit.shapes.length,0);
 step(PYROCLAST.deathSeconds+.2);
 assert.equal(pyro.mode,'dead');assert.equal(pyro.root.visible,false);assert.equal(f.deaths.length,1);assert.equal(f.deaths[0].large,true);
 assert(f.events.includes('Pyroclast is falling!')&&f.events.includes('Pyroclast defeated.'));
 pyro.reset();assert.equal(damage.units.length,0);assert.equal(pyro.spawned,false);assert.equal(pyro.fx.decals.length,0);
 pyro.spawn();assert.equal(damage.units.length,1);assert.equal(pyro.combatUnit.health,PYROCLAST.health);
 console.log('PASS death, defeat event and respawn');
}

// Damage flinches and flashes him red, but not again inside the flinch cooldown; a >=75% Thunder Punch ragdolls him.
{
 const f=fixture(),{pyro}=f;pyro.spawn();f.step(1.2);
 const before=pyro.flinches||0;
 for(let i=0;i<10;i++){pyro.combatUnit.health-=40;f.step(.1);}
 assert.equal((pyro.flinches||0)-before,1,'sustained damage flinches once inside the cooldown (got '+((pyro.flinches||0)-before)+')');
 assert(PYROCLAST.flinchCooldown>=1,'flinch cooldown is configured');
 f.step(PYROCLAST.flinchCooldown+.2);
 pyro.combatUnit.health-=40;f.step(1/60);
 assert.equal((pyro.flinches||0)-before,2,'flinches again once the cooldown is over');
 assert(pyro.recoil>.5,'the flinch kicks his whole body back');
 assert(pyro.hitFlash>.5,'a hit flashes him');
 assert(Object.values(pyro.model.materials).some(m=>m.isMeshStandardMaterial&&m.emissive.r>.3&&m.emissive.g<m.emissive.r),'the flash is red');
 f.step(.6);assert(pyro.recoil<.05,'the recoil settles back into the hover');
 f.step(1);assert(pyro.hitFlash<.05&&Object.values(pyro.model.materials).every(m=>!m.isMeshStandardMaterial||m.emissive.r<.05),'the flash fades');
}
{
 const f=fixture(),{pyro}=f;pyro.spawn();f.step(1);
 assert.equal(pyro.punchRagdoll(new T.Vector3(10,6,0),.5),false,'below 75% charge: no ragdoll');assert(!pyro.ragdoll);
 assert.equal(pyro.punchRagdoll(new T.Vector3(18,10,0),.9),true,'a 90% punch ragdolls him');assert(pyro.ragdoll);
 const x0=pyro.root.position.x;f.step(.6);
 assert(pyro.root.position.x>x0+3,'he is flung');assert(Math.abs(pyro.root.rotation.x)+Math.abs(pyro.root.rotation.z)>.2,'he tumbles');
 for(const v of [pyro.root.position.x,pyro.root.position.y,pyro.root.position.z])assert(Number.isFinite(v));
 assert.equal(pyro.punchRagdoll(new T.Vector3(18,10,0),1),false,'no second ragdoll while tumbling');
 f.step(3);assert(!pyro.ragdoll,'the ragdoll ends');assert.equal(pyro.mode,'flying','he resumes flying');
 assert(Math.abs(pyro.root.rotation.x)<=Math.PI+1e-6&&Math.abs(pyro.root.rotation.z)<=Math.PI+1e-6);
 f.step(4);assert(Math.abs(pyro.root.rotation.x)<.6&&Math.abs(pyro.root.rotation.z)<.6,'he rights himself');
 assert(pyro.root.position.y>0,'he is back in the air');
 console.log('PASS Pyroclast: flinch cooldown, red flash, 75% punch ragdoll and recovery');
}

// Army units (tanks, soldiers) carry plain {x,y,z} shape centres; Pyroclast must still measure to them (Mission 3 crashed on this).
{
 const f=fixture(),{pyro}=f;
 const plain={id:'tank',kind:'tank',alive:true,entity:{},shapes:[{center:{x:1,y:2,z:3},half:{x:1,y:1,z:1}}]};
 const p=pyro.heroPosition(plain);
 assert(p.isVector3&&p.x===1&&p.y===2&&p.z===3);assert.equal(typeof p.distanceTo,'function');
 assert.equal(pyro.heroPosition(f.heroUnit),f.heroUnit.shapes[0].center,'hero centres are returned as-is');
}
console.log('PASS pyroclast accepts plain army-unit centres');
{
 // Flight jets: the boots burn while flying, hard direction changes fire lateral bursts, and a stunned boss fires none.
 const {pyro,step}=fixture();pyro.spawn();step(8);
 assert(pyro.jets.group.visible&&pyro.jets.boots.every(j=>j.mesh.visible),'boot jets burn while flying');
 assert(pyro.jets.burstsFired>0,'sharp direction changes fire lateral bursts: '+pyro.jets.burstsFired);
 const n=pyro.jets.burstsFired;pyro.stun(3);step(1.2);assert.equal(pyro.jets.burstsFired,n,'no bursts while stunned');
 console.log('PASS Pyroclast flight jets: boot jets, lateral bursts, none while stunned');
}
{ // The finale leaves a lasting fire that hurts a hero touching it, and a direct hit ragdolls the hero.
 const f=fixture(),{pyro,hero,heroUnit}=f;pyro.spawn();hero.downs=[];hero.knockdown=v=>{hero.downs.push(v.clone());return true;};
 const center=heroUnit.shapes[0].center;pyro.target=heroUnit;pyro.spawnMeteor(0,true);const m=pyro.meteors.find(x=>x.finale);
 center.set(m.landing.x,1.48,m.landing.z);
 for(let i=0;i<60*8&&!pyro.finaleFires?.length;i++)pyro.update(1/60);
 assert(pyro.finaleFires?.length===1,'the finale leaves a fire where it lands');assert(hero.downs.length>=1,'a direct finale hit knocks the hero into a ragdoll');
 const before=hero.hits;for(let i=0;i<60*30;i++)pyro.update(1/60);
 assert(hero.hits>before+5,'standing in the fire keeps hurting: '+(hero.hits-before));
 assert(pyro.finaleFires.length>=1&&pyro.finaleFires[0].x===m.landing.x,'the first fire is still burning 30 s later');
 pyro.state={name:'pause',t:0,duration:1e9};pyro.fireballs=[];pyro.tornadoes=[];pyro.meteors=[];pyro.meteorQueue=[];center.set(m.landing.x+60,1.48,m.landing.z);pyro.update(1/60);const h2=hero.hits;for(let i=0;i<120;i++)pyro.update(1/60);assert.equal(hero.hits,h2,'no harm away from the fire');
 pyro.reset();assert.equal(pyro.finaleFires.length,0,'the fire ends with the mission');
 console.log('PASS finale fire lasts and ragdolls on a direct hit');
}
{ // Small meteors are aimed at the hero's current position with a tight scatter, even while moving.
 const f=fixture(),{pyro,hero,heroUnit}=f;pyro.spawn();hero.motion.velocity={x:10,z:0};heroUnit.entity.motion=hero.motion;pyro.target=heroUnit;
 const c=PYROCLAST.meteors,center=heroUnit.shapes[0].center,off=[];
 for(let i=0;i<9;i++){pyro.meteors=[];pyro.spawnMeteor(i,false);const m=pyro.meteors.at(-1);off.push([m.landing.x-center.x,Math.hypot(m.landing.x-center.x,m.landing.z-center.z)]);}
 assert(off.every(([,d])=>d<=c.aimSpread+1e-6),'aimed at current hero position (tight scatter), without stale velocity lead: '+off.map(o=>o[1].toFixed(1)));
 console.log('PASS small meteors aim at the current hero position');}

// The finale leaves no instant ring: a ground shockwave rolls outward, hurts a grounded hero it reaches and passes under a jumping one.
{
 const f=fixture(),{pyro,heroUnit}=f;pyro.spawn();const c=PYROCLAST.meteors.finale.shockwave,center=heroUnit.shapes[0].center;
 pyro.spawnShockwave(new T.Vector3(0,0,0));const w=pyro.shockwaves[0];assert(w&&pyro.scene.children.includes(w.mesh),'shockwave spawned');
 pyro.updateShockwaves(1/6);const bright=w.mesh.material.opacity;
 pyro.updateShockwaves(1/3);assert(bright>w.mesh.material.opacity*3,'the expanding shockwave flashes brightly to telegraph its jump hazard');
 let hits=0;const orig=pyro.hurtHeroes.bind(pyro);pyro.hurtHeroes=(...a)=>{hits++;return orig(...a);};
 // a hero standing on the street 30 m out, and a second pass with one jumping over it
 center.set(30,1,0);for(let i=0;i<60*4;i++)pyro.updateShockwaves(1/60);
 assert.equal(hits,1,'grounded hero is hit once as the wave passes');
 w.hit.clear();w.r=c.startRadius;hits=0;center.set(30,1+c.height+1.5,0);for(let i=0;i<60*4;i++)pyro.updateShockwaves(1/60);
 assert.equal(hits,0,'a hero above the wall is not hit');
 for(let i=0;i<60*10;i++)pyro.updateShockwaves(1/60);assert.equal(pyro.shockwaves.length,0,'wave removed at max radius');
 console.log('PASS finale shockwave: expands, hits grounded heroes once, can be jumped');
}
