// The hero's health bar: big, centred near the bottom of the view, readable at a glance mid-fight.
// Colour follows how much is left (green, amber, red), a pale "ghost" trails behind damage so you see what you just lost,
// a blue strip shows shield, the bar flashes red when hit and green when healed, and below 30% it pulses with a red screen-edge warning.
// Pure DOM + CSS transitions: it only writes to the page when a value actually changes.
export class HeroHealthBar{
 constructor(viewer){
  this.el=document.createElement('div');this.el.className='hero-health';this.el.hidden=true;
  this.el.setAttribute('role','progressbar');this.el.setAttribute('aria-label','Hero health');this.el.setAttribute('aria-valuemin','0');
  this.el.innerHTML='<div class="hh-top"><span class="hh-name">HEALTH</span><b class="hh-num"></b></div><div class="hh-track"><i class="hh-ghost"></i><i class="hh-fill"></i><i class="hh-shield"></i></div>';
  this.vignette=document.createElement('div');this.vignette.className='hero-health-vignette';this.vignette.hidden=true;
  viewer.append(this.vignette,this.el);
  this.name=this.el.querySelector('.hh-name');this.num=this.el.querySelector('.hh-num');this.fill=this.el.querySelector('.hh-fill');this.ghost=this.el.querySelector('.hh-ghost');this.shieldBar=this.el.querySelector('.hh-shield');
  this.last=null;this.state='';
 }
 hide(){this.el.hidden=true;this.vignette.hidden=true;this.last=null;}
 flash(kind){this.el.classList.remove('is-hit','is-heal');void this.el.offsetWidth;this.el.classList.add(kind);}
 // build: {hp,maxHP,shield}. label: hero name. invincible: debug option, shows a badge instead of a bar.
 update(build,{label='HEALTH',invincible=false}={}){
  this.el.hidden=false;
  if(invincible){this.el.classList.add('is-invincible');this.set('name',label);this.set('num','INVINCIBLE');this.el.setAttribute('aria-valuenow','1');this.vignette.hidden=true;this.last=null;return;}
  this.el.classList.remove('is-invincible');
  const max=Math.max(1,build.maxHP),hp=Math.max(0,Math.min(max,build.hp)),pct=hp/max*100,shield=Math.max(0,build.shield||0);
  const key=Math.ceil(hp)+'/'+max+'/'+Math.ceil(shield);
  if(key===this.last)return;
  if(this.last!==null){const before=+this.last.split('/')[0];if(Math.ceil(hp)<before)this.flash('is-hit');else if(Math.ceil(hp)>before)this.flash('is-heal');}
  this.last=key;
  const state=pct<=30?'low':pct<=60?'mid':'high';
  if(state!==this.state){this.el.dataset.state=state;this.state=state;}
  this.vignette.hidden=state!=='low'||hp<=0;
  this.set('name',label);this.set('num',Math.ceil(hp)+' / '+max+(shield>0?'  +'+Math.ceil(shield)+' shield':''));
  this.fill.style.width=pct.toFixed(1)+'%';this.ghost.style.width=pct.toFixed(1)+'%';
  this.shieldBar.style.width=Math.min(100,shield/max*100).toFixed(1)+'%';this.shieldBar.hidden=shield<=0;
  this.el.setAttribute('aria-valuemax',String(max));this.el.setAttribute('aria-valuenow',String(Math.ceil(hp)));
 }
 set(field,text){const el=field==='name'?this.name:this.num;if(el.textContent!==text)el.textContent=text;}
}
