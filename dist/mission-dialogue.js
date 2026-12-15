import {MISSION_DIALOGUE_LINES} from './mission-dialogue-lines.js?v=mission2-shield-dialogue-1';

const DEFAULT_SECONDS=5.5;
const PORTRAITS=Object.freeze({
 'UNIT 0417':'<svg class="mission-portrait mission-portrait--unit-0417" viewBox="0 0 64 64" aria-hidden="true"><rect width="64" height="64" rx="6" fill="#263346"/><path d="M9 64c2-14 11-21 23-21s21 7 23 21z" fill="#425e74"/><path d="M21 45l11 8 11-8 5 19H16z" fill="#68869a"/><path d="M20 31c0-11 5-17 12-17s12 6 12 17v6c0 8-6 13-12 13s-12-5-12-13z" fill="#d9a77f"/><path d="M17 29c0-13 6-21 15-21 8 0 15 7 15 20l-5-5-4-8-4 6-13 1z" fill="#b9c9d4"/><path d="M18 25h28v5H18z" fill="#718b9c"/><rect x="25" y="33" width="4" height="2" rx="1" fill="#27333d"/><rect x="36" y="33" width="4" height="2" rx="1" fill="#27333d"/><path d="M29 41q3 2 6 0" fill="none" stroke="#8f574e" stroke-width="1.5"/></svg>',
 'UNIT 0262':'<svg class="mission-portrait mission-portrait--unit-0262" viewBox="0 0 64 64" aria-hidden="true"><rect width="64" height="64" rx="6" fill="#16303a"/><path d="M12 64c2-14 10-20 20-20s18 6 20 20z" fill="#2c4a3f"/><circle cx="32" cy="30" r="12" fill="#e0b48c"/><path d="M18 28c0-12 7-18 14-18s14 6 14 18c-5-5-9-6-14-6s-9 1-14 6z" fill="#3f5f4a"/><rect x="17" y="26" width="30" height="4" rx="2" fill="#2c4a3f"/><rect x="25" y="32" width="4" height="2" rx="1" fill="#1d2a2e"/><rect x="35" y="32" width="4" height="2" rx="1" fill="#1d2a2e"/><path d="M28 39q4 4 8 0" fill="none" stroke="#87584a" stroke-width="1.5"/></svg>',
 SUPERVISOR:'<svg class="mission-portrait mission-portrait--supervisor" viewBox="0 0 64 64" aria-hidden="true"><rect width="64" height="64" rx="6" fill="#202830"/><path d="M9 20h46v31H9z" fill="#384650" stroke="#91a2ae" stroke-width="2"/><path d="M16 26h32v19H16z" fill="#101a22"/><path d="M20 34h7m10 0h7" stroke="#a8eaff" stroke-width="3" stroke-linecap="round"/><path d="M23 40q9 7 18 0" fill="none" stroke="#8bc9d9" stroke-width="2"/><path d="M26 52v5m12-5v5M20 58h24" stroke="#9eacb5" stroke-width="2"/></svg>',
 PYROCLAST:'<svg class="mission-portrait mission-portrait--pyroclast" viewBox="0 0 64 64" aria-hidden="true"><rect width="64" height="64" rx="6" fill="#2a0d06"/><path d="M32 6c8 10 17 16 17 28a17 17 0 0 1-34 0c0-8 5-12 8-20 2 6 4 8 9 8-2-6 0-12 0-16z" fill="#ff5a1f"/><path d="M32 30c4 5 7 8 7 13a7 7 0 0 1-14 0c0-4 3-6 4-10 1 3 2 4 3 4-1-3 0-5 0-7z" fill="#ffd27a"/></svg>'
});
const SPEAKERS=new Set(['UNIT 0417','UNIT 0262','SUPERVISOR','PYROCLAST']);

export class MissionDialogue{
 constructor({host=null,onLine=()=>{}}={}){this.host=host;this.onLine=onLine;this.element=null;this.remaining=0;this.queue=[];this.queueElapsed=0;this.history=[];this.skippable=false;
  // After a mission is over (the owning mission sets `skippable`) any key or click moves on to the next line, or closes the last one.
  if(typeof window!=='undefined'&&window.addEventListener){const go=e=>{if(this.skippable&&this.element&&!e.repeat)this.skip();};window.addEventListener('keydown',go);window.addEventListener('pointerdown',go);}}
 skip(){
  if(this.queueIndex<this.queue.length){this.queueElapsed=Math.max(this.queueElapsed,this.nextAt);this.advanceQueue();return true;}
  if(this.element){this.element.remove();this.element=null;this.remaining=0;return true;}
  return false;
 }
 show({speaker='UNIT 0262',text='',seconds=DEFAULT_SECONDS}={}){
  const who=SPEAKERS.has(speaker)?speaker:'UNIT 0262';this.history.push({speaker:who,text,seconds});this.onLine({speaker:who,text,seconds});
  if(typeof document==='undefined'||!document.createElement)return;
  const host=this.host||document.getElementById?.('viewport')||document.body;if(!host)return;
  const box=document.createElement('div');box.className='mission-dialogue mission-dialogue--'+who.toLowerCase().replaceAll(' ','-');box.setAttribute('role','status');box.setAttribute('aria-live','polite');
  const portrait=PORTRAITS[who];
  box.innerHTML=portrait+'<div><b></b><p></p></div>';box.querySelector('b').textContent=who;box.querySelector('p').textContent=text;
  this.element?.remove();host.append(box);this.element=box;this.remaining=Math.max(0,Number.isFinite(seconds)?seconds:DEFAULT_SECONDS);
 }
 play(lines=[]){this.queue=lines.map(line=>({...line,delay:Math.max(0,line.delay||0)}));this.queueElapsed=0;this.nextAt=this.queue.length?this.queue[0].delay:Infinity;this.queueIndex=0;this.advanceQueue();}
 advanceQueue(){while(this.queueIndex<this.queue.length&&this.queueElapsed+1e-9>=this.nextAt){const line=this.queue[this.queueIndex++];this.show(line);if(this.queueIndex<this.queue.length)this.nextAt+=this.queue[this.queueIndex].delay;else this.nextAt=Infinity;}}
 update(dt){if(!(dt>0))return;this.queueElapsed+=dt;if(this.element){this.remaining-=dt;if(this.remaining<=0){this.element.remove();this.element=null;this.remaining=0;}}this.advanceQueue();}
 clear(){this.element?.remove();this.element=null;this.remaining=0;this.queue=[];this.queueIndex=0;this.queueElapsed=0;this.nextAt=Infinity;}
 static lines(...ids){return ids.map(id=>MISSION_DIALOGUE_LINES[id]);}
 static line(id,extra={}){return{...MISSION_DIALOGUE_LINES[id],...extra};}
}
export {MISSION_DIALOGUE_LINES};
