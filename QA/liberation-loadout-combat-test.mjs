// City Liberation Loadout in a real City Liberation run (actual bruisers, damage routing through the run's combat
// layer, Volt's real energy/storm/Circuit Breaker objects). Checks:
// - mode separation: the Loadout run has no XP, credits, levels, shop or reward drafts; the original run keeps them;
// - ability gating and every variant changing real behaviour (beam chain/overload, weld breach/discharge, orb
//   follow/trap, Circuit Breaker pin/relay, Sky Strike spread/judgment, punch capacitor; Kage marks, arrival,
//   execution, slash; Luxmancer Sunfall and its variants, comet lock rules, mines);
// - passives activating from their conditions and never stacking after a restart;
// - mastery credited to the right ability from real damage.
// Run: node QA/liberation-loadout-combat-test.mjs   (uses the Bruiser runtime model, like city-liberation-test)
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {registerHooks} from 'node:module';
registerHooks({resolve(name,ctx,next){return name==='three'?{url:new URL('../dist/vendor/three.module.js',import.meta.url).href,shortCircuit:true}:next(name,ctx);}});
const THREE=await import('../dist/vendor/three.module.js');
const {UnitDamage,traceImpact}=await import('../dist/combat-collision.js');
const {DestructionWorld}=await import('../dist/destruction.js');
const {CityLiberation}=await import('../dist/city-liberation.js');
const {LiberationBuild}=await import('../dist/liberation-build.js');
const {SiegeWalker}=await import('../dist/siege-walker.js');
const {spec,gltfModel}=await import('./walker-fixture.mjs');
const {RunnerMotion}=await import('../dist/runner-motion.js');
const {RunnerEnergy}=await import('../dist/runner-energy.js');
const {RunnerStorm,VOLT_STORM}=await import('../dist/runner-storm.js');
const {CircuitBreaker}=await import('../dist/circuit-breaker.js');
const {NinjaMotion}=await import('../dist/ninja-motion.js');
const {LoadoutStore}=await import('../dist/loadout-store.js');
const {LoadoutBuild}=await import('../dist/loadout-run.js');
const {DEFAULT_LOADOUTS}=await import('../dist/loadout-catalog.js');
const {SUNFALL}=await import('../dist/loadout-lux.js');
const {GLTFLoader}=await import('../dist/vendor/GLTFLoader.js');
const bytes=fs.readFileSync(new URL('../dist/city-assets/licensed-robots/breaker-spider.glb',import.meta.url));
const spiderModel=await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'');
let seed=0x1234567;Math.random=()=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/2**32;};
const V=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z);
const memory=()=>{const m=new Map();return{getItem:k=>m.has(k)?m.get(k):null,setItem:(k,v)=>m.set(k,String(v)),removeItem:k=>m.delete(k)};};
const scene=new THREE.Scene(),physics=new DestructionWorld();
const clear=()=>true;

