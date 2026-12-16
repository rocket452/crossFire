import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from '../dist/vendor/three.module.js';
import {Bastion} from '../dist/bastion.js';
import {UnitDamage} from '../dist/combat-collision.js';

const config=JSON.parse(fs.readFileSync(new URL('../dist/bastion-config.json',import.meta.url)));
assert.equal(config.pulse.enabled,false,'the close-range pulse is disabled in production');

const events=[];
const boss=new Bastion(new THREE.Scene(),new UnitDamage(),config,{onEvent:event=>events.push(event)});
const player={position:new THREE.Vector3(0,.08,12),motion:{mode:'ground',normal:new THREE.Vector3(0,1,0)},phased:false};
let sawBarrage=false,sawPulse=false;
for(let i=0;i<1200;i++){
 boss.updateWorld(1/120,i/120,player);
 sawBarrage||=boss.state.phase==='barrage';
 sawPulse||=boss.state.phase==='pulse';
}
assert(sawBarrage,'Bastion retains its ranged attack cycle');
assert(!sawPulse,'disabled pulse phase is skipped');
assert.equal(boss.waves.length,0);
assert.equal(boss.reactivePulses,0);
assert.equal(boss.addWave('disabled-test'),false);
assert(!boss.pulseCharging);
assert(!events.some(event=>event.includes('PULSE CHARGING')));

for(const height of [.78,1.63,2.33]){
 const from=new THREE.Vector3(0,height,30),to=new THREE.Vector3(0,height,-30);
 assert.equal(boss.trace(from,to,.35,{sectionsOnly:true}),null,'player clearance at height '+height);
}
assert(boss.trace(new THREE.Vector3(-20,1.63,0),new THREE.Vector3(20,1.63,0),.35,{sectionsOnly:true}),
 'leg collision remains solid while the passage is open');
console.log('PASS Bastion pulse disabled and ground-level passage clear between solid legs.');
