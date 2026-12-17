import {controls} from './controls.js?v=legion-1';
import {LiberationUI,roundClock} from './liberation-ui.js?v=legion-1';
import {HEROES,ABILITIES,PASSIVES,LOADOUT_SLOTS,basicSlots,STATS,heroAbilities,heroPassives,abilityById,passiveById,masteryTiers} from './loadout-catalog.js?v=legion-1';
import {validateLoadout,loadoutComplete,debugAvailable,debugSettings,setDebug,debugInvincible} from './loadout-store.js?v=legion-1';
import {HEROES as ROSTER} from './hero-roster.js?v=r378x';
import {quickFeature,renderQuick,renderReview} from './quick-loadout.js?v=legion-1';
import {guideFor} from './hero-guide.js?v=hunt-1';
import {sfx} from './sfx.js?v=legion-1';
// City Liberation Loadout screens: the pre-deployment loadout builder and the in-mission HUD (no XP, credits, shop
// or upgrade drafts; the build, passive states and the mission's mastery instead).
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const HERO_ORDER=['volt','ninja','lux'];

export class LoadoutScreen{
 // testing: Combat Testing's builder (every variant and passive unlocked, no mastery, for the selected arena hero).
 // heroPicker: this screen also owns hero choice; otherwise the hero was chosen before it opened.
 constructor({store,inputMode,onDeploy,onBack=null,host=document.body,testing=false,heroPicker=false,mission=null,eyebrow='City Liberation Loadout · pre-deployment'}){
  Object.assign(this,{store,inputMode,onDeploy,onBack,host,testing,heroPicker,mission,eyebrow});this.drafts={};this.notice='';this.stage='build';this.tab='guide';this.rowOpen={};
  this.dialog=document.createElement('dialog');this.dialog.className='loadout-screen'+(testing?' is-testing':'');this.dialog.setAttribute('aria-labelledby','loadout-title');
  this.dialog.addEventListener('cancel',e=>{e.preventDefault();this.back();});
 }
 // `{spend:true,onDone}` opens the post-mission unlock screen; otherwise a mission screen starts on the read-only equipped-abilities review.
 open(hero=this.store.data.lastHero,{spend=false,onDone=null}={}){
  this.spend=spend;this.onDone=onDone;
  this.stage=this.heroPicker&&arguments.length===0?'heroes':'build';this.tab='guide';this.rowOpen={};this.pendingBuy=null;
  this.hero=HEROES[hero]?hero:'volt';this.notice='';
  if(this.mission){
   // Reports can bank points after the screen has been constructed.
   this.store.data=this.store.load();
   delete this.drafts[this.hero];
   this.home();
  }
  if(!this.dialog.isConnected)this.host.append(this.dialog);this.render();if(!this.dialog.open)this.dialog.showModal();
  this.dialog.querySelector('h2')?.focus();
 }
 openSpend(hero,onDone){this.open(hero,{spend:true,onDone});}
 home(){if(this.spend)this.setupQuick();else this.setupReview();}
 setupReview(){this.stage='review';this.pendingBuy=null;this.notice='';this.reviewOpen=null;}
 // Replace one equipped slot from the review screen; an invalid result is rolled back.
 swapSlot(kind,index,id){
  const before=structuredClone(this.draft()),d=this.draft();
  if(kind==='basic'){d.basics[index]=id;d.variants[id]??=this.defaultVariant(id);}
  else if(kind==='ultimate'){d.ultimate=id;d.variants[id]??=this.defaultVariant(id);}
  else d.passives=d.passives.map((x,n)=>n===index?id:x);
  if(!this.complete()){this.drafts[this.hero]=before;this.notice='That swap is not a valid build.';}
  else{const {loadout}=this.store.setLoadout(this.hero,d);this.drafts[this.hero]=loadout;this.reviewOpen=null;
   const a=abilityById(id)||passiveById(id);this.notice=(a?.name||'Slot')+' equipped';}
  this.render();}
 setupQuick(){
  this.stage='quick';this.pendingBuy=null;this.notice='';this.quickOffset=0;
  this.feature=quickFeature(this.store,this.hero,this.draft());
 }
 close(){if(this.dialog.open)this.dialog.close();this.dialog.remove();}
 // Back steps out one level: build -> hero selection (inside this screen when it owns hero choice), otherwise to the screen before it.
 back(){
  if(this.stage==='quick'&&this.pendingBuy){this.pendingBuy=null;this.render();return;}
  if(this.mission&&this.stage==='quick'&&!this.spend){this.setupReview();this.render();this.dialog.querySelector('h2')?.focus();return;}
  if(this.mission&&this.stage==='build'){
   const {loadout}=this.store.setLoadout(this.hero,this.draft());
   this.drafts[this.hero]=loadout;this.setupQuick();this.render();
   this.dialog.querySelector('[data-full]').focus();return;
  }
  if(this.stage==='build'&&this.heroPicker){if(this.complete())this.store.setLoadout(this.hero,this.draft());this.stage='heroes';this.notice='';this.pendingBuy=null;this.render();return;}this.close();this.onBack?.();}
 draft(hero=this.hero){return this.drafts[hero]??=structuredClone(this.store.loadout(hero));}
 // ---- selection rules (the UI never produces an invalid build; validateLoadout still guards deploy)
 toggleBasic(id){const d=this.draft();this.notice='';
  if(d.basics.includes(id)){d.basics=d.basics.filter(x=>x!==id);}
  else if(d.basics.length>=basicSlots(this.hero)){this.notice=['','One','Two','Three'][basicSlots(this.hero)]+' basic abilities at most. Remove one first.';}
  else{d.basics.push(id);d.variants[id]??=this.defaultVariant(id);}
  this.render();}
 setUltimate(id){const d=this.draft();d.ultimate=id;d.variants[id]??=this.defaultVariant(id);this.notice='';this.render();}
 setVariant(ability,variant){if(!this.store.variantUnlocked(this.hero,ability,variant)){if(this.canBuy())this.offer({type:'variant',ability,id:variant});return;}this.pendingBuy=null;this.draft().variants[ability]=variant;this.render();}
 // ---- mission points: a locked variant can be bought (click once to see the price, again to confirm)
 canBuy(){return !this.testing&&typeof this.store.buyVariant==='function';}
 price(item){return this.store.variantPrice(item.ability,item.id);}
 itemName(item){return abilityById(item.ability).variants.find(v=>v.id===item.id).name+' ('+abilityById(item.ability).name+')';}
 offer(item){const key=item.type+':'+(item.ability||'')+':'+item.id,price=this.price(item),name=this.itemName(item),points=this.store.points;
  if(this.pendingBuy===key){
   const r=this.store.buyVariant(this.hero,item.ability,item.id);this.pendingBuy=null;
   if(r.ok){this.notice='Unlocked '+name+' for '+price.toLocaleString()+' points.';this.draft().variants[item.ability]=item.id;}
   else this.notice=r.reason==='points'?name+' costs '+price.toLocaleString()+' points — you have '+r.points.toLocaleString()+'.':'That is already unlocked.';
  }else if(points<price){this.pendingBuy=null;this.notice=name+' costs '+price.toLocaleString()+' mission points — you have '+points.toLocaleString()+'. Complete missions to earn more.';}
  else{this.pendingBuy=key;this.notice='Unlock '+name+' for '+price.toLocaleString()+' of your '+points.toLocaleString()+' points? Click it again to confirm.';}
  this.render();}
 buyTag(item,open){if(open||!this.canBuy())return '';const key=item.type+':'+(item.ability||'')+':'+item.id,price=this.price(item),afford=this.store.points>=price;
  return `<small class="loadout-price${afford?'':' is-short'}">${this.pendingBuy===key?'Click again to unlock · ':'Unlock now · '}${price.toLocaleString()} points</small>`;}
 // The passive slot holds one unlocked passive: choosing another swaps it in.
 togglePassive(id){const d=this.draft();this.notice='';this.pendingBuy=null;
  if(!this.store.passiveUnlocked(this.hero,id)){this.notice='Locked. Spend mission points on a random unlock to add passives to this hero.';this.render();return;}
  if(!d.passives.includes(id))d.passives=[...d.passives,id].slice(-LOADOUT_SLOTS.passives);
  this.render();}
 // Mission points -> one random locked passive, permanently (click once for the price, again to confirm).
 randomPassive(){const price=this.store.passivePrice(),points=this.store.points,left=this.store.lockedPassives(this.hero).length,name=HEROES[this.hero].name;
  if(!left){this.pendingBuy=null;this.notice='Every '+name+' passive is already unlocked.';}
  else if(this.pendingBuy==='random-passive'){this.pendingBuy=null;const r=this.store.unlockRandomPassive(this.hero);
   if(r.ok){this.notice='Unlocked '+r.name+' for '+price.toLocaleString()+' points! Choose it below to equip it.';this.revealed=r.id;}
   else this.notice=r.reason==='points'?'A random passive costs '+price.toLocaleString()+' points — you have '+r.points.toLocaleString()+'.':'Every '+name+' passive is already unlocked.';}
  else if(points<price){this.pendingBuy=null;this.notice='A random passive costs '+price.toLocaleString()+' mission points — you have '+points.toLocaleString()+'. Complete missions to earn more.';}
  else{this.pendingBuy='random-passive';this.notice='Spend '+price.toLocaleString()+' of your '+points.toLocaleString()+' points to unlock one of '+name+'\'s '+left+' locked passives at random? Click again to confirm.';}
  this.render();}
 randomPassiveButton(){if(!this.canBuy())return '';const price=this.store.passivePrice(),left=this.store.lockedPassives(this.hero).length,afford=this.store.points>=price;
  return `<button type="button" class="loadout-random${afford&&left?'':' is-short'}" data-random-passive ${left?'':'disabled aria-disabled="true"'}>${!left?'All passives unlocked':this.pendingBuy==='random-passive'?'Click again to unlock':'Unlock a random passive'}${left?` <small>${price.toLocaleString()} points · ${left} locked</small>`:''}</button>`;}
 defaultVariant(id){const a=abilityById(id),saved=this.store.record(this.hero).loadout?.variants?.[id];return saved&&this.store.variantUnlocked(this.hero,id,saved)?saved:a.variants[0].id;}
 complete(){return loadoutComplete(this.hero,this.draft(),this.store);}
 missing(){const d=this.draft(),out=[];
  if(d.basics.length<basicSlots(this.hero))out.push(`Pick ${basicSlots(this.hero)-d.basics.length} more basic abilit${basicSlots(this.hero)-d.basics.length>1?'ies':'y'}`);
  if(!d.ultimate)out.push('Pick an ultimate');
  const open=heroPassives(this.hero).filter(x=>this.store.passiveUnlocked(this.hero,x.id)).length;
  if(d.passives.length<Math.min(LOADOUT_SLOTS.passives,open))out.push(`Equip ${LOADOUT_SLOTS.passives-d.passives.length} more passive perk${LOADOUT_SLOTS.passives-d.passives.length>1?'s':''}`);
  return out;}
 deploy(){if(!this.complete()){this.notice=this.missing().join(' · ')||'This build is not valid.';this.render();return;}
  const {loadout}=this.store.setLoadout(this.hero,this.draft());this.close();
  if(this.spend){this.spend=false;const done=this.onDone;this.onDone=null;done?.();return;}
  this.onDeploy(this.hero,loadout);}
 switchHero(id){this.pendingBuy=null;this.revealed=null;if(this.complete())this.store.setLoadout(this.hero,this.draft());this.hero=id;this.stage='build';this.tab='guide';this.rowOpen={};this.notice='';this.render();}
 gotoTab(tab){this.tab=tab;this.notice='';this.render();this.dialog.querySelector('.loadout-panel')?.scrollTo?.(0,0);}
 // ---- rendering
 // One decision at a time. Stage 'heroes' (only where this screen owns hero choice) shows the hero cards; stage 'build' shows four
 // steps as tabs: Hero guide, Basic ability, Ultimate, Passives. Every option is a collapsed row; opening one closes the last.
 get tabs(){return ['guide','basic','ultimate','passive'];}
 tabInfo(){const d=this.draft(),nb=basicSlots(this.hero),open=heroPassives(this.hero).filter(x=>this.store.passiveUnlocked(this.hero,x.id)).length,pn=Math.min(LOADOUT_SLOTS.passives,open);
  const name=id=>abilityById(id)?.name,pass=id=>passiveById(id)?.name;
  return {
   guide:{label:'Hero guide',sub:'Controls & playstyle',count:'',done:true},
   basic:{label:'Basic ability',sub:d.basics.map(name).join(' · ')||'Choose '+nb,count:d.basics.length+'/'+nb,done:d.basics.length>=nb},
   ultimate:{label:'Ultimate',sub:d.ultimate?name(d.ultimate):'Choose one',count:(d.ultimate?1:0)+'/'+LOADOUT_SLOTS.ultimates,done:!!d.ultimate},
   passive:{label:'Passives',sub:d.passives.map(pass).join(' · ')||(pn?'Choose one':'None unlocked'),count:d.passives.length+'/'+Math.max(pn,d.passives.length||pn),done:d.passives.length>=pn}};}
 backLabel(){return this.testing?(this.heroPicker&&this.stage==='build'?'← Hero selection':'✕ Cancel'):this.stage==='build'?(this.heroPicker?'← Hero selection':'← Back'):'← Back';}
 // Re-rendering rebuilds the dialog, so keep the scroll position when the same screen is redrawn (unlocking or picking an ability must not jump back to the top).
 render(){
  const el=this.dialog.querySelector('.loadout-panel,.ql-scroll'),key=[this.stage,this.hero,this.tab].join('|'),keep=el&&key===this._renderKey?{top:el.scrollTop,left:el.scrollLeft}:null;
  this._renderKey=key;this.renderScreen();
  if(keep&&(keep.top||keep.left)){const n=this.dialog.querySelector('.loadout-panel,.ql-scroll');if(n){n.scrollTop=keep.top;n.scrollLeft=keep.left;}}
 }
 renderScreen(){
  const hero=HEROES[this.hero];this.dialog.style.setProperty('--hero-accent',hero.color);
  if(this.stage==='review'){renderReview(this,esc);return;}
  if(this.stage==='quick'){renderQuick(this,esc);return;}
  const points=this.canBuy()?`<p class="loadout-points" title="Earned from mission reports. Spend them to unlock variants and passive perks."><b>${this.store.points.toLocaleString()}</b><span>mission points</span></p>`:'<span></span>';
  const picker=this.stage==='heroes';
  const title=picker?'Choose your hero':this.testing?'Test a loadout':'Build '+hero.name;
  const head=`<header class="loadout-head"><button type="button" class="loadout-back" data-back>${this.backLabel()}</button>
    <div class="loadout-brand"><p class="loadout-eyebrow">${this.testing?'Combat Testing · everything unlocked':esc(this.eyebrow)}</p><h2 id="loadout-title" tabindex="-1">${esc(title)}</h2></div>${points}</header>`;
  if(picker){
   this.dialog.innerHTML=`<div class="loadout-inner is-picker">${head}<div class="loadout-panel"><p class="loadout-ask">Pick the hero you will deploy. You will build their kit one step at a time.</p><div class="loadout-heroes">${HERO_ORDER.map(id=>this.heroCard(id)).join('')}</div>${this.debugHtml()}</div></div>`;
   this.bind();return;}
  const info=this.tabInfo(),tabs=this.tabs,idx=tabs.indexOf(this.tab),last=idx===tabs.length-1;
  const steps=`<nav class="loadout-steps" role="tablist" aria-label="Build steps">${tabs.map(t=>`<button type="button" role="tab" class="loadout-step" aria-selected="${t===this.tab}" data-tab="${t}"><b>${esc(info[t].label)}${info[t].count?`<i class="${info[t].done?'is-done':''}">${info[t].done?'✓ ':''}${info[t].count}</i>`:''}</b><small>${esc(info[t].sub)}</small></button>`).join('')}</nav>`;
  const need=this.missing();
  const foot=`<footer class="loadout-foot">${this.notice?`<p class="loadout-notice" role="alert">${esc(this.notice)}</p>`:last&&need.length?`<p class="loadout-need">${esc(need.join(' · '))}</p>`:'<span></span>'}
   <div class="loadout-actions">${last?`<button type="button" data-deploy ${this.complete()?'':'class="is-blocked" aria-disabled="true"'}>${this.testing?'Apply to':'Deploy'} ${esc(hero.name)}</button>`:`<button type="button" data-next>Next: ${esc(info[tabs[idx+1]].label)} →</button>`}</div></footer>`;
  this.dialog.innerHTML=`<div class="loadout-inner">${head}${steps}<div class="loadout-panel" role="tabpanel">${this.panelHtml()}</div>${foot}</div>`;
  this.bind();
 }
 debugHtml(){
  if(!debugAvailable())return '';const d=debugSettings();
  return `<fieldset class="loadout-debug"><legend>Debug options</legend><label><input type="checkbox" data-debug="unlockAll" ${d.unlockAll?'checked':''}> Unlock everything</label><label><input type="checkbox" data-debug="invincible" ${d.invincible?'checked':''}> Invincible (no damage taken)</label><label><input type="checkbox" data-debug="shootWhileMoving" ${d.shootWhileMoving?'checked':''}> Volt Rush: shoot while moving</label><label><input type="checkbox" data-debug="noCooldown" ${d.noCooldown?'checked':''}> No ability cooldowns</label></fieldset>`;}
 heroCard(id){const h=HEROES[id],r=ROSTER.find(x=>x.id===id);
  return `<button type="button" class="loadout-hero-card" data-hero="${id}" style="--card:${h.color}"><span class="glyph" aria-hidden="true">${esc(r?.icon||'◆')}</span><b>${esc(h.name)}</b><span class="loadout-role" style="color:${h.color}">${esc(h.role)}</span><small>${esc(h.description||String(h.identity).split(/(?<=\.)\s/)[0])}</small></button>`;}
 bind(){
  const q=s=>[...this.dialog.querySelectorAll(s)];
  q('[data-hero]').forEach(b=>b.onclick=()=>{sfx.play('laserRetro',{ui:true,volume:.5,rate:1.6});this.switchHero(b.dataset.hero);});
  q('[data-debug]').forEach(b=>b.onchange=()=>{setDebug(b.dataset.debug,b.checked);this.render();});
  q('[data-tab]').forEach(b=>b.onclick=()=>this.gotoTab(b.dataset.tab));
  q('[data-open]').forEach(b=>b.onclick=()=>{const [slot,id]=b.dataset.open.split(':');this.rowOpen[slot]=this.rowOpen[slot]===id?null:id;this.notice='';this.render();});
  q('[data-basic]').forEach(b=>b.onclick=()=>this.toggleBasic(b.dataset.basic));
  q('[data-ultimate]').forEach(b=>b.onclick=()=>this.setUltimate(b.dataset.ultimate));
  q('[data-variant]').forEach(b=>b.onclick=()=>this.setVariant(b.dataset.ability,b.dataset.variant));
  q('[data-passive]').forEach(b=>b.onclick=()=>this.togglePassive(b.dataset.passive));
  const random=this.dialog.querySelector('[data-random-passive]');if(random)random.onclick=()=>this.randomPassive();
  const next=this.dialog.querySelector('[data-next]');if(next)next.onclick=()=>this.gotoTab(this.tabs[this.tabs.indexOf(this.tab)+1]);
  this.dialog.querySelector('[data-back]').onclick=()=>this.back();
  const dep=this.dialog.querySelector('[data-deploy]');if(dep)dep.onclick=()=>{
   // A blocked Deploy stays clickable so it can remind the player what is missing: the requirement text flashes red.
   if(dep.classList.contains('is-blocked')){const need=this.dialog.querySelector('.loadout-need');sfx.play('impactMetal',{ui:true,volume:.35,rate:1.4});if(need){need.classList.remove('is-flash');void need.offsetWidth;need.classList.add('is-flash');}return;}
   sfx.play('impactMetal',{ui:true,volume:1,rate:.8,priority:true});this.deploy();};
 }
 // The open row of a step: the one the player opened, else what is already chosen, else the first.
 openId(slot,list,chosen){const o=this.rowOpen[slot];if(o===null)return null;return o&&list.some(x=>x.id===o)?o:(chosen[0]??null);}
 panelHtml(){
  const hero=HEROES[this.hero],d=this.draft(),nb=basicSlots(this.hero);
  if(this.tab==='guide')return this.guidePanel();
  if(this.tab==='basic'){const list=heroAbilities(this.hero,'basic'),open=this.openId('basic',list,d.basics);
   return `<p class="loadout-ask">Choose <b>${nb} basic abilit${nb>1?'ies':'y'}</b> (${d.basics.length}/${nb}). Open one to read it, pick its variant, then equip it.</p><div class="loadout-list">${list.map(a=>this.abilityRow(a,'basic',d.basics.includes(a.id),open===a.id)).join('')}</div>`;}
  if(this.tab==='ultimate'){const list=heroAbilities(this.hero,'ultimate'),open=this.openId('ultimate',list,d.ultimate?[d.ultimate]:[]);
   return `<p class="loadout-ask">Choose your <b>ultimate</b>. Open one to read it, pick its variant, then equip it.</p><div class="loadout-list">${list.map(a=>this.abilityRow(a,'ultimate',d.ultimate===a.id,open===a.id)).join('')}</div>`;}
  const list=heroPassives(this.hero),open=this.openId('passive',list,d.passives);
  return `<p class="loadout-ask">Equip <b>one passive perk</b> that works all mission.</p>${this.randomPassiveButton()}<div class="loadout-list">${list.map(x=>this.passiveRow(x,d.passives.includes(x.id),open===x.id)).join('')}</div>`;}
 guidePanel(){const hero=HEROES[this.hero],roster=ROSTER.find(h=>h.id===this.hero),g=guideFor(this.hero);
  const tiers=heroAbilities(this.hero).reduce((n,a)=>n+this.store.tier(this.hero,a.id),0),maxTiers=heroAbilities(this.hero).length*2;
  const plist=heroPassives(this.hero),popen=plist.filter(x=>this.store.passiveUnlocked(this.hero,x.id)).length;
  const first=s=>String(s||'').split(/(?<=\.)\s/)[0];
  return `<div class="loadout-intro"><div class="loadout-portrait" aria-hidden="true">${esc(roster?.icon||'◆')}</div><div><p class="loadout-role">${esc(hero.role)}</p><h3>${esc(hero.name)}</h3><p class="loadout-lead">${esc(hero.description||first(hero.identity))}</p></div></div>
   <dl class="loadout-facts"><div><dt>Playstyle</dt><dd>${esc(hero.identity)}</dd></div><div><dt>Resource</dt><dd>${esc(first(hero.resource))}</dd></div><div><dt>Movement</dt><dd>${esc(first(hero.movement))}</dd></div></dl>
   ${this.testing?'<p class="loadout-unlocked">Every variant and passive is unlocked for testing. Nothing here counts toward mastery.</p>'
    :`<div class="loadout-progress"><span>Mastery</span><div class="loadout-meter" title="${tiers} of ${maxTiers} variants unlocked"><i style="width:${(tiers/maxTiers*100).toFixed(0)}%"></i></div><b>${tiers}/${maxTiers}</b></div><div class="loadout-progress"><span>Passives</span><div class="loadout-meter" title="${popen} of ${plist.length} passives unlocked"><i style="width:${(popen/plist.length*100).toFixed(0)}%"></i></div><b>${popen}/${plist.length}</b></div>`}
   <h4 class="loadout-subhead">Controls</h4>${this.guideHtml(g)}`;}
 // A collapsed row: name, key and state. Opened in place it shows the full text, the variant picker and the equip button.
 abilityRow(a,slot,chosen,open){const lab=controls.labelOf(this.draft(),a.id),key=esc(lab||(slot==='ultimate'?controls.label('ultimate'):'Not Equipped')),bound=esc(lab?'Bound to '+lab:slot==='ultimate'?'Ultimate key '+controls.label('ultimate'):'Binds to Primary or Secondary when equipped');
  const body=open?`<div class="loadout-opt-body"><div class="loadout-chips"><span class="chip">${esc(a.cost)}</span><span class="chip">Cooldown: ${esc(a.cooldown)}</span><span class="chip chip-key">${bound}</span></div>
   <p class="loadout-desc">${esc(a.description)}</p><ul class="loadout-mechanics">${a.mechanics.map(m=>`<li>${esc(m)}</li>`).join('')}</ul>${this.masteryBar(a)}
   ${this.variantRow(a,this.draft().variants[a.id]??this.defaultVariant(a.id))}
   ${slot==='basic'?`<button type="button" class="loadout-pick${chosen?' is-remove':''}" data-basic="${a.id}">${chosen?'Remove from build':'Equip '+esc(a.name)}</button>`:`<button type="button" class="loadout-pick" data-ultimate="${a.id}" ${chosen?'disabled aria-disabled="true"':''}>${chosen?'Equipped':'Equip '+esc(a.name)}</button>`}</div>`:'';
  return `<article class="loadout-opt${chosen?' is-chosen':''}${open?' is-open':''}"><button type="button" class="loadout-opt-head" data-open="${slot}:${a.id}" aria-expanded="${open}"><strong>${esc(a.name)}</strong><span class="chip chip-key">${key}</span>${chosen?'<i>Equipped</i>':''}</button>${body}</article>`;}
 passiveRow(x,chosen,open){const unlocked=this.store.passiveUnlocked(this.hero,x.id),fresh=this.revealed===x.id;
  const body=open?`<div class="loadout-opt-body">${unlocked?`<p class="loadout-desc">${esc(x.summary)}</p><p class="loadout-change">${esc(x.detail)}</p><p class="loadout-impact">${esc(x.impact)}</p>
   <button type="button" class="loadout-pick" data-passive="${x.id}" ${chosen?'disabled aria-disabled="true"':''}>${chosen?'Equipped':'Equip '+esc(x.name)}</button>`
   :`<p class="loadout-desc">${this.testing?'Locked.':'Locked. Spend mission points on a random unlock to add passives to this hero.'}</p>`}</div>`:'';
  return `<article class="loadout-opt${chosen?' is-chosen':''}${open?' is-open':''}${unlocked?'':' is-locked'}${fresh?' is-new':''}"><button type="button" class="loadout-opt-head" data-open="passive:${x.id}" aria-expanded="${open}"><strong>${esc(x.name)}</strong>${fresh?'<em>New</em>':''}${chosen?'<i>Equipped</i>':''}${unlocked?'':'<i class="lock">Locked</i>'}</button>${body}</article>`;}
 // The hero's controls as keycaps with a short label (the full wording is in the tooltip).
 guideHtml(g){if(!g?.controls?.length)return `<div class="loadout-guide"><p class="loadout-empty">${esc(g?.tips?.[0]||'This hero acts on its own.')}</p></div>`;
  // Ability keys follow the build: Kage's Shadow Strike stays on Shift; the other basics use Primary/Secondary, plus the ultimate key.
  const DROP={ninja:['Shift','F','G','R'],volt:['Left-click','Right-click','C'],lux:['Hold left-click','Q','Hold right-click','Hold E','V']}[this.hero]||[],d=this.draft();
  const bound=[...(d.basics||[]),d.ultimate].filter(id=>id&&abilityById(id)).map(id=>[controls.labelOf(d,id)||controls.label(controls.roleOf(d,id)||'ultimate'),abilityById(id).name+': '+abilityById(id).description]);
  g={...g,controls:[...g.controls.filter(([k])=>!DROP.includes(k)),...bound]};
  const short=t=>{const s=String(t).split(/[:(]| · /)[0].trim();return s.length>46?s.slice(0,44).replace(/\s+\S*$/,'')+'…':s;};
  return `<div class="loadout-guide"><div class="loadout-controls">${g.controls.map(([k,t])=>`<div title="${esc(t)}"><span class="keys">${k.split(' ').map(x=>x==='/'?'<em>or</em>':`<kbd>${esc(x)}</kbd>`).join('')}</span><span>${esc(short(t))}</span></div>`).join('')}</div>${g.tips.length?`<ul class="loadout-tips">${g.tips.map(t=>`<li>${esc(t)}</li>`).join('')}</ul>`:''}</div>`;}
 masteryBar(ability){if(this.testing)return '';const points=this.store.mastery(this.hero,ability.id),t=masteryTiers(ability),tier=this.store.tier(this.hero,ability.id),next=t[tier+1];
  const pct=next?Math.min(100,points/next*100):100;
  return `<div class="loadout-mastery" title="Mastery ${Math.floor(points)}"><span style="width:${pct.toFixed(1)}%"></span></div><small class="loadout-mastery-label">Mastery ${Math.floor(points)}${next?' / '+next+' · next variant':' · all variants unlocked'}</small>`;}
 variantRow(a,current){const t=masteryTiers(a),points=this.store.mastery(this.hero,a.id);
  return `<div class="loadout-variants" role="radiogroup" aria-label="${esc(a.name)} variant"><p class="variants-label">Variant</p>
  ${a.variants.map((x,i)=>{const open=this.store.variantUnlocked(this.hero,a.id,x.id),on=current===x.id;
   return `<button type="button" role="radio" class="loadout-variant${open?'':' is-locked'}" data-ability="${a.id}" data-variant="${x.id}" data-inspect="ability:${a.id}" aria-checked="${on}" title="${esc(x.summary)} ${esc(x.change)}" ${open||this.canBuy()?'':'disabled aria-disabled="true"'}>
    <span class="variant-name"><b>${esc(x.name)}</b>${i===0?'<em>default</em>':''}${open?'':'<i class="lock">Locked</i>'}</span>
    <span class="variant-sum">${esc(x.summary)}</span>
    ${open?'':`<small class="loadout-requirement">Unlocks at ${t[i]} ${esc(a.name)} mastery · ${Math.floor(points)} / ${t[i]}</small>`}${this.buyTag({type:'variant',ability:a.id,id:x.id},open)}
   </button>`;}).join('')}</div>`;}
}

// In-mission HUD for City Liberation Loadout: no depot, inventory or upgrade drafts.
export class LoadoutLiberationUI extends LiberationUI{
 constructor(viewer,scene,callbacks){super(viewer,scene,callbacks);this.changeLoadout=callbacks.changeLoadout||callbacks.restart;
  this.strip=document.createElement('div');this.strip.className='loadout-strip';this.strip.hidden=true;this.strip.setAttribute('aria-live','off');viewer.append(this.strip);}
 bind(run){this.run=run;this.depot.visible=false;this.access.hidden=true;}
 open(){}
 reset(){super.reset();if(this.strip)this.strip.hidden=true;}
 sync(run){
  const b=run.build,s=run.session;if(!s)return;
  this.hud.hidden=false;this.depot.visible=false;this.access.hidden=true;
  const title='District '+(run.stage+1)+' / 2 · '+run.objective();
  const status='⏱ '+roundClock(run.elapsed)+' · '+Math.ceil(b.hp)+' HP'+(b.shield?' +'+Math.ceil(b.shield)+' shield':'')+' · '+b.kills+' defeated';
  if(this.hud.firstChild.textContent!==title)this.hud.firstChild.textContent=title;
  if(this.hud.children[1].textContent!==status)this.hud.children[1].textContent=status;
  const meter=this.hud.lastChild;if(meter.max!==b.maxHP)meter.max=b.maxHP;if(meter.value!==b.hp)meter.value=b.hp;
  if(run.ended)this.healthBar.hide();else this.healthBar.update(b,{label:(HEROES[b.hero]?.name||'Health').toUpperCase(),invincible:debugInvincible()});
  const walker=run.options.walker,readout=document.querySelector('.robot-readout'),walkerHere=run.stage===0&&run.phase==='boss'&&!!walker?.root.visible&&!walker.dead;
  if(readout&&readout.hidden===walkerHere)readout.hidden=!walkerHere;
  const boss=document.querySelector('.boss-health-hud');
  if(boss){boss.hidden=!run.miniBossActive&&(run.phase!=='boss'||run.stage===1&&!run.options.bastionActive());
   const label=run.miniBossActive?run.miniBossName.toUpperCase()+' · MINI-BOSS':run.stage===0?'SIEGE WALKER · WEAPONS':null;
   if(!boss.hidden&&label&&boss.querySelector('b').textContent!==label)boss.querySelector('b').textContent=label;}
  this.strip.hidden=run.ended;if(!run.ended){const text=this.stripText(run);if(this.strip.textContent!==text)this.strip.textContent=text;}
  if(run.ended){
   if(this.dialog?.dataset.result)return;
   run.commitLoadout?.();
   this.panel(run.phase==='won'?'City liberated':'Hero down',b.kills+' robots defeated · round time '+roundClock(run.elapsed)+' · '+s.stats.miniBosses+' mini-bosses · '+s.stats.districts+' districts');
   this.dialog.dataset.result='true';this.dialog.classList.add('loadout-result');
   const list=this.dialog.querySelector('.liberation-cards');
   for(const [id,points] of Object.entries(s.mastery)){if(!(points>0))continue;const row=document.createElement('div');row.className='loadout-gain';row.textContent=abilityById(id).name+' · +'+Math.floor(points)+' mastery';list.append(row);}
   for(const u of s.unlocked||[]){const row=document.createElement('div');row.className='loadout-unlock';row.textContent='Unlocked: '+u.name;list.append(row);}
   if(!list.childElementCount){const row=document.createElement('div');row.textContent='No mastery earned this mission.';list.append(row);}
   const footer=this.dialog.querySelector('footer');
   this.button(footer,'Change loadout',this.changeLoadout).classList.add('secondary');this.button(footer,'Redeploy',this.restart);
   if(!this.dialog.open)this.dialog.showModal();
  }else if(this.dialog){this.dialog.remove();this.dialog=null;this.resume();}
 }
 stripText(run){const s=run.session,name=id=>abilityById(id)?.name||id,v=id=>{const a=abilityById(id);return a.variants.find(x=>x.id===s.variant(id))?.name;};
  const build=[...s.loadout.basics.map(id=>name(id)+' · '+v(id)),'ULT '+name(s.loadout.ultimate)+' · '+v(s.loadout.ultimate)].join('  |  ');
  const live=run.combat?.handlers.map(h=>h.hud?.()).filter(Boolean).join(' · ');
  const passives=s.loadout.passives.map(id=>passiveById(id).name).join(' + ');
  return build+'  ||  '+passives+(live?'  ||  '+live:'');}
}
export {validateLoadout};
