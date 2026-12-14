// Seamless mission switch. Choosing another mission used to navigate the page, which cut the title music while the
// next scene loaded. Instead the mission loads in a hidden same-origin frame (flagged ?embed=1) while the title and
// its music keep running; when the frame reaches hero select it is revealed and the title is suspended. The frame
// tells us when its mission score takes over so the menu score can fade out.
const READY='crossfire-ready',STOP='crossfire-stop-menu-music';
export const embedded=()=>{try{return window.parent!==window&&new URLSearchParams(location.search).has('embed');}catch{return false;}};
export const signalReady=()=>{if(embedded())window.parent.postMessage({type:READY},location.origin);};
export const stopParentMenuMusic=(fade=1.2)=>{if(embedded())window.parent.postMessage({type:STOP,fade},location.origin);};
export function startBackgroundMission(url,{onReveal,onMenuMusicStop,timeout=90000}={}){
 if(embedded()||typeof document==='undefined')return false;
 const target=new URL(url,location.href);target.searchParams.set('embed','1');
 const frame=document.createElement('iframe');
 frame.className='mission-frame';frame.title='Mission';frame.setAttribute('allow','fullscreen; autoplay; gamepad');frame.allowFullscreen=true;
 frame.style.cssText='position:fixed;inset:0;width:100%;height:100%;border:0;z-index:2147483000;background:#0b1117;opacity:0;pointer-events:none';
 let done=false;
 const fallback=setTimeout(()=>{if(done)return;cleanup();location.assign(url);},timeout);
 const cleanup=()=>{done=true;clearTimeout(fallback);};
 const listener=event=>{
  if(event.origin!==location.origin||event.source!==frame.contentWindow||!event.data)return;
  if(event.data.type===READY&&!done){cleanup();frame.style.opacity='1';frame.style.pointerEvents='auto';window.__suspendRender=true;onReveal?.();frame.focus();}
  else if(event.data.type===STOP)onMenuMusicStop?.(+event.data.fade||1.2);
 };
 window.addEventListener('message',listener);
 frame.src=target.href;document.body.appendChild(frame);
 return true;
}
