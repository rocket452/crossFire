// In-game feedback box and the anonymous play-data notice. Logic lives in feedback-core.js and telemetry.js; setup in source/FEEDBACK.md.
// Everything here is skipped while FEEDBACK_ENDPOINT (feedback-config.js) is empty, so public main shows nothing and collects nothing.
//  - A small "Feedback" tab on the right edge. Click it, type, press Enter.
//  - "Send feedback" is also added to the pause menu, the Options dialog, the mission briefing and the mission report (the pause
//    menu and Options also get a "Play data" on/off switch), because a modal
//    dialog makes the rest of the page unclickable and the pointer is locked during play.
//  - The box is a native <dialog>, like the pause menu, so the game's "a dialog is open" guards hold the controls still; battle.js
//    pauses the simulation and releases the pointer through telemetry.setHooks().
import {telemetry,startTelemetry} from './telemetry.js?v=r235x';
import {CATEGORIES,COOLDOWN_MS,Cooldown,KEYS,LIMITS,NOTICE_TEXT,SENT_WITH_TEXT,makeId} from './feedback-core.js?v=r235x';

const LABELS={bug:'Bug',balance:'Balance',idea:'Idea',other:'Other'};
const PAUSE_HOSTS='dialog.pause-menu .pause-actions, dialog.options-dialog .pause-actions',BRIEF_HOSTS='dialog.evac-briefing:not(.final-thanks) .evac-briefing-inner';
const readJSON=key=>{try{return JSON.parse(localStorage.getItem(key)||'null');}catch{return null;}};
const make=(tag,className,html)=>{const e=document.createElement(tag);if(className)e.className=className;if(html!==undefined)e.innerHTML=html;return e;};

// Browser and graphics details that help with performance reports.
function environment(){
 const g=readJSON('crossfire.graphics')||{};let quality='';try{quality=localStorage.getItem('crossfire.quality')||'';}catch{}
 return{userAgent:navigator.userAgent,viewport:`${innerWidth}x${innerHeight}`,pixelRatio:devicePixelRatio,quality,
  graphics:{antialias:g.antialias!==false,reflections:g.reflections!==false,sharpShadows:g.sharpShadows!==false}};
}

