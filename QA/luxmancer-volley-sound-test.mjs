import assert from 'node:assert/strict';
import fs from 'node:fs';
import {registerHooks} from 'node:module';
import * as T from '../dist/vendor/three.module.js';

const stubUrl=new URL('./stubs/sfx-stub.mjs',import.meta.url).href;
registerHooks({resolve(name,context,next){
 if(name.startsWith('./sfx.js'))return {url:stubUrl,shortCircuit:true};
 return name==='three'?{url:new URL('../dist/vendor/three.module.js',import.meta.url).href,shortCircuit:true}:next(name,context);
}});
const {Luxmancer}=await import('../dist/luxmancer.js?volley-sound');
const {calls}=await import(stubUrl);
const {SFX_FILES,SFX_DEFAULTS}=await import('../dist/sfx.js?registry');

// 1. Registry and mix.
assert.deepEqual(SFX_FILES.luxVolley,['luxmancer_volley_02.wav'],'the volley clip is registered');
assert.equal(SFX_DEFAULTS.luxVolley.volume,.75,'mix level');
assert.equal(SFX_DEFAULTS.luxVolley.range,300,'carries 300 m');
assert.equal(SFX_DEFAULTS.luxVolley.gap,.25,'a volley is one event, so a short guard is enough');

// 2. The supplied 4 s solar burst keeps its whole cast and roar, minus the dead tail.
const bytes=fs.readFileSync('dist/audio/sfx/luxmancer_volley_02.wav');
assert.equal(bytes.toString('ascii',0,4),'RIFF');
assert.equal(bytes.toString('ascii',8,12),'WAVE');
assert.equal(bytes.readUInt16LE(20),1,'16-bit PCM');
assert.equal(bytes.readUInt16LE(22),1,'mono');
assert.equal(bytes.readUInt32LE(24),48000,'the bright cast keeps full sample rate');
const frames=bytes.readUInt32LE(40)/2,seconds=frames/48000;
assert(Math.abs(seconds-3.25)<.02,`trimmed the silent tail (${seconds.toFixed(2)} s of the 4 s source)`);
let peak=0;
for(let i=44;i<bytes.length;i+=2)peak=Math.max(peak,Math.abs(bytes.readInt16LE(i)));
assert(peak/32767>.85,`the quiet source is normalized so the volley carries (peak ${(peak/32767).toFixed(2)})`);
assert(Math.abs(bytes.readInt16LE(44))<peak*.25,'a short fade-in keeps the cast transient from clicking');

// 3. One clip per volley release, not one per locked target.
const hero=()=>({
 shots:[],scene:{add(){}},free:{lance:[],spray:[],comet:[]},energy:100,liberation:null,
 castKind:null,castRemaining:0,
 spend(){return true;},effects:{burst(){},solar(){}},
});
const shoot=(fake,kind,opts={})=>Luxmancer.prototype.shoot.call(fake,kind,new T.Vector3(0,2,0),new T.Vector3(0,0,1),null,opts);

calls.length=0;
const fake=hero();
// A four-target volley: the first projectile carries the sound, the rest are flagged silent.
for(let i=0;i<4;i++)shoot(fake,'comet',{sound:i===0});
assert.equal(calls.length,1,'four locked targets still make one volley sound');
assert.equal(calls[0].name,'luxVolley');
assert.deepEqual(calls[0].at,[0,2,0],'the clip is heard from the casting hand');
assert.equal(calls[0].priority,true,'a volley can displace an ordinary voice');
assert.equal(fake.shots.length,4,'all four comets still spawn');

// 4. Sunlance keeps its own report; Sunburst keeps the retro laser.
calls.length=0;
shoot(fake,'lance');shoot(fake,'spray');
assert.deepEqual(calls.map(c=>c.name),['luxLance','laserRetro'],'other spells are unchanged');
console.log('PASS Luxmancer volley sound: registered private clip, one prioritised clip per Light Volley release, per-spell reports unchanged');
