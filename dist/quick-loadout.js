import {HEROES,abilityById,passiveById,heroPassives,heroAbilities} from './loadout-catalog.js?v=flare-1';
import {debugUnlocked} from './loadout-store.js?v=flare-1';
import {sfx} from './sfx.js?v=merge-3';
import {controls} from './controls.js?v=flare-1';

// Follow saved slot order. Most heroes' third main slot is their ultimate.
export function quickFeature(store,hero,build){
 const slots=[...build.basics,build.ultimate],milestone=store.data.completedMission||1;
 const order=milestone===4?[null,...slots]:[slots[milestone-1],...slots,null];
 // If the equipped kit is maxed, a compatible alternative can replace its slot.
 const debug=debugUnlocked();
 for(const id of new Set([...order,...heroAbilities(hero).map(a=>a.id)])){
  const ability=id?abilityById(id):null;
  const items=ability?ability.variants:heroPassives(hero);
  const equipped=ability?build.variants[id]:build.passives[0];
  const canBuy=item=>ability
   ?!store.variantUnlocked(hero,id,item.id)&&store.variantPrice(id,item.id)<=store.points
   :!store.passiveUnlocked(hero,item.id)&&store.passivePrice()<=store.points;
  if(!items.some(canBuy)&&!(debug&&items.length>1))continue;
  const slot=slots.indexOf(id);
  const label=!ability?'Passive perk':slot<0?'Alternative '+(ability.slot==='ultimate'?'ultimate':'basic'):slot===build.basics.length?'Ultimate':'Main ability 0'+(slot+1);
  // Keep a purchasable choice on page one even when the first few are owned.
  const rank=item=>item.id===equipped?0:canBuy(item)?1:2;
  return {ability,label,items:[...items].sort((a,b)=>rank(a)-rank(b))};
 }
 return null;
}

// Short benefit first. The detailed mechanics stay in the full builder.
const benefits={
 'chain-conduction':'Bolts jump to two nearby enemies.',
 crescendo:'Trade range for rising damage as you fire.',
 'storm-surge':'Bank charge for stronger bolts.',
 magazine:'Fire 20 bolts before recharging.',
 'arc-welder':'Stun enemies in a short cone.',
 siphon:'Deal less damage to recover charge.',
 'mobile-weld':'Move at 50% speed while firing, without stunning enemies.',
 'classic-orb':'Release an orb that zaps three targets.',
 'catch-orb':'Catch the orb to refund its cost and cooldown.',
 'anchored-punch':'Charge twice as fast, rooted while charging.',
 'reckless-punch':'Hits harder, but hurts and ragdolls you.',
 'capacitor-bomb':'Smaller blast; the self-stun recharges you.',
 'solar-flare':'Burst that staggers enemies near you.',
 'insulated-bomb':'Half damage, but no self-stun.',
 'wrecking-orb':'No zaps: 500 damage on direct contact.',
 'classic-strike':'Call down a delayed lightning strike.',
 'focused-strike':'Hit harder in a smaller area.',
 'wide-strike':'Cover more ground with a weaker strike.',
 'thunder-punch':'Spend charge for more power and reach.',
 'classic-kunai':'Throw three blades in quick succession.',
 'deep-quiver':'Store five blades instead of three.',
 'fan-volley':'Throw all blades at once in a fan.',
 'shadow-arrival':'Land three marks to set up a backstab.',
 'shadow-strike':'Dash through a target. Kills reset the dash.',
 'dash-charges':'Store 3 dashes; kills no longer reset it.',
 'phantom-step':'Leave a decoy that draws enemy fire.',
 slash:'Sweep through a wide arc.',
 thrust:'Double your damage in a narrow thrust.',
 flurry:'Four fast cuts, then a 2 s pause. Slows you 50% mid-cut.',
 'classic-shuriken':'Throw, grind and recall the blade.',
 'wide-shuriken':'Hit a wider area with the blade.',
 'ricochet-star':'Trade grinding for three extra bounces.',
 sunlance:'Charge a powerful beam of light.',
 'piercing-light':'Charge longer to pierce three enemies.',
 sunburst:'Spray a stream of light pellets.',
 'solar-mine':'Plant mines as pellets hit the ground.',
 'nova-impact':'Twelve hits in a row trigger a nova; consumes energy twice as fast.',
 'homing-comet':'Lock onto four enemies at once.',
 'cluster-comet':'Split each comet into three sparks.',
 'focused-comet':'Concentrate all four comets on one enemy.',
 'twin-volley':'Double your locks and energy cost.',
 'stacked-lock':'Spread or stack your four locks freely.',
 sunfall:'Strike an area after a brief delay.',
 'solar-cataclysm':'Create a field that pulses for five seconds.',
 'solar-singularity':'Focus on one enemy and burn nearby targets.',
 'rush-momentum':'Run straight to build speed.',
 'momentum-engine':'Sustain high speed to cut charge costs.',
 afterimage:'Turn or jump at speed to leave a decoy.',
 'fail-safe':'Recover charge when you nearly run dry.',
 overclock:'Spend extra charge for a burst of damage.',
 'kinetic-recovery':'Recover charge with jumps and sharp turns.',
 'em-disruption':'Briefly stun smaller robots on hit.',
 'rapid-response':'Switch targets to build damage.',
 'living-battery':'Bank damage to help pay for attacks.',
 'aerial-master':'Hit from above to regain an air jump.',
 'shadow-rhythm':'Alternate attacks to shorten cooldowns.',
 'hunters-focus':'Deal more damage to isolated enemies.',
 'ninja-momentum':'Chain jumps and dashes to hit harder.',
 'clean-execution':'Cut cooldowns with precise hits and kills.',
 'smoke-mirrors':'Dodge a hit just after an evasive move.',
 'chain-assassin':'Chain kills to shorten cooldowns.',
 'solar-reserve':'Store extra energy during Communion.',
 'solar-efficiency':'Recover energy when attacks connect.',
 'radiant-armor':'Spend energy to absorb incoming damage.',
 'solar-overload':'Keep charging at full energy for extra damage.',
 'light-absorption':'Recharge faster during Communion.',
 'radiant-positioning':'Hold your ground to deal more damage.',
 'thermal-feedback':'Build heat to charge and lock faster.',
 'last-light':'Recover energy and stagger nearby enemies when low.',
 'unbound-blink':'Double the energy cost to blink without delay.'
};

