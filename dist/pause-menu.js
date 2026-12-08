import {audioOptionsHtml,bindAudioOptions} from './audio-options.js?v=r167x';
import {barFor,statLine,esc} from './action-bar.js?v=r167x';
// Escape during a mission opens this pause menu: Resume, or Quit (with a confirmation). The game is paused while it is open.
// Native <dialog> so the rest of the page's "a dialog is open" guards already hold the controls still.
export class PauseMenu {
 constructor({heroId=()=>null,loadout=()=>null,canOpen=()=>true,onOpen=()=>{},onClose=()=>{},onQuit=()=>{},mount=document.body}){
  Object.assign(this,{heroId,loadout,canOpen,onOpen,onClose,onQuit,confirming:false});
  const d=this.dialog=document.createElement('dialog');d.className='pause-menu';d.setAttribute('aria-labelledby','pause-menu-title');
  d.addEventListener('cancel',e=>{e.preventDefault();this.escape();});
  d.addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();if(!e.repeat)this.escape();}});
  d.addEventListener('click',e=>{const a=e.target.closest?.('[data-pause]')?.dataset.pause;if(!a)return;if(a==='resume')this.close();else if(a==='quit')this.render(true);else if(a==='back')this.render(false);else if(a==='confirm'){this.close(true);this.onQuit();}});
  mount.append(d);
 }
 get isOpen(){return this.dialog.open;}
 // The player's abilities, highlighted and hoverable while paused: hovering (or focusing) one fills the description panel.
 abilitiesHtml(){
  const id=this.heroId?.(),bar=id&&barFor(id,this.loadout?.(id));if(!bar)return '';
  const slots=bar.slots.map((a,i)=>'<button type="button" class="pa-slot" data-ability="'+i+'" aria-label="'+esc(a.name+' ('+a.key+')')+'"><span class="pa-sym">'+esc(a.symbol)+'</span><kbd>'+esc(a.key)+'</kbd></button>').join('');
  return '<div class="pause-abilities" data-hero="'+id+'"><p class="pause-eyebrow">'+esc(bar.label)+' ABILITIES</p><div class="pa-slots">'+slots+'</div>'+(bar.passives?.length?'<p class="pa-passive">Passive: '+esc(bar.passives.join(' + '))+'</p>':'')+'<div class="pa-desc" aria-live="polite"><em>Hover an ability to read what it does.</em></div></div>';
 }
 bindAbilities(){
  const id=this.heroId?.(),bar=id&&barFor(id,this.loadout?.(id)),desc=this.dialog.querySelector('.pa-desc');if(!bar||!desc)return;
  const show=i=>{const a=bar.slots[i];desc.innerHTML='<b>'+esc(a.name)+'</b> <kbd>'+esc(a.key)+'</kbd>'+(a.tip?'<p>'+esc(a.tip)+'</p>':'')+statLine(id,a);};
  for(const el of this.dialog.querySelectorAll('.pa-slot')){const i=Number(el.dataset.ability);el.addEventListener('pointerenter',()=>show(i));el.addEventListener('focus',()=>show(i));}
 }
 render(confirming){
  this.confirming=confirming;
  this.dialog.innerHTML=confirming
   ?`<div class="pause-card"><p class="pause-eyebrow">QUIT MISSION</p><h2 id="pause-menu-title">Quit this mission?</h2><p>Your progress in this mission will be lost.</p><div class="pause-actions"><button type="button" data-pause="confirm" class="danger">Quit mission</button><button type="button" data-pause="back" autofocus>Keep playing</button></div></div>`
   :`<div class="pause-card"><p class="pause-eyebrow">PAUSED</p><h2 id="pause-menu-title">Mission paused</h2>${this.abilitiesHtml()}${audioOptionsHtml()}<div class="pause-actions"><button type="button" data-pause="resume" autofocus>Resume</button><button type="button" data-pause="quit">Quit mission</button></div><p class="pause-hint"><kbd>Esc</kbd> resumes</p></div>`;
  bindAudioOptions(this.dialog);if(!confirming)this.bindAbilities();
  this.dialog.querySelector('[autofocus]')?.focus();
 }
 // Escape: back out of the confirmation first, then resume.
 escape(){if(this.confirming)this.render(false);else this.close();}
 open(){if(this.isOpen||!this.canOpen())return false;this.render(false);this.dialog.showModal();this.dialog.querySelector('[autofocus]')?.focus();this.onOpen();return true;}
 close(quitting=false){if(!this.isOpen)return;this.dialog.close();this.onClose({quitting});}
}
