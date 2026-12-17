import {sfx} from './sfx.js?v=legion-1';
import {audioOptions} from './audio-options.js?v=legion-1';
// A sound that plays while something is held (for example charging a punch) and fades out when it is let go.
// Cheap to call every frame: hold(true/false). Missing files or blocked playback are harmless.
export class HoldSound {
 constructor(url,{volume=.7,fadeSeconds=.15,loop=false,fallback,at}={}){
  Object.assign(this,{url,volume,fadeSeconds,loop,fallback,at});
  this.audio=null;this.on=false;this.fade=null;this.missing=false;
 }
 ensure(){
  if(this.audio||typeof Audio==='undefined')return this.audio;
  this.audio=new Audio(this.url);
  this.audio.addEventListener?.('error',()=>{
   this.missing=true;
   if(this.on)this.playFallback();
  },{once:true});
  this.audio.preload='auto';this.audio.loop=this.loop;
  return this.audio;
 }
 playFallback(){
  if(!this.fallback)return;
  const opts={at:this.at,volume:this.volume*.55};
  if(this.loop)sfx.loop(this,this.fallback,opts);
  else sfx.play(this.fallback,opts);
 }
 // `enabled` is the player's sound preference.
 hold(active,enabled=true){
  const want=!!active&&enabled!==false;
  if(want===this.on){
   if(want&&this.missing&&this.loop)this.playFallback();
   return;
  }
  this.on=want;
  if(this.missing){
   if(want)this.playFallback();
   else if(this.loop)sfx.stopLoop(this);
   return;
  }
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