const art={
 bolt:'M38 4 11 36h18L23 60l30-35H35z',
 chain:'M5 15h16l8 13h12l10-12h9M5 48h16l8-13h12l10 12h9M12 32h42',
 burst:'M32 3v13M32 48v13M3 32h13M48 32h13M11 11l10 10M43 43l10 10M11 53l10-10M43 21l10-10M32 21l10 11-10 11-10-11z',
 orb:'M49 20a20 20 0 1 1-34 0 20 20 0 0 1 34 0M9 33C-12 65 78 21 54 23M35 18 23 34h9l-3 10 12-16h-9z',
 fist:'M13 38 7 24l6-6 8 11-6-15 7-4 8 15-4-16 8-2 6 16-2-14 8 1 8 22-3 12-16 11-15-6-8-15 9-4 11 8 6-4',
 blade:'M10 54 26 38M15 34l15 15M23 36l16-23 19-7-7 19-23 16zM26 38 51 14',
 star:'M31 7 38 23 57 16 44 34 56 51 35 45 22 59 21 40 3 32 22 26zM36 32a5 5 0 1 0-10 0 5 5 0 1 0 10 0',
 arc:'M6 50Q10 14 58 9Q26 22 6 50ZM23 51Q32 29 56 26',
 dash:'M6 18h23M4 31h14M10 44h17M26 14l18 18-18 18M41 14l18 18-18 18',
 sun:'M32 5v12M32 47v12M5 32h12M47 32h12M13 13l8 8M43 43l8 8M13 51l8-8M43 21l8-8M32 21a11 11 0 1 1 0 22 11 11 0 0 1 0-22',
 ray:'M4 47 48 8 18 54zM37 35l16-19M31 50l24-25M6 28l18-17',
 meteor:'M8 43a13 13 0 0 0 24 8L56 7 21 31 26 19zM15 44a5 5 0 1 0 10 0 5 5 0 1 0-10 0',
 shield:'M32 5 54 14v16Q52 48 32 59 12 48 10 30V14zM32 16v28M22 28h20',
 pulse:'M3 33h13l7-18 11 36 8-27 5 9h14',
 ring:'M32 4 56 18v28L32 60 8 46V18zM32 16l14 16-14 16-14-16z'
};
const icons={
 'lightning-beam':['burst','chain','pulse','orb'],'welding-beam':['burst','pulse','dash'],
 'ball-lightning':['orb','ring','burst'],'thunder-punch':['fist','burst','bolt'],'sky-strike':['bolt','ray','burst'],
 kunai:['blade','ring','ray','dash'],'shadow-strike':['dash','blade','ring'],slash:['arc','blade','dash'],'laser-star':['star','burst','chain'],'shadow-legion':['dash','blade','ring'],
 sunlance:['ray','dash','arc'],sunburst:['sun','orb','burst'],comet:['meteor','burst','ray','chain','ring'],sunfall:['sun','burst','ring'],'solar-flare':['sun','ring','burst']
};
function icon(name){
 return `<svg aria-hidden="true" viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linejoin="round" stroke-linecap="round"><path d="${art[name]}"/></svg>`;
}
function equip(screen,item){
 const {ability}=screen.feature,build=screen.draft();
 if(ability){
  if(ability.slot==='ultimate')build.ultimate=ability.id;
  else if(!build.basics.includes(ability.id))build.basics[0]=ability.id;
  build.variants[ability.id]=item.id;
 }else build.passives=[item.id];
 screen.store.setLoadout(screen.hero,build);
}
export function renderQuick(screen,esc){
 const {hero,store,feature,dialog,mission,spend}=screen,build=screen.draft();
 const {ability,items=[],label}=feature||{},id=ability?.id;
 const offset=screen.quickOffset,visible=items.slice(offset,offset+3);
 const equipped=item=>ability?([...build.basics,build.ultimate].includes(id)&&build.variants[id]===item.id):build.passives.includes(item.id);
 const owned=item=>ability?store.variantUnlocked(hero,id,item.id):store.passiveUnlocked(hero,item.id);
 const price=item=>ability?store.variantPrice(id,item.id):store.passivePrice();
 const pending=items.find(x=>x.id===screen.pendingBuy);
 const title=feature?ability?.name||'Choose a passive':spend?'Nothing to unlock yet':'Ready to deploy';
 const card=item=>{
  const selected=equipped(item),confirm=pending===item,locked=!owned(item),cost=price(item);
  const i=ability?ability.variants.indexOf(item):items.indexOf(item);
  const glyph=icons[id]?.[i]||['shield','pulse','ring','dash','star','sun','burst','orb','bolt'][i%9];
  const status=selected?'✓ Equipped':confirm?'Confirm unlock':locked?'⬡ '+cost.toLocaleString()+' points':'Equip';
  return `<button type="button" class="ql-card${confirm?' confirm':''}" data-choice="${item.id}" aria-pressed="${selected}" ${locked&&store.points<cost?'disabled':''}>
   ${icon(glyph)}<strong>${esc(item.name)}</strong><span>${esc(benefits[item.id]||item.summary)}</span><b>${status}</b></button>`;
 };
 const page=items.length>3?`<div class="ql-pages"><button data-move="-1" aria-label="Previous choices" ${offset?'':'disabled'}>‹</button><span>${offset+1}–${offset+visible.length} / ${items.length}</span><button data-move="1" aria-label="More choices" ${offset+3<items.length?'':'disabled'}>›</button></div>`:'';
 const replace=ability&&![...build.basics,build.ultimate].includes(id)?abilityById(ability.slot==='ultimate'?build.ultimate:build.basics[0]):null;
 const hint=pending?'Unlock and equip '+pending.name+' for '+price(pending).toLocaleString()+' points?':screen.notice;
 dialog.innerHTML=`<div class="ql" data-character="${hero}">
  <div class="ql-portrait" aria-hidden="true"></div>
  <div class="ql-head"><button data-back aria-label="Back to hero selection">‹</button><strong>${esc(HEROES[hero].name)}</strong><span>${spend?'Spend mission points':'Mission 0'+mission}</span>${spend?'':'<button data-quick-skip>Skip »</button>'}</div>
  <div class="ql-scroll"><div class="ql-content">
   <div class="ql-meta"><span>${label||'Your loadout'}</span><b>⬡ &nbsp;${store.points.toLocaleString()} points</b></div>
   <div class="ql-title"><h2 id="loadout-title" tabindex="-1">${esc(title)}</h2>${page}</div>
   ${replace?`<p class="ql-replace">Equipping replaces ${esc(replace.name)}</p>`:''}
   ${feature?`<div class="ql-cards">${visible.map(card).join('')}</div>
   <p class="ql-note">(Purchased unlocks are unlocked permanently)</p>
   <div class="ql-status" role="status">${esc(hint)}</div>`:`<p class="ql-ready">${spend?'Every unlock you can afford is already yours. Earn more points to unlock new variants.<br>':''}${[...build.basics,build.ultimate].map(a=>esc(abilityById(a).name)).join(' &nbsp;·&nbsp; ')}</p>`}
  </div></div>
  <div class="ql-foot"><button data-full>See full loadout <span class="ql-out" aria-hidden="true">→</span></button><button data-deploy>${spend?'Done':'Start mission'} <span>→</span></button></div>
 </div>`;
 const find=s=>dialog.querySelector(s);
 find('[data-back]').onclick=()=>{screen.pendingBuy=null;screen.back();};
 find('[data-full]').onclick=()=>{
  screen.pendingBuy=null;screen.notice='';screen.stage='build';screen.render();find('h2').focus();
 };
 find('[data-deploy]').onclick=()=>{
  sfx.play('impactMetal',{ui:true,volume:.8,rate:.8});screen.deploy();
 };
 const skip=find('[data-quick-skip]');if(skip)skip.onclick=find('[data-deploy]').onclick;
 for(const b of dialog.querySelectorAll('[data-move]'))b.onclick=()=>{
  const previous=Math.floor((offset-1)/3)*3;
  screen.quickOffset=Number(b.dataset.move)<0?Math.max(0,previous):Math.min(items.length-3,offset+3);
  screen.pendingBuy=null;screen.notice='';screen.render();find('[data-choice]').focus();
 };
 for(const b of dialog.querySelectorAll('[data-choice]'))b.onclick=()=>{
  const item=items.find(x=>x.id===b.dataset.choice);
  screen.notice='';
  if(!owned(item)&&pending!==item)screen.pendingBuy=item.id;
  else{
   screen.pendingBuy=null;
   const result=owned(item)?{ok:true}:ability?store.buyVariant(hero,id,item.id):store.buyPassive(hero,item.id);
   if(result.ok){
    equip(screen,item);screen.notice=item.name+' equipped';
   }else screen.notice='Unable to unlock. Check your points.';
  }
  sfx.play('laserRetro',{ui:true,volume:.5,rate:1.6});
  screen.render();find('[data-choice="'+item.id+'"]').focus();
 };
}