function world(){
 let run;const damage=new UnitDamage((u)=>{run.disable(u);});
 const walker=new SiegeWalker(scene,gltfModel,spec,{weaponHealthMultiplier:10,onEffect(){},onDebris(){},onRemoveDebris(){}});damage.add('siege-walker','robot',walker,walker.weapons.maxHealth);
 const route=(hit,power,kind)=>{if(!hit.unit?.alive)return 0;const p=run.attackPower(hit,power,kind);const dealt=damage.hurt(hit.unit,p,hit.point,hit.part);run.onHit(hit,dealt);return dealt;};
 return{damage,walker,route,set run(r){run=r;},get run(){return run;}};
}
function makeRun(heroId,hero,{loadout=null,loadoutMode=true,store=new LoadoutStore(memory())}={}){
 const w=world(),heroUnit={id:'hero',kind:'hero',alive:true,entity:hero,shapes:[{center:hero.root.position.clone().add(V(0,1,0)),half:{x:.6,y:1,z:.6}}]};
 const ui={reset(){},sync(){},announce(){},ring(){},arc(){},ghost(){}};
 const run=new CityLiberation(scene,w.damage,{walker:w.walker,ui,buildings:[],visible:clear,openStreet:()=>true,getTargets:()=>[heroUnit],onEvent(){},ring(){},arc(){},
  startArsenal(){},finalBossDefeated:()=>false,applyHit:(h,p,k)=>w.route(h,p,k),loadoutMode,loadoutStore:store,
  bruiser:{spiderModel,visible:clear,isPathClear:()=>true,trace:()=>null},
  drone:{physics,visible:clear,trace:()=>null,roof:()=>null,redirect:()=>null,audio:()=>null,particle(){},burst(){},onWreck(){},onRemoveSmoke(){},cameraImpact(){},onRoundHit(){}}});
 w.run=run;run.start(heroId,hero,loadoutMode?(loadout||store.loadout(heroId)):null);return{run,...w,store,heroUnit};
}
// Spawns street robots and parks them at the given offsets from the hero.
function enemies(ctx,offsets){
 const {run}=ctx;run.spawnPack({packs:['B'.repeat(offsets.length)],cap:99});
 const actors=run.packActors.filter(a=>a.spawned&&a.combatUnit?.alive).slice(-offsets.length);
 actors.forEach((a,i)=>{a.root.position.copy(run.hero.root.position).add(V(...offsets[i]));a.sync();});
 return actors.map(a=>a.combatUnit);
}
const at=unit=>V().copy(unit.shapes[0].center);
const hitOf=unit=>({kind:'unit',unit,part:unit.shapes[0].part,point:at(unit)});
const tick=(ctx,seconds,step=1/60)=>{for(let t=0;t<seconds-1e-9;t+=step){ctx.run.build.tick(step);ctx.run.combat.step(step);}};
const lost=u=>u.maxHealth-u.health;
function volt(){const hero={root:new THREE.Group(),motion:new RunnerMotion(),energy:new RunnerEnergy(),yaw:0,camera:new THREE.PerspectiveCamera(),getStormTarget:()=>null};
 hero.root.position.set(0,.08,96);hero.motion.position={x:0,y:.08,z:96};
 hero.storm=new RunnerStorm({getUnits:()=>hero.units(),getSections:()=>[],onHit:(h,p,k)=>hero.route(h,p,k)});
 hero.circuit=new CircuitBreaker(scene,{hit:(h,p)=>hero.route(h,p,'circuit-breaker'),detonate(){}});return hero;}
const voltBuild=(basics,ult,variants={},passives=DEFAULT_LOADOUTS.volt.passives)=>({basics,ultimate:ult,variants,passives});
// Unlock every variant and passive for one hero in a store (the tests check behaviour, not unlock rules).
function openStore(hero){const store=new LoadoutStore(memory());const r=store.record(hero);for(const k of Object.keys(r.stats))r.stats[k]=999;
 for(const a of ['lightning-beam','welding-beam','ball-lightning','circuit-breaker','sky-strike','thunder-punch','kunai','laser-star','shadow-strike','slash','shadow-arrival','sunlance','sunburst','comet','sunfall'])r.mastery[a]=5000;return store;}
function voltRun(build){const store=openStore('volt'),hero=volt(),ctx=makeRun('volt',hero,{loadout:build,store});hero.route=ctx.route;hero.units=()=>ctx.damage.units;return{ctx,hero};}

// ---------------------------------------------------------------- mode separation
{const hero=volt(),classic=makeRun('volt',hero,{loadoutMode:false});hero.route=classic.route;hero.units=()=>classic.damage.units;
 assert(classic.run.build.constructor.name==='LiberationBuild'&&classic.run.build.levelHold,'original City Liberation keeps its run build');
 classic.run.build.reward(false,false);assert(classic.run.build.xp>0&&classic.run.build.credits>0,'original mode still earns XP and credits');
 assert(classic.run.build.stock.length===5,'original mode still has a shop');
 const {ctx}=voltRun(voltBuild(['lightning-beam','welding-beam'],'sky-strike'));const b=ctx.run.build;
 assert(b.constructor.name==='LoadoutBuild'&&ctx.run.loadoutMode);b.reward(true,true);b.releaseFirstPowerUp('X',30);b.miniBossReward('X');b.bossReward(false);
 assert.equal(b.xp,0);assert.equal(b.credits,0);assert.equal(b.level,1);assert.deepEqual(b.rewards,[]);assert.deepEqual(b.draft(),[]);assert(!b.buy('anything'));
 assert(!ctx.run.upgradePending,'no upgrade menus in the Loadout mode');assert.equal(b.kills,1);
 assert.equal(ctx.run.combat.v('Targeting Chip'),0,'no run items');}

