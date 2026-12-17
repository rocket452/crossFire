// Volt Rush loadout updates:
// 1. Lightning Bolts defaults to Magazine; Focused Conduction is removed.
// 2. Shock removes Conductive Shock and adds Mobile Shock (no stun, 50% movement while firing).
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from '../dist/vendor/three.module.js';
import {ABILITIES,DEFAULT_LOADOUTS} from '../dist/loadout-catalog.js';
import {LoadoutStore,LOADOUT_STORAGE_KEY} from '../dist/loadout-store.js';
import {LoadoutSession,LoadoutCombat} from '../dist/loadout-run.js';
import {installVolt} from '../dist/loadout-volt.js';
import {RunnerMotion,RUNNER_CONTROL} from '../dist/runner-motion.js';
import {stepAttackMovement} from '../dist/runner-attack-stop.js';

const bolts=ABILITIES.find(a=>a.id==='lightning-beam');
assert.deepEqual(bolts.variants.map(v=>v.id),['magazine','chain-conduction','crescendo','storm-surge'],'Magazine is default and Focused Conduction is removed');
assert(!bolts.variants.some(v=>v.id==='focused-conduction'));

const shock=ABILITIES.find(a=>a.id==='welding-beam');
assert.deepEqual(shock.variants.map(v=>v.id),['arc-welder','siphon','mobile-weld'],'Conductive Shock is removed and Mobile Shock is added');
const mobile=shock.variants.find(v=>v.id==='mobile-weld');
assert.equal(mobile.params.stun,false,'Mobile Shock removes stun');
assert.equal(mobile.params.moveScale,0.5,'Mobile Shock allows 50% movement while firing');

// Legacy saves referencing removed variants repair to the new defaults.
const mem=new Map(),storage={getItem:k=>mem.get(k)??null,setItem:(k,v)=>mem.set(k,String(v)),removeItem:k=>mem.delete(k)};
storage.setItem(LOADOUT_STORAGE_KEY,JSON.stringify({version:2,heroes:{volt:{loadout:{basics:['lightning-beam','welding-beam'],ultimate:'sky-strike',variants:{'lightning-beam':'focused-conduction','welding-beam':'conductive-weld'},passives:[]},bought:{variants:['welding-beam:conductive-weld'],passives:[]},mastery:{},stats:{}}}}));
const repaired=new LoadoutStore(storage);
assert.equal(repaired.loadout('volt').variants['lightning-beam'],'magazine','removed focused-conduction repairs to magazine');
assert.equal(repaired.loadout('volt').variants['welding-beam'],'arc-welder','removed conductive-weld repairs to arc-welder');
assert(!repaired.bought('volt').variants.includes('welding-beam:conductive-weld'),'removed conductive-weld purchase discarded');

// installVolt has no leftover conductive-weld discharge stat or handler.
const session=new LoadoutSession('volt',{...DEFAULT_LOADOUTS.volt,variants:{'lightning-beam':'magazine','welding-beam':'mobile-weld'}});
assert.equal(session.param('welding-beam','stun',true),false);
assert.equal(session.param('welding-beam','moveScale',0),0.5);
const fakeHero={energy:{amount:100,spent:0},motion:{boostSpeed:46,speed:14,velocity:{x:0,y:0,z:0}},storm:{orb:null},welder:{active:false},root:{position:new THREE.Vector3()}};
const combat=new LoadoutCombat({hero:fakeHero,build:{},options:{}},session);
const handler=installVolt(combat,fakeHero);
assert(!('discharges' in handler.diagnostics().stats),'conductive discharge stats removed');

