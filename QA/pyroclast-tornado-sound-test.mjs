import assert from 'node:assert/strict';
import fs from 'node:fs';
import {registerHooks} from 'node:module';
import * as T from '../dist/vendor/three.module.js';

const stubUrl=new URL('./stubs/sfx-stub.mjs',import.meta.url).href;
registerHooks({resolve(name,context,next){
 if(name.startsWith('./sfx.js'))return {url:stubUrl,shortCircuit:true};
 return name==='three'?{url:new URL('../dist/vendor/three.module.js',import.meta.url).href,shortCircuit:true}:next(name,context);
}});
const {Pyroclast}=await import('../dist/pyroclast.js?tornado-sound');
const {calls}=await import(stubUrl);
const {SFX_FILES,SFX_DEFAULTS}=await import('../dist/sfx.js?registry');
const {attackFallbacks}=await import('../dist/arcade-sounds.js?registry');

// 1. Registry, mix and offline fallback.
assert.deepEqual(SFX_FILES.pyroclastTornado,['pyroclast_tornado_01.wav'],'the supplied tornado clip is registered');
assert.equal(SFX_DEFAULTS.pyroclastTornado.volume,.7,'the roar sits below the finale meteor');
assert.equal(SFX_DEFAULTS.pyroclastTornado.range,480,'the roar carries across the arena');
assert.equal(SFX_DEFAULTS.pyroclastTornado.gap,.5,'one roar per summon');
assert.equal(attackFallbacks.pyroclastTornado,'vortex','public builds fall back to the arcade vortex cue');

// 2. The private WAV is the whole 15 s tornado, downmixed to mono 48 kHz.
if(!process.argv.includes('--public')){
 const bytes=fs.readFileSync('dist/audio/sfx/pyroclast_tornado_01.wav');
 assert.equal(bytes.toString('ascii',0,4),'RIFF');assert.equal(bytes.toString('ascii',8,12),'WAVE');
 let o=12,fmt=null,data=null;
 while(o+8<=bytes.length){const id=bytes.toString('ascii',o,o+4),sz=bytes.readUInt32LE(o+4);
  if(id==='fmt ')fmt={format:bytes.readUInt16LE(o+8),channels:bytes.readUInt16LE(o+10),rate:bytes.readUInt32LE(o+12),bits:bytes.readUInt16LE(o+22)};
  if(id==='data')data={start:o+8,size:sz};o+=8+sz+(sz%2);}
 assert.deepEqual(fmt,{format:1,channels:1,rate:48000,bits:16},'16-bit mono 48 kHz PCM');
 assert.equal(data.size/2/fmt.rate,15,'the full 15 s clip is kept');
 const view=new DataView(bytes.buffer,bytes.byteOffset+data.start,data.size);
 let peak=0;for(let i=0;i<data.size/2;i++)peak=Math.max(peak,Math.abs(view.getInt16(i*2,true)));
 assert(peak/32768>.5&&peak/32768<1,'the source is audible without clipping: '+(peak/32768).toFixed(3));
}else console.log('SKIP private WAV header and length in public checkout');

// 3. Spawning the funnels plays it once, at the boss, and it survives the voice cap.
const art=()=>({root:{visible:false,position:{copy(){}},scale:{setScalar(){}}}});
const base={
 config:{tornadoes:{count:2,radius:4.6}},root:{position:new T.Vector3(5,3,-2),rotation:{y:0}},
 planTornadoSpots:()=>[new T.Vector3(18,0,4),new T.Vector3(-14,0,9)],
 tornadoFocus:null,pickTarget:()=>null,clearTornadoWarnings(){},tornadoWarns:[],rig:{kick(){}},
 fx:{flash(){},kit:{glow(){}},explosion(){},decal(){}},heroPosition:()=>new T.Vector3(),
 tornadoPool:[art(),art()],tornadoes:[],stats:{tornadoes:0},wallAge:0,
};
calls.length=0;
Pyroclast.prototype.spawnTornadoes.call(base);
assert.equal(calls.length,1,'one roar per summon');
assert.equal(calls[0].name,'pyroclastTornado');
assert.deepEqual(calls[0].at,[5,3,-2],'heard at the boss, not at a funnel');
assert.deepEqual(calls[0].priority,true,'the 15 s voice may displace an ordinary one');
assert.equal(base.tornadoes.length,2,'both funnels still spawn');

// 4. The roar belongs to the summon only; the warning wind-up stays silent.
const source=fs.readFileSync(new URL('../dist/pyroclast.js',import.meta.url),'utf8');
assert.equal((source.match(/pyroclastTornado/g)||[]).length,1,'only spawnTornadoes plays the clip');
assert(!/pyroVortex/.test(source),'the old one-shot vortex cue is no longer fired');
console.log('PASS Pyroclast flame tornado sound: registered private 15 s clip, one priority roar at each summon, arcade vortex fallback for public builds');
