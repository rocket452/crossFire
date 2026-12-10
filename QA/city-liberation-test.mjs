import assert from 'node:assert/strict';
import fs from 'node:fs';
import {registerHooks} from 'node:module';
import * as THREE from '../dist/vendor/three.module.js';
import {UnitDamage,traceImpact} from '../dist/combat-collision.js';
import {DestructionWorld} from '../dist/destruction.js';
import {LiberationBuild} from '../dist/liberation-build.js';
import {EVOLUTIONS,RELICS} from '../dist/liberation-catalog.js';
import {escortMovementBounds} from '../dist/evac-approach.js';
import {CityLiberation,DISTRICTS} from '../dist/city-liberation.js';
import {SiegeWalker} from '../dist/siege-walker.js';
import {spec,gltfModel} from './walker-fixture.mjs';
import {NinjaMotion} from '../dist/ninja-motion.js';
import {mission1CityBuildings} from '../dist/evac-city-map.js';

let seed=0x5badcafe;
Math.random=()=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/2**32;};
for(const heroId of ['volt','ninja','lux']){
 const build=new LiberationBuild(heroId);
 const wanted=EVOLUTIONS.filter(e=>e.hero===heroId);
 while(build.ranks.size<wanted.length){
  build.rewards.push('level');const draft=build.draft();
  assert(draft.length&&draft.length<=3);
  for(const card of draft){assert.equal(card.hero,heroId);assert(!build.value(card.id));if(card.requires)assert(build.value('Flashpoint')||build.value('Second Sun'));}
  assert(build.choose(draft[0].id));
 }
 const xp=build.xp;build.credits=300;const card=build.stock[0].card;
 assert(build.buy(card.id));assert(!build.buy(card.id));assert.equal(build.xp,xp);
 assert(build.refresh());assert.equal(build.refreshPrice,15);assert.equal(build.stock.length,5);
 build.bossReward();assert.equal(build.refreshPrice,10);assert(build.draft().every(c=>RELICS.some(r=>r.id===c.id)),"boss rewards draft relics");
}
registerHooks({resolve(name,ctx,next){return name==='three'?{url:new URL('../dist/vendor/three.module.js',import.meta.url).href,shortCircuit:true}:next(name,ctx);}});
const {GLTFLoader}=await import('../dist/vendor/GLTFLoader.js');
const bytes=fs.readFileSync(new URL('../dist/city-assets/licensed-robots/breaker-spider.glb',import.meta.url));
const spiderModel=await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'');
const scene=new THREE.Scene(),physics=new DestructionWorld(),hero={root:new THREE.Group(),motion:new NinjaMotion()};
hero.root.position.set(0,.08,96);
const heroUnit={id:'kage',kind:'hero',alive:true,entity:hero,shapes:[{center:hero.root.position.clone().add(new THREE.Vector3(0,1,0)),half:{x:.6,y:1,z:.6}}]};
const layout=JSON.parse(fs.readFileSync(new URL('../dist/city-assets/city-layout.json',import.meta.url)));
const buildings=mission1CityBuildings(layout.buildings);
for(const wall of buildings)physics.addChunk({type:'wall',building:wall.id,floor:0,x:wall.x,z:wall.z,y:wall.floors*1.5,size:[10,wall.floors*3,10]});
const clear=(a,b,radius=0)=>!traceImpact(a,b,{sections:physics.chunks,ground:false,radius});
const walker=new SiegeWalker(scene,gltfModel,spec,{weaponHealthMultiplier:10,onEffect(){},onDebris:s=>physics.addWreck(s),onRemoveDebris:b=>physics.removeWreck(b)});
let run,finalDead=false,arcs=0,arsenal=0,firstAttackAt=null;
const damage=new UnitDamage((u,p)=>{if(u===walker.combatUnit)walker.destroy();else run.disable(u,p);});
damage.add('siege-walker','robot',walker,walker.weapons.maxHealth);
const ui={reset(){},sync(r){if(r.upgradePending)r.build.draft();}};
run=new CityLiberation(scene,damage,{
 walker,ui,buildings,visible:clear,openStreet:p=>clear({...p,y:.3},{...p,y:24},3),getTargets:()=>[heroUnit],
 onEvent(){},ring(){},arc(){arcs++;},startArsenal(){arsenal++;},finalBossDefeated:()=>finalDead,
 bruiser:{spiderModel,visible:clear,isPathClear:(a,b)=>clear({...a,y:a.y+1.3},{...b,y:b.y+1.3},1.9),trace:()=>null},
 drone:{physics,visible:clear,trace:()=>null,roof:()=>null,redirect:()=>null,audio:()=>null,
  particle(){},burst(){},onWreck(){},onRemoveSmoke(){},cameraImpact(){},onRoundHit(){}}
});
run.start('ninja',hero);
const edges=escortMovementBounds(8);
const onEdge=p=>[edges.minX,edges.maxX].includes(p.x)||[edges.minZ,edges.maxZ].includes(p.z);
const initialSpots=run.streetSpawns();
assert(initialSpots.length>4&&initialSpots.every(onEdge));
// Reinforcements enter across the district centre from the hero, from several far streets.
const centre={x:(edges.minX+edges.maxX)/2,z:(edges.minZ+edges.maxZ)/2},away={x:hero.root.position.x-centre.x,z:hero.root.position.z-centre.z};
assert(initialSpots.every(p=>(p.x-centre.x)*away.x+(p.z-centre.z)*away.z<0),'spawn on the opposite side of the map');
assert(Math.min(...initialSpots.map(p=>p.distanceTo(hero.root.position)))>100,'far-side entry');
assert(initialSpots.some(p=>p.x===edges.minX)&&initialSpots.some(p=>p.z===edges.minZ),'several far streets');
let t=0;
function tick(seconds){for(let i=0;i<Math.round(seconds*30);i++){run.update(1/30,t+=1/30);physics.step(1/30);run.syncWrecks();}}
tick(10);
const first=run.members.filter(a=>a.spawned);
assert.equal(first.length,1,'Stage 1 opens with a single Bruiser');assert(!walker.root.visible);assert.equal(run.beat,'intro');
assert(first.every(actor=>onEdge(actor.spawnPosition)&&actor.spawnPosition.distanceTo(hero.root.position)-actor.root.position.distanceTo(hero.root.position)>25),'packs cross town at a travel pace');
while(!firstAttackAt&&t<40){tick(1);for(const actor of first)if(actor.shots)firstAttackAt=t;}
assert(firstAttackAt,'first pack has opened fire within forty seconds');
const kill=a=>damage.hurt(a.combatUnit,1e6,a.root.position,'hull');
first.forEach(kill);tick(.1);assert.equal(run.build.kills,1);assert(!run.upgradePending);
let active=[];for(let i=0;i<20&&!active.some(a=>run.flightDrones.includes(a));i++){tick(1);active=run.actors.filter(a=>a.combatUnit?.alive);}
assert(active.some(a=>run.flightDrones.includes(a)));
const drone=active.find(a=>run.flightDrones.includes(a));
assert(onEdge(drone.anchor)&&drone.options.ingress,'the drone starts on a perimeter and has a route into the district');
const hp=drone.combatUnit.health;const engine=drone.combatUnit.shapes.find(s=>s.part==='front-left');
damage.hurt(drone.combatUnit,200,engine.center,engine.part);assert.equal(drone.combatUnit.health,hp);
tick(.1);assert.equal(run.build.kills,2);tick(1);assert.equal(run.build.kills,2);
while(run.upgradePending){run.build.draft();run.build.choose(run.build.cards[0].id);}
const ground=run.members.find(a=>a.combatUnit?.alive);
ground.root.position.copy(hero.root.position).x+=4;ground.sync();
// The first level-up is held for Stage 1's first mini-boss: the bar fills and waits.
for(let i=0;i<30;i++)run.build.reward(false);assert(!run.upgradePending&&run.build.level===1&&run.build.xp<run.build.threshold);
run.build.releaseFirstPowerUp();assert(run.upgradePending);
const frozen=run.elapsed;tick(1);assert.equal(run.elapsed,frozen);
function pick(){while(run.upgradePending){run.build.draft();run.build.choose(run.build.cards[0].id);}}
// Jumping to 10:00 also brings Stage 1's first mini-boss; the Walker never enters while a mini-boss lives.
pick();run.stageTime=DISTRICTS[0].seconds;tick(.1);
if(run.miniBossActive){assert.equal(arsenal,0,'no Walker during a mini-boss');const b=run.miniBoss;damage.hurt(b.combatUnit,1e6,b.root.position,'torso');tick(.1);pick();tick(.1);}
assert.equal(arsenal,1);assert(walker.root.visible);assert.equal(walker.root.position.z,edges.maxZ);assert(walker.spawnOrigin.z<edges.maxZ);
assert.equal(damage.hurt(walker.combatUnit,25,walker.root.position,'head'),25,'body hits wear the Walker health pool');walker.combatUnit.health=walker.combatUnit.maxHealth;
run.build.hp=run.build.maxHP-60;for(const m of walker.weapons.modules)damage.hurt(walker.combatUnit,1e6,walker.meshes[m.part].getWorldPosition(new THREE.Vector3()),m.part);
tick(.1);assert(walker.dead);
// The defeated Walker is a boss: it always drops a large health orb, and walking onto it heals the hero.
assert.equal(run.pickups.diagnostics().spawned,1,'boss-tier drop');
{const b=run.build,orb=run.pickups.items.find(i=>i.active);assert(orb,'the drop is lying on the ground');const gain=orb.large?45:15;hero.root.position.set(orb.x,0,orb.z);for(let i=0;i<180;i++)run.pickups.update(1/60,hero.root.position,a=>run.collectPickup(a));assert.equal(b.hp,b.maxHP-60+gain,'walking onto the orb restores its health');assert.equal(run.pickups.diagnostics().active,0);}
assert.equal(run.stage,1);assert.equal(run.build.rewards[0],'boss');pick();
run.stageTime=DISTRICTS[1].seconds;tick(.1);assert.equal(run.phase,'boss');finalDead=true;tick(.1);assert.equal(run.phase,'cleared');tick(5.1);assert.equal(run.phase,'won');
run.reset();assert.equal(run.hero,null);assert(!run.actors.some(a=>a.spawned));
run.start('volt',{...hero,dash:{dashes:0,cooldown:0},energy:{}});
assert.equal(run.build.ranks.size,0);assert.equal(run.build.credits,0);assert.equal(run.build.hp,120);
{// Debug option: invincible hero takes nothing; with it off the same hit hurts.
 const mem={};const had={l:globalThis.location,s:globalThis.localStorage};
 globalThis.location={search:''};globalThis.localStorage={getItem:k=>mem[k]??null,setItem:(k,v)=>{mem[k]=String(v);},removeItem:k=>{delete mem[k];}};
 const {setDebug}=await import('../dist/loadout-store.js?v=r224x');
 setDebug('invincible',true);assert.equal(run.hitHero(45),false);assert.equal(run.build.hp,120,'invincible hero is untouched');
 setDebug('invincible',false);run.hitHero(10);assert(run.build.hp<120,'not invincible: damage lands');run.build.hp=120;
 globalThis.location=had.l;globalThis.localStorage=had.s;if(had.l===undefined)delete globalThis.location;if(had.s===undefined)delete globalThis.localStorage;}
