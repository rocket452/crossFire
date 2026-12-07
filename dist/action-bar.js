// World-of-Warcraft style action bar along the bottom of the view: one slot per ability with its hotkey and a symbol, the
// ability name on hover, and the hero's health bar and resource bar (if the hero has one) stacked above the slots.
// Pure DOM; it only writes to the page when a value changes. Slots come from the real bindings (ninja-hero.js, speedster.js,
// luxmancer.js); heroes the player cannot control directly show no bar.
export const ACTION_BARS=Object.freeze({
 ninja:{label:'KAGE',resource:null,slots:[
  {key:'Shift',symbol:'⇢',name:'Dash',tip:'Dash toward the reticle (kills reset it)'},
  {key:'Space',symbol:'↟',name:'Jump',tip:'High jump · double jump · wall jump'},
  {key:'F',symbol:'➶',name:'Kunai',tip:'Throw a kunai (hold to store more)'},
  {key:'G',symbol:'✦',name:'Laser Star',tip:'Hold to charge, release to throw, tap to stop or recall'},
  {key:'R',symbol:'☾',name:'Slash',tip:'Slash everything in a forward half circle'},
  {key:'E',symbol:'◈',name:'Shadow Arrival',tip:'Teleport to a marked target'}]},
 volt:{label:'VOLT RUSH',resource:{name:'CHARGE',color:'#58d6ff'},slots:[
  {key:'Shift',symbol:'»',name:'Sprint Boost',tip:'Sprint boost · run up walls and over roofs'},
  {key:'Space',symbol:'↟',name:'Jump'},
  {key:'LMB',symbol:'ϟ',name:'Lightning Beam',tip:'Hold to sustain electricity; heavier with more charge'},
  {key:'E',symbol:'⁞',name:'Volt Barrage',tip:'Rapid hitscan shots that follow your charge'},
  {key:'RMB',symbol:'✊',name:'Thunder Punch',tip:'Hold to charge, release to punch'},
  {key:'C',symbol:'●',name:'Electric Bomb',tip:'Costs 40 charge · lobs a bomb that marks its blast circle'},
  {key:'R',symbol:'∿',name:'Welding Beam',tip:'Hold to weld with the energy beam'}]},
 lux:{label:'LUXMANCER',resource:{name:'SOLAR',color:'#ffd35c'},slots:[
  {key:'Shift',symbol:'»',name:'Sprint'},
  {key:'Space',symbol:'↟',name:'Jump'},
  {key:'LMB',symbol:'☀',name:'Sunlance',tip:'Hold to fire a piercing beam of light'},
  {key:'Q',symbol:'✺',name:'Sunburst'},
  {key:'E',symbol:'✧',name:'Light Volley',tip:'Hold to mark and scatter light across a squad'},
  {key:'RMB',symbol:'⌕',name:'Zoom',tip:'Hold to zoom in'},
  {key:'Z',symbol:'☄',name:'Celestial Judgment',tip:'Costs 75 · marks a circle, then a celestial being strikes it'},
  {key:'X',symbol:'⌖',name:'Solar Blink',tip:'Costs 25 · teleport to the aimed spot; press again to return'}]}
});
const esc=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
export class ActionBar{
 constructor(viewer){
  this.el=document.createElement('div');this.el.className='action-bar';this.el.hidden=true;this.el.setAttribute('role','toolbar');this.el.setAttribute('aria-label','Abilities');
  this.top=document.createElement('div');this.top.className='ab-top';
  this.resource=document.createElement('div');this.resource.className='ab-resource';this.resource.hidden=true;
  this.resource.innerHTML='<div class="ab-res-top"><span class="ab-res-name"></span><b class="ab-res-num"></b></div><div class="ab-res-track"><i class="ab-res-fill"></i></div>';
  this.slots=document.createElement('div');this.slots.className='ab-slots';
  this.el.append(this.top,this.resource,this.slots);viewer.append(this.el);
  this.resName=this.resource.querySelector('.ab-res-name');this.resNum=this.resource.querySelector('.ab-res-num');this.resFill=this.resource.querySelector('.ab-res-fill');
  this.hero=null;this.last='';
 }
 // Moves an existing health bar element into the bar so health, resource and abilities read as one block.
 adopt(el){if(el&&el.parentNode!==this.top){this.top.append(el);this.el.classList.add('has-health');}}
 setHero(id){
  if(id===this.hero)return;this.hero=id;this.last='';
  const bar=ACTION_BARS[id];this.el.hidden=!bar;document.body.classList.toggle('has-action-bar',!!bar);
  if(!bar){this.slots.replaceChildren();this.resource.hidden=true;return;}
  this.el.dataset.hero=id;
  this.slots.innerHTML=bar.slots.map(s=>'<div class="ab-slot" tabindex="-1" aria-label="'+esc(s.name+' ('+s.key+')')+'"><span class="ab-sym">'+esc(s.symbol)+'</span><kbd class="ab-key">'+esc(s.key)+'</kbd><span class="ab-tip"><b>'+esc(s.name)+'</b><em>'+esc(s.key)+'</em>'+(s.tip?'<small>'+esc(s.tip)+'</small>':'')+'</span></div>').join('');
  this.resource.hidden=!bar.resource;
  if(bar.resource){this.resName.textContent=bar.resource.name;this.resFill.style.background='linear-gradient(180deg,'+bar.resource.color+',#ffffffaa 140%)';}
 }
 // resource: {value,max} or null.
 update(heroId,resource=null){
  this.setHero(heroId);
  if(!ACTION_BARS[heroId]||!resource)return;
  const max=Math.max(1,resource.max),v=Math.max(0,Math.min(max,resource.value)),key=Math.round(v)+'/'+max;
  if(key===this.last)return;this.last=key;
  this.resNum.textContent=Math.round(v)+' / '+Math.round(max);this.resFill.style.width=(v/max*100).toFixed(1)+'%';
 }
}
