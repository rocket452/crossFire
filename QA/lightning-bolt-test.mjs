// Volt's basic attack is a stream of single lightning bolts: instant, never rooting him, in every movement state.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from '../dist/vendor/three.module.js';
import {LightningBoltFX,BOLT_FX} from '../dist/lightning-bolt-fx.js';
const fx=new LightningBoltFX(new THREE.Scene());
const from=new THREE.Vector3(0,2,0),end=new THREE.Vector3(0,3,-60);
fx.fire(from,end,true);assert(fx.bolts.filter(b=>b.age!==Infinity).length>=1,'the main bolt plus any side arcs');
const p=fx.bolts[0].points;assert(p[0].distanceTo(from)<1e-6&&p[p.length-1].distanceTo(end)<1e-6,'bolt runs hand to impact');
assert(p.slice(1,-1).some((q,i)=>Math.abs(q.x)>.01||Math.abs(q.y-(2+(i+1)/BOLT_FX.segments))>.01),'jagged, not a straight beam');
for(let i=0;i<20;i++)fx.fire(from,end,false);for(let i=0;i<30;i++)fx.update(1/60);
assert(fx.bolts.every(b=>b.age===Infinity)&&fx.flashes.every(f=>!f.mesh.visible)&&fx.sparks.every(k=>k.age===Infinity),'bolts, flashes and sparks are brief and clean up');
const src=fs.readFileSync(new URL('../dist/speedster.js',import.meta.url),'utf8');
const BOLT=/export const BOLT=\{interval:([\d.]+),damageSeconds:([\d.]+)/.exec(src);assert(BOLT);
const interval=+BOLT[1],seconds=+BOLT[2];assert(interval<=.12&&interval>=.06,'rapid fire: '+interval);assert(seconds/interval<=1,'no more damage per second than the old beam');
assert(/const fireFromDash=plant&&/.test(src)&&/const plant=this\.active&&this\.shootMoving===false/.test(src),'a bolt only cuts a dash short when the debug option is off');
assert(/const beamCoast=this\.thunder\.striking\|\|plant;/.test(src),'bolts only plant Volt in mid-air when the debug option is off');
assert(/\(plant\|\|weldHeld&&this\.motion\.mode!=='air'\)/.test(src),'primary fire is only in the movement lock when the debug option is off');
const store=fs.readFileSync(new URL('../dist/loadout-store.js',import.meta.url),'utf8');assert(/shootWhileMoving:true/.test(store),'debug option defaults to shooting while moving');
for(const f of ['loadout-ui.js','evacuation-briefing.js'])assert(/data-debug="shootWhileMoving"/.test(fs.readFileSync(new URL('../dist/'+f,import.meta.url),'utf8')),f+' has the checkbox');
assert(/const charge=this\.active\?\{phase:'idle',damageSeconds:0\}:/.test(src),'the player no longer runs the continuous beam');
assert(/this\.fireBolt\(from,result\)/.test(src)&&/sfx\.play\('voltBolt'/.test(src));
console.log('lightning-bolt ok');
{
 const {boltRangeFactor,BOLT_RANGE}=await import('../dist/volt-bolt-range.js');
 const near=boltRangeFactor(8),edge=boltRangeFactor(BOLT_RANGE.near),mid=boltRangeFactor(32),far=boltRangeFactor(BOLT_RANGE.far),beyond=boltRangeFactor(200);
 assert.deepEqual([near.cost,near.damage],[1,1],'close shots pay the normal cost for full damage');
 assert.deepEqual([edge.cost,edge.damage],[1,1],'the surcharge starts after the near range');
 assert(mid.cost>1&&mid.cost<far.cost&&mid.damage<1&&mid.damage>far.damage,'cost rises and damage falls with distance');
 assert(Math.abs(far.cost-2.5)<1e-9&&Math.abs(far.damage-.6)<1e-9,'maximum range: 2.5x charge for 60% damage');
 assert.deepEqual(beyond,far,'clamped past the limit');
 assert(far.damage/far.cost<.3,'a long shot is about four times less efficient per charge');
 assert(/boltRangeFactor\(from\.distanceTo\(target\)[,)]/.test(src)&&/this\.boltAimed/.test(src),'the player bolt applies the distance surcharge only when aimed at something');
 assert(/damageTime\*range\.damage/.test(src)&&/drainBeam\(BOLT\.interval\*RUNNER_BEAM\.drainPerSecond\*\(range\.cost-1\)\)/.test(src),'extra charge and reduced damage are applied');
 console.log('bolt range surcharge ok');
}