// One equipped slot as the loadout screens show it: names, hotkey and the short description.
function loadoutRows(build){
 const rows=[];
 build.basics.forEach((id,n)=>rows.push({kind:'basic',index:n,id,label:'Main ability 0'+(n+1)}));
 rows.push({kind:'ultimate',index:0,id:build.ultimate,label:'Ultimate'});
 build.passives.forEach((id,n)=>rows.push({kind:'passive',index:n,id,label:'Passive perk'}));
 return rows;
}
function slotInfo(build,r){
 let name,variant='',text,glyph='shield',key='';
 if(r.kind==='passive'){const perk=passiveById(r.id);if(!perk)return null;name=perk.name;text=benefits[perk.id]||perk.summary;}
 else{
  const ability=abilityById(r.id),v=ability.variants.find(x=>x.id===build.variants[r.id])||ability.variants[0];
  name=ability.name;variant=v.name!==name?v.name:'';text=benefits[v.id]||v.summary;glyph=icons[r.id]?.[ability.variants.indexOf(v)]||'burst';
  key=controls.labelOf(build,r.id)||(r.kind==='ultimate'?controls.label('ultimate'):'');
 }
 return {name,variant,text,glyph,key};
}
// The pause menu's side panel: the equipped kit with hotkeys and short descriptions (the same values as the pre-mission review).
export function loadoutSummaryHtml(hero,build,esc){
 const items=loadoutRows(build).map(r=>({r,i:slotInfo(build,r)})).filter(x=>x.i).map(({r,i})=>`<li class="pl-${esc(r.kind)}"><span class="pl-key">${i.key?`<kbd>${esc(i.key)}</kbd>`:'<kbd class="is-passive">●</kbd>'}</span><div><b>${esc(i.name)}</b>${i.variant?`<em>${esc(i.variant)}</em>`:''}<small>${esc(r.label)}</small><p>${esc(i.text||'')}</p></div></li>`).join('');
 return `<aside class="pause-loadout" aria-label="Current loadout"><p class="pause-eyebrow">LOADOUT</p><h3>${esc(HEROES[hero]?.name||'Your hero')}</h3><ul>${items}</ul></aside>`;
}

