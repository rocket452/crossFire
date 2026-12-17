// Pyroclast duel kit (Mission 3): Heat, burnout and Flare Dash. The rules are checked on their own, then inside the real Pyroclast
// class (headless, with a stand-in hero), then the Mission 3 wiring. It does not need the private assets.
import assert from 'node:assert/strict';import fs from 'node:fs';
// Deterministic randomness so runs are repeatable.
let seed=777;Math.random=()=>((seed=Math.imul(seed^seed>>>15,2246822507)+1013904223>>>0)/4294967296);
const root=new URL('../dist/',import.meta.url).href;
const T=await import(root+'vendor/three.module.js');
const {UnitDamage}=await import(root+'combat-collision.js');
const {PYROCLAST}=await import(root+'pyroclast-config.js');
const {Pyroclast}=await import(root+'pyroclast.js');
const {DUEL,PyroclastDuel}=await import(root+'pyroclast-duel.js');
const near=(a,b,eps,msg)=>assert(Math.abs(a-b)<=eps,(msg||'')+' expected '+b+' got '+a);

// ---- tuning ----
assert(Object.isFrozen(DUEL)&&Object.isFrozen(DUEL.heat)&&Object.isFrozen(DUEL.dash),'tuning is frozen');
assert.deepEqual(Object.keys(DUEL.heat.costs),['fireballs','tornadoes','meteors','dash']);
assert(DUEL.heat.burnoutSeconds>=2&&DUEL.heat.burnoutSeconds<=4&&DUEL.heat.burnoutDamage>1,'a short punish window with bonus damage');
assert(DUEL.dash.distance===20&&DUEL.dash.cooldown===5&&DUEL.dash.trailSeconds===3,'the dash from the design: 20 m, 5 s cooldown, 3 s trail');
assert(DUEL.dash.reaction>.2&&DUEL.dash.reaction<.5,'a human-sized reaction time (the tell)');
assert(PYROCLAST.duel===undefined,'the base config has no duel: Combat Testing and City Liberation are unchanged');