class FeedbackPanel{
 constructor(){
  this.cooldown=new Cooldown(COOLDOWN_MS);this.snapshot=null;this.noteId='';this.opener=null;this.busy=false;this.category='';this.rating='';
  this.button=make('button','feedback-button','<span aria-hidden="true">✎</span><b>Feedback</b>');
  this.button.type='button';this.button.setAttribute('aria-haspopup','dialog');this.button.setAttribute('aria-label','Send feedback');this.button.dataset.feedbackOpen='';
  const d=this.dialog=make('dialog','feedback-dialog');d.setAttribute('aria-labelledby','feedback-title');
  d.innerHTML=`<div class="pause-card feedback-card">
   <p class="pause-eyebrow">FEEDBACK</p><h2 id="feedback-title">Tell me what you think</h2>
   <textarea class="feedback-text" maxlength="${LIMITS.note}" rows="4" aria-label="Your feedback" placeholder="What worked, what didn't, what broke? Press Enter to send."></textarea>
   <div class="feedback-extras">
    <div class="feedback-rating" role="group" aria-label="Rating"><button type="button" data-rate="up" aria-pressed="false" aria-label="Thumbs up">👍</button><button type="button" data-rate="down" aria-pressed="false" aria-label="Thumbs down">👎</button></div>
    <div class="feedback-chips" role="group" aria-label="Category">${CATEGORIES.map(c=>`<button type="button" data-category="${c}" aria-pressed="false">${LABELS[c]}</button>`).join('')}</div>
   </div>
   <button type="button" class="feedback-link" data-contact-toggle aria-expanded="false">Add contact (optional)</button>
   <input class="feedback-contact" type="text" maxlength="${LIMITS.contact}" placeholder="Email or handle, only if you want a reply" aria-label="Contact (optional)" autocomplete="off" hidden>
   <input class="feedback-hp" type="text" name="website" tabindex="-1" autocomplete="off" aria-hidden="true">
   <p class="feedback-sent-with">${SENT_WITH_TEXT}</p>
   <p class="feedback-status" role="status" aria-live="polite"></p>
   <div class="pause-actions feedback-actions"><button type="button" data-feedback-send>Send</button><button type="button" data-feedback-cancel>Cancel</button></div>
  </div>`;
  const $=s=>d.querySelector(s);
  this.text=$('.feedback-text');this.contact=$('.feedback-contact');this.hp=$('.feedback-hp');this.status=$('.feedback-status');this.sendButton=$('[data-feedback-send]');
  // Keep every key inside the box: nothing typed here may reach the game's own key handlers.
  d.addEventListener('keydown',e=>{
   e.stopPropagation();
   if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing&&(e.target===this.text||e.target===this.contact)){e.preventDefault();this.submit();}
  });
  d.addEventListener('keyup',e=>e.stopPropagation());d.addEventListener('keypress',e=>e.stopPropagation());
  d.addEventListener('click',e=>{
   const t=e.target.closest?.('button');if(!t)return;
   if(t.dataset.rate){this.rating=this.rating===t.dataset.rate?'':t.dataset.rate;this.paint();}
   else if(t.dataset.category){this.category=this.category===t.dataset.category?'':t.dataset.category;this.paint();}
   else if('contactToggle' in t.dataset){this.showContact(this.contact.hidden);}
   else if('feedbackSend' in t.dataset)this.submit();
   else if('feedbackCancel' in t.dataset)this.close();
  });
  d.addEventListener('close',()=>{try{telemetry.hooks.onClose();}catch{}const back=this.opener&&this.opener.isConnected?this.opener:this.button;this.opener=null;try{back.focus();}catch{}});
 }
 mount(){document.body.append(this.button,this.dialog);}
 paint(){
  for(const b of this.dialog.querySelectorAll('[data-rate]'))b.setAttribute('aria-pressed',String(b.dataset.rate===this.rating));
  for(const b of this.dialog.querySelectorAll('[data-category]'))b.setAttribute('aria-pressed',String(b.dataset.category===this.category));
 }
 showContact(on){this.contact.hidden=!on;this.dialog.querySelector('[data-contact-toggle]').setAttribute('aria-expanded',String(on));if(on)this.contact.focus();}
 say(message){this.status.textContent=message;}
 open(){
  if(this.dialog.open)return;
  this.opener=document.activeElement;
  // The context is captured now, when the tester decides to write, not when they press send.
  this.snapshot=telemetry.snapshot();this.noteId=makeId(Math.random,12);
  this.text.value='';this.contact.value='';this.hp.value='';this.category='';this.rating='';this.showContact(false);this.paint();this.say('');
  try{telemetry.hooks.onOpen();}catch{}
  try{document.exitPointerLock?.();}catch{}
  this.dialog.showModal();this.text.focus();
 }
 close(){if(this.dialog.open)this.dialog.close();}
 async submit(){
  if(this.busy)return;
  if(!this.text.value.trim()){this.say('Type a note first.');this.text.focus();return;}
  if(this.hp.value){this.say('Thanks!');setTimeout(()=>this.close(),900);return;}
  if(!this.cooldown.ready()){this.say(`Please wait ${this.cooldown.remaining()} seconds before sending another.`);return;}
  this.busy=true;this.sendButton.disabled=true;this.say('Sending…');
  let result;
  try{result=await telemetry.sendFeedback({id:this.noteId,note:this.text.value,category:this.category,rating:this.rating,contact:this.contact.hidden?'':this.contact.value},this.snapshot);}
  catch{result={ok:false,reason:'network'};}
  this.busy=false;this.sendButton.disabled=false;
  if(result.ok){this.cooldown.mark();this.say('Thanks!');this.text.value='';setTimeout(()=>this.close(),900);}
  else if(result.reason==='network')this.say("Couldn't send. Try again.");
  else this.say('Feedback is not set up in this build.');
 }
}

