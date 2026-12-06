import assert from 'node:assert/strict';
const store=new Map();globalThis.localStorage={getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,String(v))};
import fs from 'node:fs';
// MissionMusic imports the module with a cache tag; use the same URL so both share one settings object.
const tag=fs.readFileSync('dist/mission-music.js','utf8').match(/audio-options\.js(\?v=[^']+)/)[1];
const {audioOptions,sfxOut}=await import('../dist/audio-options.js'+tag);
const {MissionMusic}=await import('../dist/mission-music.js');
assert.deepEqual([audioOptions.music,audioOptions.sfx],[1,1],'defaults to full volume');
const seen=[];audioOptions.onChange((k,v)=>seen.push([k,v]));
audioOptions.set('music',.3);audioOptions.set('sfx',2);audioOptions.set('bogus',.1);
assert.equal(audioOptions.music,.3);assert.equal(audioOptions.sfx,1,'clamped to 1');assert.deepEqual(seen,[['music',.3],['sfx',1]]);
assert.deepEqual(JSON.parse(store.get('crossfire.audio')),{music:.3,sfx:1},'persisted');
// MissionMusic scales with the music slider, live
const m=new MissionMusic('x.mp3',{volume:.5}),a={volume:0,play(){return Promise.resolve();},pause(){}};m.audio=a;
assert.ok(Math.abs(m.level-.15)<1e-9);audioOptions.set('music',1);assert.equal(a.volume,.5,'live update of a playing track');
audioOptions.set('music',0);assert.equal(a.volume,0);
// synthesized cues go through one gain per context
const ctx={destination:{},createGain(){return{gain:{value:0},connect(){}}}};audioOptions.set('sfx',.4);
const g=sfxOut(ctx);assert.equal(g,sfxOut(ctx));assert.equal(g.gain.value,.4);audioOptions.set('sfx',.8);assert.equal(g.gain.value,.8);
console.log('PASS audio options: persisted music/effects sliders scale tracks, loops and synthesized cues live');