// Pre-mission: what is equipped, its hotkey and a short description. Clicking a row opens a dropdown of replacements for that slot.
export function renderReview(screen,esc){
 const {hero,store,dialog,mission}=screen,build=screen.draft();
 const rows=loadoutRows(build);
 const equippedIds=[...build.basics,build.ultimate];
 const options=r=>r.kind==='passive'
  ?heroPassives(hero).filter(x=>x.id!==r.id&&store.passiveUnlocked(hero,x.id)).map(x=>({id:x.id,name:x.name,text:benefits[x.id]||x.summary}))
  :heroAbilities(hero,r.kind).filter(a=>!equippedIds.includes(a.id)).map(a=>({id:a.id,name:a.name,text:benefits[a.variants[0].id]||a.variants[0].summary}));
 const row=r=>{
  const info=slotInfo(build,r);if(!info)return '';const {name,variant,text,glyph,key}=info;
  const slot=r.kind+':'+r.index,open=screen.reviewOpen===slot,list=open?options(r):[];
  const drop=open?`<div class="ql-swap" role="listbox" aria-label="Replace ${esc(name)}">${list.length?list.map(o=>`<button type="button" role="option" data-swap="${slot}" data-id="${o.id}"><strong>${esc(o.name)}</strong><span>${esc(o.text||'')}</span></button>`).join(''):'<p class="ql-note">No other choices unlocked for this slot.</p>'}</div>`:'';
  return `<div class="ql-slot${open?' is-open':''}"><button type="button" class="ql-card is-review" data-slot="${slot}" aria-expanded="${open}">${icon(glyph)}<strong>${esc(name)}</strong><span>${variant?`<em>${esc(variant)}</em>`:''}${esc(text||'')}</span><b>${key?`<kbd>${esc(key)}</kbd>`:''}${r.label} <i aria-hidden="true">${open?'▴':'▾'}</i></b></button>${drop}</div>`;
 };
 dialog.innerHTML=`<div class="ql" data-character="${hero}">
  <div class="ql-portrait" aria-hidden="true"></div>
  <div class="ql-head"><button data-back aria-label="Back to mission briefing">‹</button><strong>${esc(HEROES[hero].name)}</strong><span>Mission 0${mission}</span></div>
  <div class="ql-scroll"><div class="ql-content">
   <div class="ql-meta"><span>Equipped abilities</span></div>
   <div class="ql-title"><h2 id="loadout-title" tabindex="-1">Your loadout</h2></div>
   <div class="ql-cards" data-count="${rows.length}">${rows.map(row).join('')}</div>
   <p class="ql-note">Select an ability to swap it. Unlock new variants from the mission report after a mission.</p>
   <div class="ql-status" role="status">${esc(screen.notice)}</div>
  </div></div>
  <div class="ql-foot"><button data-change>Unlock &amp; variants <span class="ql-out" aria-hidden="true">→</span></button><button data-deploy>Start mission <span>→</span></button></div>
 </div>`;
 const find=s=>dialog.querySelector(s);
 find('[data-back]').onclick=()=>screen.back();
 find('[data-change]').onclick=()=>{screen.setupQuick();screen.render();find('h2').focus();};
 find('[data-deploy]').onclick=()=>{sfx.play('impactMetal',{ui:true,volume:.8,rate:.8});screen.deploy();};
 for(const b of dialog.querySelectorAll('[data-slot]'))b.onclick=()=>{
  screen.reviewOpen=screen.reviewOpen===b.dataset.slot?null:b.dataset.slot;screen.notice='';screen.render();
  dialog.querySelector('[data-slot="'+b.dataset.slot+'"]')?.focus();
 };
 for(const b of dialog.querySelectorAll('[data-swap]'))b.onclick=()=>{
  const [kind,index]=b.dataset.swap.split(':');
  sfx.play('laserRetro',{ui:true,volume:.5,rate:1.6});
  screen.swapSlot(kind,Number(index),b.dataset.id);
  dialog.querySelector('[data-slot="'+b.dataset.swap+'"]')?.focus();
 };
}
