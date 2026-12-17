import {audioOptionsHtml,bindAudioOptions} from './audio-options.js?v=legion-1';
import {loadoutSummaryHtml} from './quick-loadout.js?v=legion-1';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
// Escape during a mission opens this pause menu: Resume, restart, or quit. The game is paused while it is open.
// Native <dialog> so the rest of the page's "a dialog is open" guards already hold the controls still.
export class PauseMenu {
 constructor({actionBar=()=>null,loadout=()=>null,canOpen=()=>true,onOpen=()=>{},onClose=()=>{},onQuit=()=>{},onRestart=()=>{},mount=document.body}){
  Object.assign(this,{actionBar,loadout,canOpen,onOpen,onClose,onQuit,onRestart,confirming:false});
  const d=this.dialog=document.createElement('dialog');d.className='pause-menu';d.setAttribute('aria-labelledby','pause-menu-title');
  d.addEventListener('cancel',e=>{e.preventDefault();this.escape();});
  d.addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();if(!e.repeat)this.escape();}});
  d.addEventListener('click',e=>{const a=e.target.closest?.('[data-pause]')?.dataset.pause;if(!a)return;if(a==='resume')this.close();else if(a==='quit')this.render(true);else if(a==='restart')this.confirmRestart();else if(a==='back')this.render(false);else if(a==='confirm'){this.close(true);this.onQuit();}});
  const restart=this.restartDialog=document.createElement('dialog');restart.className='pause-confirm';restart.setAttribute('aria-labelledby','restart-confirm-title');
  restart.innerHTML='<div class="pause-card"><p class="pause-eyebrow">RESTART MISSION</p><h2 id="restart-confirm-title">Restart this mission?</h2><p>Your progress in this mission will be lost.</p><div class="pause-actions"><button type="button" class="danger" data-restart-confirm>Restart mission</button><button type="button" data-restart-cancel autofocus>Keep playing</button></div></div>';
  restart.addEventListener('cancel',e=>{e.preventDefault();e.stopPropagation();this.cancelRestart();});
  restart.addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();if(!e.repeat)this.cancelRestart();}});
  restart.addEventListener('click',e=>{const a=e.target.closest?.('[data-restart-confirm],[data-restart-cancel]');if(!a)return;if(a.matches('[data-restart-confirm]'))this.confirmRestartMission();else this.cancelRestart();});
  mount.append(d);
  mount.append(restart);
 }
 get isOpen(){return this.dialog.open;}
 // The live action bar rides inside the dialog (the top layer makes everything else inert) so it stays visible and hoverable.
 dockBar(){const el=this.actionBar()?.el;if(!el||el.hidden)return;if(!this.home){this.home={el,parent:el.parentNode,next:el.nextSibling};}this.dialog.append(el);el.classList.add('is-paused');}
 undockBar(){const h=this.home;if(!h)return;h.el.classList.remove('is-paused');h.parent.insertBefore(h.el,h.next&&h.next.parentNode===h.parent?h.next:null);this.home=null;}
 // Side panel: the equipped kit (hotkeys and short descriptions), taken from the quick-loadout values.
 sideHtml(){try{const l=this.loadout();return l?.build?loadoutSummaryHtml(l.hero,l.build,esc):'';}catch{return '';}}
 render(confirming){
  this.confirming=confirming;
  this.dialog.innerHTML=confirming
   ?`<div class="pause-card"><p class="pause-eyebrow">QUIT MISSION</p><h2 id="pause-menu-title">Quit this mission?</h2><p>Your progress in this mission will be lost.</p><div class="pause-actions"><button type="button" data-pause="confirm" class="danger">Quit mission</button><button type="button" data-pause="back" autofocus>Keep playing</button></div></div>`
   :`<div class="pause-card"><p class="pause-eyebrow">PAUSED</p><h2 id="pause-menu-title">Mission paused</h2>${audioOptionsHtml()}<div class="pause-actions"><button type="button" data-pause="resume" autofocus>Resume</button><button type="button" data-pause="restart">Restart mission</button><button type="button" data-pause="quit">Quit mission</button></div><p class="pause-hint"><kbd>Esc</kbd> resumes</p></div>${this.sideHtml()}`;
  bindAudioOptions(this.dialog);if(this.dialog.open)this.dockBar();
  this.dialog.querySelector('[autofocus]')?.focus();
 }
 // Escape: back out of the confirmation first, then resume.
 escape(){if(this.confirming)this.render(false);else this.close();}
 confirmRestart(){if(!this.isOpen||this.restartDialog.open)return;this.restartDialog.showModal();this.restartDialog.querySelector('[data-restart-cancel]')?.focus();}
 cancelRestart(){if(!this.restartDialog.open)return;this.restartDialog.close();this.dialog.querySelector('[data-pause="restart"]')?.focus();}
 confirmRestartMission(){if(this.restartDialog.open)this.restartDialog.close();this.close(true);this.onRestart();}
 open(){if(this.isOpen||!this.canOpen())return false;this.render(false);this.dialog.showModal();this.dockBar();this.dialog.querySelector('[autofocus]')?.focus();this.onOpen();return true;}
 close(quitting=false){if(!this.isOpen)return;if(this.restartDialog.open)this.restartDialog.close();this.dialog.close();this.undockBar();this.onClose({quitting});}
}
