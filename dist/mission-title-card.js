export const GAME_TITLE='CRISIS ENGINE';

export function showMissionTitleCard({host=typeof document!=='undefined'?document.body:null,onDone=()=>{},seconds=5}={}){
 if(!host||typeof document==='undefined')return onDone();
 const card=document.createElement('div');card.className='mission-title-card';card.setAttribute('role','dialog');card.setAttribute('aria-label','Game title card');card.tabIndex=0;
 card.innerHTML='<div><b></b><p>Session still open.</p><small>Tap, click, or press Enter to continue</small></div>';card.querySelector('b').textContent=GAME_TITLE;host.append(card);
 let done=false;const finish=()=>{if(done)return;done=true;clearTimeout(timer);window.removeEventListener('keydown',key,true);card.removeEventListener('click',finish);card.remove();onDone();};
 const key=e=>{if(e.key!=='Enter'&&e.code!=='NumpadEnter')return;e.preventDefault();e.stopImmediatePropagation();finish();};
 window.addEventListener('keydown',key,true);card.addEventListener('click',finish);card.focus?.();const timer=setTimeout(finish,Math.max(0,seconds)*1000);return{element:card,skip:finish};
}