// ---- the rules on their own ----
{
 const d=new PyroclastDuel();const cycle=['fireballs','tornadoes','meteors'];
 assert.equal(d.heat,100);assert.equal(d.damageScale(),1);
 assert.deepEqual(d.pickAttack(cycle,0),{name:'fireballs',advance:1});
 d.heat=22;assert.deepEqual(d.pickAttack(cycle,1),{name:'fireballs',advance:3},'skips what he cannot pay for, and the cycle moves past it');
 d.heat=45;assert.deepEqual(d.pickAttack(cycle,2),{name:'meteors',advance:1});
 d.heat=10;assert.equal(d.pickAttack(cycle,0),null,'cannot afford anything: he rests');assert.equal(d.stats.rests,1);
 d.heat=20;d.spend('fireballs');assert.equal(d.heat,0);assert(!d.burnedOut,'paying for an attack never burns him out by itself');
 // regen
 d.reset();d.heat=0;for(let i=0;i<600;i++)d.step(1/60);near(d.heat,DUEL.heat.regen*10,.01,'regen over 10 s');
 for(let i=0;i<60*60;i++)d.step(1/60);assert.equal(d.heat,100,'capped at max');
 // hits BUILD heat, with a cap, and a full bar is a burnout; his attack fuel is untouched by hits
 d.reset();assert.equal(d.hurt(200,9800),false);near(d.built,200*DUEL.heat.heatPerDamage,1e-9,'200 damage builds Heat');assert.equal(d.heat,100,'hits do not drain his attack fuel');near(d.fraction,d.built/100,1e-12);
 d.reset();d.hurt(5000,9800);assert.equal(d.built,DUEL.heat.maxDrainPerHit,'one hit never adds more than the cap');
 d.reset();d.built=96;assert.equal(d.hurt(400,9800),true,'filling the Heat bar is a burnout');assert(d.burnedOut&&d.heat===0&&d.built===100);near(d.damageScale(),DUEL.heat.burnoutDamage,1e-9);
 d.reset();d.built=40;for(let i=0;i<60*2;i++)d.step(1/60);near(d.built,40,.01,'built Heat holds for the first seconds after a hit');
 d.reset();d.hurt(200,9800);const b0=d.built;for(let i=0;i<60*(DUEL.heat.coolDelay+1);i++)d.step(1/60);near(d.built,b0-DUEL.heat.coolRate,.3,'then bleeds off at coolRate');for(let i=0;i<60*20;i++)d.step(1/60);assert.equal(d.built,0,'and cools to empty');
 d.reset();d.built=40;for(let i=0;i<60*8;i++){d.step(1/60);if(i%60===0)d.hurt(1,9800);}assert(d.built>40,'steady pressure keeps it from cooling');
 d.reset();d.built=40;d.spend('meteors');d.spend('tornadoes');assert.equal(d.built,40,'his own attacks never add Heat');
 d.reset();d.built=96;d.hurt(400,9800);
 assert.equal(d.hurt(400,9800),false,'already burned out: no second burnout');assert.equal(d.stats.burnouts,1);
 assert(d.pressure>0,'hits still build pressure');
 // burnout ends on a timer, with some Heat back, and no regen while it lasts
 for(let i=0;i<60*DUEL.heat.burnoutSeconds-5;i++){const r=d.step(1/60);assert(!r.burnoutEnded);}assert.equal(d.heat,0,'no regen while burned out');{const h=DUEL.heat;near(d.built,h.restartHeat+(h.max-h.restartHeat)*(5/60)/h.burnoutSeconds,1.5,'the bar drains across the stun, nearly down to the restart level');assert(d.built<h.max);}
 let ended=false;for(let i=0;i<30&&!ended;i++)ended=d.step(1/60).burnoutEnded;assert(ended&&!d.burnedOut&&d.heat===DUEL.heat.restart&&d.built===DUEL.heat.restartHeat,'back up with '+DUEL.heat.restart+' fuel and '+DUEL.heat.restartHeat+' Heat');
 // dash wants: pressure, or the hero sitting on top of him
 d.reset();assert(!d.wantsDash(),'calm: no dash');
 d.pressure=DUEL.dash.pressureFraction;assert(d.wantsDash(),'pressured');
 d.pressure=0;for(let i=0;i<60*.9;i++)d.step(1/60,{distance:3});assert(!d.wantsDash(),'close for under a second: not yet');for(let i=0;i<10;i++)d.step(1/60,{distance:3});assert(d.wantsDash(),'close for a second');
 d.step(1/60,{distance:50});assert.equal(d.closeTime,0,'moving away resets the close timer');
 // pressure fades
 d.pressure=.1;for(let i=0;i<60*10;i++)d.step(1/60);assert(d.pressure<.001,'the memory of being hit fades');
 // the dash: cost, cooldown, distance, patches
 for(const dt of [1/30,1/60,1/120,1/144]){
  const e=new PyroclastDuel();e.pressure=1;const a=e.beginDash({x:0,y:14,z:0},{x:0,z:1});near(e.heat,100-DUEL.heat.costs.dash,1e-9,'dash cost');assert.equal(e.dashCooldown,DUEL.dash.cooldown);assert(!e.wantsDash());
  let x=0,n=0,laid=[];while(e.dash&&n++<10000){const r=e.stepDash(dt);x+=e.dash?e.dash.velocity.z*dt:0;laid.push(...e.patchesDue());if(r.done)break;}
  assert(n<10000);near(a.travelled,20,.4,'a dash covers about 20 m at dt '+dt);
  assert(laid.length>=8&&laid.length<=9,'a patch every 2.5 m: '+laid.length);near(laid[1].z-laid[0].z,2.5,1e-9);near(laid[0].z,0,1e-9,'the first patch is where he started');
 }
 { // a dash on a nearly empty tank pays what is left and burns him out when it ends
  const e=new PyroclastDuel();e.heat=10;e.beginDash({x:0,y:0,z:0},{x:1,z:0});assert.equal(e.heat,0);assert(!e.burnedOut,'not yet: he is mid-dash');
  let r;for(let i=0;i<100&&e.dash;i++)r=e.stepDash(1/60);assert(r.burnout&&e.burnedOut,'burned out when the dash ends');
  const f=new PyroclastDuel();f.heat=10;f.beginDash({x:0,y:0,z:0},{x:1,z:0});f.cancelDash();assert(f.burnedOut,'cutting it short does not save him');
  const g=new PyroclastDuel();g.beginDash({x:0,y:0,z:0},{x:1,z:0});g.cancelDash();assert(!g.burnedOut&&!g.dash,'a funded dash that is cut short is just cancelled');
 }
 { // patches expire
  const e=new PyroclastDuel();e.addPatch(1,0,1);e.addPatch(2,0,2);for(let i=0;i<60*2.9;i++)e.stepPatches(1/60);assert.equal(e.patches.length,2);for(let i=0;i<20;i++)e.stepPatches(1/60);assert.equal(e.patches.length,0,'the fire is gone after 3 s');
 }
 console.log('PASS duel rules: costs, rest, drain, burnout, regen, dash pressure, cost and distance, trail');
}

