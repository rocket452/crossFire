import assert from 'node:assert/strict';
import fs from 'node:fs';
import {Sfx,SFX_FILES,SFX_DEFAULTS} from '../dist/sfx.js';

const readWav=file=>{
 const bytes=fs.readFileSync('dist/audio/sfx/'+file);
 assert.equal(bytes.toString('ascii',0,4),'RIFF');
 assert.equal(bytes.toString('ascii',8,12),'WAVE');
 assert.equal(bytes.readUInt16LE(20),1,'16-bit PCM');
 assert.equal(bytes.readUInt16LE(22),1,'mono');
 assert.equal(bytes.readUInt32LE(24),48000,'48 kHz');
 return {bytes,frames:bytes.readUInt32LE(40)/2};
};
const peakOf=(bytes,from=44,to=bytes.length)=>{
 let peak=0;
 for(let i=from;i<to;i+=2)peak=Math.max(peak,Math.abs(bytes.readInt16LE(i)));
 return peak;
};
const rms=(bytes,seconds)=>{
 const n=Math.round(seconds*48000)*2;let sum=0,count=0;
 for(let i=44;i<Math.min(bytes.length,44+n);i+=2){const v=bytes.readInt16LE(i)/32768;sum+=v*v;count++;}
 return Math.sqrt(sum/count);
};

// 1. Registry and mix.
assert.deepEqual(SFX_FILES.shurikenWind,['shuriken_wind_01.wav'],'wind-up clip registered');
assert.deepEqual(SFX_FILES.shurikenThrow,['shuriken_throw_01.wav'],'throw clip registered');
assert.deepEqual(SFX_FILES.shurikenReturn,['shuriken_return_01.wav'],'return clip registered');
assert.equal(SFX_DEFAULTS.shurikenWind.volume,1);
assert.equal(SFX_DEFAULTS.shurikenThrow.volume,.8);
assert.equal(SFX_DEFAULTS.shurikenReturn.volume,.75);
assert.equal(new Sfx().file('shurikenThrow',0),'./audio/sfx/shuriken_throw_01.wav');

// 2. Wind-up: the 0.8 s build from the supplied riser, normalized and faded.
const wind=readWav('shuriken_wind_01.wav'),windSeconds=wind.frames/48000;
assert(Math.abs(windSeconds-.8)<.02,`wind-up matches the 0.8 s charge (${windSeconds.toFixed(3)} s)`);
assert(peakOf(wind.bytes)/32767>.8,'the quiet supplied riser is normalized so it is audible');
assert(Math.abs(wind.bytes.readInt16LE(44))<peakOf(wind.bytes)*.2,'fade-in avoids a click');

// 3. Throw: the supplied glitch transient, trimmed to 1.6 s and already near full scale.
const thrown=readWav('shuriken_throw_01.wav'),throwSeconds=thrown.frames/48000;
assert(Math.abs(throwSeconds-1.6)<.02,`throw keeps the audible 1.6 s of the 3 s source (${throwSeconds.toFixed(3)} s)`);
assert(peakOf(thrown.bytes)/32767>.9,'the throw peaks near full scale without crushing');

// 4. Return: the same clip reversed, so the transient lands after the decaying tail.
const back=readWav('shuriken_return_01.wav');
assert.equal(back.frames,thrown.frames,'both directions have the same length');
let mismatches=0;
for(let i=Math.round(.15*48000);i<back.frames-Math.round(.15*48000);i+=97){
 const a=thrown.bytes.readInt16LE(44+i*2),b=back.bytes.readInt16LE(44+(back.frames-1-i)*2);
 if(Math.abs(a-b)>8)mismatches++;
}
assert.equal(mismatches,0,'the return file is the throw file sampled backwards');
assert(rms(back.bytes,.2)<rms(thrown.bytes,.2)*.35,'the return opens on the throw\'s quiet tail');
assert(rms(back.bytes,.2)>0,'the return is audible');
assert(peakOf(back.bytes,back.bytes.length-Math.round(.3*48000)*2)/32767>.5,'the return ends on the glitch transient');

// 5. Wiring: wind-up on charge start, forward on release, reversed on recall.
const source=fs.readFileSync('dist/laser-shuriken.js','utf8');
assert(source.includes("if(this.state==='ready'&&this.cd<=0){this.state='charging';this.charge=0;this.mesh.visible=true;if(this.hero.shurikenConfig?.feedback?.sound!==false)sfx.play('shurikenWind',{at:this.mesh.position,volume:1,priority:true});}"),'the wind-up starts with the charge');
assert(source.includes("h.throwPose=.18;if(this.hero.shurikenConfig?.feedback?.sound!==false)sfx.play('shurikenThrow',{at:p,volume:1,priority:true});"),'the throw sound starts with the release');
assert.match(source,/if\(\(this\.state!=='charging'&&this\.state!=='flying'&&this\.state!=='grinding'\)\|\|!this\.mesh\.visible\)sfx\.stopLoop\('shuriken-charge'\)/,'the glitch loop keeps running through the flight and the grind');
assert.doesNotMatch(source,/this\.state='grinding';this\.age=0;this\.tick=0;\s*if\(this\.hero\.shurikenConfig\?\.feedback\?\.sound!==false\)sfx\.play\('shurikenWind'/,'arriving does not replay the wind-up riser');
assert(source.includes("recall(){this.state='returning';this.groundRange.visible=false;this.seen.clear();if(this.hero.shurikenConfig?.feedback?.sound!==false)sfx.play('shurikenReturn',{at:this.mesh.position,volume:1});}"),'the return sound starts with recall()');

// 6. One shared sfx.js cache tag.
const tags=new Set();
for(const file of fs.readdirSync('dist')){
 if(!file.endsWith('.js')&&!file.endsWith('.html'))continue;
 for(const match of fs.readFileSync('dist/'+file,'utf8').matchAll(/sfx\.js\?v=([\w.-]+)/g))tags.add(match[1]);
}
assert.equal(tags.size,1,`one sfx cache tag across the build (found ${[...tags].join(', ')})`);
console.log('PASS Digital Shuriken sounds: wind-up on charge, glitch throw on release, reversed copy on recall');