// ---------------------------------------------------------------- Volt variants
const beamOn=(ctx,target,seconds,power=150/60)=>{for(let t=0;t<seconds;t+=1/60){ctx.route(hitOf(target),power,'electric');ctx.run.build.tick(1/60);ctx.run.combat.step(1/60);}};
{const {ctx}=voltRun(voltBuild(['lightning-beam','welding-beam'],'sky-strike',{'lightning-beam':'focused-conduction'}));
 const [a,b,c]=enemies(ctx,[[0,0,-14],[4,0,-14],[-3,0,-15]]);beamOn(ctx,a,.5);
 assert(lost(a)>0&&lost(b)===0&&lost(c)===0,'Focused Conduction hits only the target');
 assert(ctx.run.session.mastery['lightning-beam']>0,'beam damage earns Lightning Beam mastery');}
{const {ctx}=voltRun(voltBuild(['lightning-beam','welding-beam'],'sky-strike',{'lightning-beam':'chain-conduction'}));
 const [a,b,c]=enemies(ctx,[[0,0,-14],[4,0,-14],[-3,0,-15]]);beamOn(ctx,a,.5);
 assert(lost(b)>0&&lost(c)>0,'Chain Conduction arcs to nearby enemies');assert(lost(b)<lost(a)&&lost(c)<lost(a),'arcs are weaker than the beam');}
{const {ctx}=voltRun(voltBuild(['lightning-beam','welding-beam'],'sky-strike',{'lightning-beam':'voltage-break'}));
 const [a,b]=enemies(ctx,[[0,0,-14],[3,0,-14]]);for(const u of [a,b])u.maxHealth=u.health=99999;beamOn(ctx,a,1.3);const held=lost(a);assert.equal(lost(b),0);
 tick(ctx,.3);assert(lost(a)>held+200&&lost(b)>0,'releasing with Overload bursts the target and splashes');
 const d=ctx.run.combat.handlers[0].diagnostics();assert.equal(d.stats.bursts,1);
 const [x]=enemies(ctx,[[6,0,-14]]);x.maxHealth=x.health=99999;beamOn(ctx,x,.5);const short=lost(x);tick(ctx,.6);assert.equal(lost(x),short,'a short contact fizzles');}
