// "You won" screen after the final mission: congratulations and thanks, then (when the feedback Sheet is set up) a short survey whose
// answers go to the Sheet's Survey tab. Opened from battle.js when the final mission's report is dismissed after a win.
// Without FEEDBACK_ENDPOINT (public main) only the congratulations and a Back to missions button are shown. After one survey has been
// sent it is not offered again, so replaying the last mission only shows the congratulations. Questions live in feedback-core.js.
// Setup and what the Sheet records: source/FEEDBACK.md.
import {telemetry} from './telemetry.js?v=r235x';
import {SURVEY_QUESTIONS,KEYS,LIMITS,makeId} from './feedback-core.js?v=r235x';

const SENT_WITH='Sent with your answers: hero, difficulty, game state and browser. Contact details are only included if you add them.';
const make=(tag,className,html)=>{const e=document.createElement(tag);if(className)e.className=className;if(html!==undefined)e.innerHTML=html;return e;};
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function surveyAnswered(){try{return localStorage.getItem(KEYS.surveyDone)==='1';}catch{return false;}}
function loadStyles(){
 if(document.querySelector('link[data-final-thanks]'))return;
 const link=make('link');link.rel='stylesheet';link.dataset.finalThanks='';link.href=new URL('final-thanks.css?v=r235x',import.meta.url).href;document.head.append(link);
}

function questionHTML(q,heroes){
 if(q.type==='text')return `<label class="ft-q ft-text-q${q.id==='change'?' ft-first':''}"><span class="ft-label">${esc(q.label)}</span><textarea class="ft-text" data-text="${q.id}" maxlength="${LIMITS.surveyText}" rows="${q.id==='change'?3:2}" placeholder="${esc(q.placeholder||'')}" aria-label="${esc(q.label)}"></textarea></label>`;
 if(q.type==='scale')return `<fieldset class="ft-q"><legend>${esc(q.label)}</legend><div class="ft-scale" role="group" aria-label="${esc(q.label)}">${[1,2,3,4,5].map(n=>`<button type="button" data-q="${q.id}" data-v="${n}" aria-pressed="false" aria-label="${n} of 5">${n}</button>`).join('')}</div><div class="ft-scale-ends" aria-hidden="true"><span>${esc(q.low||'')}</span><span>${esc(q.high||'')}</span></div></fieldset>`;
 const options=q.dynamic==='heroes'?heroes.map(h=>({id:h.id,label:h.name})):q.options||[];
 if(!options.length)return '';
 return `<fieldset class="ft-q"><legend>${esc(q.label)}</legend><div class="ft-chips" role="group" aria-label="${esc(q.label)}">${options.map(o=>`<button type="button" data-q="${q.id}" data-v="${esc(o.id)}" aria-pressed="false">${esc(o.label)}</button>`).join('')}</div></fieldset>`;
}

