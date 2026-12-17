import {embedded} from './mission-handoff.js?v=r378x';
import {MissionMusic} from './mission-music.js?v=legion-1';
// Opening/menu score: starts as soon as the page loads (browsers may hold it until the first gesture) and keeps
// playing through the title, mission list, hero select and loadout. A mission calls menuMusic.stop() when its own
// score takes over.
const TRACK='./audio/title-theme.mp3?v=1';
const GESTURES=['pointerdown','keydown','touchstart'];
// Not gestures, but each is a moment a blocked score can succeed (tab shown, window focused, page restored).
const WAKES=['focus','visibilitychange','pageshow'];
class MenuMusic {
 constructor(){
  this.music=new MissionMusic(TRACK,{volume:.42});
  this.active=false;this.started=false;this.listening=false;
  this.gesture=()=>this.attempt();
  if(typeof document==='undefined'||!document.addEventListener)return;
  // A missing track should stay quiet instead of retrying on every later click.
  const audio=this.music.ensure();
  audio?.addEventListener?.('error',()=>this.giveUp());
 }
 get playing(){return this.active&&this.started;}
 // Held during page boot after a quit so no start() call can bring the theme back; released once boot finishes.
 hold(on){this.held=on;}
 start(){
  if(this.active||this.held||embedded())return;   // a mission loading in the background must not restart the title score
  // The title already owns this track (MissionMusic.menu): a second copy would play the theme twice.
  const owner=MissionMusic.menu;if(owner?.audio&&!owner.audio.paused)return;
  this.active=true;this.started=false;
  this.attempt();
 }
 attempt(){
  if(!this.active)return;
  const promise=this.music.play();
  if(!promise?.then){this.started=true;this.listen(false);return;}
  promise.then(()=>{if(!this.active)return;this.started=true;this.listen(false);},
   error=>{if(!this.active)return;this.started=false;
    // An autoplay block clears on the next gesture; an unsupported/missing source never will.
    if(error?.name==='NotSupportedError')this.giveUp();else this.listen(true);});
 }
 // Autoplay policies block sound until a gesture: retry on the next click, tap or key press.
 listen(on){
  if(this.listening===on||typeof document==='undefined'||!document.addEventListener)return;
  this.listening=on;
  for(const type of GESTURES)on
   ?document.addEventListener(type,this.gesture,{capture:true,passive:true})
   :document.removeEventListener(type,this.gesture,{capture:true,passive:true});
  if(typeof window!=='undefined'&&window.addEventListener)for(const type of WAKES)on?window.addEventListener(type,this.gesture):window.removeEventListener(type,this.gesture);
 }
 giveUp(){this.active=false;this.started=false;this.listen(false);this.music.stop();}
 stop(seconds=0){this.active=false;this.started=false;this.listen(false);this.music.stop(seconds);}
}
export const menuMusic=new MenuMusic();