const weldOn=(ctx,target,seconds)=>{for(let t=0;t<seconds;t+=1/60){ctx.route(hitOf(target),600/60,'welding');ctx.run.build.tick(1/60);ctx.run.combat.step(1/60);}};
{const {ctx}=voltRun(voltBuild(['lightning-beam','welding-beam'],'sky-strike',{'welding-beam':'thermal-breach'}));
 const [a,b]=enemies(ctx,[[0,0,-4],[0,0,-30]]);a.maxHealth=a.health=99999;b.maxHealth=b.health=99999;
 weldOn(ctx,a,2.2);assert(ctx.run.combat.flag(a,'breached'),'Thermal Breach breaks the target open');
 const before=lost(a);ctx.route(hitOf(a),100,'electric');const breached=lost(a)-before;const b0=lost(b);ctx.route(hitOf(b),100,'electric');const normal=lost(b)-b0;
 assert(breached>normal*1.2,'a Breached target takes more from Volt ('+breached.toFixed(0)+' vs '+normal.toFixed(0)+')');}
{const {ctx}=voltRun(voltBuild(['lightning-beam','welding-beam'],'sky-strike',{'welding-beam':'conductive-weld'}));
 const [a,b,c]=enemies(ctx,[[0,0,-4],[3,0,-4],[0,0,-30]]);for(const u of [a,b,c])u.maxHealth=u.health=99999;weldOn(ctx,a,.3);const a0=lost(a),b0=lost(b);weldOn(ctx,c,.05);
 assert(lost(a)>a0+150&&lost(b)>b0+150,'welding a new target discharges the Charged one into its neighbours');}
{// Ball Lightning: Mobile Storm follows Volt, Static Trap is planted and stays.
 const m=voltRun(voltBuild(['ball-lightning','welding-beam'],'sky-strike',{'ball-lightning':'mobile-storm'}));
 m.hero.energy.amount=100;assert(m.hero.storm.launch(V(0,2,96),V(0,0,-1),m.hero.energy));const orb=m.hero.storm.orb;assert.equal(orb.mode,'mobile-storm');
 m.hero.root.position.set(30,.08,60);for(let i=0;i<180;i++)m.hero.storm.update(1/60);
 assert(orb.position.distanceTo(m.hero.storm.followPoint())<3,'Mobile Storm follows Volt');assert(orb.energy<VOLT_STORM.orbEnergy-3*4*.9,'following drains the orb');
 const s=voltRun(voltBuild(['ball-lightning','welding-beam'],'sky-strike',{'ball-lightning':'static-trap'}));s.hero.energy.amount=100;s.hero.getStormTarget=()=>V(10,.08,80);
 assert(s.hero.storm.launch(V(0,2,96),V(0,0,-1),s.hero.energy));const trap=s.hero.storm.orb;assert(trap.anchored&&Math.hypot(trap.position.x-10,trap.position.z-80)<.01,'Static Trap is planted at the aim point');
 const [inside]=enemies(s.ctx,[[10,0,-20]]);inside.maxHealth=inside.health=99999;for(let i=0;i<60*3;i++)s.hero.storm.update(1/60);
 assert(Math.hypot(trap.position.x-10,trap.position.z-80)<.01,'it stays put');assert(lost(inside)>=90*8,'it zaps fast and harder over time ('+lost(inside)+')');
 for(let i=0;i<60*8;i++)s.hero.storm.update(1/60);assert.equal(s.hero.storm.orb,null,'short life: no permanent turret');}
{// Circuit Breaker: Grounding Spike pins without marks; Relay Marks passes a detonated mark on.
 const g=voltRun(voltBuild(['circuit-breaker','welding-beam'],'sky-strike',{'circuit-breaker':'grounding-spike'}));const [a]=enemies(g.ctx,[[0,0,-10]]);
 g.hero.circuit.register(hitOf(a),g.hero.root.position);assert.equal(g.hero.circuit.marks.size,0);assert(a.entity.stunRemaining>0&&lost(a)>=85,'Grounding Spike pins and hits');
 a.entity.stunRemaining=0;g.hero.circuit.register(hitOf(a),g.hero.root.position);assert.equal(a.entity.stunRemaining,0,'no re-pin within 3 s');
 const r=voltRun(voltBuild(['circuit-breaker','welding-beam'],'sky-strike',{'circuit-breaker':'relay-marks'}));const [x,y]=enemies(r.ctx,[[0,0,-10],[6,0,-10]]);
 r.hero.circuit.register(hitOf(x),r.hero.root.position);assert(r.hero.circuit.marked(x));
 r.hero.circuit.register(hitOf(x),x.entity.root.position.clone().multiplyScalar(2).sub(r.hero.root.position));
 assert(!r.hero.circuit.marked(x)&&r.hero.circuit.marked(y),'the detonation relays a mark to the next robot');}
{// Sky Strike: Stormfront adds bolts on the toughest enemies nearby; Judgment Bolt narrows the column.
 const base=voltRun(voltBuild(['lightning-beam','welding-beam'],'sky-strike',{'sky-strike':'sky-strike'})),front=voltRun(voltBuild(['lightning-beam','welding-beam'],'sky-strike',{'sky-strike':'stormfront'})),judge=voltRun(voltBuild(['lightning-beam','welding-beam'],'sky-strike',{'sky-strike':'judgment-bolt'}));
 const out={};
 for(const [name,v] of Object.entries({base,front,judge})){const units=enemies(v.ctx,[[0,0,-20],[11,0,-20],[16,0,-20]]);for(const u of units)u.maxHealth=u.health=99999;v.hero.energy.amount=100;
  assert(v.hero.storm.callStrike(V(0,.08,76),v.hero.energy));for(let i=0;i<60*3.2;i++){v.hero.storm.update(1/60);v.ctx.run.build.tick(1/60);v.ctx.run.combat.step(1/60);}tick(v.ctx,1);out[name]=units.map(lost);}
 assert(out.front[0]<out.base[0]+VOLT_STORM.strikeDamage*.4*3+1&&out.front[2]>0&&out.base[2]===0,'Stormfront bolts reach enemies the main strike misses');
 assert(out.judge[1]===0&&out.base[1]>0,'Judgment Bolt is a 5 m column');}
{// Thunder Punch: Capacitor Fist spends 50 and hits as 100 at speed.
 const {ctx,hero}=voltRun(voltBuild(['lightning-beam','welding-beam'],'thunder-punch',{'thunder-punch':'capacitor-fist'}));
 hero.motion.speed=0;let o=ctx.run.combat.punchOptions();assert.equal(o.max,50);assert.equal(o.as(50),50);
 hero.motion.speed=hero.motion.boostSpeed;o=ctx.run.combat.punchOptions();assert.equal(o.as(50),100,'at speed it hits as a full discharge');}

