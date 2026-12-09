import assert from 'node:assert/strict';
import fs from 'node:fs';
import {Sfx,SFX_FILES,SFX_DEFAULTS} from '../dist/sfx.js';

// 1. Registry and mix.
assert.deepEqual(SFX_FILES.luxCannonImpact,['luxmancer_solar_cannon_impact.wav'],'the Solar Cannon detonation clip is registered');
assert.equal(SFX_DEFAULTS.luxCannonImpact.volume,.9,'mix level');
assert.equal(SFX_DEFAULTS.luxCannonImpact.range,400,'carries 400 m');
assert(SFX_DEFAULTS.luxCannonImpact.gap>=.15,'a cooldown keeps repeated impacts from stacking');
assert.equal(new Sfx().file('luxCannonImpact',0),'./audio/sfx/luxmancer_solar_cannon_impact.wav','the player resolves the private runtime file');

// 2. The runtime asset keeps the whole supplied impact and trims only the dead tail.
const bytes=fs.readFileSync('dist/audio/sfx/luxmancer_solar_cannon_impact.wav');
assert.equal(bytes.toString('ascii',0,4),'RIFF');
assert.equal(bytes.toString('ascii',8,12),'WAVE');
assert.equal(bytes.readUInt16LE(20),1,'16-bit PCM');
assert.equal(bytes.readUInt16LE(22),1,'mono keeps the long blast compact');
assert.equal(bytes.readUInt32LE(24),32000,'32 kHz is plenty for a low solar blast');
const frames=bytes.readUInt32LE(40)/2,seconds=frames/32000;
assert(Math.abs(seconds-6.8)<.02,`trimmed only the 1.2 s dead tail (${seconds.toFixed(2)} s of the 8 s source)`);
let peak=0;
for(let i=44;i<bytes.length;i+=2)peak=Math.max(peak,Math.abs(bytes.readInt16LE(i)));
assert(peak/32767>.9,`the impact keeps its full weight (peak ${(peak/32767).toFixed(2)})`);
assert(Math.abs(bytes.readInt16LE(44))<peak*.2,'a very short fade-in avoids a click without softening the hit');

// 3. The blast fires once at the detonation point in loadout-lux.js.
const source=fs.readFileSync('dist/loadout-lux.js','utf8');
assert(source.includes("sfx.play('luxCannonImpact',{at:point,volume:1,priority:true});"),'the impact plays the supplied clip at the blast point');
const callAt=source.indexOf("sfx.play('luxCannonImpact'");
assert(source.indexOf("impact(point,hit,ctx,factor=1){")<callAt,'the blast starts inside impact()');
assert(callAt<source.indexOf('cfx.detonate(point,C.radius,hero.player?.camera);'),'the blast sound starts with the detonation visuals');

// 4. One shared sfx.js cache tag.
const tags=new Set();
for(const file of fs.readdirSync('dist')){
 if(!file.endsWith('.js')&&!file.endsWith('.html'))continue;
 for(const match of fs.readFileSync('dist/'+file,'utf8').matchAll(/sfx\.js\?v=([\w.-]+)/g))tags.add(match[1]);
}
assert.equal(tags.size,1,`one sfx cache tag across the build (found ${[...tags].join(', ')})`);
console.log('PASS Luxmancer Solar Cannon impact sound: private divine blast plays once at the detonation point');