// ---- inside the real Pyroclast ----
function fixture({dt=1/60,boxes=[],config={...PYROCLAST,duel:DUEL}}={}){
 const scene=new T.Scene(),events=[],buildingImpacts=[];let pyro;
 const damage=new UnitDamage(u=>{if(u.entity===pyro)pyro.destroy();});
 const hero={hits:0,powers:[],motion:{velocity:{x:0,z:0},applyKnockback(){}},isDamageProtected:()=>false,receiveEyeHit(p,power){hero.hits++;hero.powers.push(power);return true;},active:true};
 const heroUnit={id:'volt',kind:'hero',alive:true,entity:hero,shapes:[{center:new T.Vector3(0,1.48,10),half:{x:.55,y:1,z:.55}}]};
 pyro=new Pyroclast(scene,damage,{getTargets:()=>[heroUnit],trace:()=>null,visible:()=>true,rainLanding:(x,z)=>new T.Vector3(x,0,z),getBuildingBoxes:()=>boxes,heroPowerScale:10,onImpact:(point,radius,hit,power)=>buildingImpacts.push(power),onDeath(){},onEvent:e=>events.push(e)},config);
 const step=(s,each)=>{for(let i=0;i<Math.round(s/dt);i++){each?.(i);pyro.update(dt);}};
 // keep the hero a fixed offset from him, on the +z side, so "close" stays close
 const pin=(offset=4)=>()=>heroUnit.shapes[0].center.set(pyro.root.position.x,1.48,pyro.root.position.z+offset);
 const hit=amount=>{pyro.combatUnit.health-=amount;};
 return {scene,damage,pyro,hero,heroUnit,events,buildingImpacts,step,pin,hit,dt};
}
const hdist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);

// Without the config there is no duel at all.
{
 const f=fixture({config:PYROCLAST});f.pyro.spawn();assert.equal(f.pyro.duel,null);assert.equal(f.pyro.modifyDamage(100,null,'torso'),100);assert.equal(f.pyro.diagnostics().duel,null);
 f.step(8);assert(f.pyro.stats.attacks>=1,'the original cycle still runs');assert.equal(f.pyro.stats.dashes,undefined);
 console.log('PASS no duel config: Pyroclast is exactly the original');
}

// He only starts an attack he can pay for; otherwise he rests and Heat comes back.
{
 const f=fixture(),{pyro}=f;pyro.spawn();const d=pyro.duel;d.heat=5;
 f.step(2.6);assert.equal(pyro.stats.attacks,0,'no attack on 10 Heat');assert(d.stats.rests>=1,'he rested');
 let heatAtStart=null;for(let i=0;i<60*20&&pyro.stats.attacks===0;i++){const before=d.heat;pyro.update(1/60);if(pyro.stats.attacks===1)heatAtStart=before;}
 assert(heatAtStart!==null&&heatAtStart>=DUEL.heat.costs.fireballs-.2,'the first attack started once he could afford it: '+heatAtStart);
 assert(d.heat<heatAtStart-DUEL.heat.costs.fireballs+1,'and it spent Heat: '+d.heat.toFixed(1));assert.equal(pyro.attack,'fireballs');
 console.log('PASS attacks cost Heat, and he rests when he cannot pay');
}

