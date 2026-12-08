import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as T from '../dist/vendor/three.module.js';
import {RunnerStorm,VOLT_STORM} from '../dist/runner-storm.js';
import {Sfx,SFX_FILES,SFX_DEFAULTS} from '../dist/sfx.js';

// 1. Registry and mix.
assert.deepEqual(SFX_FILES.voltOrb,['volt_orb_01.wav'],'the ball-lightning clip is registered');
assert.equal(SFX_DEFAULTS.voltOrb.volume,.7,'mix level');
assert.equal(SFX_DEFAULTS.voltOrb.range,280,'carries 280 m');
assert.equal(SFX_DEFAULTS.voltOrb.gap,.5,'one cast can never stack on another');
assert.equal(new Sfx().file('voltOrb',0),'./audio/sfx/volt_orb_01.wav','the player resolves the private runtime file');

// 2. The runtime asset drops the source's 2.9 s of leading silence and keeps the 5 s tail.
const bytes=fs.readFileSync('dist/audio/sfx/volt_orb_01.wav');
assert.equal(bytes.toString('ascii',0,4),'RIFF');
assert.equal(bytes.toString('ascii',8,12),'WAVE');
assert.equal(bytes.readUInt16LE(22),1,'mono keeps the 5 s clip small');
assert.equal(bytes.readUInt32LE(24),32000,'32 kHz is plenty for a low electric roar');
const seconds=bytes.readUInt32LE(40)/(32000*2);
assert(seconds>4.8&&seconds<5.4,`trimmed to the audible part (${seconds.toFixed(2)} s), not the 8.04 s source`);
const firstSample=bytes.readInt16LE(44);
assert(Math.abs(firstSample)>0,'the clip starts on sound, not silence');

// 3. Launch reports where the orb appeared so the sound is placed in the world.
const events=[];let energy=100;
const wallet={get amount(){return energy;},set amount(v){energy=v;},spend(v){if(energy<v)return false;energy-=v;return true;}};
const storm=new RunnerStorm({getUnits:()=>[],getSections:()=>[],onEvent:(kind,point)=>events.push({kind,point}),groundHeight:()=>0});
const from=new T.Vector3(0,2,0),dir=new T.Vector3(0,0,1);
assert(storm.beginCast(from,dir,wallet),'the orb starts its one-second cast');
events.length=0;
storm.update(VOLT_STORM.orbCastSeconds+1/60);
assert.deepEqual(events.map(e=>e.kind),['launch'],'the release fires one launch event');
assert(events[0].point,'the launch event carries the orb position');
assert(events[0].point instanceof T.Vector3);

// 4. Blocked launches and catches never report a launch.
events.length=0;
const blocked=new RunnerStorm({getUnits:()=>[],getSections:()=>[],onEvent:(kind,point)=>events.push({kind,point}),groundHeight:()=>0});
blocked.clear=()=>false;
blocked.beginCast(from,dir,{amount:100,spend(){return true;}});
events.length=0;
blocked.update(VOLT_STORM.orbCastSeconds+1/60);
assert.deepEqual(events.map(e=>e.kind),['blocked'],'a blocked orb refunds and plays no orb sound');
console.log('PASS Volt Rush orb sound: registered private clip with leading silence trimmed, launch reports the orb position, blocked casts stay silent');
