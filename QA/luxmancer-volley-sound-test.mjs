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

// Sunlance has a distinct release transient and a collision report played at the beam's hit point.
assert.deepEqual(SFX_FILES.luxLance,['luxmancer_sunlance_fire.wav']);
assert.deepEqual(SFX_FILES.luxLanceImpact,['luxmancer_sunlance_impact.wav']);
assert.equal(SFX_DEFAULTS.luxLanceImpact.volume,.88);
assert.equal(SFX_DEFAULTS.luxLanceImpact.range,440);
const sunFire=fs.readFileSync('dist/audio/sfx/luxmancer_sunlance_fire.wav');
assert.equal(sunFire.toString('ascii',0,4),'RIFF');assert.equal(sunFire.readUInt16LE(22),1);assert.equal(sunFire.readUInt32LE(24),48000);
assert(Math.abs(sunFire.readUInt32LE(40)/2/48000-.32)<.02,'Sunlance release is a short transient');
const sunImpact=fs.readFileSync('dist/audio/sfx/luxmancer_sunlance_impact.wav');
assert.equal(sunImpact.toString('ascii',0,4),'RIFF');assert.equal(sunImpact.toString('ascii',8,12),'WAVE');
assert.equal(sunImpact.readUInt16LE(20),1);assert.equal(sunImpact.readUInt16LE(22),1);assert.equal(sunImpact.readUInt32LE(24),48000);
assert(Math.abs(sunImpact.readUInt32LE(40)/2/48000-1.24)<.02,'Sunlance impact has a compact 1.24 s decay');

// 1. Registry and mix.
assert.deepEqual(SFX_FILES.luxVolley,['luxmancer_volley_02.wav'],'the volley clip is registered');
assert.equal(SFX_DEFAULTS.luxVolley.volume,.75,'mix level');
assert.equal(SFX_DEFAULTS.luxVolley.range,300,'carries 300 m');
assert.equal(SFX_DEFAULTS.luxVolley.gap,.25,'a volley is one event, so a short guard is enough');

// 2. The supplied 4 s solar burst keeps its whole cast and roar, minus the dead tail.
if(!fs.existsSync('dist/audio/sfx/luxmancer_volley_02.wav'))console.log('SKIP private Light Volley WAV validation; runtime asset is absent');
else {const bytes=fs.readFileSync('dist/audio/sfx/luxmancer_volley_02.wav');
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
}

// 2b. The detonation clip is registered and keeps only the useful strike.
assert.deepEqual(SFX_FILES.luxVolleyImpact,['luxmancer_volley_impact.wav'],'the comet detonation is registered');
assert.equal(SFX_DEFAULTS.luxVolleyImpact.volume,.8,'detonation mix level');
assert.equal(SFX_DEFAULTS.luxVolleyImpact.range,300,'detonation carries 300 m');
assert(SFX_DEFAULTS.luxVolleyImpact.gap>0,'a small guard keeps a fan of impacts from stacking');
if(!fs.existsSync('dist/audio/sfx/luxmancer_volley_impact.wav'))console.log('SKIP private Light Volley impact WAV validation; runtime asset is absent');
else {const ib=fs.readFileSync('dist/audio/sfx/luxmancer_volley_impact.wav');
assert.equal(ib.toString('ascii',0,4),'RIFF');assert.equal(ib.toString('ascii',8,12),'WAVE');
assert.equal(ib.readUInt16LE(20),1,'16-bit PCM');assert.equal(ib.readUInt16LE(22),1,'mono');
assert.equal(ib.readUInt32LE(24),48000,'full sample rate');
const iframes=ib.readUInt32LE(40)/2,isec=iframes/48000;
assert(Math.abs(isec-1.8)<.02,`trimmed to the 1.8 s strike (${isec.toFixed(2)} s of the 3 s source)`);
let ipeak=0;for(let i=44;i<ib.length;i+=2)ipeak=Math.max(ipeak,Math.abs(ib.readInt16LE(i)));
assert(ipeak/32767>.85,`the detonation is normalized (peak ${(ipeak/32767).toFixed(2)})`);
}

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

// 4. Sunlance keeps its own report; Sunburst uses the supplied weak-laser blip.
calls.length=0;
shoot(fake,'lance');shoot(fake,'spray');
assert.deepEqual(calls.map(c=>c.name),['luxLance','luxSunburst'],'Sunlance release and Sunburst reports remain distinct');

// 5. Each comet that lands plays the supplied detonation at its impact point; other spells do not.
const shot=(kind,pos)=>({mesh:{position:pos},kind,v:new T.Vector3(0,0,1),life:1,power:100,pierce:0,pierced:new Set(),trail:[],sampleTime:0,target:null,aimPart:null,cast:{}});
const field={shots:[],liberation:null,effects:{burst(){},update(){}},onHit(){},recycle(s){this.recycled=s;}};
field.traceBolt=()=>null;
const hitPoint=new T.Vector3(12,2,-9);
const comet=shot('comet',new T.Vector3(0,2,0));
field.shots.push(comet);field.traceBolt=()=>({point:hitPoint,unit:null,cast:{}});
calls.length=0;Luxmancer.prototype.stepShots.call(field,.016);
const blasts=calls.filter(c=>c.name==='luxVolleyImpact');
assert.equal(blasts.length,1,'a landed comet plays the detonation once');
assert.deepEqual(blasts[0].at,[12,2,-9],'the detonation is heard at the impact point');
assert.equal(field.recycled,comet,'the comet is still consumed normally');
field.shots.push(shot('lance',new T.Vector3(0,2,0)));
calls.length=0;Luxmancer.prototype.stepShots.call(field,.016);
assert.equal(calls.filter(c=>c.name==='luxVolleyImpact').length,0,'Sunlance does not borrow the volley detonation');
const lanceImpact=calls.find(c=>c.name==='luxLanceImpact');
assert(lanceImpact,'a landed Sunlance plays its custom impact sound');assert.deepEqual(lanceImpact.at,[12,2,-9],'Sunlance impact is heard at the collision point');assert.equal(lanceImpact.priority,true);
console.log('PASS Luxmancer sounds: custom Sunlance impact at collision, one prioritised clip per Light Volley release');
