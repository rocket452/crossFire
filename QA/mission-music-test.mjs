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
// Fade-in swell: starts silent, grows, ends at full volume.
{const log=[];globalThis.Audio=class{constructor(){this.paused=true;this.currentTime=0;this.volume=1;}play(){this.paused=false;return Promise.resolve();}pause(){this.paused=true;}};
 const {MissionMusic:M}=await import('../dist/mission-music.js');const m=new M('z.mp3',{volume:.5});m.play({fadeIn:.3});assert.equal(m.audio.volume,0,'starts silent');
 await new Promise(r=>setTimeout(r,150));const mid=m.audio.volume;assert(mid>0&&mid<.5,'swelling');await new Promise(r=>setTimeout(r,250));assert.equal(m.audio.volume,.5,'reaches full volume');m.stop();
 console.log('PASS mission music fade-in swell');}
{
 // Menu music (the opening title's track) keeps playing until the mission's own track starts, then fades out.
 globalThis.Audio=class{constructor(){this.paused=true;this.currentTime=0;this.volume=1;}play(){this.paused=false;return Promise.resolve();}pause(){this.paused=true;}};
 const {MissionMusic:M}=await import('../dist/mission-music.js');
 const title=new M('title.mp3',{volume:.5}),mission=new M('mission.mp3',{volume:.5});
 title.play();M.menu=title;
 await new Promise(r=>setTimeout(r,50));assert.equal(title.audio.paused,false,'title music keeps playing through the menus');
 mission.play();assert.equal(M.menu,null,'handover clears the menu slot');
 await new Promise(r=>setTimeout(r,1500));assert.equal(title.audio.paused,true,'title music fades out once the mission track starts');assert.equal(mission.audio.paused,false);
 title.play();M.menu=title;title.play();assert.equal(title.audio.paused,false,'restarting the menu track does not stop itself');title.stop();M.menu=null;
 console.log('PASS menu music hands over to the mission track');
}