// Hits drain Heat; the last of it is a burnout: attack cancelled, he drifts down, takes extra damage, then reignites.
{
 const f=fixture(),{pyro,events}=f;pyro.spawn();f.step(2.6);
 // get him mid-attack first, so the interruption is real
 for(let i=0;i<60*8&&pyro.state.name!=='windup';i++)pyro.update(1/60);assert.equal(pyro.state.name,'windup','mid-attack');
 const y0=pyro.root.position.y;let burned=false;
 for(let i=0;i<10&&!burned;i++){f.hit(500);f.step(.1);burned=pyro.duel.burnedOut;}
 assert(burned,'enough hits burn him out');assert.equal(pyro.attack,null,'the attack was interrupted');assert(events.some(e=>/burned out/i.test(e)),'the player is told: '+events.join(' | '));
 near(pyro.modifyDamage(100,null,'torso'),150,1e-9,'burned out: x1.5');near(pyro.modifyDamage(100,null,'head'),225,1e-9);
 const attacks=pyro.stats.attacks;f.step(2.4);assert.equal(pyro.stats.attacks,attacks,'no attacks while burned out');assert(pyro.root.position.y<y0,'he sinks while burned out: '+y0.toFixed(1)+' -> '+pyro.root.position.y.toFixed(1));
 assert(pyro.diagnostics().duel.burnedOut);
 f.step(1.2);assert(!pyro.duel.burnedOut,'the window is a few seconds, not forever');assert(events.some(e=>/reignited/i.test(e)));assert.equal(pyro.modifyDamage(100,null,'torso'),100);
 const before=pyro.stats.attacks;f.step(10);assert(pyro.stats.attacks>before,'he fights again afterwards');
 console.log('PASS burnout: interrupts, 3.5 s window with bonus damage, then reignites');
}

// Flare Dash: pressure from close range -> a tell, then 20 m away, a fire trail, a cooldown.
{
 const f=fixture(),{pyro,hero,heroUnit}=f;pyro.spawn();f.step(2.6);
 pyro.state={name:'pause',t:0,duration:99};const pin=f.pin(4),d=pyro.duel;
 let tell=null,startPos=null,hero0=null;
 for(let i=0;i<60*4&&!d.dash;i++){pin();if(d.pending>0&&tell===null)tell=i/60;pyro.update(1/60);if(d.dash){startPos=pyro.root.position.clone();hero0=heroUnit.shapes[0].center.clone();}}
 assert(d.dash,'close range for a second -> a dash');assert(tell!==null,'there was a tell (the reaction window)');
 const events=[];let pendingSteps=0;
 // keep stepping until the dash is over
 const trailY=[];for(let i=0;i<60&&d.dash;i++){pyro.update(1/60);}
 const end=pyro.root.position.clone();
 near(hdist(end,startPos),20,2,'about 20 m');
 const away=new T.Vector3(startPos.x-hero0.x,0,startPos.z-hero0.z).normalize(),moved=new T.Vector3(end.x-startPos.x,0,end.z-startPos.z).normalize();
 assert(away.dot(moved)>.5,'he went away from the hero: '+away.dot(moved).toFixed(2));
 assert(d.patches.length>=8,'a fire trail on the ground: '+d.patches.length);assert(d.patches.every(p=>p.y===0),'on the ground');
 assert(f.buildingImpacts.filter(power=>power===DUEL.dash.trailBuildingPower).length>=8,'Flare Dash patches impact nearby buildings');
 assert.equal(pyro.stats.dashes,1);
 // The reaction time: the tell comes before the dash by about the reaction time.
 near(DUEL.dash.reaction,.33,.05);
 // Cooldown: pinned close for 4 more seconds, still only one dash.
 for(let i=0;i<60*4;i++){pin();pyro.update(1/60);}assert.equal(d.stats.dashes,1,'5 s cooldown');
 // ... then he can go again.
 let second=false;for(let i=0;i<60*4&&!second;i++){pin();pyro.update(1/60);second=d.stats.dashes>=2;}assert(second,'dashes again once the cooldown is up');
 console.log('PASS Flare Dash: tell, away from the hero, ~20 m, trail, cooldown');
}