for(let i=0;i<4;i++){run.hitHero(45);run.build.tick(.4);}
assert.equal(run.phase,'lost');
run.reset();run.start('ninja',hero);assert.equal(run.build.credits,0,'victory bonus is consumed once');
// Scripted pacing probe: one ordinary kill every eight seconds and 50 seconds on Walker mounts.
let firstDraftAt=null,duelFrom=null;
finalDead=false;
for(let seconds=1;seconds<=300;seconds++){
 tick(1);
 if(run.upgradePending&&firstDraftAt===null)firstDraftAt=seconds;
 pick();
 // The first mini-boss (1:25) falls after a 25-second duel.
 if(run.miniBossActive){duelFrom??=seconds;if(seconds-duelFrom>=25){const b=run.miniBoss;damage.hurt(b.combatUnit,1e6,b.root.position,'torso');}}else duelFrom=null;
 if(seconds%8===0){
  const target=run.actors.find(a=>a.combatUnit?.alive&&!a.dead);
  if(target)kill(target);
 }
 if(seconds===465){
  for(const m of walker.weapons.modules)damage.hurt(walker.combatUnit,1e6,walker.root.position,m.part);
 }
}
assert(firstDraftAt>=85&&firstDraftAt<=125,'first power-up follows the first mini-boss');assert(run.build.level>=5);assert.equal(run.stage,0);
console.log('Five-minute script:',{firstDraftAt,level:run.build.level,kills:run.build.kills,upgrades:[...run.build.ranks.values()].reduce((n,u)=>n+u.rank,0)});
console.log('City Liberation passed: far-side edge spawns, weak points, district and relic progression, pause, win, loss, replay and five-minute pacing.');
