import assert from 'node:assert/strict';
import fs from 'node:fs';
import {registerHooks} from 'node:module';
import * as T from '../dist/vendor/three.module.js';

const stubUrl=new URL('./stubs/sfx-stub.mjs',import.meta.url).href;
registerHooks({resolve(name,context,next){
 if(name.startsWith('./sfx.js'))return {url:stubUrl,shortCircuit:true};
 return name==='three'?{url:new URL('../dist/vendor/three.module.js',import.meta.url).href,shortCircuit:true}:next(name,context);
}});
const {Pyroclast}=await import('../dist/pyroclast.js?meteor-sound');
const {calls}=await import(stubUrl);
const {SFX_FILES,SFX_DEFAULTS}=await import('../dist/sfx.js?registry');

// 1. Registry and mix.
assert.deepEqual(SFX_FILES.pyroclastMeteorFinale,['pyroclast_meteor_finale.mp3'],'the finale clip is registered');
assert.equal(SFX_DEFAULTS.pyroclastMeteorFinale.volume,.7,'the loudest supplied clip is mixed below the others');
assert.equal(SFX_DEFAULTS.pyroclastMeteorFinale.range,520,'the finale carries across the arena');
assert.equal(SFX_DEFAULTS.pyroclastMeteorFinale.gap,1,'one finale per shower');

// 2. The supplied MP3 is shipped whole: its long decay is the aftermath rumble.
if(!process.argv.includes('--public')){
const file='dist/audio/sfx/pyroclast_meteor_finale.mp3',bytes=fs.readFileSync(file);
assert.equal(bytes[0],0xff);assert.equal(bytes[1]&0xe0,0xe0,'MPEG audio stream');
assert(bytes.length>150000,'the supplied 5.6 s clip is present');
}else console.log('SKIP private MP3 header and length in public checkout');

// 3. Only the closing meteor plays it, at the moment it lands.
const meteor=(finale)=>({
 landing:new T.Vector3(4,0,-6),age:99,art:null,radius:finale?22.5:4,telegraph:1.55,fall:2.2,scale:finale?7.2:1,finale,power:finale?2:1,
 warn:{mesh:{material:{uniforms:{progress:{value:0}}}},mesh2:null},beam:{mesh:{}},
});
const base={
 config:{meteors:{}},time:0,attack:'meteors',finaleSpawned:true,mode:'flying',meteorArt:[],targets:()=>[],
 options:{},trackFinale:Pyroclast.prototype.trackFinale,snapFinaleToTarget:Pyroclast.prototype.snapFinaleToTarget,
 spawnShockwave(){},igniteFinaleFire(){},hurtHeroes(){},impactWorld(){},stats:{explosions:0},
 meteorFX:{setBeam(){},impact(){},releaseBeam(){},update(){},clone(){},closeRift(){},puffSmoke(){},riftState:{target:0}},
 fx:{kit:{glow(){},spark(){}},explosion(){},decal(){},removeDecal(){},puff(){}},
};
calls.length=0;
Pyroclast.prototype.updateMeteors.call({...base,meteors:[meteor(true)]},1/60);
assert.equal(calls.length,1,'the finale meteor lands once');
assert.equal(calls[0].name,'pyroclastMeteorFinale');
assert.deepEqual(calls[0].at,[4,0,-6],'the blast is heard where the meteor lands');
assert.deepEqual(calls[0].priority,true,'it is allowed to displace an ordinary voice');

calls.length=0;
Pyroclast.prototype.updateMeteors.call({...base,meteors:[meteor(false)],config:{meteors:{}}},1/60);
assert.deepEqual(calls.map(c=>c.name),['pyroMeteor'],'ordinary rocks use the smaller impact');
assert.equal(calls[0].priority,false);

// 4. It plays on arrival, not while the rock is still falling.
calls.length=0;
const falling=meteor(true);falling.age=1;
Pyroclast.prototype.updateMeteors.call({...base,meteors:[falling]},1/60);
assert.equal(calls.length,0,'nothing plays during the final descent');
console.log('PASS Pyroclast finale meteor sound: registered private clip, heard only when the closing meteor lands, prioritised over the voice cap');
