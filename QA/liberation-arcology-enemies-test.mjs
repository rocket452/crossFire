// (setup shared with city-liberation-stages-test), District 1 (0-10 min).
// Stage 1, Build your foundation: small introduction packs, the first elite, the first power-up (held until the
// elite falls), then an enemy surge. Stage 2, Build your identity: the Astra Ronin mini-boss (scaled for 120 HP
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
import {LiberationArcology,ARCOLOGY} from '../dist/liberation-arcology.js';

let seed=0x1badf00d;
Math.random=()=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/2**32;};
registerHooks({resolve(name,ctx,next){return name==='three'?{url:new URL('../dist/vendor/three.module.js',import.meta.url).href,shortCircuit:true}:next(name,ctx);}});
const asset=new URL('../dist/city-assets/licensed-robots/breaker-spider.glb',import.meta.url);
if(!fs.existsSync(asset)){console.log('SKIP City Liberation stages (private Bruiser runtime asset missing)');process.exit(0);}
const {GLTFLoader}=await import('../dist/vendor/GLTFLoader.js');
const bytes=fs.readFileSync(asset);
const spiderModel=await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'');
const scene=new THREE.Scene(),physics=new DestructionWorld(),hero={root:new THREE.Group(),motion:new NinjaMotion()};
hero.root.position.set(0,.08,96);
const heroUnit={id:'kage',kind:'hero',alive:true,entity:hero,shapes:[{center:hero.root.position.clone().add(new THREE.Vector3(0,1,0)),half:{x:.6,y:1,z:.6}}]};
const layout=JSON.parse(fs.readFileSync(new URL('../dist/city-assets/city-layout.json',import.meta.url)));
const buildings=mission1CityBuildings(layout.buildings);
for(const wall of buildings)physics.addChunk({type:'wall',building:wall.id,floor:0,x:wall.x,z:wall.z,y:wall.floors*1.5,size:[10,wall.floors*3,10]});
const arcology=new LiberationArcology(scene,physics);
const clear=(a,b,radius=0)=>!traceImpact(a,b,{sections:physics.chunks,ground:false,radius});
const walker=new SiegeWalker(scene,gltfModel,spec,{weaponHealthMultiplier:10,onEffect(){},onDebris:s=>physics.addWreck(s),onRemoveDebris:b=>physics.removeWreck(b)});
let run;const banners=[],heroHits=[],strikes=[];
const damage=new UnitDamage((u,p)=>{if(u===walker.combatUnit)walker.destroy();else run.disable(u,p);});
damage.add('siege-walker','robot',walker,walker.weapons.maxHealth);
const ui={reset(){},sync(r){if(r.upgradePending)r.build.draft();},announce(title,subtitle){banners.push(title);}};
run=new CityLiberation(scene,damage,{
 walker,ui,buildings:[...buildings,ARCOLOGY.footprint],visible:clear,openStreet:p=>clear({...p,y:.3},{...p,y:24},3),getTargets:()=>[heroUnit],
 onEvent(){},ring(){},arc(){},startArsenal(){},finalBossDefeated:()=>false,onRoninBuildingStrike:spec=>strikes.push(spec),
 bruiser:{spiderModel,visible:clear,isPathClear:(a,b)=>clear({...a,y:a.y+1.3},{...b,y:b.y+1.3},1.9),trace:()=>null,onHeroHit:(u,p,power)=>heroHits.push({power,from:run.ronin.spawned&&!run.roninDown?'ronin':'basic'})},
 drone:{physics,visible:clear,trace:()=>null,roof:()=>null,redirect:()=>null,audio:()=>null,
  particle(){},burst(){},onWreck(){},onRemoveSmoke(){},cameraImpact(){},onRoundHit(){}}
});
run.start('ninja',hero);

// ---- Zenith Arcology with live enemies: a surge against a hero standing on the plaza deck.
run.chooseMiniBoss=()=>'ronin';run.build.levelHold=false;
const deck=new THREE.Vector3(-19.5,18.08,-6);hero.root.position.copy(deck);heroUnit.shapes[0].center.copy(deck).add(new THREE.Vector3(0,1,0));
run.setBeat('surge');run.surgeLeft=12;run.nextPack=0;
let t=0;const pick=()=>{while(run.upgradePending){run.build.draft();run.build.choose(run.build.cards[0].id);}};
const solids=arcology.layout.solids,inside=(p,pad=0)=>solids.some(s=>Math.abs(p.x-s.x)<s.sx/2-pad&&Math.abs(p.y-s.y)<s.sy/2-pad&&Math.abs(p.z-s.z)<s.sz/2-pad);
let groundInside=0,droneInside=0,closest=Infinity,maxAlive=0;
for(let i=0;i<30*45;i++){run.update(1/30,t+=1/30);physics.step(1/30);run.syncWrecks();pick();
 for(const a of run.members)if(a.spawned&&!a.dead){const p=a.root.position;if(inside({x:p.x,y:p.y+1.5,z:p.z},.3))groundInside++;closest=Math.min(closest,Math.hypot(p.x-deck.x,p.z-deck.z));}
 for(const d of run.flightDrones)if(d.spawned&&d.mode!=='wreck'&&inside(d.root.position,.6))droneInside++;
 maxAlive=Math.max(maxAlive,run.actors.filter(a=>a.combatUnit?.alive).length);}
const shots=run.members.reduce((n,a)=>n+(a.shots||0),0)+run.flightDrones.reduce((n,d)=>n+(d.gun?.shots||d.shots||0),0);
assert.equal(groundInside,0,'no Bruiser walks into the arcology');assert.equal(droneInside,0,'no drone flies into the arcology');
assert(maxAlive>=8,'surge arrived: '+maxAlive);assert(closest<40,'ground units close on the hero under the deck: '+closest.toFixed(1)+' m');
assert(shots>0,'enemies engage a hero on the deck');
assert(arcology.sections.every(c=>c.state==='intact'&&c.hp===c.maxHp),'arcology untouched by the fight');
console.log('PASS arcology with live enemies:',JSON.stringify({maxAlive,closest:+closest.toFixed(1),shots,heroHits:heroHits.length}));
