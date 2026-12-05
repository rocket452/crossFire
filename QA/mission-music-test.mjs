import assert from 'node:assert/strict';
const log=[];
globalThis.Audio=class{constructor(url){this.url=url;this.paused=true;this.currentTime=0;this.volume=1;log.push('new '+url);}play(){this.paused=false;log.push('play');return Promise.resolve();}pause(){this.paused=true;log.push('pause');}};
const {MissionMusic}=await import('../dist/mission-music.js');
const m=new MissionMusic('x.mp3',{volume:.4});
assert.equal(log.length,0,'nothing is loaded until the mission starts');
m.play();assert.deepEqual(log,['new x.mp3','play']);assert.equal(m.audio.loop,true);assert.equal(m.audio.volume,.4);
m.play();assert.equal(log.filter(l=>l==='new x.mp3').length,1,'one audio element is reused');
m.stop();assert.equal(m.audio.paused,true);assert.equal(m.audio.currentTime,0,'stop rewinds');
m.play();m.stop(.2);await new Promise(r=>setTimeout(r,120));assert(m.audio.volume<.4&&!m.audio.paused,'fading out');await new Promise(r=>setTimeout(r,200));assert(m.audio.paused&&m.audio.volume===.4,'fade ends stopped with the volume restored');
// A blocked play() must not throw.
globalThis.Audio=class{constructor(){this.paused=true;}play(){return Promise.reject(new Error('blocked'));}pause(){}};
new MissionMusic('y.mp3').play();await new Promise(r=>setTimeout(r,10));
console.log('PASS mission music: lazy load, loop, reuse, rewind on stop, fade out, blocked playback is harmless');
