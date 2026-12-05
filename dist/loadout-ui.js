import {LiberationUI,roundClock} from './liberation-ui.js?v=508';
import {HEROES,ABILITIES,PASSIVES,LOADOUT_SLOTS,basicSlots,STATS,heroAbilities,heroPassives,abilityById,passiveById,masteryTiers} from './loadout-catalog.js?v=r101x';
import {validateLoadout,loadoutComplete} from './loadout-store.js?v=r101x';
import {HEROES as ROSTER} from './hero-roster.js?v=441';
import {guideFor} from './hero-guide.js?v=r16x';
import {sfx} from './sfx.js?v=r101x';
// City Liberation Loadout screens: the pre-deployment loadout builder and the in-mission HUD (no XP, credits, shop
// or upgrade drafts; the build, passive states and the mission's mastery instead).
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const HERO_ORDER=['volt','ninja','lux'];

export class LoadoutScreen{
 // testing: Combat Testing's builder (every variant and passive unlocked, no mastery, only the arena's hero).
 constructor({store,inputMode,onDeploy,onBack=null,host=document.body,testing=false,eyebrow='City Liberation Loadout · pre-deployment'}){
  Object.assign(this,{store,inputMode,onDeploy,onBack,host,testing,eyebrow});this.drafts={};this.notice='';
  this.dialog=document.createElement('dialog');this.dialog.className='loadout-screen'+(testing?' is-testing':'');this.dialog.setAttribute('aria-labelledby','loadout-title');
  this.dialog.addEventListener('cancel',e=>{e.preventDefault();this.back();});
 }
 open(hero=this.store.data.lastHero){
  this.hero=HEROES[hero]?hero:'volt';this.notice='';
  if(!this.dialog.isConnected)this.host.append(this.dialog);this.render();if(!this.dialog.open)this.dialog.showModal();
  this.dialog.querySelector('h2')?.focus();
 }
 close(){if(this.dialog.open)this.dialog.close();this.dialog.remove();}
 back(){this.close();this.onBack?.();}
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
  const {loadout}=this.store.setLoadout(this.hero,this.draft());this.close();this.onDeploy(this.hero,loadout);}
 switchHero(id){this.pendingBuy=null;this.revealed=null;if(this.complete())this.store.setLoadout(this.hero,this.draft());this.hero=id;this.notice='';this.render();}
 // ---- rendering
 // Desktop layout: hero rail | build board + library | inspector. The board shows the build as slots (each with its variant picker),
 // the library lists what can go in a slot as compact tiles, and the inspector holds the detail text so the tiles stay short.
 render(){
  const hero=HEROES[this.hero],d=this.draft(),roster=ROSTER.find(h=>h.id===this.hero);
  const tiers=heroAbilities(this.hero).reduce((n,a)=>n+this.store.tier(this.hero,a.id),0),maxTiers=heroAbilities(this.hero).length*2;
  const passiveList=heroPassives(this.hero),passivesOpen=passiveList.filter(x=>this.store.passiveUnlocked(this.hero,x.id)).length;
  const first=s=>String(s||'').split(/(?<=\.)\s/)[0];
  const basics=heroAbilities(this.hero,'basic'),ults=heroAbilities(this.hero,'ultimate'),nb=basicSlots(this.hero);
  if(!this.focus||this.focus.hero!==this.hero)this.focus={hero:this.hero,kind:'ability',id:d.basics[0]||basics[0]?.id};
  this.dialog.style.setProperty('--hero-accent',hero.color);
  const slots=[...Array.from({length:nb},(_,i)=>this.slotHtml('basic',d.basics[i],nb>1?'Basic '+(i+1):'Basic')),this.slotHtml('ultimate',d.ultimate,'Ultimate'),this.passiveSlotHtml(d)].join('');
  this.dialog.innerHTML=`<div class="loadout-inner">
   <header class="loadout-head">
    <div class="loadout-brand"><p class="loadout-eyebrow">${this.testing?'Combat Testing · everything unlocked':esc(this.eyebrow)}</p><h2 id="loadout-title" tabindex="-1">${this.testing?'Test a loadout':'Build your hero'}</h2></div>
    <nav class="loadout-tabs" role="tablist" aria-label="Hero">${HERO_ORDER.filter(id=>!this.testing||id===this.hero).map(id=>`<button type="button" role="tab" aria-selected="${id===this.hero}" data-hero="${id}" style="--tab:${HEROES[id].color}"><span class="tab-glyph" aria-hidden="true">${esc(ROSTER.find(h=>h.id===id)?.icon||'◆')}</span><span class="tab-text"><b>${esc(HEROES[id].name)}</b><small>${esc(HEROES[id].role.split('·')[0].trim())}</small></span></button>`).join('')}</nav>
    ${this.canBuy()?`<p class="loadout-points" title="Earned from mission reports. Spend them to unlock variants and passive perks."><b>${this.store.points.toLocaleString()}</b><span>mission points</span></p>`:'<span></span>'}
   </header>
   <div class="loadout-cols">
    <aside class="loadout-side" aria-label="${esc(hero.name)}">
     <section class="loadout-hero">
      <div class="loadout-portrait" aria-hidden="true"><span>${esc(roster?.icon||'◆')}</span></div>
      <div class="loadout-identity">
       <h3>${esc(hero.name)}</h3><p class="loadout-role">${esc(hero.role)}</p>
       <p class="loadout-lead">${esc(hero.description||first(hero.identity))}</p>
       <dl><div><dt>Resource</dt><dd>${esc(first(hero.resource))}</dd></div><div><dt>Movement</dt><dd>${esc(first(hero.movement))}</dd></div></dl>
       ${this.testing?'<p class="loadout-unlocked">Every variant and passive is unlocked for testing. Nothing here counts toward mastery.</p>'
        :`<div class="loadout-progress"><span>Mastery</span><div class="loadout-meter" title="${tiers} of ${maxTiers} variants unlocked"><i style="width:${(tiers/maxTiers*100).toFixed(0)}%"></i></div><b>${tiers}/${maxTiers}</b></div>
        <div class="loadout-progress"><span>Passives</span><div class="loadout-meter" title="${passivesOpen} of ${passiveList.length} passives unlocked"><i style="width:${(passivesOpen/passiveList.length*100).toFixed(0)}%"></i></div><b>${passivesOpen}/${passiveList.length}</b></div>`}
       <details class="loadout-more"><summary>How ${esc(hero.name)} plays</summary><p>${esc(hero.identity)}</p><p>${esc(hero.movement)}</p>${this.testing?'':`<p>${esc(hero.mastery)}</p>`}</details>
      </div>
     </section>
    </aside>
    <div class="loadout-main">
     <section class="loadout-board" aria-label="Your build"><div class="loadout-slots" style="--slots:${nb+2}">${slots}</div></section>
     <section class="loadout-library" aria-label="Choose abilities">
      <div class="loadout-group"><h3>Basic abilities <span class="loadout-count" data-count="basics">${d.basics.length} / ${nb}</span></h3><div class="loadout-tiles">${basics.map(a=>this.tileHtml(a,'basic',d.basics.includes(a.id))).join('')}</div></div>
      <div class="loadout-group"><h3>Ultimate <span class="loadout-count">${d.ultimate?1:0} / ${LOADOUT_SLOTS.ultimates}</span></h3><div class="loadout-tiles">${ults.map(a=>this.tileHtml(a,'ultimate',d.ultimate===a.id)).join('')}</div></div>
      <div class="loadout-group loadout-group-passives"><h3>Passive <span class="loadout-count" data-count="passives">${d.passives.length} / ${LOADOUT_SLOTS.passives}</span></h3>${this.randomPassiveButton()}<div class="loadout-tiles loadout-passives">${passiveList.map(x=>this.passiveTile(x,d.passives.includes(x.id))).join('')}</div></div>
     </section>
    </div>
    <aside class="loadout-inspect" aria-live="polite" aria-label="Details">${this.inspectHtml()}</aside>
   </div>
   <footer class="loadout-foot"><div class="loadout-summary" aria-live="polite">${this.summary()}</div>
    ${this.notice?`<p class="loadout-notice" role="alert">${esc(this.notice)}</p>`:''}
    <div class="loadout-actions"><button type="button" class="secondary" data-back>${this.testing?'Cancel':'Back to briefing'}</button><button type="button" data-deploy ${this.complete()?'':'disabled aria-disabled="true"'}>${this.testing?'Apply to':'Deploy'} ${esc(hero.name)}</button></div></footer>
  </div>`;
  const q=s=>[...this.dialog.querySelectorAll(s)];
  q('[data-hero]').forEach(b=>b.onclick=()=>{sfx.play('laserRetro',{volume:.5,rate:1.6});this.switchHero(b.dataset.hero);});
  q('[data-basic]').forEach(b=>b.onclick=()=>{this.toggleBasic(b.dataset.basic);});
  q('[data-ultimate]').forEach(b=>b.onclick=()=>this.setUltimate(b.dataset.ultimate));
  q('[data-remove-basic]').forEach(b=>b.onclick=()=>this.toggleBasic(b.dataset.removeBasic));
  q('[data-variant]').forEach(b=>b.onclick=()=>this.setVariant(b.dataset.ability,b.dataset.variant));
  q('[data-passive]').forEach(b=>b.onclick=()=>this.togglePassive(b.dataset.passive));
  // Hovering or focusing a card shows its detail text in the inspector (no re-render, so clicks are never lost).
  q('[data-inspect]').forEach(el=>{const show=()=>this.inspect(el.dataset.inspect);el.addEventListener('mouseenter',show);el.addEventListener('focus',show);});
  this.bindInspect();
  const random=this.dialog.querySelector('[data-random-passive]');if(random)random.onclick=()=>this.randomPassive();
  this.dialog.querySelector('[data-back]').onclick=()=>this.back();
  this.dialog.querySelector('[data-deploy]').onclick=()=>{sfx.play('impactMetal',{volume:1,rate:.8,priority:true});this.deploy();};
 }
 // ---- inspector: details of the focused ability or passive, or the hero's controls
 inspect(key){const [kind,id]=key.split(':');if(this.focus?.kind===kind&&this.focus.id===id&&this.itab==='details')return;
  this.focus={hero:this.hero,kind,id};this.itab='details';this.refreshInspect();}
 refreshInspect(){const el=this.dialog.querySelector('.loadout-inspect');if(!el)return;el.innerHTML=this.inspectHtml();this.bindInspect();}
 bindInspect(){this.dialog.querySelectorAll('[data-itab]').forEach(b=>b.onclick=()=>{this.itab=b.dataset.itab;this.refreshInspect();});}
 inspectHtml(){const tab=this.itab||'controls',g=guideFor(this.hero);
  const tabs=`<div class="loadout-itabs" role="tablist"><button type="button" role="tab" aria-selected="${tab==='details'}" data-itab="details">Details</button><button type="button" role="tab" aria-selected="${tab==='controls'}" data-itab="controls">Controls</button></div>`;
  if(tab==='controls')return tabs+this.guideHtml(g);
  const f=this.focus;
  if(f?.kind==='passive'){const x=passiveById(f.id);if(x){const open=this.store.passiveUnlocked(this.hero,x.id);
   return tabs+`<div class="loadout-detail"><p class="loadout-kind">Passive perk</p><h3>${esc(x.name)}</h3>${open?`<p class="loadout-desc">${esc(x.summary)}</p><p class="loadout-change">${esc(x.detail)}</p><p class="loadout-impact">${esc(x.impact)}</p>`:`<p class="loadout-desc">${this.testing?'':'Locked. Spend mission points on a random unlock to add passives to this hero.'}</p>`}</div>`;}}
  const a=f?.kind==='ability'&&abilityById(f.id);
  if(a)return tabs+`<div class="loadout-detail"><p class="loadout-kind">${a.slot==='ultimate'?'Ultimate':'Basic ability'}</p><h3>${esc(a.name)}</h3>
   <div class="loadout-chips"><span class="chip chip-key">${esc(a.keys)}</span><span class="chip">${esc(a.cost)}</span><span class="chip">Cooldown: ${esc(a.cooldown)}</span></div>
   <p class="loadout-desc">${esc(a.description)}</p><ul class="loadout-mechanics">${a.mechanics.map(m=>`<li>${esc(m)}</li>`).join('')}</ul>${this.masteryBar(a)}</div>`;
  return tabs+'<p class="loadout-empty">Hover an ability or passive to read about it.</p>';}
 // The hero's controls as keycaps with a short label (the full wording is in the tooltip).
 guideHtml(g){if(!g?.controls?.length)return `<div class="loadout-guide"><p class="loadout-empty">${esc(g?.tips?.[0]||'This hero acts on its own.')}</p></div>`;
  const short=t=>{const s=String(t).split(/[:(]| · /)[0].trim();return s.length>46?s.slice(0,44).replace(/\s+\S*$/,'')+'…':s;};
  return `<div class="loadout-guide"><div class="loadout-controls">${g.controls.map(([k,t])=>`<div title="${esc(t)}"><span class="keys">${k.split(' ').map(x=>x==='/'?'<em>or</em>':`<kbd>${esc(x)}</kbd>`).join('')}</span><span>${esc(short(t))}</span></div>`).join('')}</div>${g.tips.length?`<ul class="loadout-tips">${g.tips.map(t=>`<li>${esc(t)}</li>`).join('')}</ul>`:''}</div>`;}
 masteryBar(ability){if(this.testing)return '';const points=this.store.mastery(this.hero,ability.id),t=masteryTiers(ability),tier=this.store.tier(this.hero,ability.id),next=t[tier+1];
  const pct=next?Math.min(100,points/next*100):100;
  return `<div class="loadout-mastery" title="Mastery ${Math.floor(points)}"><span style="width:${pct.toFixed(1)}%"></span></div><small class="loadout-mastery-label">Mastery ${Math.floor(points)}${next?' / '+next+' · next variant':' · all variants unlocked'}</small>`;}
 // ---- build board: one slot per basic, the ultimate and the passive. A filled slot carries its variant picker.
 slotHtml(kind,id,label){const a=id?abilityById(id):null;
  if(!a)return `<article class="loadout-slot is-empty is-${kind}"><header><span class="slot-label">${label}</span></header><div class="slot-empty"><b>${kind==='ultimate'?'★':'◆'}</b><span>Choose ${kind==='ultimate'?'an ultimate':'an ability'} below</span></div></article>`;
  return `<article class="loadout-slot is-filled is-${kind}"><header><span class="slot-label">${label}</span>${kind==='basic'?`<button type="button" class="slot-remove" data-remove-basic="${a.id}" aria-label="Remove ${esc(a.name)}" title="Remove">×</button>`:''}</header>
   <div class="slot-body" data-inspect="ability:${a.id}" tabindex="-1"><h4>${esc(a.name)}</h4><div class="loadout-chips"><span class="chip chip-key">${esc(a.keys.split(/ · |, /)[0])}</span></div></div>
   ${this.variantRow(a,this.draft().variants[a.id])}</article>`;}
 passiveSlotHtml(d){const x=d.passives[0]&&passiveById(d.passives[0]);
  if(!x)return `<article class="loadout-slot is-empty is-passive"><header><span class="slot-label">Passive</span></header><div class="slot-empty"><b>⬢</b><span>Choose a passive below</span></div></article>`;
  return `<article class="loadout-slot is-filled is-passive"><header><span class="slot-label">Passive</span></header><div class="slot-body" data-inspect="passive:${x.id}" tabindex="-1"><h4>${esc(x.name)}</h4><p class="slot-note">${esc(x.summary)}</p></div></article>`;}
 // ---- library tiles: short (name, key, one line); the detail text appears in the inspector
 tileHtml(a,slot,selected){
  const attr=slot==='basic'?`data-basic="${a.id}"`:`data-ultimate="${a.id}"`;
  return `<button type="button" class="loadout-tile${slot==='ultimate'?' is-ultimate':''}" ${attr} data-inspect="ability:${a.id}" aria-pressed="${selected}">
   <span class="tile-top"><strong>${esc(a.name)}</strong>${selected?'<i>Selected</i>':''}</span>
   <span class="tile-key">${esc(a.keys.split(/ · |, /)[0])}</span>
   <span class="tile-desc">${esc(a.description)}</span>${this.masteryBar(a)}</button>`;}
 variantRow(a,current){const t=masteryTiers(a),points=this.store.mastery(this.hero,a.id);
  return `<div class="loadout-variants" role="radiogroup" aria-label="${esc(a.name)} variant"><p class="variants-label">Variant</p>
  ${a.variants.map((x,i)=>{const open=this.store.variantUnlocked(this.hero,a.id,x.id),on=current===x.id;
   return `<button type="button" role="radio" class="loadout-variant${open?'':' is-locked'}" data-ability="${a.id}" data-variant="${x.id}" data-inspect="ability:${a.id}" aria-checked="${on}" title="${esc(x.summary)} ${esc(x.change)}" ${open||this.canBuy()?'':'disabled aria-disabled="true"'}>
    <span class="variant-name"><b>${esc(x.name)}</b>${i===0?'<em>default</em>':''}${open?'':'<i class="lock">Locked</i>'}</span>
    <span class="variant-sum">${esc(x.summary)}</span>
    ${open?'':`<small class="loadout-requirement">Unlocks at ${t[i]} ${esc(a.name)} mastery · ${Math.floor(points)} / ${t[i]}</small>`}${this.buyTag({type:'variant',ability:a.id,id:x.id},open)}
   </button>`;}).join('')}</div>`;}
 passiveTile(x,selected){const open=this.store.passiveUnlocked(this.hero,x.id),fresh=this.revealed===x.id;
  return `<button type="button" class="loadout-tile loadout-passive${open?'':' is-locked'}${fresh?' is-new':''}" data-passive="${x.id}" data-inspect="passive:${x.id}" aria-pressed="${selected}" ${open?'':'disabled aria-disabled="true"'}>
   <span class="tile-top"><strong>${esc(x.name)}</strong>${fresh?'<em>New</em>':''}${selected?'<i>Equipped</i>':''}${open?'':'<i class="lock">Locked</i>'}</span>
   ${open?`<span class="tile-desc">${esc(x.summary)}</span>`:`<small class="loadout-requirement">${this.testing?'':'Unlocked at random with mission points'}</small>`}</button>`;}
 summary(){const d=this.draft(),name=id=>abilityById(id)?.name,vname=id=>{const a=abilityById(id);return a?.variants.find(v=>v.id===d.variants[id])?.name;};
  const part=(label,list)=>`<div><dt>${label}</dt><dd>${list.length?list.map(esc).join(' · '):'—'}</dd></div>`;
  return `<dl>${part('Basics',d.basics.map(id=>name(id)+' ('+vname(id)+')'))}${part('Ultimate',d.ultimate?[name(d.ultimate)+' ('+vname(d.ultimate)+')']:[])}${part('Passives',d.passives.map(id=>passiveById(id).name))}</dl>`;}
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
