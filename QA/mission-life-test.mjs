import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as T from '../dist/vendor/three.module.js';
import {CityLife} from '../dist/mission-life.js';

const lines=JSON.parse(fs.readFileSync(new URL('../dist/city-pa.json',import.meta.url)));
assert.equal(lines.length,8);
let dialogue=false;
globalThis.fetch=async()=>({json:async()=>lines});
globalThis.document={createElement:()=>({style:{},setAttribute(){}}),querySelector:()=>dialogue};
const audio={
 enabled:true,ready:true,muted:false,worldMuted:false,epoch:1,
 room:()=>true,tones:0,plays:0,stops:0,
 tone(){this.tones++;},load(url){this.url=url;return Promise.resolve({});},
 start(){this.plays++;return{src:{stop:()=>this.stops++}};}
};
const camera=new T.PerspectiveCamera();
const city=new CityLife(new T.Scene(),3,[],{},[],{minX:-70,maxX:70,minZ:-300,maxZ:166},{append(){}},{},audio);
const flush=()=>new Promise(resolve=>setImmediate(resolve));
await flush();
const tick=time=>city.update(time,camera,null,true);
city.deploy(5);
tick(12);assert.equal(audio.tones,0);
dialogue=true;tick(16);assert.equal(audio.tones,0);
dialogue=false;tick(17);tick(18);await flush();
assert.equal(audio.tones,1);assert.equal(audio.plays,1);assert.equal(audio.url,'./audio/sfx/city-pa-3.wav');
assert.ok(city.pa.node.textContent.includes(lines[2]));
dialogue=true;tick(19);assert.equal(audio.stops,1);assert.ok(city.pa.node.hidden);
dialogue=false;audio.muted=true;tick(100);
assert.equal(audio.tones,1);assert.ok(city.pa.node.textContent.includes(lines[6]));
city.reset();assert.equal(city.alert.value,-1);assert.ok(city.pa.node.hidden);
audio.muted=false;city.deploy(0);tick(10);city.reset();await flush();
assert.equal(audio.plays,1,'late decode must not play after a restart');
audio.load=async()=>null;city.deploy(0);tick(10);await flush();
assert.equal(audio.plays,1);assert.ok(!city.pa.node.hidden);assert.equal(audio.tones,3);
city.update(11,camera,null,false);assert.ok(city.pa.node.hidden);
console.log('PASS district broadcast scheduling, dialogue priority, missing audio, mute, pause and reset');
