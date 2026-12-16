// Keep mission and hero choice on the menu while a same-origin mission frame loads behind it.
const READY='crossfire-mission-ready',SELECT='crossfire-select-hero',HERO_READY='crossfire-hero-ready',STOP='crossfire-stop-menu-music',RETURN='crossfire-return-to-missions';
let receiveHero=null;
let stopMenuMusic=()=>{};
if(typeof window!=='undefined')window.addEventListener('message',event=>{
 if(event.origin!==location.origin||event.source!==window.parent||!event.data)return;
 if(event.data.type===SELECT){receiveHero?.(event.data.hero);return;}
 if(event.data.type===STOP)stopMenuMusic(Number.isFinite(+event.data.fade)?+event.data.fade:1.2);
});
export const embeddedMission=()=>{try{return window.parent!==window&&new URLSearchParams(location.search).has('embed');}catch{return false;}};
export function setHeroReceiver(callback){receiveHero=callback;}
export function setMenuMusicStopper(callback){stopMenuMusic=callback||(()=>{});}
export function signalMissionReady(){if(embeddedMission())window.parent.postMessage({type:READY},location.origin);}
export function signalHeroReady(){if(embeddedMission())window.parent.postMessage({type:HERO_READY},location.origin);}
export function stopParentMenuMusic(fade=1.2){if(embeddedMission())window.parent.postMessage({type:STOP,fade},location.origin);}
export function returnToMissionSelect(){
 if(!embeddedMission())return false;
 window.parent.postMessage({type:RETURN},location.origin);
 return true;
}
export function startBackgroundMission(url,{onReady,onReveal,onMenuMusicStop,onReturnToMissions,timeout=90000}={}){
 if(embeddedMission()||typeof document==='undefined')return null;
 const target=new URL(url,location.href);target.searchParams.set('embed','1');
 const frame=document.createElement('iframe');frame.className='mission-frame';frame.title='Loading selected mission';
 frame.setAttribute('allow','fullscreen; autoplay; gamepad');frame.allowFullscreen=true;
 frame.style.cssText='position:fixed;inset:0;width:100%;height:100%;border:0;z-index:2147483000;background:#0b1117;opacity:0;pointer-events:none';
 let ready=false,revealed=false,selected=null,closed=false,timer;
const finish=()=>{closed=true;clearTimeout(timer);window.removeEventListener('message',handle);window.__missionHandoff=null;};
 const reveal=()=>{if(revealed||!ready||!selected)return;revealed=true;clearTimeout(timer);frame.dataset.ready='true';window.__suspendRender=true;frame.style.opacity='1';frame.style.pointerEvents='auto';onReveal?.();frame.focus();};
 const choose=id=>{if(closed)return false;selected=id;if(ready)frame.contentWindow.postMessage({type:SELECT,hero:id},location.origin);return true;};
 const handle=event=>{
  if(event.origin!==location.origin||event.source!==frame.contentWindow||!event.data)return;
  if(event.data.type===READY){ready=true;frame.dataset.ready='true';onReady?.();if(selected)frame.contentWindow.postMessage({type:SELECT,hero:selected},location.origin);}
  else if(event.data.type===HERO_READY)reveal();
  else if(event.data.type===STOP){const fade=Number.isFinite(+event.data.fade)?+event.data.fade:1.2;if(onMenuMusicStop)onMenuMusicStop(fade);else stopMenuMusic(fade);}
  else if(event.data.type===RETURN){finish();frame.remove();window.__suspendRender=false;onReturnToMissions?.();}
 };
 window.addEventListener('message',handle);
 window.__missionHandoff={onMenuMusicStop};
 const fallback=()=>{if(closed)return;const next=new URL(target);next.searchParams.delete('embed');if(selected)next.searchParams.set('hero',selected);finish();location.assign(next.href);};
 timer=setTimeout(fallback,timeout);
 frame.addEventListener('error',fallback);
 frame.src=target.href;document.body.appendChild(frame);
 return{frame,choose,get ready(){return ready;},cancel:finish};
}
export const embedded=embeddedMission;
