import assert from 'node:assert/strict';
import fs from 'node:fs';
import {Sfx,SFX_FILES,SFX_DEFAULTS} from '../dist/sfx.js';

// 1. Registry and mix.
assert.deepEqual(SFX_FILES.luxCannonCharge,['solar_cannon_charge.wav'],'the Solar Cannon charge clip is registered');
assert.equal(SFX_DEFAULTS.luxCannonCharge.volume,.7,'mix level');
assert.equal(SFX_DEFAULTS.luxCannonCharge.range,320,'carries 320 m');
assert.equal(SFX_DEFAULTS.luxCannonCharge.gap,0,'the loop may refresh every frame');
assert.equal(new Sfx().file('luxCannonCharge',0),'./audio/sfx/solar_cannon_charge.wav','the player resolves the private runtime file');

// 2. The runtime asset is the supplied 7.74 s stereo swell (a 4.5 s charge plays its first part).
const bytes=fs.readFileSync('dist/audio/sfx/solar_cannon_charge.wav');
assert.equal(bytes.toString('ascii',0,4),'RIFF');
assert.equal(bytes.toString('ascii',8,12),'WAVE');
assert.equal(bytes.readUInt16LE(20),1,'16-bit PCM');
assert.equal(bytes.readUInt32LE(24),48000);
const seconds=bytes.length/(2*bytes.readUInt16LE(22))/48000; // approximate: header chunks are tiny next to the audio
assert(Math.abs(seconds-7.74)<.02,`the supplied clip is 7.74 s (${seconds.toFixed(2)} s)`);

// 3. The loop runs only while charging, placed at the muzzle, and swells with the charge.
const source=fs.readFileSync('dist/loadout-lux.js','utf8');
assert(/import \{sfx\} from '\.\/sfx\.js\?v=/.test(source),'the loadout imports the shared sfx player');
const loopAt=source.indexOf("sfx.loop('lux-cannon-charge','luxCannonCharge',{at:this.muzzle(),volume:.3+.7*p});");
assert(loopAt>0,'the cannon refreshes its charge loop every frame');
const chargeAt=source.indexOf('this.t+=dt;const p=Math.min(1,this.t/C.charge);');
assert(chargeAt>0&&loopAt>chargeAt,'the loop starts after the charge time advances');
assert(source.indexOf("if(!held){if(this.t>=C.minHold&&aim)this.fire(aim,this.factor());else this.cancel();return null;}")<chargeAt,'a release returns before refreshing the loop, so it fades out');

// 4. One shared sfx.js cache tag.
const tags=new Set();
for(const file of fs.readdirSync('dist')){
 if(!file.endsWith('.js')&&!file.endsWith('.html'))continue;
 for(const match of fs.readFileSync('dist/'+file,'utf8').matchAll(/sfx\.js\?v=([\w.-]+)/g))tags.add(match[1]);
}
assert.equal(tags.size,1,`one sfx cache tag across the build (found ${[...tags].join(', ')})`);
console.log('PASS Luxmancer Solar Cannon charge sound: private swell loops at the muzzle, grows with the charge and fades on release');