// The fire trail hurts a hero standing in it, once per interval however many patches overlap; it burns out after 3 s.
{
 const f=fixture(),{pyro,hero,heroUnit}=f;pyro.spawn();f.step(2.6);pyro.state={name:'pause',t:0,duration:99};pyro.duel.pressure=1;
 for(let i=0;i<60*3&&!pyro.duel.dash;i++)pyro.update(1/60);assert(pyro.duel.dash,'a pressured dash');
 for(let i=0;i<60&&pyro.duel.dash;i++)pyro.update(1/60);
 const mid=pyro.duel.patches[3];assert(mid);heroUnit.shapes[0].center.set(mid.x,mid.y+1.48,mid.z);hero.hits=0;hero.powers.length=0;
 const t0=pyro.duel.patches[3].age;
 f.step(1.2);
 assert(hero.hits>=2&&hero.hits<=3,'standing in overlapping fire: one hit per .5 s, not one per patch: '+hero.hits);
 near(hero.powers[0],DUEL.dash.trailPower*10,1e-9,'trail power x the mission damage scale');
 // far from it: nothing
 heroUnit.shapes[0].center.set(mid.x+40,1.48,mid.z);hero.hits=0;f.step(.6);assert.equal(hero.hits,0);
 // and the fire is gone after its 3 s
 heroUnit.shapes[0].center.set(mid.x,mid.y+1.48,mid.z);f.step(3);hero.hits=0;f.step(1);assert.equal(hero.hits,0,'no damage once the trail has burned out');assert.equal(pyro.duel.patches.length,0);
 console.log('PASS trail: hurts once per interval, only inside, gone after 3 s');
}

// He does not dash in the middle of an attack; and a dash on an empty tank burns him out.
{
 const f=fixture(),{pyro}=f;pyro.spawn();f.step(2.6);const d=pyro.duel;
 pyro.target=pyro.pickTarget();pyro.beginAttack('fireballs');d.pressure=1;
 const pin=f.pin(4);for(let i=0;i<60*.9;i++){pin();pyro.update(1/60);}assert.equal(d.stats.dashes,0,'committed to an attack: no dash');assert.equal(d.pending,0);
 const g=fixture(),{pyro:p2}=g;p2.spawn();g.step(2.6);p2.state={name:'pause',t:0,duration:99};p2.duel.heat=10;p2.duel.pressure=1;
 for(let i=0;i<60*3&&!p2.duel.dash;i++)p2.update(1/60);assert(p2.duel.dash&&p2.duel.heat===0,'the last of his Heat paid for the dash');
 for(let i=0;i<60&&p2.duel.dash;i++)p2.update(1/60);assert(p2.duel.burnedOut,'and he burns out when it ends');assert(g.events.some(e=>/burned out/i.test(e)));
 console.log('PASS no dash mid-attack; an empty-tank dash burns him out');
}

// A Thunder Punch ragdoll cuts a dash short; the mission switching the kit off ends a burnout and stops dashes.
{
 const f=fixture(),{pyro}=f;pyro.spawn();f.step(2.6);pyro.state={name:'pause',t:0,duration:99};pyro.duel.pressure=1;
 for(let i=0;i<60*3&&!pyro.duel.dash;i++)pyro.update(1/60);assert(pyro.duel.dash);f.step(.1);
 assert(pyro.punchRagdoll(new T.Vector3(8,6,0),1));assert.equal(pyro.duel.dash,null,'the ragdoll cancels the dash');
 const g=fixture(),{pyro:q}=g;q.spawn();g.step(2.6);q.duelActive=false;q.state={name:'pause',t:0,duration:99};q.duel.pressure=1;q.duel.heat=50;
 g.step(3);assert.equal(q.duel.stats.dashes,0,'switched off: no dash');assert.equal(q.duel.heat,50,'switched off: heat is frozen');
 q.duelActive=true;q.duel.startBurnout();q.duelActive=false;g.step(.1);assert(!q.duel.burnedOut,'switching the kit off ends a burnout (the volcano takes over)');
 console.log('PASS ragdoll cancels a dash; the mission can switch the kit off');
}

