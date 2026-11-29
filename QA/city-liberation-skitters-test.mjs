// City Liberation Skitters. They start entering early in Stage 1, at a district edge street spawnMin-spawnMax metres
// from the player and out of their sight. Each locks onto the player the moment it spawns: unlimited range, through walls, through
// dash phasing. It heads straight at them (climbing over buildings in the way) and claws them. Skitters have their own
// cap per stage (so they never crowd out the Bruiser packs). Kills pay out like other street enemies; a dead Skitter
// re-enters later. Needs the private Bruiser SpiderBot runtime asset (the Bruiser pool is built with the run).
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {registerHooks} from 'node:module';
import * as THREE from '../dist/vendor/three.module.js';
import {UnitDamage,traceImpact} from '../dist/combat-collision.js';
import {DestructionWorld} from '../dist/destruction.js';
import {CityLiberation,LIBERATION_STAGES as S} from '../dist/city-liberation.js';
import {SiegeWalker} from '../dist/siege-walker.js';
import {spec,gltfModel} from './walker-fixture.mjs';
import {NinjaMotion} from '../dist/ninja-motion.js';
import {mission1CityBuildings} from '../dist/evac-city-map.js';

let seed=0x5eed1234;
Math.random=()=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/2**32;};
registerHooks({resolve(name,ctx,next){return name==='three'?{url:new URL('../dist/vendor/three.module.js',import.meta.url).href,shortCircuit:true}:next(name,ctx);}});
const asset=new URL('../dist/city-assets/licensed-robots/breaker-spider.glb',import.meta.url);
if(!fs.existsSync(asset)){console.log('SKIP City Liberation Skitters (private Bruiser runtime asset missing)');process.exit(0);}
const {GLTFLoader}=await import('../dist/vendor/GLTFLoader.js');
const bytes=fs.readFileSync(asset);
const spiderModel=await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'');
const scene=new THREE.Scene(),physics=new DestructionWorld(),hero={root:new THREE.Group(),motion:new NinjaMotion()};
hero.root.position.set(0,.08,96);
const heroUnit={id:'kage',kind:'hero',alive:true,entity:hero,shapes:[{center:hero.root.position.clone().add(new THREE.Vector3(0,1,0)),half:{x:.6,y:1,z:.6}}]};
const moveHero=p=>{hero.root.position.copy(p);heroUnit.shapes[0].center.copy(p).add(new THREE.Vector3(0,1,0));};
const layout=JSON.parse(fs.readFileSync(new URL('../dist/city-assets/city-layout.json',import.meta.url)));
const buildings=mission1CityBuildings(layout.buildings);
for(const wall of buildings)physics.addChunk({type:'wall',building:wall.id,floor:0,x:wall.x,z:wall.z,y:wall.floors*1.5,size:[10,wall.floors*3,10]});
const boxes=buildings.map(b=>({id:b.id,minX:b.x-5,maxX:b.x+5,minZ:b.z-5,maxZ:b.z+5,top:b.floors*3,bottom:0}));
const clear=(a,b,radius=0)=>!traceImpact(a,b,{sections:physics.chunks,ground:false,radius});
const walker=new SiegeWalker(scene,gltfModel,spec,{weaponHealthMultiplier:10,onEffect(){},onDebris:s=>physics.addWreck(s),onRemoveDebris:b=>physics.removeWreck(b)});
let run;const hits=[],events=[];
const damage=new UnitDamage((u,p)=>{if(u===walker.combatUnit)walker.destroy();else run.disable(u,p);});
damage.add('siege-walker','robot',walker,walker.weapons.maxHealth);
const ui={reset(){},sync(r){if(r.upgradePending)r.build.draft();},announce(){}};
run=new CityLiberation(scene,damage,{
 walker,ui,buildings,visible:clear,groundHeight:()=>0,skitterBuildingBoxes:()=>boxes,
 openStreet:p=>clear({...p,y:.3},{...p,y:24},3),getTargets:()=>[heroUnit],
 onEvent(){},ring(){},arc(){},startArsenal(){},finalBossDefeated:()=>false,
 bruiser:{spiderModel,visible:clear,isPathClear:(a,b)=>clear({...a,y:a.y+1.3},{...b,y:b.y+1.3},1.9),trace:()=>null,onHeroHit:(u,p,power)=>hits.push(power)},
 drone:{physics,visible:clear,trace:()=>null,roof:()=>null,redirect:()=>null,audio:()=>null,particle(){},burst(){},onWreck(){},onRemoveSmoke(){},cameraImpact(){},onRoundHit(){}}
});
run.onEvent=e=>events.push(e);
run.start('ninja',hero);
// Skitters only: no Bruiser packs or stage beats, so their own schedule and cap are what is measured.
run.spawnPlan=()=>null;run.updateStages=()=>{};
let t=0;
const tick=(seconds,each)=>{for(let i=0;i<Math.round(seconds*30);i++){run.update(1/30,t+=1/30);physics.step(1/30);each?.();}};
const live=()=>run.skitters.filter(s=>s.spawned&&!s.dead);
const flat=s=>Math.hypot(s.root.position.x-hero.root.position.x,s.root.position.z-hero.root.position.z);
const pick=()=>{while(run.upgradePending){run.build.draft();run.build.choose(run.build.cards[0].id);}};
const K=S.skitters;

