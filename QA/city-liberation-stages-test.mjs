// City Liberation stage director, District 1 (0-10 min).
// Stage 1, Build your foundation: small introduction packs, a first mini-boss at reduced health (where the elite
// Bruiser used to come), the first power-up (held until it falls), then an enemy surge. Stage 2, Build your identity: the Astra Ronin mini-boss (scaled for 120 HP
// heroes, flies in from across the district), a second guaranteed power-up, then the Siege Walker, which never
// enters while the Ronin lives. Needs the private Bruiser SpiderBot runtime asset.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {registerHooks} from 'node:module';
import * as THREE from '../dist/vendor/three.module.js';
import {UnitDamage,traceImpact} from '../dist/combat-collision.js';
import {DestructionWorld} from '../dist/destruction.js';
import {CityLiberation,DISTRICTS,LIBERATION_STAGES as S} from '../dist/city-liberation.js';
import {SiegeWalker} from '../dist/siege-walker.js';
import {spec,gltfModel} from './walker-fixture.mjs';
import {NinjaMotion} from '../dist/ninja-motion.js';
import {mission1CityBuildings} from '../dist/evac-city-map.js';

let seed=0x1badf00d;
Math.random=()=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/2**32;};
registerHooks({resolve(name,ctx,next){return name==='three'?{url:new URL('../dist/vendor/three.module.js',import.meta.url).href,shortCircuit:true}:next(name,ctx);}});
const asset=new URL('../dist/city-assets/licensed-robots/breaker-spider.glb',import.meta.url);
if(!fs.existsSync(asset)){console.log('SKIP City Liberation stages (private Bruiser runtime asset missing)');process.exit(0);}
const {GLTFLoader}=await import('../dist/vendor/GLTFLoader.js');
const bytes=fs.readFileSync(asset);
const spiderModel=await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'');
const titanBytes=fs.readFileSync(new URL('../dist/city-assets/forge-mecha/titan-06-starfox.glb',import.meta.url));
const titanGltf=await new GLTFLoader().parseAsync(titanBytes.buffer.slice(titanBytes.byteOffset,titanBytes.byteOffset+titanBytes.byteLength),'');
const titanModel={scene:titanGltf.scene,animations:titanGltf.animations};
globalThis.self??=globalThis; // the DREADNOUGHT GLB's JPEG texture is browser-only; GLTFLoader skips it here
const shipBytes=fs.readFileSync(new URL('../dist/city-assets/quaternius/imperial-dreadnought.glb',import.meta.url));
const quietErrors=console.error;console.error=(...a)=>{if(!/Couldn't load texture/.test(String(a[0])))quietErrors(...a);};
const dreadnoughtModel=await new GLTFLoader().parseAsync(shipBytes.buffer.slice(shipBytes.byteOffset,shipBytes.byteOffset+shipBytes.byteLength),'');
const scene=new THREE.Scene(),physics=new DestructionWorld(),hero={root:new THREE.Group(),motion:new NinjaMotion()};
hero.root.position.set(0,.08,96);
const heroUnit={id:'kage',kind:'hero',alive:true,entity:hero,shapes:[{center:hero.root.position.clone().add(new THREE.Vector3(0,1,0)),half:{x:.6,y:1,z:.6}}]};
const layout=JSON.parse(fs.readFileSync(new URL('../dist/city-assets/city-layout.json',import.meta.url)));
const buildings=mission1CityBuildings(layout.buildings);
for(const wall of buildings)physics.addChunk({type:'wall',building:wall.id,floor:0,x:wall.x,z:wall.z,y:wall.floors*1.5,size:[10,wall.floors*3,10]});
const clear=(a,b,radius=0)=>!traceImpact(a,b,{sections:physics.chunks,ground:false,radius});
const walker=new SiegeWalker(scene,gltfModel,spec,{weaponHealthMultiplier:10,onEffect(){},onDebris:s=>physics.addWreck(s),onRemoveDebris:b=>physics.removeWreck(b)});
let run;const banners=[],heroHits=[],strikes=[];
const damage=new UnitDamage((u,p)=>{if(u===walker.combatUnit)walker.destroy();else run.disable(u,p);});
damage.add('siege-walker','robot',walker,walker.weapons.maxHealth);
const ui={reset(){},sync(r){if(r.upgradePending)r.build.draft();},announce(title,subtitle){banners.push(title);}};
run=new CityLiberation(scene,damage,{
 walker,ui,buildings,visible:clear,titanModel,groundHeight:()=>0,onTitanImpact(){},dreadnoughtModel,onDreadnoughtImpact(){},
 dreadnoughtBuildingBoxes:()=>buildings.map(b=>({minX:b.x-5,maxX:b.x+5,minZ:b.z-5,maxZ:b.z+5,top:b.floors*3})),
 titanBuildingBoxes:()=>buildings.map(b=>({minX:b.x-5,maxX:b.x+5,minZ:b.z-5,maxZ:b.z+5})),openStreet:p=>clear({...p,y:.3},{...p,y:24},3),getTargets:()=>[heroUnit],
 onEvent(){},ring(){},arc(){},startArsenal(){},finalBossDefeated:()=>false,onRoninBuildingStrike:spec=>strikes.push(spec),
 bruiser:{spiderModel,visible:clear,isPathClear:(a,b)=>clear({...a,y:a.y+1.3},{...b,y:b.y+1.3},1.9),trace:()=>null,onHeroHit:(u,p,power)=>heroHits.push({power,from:run.ronin.spawned&&!run.roninDown?'ronin':'basic'})},
 drone:{physics,visible:clear,trace:()=>null,roof:()=>null,redirect:()=>null,audio:()=>null,
  particle(){},burst(){},onWreck(){},onRemoveSmoke(){},cameraImpact(){},onRoundHit(){}}
});
run.start('ninja',hero);
// Stage 1's mini-boss is picked with no exclusion (null); Stage 2's excludes the first. Pyroclast first, then the Ronin.
run.chooseMiniBoss=exclude=>exclude===null?'pyroclast':'ronin';
const pyroHits=[];hero.receiveEyeHit=(point,power)=>{pyroHits.push(power);};
let t=0,maxAlive=0,entered=0;
const spawn=run.spawnPack.bind(run);run.spawnPack=plan=>{const n=spawn(plan);entered+=n;return n;};
// Pack caps count Bruisers and drones; Skitters have their own cap (city-liberation-skitters-test.mjs).
const alive=()=>run.packActors.filter(a=>a.combatUnit?.alive&&!a.dead),everyone=()=>run.actors.filter(a=>a.combatUnit?.alive&&!a.dead);
function tick(seconds,each){for(let i=0;i<Math.round(seconds*30);i++){run.update(1/30,t+=1/30);physics.step(1/30);run.syncWrecks();each?.();}}
const kill=a=>damage.hurt(a.combatUnit,1e6,a.root.position,'hull');
const pick=()=>{let n=0;while(run.upgradePending){run.build.draft();assert(run.build.cards.length>=1&&run.build.cards.length<=3);run.build.choose(run.build.cards[0].id);n++;}return n;};

// ---- Stage 1 · introduction: small packs, XP and credits accrue, the first level-up is held.
assert.equal(run.beat,'intro');assert(run.build.levelHold);
let killed=0;
while(run.stageTime<S.elite.at-1){tick(1,()=>maxAlive=Math.max(maxAlive,alive().length));if(Math.round(run.stageTime)%10===0){const a=alive()[0];if(a){kill(a);killed++;}}}
assert(maxAlive<=S.intro.cap,'introduction packs stay small: '+maxAlive);assert(killed>=3&&run.build.kills>=3);
assert(run.build.credits>0&&run.build.xp>0,'XP and credits accrue');assert.equal(run.build.level,1);assert(!run.upgradePending,'first level-up held for the elite');
for(let i=0;i<20;i++)run.build.reward(false);assert(!run.upgradePending&&run.build.xp<run.build.threshold,'XP bar fills and waits');
for(const a of everyone())kill(a);tick(.2);

// ---- First mini-boss (where the elite used to come): a random mini-boss at reduced health; basic spawns pause.
tick(1.5);assert.equal(run.beat,'first-miniboss');assert.equal(banners.at(-1),'MINI-BOSS INBOUND');
assert.equal(run.miniBoss,run.pyroclast);assert(run.miniBossActive);assert.equal(run.miniBossName,'Pyroclast');assert(!run.elite?.spawned,'no elite Bruiser');
const first=run.miniBoss.combatUnit;assert.equal(first.maxHealth,Math.ceil(S.pyroclast.health*S.firstMiniBoss.healthScale),'reduced health for Stage 1');
assert(run.objective().startsWith('Stage 1 · Defeat Pyroclast'));
const enteredBefore=entered;tick(20);assert.equal(entered,enteredBefore,'basic spawns pause during the first mini-boss');
assert(first.alive&&!run.upgradePending,'power-up waits for the mini-boss');
const credits=run.build.credits;damage.hurt(first,1e6,run.pyroclast.aimPoint(),'torso');tick(.1);pyroHits.length=0;

// ---- First power-up: a guaranteed pick-one-of-three when the first mini-boss falls.
assert.equal(run.beat,'power-up');assert(run.upgradePending);assert.equal(run.build.level,2);assert(!run.build.levelHold);
assert.equal(run.build.headline.title,'First power-up');assert(run.build.headline.detail.startsWith('Pyroclast is down'));
assert(run.build.credits>=credits+S.firstMiniBoss.bounty,'mini-boss bounty');
run.build.draft();assert.equal(run.build.cards.length,3,'pick one of three');
const frozen=run.elapsed;tick(1);assert.equal(run.elapsed,frozen,'combat pauses for the pick');
assert.equal(pick(),1);assert.equal(run.build.ranks.size,1);assert(!run.build.headline);

// ---- Enemy surge: a larger wave straight after the pick, regular Bruisers again.
tick(.1);assert.equal(run.beat,'surge');assert.equal(banners.at(-1),'ENEMY SURGE');
const surgeStart=entered;let surgePeak=0;
tick(25,()=>surgePeak=Math.max(surgePeak,alive().length));
const surgeCount=entered-surgeStart;assert(surgeCount>=10,'surge spawned '+surgeCount);assert(surgePeak>=9,'crowd of '+surgePeak);
assert(run.members.filter(a=>a.spawned).every(a=>!a.elite&&a.root.scale.x===1),'surge Bruisers are regular');
for(let i=0;i<40&&run.beat==='surge';i++){for(const a of alive().slice(0,2))kill(a);tick(1);pick();}
assert.equal(run.beat,'hold');

// ---- Steady packs until 5:00, then Stage 2 and the Astra Ronin mini-boss at 5:15.
while(run.stageTime<S.stage2-.5){tick(1);pick();if(Math.round(run.stageTime)%6===0){const a=alive()[0];if(a)kill(a);}}
tick(1);assert.equal(run.beat,'stage2');assert.equal(banners.at(-1),'STAGE 2');assert(!run.ronin.spawned);
assert(run.objective().startsWith('Stage 2'));
while(run.stageTime<S.miniboss.at-.5){tick(1);pick();}
for(const a of everyone())kill(a);tick(1);pick();
assert.equal(run.beat,'miniboss');assert(run.miniBossActive);assert.equal(banners.at(-1),'MINI-BOSS');assert.equal(run.miniBossName,'Astra Ronin');assert.equal(run.miniBoss,run.ronin);
const ronin=run.ronin,r=ronin.combatUnit;
assert.equal(r.maxHealth,S.ronin.health);assert.equal(ronin.config.swordDamage,S.ronin.swordDamage);assert.equal(ronin.config.waveDamage,S.ronin.waveDamage);
const start=ronin.root.position.distanceTo(hero.root.position);assert(start>90,'enters from across the district: '+start.toFixed(1));
assert(r.shapes.length&&run.nearby(ronin.root.position.clone().add(new THREE.Vector3(0,3,0)),12).some(h=>h.unit===r),'targetable by hero abilities');
let trickle=0,flew=false,dashed=false;heroHits.length=0;
tick(60,()=>{trickle=Math.max(trickle,alive().length);flew||=!!ronin.flight;dashed||=!!ronin.dashAttack&&ronin.dashStage==='dash';});pick();
assert(trickle<=S.miniboss.trickle.cap,'light trickle during the duel: '+trickle);
assert(dashed&&!flew,'dashes in (no flight)');const near=ronin.root.position.distanceTo(hero.root.position);assert(near<30,'closed on the hero: '+near.toFixed(1));
const roninHits=heroHits.filter(h=>h.from==='ronin');
assert(roninHits.length>=2,'Ronin attacks the hero: '+roninHits.length);
assert(roninHits.every(h=>h.power<=S.ronin.overheadDamage),'mini-boss damage scaled for 120 HP heroes: '+roninHits.map(h=>h.power));
const b=ronin.root.position;for(const v of[b.x,b.z])assert(Number.isFinite(v));
assert(b.x>=-158&&b.x<=62&&b.z>=-62&&b.z<=158,'stays in the district');

// ---- The Siege Walker never enters while the Ronin lives.
run.stageTime=DISTRICTS[0].seconds+1;tick(1);pick();assert.equal(run.phase,'streets');assert(!walker.root.visible);assert(run.objective().includes('Astra Ronin'));

// ---- Mini-boss defeated: credits and a second pick-one-of-three, then the Walker.
const before=run.build.credits,ranks=run.build.ranks.size;
for(let i=0;i<20&&r.alive;i++){damage.hurt(r,1e6,ronin.aimPoint(),'torso');ronin.guard=null;tick(.1);}
assert(!r.alive);tick(.1);assert(run.roninDown&&!run.miniBossActive);assert.equal(run.beat,'identity');
assert(run.upgradePending);assert.equal(run.build.headline.title,'Mini-boss defeated');assert(run.build.credits>=before+40);
assert.equal(banners.at(-1),'MINI-BOSS DEFEATED');assert(pick()>=1);assert(run.build.ranks.size>ranks);
tick(.2);assert.equal(run.phase,'boss');assert(walker.root.visible);
tick(ronin.config.collapseDuration+1);assert(!ronin.root.visible,'Ronin collapses and breaks apart');

// ---- Replay: everything resets.
run.reset();assert(!run.ronin.spawned&&!run.ronin.root.visible&&!run.miniBossActive);
assert(run.members.every(a=>!a.elite&&a.root.scale.x===1));
run.start('volt',{...hero,dash:{dashes:0,cooldown:0},energy:{}});assert.equal(run.beat,'intro');assert(run.build.levelHold);assert(!run.ronin.spawned);

// ---- The other mini-boss: Pyroclast, picked at random in play (forced here).
assert.deepEqual(S.miniboss.kinds,['ronin','pyroclast','titan','dreadnought']);
{const seen=new Set();for(let i=0;i<40;i++)seen.add(CityLiberation.prototype.chooseMiniBoss.call(run,null));
 for(let i=0;i<40;i++)assert.notEqual(CityLiberation.prototype.chooseMiniBoss.call(run,'pyroclast'),'pyroclast','Stage 2 never repeats the first mini-boss');assert.deepEqual([...seen].sort(),['dreadnought','pyroclast','ronin','titan'],'all four mini-bosses can be chosen');}
run.reset();run.start('ninja',hero);run.chooseMiniBoss=()=>'pyroclast';run.build.levelHold=false;
run.setBeat('stage2');run.stageTime=S.miniboss.at-.2;tick(.5);
assert.equal(run.beat,'miniboss');assert(run.miniBossActive);assert.equal(run.miniBossName,'Pyroclast');assert.equal(run.miniBoss,run.pyroclast);assert(!run.ronin.spawned);
const pyro=run.pyroclast;assert.equal(pyro.combatUnit.maxHealth,S.pyroclast.health);assert(run.objective().includes('Pyroclast'));
assert(run.nearby(pyro.aimPoint(),12).some(h=>h.unit===pyro.combatUnit),'targetable by hero abilities');
pyroHits.length=0;let pyroMax=0,inside=true;
tick(45,()=>{const p=pyro.root.position;inside&&=p.x>=-158&&p.x<=62&&p.z>=-62&&p.z<=158;pyroMax=Math.max(pyroMax,alive().length);});
assert(inside,'Pyroclast stays over the district');assert(pyroMax<=S.miniboss.trickle.cap);
assert(pyroHits.length>=1,'Pyroclast attacks the hero: '+pyroHits.length);const pyroclastHits=[...pyroHits];assert(pyroHits.every(p=>p>=S.pyroclast.heroPowerScale&&p<=2*S.pyroclast.heroPowerScale),'scaled hero damage '+pyroHits);
run.stageTime=DISTRICTS[0].seconds+1;tick(.5);run.build.rewards.length=0;assert.equal(run.phase,'streets','Walker waits for Pyroclast');
const credits2=run.build.credits;damage.hurt(pyro.combatUnit,1e6,pyro.aimPoint(),'torso');tick(.1);
assert(run.miniBossDown&&!run.miniBossActive&&!run.roninDown);assert.equal(run.beat,'identity');assert.equal(run.build.headline.title,'Mini-boss defeated');assert(run.build.headline.detail.startsWith('Pyroclast'));assert(run.build.credits>=credits2+40);
pick();tick(.2);assert.equal(run.phase,'boss');
run.reset();assert(!run.pyroclast.spawned&&!run.pyroclast.root.visible&&run.miniBoss===null);

// ---- TITAN-06 mini-boss: drops into the streets, keeps out of the buildings, hits the hero with scaled damage, falls.
run.start('ninja',hero);run.chooseMiniBoss=()=>'titan';run.build.levelHold=false;
run.setBeat('stage2');run.stageTime=S.miniboss.at-.2;tick(.5);
const titan=run.titan;assert.equal(run.beat,'miniboss');assert(run.miniBossActive);assert.equal(run.miniBossName,'TITAN-06');assert.equal(run.miniBoss,titan);
assert.equal(titan.combatUnit.maxHealth,S.titan.health);assert.equal(titan.state.name,'intro','drops in from the sky');assert(run.objective().includes('TITAN-06'));
assert(run.nearby(titan.aimPoint(),12).some(h=>h.unit===titan.combatUnit),'targetable by hero abilities');
pyroHits.length=0;let titanClear=true,titanInside=true,titanAttacks=0;
const solid=p=>buildings.some(b=>Math.abs(p.x-b.x)<5&&Math.abs(p.z-b.z)<5);
tick(70,()=>{const p=titan.root.position;titanClear&&=!solid(p);titanInside&&=p.x>=-158&&p.x<=62&&p.z>=-62&&p.z<=158;titanAttacks=titan.stats.attacks;});
assert(titanClear,'never walks into a building');assert(titanInside,'stays in the district');assert(titanAttacks>=3,'keeps attacking: '+titanAttacks);
assert(pyroHits.length>=1,'TITAN-06 hits the hero: '+pyroHits.length);
assert(pyroHits.every(p=>p>=S.titan.heroPowerScale*.5&&p<=S.titan.heroPowerScale*3+1e-9),'scaled hero damage '+pyroHits);
const credits3=run.build.credits;damage.hurt(titan.combatUnit,1e6,titan.aimPoint(),'chest');tick(.1);
assert(run.miniBossDown&&!run.miniBossActive);assert.equal(run.beat,'identity');assert(run.build.headline.detail.startsWith('TITAN-06'));assert(run.build.credits>=credits3+40);
const titanHits=[...pyroHits];run.reset();assert(!titan.spawned&&!titan.root.visible&&run.miniBoss===null);

// ---- DREADNOUGHT mini-boss: descends over the district, keeps its keel above the roofs, hits the hero with scaled
// damage from its batteries, launches its own drones (rewarded like street drones) and crashes when destroyed.
run.start('ninja',hero);run.chooseMiniBoss=()=>'dreadnought';run.build.levelHold=false;
run.setBeat('stage2');run.stageTime=S.miniboss.at-.2;tick(.5);
const ship=run.dreadnought;assert.equal(run.beat,'miniboss');assert(run.miniBossActive);assert.equal(run.miniBossName,'DREADNOUGHT');assert.equal(run.miniBoss,ship);
assert.equal(ship.combatUnit.maxHealth,S.dreadnought.health);assert.equal(ship.state.name,'intro','descends from the sky');assert(run.objective().includes('DREADNOUGHT'));
assert(Math.hypot(ship.root.position.x-hero.root.position.x,ship.root.position.z-hero.root.position.z)<S.dreadnought.distance+25,'comes down within sight of the player');
assert(run.nearby(ship.aimPoint(hero.root.position),12).some(h=>h.unit===ship.combatUnit),'targetable by hero abilities');
pyroHits.length=0;let shipInside=true,shipClear=true,shipAttacks=0;
const overlaps=(P,b)=>{const Q=[[b.minX,b.minZ],[b.maxX,b.minZ],[b.maxX,b.maxZ],[b.minX,b.maxZ]];for(const poly of [P,Q])for(let i=0;i<4;i++){const a=poly[i],c=poly[(i+1)%4],nx=c[1]-a[1],nz=a[0]-c[0];const pr=v=>v[0]*nx+v[1]*nz,ps=P.map(pr),qs=Q.map(pr);if(Math.max(...ps)<Math.min(...qs)||Math.max(...qs)<Math.min(...ps))return false;}return true;}; // hull footprint vs building footprint (x, z)
const roofUnder=p=>Math.max(0,...buildings.filter(b=>overlaps(ship.hull(p.x,p.z,ship.root.rotation.y,0),{minX:b.x-5,maxX:b.x+5,minZ:b.z-5,maxZ:b.z+5})).map(b=>b.floors*3)); // roofs under the hull's footprint
ship.droneCooldown=0;
tick(70,()=>{const p=ship.root.position;shipInside&&=p.x>=-158&&p.x<=62&&p.z>=-62&&p.z<=158;if(ship.state.name!=='intro')shipClear&&=p.y-ship.keel>=roofUnder(p)-1;shipAttacks=ship.stats.attacks;pick();});
assert(shipInside,'stays over the district');assert(shipClear,'keel clear of the roofs');assert(shipAttacks>=3,'keeps attacking: '+shipAttacks);
assert(ship.stats.dronesLaunched>=1&&run.carrierDrones.some(d=>d.spawned),'launches its own drones: '+ship.stats.dronesLaunched);
assert(pyroHits.length>=1,'the DREADNOUGHT hits the hero: '+pyroHits.length);
assert(pyroHits.every(p=>p>=S.dreadnought.heroPowerScale*.19&&p<=S.dreadnought.heroPowerScale*3+1e-9),'scaled hero damage '+pyroHits);
{const d=run.carrierDrones.find(x=>x.combatUnit?.alive);if(d){const xp=run.build.xp,credits=run.build.credits;damage.hurt(d.combatUnit,1e6,d.root.position,'hull');tick(3,pick);assert(d.dead,'carrier drone downed');assert(run.build.xp>xp||run.build.credits>credits||run.build.level>1,'carrier drone kill rewarded');}}
const credits4=run.build.credits;damage.hurt(ship.combatUnit,1e6,ship.aimPoint(),'bridge');tick(.1);
assert(run.miniBossDown&&!run.miniBossActive&&ship.mode==='dying');assert.equal(run.beat,'identity');assert(run.build.headline.detail.startsWith('DREADNOUGHT'));assert(run.build.credits>=credits4+40);
const shipHits=[...pyroHits];tick(8,pick);assert(ship.crashed,'crashes into the city');
run.reset();assert(!ship.spawned&&!ship.root.visible&&run.miniBoss===null&&run.carrierDrones.every(d=>!d.spawned));

// ---- Awareness: ground enemies follow the hero across the district and sense them from behind.
{const {LIBERATION_AWARENESS:A}=await import('../dist/city-liberation.js');
 const moveHero=p=>{hero.root.position.copy(p);heroUnit.shapes[0].center.copy(p).add(new THREE.Vector3(0,1,0));};
 moveHero(new THREE.Vector3(0,.08,96));run.start('ninja',hero);run.build.levelHold=false;run.setBeat('surge');run.surgeLeft=8;run.nextPack=0;
 tick(14,pick);
 const ground=()=>run.members.filter(a=>a.combatUnit?.alive&&!a.dead);assert(ground().length>=4,'surge arrived: '+ground().length);
 const far=run.rallyNear(new THREE.Vector3(-140,0,-50));moveHero(new THREE.Vector3(far.x,.08,far.z));
 const mean=()=>{const g=ground();return g.reduce((t,a)=>t+Math.hypot(a.root.position.x-far.x,a.root.position.z-far.z),0)/g.length;};
 const before=mean();run.setBeat('hold');tick(30,()=>{pick();});const after=mean();
 const replans=ground().reduce((n,a)=>n+(a.objective?.replans||0),0),goals=ground().map(a=>a.objective?.goal?.()).filter(Boolean);
 assert(replans>=1,'routes re-planned toward the moved hero: '+replans);
 assert(ground().every(a=>Math.hypot(a.root.position.x-far.x,a.root.position.z-far.z)<40||Math.hypot(a.objective.goal().x-far.x,a.objective.goal().z-far.z)<A.drift+1),'every unit is at the hero or routed to them');
 assert(after<before-40,'enemies gravitate toward the hero: '+before.toFixed(0)+' m -> '+after.toFixed(0)+' m');
 const b=ground()[0];b.root.rotation.y=Math.atan2(far.x-b.root.position.x,far.z-b.root.position.z)+Math.PI;b.root.updateMatrixWorld(true);
 const behind=b.root.position.clone().add(new THREE.Vector3(0,1,0));heroUnit.shapes[0].center.copy(b.root.position).add(new THREE.Vector3(Math.sin(b.root.rotation.y)*-20,1,Math.cos(b.root.rotation.y)*-20));
 assert(b.sensesHero(heroUnit),'senses a hero 20 m behind it');
 console.log('Awareness:',JSON.stringify({before:+before.toFixed(1),after:+after.toFixed(1),replans}));
 run.reset();moveHero(new THREE.Vector3(0,.08,96));}
console.log('PASS City Liberation stages:',JSON.stringify({titanHits,shipHits:shipHits.slice(0,12),pyroclastHits:pyroclastHits.slice(0,6),introPeak:maxAlive,surge:surgeCount,surgePeak,roninStart:+start.toFixed(1),roninNear:+near.toFixed(1),roninHits:roninHits.map(h=>h.power),trickle,banners}));
