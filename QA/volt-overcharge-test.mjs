// Volt's overcharge effect (dist/volt-overcharge.js) and the doubled Thunder Punch reach, without a browser.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from '../dist/vendor/three.module.js';
import {VoltOvercharge,VOLT_OVERCHARGE} from '../dist/volt-overcharge.js';
import {THUNDER_PUNCH,thunderPower} from '../dist/thunder-punch.js';

// Thunder Punch reach doubled: 7.6 m at the minimum, 12 m at a full discharge.
assert.equal(thunderPower(25).range,7.6);assert.equal(thunderPower(100).range,12);assert.equal(THUNDER_PUNCH.maxRange,2*6);

const arcs=[],fx={addArc:(a,b,time,life,width,amp)=>arcs.push({a,b,life,width,amp})};
const scene=new THREE.Scene(),o=new VoltOvercharge(scene,fx),position=new THREE.Vector3(3,0,4),up=new THREE.Vector3(0,1,0);
const run=(energy,seconds,extra={})=>{for(let t=0;t<seconds;t+=1/60)o.update(1/60,t,{position,normal:up,energy,...extra});return o.diagnostics();};

// Below 75%: nothing at all.
let d=run(.74,1);assert.deepEqual([d.s,d.level,d.liveSparks,d.arcs,d.lightBoost],[0,0,0,0,0]);assert(!d.aura);
// Just above 75%: a faint aura and occasional arcs; near full: much more of everything.
arcs.length=0;d=run(.8,2);const lowArcs=arcs.length,lowLevel=d.level;assert(d.level>0&&d.s>.15&&d.s<.25&&lowArcs>0,'starts above 75%');
o.reset();arcs.length=0;d=run(.98,2);const highArcs=arcs.length;
assert(d.level>lowLevel*1.5,'aura grows with charge');assert(highArcs>lowArcs*2,'arc rate grows with charge');
assert(d.liveSparks>0&&d.liveSparks<=VOLT_OVERCHARGE.sparks.pool,'sparks within their pool');
assert(d.groundArcs>0,'bolts lash the ground while standing');assert(d.lightBoost>0);
assert(arcs.every(a=>a.width<=VOLT_OVERCHARGE.full.bolt.width),'arc widths bounded');
// Airborne: no ground arcs.
o.reset();d=run(.98,2,{grounded:false});assert.equal(d.groundArcs,0);
// Hidden hero: nothing.
o.reset();d=run(1,1,{visible:false});assert.deepEqual([d.level,d.fullStrikes],[0,0]);

// Full charge: one sky strike and shock ring each time the tank fills.
o.reset();run(.9,.5);arcs.length=0;d=run(1,.1);assert.equal(d.fullStrikes,1);assert(d.ring,'shock ring');
assert(arcs.some(a=>a.a.y>position.y+20),'a bolt comes down from the sky');
d=run(1,2);assert.equal(d.fullStrikes,1,'only once while full');assert(!d.ring,'ring finishes');
run(.6,.5);run(1,.1);assert.equal(o.diagnostics().fullStrikes,2,'again after the next fill');

// Spending the charge fades everything out.
d=run(.2,1.5);assert.deepEqual([d.level,d.liveSparks,d.ring,d.lightBoost],[0,0,false,0]);

// With bones, arcs run between his real limbs.
const nodes={};for(const [n,y] of [['B_Head',1.8],['B_L_Hand',1],['B_R_Hand',1],['B_L_Foot',.1],['B_R_Foot',.1],['B_Pelvis',1]]){nodes[n]=new THREE.Object3D();nodes[n].position.set(3,y,4);nodes[n].updateMatrixWorld();}
const character={nodes,world:n=>nodes[n].getWorldPosition(new THREE.Vector3())};
o.reset();arcs.length=0;run(.95,1,{character,grounded:false});assert(arcs.length>0&&arcs.every(a=>[.1,1,1.8].some(y=>Math.abs(a.a.y-y)<1e-6)),'arcs start on bones');

// The hero wires it in and the charge meter flags overcharge.
const src=fs.readFileSync('dist/speedster.js','utf8');
for(const hook of ['new VoltOvercharge(scene,this.fx)','this.overcharge.update(','this.overcharge?.reset()','is-overcharged','is-full'])assert(src.includes(hook),hook);
assert(fs.readFileSync('dist/battle.css','utf8').includes('#runner-energy-meter.is-overcharged'));
console.log('PASS Volt overcharge: nothing below 75%, aura/arcs/sparks/ground bolts scale to full, one sky strike and ring per fill, fades on spend; Thunder Punch reach 7.6-12 m');