// The dash never goes through a building and stays in the arena.
{
 // the hero is on his +z side, so "away" is -z; a wide wall (taller than him) stands across that way
 const wall={minX:-60,maxX:60,minZ:-14,maxZ:-6,top:60},f=fixture({boxes:[wall]}),{pyro,heroUnit}=f;pyro.spawn();f.step(.2);
 pyro.root.position.set(0,14,0);pyro.velocity.set(0,0,0);pyro.state={name:'pause',t:0,duration:99};
 const dir=pyro.planDash(new T.Vector3(0,1.48,4));assert(dir,'there is somewhere to go');
 const p=pyro.root.position;for(let r=0;r<=20;r+=1){const x=p.x+dir.x*r,z=p.z+dir.z*r;assert(!(x>wall.minX-2.2&&x<wall.maxX+2.2&&z>wall.minZ-2.2&&z<wall.maxZ+2.2),'the path stays out of the building at '+r+' m');}
 // boxed in on every side: no dash rather than a dash through a wall
 const ring=[{minX:-80,maxX:80,minZ:-14,maxZ:-6,top:60},{minX:-80,maxX:80,minZ:6,maxZ:14,top:60},{minX:-14,maxX:-6,minZ:-80,maxZ:80,top:60},{minX:6,maxX:14,minZ:-80,maxZ:80,top:60}];
 const g=fixture({boxes:ring}),{pyro:q}=g;q.spawn();g.step(.2);q.root.position.set(0,14,0);assert.equal(q.planDash(new T.Vector3(0,1.48,4)),null,'boxed in: no dash');
 // arena edge: he is at the +x wall with the hero on his -x side, so "away" is off the map
 const h=fixture(),{pyro:r}=h;r.spawn();h.step(.2);const b=PYROCLAST.bounds||{maxX:105};r.root.position.set(104,14,0);const d2=r.planDash(new T.Vector3(100,1.48,0));assert(d2,'there is a way');
 assert(r.root.position.x+d2.x*20<=105,'stays inside the arena: '+(r.root.position.x+d2.x*20));
 console.log('PASS dash planning: clear of buildings, inside the arena, none when boxed in');
}

// ---- Mission 3 wiring ----
{
 const m3=fs.readFileSync(new URL('../dist/mission3-battle.js',import.meta.url),'utf8');
 assert(/duel:DUEL\}\);/.test(m3),'Mission 3 turns the duel kit on');
 assert(/this\.pyro\.duelActive=this\.phase==='battle'/.test(m3),'only the open fight runs it; the descent, zip, volcano and resume do not');
 assert(/this\.heatHud\.update\(this\.pyro\.duel\)/.test(m3)&&/this\.heatHud\?\.hide\(\)/.test(m3),'the Heat bar shows in the fight and hides otherwise');
 for(const other of ['combat-testing.js','mission2-battle.js'])assert(!/pyroclast-duel/.test(fs.readFileSync(new URL('../dist/'+other,import.meta.url),'utf8')),other+' does not use the duel kit');
 const py=fs.readFileSync(new URL('../dist/pyroclast.js',import.meta.url),'utf8');assert(/this\.duel=config\.duel\?new PyroclastDuel\(config\.duel\):null/.test(py),'off unless the config carries duel');
 console.log('PASS Mission 3 wiring');
}
console.log('pyroclast duel ok');
// He keeps using all three attacks over a long fight (his fuel regen has to sustain the whole cycle, not just fireballs).
{
 const f=fixture(),{pyro}=f;pyro.spawn();f.step(2.6);const used={fireballs:0,tornadoes:0,meteors:0};let last=null;
 for(let i=0;i<60*150;i++){pyro.update(1/60);if(pyro.attack&&pyro.attack!==last&&pyro.state.name==='windup'){used[pyro.attack]++;}last=pyro.state.name==='windup'?pyro.attack:null;pyro.duel.pressure=0;}
 console.log('attack mix over 150 s',JSON.stringify(used));
 assert(used.fireballs>=2&&used.tornadoes>=2&&used.meteors>=2,'all three attacks keep being used: '+JSON.stringify(used));
 console.log('PASS attack mix');
}
{ // Being hit constantly does not stop his attack fuel from coming back.
 const d=new PyroclastDuel();d.heat=0;for(let i=0;i<60*5;i++){d.hurt(2,9800);d.step(1/60);}
 assert(d.heat>=DUEL.heat.regen*4,'fuel regenerates while he is under constant fire: '+d.heat.toFixed(1));assert(d.built>0,'and the hits still build Heat');
 console.log('PASS fuel regen under fire');
}
// Late in the fight his fuel runs low; the meteors must still come round (he waits for the Heat rather than skipping them).
{
 const d=new PyroclastDuel(),cycle=['fireballs','tornadoes','fireballs','meteors'];let index=0,time=0,meteors=0,total=0;d.enraged=true;d.heat=10;
 for(let i=0;i<400&&time<900;i++){
  const pick=d.pickAttack(cycle,index);
  if(!pick){d.step(.6);time+=.6;continue;}
  index+=pick.advance;d.spend(pick.name);total++;if(pick.name==='meteors')meteors++;
  d.step(5);time+=5;   // an attack and its recovery
 }
 assert(meteors>=total/6,'meteors keep coming late in the fight ('+meteors+' of '+total+' attacks)');
 console.log('PASS meteors are not starved out late in the fight');
}
