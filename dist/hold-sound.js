import {audioOptions} from './audio-options.js?v=r165x';
// A sound that plays while something is held (for example charging a punch) and fades out when it is let go.
// Cheap to call every frame: hold(true/false). Missing files or blocked playback are harmless.
export class HoldSound {
 constructor(url,{volume=.7,fadeSeconds=.15,loop=false}={}){this.url=url;this.volume=volume;this.fadeSeconds=fadeSeconds;this.loop=loop;this.audio=null;this.on=false;this.fade=null;}
 ensure(){if(!this.audio&&typeof Audio!=='undefined'){this.audio=new Audio(this.url);this.audio.preload='auto';this.audio.loop=this.loop;}return this.audio;}
 // `enabled` is the player's sound preference.
 hold(active,enabled=true){
  const want=!!active&&enabled!==false;
  if(want===this.on)return;this.on=want;
  if(want)this.start();else this.release();
 }
 start(){const a=this.ensure();if(!a)return;this.cancelFade();a.currentTime=0;a.volume=this.volume*audioOptions.sfx;a.play?.()?.catch?.(()=>{});}
 release(){
  const a=this.audio;if(!a)return;this.cancelFade();
  const start=a.volume,t0=Date.now(),done=()=>{a.pause();a.currentTime=0;a.volume=this.volume*audioOptions.sfx;};
  if(a.paused||this.fadeSeconds<=0){done();return;}
  this.fade=setInterval(()=>{const k=Math.min(1,(Date.now()-t0)/(this.fadeSeconds*1000));a.volume=start*(1-k);if(k>=1){this.cancelFade();done();}},25);
 }
 cancelFade(){if(this.fade){clearInterval(this.fade);this.fade=null;}}
}