// ---------------------------------------------------------------- Volt passives
{const {ctx,hero}=voltRun(voltBuild(['lightning-beam','welding-beam'],'sky-strike',{},['momentum-engine','living-battery']));
 const c=ctx.run.combat;assert.equal(c.costFactor(10),1);
 hero.motion.speed=hero.motion.boostSpeed;tick(ctx,4.1);assert(Math.abs(c.costFactor(10)-.65)<1e-9,'Momentum Engine overdrive makes costs cheaper');
 hero.energy.amount=50;const paid=hero.energy.spend(20);assert(Math.abs(paid-13)<1e-9,'charge actually spent follows the cost factor');
 hero.motion.speed=0;tick(ctx,4.2);assert.equal(c.costFactor(10),1,'overdrive ends');
 const [a]=enemies(ctx,[[0,0,-10]]);a.maxHealth=a.health=99999;ctx.route(hitOf(a),1800,'electric');const reserve=c.handlers[0].diagnostics().reserve;
 assert(reserve>=29,'Living Battery banks a reserve from damage ('+reserve+')');assert(c.costFactor(20)<1&&c.costFactor(20)>=.5,'reserve pays at most half');
 hero.energy.amount=100;hero.energy.spend(20);assert(c.handlers[0].diagnostics().reserve<reserve,'the reserve is spent');
 tick(ctx,12);assert.equal(c.handlers[0].diagnostics().reserve,0,'it leaks out of combat');}
{const {ctx}=voltRun(voltBuild(['lightning-beam','welding-beam'],'sky-strike',{},['rapid-response','em-disruption']));
 const [a,b,c]=enemies(ctx,[[0,0,-10],[5,0,-10],[-5,0,-10]]);for(const u of [a,b,c])u.maxHealth=u.health=99999;
 for(let i=0;i<6;i++)ctx.route(hitOf([a,b,c][i%3]),50,'electric');assert.equal(ctx.run.combat.handlers[0].diagnostics().response,5,'switching targets builds Rapid Response');
 assert(a.entity.stunRemaining>0,'Electromagnetic Disruption jams street robots');
 const before=lost(b);ctx.route(hitOf(b),100,'electric');assert(lost(b)-before>=100*1.29,'stacks raise damage');
 // A mini-boss is never jammed.
 ctx.run.spawnMiniBoss('pyroclast');const boss=ctx.run.miniBoss.combatUnit;ctx.route({kind:'unit',unit:boss,part:boss.shapes[0]?.part,point:at(boss)},10,'electric');
 assert(!ctx.run.combat.flag(boss,'jammed'),'bosses are immune');assert.equal(ctx.run.enemyTier(boss),'miniboss');}
{const {ctx,hero}=voltRun(voltBuild(['lightning-beam','welding-beam'],'sky-strike',{},['kinetic-recovery','afterimage']));
 hero.energy.amount=10;hero.motion.mode='ground';tick(ctx,.1);hero.motion.mode='air';hero.motion.speed=hero.motion.boostSpeed;tick(ctx,.1);
 assert.equal(hero.energy.amount,14,'a jump restores charge (Kinetic Recovery)');
 const decoys=ctx.run.decoyUnits(hero.root.position);assert.equal(decoys.length,1,'a fast jump leaves an Afterimage');
 assert.equal(ctx.run.decoyUnits(hero.root.position.clone().add(V(0,0,-80))).length,0,'only nearby robots see it');
 tick(ctx,2.2);assert.equal(ctx.run.decoyUnits(hero.root.position).length,0,'it fades');}
{const {ctx,hero}=voltRun(voltBuild(['lightning-beam','welding-beam'],'sky-strike',{},['fail-safe','overclock']));
 hero.energy.amount=95;tick(ctx,1/60);hero.energy.spend(10);tick(ctx,1/60);assert(ctx.run.combat.costFactor(10)>1.5,'Overclock: an attack above 85 charge overclocks (costs up)');
 const [a]=enemies(ctx,[[0,0,-10]]);a.maxHealth=a.health=99999;ctx.route(hitOf(a),100,'electric');assert(lost(a)>=129,'Overclock raises damage');
 hero.energy.amount=20;tick(ctx,1/60);hero.energy.spend(10);tick(ctx,1/60);assert(hero.energy.amount>=30,'Fail-Safe trips under 10 charge ('+hero.energy.amount+')');
 hero.energy.amount=14;tick(ctx,1/60);hero.energy.spend(8);tick(ctx,1/60);assert(hero.energy.amount<10,'Fail-Safe has a cooldown ('+hero.energy.amount+')');}

// ---------------------------------------------------------------- Kage
function kage(){const hero={root:new THREE.Group(),motion:new NinjaMotion(),shuriken:{crosscutTarget:null},attacks:{slashCooldown:0,cooldown:0}};hero.root.position.set(0,.08,96);hero.motion.body.position={x:0,y:.08,z:96};
 const marks=new Map();hero.kunaiMarks={place(u,n=1){marks.set(u,Math.min(3,(marks.get(u)||0)+n));},count:u=>marks.get(u)||0,marked:()=>[...marks.keys()][0]||null,marks};return hero;}