// heroes: [{id,name}] for the favorite-hero question. snapshot: telemetry.snapshot() taken by the caller (game state at the win).
// onDone runs when the tester sends or skips (battle.js goes back to the mission list).
export function showFinalThanks({host=document.body,heroes=[],snapshot=null,missionName='',onDone=()=>{}}={}){
 loadStyles();
 const survey=telemetry.configured&&!surveyAnswered(),answers={},noteId=makeId(Math.random,12);
 let busy=false,finished=false;
 const d=make('dialog','evac-briefing final-thanks');d.setAttribute('aria-labelledby','final-thanks-title');
 d.innerHTML=`<div class="evac-briefing-inner">
  <header><p class="evac-briefing-stage">${esc(missionName?missionName+' · complete':'Mission complete')}</p><h2 id="final-thanks-title" tabindex="-1">Congratulations, you won!</h2></header>
  <p class="evac-briefing-lead final-thanks-lead">You finished every mission in this build. Thanks for playing my game!</p>
  ${survey?`<p class="final-thanks-ask">One favor: a minute of questions helps me decide what to build next. Everything is optional.</p>
  <form class="ft-form" novalidate>${SURVEY_QUESTIONS.map(q=>questionHTML(q,heroes)).join('')}
   <button type="button" class="ft-link" data-contact-toggle aria-expanded="false">Add contact (optional)</button>
   <input class="ft-contact" type="text" maxlength="${LIMITS.contact}" placeholder="Email or handle, only if you want a reply" aria-label="Contact (optional)" autocomplete="off" hidden>
   <p class="ft-fine">${SENT_WITH}</p></form>`:''}
  <p class="ft-status" role="status" aria-live="polite"></p>
  <footer>${survey?'<button type="button" data-send>Send answers</button><button type="button" class="secondary" data-skip>Skip</button>':'<button type="button" data-skip>Back to missions</button>'}</footer></div>`;
 const $=s=>d.querySelector(s),status=$('.ft-status'),sendButton=$('[data-send]'),contact=$('.ft-contact');
 const say=m=>{status.textContent=m;};
 const finish=()=>{if(finished)return;finished=true;try{d.close();}catch{}d.remove();onDone();};
 const submit=async()=>{
  if(busy||!survey)return;
  if(!Object.values(answers).some(v=>String(v).trim())){say('Answer at least one question, or tap Skip.');return;}
  busy=true;sendButton.disabled=true;say('Sending…');
  let result;
  try{result=await telemetry.sendSurvey({id:noteId,answers,contact:contact.hidden?'':contact.value},snapshot);}catch{result={ok:false,reason:'network'};}
  busy=false;sendButton.disabled=false;
  if(result.ok){try{localStorage.setItem(KEYS.surveyDone,'1');}catch{}say('Thank you! Your answers were sent.');setTimeout(finish,1300);}
  else if(result.reason==='network')say("Couldn't send right now. Try again, or tap Skip and it will retry next time.");
  else if(result.reason==='empty')say('Answer at least one question, or tap Skip.');
  else say('The survey is not set up in this build.');
 };
 // Every key stays in this dialog: nothing typed here may reach the game's key handlers. Enter in a text box moves to the next one
 // (Shift+Enter adds a line); Enter in the last one sends.
 d.addEventListener('keydown',e=>{
  e.stopPropagation();
  if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing&&(e.target.matches?.('.ft-text')||e.target===contact)){
   e.preventDefault();
   const fields=[...d.querySelectorAll('.ft-text,.ft-contact')].filter(f=>!f.hidden),next=fields[fields.indexOf(e.target)+1];
   if(next)next.focus();else submit();
  }
 });
 d.addEventListener('keyup',e=>e.stopPropagation());d.addEventListener('keypress',e=>e.stopPropagation());
 d.addEventListener('cancel',e=>e.preventDefault());
 d.addEventListener('input',e=>{const id=e.target?.dataset?.text;if(id){if(e.target.value.trim())answers[id]=e.target.value;else delete answers[id];}});
 d.addEventListener('click',e=>{
  const b=e.target.closest?.('button');if(!b)return;
  if(b.dataset.q){
   const id=b.dataset.q,v=b.dataset.v,on=answers[id]!==v;
   if(on)answers[id]=v;else delete answers[id];
   for(const x of d.querySelectorAll(`[data-q="${id}"]`))x.setAttribute('aria-pressed',String(on&&x.dataset.v===v));
  }
  else if('contactToggle' in b.dataset){const show=contact.hidden;contact.hidden=!show;b.setAttribute('aria-expanded',String(show));if(show)contact.focus();}
  else if('send' in b.dataset)submit();
  else if('skip' in b.dataset)finish();
 });
 host.append(d);
 try{telemetry.hooks.onOpen();}catch{}
 try{document.exitPointerLock?.();}catch{}
 d.showModal();$('h2').focus();
 return{dialog:d,close:finish,survey};
}