// "Play data" switch, added to the volume/quality block shared by the Options dialog and the pause menu.
function playDataRow(){
 const row=make('label','audio-row feedback-playdata');
 const blocked=telemetry.browserOff;
 row.innerHTML=`<span>Play data</span><input type="checkbox" data-play-data aria-label="Share anonymous play data"${telemetry.enabled?' checked':''}${blocked?' disabled':''}>`;
 if(blocked)row.title="Your browser's Do Not Track setting is on, so no play data is collected.";
 else row.title='Anonymous play data helps improve the game. No names or personal details.';
 return row;
}
const hostsOf=(root,selector)=>[...(root.matches?.(selector)?[root]:[]),...root.querySelectorAll(selector)];
const feedbackLink=()=>{const b=make('button','feedback-inline');b.type='button';b.dataset.feedbackOpen='';b.textContent='Send feedback';return b;};
function inject(root){
 if(!root||root.nodeType!==1)return;
 for(const host of hostsOf(root,PAUSE_HOSTS))if(!host.querySelector('[data-feedback-open]'))host.append(feedbackLink());
 for(const host of hostsOf(root,BRIEF_HOSTS))if(!host.querySelector('[data-feedback-open]')){const row=make('div','feedback-inline-row');row.append(feedbackLink());host.append(row);}
 for(const block of hostsOf(root,'.audio-options'))if(!block.querySelector('[data-play-data]'))block.append(playDataRow());
}
// Dialogs fill themselves when they open, so watch each dialog (not the whole page, which the game updates every frame).
function watchDialogs(){
 const seen=new WeakSet();
 const watch=d=>{if(seen.has(d)||d.classList.contains('feedback-dialog'))return;seen.add(d);inject(d);new MutationObserver(list=>{for(const m of list)for(const n of m.addedNodes)inject(n);}).observe(d,{childList:true,subtree:true});};
 document.querySelectorAll('dialog').forEach(watch);
 new MutationObserver(list=>{for(const m of list)for(const n of m.addedNodes)if(n.nodeName==='DIALOG')watch(n);}).observe(document.body,{childList:true});
}

function showNotice(){
 let seen=false;try{seen=localStorage.getItem(KEYS.notice)==='1';}catch{}
 if(seen||!telemetry.enabled)return;
 const n=make('div','feedback-notice',`<p>${NOTICE_TEXT}</p><div><button type="button" data-notice-ok>OK</button><button type="button" data-notice-off>Turn off</button></div>`);
 n.setAttribute('role','region');n.setAttribute('aria-label','Play data notice');
 const done=()=>{try{localStorage.setItem(KEYS.notice,'1');}catch{}n.remove();};
 n.querySelector('[data-notice-ok]').onclick=done;
 n.querySelector('[data-notice-off]').onclick=()=>{telemetry.setPlayData(false);done();};
 document.body.append(n);
}

let panel=null,started=false;
export function initFeedback(){
 if(started||typeof document==='undefined'||!telemetry.configured)return false;
 started=true;
 telemetry.envProvider=environment;
 startTelemetry();
 const link=make('link');link.rel='stylesheet';link.href=new URL('feedback.css?v=r235x',import.meta.url).href;document.head.append(link);
 const run=()=>{
  panel=new FeedbackPanel();panel.mount();watchDialogs();showNotice();
  document.addEventListener('click',e=>{if(e.target.closest?.('[data-feedback-open]'))panel.open();});
  document.addEventListener('change',e=>{if(e.target.matches?.('[data-play-data]'))telemetry.setPlayData(e.target.checked);});
 };
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',run,{once:true});else run();
 return true;
}
export const openFeedback=()=>panel?.open();