function kageRun(build){const store=openStore('ninja'),hero=kage(),ctx=makeRun('ninja',hero,{loadout:build,store});hero.hit=(h,p,k)=>ctx.route(h,p,k);return{ctx,hero};}
const kageBuild=(basics,variants={},passives=['aerial-master','shadow-rhythm'])=>({basics,ultimate:'shadow-arrival',variants,passives});
{const {ctx,hero}=kageRun(kageBuild(['slash','shadow-strike']));const [a,b]=enemies(ctx,[[0,0,-6],[2,0,-6]]);a.maxHealth=a.health=99999;b.maxHealth=b.health=99999;
 for(let i=0;i<3;i++)ctx.route(hitOf(a),10,'ninja-slash');assert.equal(hero.kunaiMarks.count(a),3,'every Kage hit marks for Shadow Arrival in this mode');
 const before=lost(a),b0=lost(b);ctx.run.combat.arrivalStrike(a,at(a),hero.root.position);assert(lost(a)-before>=449,'Shadow Arrival strikes as he lands (450 backstab)');assert(lost(b)>b0,'and cuts what is beside it');}
{const {ctx,hero}=kageRun(kageBuild(['slash','shadow-strike'],{'shadow-arrival':'shadow-ambush'}));const [a,b,c]=enemies(ctx,[[0,0,-6],[5,0,-6],[0,0,-30]]);for(const u of [a,b,c])u.maxHealth=u.health=99999;
 ctx.run.combat.arrivalStrike(a,at(a),hero.root.position);assert(lost(b)>=300&&b.entity.stunRemaining>0,'Shadow Ambush hits and staggers the group');assert(hero.kunaiMarks.count(c)>=1,'and spreads marks');}
{const {ctx,hero}=kageRun(kageBuild(['slash','shadow-strike'],{'shadow-arrival':'death-mark'}));const [a,b]=enemies(ctx,[[0,0,-6],[2,0,-6]]);a.maxHealth=4000;a.health=1000;b.maxHealth=b.health=99999;
 ctx.run.combat.arrivalStrike(a,at(a),hero.root.position);assert(lost(b)===0,'Death Mark hits only the target');assert(a.maxHealth-a.health>=1000*0+3000+450*1.6-1,'a wounded target takes the execution bonus');}
{const {ctx}=kageRun(kageBuild(['slash','shadow-strike'],{'shadow-strike':'execution'}));const [a,b]=enemies(ctx,[[0,0,-6],[4,0,-6]]);
 a.maxHealth=10000;a.health=3000;b.maxHealth=b.health=99999;const b0=lost(b);
 const ra=ctx.route(hitOf(a),100,'ninja-dash'),rb=ctx.route(hitOf(b),100,'ninja-dash');assert(ra>=199&&rb<=76,'Execution doubles damage on the wounded, less on healthy targets');
 assert(ctx.run.combat.dashReset(hitOf(a))&&!ctx.run.combat.dashReset(hitOf(b)),'only executions reset the dash');}
{const {ctx}=kageRun(kageBuild(['slash','kunai'],{slash:'sweeping-cut'}));const [a]=enemies(ctx,[[0,0,-6]]);a.maxHealth=a.health=99999;const d=ctx.route(hitOf(a),440,'ninja-slash');assert(Math.abs(d-440*.6)<1||d<440,'Sweeping Cut deals less per target');
 const {ctx:p}=kageRun(kageBuild(['slash','kunai'],{slash:'precision-cut',kunai:'piercing-kunai'}));const [x]=enemies(p,[[0,0,-6]]);x.maxHealth=x.health=99999;assert(p.route(hitOf(x),440,'ninja-slash')>=440*1.5-1,'Precision Cut hits harder');
 assert.equal(p.run.session.param('kunai','pierce',0),2);assert.equal(p.run.session.param('slash','cone',90),40,'variant tuning reaches the controllers');}
{const {ctx,hero}=kageRun(kageBuild(['slash','kunai'],{},['hunters-focus','chain-assassin']));const [a,b,c]=enemies(ctx,[[0,0,-6],[2,0,-6],[0,0,-40]]);for(const u of [a,b,c])u.maxHealth=u.health=99999;
 const grouped=ctx.route(hitOf(a),100,'ninja-slash'),alone=ctx.route(hitOf(c),100,'ninja-slash');assert(alone>=124&&grouped<=101,"Hunter's Focus rewards isolated targets");
 a.health=b.health=c.health=50;hero.motion.cooldown=3;ctx.route(hitOf(a),100,'ninja-slash');ctx.route(hitOf(b),100,'ninja-slash');ctx.route(hitOf(c),100,'ninja-slash');
 assert(Math.abs(hero.motion.cooldown-(3-.8-.6))<1e-6,'Chain Assassin restores diminishing cooldown per link ('+hero.motion.cooldown+')');}
{const {ctx,hero}=kageRun(kageBuild(['slash','kunai'],{},['smoke-mirrors','shadow-rhythm']));
 assert.equal(ctx.run.build.hurt(10),true,'a hit with no evasive move lands');ctx.run.build.time+=1;
 ctx.run.combat.dashStart(hero.root.position);assert.equal(ctx.run.build.hurt(10),'evaded','a hit right after a dash is evaded');ctx.run.build.time+=1;
 ctx.run.combat.dashStart(hero.root.position);assert.equal(ctx.run.build.hurt(10),true,'with a cooldown');
 const [a]=enemies(ctx,[[0,0,-6]]);a.maxHealth=a.health=99999;hero.attacks.slashCooldown=10;
 for(const k of ['ninja-slash','kunai','ninja-slash','kunai','ninja-slash'])ctx.route(hitOf(a),10,k);tick(ctx,1);
 assert(hero.attacks.slashCooldown<=10-.59,'Shadow Rhythm flow speeds cooldowns by 60% ('+hero.attacks.slashCooldown.toFixed(2)+')');}

