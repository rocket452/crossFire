import assert from 'node:assert/strict';
import fs from 'node:fs';
import {Sfx,SFX_FILES,SFX_DEFAULTS} from '../dist/sfx.js';

// 1. Registry and mix.
assert.deepEqual(SFX_FILES.voltDash,['volt_dash_01.wav'],'the dash clip is registered');
assert.equal(SFX_DEFAULTS.voltDash.volume,.7,'dash sits under the orb and the beam');
assert.equal(SFX_DEFAULTS.voltDash.range,300,'carries 300 m');
assert.equal(SFX_DEFAULTS.voltDash.gap,.35,'two quick dashes cannot stack on one another');
assert.equal(new Sfx().file('voltDash',0),'./audio/sfx/volt_dash_01.wav','the player resolves the private runtime file');

// 2. The runtime asset is the steady middle of the supplied 8 s electric-speedster clip.
const bytes=fs.readFileSync('dist/audio/sfx/volt_dash_01.wav');
assert.equal(bytes.toString('ascii',0,4),'RIFF');
assert.equal(bytes.toString('ascii',8,12),'WAVE');
assert.equal(bytes.readUInt16LE(20),1,'16-bit PCM');
assert.equal(bytes.readUInt16LE(22),1,'mono');
assert.equal(bytes.readUInt32LE(24),48000,'48 kHz');
const frames=bytes.readUInt32LE(40)/2,seconds=frames/48000;
assert(Math.abs(seconds-1.5)<.02,`trimmed to a 1.5 s dash burst (${seconds.toFixed(3)} s), not the 8 s source`);
let peak=0;
for(let i=44;i<bytes.length;i+=2)peak=Math.max(peak,Math.abs(bytes.readInt16LE(i)));
assert(peak/32767>.8,`the quiet source is normalized so the burst is audible (peak ${(peak/32767).toFixed(2)})`);
assert(Math.abs(bytes.readInt16LE(44))<peak*.2,'a short fade-in avoids a click at the start');
assert(Math.abs(bytes.readInt16LE(bytes.length-2))<peak*.1,'a short fade-out avoids a click at the end');

// 3. Player and CPU dash starts both report the sound; failed dash requests stay silent.
const speedster=fs.readFileSync('dist/speedster.js','utf8');
assert.match(speedster,/started=this\.dash\.start\(this\.motion,dashYaw\);if\(started\)sfx\.play\('voltDash',\{at:this\.root\.position,volume:1,priority:true\}\)/,'a successful player dash plays the clip at Volt');
assert.match(speedster,/started=this\.dash\.tryCPU\(this\.motion,dt\);if\(started\)sfx\.play\('voltDash',\{at:this\.root\.position,volume:1\}\)/,'a CPU Volt rescue dash is audible too');
assert.doesNotMatch(speedster,/if\(!started\)sfx\.play\('voltDash'/,'a rejected dash request stays silent');

// 4. Every importer shares one sfx.js cache tag, so there is a single audio graph.
const tags=new Set();
for(const file of fs.readdirSync('dist')){
 if(!file.endsWith('.js')&&!file.endsWith('.html'))continue;
 const text=fs.readFileSync('dist/'+file,'utf8');
 for(const match of text.matchAll(/sfx\.js\?v=([\w.-]+)/g))tags.add(match[1]);
}
assert.equal(tags.size,1,`one sfx cache tag across the build (found ${[...tags].join(', ')})`);
console.log('PASS Volt Rush dash sound: trimmed, normalized private clip plays once on a successful player or CPU dash');
