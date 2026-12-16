import {sfx} from './sfx.js?v=prio-2';
// Mission report: what the player did and a score for how quickly and cleanly they did it.
export const MISSION_SCORE=Object.freeze({
 clear:1000,perKill:50,
 // Speed bonus: full at or under fastSeconds, nothing at or over slowSeconds, linear between.
 speedMax:3000,fastSeconds:240,slowSeconds:900,
 // Low-damage bonus: halves for every `damageHalf` damage taken.
 careMax:3000,damageHalf:2400,
 // Completion time medals: finish at or under each time (seconds), checked gold first.
 medals:[['gold',240],['silver',480],['bronze',720]],
 grades:[['S',7000],['A',5500],['B',4000],['C',2500],['D',0]]
});
export class MissionStats{
 constructor(){this.reset();}
 reset(){this.started=false;this.startTime=0;this.endTime=0;this.kills=0;this.damageDealt=0;this.damageTaken=0;this.seen=new Set();this.done=false;this.checkpointRestarts=0;this.banked=0;}
 start(time){this.reset();this.started=true;this.startTime=time;}
 get active(){return this.started&&!this.done;}
 // Checkpoints: the run so far is saved when one is reached and carried across the reload when the player restarts from it.
 snapshot(time){return {seconds:Math.max(0,time-this.startTime),kills:this.kills,damageDealt:this.damageDealt,damageTaken:this.damageTaken,restarts:this.checkpointRestarts,banked:this.banked};}
 restore(s,time){if(!s)return;this.startTime=time-(s.seconds||0);this.kills=s.kills||0;this.damageDealt=s.damageDealt||0;this.damageTaken=s.damageTaken||0;this.checkpointRestarts=(s.restarts||0)+1;this.banked=s.banked||0;}
 kill(unit){if(!this.active||!unit||this.seen.has(unit))return;this.seen.add(unit);this.kills++;}
 dealt(amount){if(this.active&&amount>0)this.damageDealt+=amount;}
 taken(amount){if(this.active&&amount>0)this.damageTaken+=amount;}
 finish(time){if(!this.started||this.done)return null;this.done=true;this.endTime=time;return this.report();}
 get seconds(){return Math.max(0,(this.done?this.endTime:this.endTime||this.startTime)-this.startTime);}
 report(){const r=scoreMission({seconds:this.seconds,kills:this.kills,damageDealt:this.damageDealt,damageTaken:this.damageTaken});
  // A run that used a checkpoint is not an uninterrupted run: no completion-time medal.
  if(this.checkpointRestarts>0){r.checkpointRestarts=this.checkpointRestarts;r.medal=null;}return r;}
}
export const medalFor=(seconds,C=MISSION_SCORE)=>(C.medals.find(([,limit])=>seconds<=limit)||[null])[0];
export function scoreMission({seconds,kills,damageDealt,damageTaken},C=MISSION_SCORE){
 const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
 const speed=Math.round(C.speedMax*clamp(1-(seconds-C.fastSeconds)/(C.slowSeconds-C.fastSeconds),0,1));
 const care=Math.round(C.careMax*Math.pow(.5,Math.max(0,damageTaken)/C.damageHalf));
 const killPoints=kills*C.perKill,total=C.clear+killPoints+speed+care;
 const grade=C.grades.find(([,min])=>total>=min)[0];
 return {seconds,kills,damageDealt:Math.round(damageDealt),damageTaken:Math.round(damageTaken),points:{clear:C.clear,kills:killPoints,speed,care},total,grade,medal:medalFor(seconds,C)};
}
export const formatTime=s=>Math.floor(s/60)+':'+String(Math.floor(s%60)).padStart(2,'0');
// Damage dealt / taken at a glance: two bars scaled against each other, plus damage per minute and the dealt-to-taken ratio.
export function combatSummary(r){
 const dealt=r.damageDealt||0,taken=r.damageTaken||0,top=Math.max(dealt,taken,1),minutes=Math.max(r.seconds||0,1)/60;
 const ratio=taken>0?(dealt/taken).toFixed(1)+' : 1':dealt>0?'untouched':'—';
 const bar=(cls,label,value,per)=>`<div class="combat-row is-${cls}"><span class="combat-label">${label}</span><span class="combat-bar" role="img" aria-label="${label} ${value.toLocaleString()}"><i style="width:${Math.max(value>0?3:0,Math.round(value/top*100))}%"></i></span><b>${value.toLocaleString()}</b><small>${Math.round(per).toLocaleString()}/min</small></div>`;
 return `<section class="mission-report-combat" aria-label="Combat summary"><h3>Combat summary</h3>${bar('dealt','Damage dealt',dealt,dealt/minutes)}${bar('taken','Damage taken',taken,taken/minutes)}<p>Dealt-to-taken ratio <b>${ratio}</b></p></section>`;
}
export class MissionReport{
 constructor({host=document.body,title='Mission Report',onContinue,exitHref='?scene=battle'}={}){
  this.host=host;this.title=title;this.onContinue=onContinue;this.exitHref=exitHref;this.dialog=null;
 }
 // `r.defeat` ({penalty:.75,kept,lost}) turns it into the mission-loss report: the same breakdown, then the death penalty and the points kept,
 // with Restart / Quit instead of the victory footer (`onRestart`, `onQuit`).
 show(r,{onRestart,onRestartCheckpoint,checkpointLabel='',onQuit,continueLabel='Back to missions',tips='',onSpend,spendLabel='Spend Mission Points'}={}){
  this.hide();const lost=!!r.defeat;
  const d=document.createElement('dialog');d.className='evac-briefing mission-report';d.setAttribute('aria-labelledby','mission-report-title');
  const row=(label,value,pts)=>`<tr><th scope="row">${label}</th><td>${value}</td><td>${pts===undefined?'':'+'+pts.toLocaleString()}</td></tr>`;
  d.innerHTML=`<div class="evac-briefing-inner"><header><p class="evac-briefing-stage">${lost?'Mission failed':'Mission complete'}</p><h2 id="mission-report-title" tabindex="-1">${this.title}</h2></header>
   <div class="mission-report-grade" aria-label="Grade ${r.grade}"><strong>${r.grade}</strong><span>${r.total.toLocaleString()} points</span></div>
   <table class="mission-report-table"><tbody>
    ${row('Mission cleared','',r.points.clear)}
    ${row('Enemies defeated',r.kills,r.points.kills)}
    ${row('Completion time',`<span class="mission-medal${r.medal?' is-'+r.medal:''}"${r.medal?` title="${r.medal[0].toUpperCase()+r.medal.slice(1)} medal time"`:''}>${formatTime(r.seconds)}</span>`,r.points.speed)}
    ${row('Damage taken',r.damageTaken.toLocaleString()+'',r.points.care)}
    ${row('Damage dealt',r.damageDealt.toLocaleString())}
    ${lost?`<tr class="mission-report-penalty"><th scope="row">Death penalty</th><td>${Math.round(r.defeat.penalty*100)}% of the total</td><td>\u2212${r.defeat.lost.toLocaleString()}</td></tr><tr class="mission-report-kept"><th scope="row">Points kept</th><td></td><td>+${r.defeat.kept.toLocaleString()}</td></tr>`:''}
   </tbody></table>
   ${combatSummary(r)}
   <p class="mission-report-medals" aria-label="Completion time medals">Completion time: ${MISSION_SCORE.medals.map(([name,limit])=>`<span class="mission-medal is-${name}">${name[0].toUpperCase()+name.slice(1)} ≤ ${formatTime(limit)}</span>`).join(' · ')}</p>
   ${lost?`<p class="mission-report-bank"><b>+${r.defeat.kept.toLocaleString()}</b> mission points banked (${Math.round(r.defeat.penalty*100)}% death penalty).</p>`:''}
   ${!lost&&r.wallet!=null?`<p class="mission-report-bank"><b>+${r.banked.toLocaleString()}</b> mission points banked · ${r.wallet.toLocaleString()} total. Spend them to unlock variants and perks on the Hero Loadout screen.</p>`:''}
   ${lost?tips:''}
   ${r.checkpointRestarts?`<p class="mission-report-bank">Checkpoint restarts: <b>${r.checkpointRestarts}</b> · no completion-time medal. Restart the whole mission for an uninterrupted score.</p>`:''}
   <footer>${onSpend?`<button type="button" class="mission-report-spend" data-spend>${spendLabel}</button>`:''}${lost?`${onRestartCheckpoint?`<button type="button" data-checkpoint>Restart from checkpoint · ${checkpointLabel}</button>`:''}<button type="button" data-restart>${onRestartCheckpoint?'Restart entire mission':'Restart mission'}</button><button type="button" data-quit>Quit to mission select</button>`:`<button type="button" data-continue>${continueLabel}</button>`}</footer></div>`;
  d.addEventListener('cancel',e=>e.preventDefault());
  const on=(sel,fn)=>{const b=d.querySelector(sel);if(b)b.onclick=fn;};on('[data-continue]',()=>this.onContinue?.());on('[data-checkpoint]',()=>onRestartCheckpoint?.());on('[data-restart]',()=>(onRestart||this.onContinue)?.());on('[data-quit]',()=>onQuit?.());on('[data-spend]',()=>onSpend?.());
  this.host.append(d);this.dialog=d;d.showModal();
  sfx.play(lost?'missionDefeat':'missionVictory',{priority:true});
  d.querySelector('h2').focus();
  return d;
 }
 hide(){if(this.dialog){if(this.dialog.open)this.dialog.close();this.dialog.remove();this.dialog=null;}}
}