// ---------------------------------------------------------------- Luxmancer
function lux(){const hero={root:new THREE.Group(),energy:100,solarMode:null,windup:0,lowEnergyTime:0,cool:{},effects:{burst(){}},get solarRecharge(){return 25*(this.liberation?.tune?.('recharge',1)??1);}};
 hero.root.position.set(0,.08,96);hero.spend=function(cost,kind){if(this.liberation?.loadout)cost=this.liberation.loadoutCost?.(cost,kind)??cost;if(this.energy+1e-8<cost){const d=this.liberation?.drawReserve?.(cost-this.energy)||0;if(this.energy+d+1e-8<cost)return false;this.energy+=d;}this.energy=Math.max(0,this.energy-cost);return true;};return hero;}
function luxRun(build){const store=openStore('lux'),hero=lux(),ctx=makeRun('lux',hero,{loadout:build,store});return{ctx,hero};}
const luxBuild=(variants={},passives=['solar-reserve','solar-efficiency'],basics=['sunlance','comet'])=>({basics,ultimate:'sunfall',variants,passives});
{const {ctx,hero}=luxRun(luxBuild());const [a,b,c]=enemies(ctx,[[0,0,-30],[5,0,-30],[0,0,-60]]);for(const u of [a,b,c])u.maxHealth=u.health=99999;
 assert(ctx.run.combat.castUltimate(at(a),hero.root.position,V(0,0,-1)));assert.equal(hero.energy,100-SUNFALL.cost,'Sunfall costs 35');
 assert(!ctx.run.combat.castUltimate(at(a),hero.root.position,V(0,0,-1)),'and has a cooldown');tick(ctx,1.1);
 assert(lost(a)>=SUNFALL.damage-1&&lost(b)>0&&lost(c)===0,'the pillar hits the area after 1 s');assert(ctx.run.session.mastery.sunfall>0,'Sunfall earns mastery');}
{const {ctx,hero}=luxRun(luxBuild({sunfall:'solar-singularity'}));assert(!ctx.run.combat.castUltimate(hero.root.position.clone().add(V(0,0,-50)),hero.root.position),'Singularity needs a target');assert.equal(hero.energy,100,'and costs nothing without one');
 const [a,b]=enemies(ctx,[[0,0,-30],[1.5,0,-30]]);a.maxHealth=a.health=99999;b.maxHealth=b.health=99999;assert(ctx.run.combat.castUltimate(at(a),hero.root.position));tick(ctx,1.6);
 assert(lost(a)>=1490&&lost(b)>0&&lost(b)<lost(a)*.3,'the beam burns out one target');}
{const {ctx,hero}=luxRun(luxBuild({sunfall:'solar-cataclysm'}));const [a]=enemies(ctx,[[0,0,-30]]);a.maxHealth=a.health=99999;ctx.run.combat.castUltimate(at(a),hero.root.position);assert.equal(hero.energy,55,'Cataclysm costs 45');
 tick(ctx,1.6);const early=lost(a);tick(ctx,4);assert(lost(a)>early&&lost(a)>=600,'the field keeps burning');}
{const {ctx}=luxRun(luxBuild({comet:'focused-comet'}));const c=ctx.run.combat;const u1={alive:true},u2={alive:true};
 assert.equal(c.lockRule(u1,[]),undefined);assert.equal(c.lockRule(u1,[u1]),'repeat','Focused Comet stacks locks on one target');assert.equal(c.lockRule(u2,[u1]),'skip','and cannot lock a second');
 const {ctx:cl}=luxRun(luxBuild({comet:'cluster-comet'}));const [a,b]=enemies(cl,[[0,0,-30],[4,0,-30]]);a.maxHealth=a.health=99999;b.maxHealth=b.health=99999;
 cl.run.combat.cast('comet',115,cl.run.hero.root.position);cl.route(hitOf(a),115,'comet');tick(cl,1);assert(lost(b)>=44,'Cluster Comet sparks reach neighbours');assert(lost(a)<=115*.75+1,'comets deal less');}
{const {ctx,hero}=luxRun(luxBuild({},['solar-efficiency','solar-reserve']));const [a]=enemies(ctx,[[0,0,-30]]);a.maxHealth=a.health=99999;
 hero.energy=50;ctx.run.combat.cast('lance',350,hero.root.position);hero.spend(5,'lance');ctx.route(hitOf(a),350,'lance');assert(Math.abs(hero.energy-46.5)<1e-6,'Solar Efficiency refunds 30% on a hit');
 hero.energy=2;assert(hero.spend(5,'lance'),'Solar Reserve covers a shortfall');assert.equal(ctx.run.combat.handlers[0].diagnostics().reserve,22);}
{const {ctx,hero}=luxRun(luxBuild({},['radiant-armor','thermal-feedback']));hero.energy=90;ctx.run.build.hurt(20);assert.equal(ctx.run.build.hp,120-15,'Radiant Armor absorbs 25% above 60 energy');assert.equal(hero.energy,86,'paid in energy');
 ctx.run.build.time+=1;hero.energy=40;ctx.run.build.hurt(20);assert.equal(ctx.run.build.hp,85,'no armour below 60');
 const [a]=enemies(ctx,[[0,0,-30]]);a.maxHealth=a.health=99999;for(let i=0;i<20;i++)ctx.route(hitOf(a),10,'lance');assert.equal(ctx.run.combat.tune('lanceCharge',1.5),.75,'Thermal Feedback halves charge time');}
{const {ctx,hero}=luxRun(luxBuild({},['last-light','light-absorption']));hero.energy=10;tick(ctx,1/60);assert.equal(hero.energy,35,'Last Light refills');assert(Math.abs(ctx.run.combat.tune('recharge',25)-25*1.35*.8)<1e-9,'and slows Communion for a while');
 hero.energy=5;tick(ctx,1/60);assert.equal(hero.energy,5,'90 s cooldown');
 ctx.run.build.hp=60;hero.solarMode='communion';tick(ctx,3.05);assert(ctx.run.build.hp>=69,'Light Absorption heals during uninterrupted Communion');}
{const {ctx,hero}=luxRun(luxBuild({sunburst:'solar-mine'},['solar-reserve','solar-efficiency'],['sunburst','comet']));
 for(let i=0;i<10;i++)ctx.run.combat.solarImpact({kind:'spray'},{point:V(0,.1,70)});assert.equal(ctx.run.combat.handlers[0].diagnostics().mines,1,'every 10th ground pellet seeds a mine');
 const [a]=enemies(ctx,[[0,0,-26]]);a.maxHealth=a.health=99999;tick(ctx,.2);assert(lost(a)>=139,'an enemy stepping on it sets it off');}

