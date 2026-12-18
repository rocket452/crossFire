import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from '../dist/vendor/three.module.js';
import {DIFFICULTIES} from '../dist/mission-difficulty.js';
import {Bastion} from '../dist/bastion.js';
import {UnitDamage} from '../dist/combat-collision.js';
import {LavaSpawn} from '../dist/mission3-volcano.js';
import {VOLT_STORM} from '../dist/runner-storm.js';
// Bastion plasma-rain blast radius scales up on Hard and Zero Hour only.
const aoe=Object.fromEntries(DIFFICULTIES.map(d=>[d.id,d.aoe]));
assert.deepEqual(aoe,{easy:1,normal:1,hard:1.3,'zero-hour':1.6});
const config=JSON.parse(fs.readFileSync(new URL('../dist/bastion-config.json',import.meta.url)));config.barrage.attackSequence=['skyfall'];
const b=new Bastion(new THREE.Scene(),new UnitDamage(),config);b.player={position:new THREE.Vector3(0,.08,20),motion:{mode:'ground',normal:{x:0,y:1,z:0},velocity:{x:0,y:0,z:0}},phased:false};
const base=config.rain.blastRadius;b.aoeScale=()=>1.6;b.state.enter('windup');b.state.enter('barrage');b.rain.begin();assert.equal(b.rain.config.blastRadius,base*1.6);
b.aoeScale=()=>1;b.rain.begin();assert.equal(b.rain.config.blastRadius,base,'scaling is applied from the base radius, never compounding');
// Sky Strike column reaches far above the city so it spans the sky.
assert(VOLT_STORM.strikeHeight>=500);
// Magma spawn: rolling balls shed fire, and a stun holds a steady pose without walking or throwing.
const scene=new THREE.Scene(),spawn=new LavaSpawn(scene,new UnitDamage(),{id:'s',position:{x:0,y:0,z:0},getTargets:()=>[],hurtHeroes:()=>{}});
spawn.throwFireball({x:20,z:0});for(let i=0;i<20;i++)spawn.update(1/60,i/60,{x:20,y:0,z:0});
assert(spawn.trailFX.sparks.some(s=>s.life>0),'a rolling magma ball leaves a small fire trail');
spawn.stun(1.5);const x=spawn.root.position.x,clock=spawn.throwClock;
for(let i=0;i<30;i++){spawn.recordHit();spawn.update(1/60,1+i/60,{x:20,y:0,z:0});}
assert.equal(spawn.root.position.x,x,'stunned spawn does not walk');assert.equal(spawn.throwClock,clock,'stunned spawn does not throw');assert(spawn.root.scale.x<1.5*1.02,'repeated stun hits do not pulse its size');
for(let i=0;i<120;i++)spawn.update(1/60,2+i/60,{x:20,y:0,z:0});assert(spawn.stunRemaining<=0);
console.log('PASS Bastion rain radius by difficulty, full-height Sky Strike column, magma ball fire trails, steady lava spawn stun');