// Early start: none before `first` seconds, the first right after it, at a district edge spawnMin-spawnMax metres away
// and out of the player's sight.
assert(run.skitters.length===K.pool&&run.actors.includes(run.skitters[0]),'Skitter pool joins the run');
tick(K.first-1);assert.equal(live().length,0,'no Skitter before '+K.first+' s');
tick(1.5);assert.equal(live().length,1,'first Skitter enters early');
const s=live()[0],spawnDistance=flat(s);
assert(spawnDistance>=K.spawnMin-1&&spawnDistance<=K.spawnMax+1,'enters '+K.spawnMin+'-'+K.spawnMax+' m away: '+spawnDistance.toFixed(1));
assert(!clear(hero.root.position.clone().setY(1.6),s.root.position.clone().setY(1.6)),'enters out of sight');
assert(events.some(e=>/Skitters are hunting you/.test(e)),'the first Skitter is announced');
// Perfect awareness: locked onto the player at once, far beyond the old 95 m sensing range if need be.
assert.equal(s.target,heroUnit,'targets the player on spawn');
const toHero=new THREE.Vector3(hero.root.position.x-s.root.position.x,0,hero.root.position.z-s.root.position.z).normalize();
assert(s.heading.dot(toHero)>.99,'faces the player on spawn');
// It goes straight at the player and closes fast.
const start=flat(s);tick(3);assert(flat(s)<start-15,'closes in: '+start.toFixed(1)+' -> '+flat(s).toFixed(1));
// Through dash phasing and out of sight it keeps the player.
heroUnit.dashPhased=true;tick(.5);assert.equal(s.target,heroUnit,'keeps the player through dash phasing');heroUnit.dashPhased=false;
// Moving far away: it follows the player's new position, reaches them and claws them.
moveHero(run.rallyNear(new THREE.Vector3(-60,0,-40)).clone().setY(.08));assert(!boxes.some(b=>hero.root.position.x>b.minX&&hero.root.position.x<b.maxX&&hero.root.position.z>b.minZ&&hero.root.position.z<b.maxZ),'player on an open street');let reached=Infinity;
for(let i=0;i<90&&!hits.length;i++){tick(.5);pick();reached=Math.min(reached,flat(s));}
assert(hits.length>0,'claws the player (closest '+reached.toFixed(1)+' m)');
assert(hits.every(p=>p===s.config.strike.damage||p===s.config.pounce.damage),'claw and pounce damage');

// Cap: Stage 1 holds at most caps[0] alive at once; a second enters after the gap.
let peak=0;tick(K.gap+4,()=>{peak=Math.max(peak,live().length);pick();});
assert.equal(peak,K.caps[0],'Stage 1 cap reached: '+peak);
tick(K.gap*2,()=>{peak=Math.max(peak,live().length);pick();});assert(peak<=K.caps[0],'never above the Stage 1 cap');
// Packs are not crowded out: pack slots ignore Skitters.
assert(run.packActors.every(a=>!run.skitters.includes(a)),'Skitters are outside the pack cap');

// Killing one goes through the run's disable (never the Siege Walker), pays out, and it can re-enter later.
const victim=live()[0],xp=run.build.xp,credits=run.build.credits;
let walkerDestroyed=0;const destroy=walker.destroy.bind(walker);walker.destroy=(...a)=>{walkerDestroyed++;return destroy(...a);};
damage.hurt(victim.combatUnit,1e6,victim.aimPoint(),'hull');assert(victim.dead&&!victim.combatUnit.alive&&walkerDestroyed===0,'Skitter destroyed, walker untouched');
tick(.2);pick();assert(run.build.xp>xp||run.build.credits>credits||run.build.level>1,'kill rewarded');
tick(K.gap+6,()=>pick());assert(live().length>=1,'Skitters keep coming');
// Stage 2 raises the cap.
run.stageTime=S.stage2+1;let peak2=0;tick(K.gap*3,()=>{peak2=Math.max(peak2,live().length);pick();});
assert(peak2<=K.caps[1]&&peak2>K.caps[0],'Stage 2 cap: '+peak2);
// Reset clears them.
run.reset();assert(run.skitters.every(s=>!s.spawned),'reset clears the Skitters');
console.log('PASS City Liberation Skitters:',JSON.stringify({first:K.first,spawnDistance:+spawnDistance.toFixed(1),hits:hits.length,stage1Peak:peak,stage2Peak:peak2}));
