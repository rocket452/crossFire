// Nova Impact variant of Sunburst: tighter spread, 75% fire rate, 130% pellet damage, 12-hit 160 nova,
// and consumes energy twice as fast per second as standard Sunburst.
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
import * as T from '../dist/vendor/three.module.js';
import {ABILITIES,DEFAULT_LOADOUTS} from '../dist/loadout-catalog.js';
import {LoadoutBuild,LoadoutSession,LoadoutCombat} from '../dist/loadout-run.js';
import {installLux} from '../dist/loadout-lux.js';
import {SOLAR_CONFIG} from '../dist/lux-solar.js';
import {Luxmancer,LuxPlayer} from '../dist/luxmancer.js';

registerHooks({resolve(name,context,next){
 return name==='three'?{url:new URL('../dist/vendor/three.module.js',import.meta.url).href,shortCircuit:true}:next(name,context);
}});

const sunburst=ABILITIES.find(a=>a.id==='sunburst');
const nova=sunburst.variants.find(v=>v.id==='nova-impact');
assert.equal(nova.params.drain,2,'Nova Impact catalog specifies 2x energy drain');
assert.equal(nova.params.rate,0.75);

// Check installLux cost & cadence hooks directly
{
 const baseSession=new LoadoutSession('lux',{...DEFAULT_LOADOUTS.lux,variants:{sunburst:'sunburst'}});
 const novaSession=new LoadoutSession('lux',{...DEFAULT_LOADOUTS.lux,variants:{sunburst:'nova-impact'}});
 const fakeHero=()=>({root:{position:new T.Vector3()},scene:new T.Scene(),energy:100});

 const hBase=fakeHero();
 const cBase=new LoadoutCombat({hero:hBase,build:new LoadoutBuild('lux'),options:{}},baseSession);
 installLux(cBase,hBase);
 assert.equal(cBase.loadoutCost(SOLAR_CONFIG.attackCosts.spray,'spray'),0.5,'standard Sunburst costs 0.5 per shot');
 assert.equal(cBase.tune('sprayGap',1),1,'standard Sunburst keeps base gap');

 const hNova=fakeHero();
 const cNova=new LoadoutCombat({hero:hNova,build:new LoadoutBuild('lux'),options:{}},novaSession);
 installLux(cNova,hNova);
 const expectedPerShot=SOLAR_CONFIG.attackCosts.spray*2/0.75;
 assert(Math.abs(cNova.loadoutCost(SOLAR_CONFIG.attackCosts.spray,'spray')-expectedPerShot)<1e-9,'Nova Impact scales per-shot cost by drain/rate');
 assert(Math.abs(cNova.tune('sprayGap',1)-1/0.75)<1e-9,'Nova Impact scales spray gap by 1/rate');
}

// Check real Luxmancer + LuxPlayer continuous hold: Nova Impact empties energy twice as fast as Sunburst.
function makeHero(variantId){
 const scene=new T.Scene();
 const hero=Object.assign(Object.create(Luxmancer.prototype),{
  scene,root:new T.Group(),enabled:true,active:true,
  energy:SOLAR_CONFIG.capacity,solarMode:null,windup:0,lowEnergyTime:0,lowEnergyNeed:0,
  cool:{lance:0,spray:0,comet:0},shots:[],free:{lance:[],spray:[],comet:[]},
  locks:[],lockParts:new Map(),missileLockTargets:new Map(),marks:[],
  pendingMark:{visible:false},vestments:[],
  traceBolt:()=>null,getUnits:()=>[],onHit:()=>{},
  ragdoll:{active:false,update(){},cancel(){}},
  effects:{cast(){},burst(){},update(){},reset(){},lanceGather:{visible:false},lanceSeal:{visible:false}},
  solarEffects:{reset(){},update(){},disc:{visible:false},pillar:{visible:false}},
  judgment:{busy:false,ready:true,update(){},reset(){}},
  character:{reset(){},update(){},hand:()=>new T.Vector3(0,1.4,0),world:()=>new T.Vector3(0,1.5,0),arm(){}},
  setRadiance(){},updateVestments(){},stepShots(){}
 });
 const camera=new T.PerspectiveCamera();camera.position.set(0,1.5,-5);camera.lookAt(0,1.5,50);
 const p=Object.assign(Object.create(LuxPlayer.prototype),{
  hero,camera,keys:new Set(),taps:new Set(),hurt:{step(){},applyPose(){}},output:{},
  grounded:true,vertical:0,stick:{value:{x:0,y:0}},bounds:{minX:-200,maxX:200,minZ:-200,maxZ:200},
  terrain:()=>0,blocked:()=>null,roofBelow:()=>null,getPlatforms:()=>[],yaw:0,frame(){},available:()=>true,
  gateLoadout(){},updateSolarBlink(){},solarMovement(){return false;},face(){}
 });
 hero.player=p;
 const session=new LoadoutSession('lux',{...DEFAULT_LOADOUTS.lux,variants:{sunburst:variantId}});
 const combat=new LoadoutCombat({hero,build:new LoadoutBuild('lux'),options:{ring(){}}},session);
 installLux(combat,hero);
 hero.liberation=combat;
 return {hero,p};
}

const base=makeHero('sunburst');
const novaHero=makeHero('nova-impact');

// Compare energy consumed over 4 seconds (base spends ~47, nova spends ~94) and time to empty full tank.
base.hero.reset();novaHero.hero.reset();
base.p.keys.add('KeyQ');novaHero.p.keys.add('KeyQ');
for(let i=0;i<240;i++){
 base.hero.update(1/60);
 novaHero.hero.update(1/60);
}
const baseSpent=100-base.hero.energy;
const novaSpent=100-novaHero.hero.energy;
const ratio=novaSpent/baseSpent;
assert(Math.abs(ratio-2)<0.05,`Nova Impact consumes energy twice as fast (ratio=${ratio.toFixed(4)}, baseSpent=${baseSpent.toFixed(2)}, novaSpent=${novaSpent.toFixed(2)})`);

// Time to empty 100 energy: ~4.25 s for Nova Impact vs ~8.5 s for base Sunburst.
const timeToEmpty=variantId=>{
 const {hero,p}=makeHero(variantId);
 hero.reset();p.keys.add('KeyQ');
 let t=0;
 while(t<15&&hero.energy>=hero.liberation.loadoutCost(SOLAR_CONFIG.attackCosts.spray,'spray')){hero.update(1/60);t+=1/60;}
 return t;
};
const tBase=timeToEmpty('sunburst'),tNova=timeToEmpty('nova-impact');
assert(Math.abs(tBase/tNova-2)<0.05,`tank empties in half the time (base=${tBase.toFixed(2)}s, nova=${tNova.toFixed(2)}s)`);

console.log(`PASS Nova Impact consumes energy twice as fast (4s: ${novaSpent.toFixed(1)} vs ${baseSpent.toFixed(1)}; empty: ${tNova.toFixed(2)}s vs ${tBase.toFixed(2)}s)`);
