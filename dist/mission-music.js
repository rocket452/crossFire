import {audioOptions} from './audio-options.js?v=legion-1';
// Looping background music for a mission. The file is optional: if it is missing or the browser blocks playback, the mission
// simply runs without it. Playback starts from the mission's start (a user gesture), fades out on completion and pauses while the
// page is hidden.
export class MissionMusic {
 // Menu music that outlives its screen (the opening title's track keeps playing through the hero menus): the next track that
 // starts anywhere fades it out, so it hands over to the mission's own music.
 static menu=null;
 // Fades out whatever menu track is still playing (called when a mission is actually deployed).
 static stopMenu(seconds=1.2){const m=MissionMusic.menu;MissionMusic.menu=null;m?.stop(seconds);}
 constructor(url,{volume=.5,loop=true}={}){this.url=url;this.volume=volume;this.loop=loop;this.audio=null;this.fade=null;this.wasPlaying=false;audioOptions.onChange(kind=>{if(kind==='music'&&this.audio&&!this.fade)this.audio.volume=this.level;});
  if(typeof document!=='undefined'&&document.addEventListener)document.addEventListener('visibilitychange',()=>this.visibility());}
 get level(){return this.volume*audioOptions.music;}
 ensure(){
  if(this.audio||typeof Audio==='undefined')return this.audio;
  const a=new Audio(this.url);a.loop=this.loop;a.preload='auto';a.volume=this.level;this.audio=a;return a;
 }
 // `fadeIn` (seconds) starts silent and swells to full volume (slowly at first, faster towards the end).
 // Returns the element's play() promise so callers can tell an autoplay block from a missing track.
 play({fadeIn=0}={}){
  if(MissionMusic.menu&&MissionMusic.menu!==this){const m=MissionMusic.menu;MissionMusic.menu=null;m.stop(1.2);}
  const a=this.ensure();if(!a)return;this.cancelFade();a.volume=fadeIn>0?0:this.level;
  const promise=a.play?.();promise?.catch?.(()=>{});this.wasPlaying=true;
  if(fadeIn>0){const t0=Date.now();this.fade=setInterval(()=>{const k=Math.min(1,(Date.now()-t0)/(fadeIn*1000));a.volume=this.level*k*k;if(k>=1)this.cancelFade();},50);}
  return promise;
 }
 // Stops and rewinds; with `seconds` the volume ramps down first.
 stop(seconds=0){
  const a=this.audio;this.wasPlaying=false;if(!a)return;this.cancelFade();
  const done=()=>{a.pause();a.currentTime=0;a.volume=this.level;};
  if(seconds<=0||a.paused){done();return;}
  const start=a.volume,t0=Date.now();
  this.fade=setInterval(()=>{const k=Math.min(1,(Date.now()-t0)/(seconds*1000));a.volume=start*(1-k);if(k>=1){this.cancelFade();done();}},50);
 }
 // Retries playback after a blocked autoplay (call from a user gesture).
 resume(){const a=this.audio;if(this.wasPlaying&&a?.paused)a.play?.()?.catch?.(()=>{});}
 cancelFade(){if(this.fade){clearInterval(this.fade);this.fade=null;}}
 visibility(){
  const a=this.audio;if(!a)return;
  if(document?.hidden)a.pause();else if(this.wasPlaying)a.play?.()?.catch?.(()=>{});
 }
}
