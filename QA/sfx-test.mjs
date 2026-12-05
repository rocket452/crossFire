import assert from 'node:assert/strict';
// A tiny WebAudio stand-in that records what plays.
const started=[];let now=0;
class Param{constructor(v=0){this.value=v;}setTargetAtTime(v){this.value=v;}}
const node=()=>({connect(){},disconnect(){}});
globalThis.AudioContext=class{constructor(){this.state='running';this.destination=node();}get currentTime(){return now;}resume(){return Promise.resolve();}createGain(){return {...node(),gain:new Param(1)};}createStereoPanner(){return {...node(),pan:new Param(0)};}
 createBufferSource(){const s={...node(),playbackRate:new Param(1),loop:false,start(){started.push({rate:s.playbackRate.value,loop:s.loop,buf:s.buffer});},stop(){s.onended?.();}};return s;}decodeAudioData(b){return Promise.resolve({len:b.byteLength});}};
globalThis.fetch=async url=>url.includes('missing')?{ok:false}:{ok:true,arrayBuffer:async()=>new ArrayBuffer(8)};
const {Sfx,SFX_BANK}=await import('../dist/sfx.js');
const s=new Sfx();const tick=()=>new Promise(r=>setTimeout(r,5));
assert.equal(s.play('laserSmall'),null,'nothing plays before unlock');
s.unlock();s.setListener({position:{x:0,y:0,z:0},matrixWorld:{elements:[1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1]}});s.update();
assert(s.play('laserSmall'));await tick();assert.equal(started.length,1,'plays once loaded');
now+=.001;assert.equal(s.play('laserSmall'),null,'per-sound gap throttles bursts');
now+=1;assert(s.play('explosionCrunch',{at:{x:10,y:0,z:0}}));await tick();assert.equal(started.length,2);
assert.equal(s.play('laserLarge',{at:{x:9999,y:0,z:0}}),null,'too far to hear');
assert.equal(s.play('notASound'),null,'unknown names are ignored');
const sp=s.spatial({x:100,y:0,z:0},200);assert(sp.pan>.5&&sp.gain>0&&sp.gain<1,'sounds on the right pan right and fade with distance');
assert.equal(s.spatial({x:-50,y:0,z:0},200).pan<0,true,'left pans left');
s.enabled=false;now+=1;assert.equal(s.play('impactMetal'),null,'muted');s.enabled=true;
// Loops start once, track the source and fade after the calls stop.
s.loop('ship','spaceEngineLarge',{at:{x:5,y:0,z:0}});await tick();const loops=started.filter(x=>x.loop).length;assert.equal(loops,1);
s.loop('ship','spaceEngineLarge',{at:{x:5,y:0,z:0}});s.update();assert.equal(started.filter(x=>x.loop).length,1,'one loop per key');
now+=3;s.update();assert.equal(s.loops.size,0,'the loop ends when calls stop');
// Voice cap.
const t=new Sfx({maxVoices:2});t.unlock();for(let i=0;i<5;i++){now+=1;t.play('impactMetal');await tick();}
assert(t.voices.size<=2,'voices are capped');
console.log('PASS sfx: unlock gate, lazy load, throttle, range cull, pan/distance, mute, one loop per key and fade, voice cap');
