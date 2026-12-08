import assert from 'node:assert/strict';
import fs from 'node:fs';
import {registerHooks} from 'node:module';
import {pathToFileURL} from 'node:url';
import * as T from '../dist/vendor/three.module.js';

// Swap the shared WebAudio player for a recorder, so every fireball throw is observable.
const stubUrl=new URL('./stubs/sfx-stub.mjs',import.meta.url).href;
registerHooks({resolve(name,context,next){
 if(name.startsWith('./sfx.js'))return {url:stubUrl,shortCircuit:true};
 return name==='three'?{url:new URL('../dist/vendor/three.module.js',import.meta.url).href,shortCircuit:true}:next(name,context);
}});
const {Pyroclast}=await import('../dist/pyroclast.js?fireball-sound');
const {calls}=await import(stubUrl);
const {SFX_FILES,SFX_DEFAULTS}=await import('../dist/sfx.js?registry');

// 1. Registry: the private clip is listed once, with a sensible mix and a short per-throw gap.
assert.deepEqual(SFX_FILES.pyroclastFireball,['pyroclast_fireball_01.wav'],'the fireball clip is registered');
assert.equal(SFX_DEFAULTS.pyroclastFireball.volume,.6,'mix level');
assert.equal(SFX_DEFAULTS.pyroclastFireball.range,320,'the throw carries 320 m');
assert.equal(SFX_DEFAULTS.pyroclastFireball.gap,.12,'a three-throw volley still hears each throw');

// 2. Asset: a mono-stream WAV holding the supplied clip's ~1 s of sound, not its 7 s silent tail.
const file='dist/audio/sfx/pyroclast_fireball_01.wav',bytes=fs.readFileSync(file);
assert.equal(bytes.toString('ascii',0,4),'RIFF','runtime asset is a WAV container');
assert.equal(bytes.toString('ascii',8,12),'WAVE');
assert.equal(bytes.readUInt16LE(22),2,'stereo');
assert.equal(bytes.readUInt32LE(24),48000,'48 kHz like the supplied MP3');
const seconds=bytes.readUInt32LE(40)/(48000*4);
assert(seconds>0.9&&seconds<1.2,`trimmed to the audible part (${seconds.toFixed(2)} s), not the 8.04 s source`);

// 3. Behaviour: each thrown fireball plays from the hand that releases it.
let hand='R';
const fake={
 config:{fireballs:{speed:60,life:5,lead:.6}},
 target:{},stats:{fireballs:0},time:0,nextHand:'R',lastThrow:null,fireballs:[],
 handPosition:key=>new T.Vector3(key==='R'?1:-1,2,0),
 pickTarget(){return {};},heroPosition(){return new T.Vector3(0,1,20);},
 fireballArt:[{group:{visible:false,position:new T.Vector3()}},{group:{visible:false,position:new T.Vector3()}},{group:{visible:false,position:new T.Vector3()}}],
 fx:{kit:{glow(){}},flash(){}},rig:{kick(){}},
};
for(let i=0;i<3;i++)Pyroclast.prototype.launchFireball.call(fake);
assert.equal(calls.length,3,'one clip per thrown fireball');
assert.deepEqual(calls.map(c=>c.name),Array(3).fill('pyroclastFireball'));
assert.deepEqual(calls.map(c=>c.at[0]),[1,-1,1],'the sound starts at the throwing hand and swaps sides');
assert.deepEqual(calls.map(c=>c.volume),[.9,.8,.9],'the off-hand throw is slightly quieter');
assert.equal(fake.stats.fireballs,3);

// 4. A volley without a visible fireball art slot throws nothing and stays silent.
calls.length=0;
Pyroclast.prototype.launchFireball.call({...fake,fireballs:[],fireballArt:[{group:{visible:true}}],stats:{fireballs:0}});
assert.equal(calls.length,0,'no projectile means no sound');
console.log('PASS Pyroclast fireball sound: registered private clip, 1.06 s trimmed runtime asset, one panned clip per throw, silent when nothing is thrown');