// ---------------------------------------------------------------- restarts never stack passives or variants
{const store=openStore('volt'),hero=volt(),ctx=makeRun('volt',hero,{loadout:voltBuild(['lightning-beam','welding-beam'],'sky-strike',{},['momentum-engine','living-battery']),store});hero.route=ctx.route;hero.units=()=>ctx.damage.units;
 ctx.run.reset();assert(!hero.liberation&&!hero.energy.liberation,'reset removes the build hooks');assert.equal(hero.storm.followPoint,null);
 ctx.run.start('volt',hero,store.loadout('volt'));ctx.run.reset();ctx.run.start('volt',hero,voltBuild(['lightning-beam','welding-beam'],'sky-strike',{},['momentum-engine','living-battery']));
 assert.equal(ctx.run.combat.handlers.length,1,'one handler after restarts');assert.equal(ctx.run.combat.mods.length,1,'one modifier set');
 const [a]=enemies(ctx,[[0,0,-10]]);a.maxHealth=a.health=99999;assert.equal(ctx.route(hitOf(a),100,'electric'),100,'no stacked bonuses after restarts');
 assert(store.stat('volt','deployments')>=2,'deployments are banked on reset');}
console.log('PASS City Liberation Loadout combat: mode separation, every variant changes behaviour, passives activate and do not stack, mastery from real damage');
