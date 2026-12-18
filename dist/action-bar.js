// World-of-Warcraft style action bar along the bottom of the view: one slot per ability with its hotkey and a symbol, the
// ability name on hover, and the hero's health bar and resource bar (if the hero has one) stacked above the slots.
// Pure DOM; it only writes to the page when a value changes. Slots come from the real bindings (ninja-hero.js, speedster.js,
// luxmancer.js); heroes the player cannot control directly show no bar.
import {abilityById,passiveById} from './loadout-catalog.js?v=flare-1';
import {controls} from './controls.js?v=flare-1';
export const ACTION_BARS=Object.freeze({
 ferro:{label:'PAINTER',resource:null,slots:[
  {key:'Shift',symbol:'〽',name:'Paint',tip:'Hold to paint a rail and grind. W pushes, S brakes, A/D carve.'},
  {key:'↑ ↓',symbol:'↗',name:'Ramp',tip:'Raise or lower the rail ahead'},
  {key:'Q E',symbol:'↔',name:'Lean',tip:'Lean into hard turns to stay balanced'},
  {key:'C',symbol:'↧',name:'Pump',tip:'Crouch downhill and release uphill'},
  {key:'Space',symbol:'↟',name:'Jump',tip:'Release Shift and press again on descent to catch'},
  {key:'LMB',symbol:'•',name:'Ink shot',tip:'Hold to fire while grinding'}]},
 ninja:{label:'KAGE',resource:null,slots:[
  {key:'Shift',symbol:'⇢',name:'Dash',tip:'Dash toward the reticle (kills reset it)'},
  {key:'Space',symbol:'↟',name:'Jump',tip:'High jump · double jump · wall jump'},
  {key:'LMB',symbol:'➶',name:'Kunai',tip:'Throw a kunai (hold to store more)'},
  {key:'RMB',symbol:'✦',name:'Laser Star',tip:'Hold to charge, release to throw, tap to stop or recall'},
  {key:'R',symbol:'☾',name:'Slash',tip:'Slash everything in a forward half circle'},]},
 volt:{label:'VOLT RUSH',resource:{name:'CHARGE',color:'#58d6ff'},slots:[
  {key:'Shift',symbol:'»',name:'Sprint Boost',tip:'Sprint boost · run up walls and over roofs'},
  {key:'Space',symbol:'↟',name:'Jump'},
  {key:'LMB',symbol:'ϟ',name:'Lightning Bolts',tip:'Click or hold for rapid bolts; slows you 55% while firing'},
  {key:'RMB',symbol:'✊',name:'Thunder Punch',tip:'Hold to charge, release to punch'},
  {key:'C',symbol:'●',name:'Electric Bomb',tip:'Lobs a bomb that marks its blast circle'},
  {key:'R',symbol:'∿',name:'Welding Beam',tip:'Hold to weld with the energy beam'}]},
 vampire:{label:'DIGITAL VAMPIRE',resource:{name:'BLOOD',color:'#ff2448'},slots:[
  {key:'Alt',symbol:'»',name:'Run / Boost',tip:'Hold to sprint or accelerate in flight'},
  {key:'Space',symbol:'↟',name:'Jump / Climb',tip:'Climb in flight · Ctrl to descend'},
  {id:'vclaw',key:'LMB',symbol:'⚔',name:'Pounce / Crimson Harpoon',tip:'Ground · Pounce and feed or claw up close. Air · Hold and release along your flight path. Dive for power. Costs 32 blood, refunds 8 on hit. Lunge, pounce or dive onto marked prey for +60 damage.'},
  {id:'vbite',key:'RMB',symbol:'🩸',name:'Bite Lunge',tip:'Lunge right after Harpoon to tear out the mark. Feed on contact. You still take damage.'},
  {id:'vdive',key:'Q',symbol:'↯',name:'Dive Bomb',tip:'Spend 10 blood. Dive steeply for a stronger shockwave. Hit directly to latch or land exposed for 0.4s.'},
  {id:'vmist',key:'Shift',symbol:'☁',name:'Bat Burst',tip:'Use WASD to redirect speed or Space to burst upward. Dodge at the start to refund blood.'},
  {key:'R',symbol:'✹',name:'Crimson Reversal',tip:'Latched · Spend 25 blood to strike and launch away.'},
  {key:'V',symbol:'◎',name:'Predator Vision',tip:'Reveal enemies and their health'},
  {key:'C',symbol:'🦇',name:'Take Off',tip:'Transform into a bat and take off (also works mid-jump)'},
  {key:'E',symbol:'⇩',name:'Release / Land',tip:'Drop from your prey or land from flight'}]},
 lux:{label:'LUXMANCER',resource:{name:'SOLAR',color:'#ffd35c'},slots:[
  {key:'Shift',symbol:'»',name:'Sprint'},
  {key:'Space',symbol:'↟',name:'Jump'},
  {key:'LMB',symbol:'☀',name:'Sunlance',tip:'Hold to fire a piercing beam of light'},
  {key:'Q',symbol:'✺',name:'Sunburst'},
  {key:'E',symbol:'✧',name:'Light Volley',tip:'Hold to mark and scatter light across a squad'},
  {key:'RMB',symbol:'⌕',name:'Zoom',tip:'Hold to zoom in'},
  {key:'Z',symbol:'☄',name:'Celestial Judgment',tip:'Marks a circle, then a celestial being strikes it'},
  {id:'blink',key:'X',symbol:'⌖',name:'Solar Blink',tip:'Teleport to the aimed spot; press again to return (free)'}]}
});
// Real numbers from the hero configs: energy cost ('/s' = drained while held) and cooldown in seconds.
// The bar follows the player's selected loadout: always-available movement/utility slots, then one slot per equipped
// ability (basics, then the ultimate) with its real key, cost, cooldown and chosen variant from the catalog.
const UTILITY={ninja:['Space'],volt:['Shift','Space'],lux:['Shift','Space','RMB','X']};
const ABILITY_SLOT={
 'lightning-beam':{key:'LMB',symbol:'ϟ'},'welding-beam':{key:'R',symbol:'∿'},'ball-lightning':{key:'V',symbol:'◉'},'sky-strike':{key:'Z',symbol:'⇟'},'thunder-punch':{key:'C',symbol:'✊'},'charged-orb':{key:'LMB',symbol:'⦿'},'volt-bomb':{key:'C',symbol:'●'},
 'kunai':{key:'LMB',symbol:'➶'},'laser-star':{key:'RMB',symbol:'✦'},'shadow-strike':{key:'Shift',symbol:'⇢'},'shadow-legion':{key:'X',symbol:'⚇'},'slash':{key:'R',symbol:'☾'},
 'sunlance':{key:'LMB',symbol:'☀'},'sunburst':{key:'Q',symbol:'✺'},'comet':{key:'E',symbol:'✧'},'solar-flare':{key:'Z',symbol:'✹'},'sunfall':{key:'V',symbol:'☄'},'solar-cannon':{key:'V',symbol:'⌖'}
};
export function barFor(heroId,loadout){
 const base=ACTION_BARS[heroId];if(!base||!loadout)return base;
 const ids=[...(loadout.basics||[]),loadout.ultimate].filter(Boolean),abilities=ids.map(abilityById).filter(a=>a&&a.hero===heroId);
 // The first basic is the Primary attack, the second the Secondary attack and the ultimate its own key (all rebindable in Options).
 const picked=abilities.map(a=>{
  const m=ABILITY_SLOT[a.id]||{key:a.keys.split(/\s|·/)[0],symbol:'✦'},variant=a.variants.find(v=>v.id===loadout.variants?.[a.id]),key=controls.labelOf(loadout,a.id)||m.key;
  return{id:a.id,key,symbol:m.symbol,name:a.name+(variant?' · '+variant.name:''),tip:variant?.change||a.description,cost:a.cost,cooldown:a.cooldown,ultimate:a.slot==='ultimate'};
 });
 const taken=new Set(picked.map(x=>x.key));
 const util=base.slots.filter(x=>(UTILITY[heroId]||[]).includes(x.key)&&!taken.has(x.key));
 const passive=(loadout.passives||[]).map(passiveById).filter(Boolean);
 // Shadow Arrival is a Kunai variant: its Q slot exists only while that variant is equipped (greyed until a target carries three marks).
 if(heroId==='ninja'&&loadout.variants?.kunai==='shadow-arrival')picked.push({id:'shadow-arrival',key:'Q',symbol:'◈',name:'Shadow Arrival',tip:'With three marks on one enemy, teleport behind it and backstab'});
 // Stocked Strike shows its dash charges as the resource bar.
 const stocked=heroId==='ninja'&&(loadout.basics||[]).includes('shadow-strike')&&loadout.variants?.['shadow-strike']==='dash-charges';
 return{...base,...(stocked?{resource:{name:'DASH CHARGES',color:'#b48cff'}}:{}),slots:[...util,...picked],passives:passive.map(x=>x.name),loadout:true};
}
const STATS={
 ninja:{Shift:{cd:6},LMB:{cd:1},RMB:{cd:1.5},R:{cd:1}},
 volt:{LMB:{cost:'17.5/s'},E:{cost:'22/s'},RMB:{cost:25},C:{cost:40,cd:6},R:{cost:'17.5/s'}},
 lux:{LMB:{cost:5,cd:.85},Q:{cost:'0.5 per shot'},E:{cost:'3 per target',cd:4},Z:{cost:75,cd:6},X:{cost:25,cd:2.5}}
};
export const statLine=(id,s)=>{if(s.cost!=null||s.cooldown!=null){const f=v=>v&&!/^none$/i.test(v)?v:'';return '<span class="ab-stats">'+(f(s.cost)?'<i>Cost '+esc(f(s.cost))+'</i>':'')+(f(s.cooldown)?'<i>Cooldown '+esc(f(s.cooldown))+'</i>':'')+'</span>';}const t=STATS[id]?.[s.key];if(!t)return '';const unit=id==='lux'?'solar':'charge';return '<span class="ab-stats">'+(t.cost!=null?'<i>Cost '+esc(t.cost)+' '+unit+'</i>':'')+(t.cd?'<i>Cooldown '+t.cd+' s</i>':'')+'</span>';};
export const esc=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
export class ActionBar{
 constructor(viewer){
  this.el=document.createElement('div');this.el.className='action-bar';this.el.hidden=true;this.el.setAttribute('role','toolbar');this.el.setAttribute('aria-label','Abilities');
  this.top=document.createElement('div');this.top.className='ab-top';
  this.resource=document.createElement('div');this.resource.className='ab-resource';this.resource.hidden=true;
  this.resource.innerHTML='<div class="ab-res-top"><span class="ab-res-name"></span><b class="ab-res-num"></b></div><div class="ab-res-track"><i class="ab-res-fill"></i></div><div class="ab-res2-list"></div>';
  this.slots=document.createElement('div');this.slots.className='ab-slots';
  this.el.append(this.top,this.resource,this.slots);viewer.append(this.el);
  this.resName=this.resource.querySelector('.ab-res-name');this.resNum=this.resource.querySelector('.ab-res-num');this.resFill=this.resource.querySelector('.ab-res-fill');this.res2List=this.resource.querySelector('.ab-res2-list');this.res2Bars=[];
  this.hero=null;this.bar=null;this.sig='';this.last='';this.cd=[];this.nodes=[];this.down=new Set();
  // A slot lights up while its key / mouse button is held.
  const slotsFor=t=>{const bar=this.bar;return bar?bar.slots.map((x,i)=>x.key===t?i:-1).filter(i=>i>=0):[];};
  const keyName=e=>e.key===' '?'Space':e.key==='Shift'?'Shift':e.key.length===1?e.key.toUpperCase():e.key;
  const set=(t,on)=>{for(const i of slotsFor(t))this.nodes[i]?.classList.toggle('is-lit',on);if(on)this.down.add(t);else this.down.delete(t);};
  if(typeof window!=='undefined'){
   window.addEventListener('keydown',e=>{if(!e.repeat&&!e.__xf)set(keyName(e),true);},true);window.addEventListener('keyup',e=>{if(!e.__xf)set(keyName(e),false);},true);
   const mb=b=>b===0?'LMB':b===1?'MMB':b===2?'RMB':'';window.addEventListener('mousedown',e=>{if(!e.__xf)set(mb(e.button),true);},true);window.addEventListener('mouseup',e=>{if(!e.__xf)set(mb(e.button),false);},true);
   window.addEventListener('blur',()=>{for(const t of [...this.down])set(t,false);});
  }
 }
 // Moves an existing health bar element into the bar so health, resource and abilities read as one block.
 adopt(el){if(el&&el.parentNode!==this.top){this.top.append(el);this.el.classList.add('has-health');}}
 setHero(id,loadout=null){
  const sig=id+'|'+JSON.stringify(loadout||null)+'|'+controls.signature();
  if(sig===this.sig)return;this.sig=sig;this.hero=id;this.last='';
  const bar=this.bar=barFor(id,loadout);this.el.hidden=!bar;document.body.classList.toggle('has-action-bar',!!bar);
  this.cd=[];this.nodes=[];
  if(!bar){this.slots.replaceChildren();this.resource.hidden=true;return;}
  this.el.dataset.hero=id;
  this.slots.innerHTML=bar.slots.map(s=>'<div class="ab-slot" tabindex="-1" aria-label="'+esc(s.name+' ('+s.key+')')+'"><span class="ab-sym">'+esc(s.symbol)+'</span><kbd class="ab-key">'+esc(s.key)+'</kbd><span class="ab-tip"><b>'+esc(s.name)+'</b><em>'+esc(s.key)+'</em>'+(s.tip?'<small>'+esc(s.tip)+'</small>':'')+statLine(id,s)+'</span><i class="ab-cd" hidden></i><span class="ab-cd-num" hidden></span></div>').join('');
  this.nodes=[...this.slots.children];this.cd=this.nodes.map(()=>({rem:0,total:0,lit:0}));
  this.resource.hidden=!bar.resource;
  if(bar.resource){this.resName.textContent=bar.resource.name;this.resFill.style.background='linear-gradient(180deg,'+bar.resource.color+',#ffffffaa 140%)';}
 }
 updateCooldowns(list){
  const now=performance.now();
  for(let i=0;i<this.nodes.length;i++){
   const c=this.cd[i],rem=Math.max(0,+list[i]||0),node=this.nodes[i];
   if(rem>c.rem+.05){c.total=rem;c.lit=now+260;node.classList.add('is-used');}   // a new cooldown just began: the ability was used
   if(c.lit&&now>c.lit){c.lit=0;node.classList.remove('is-used');}
   if(Math.abs(rem-c.rem)<.02&&c.shown===(rem>0))continue;
   c.rem=rem;c.shown=rem>0;
   const cd=node.querySelector('.ab-cd'),num=node.querySelector('.ab-cd-num');
   if(rem<=0||c.total<.6){cd.hidden=num.hidden=true;node.classList.remove('is-cooling');continue;}   // rapid-fire gaps are not worth a sweep
   const frac=Math.min(1,rem/Math.max(.01,c.total||rem));
   cd.hidden=num.hidden=false;node.classList.add('is-cooling');
   {const p=((1-frac)*100).toFixed(1),e=Math.min(100,(1-frac)*100+4).toFixed(1);// grayed out; a highlighted fill rises from the bottom as the ability recharges, its leading edge bright
    cd.style.background='linear-gradient(to top,#7fd8ff55 0,#9fe4ff77 '+p+'%,#ffffffee '+p+'%,#ffffffcc '+e+'%,transparent '+e+'%)';}
   num.textContent=rem>=10?String(Math.ceil(rem)):rem.toFixed(1);
  }
 }
 // resource: {value,max} or null.
 // cooldowns: remaining seconds per slot (same order as the slots; null/undefined = no cooldown on that ability).
 update(heroId,resource=null,cooldowns=null,loadout=null,locked=null){
  this.setHero(heroId,loadout);
  if(!this.bar)return;
  if(typeof cooldowns==='function')cooldowns=this.bar.slots.map(x=>cooldowns(x.id||x.key));
  if(cooldowns)this.updateCooldowns(cooldowns);
  // locked(id) greys a slot out without a timer (for example Shadow Arrival until a target carries three marks).
  if(typeof locked==='function')this.bar.slots.forEach((x,i)=>{const n=this.nodes[i];if(!n)return;const was=n.classList.contains('is-locked'),now=!!locked(x.id||x.key);n.classList.toggle('is-locked',now);if(was&&!now){n.classList.remove('is-armed');void n.offsetWidth;n.classList.add('is-armed');setTimeout(()=>n.classList.remove('is-armed'),1000);}});
  if(!resource)return;
  {const list=[].concat(resource.second||[]);   // one extra bar per equipped ability that has its own meter (bolt magazine / surge, Thunder Punch)
   while(this.res2Bars.length<list.length){const el=document.createElement('div');el.className='ab-res2';el.innerHTML='<div class="ab-res-top"><span class="ab-res2-name"></span><b class="ab-res2-num"></b></div><div class="ab-res-track"><i class="ab-res2-fill"></i></div>';this.res2List.append(el);this.res2Bars.push({el,name:el.querySelector('.ab-res2-name'),num:el.querySelector('.ab-res2-num'),fill:el.querySelector('.ab-res2-fill'),key:''});}
   this.res2Bars.forEach((b,n)=>{const q=list[n];if(b.el.hidden!==!q)b.el.hidden=!q;if(!q)return;const m=Math.max(1,q.max),v=Math.max(0,Math.min(m,q.value)),k=q.name+'|'+Math.round(v)+'/'+Math.round(m)+q.color;if(k===b.key)return;b.key=k;b.name.textContent=q.name;b.num.textContent=Math.round(v)+' / '+Math.round(m);b.fill.style.width=(v/m*100).toFixed(1)+'%';b.fill.style.background=q.color;});}
  this.resource.classList.toggle('is-surging',!!resource.surging);
  const max=Math.max(1,resource.max),v=Math.max(0,Math.min(max,resource.value)),key=Math.round(v)+'/'+max+(resource.surging?'s':'');
  if(key===this.last)return;this.last=key;
  this.resNum.textContent=Math.round(v)+' / '+Math.round(max);this.resFill.style.width=(v/max*100).toFixed(1)+'%';
 }
}