// battle.js gates weldStun on param('welding-beam','stun',true)!==false
const battleSrc=fs.readFileSync(new URL('../dist/battle.js',import.meta.url),'utf8');
assert(/allowStun=kind!=='welding'\|\|runner\?\.liberation\?\.loadout\?\.param\('welding-beam','stun',true\)!==false/.test(battleSrc),'weldingBeamHit checks stun param');
assert(/stunned=allowStun&&weldStun\(/.test(battleSrc),'weldStun is skipped when stun is disabled');

// speedster.js reads welding-beam moveScale, unlocks movement when > 0, and scales run/boost/wall speeds by 0.5
const speedsterSrc=fs.readFileSync(new URL('../dist/speedster.js',import.meta.url),'utf8');
assert(/weldMoveScale=this\.active&&weldHeld\?Math\.max\(0,this\.liberation\?\.loadout\?\.param\('welding-beam','moveScale',0\)\|\|0\):0/.test(speedsterSrc),'speedster reads welding-beam moveScale');
assert(/&&!weldCanMove/.test(speedsterSrc),'mobile Shock does not lock movement');
assert(/weldSlow=this\.active&&weldHeld&&weldCanMove[\s\S]*?\?weldMoveScale:1/.test(speedsterSrc),'mobile Shock scales speed while firing');
assert(/this\.motion\.wallScale=weldSlow/.test(speedsterSrc),'mobile Shock sets wallScale for wall movement');

// RunnerMotion + stepAttackMovement honor 50% scale on ground, air, and walls while normal Shock locks ground movement.
{
 const baseRun=14,baseBoost=46;
 const groundNormal=new RunnerMotion({runSpeed:baseRun,boostSpeed:baseBoost});
 groundNormal.reset({x:0,y:.08,z:0});groundNormal.yaw=0;
 const groundMobile=new RunnerMotion({runSpeed:baseRun*.5,boostSpeed:baseBoost*.5});
 groundMobile.reset({x:0,y:.08,z:0});groundMobile.yaw=0;
 const groundLocked=new RunnerMotion({runSpeed:baseRun,boostSpeed:baseBoost});
 groundLocked.reset({x:0,y:.08,z:0});groundLocked.yaw=0;
 for(let i=0;i<30;i++){
  stepAttackMovement(groundNormal,{forward:1,strafe:0,player:true},1/60,[],false);
  stepAttackMovement(groundMobile,{forward:1,strafe:0,player:true},1/60,[],false);
  stepAttackMovement(groundLocked,{forward:1,strafe:0,player:true},1/60,[],true);
 }
 assert(Math.abs(groundMobile.position.z-groundNormal.position.z*.5)<1e-6,'mobile Shock moves at 50% speed on ground');
 assert.equal(groundLocked.position.z,0,'standard Shock locks ground movement');

 const airNormal=new RunnerMotion({runSpeed:baseRun,boostSpeed:baseBoost});
 airNormal.reset({x:0,y:20,z:0});airNormal.mode='air';airNormal.yaw=0;
 const airMobile=new RunnerMotion({runSpeed:baseRun*.5,boostSpeed:baseBoost*.5});
 airMobile.reset({x:0,y:20,z:0});airMobile.mode='air';airMobile.yaw=0;
 for(let i=0;i<30;i++){
  stepAttackMovement(airNormal,{forward:1,strafe:0,player:true},1/60,[],false);
  stepAttackMovement(airMobile,{forward:1,strafe:0,player:true},1/60,[],false);
 }
 assert(Math.abs(airMobile.position.z-airNormal.position.z*.5)<1e-6,'mobile Shock moves at 50% speed in air');

 const wall={id:'w',state:'intact',type:'panel',x:0,y:10,z:2,size:[10,20,1],building:'b'};
 const wallNormal=new RunnerMotion({runSpeed:baseRun,boostSpeed:baseBoost});
 wallNormal.reset({x:0,y:5,z:1.44});wallNormal.mode='wall';wallNormal.normal={x:0,y:0,z:-1};wallNormal.support=wall;wallNormal.yaw=0;
 const wallMobile=new RunnerMotion({runSpeed:baseRun*.5,boostSpeed:baseBoost*.5});
 wallMobile.reset({x:0,y:5,z:1.44});wallMobile.mode='wall';wallMobile.normal={x:0,y:0,z:-1};wallMobile.support=wall;wallMobile.yaw=0;wallMobile.wallScale=.5;
 const wallLocked=new RunnerMotion({runSpeed:baseRun,boostSpeed:baseBoost});
 wallLocked.reset({x:0,y:5,z:1.44});wallLocked.mode='wall';wallLocked.normal={x:0,y:0,z:-1};wallLocked.support=wall;wallLocked.yaw=0;
 for(let i=0;i<15;i++){
  stepAttackMovement(wallNormal,{forward:1,strafe:0,player:true},1/60,[wall],false);
  stepAttackMovement(wallMobile,{forward:1,strafe:0,player:true},1/60,[wall],false);
  stepAttackMovement(wallLocked,{forward:1,strafe:0,player:true},1/60,[wall],true);
 }
 const climbNormal=wallNormal.position.y-5,climbMobile=wallMobile.position.y-5;
 assert(climbNormal>1&&Math.abs(climbMobile-climbNormal*.5)<1e-6,`mobile Shock climbs walls at 50% speed (${climbMobile} vs ${climbNormal*.5})`);
 assert.equal(wallLocked.mode,'air','locked wall Shock detaches rather than climbing');
}

console.log('PASS mobile-shock & volt loadout catalog updates');
