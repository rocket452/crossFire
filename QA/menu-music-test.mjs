import assert from 'node:assert/strict';
import fs from 'node:fs';

// Minimal DOM: only what MissionMusic/MenuMusic touch.
const listeners=new Map();
globalThis.document={
 hidden:false,
 addEventListener(type,fn){(listeners.get(type)||listeners.set(type,new Set()).get(type)).add(fn);},
 removeEventListener(type,fn){listeners.get(type)?.delete(fn);},
 dispatch(type){(listeners.get(type)||[]).forEach(fn=>fn());},
 count(type){return listeners.get(type)?.size||0;}
};
let mode='blocked',plays=0,last=null;
globalThis.Audio=class{
 constructor(url){this.url=url;this.paused=true;this.currentTime=0;this.volume=1;this.handlers={};last=this;}
 addEventListener(type,fn){this.handlers[type]=fn;}
 play(){plays++;
  if(mode==='blocked')return Promise.reject(Object.assign(new Error('autoplay'),{name:'NotAllowedError'}));
  if(mode==='missing')return Promise.reject(Object.assign(new Error('no source'),{name:'NotSupportedError'}));
  this.paused=false;return Promise.resolve();}
 pause(){this.paused=true;}
};
const {menuMusic}=await import('../dist/menu-music.js');
const tick=()=>new Promise(resolve=>setTimeout(resolve,0));

assert.equal(menuMusic.playing,false,'silent until start');
menuMusic.start();
assert.equal(plays,1,'play is attempted as soon as the menu opens');
await tick();
assert.equal(menuMusic.playing,false,'a blocked autoplay does not count as playing');
assert.equal(document.count('pointerdown'),1,'waits for the next gesture');
assert.equal(document.count('keydown'),1);
assert.equal(document.count('touchstart'),1);

mode='ok';document.dispatch('pointerdown');await tick();
assert.equal(menuMusic.playing,true,'the first gesture unlocks playback');
assert.equal(document.count('pointerdown')+document.count('keydown')+document.count('touchstart'),0,'gesture retries stop once sound is on');

const unlocked=plays;
menuMusic.start();menuMusic.start();
assert.equal(plays,unlocked,'re-entering menus keeps the same track playing');
assert.equal(menuMusic.playing,true);

menuMusic.stop();
assert.equal(menuMusic.playing,false);
assert.equal(last.paused,true,'deploying for a mission stops the menu track');
assert.equal(last.currentTime,0,'and rewinds it for the next menu');

mode='ok';menuMusic.start();await tick();
assert.equal(menuMusic.playing,true,'the score returns when a briefing reopens after a mission');

menuMusic.stop();mode='missing';menuMusic.start();await tick();
assert.equal(menuMusic.playing,false);
assert.equal(menuMusic.active,false,'a missing/unsupported track gives up instead of retrying forever');
assert.equal(document.count('pointerdown'),0);

const battle=fs.readFileSync('dist/battle.js','utf8');
assert.match(battle,/\nif\(!embeddedMission\(\)&&\(districtMode\|\|practiceMode\)\)menuMusic\.start\(\);/, 'opens with the score');
assert.match(battle,/\n onStart:\(id,build\)=>\{\r?\n  [^\n]*menuMusic\.stop\(\);MissionMusic\.stopMenu\(\);stopParentMenuMusic\(0\);/, 'stops title music immediately when a mission deploys');
assert.ok((battle.match(/menuMusic\.start\(\)/g)||[]).length>=3,'returns when a briefing reopens');
console.log('PASS menu music: starts with the menu, survives autoplay blocking, persists across menus and stops for missions');
{
 // After quitting a mission the title boots silent: hold() blocks start() until released.
 const {menuMusic}=await import('../dist/menu-music.js?held');
 menuMusic.stop();menuMusic.hold(true);menuMusic.start();
 assert.equal(menuMusic.active,false,'a held menu score does not start');
 menuMusic.hold(false);menuMusic.start();
 assert.equal(menuMusic.active,true,'released menu score starts normally');menuMusic.stop();
 console.log('PASS menu music stays silent while held after a quit');
}
{
 const windowListeners=new Map();
 const window={parent:null,addEventListener(type,fn){(windowListeners.get(type)||windowListeners.set(type,new Set()).get(type)).add(fn);},removeEventListener(type,fn){windowListeners.get(type)?.delete(fn);}};
 window.parent=window;
 globalThis.window=window;globalThis.location={origin:'http://game.test',href:'http://game.test/'};
 globalThis.document.createElement=()=>({contentWindow:{postMessage(){}},style:{},dataset:{},setAttribute(){},addEventListener(){},focus(){},remove(){}});
 globalThis.document.body={appendChild(){}};
 const dispatch=event=>(windowListeners.get('message')||[]).forEach(fn=>fn(event));
 const {startBackgroundMission,setMenuMusicStopper}=await import('../dist/mission-handoff.js?zero-fade-test');
 let parentFade=null,frameFade=null;
 setMenuMusicStopper(fade=>{parentFade=fade;});
 const handoff=startBackgroundMission('http://game.test/mission',{onMenuMusicStop:fade=>{frameFade=fade;}});
 const source=handoff.frame.contentWindow;
 dispatch({origin:location.origin,source,data:{type:'crossfire-stop-menu-music',fade:0}});
 assert.equal(frameFade,0,'embedded mission stop preserves a zero-second fade');
 dispatch({origin:location.origin,source:window,data:{type:'crossfire-stop-menu-music',fade:0}});
 assert.equal(parentFade,0,'parent stop preserves a zero-second fade');
 dispatch({origin:location.origin,source,data:{type:'crossfire-return-to-missions'}});
 console.log('PASS zero-duration music stop survives mission handoff');
}

{
 // Regression: the mission-select handoff must also fade out the title's track (MissionMusic.menu), not only the plain menu score.
 const {readFileSync}=await import('node:fs');
 const src=readFileSync(new URL('../dist/evacuation-briefing.js',import.meta.url),'utf8');
 assert(/onMenuMusicStop:fade=>\{menuMusic\.stop\(fade\);MissionMusic\.stopMenu\(fade\);\}/.test(src),'handoff stops both the menu score and the title track');
 console.log('PASS mission handoff stops the title music as well as the menu score');
}
