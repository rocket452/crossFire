// Missions 2 and 4: one health bar per TITAN-06 along the top of the screen while the Titans are in the fight.
export class TitanBars{
 constructor(host,{label='TITAN-06'}={}){this.label=label;
  this.el=document.createElement('div');this.el.className='titan-bars';this.el.hidden=true;host.append(this.el);this.bars=[];
 }
 // titans: the active TitanBoss list. A bar appears when its Titan spawns and greys out once it is down.
 update(titans=[]){
  const live=this.live=titans.filter(t=>t.spawned);
  if(this.el.hidden!==!live.length)this.el.hidden=!live.length;
  while(this.bars.length<live.length){
   const el=document.createElement('div');el.className='titan-bar';
   el.innerHTML='<div class="titan-bar-top"><b></b><span></span></div><div class="titan-bar-meter" role="progressbar" aria-valuemin="0" aria-valuemax="100"><i></i></div>';
   this.el.append(el);this.bars.push({el,name:el.querySelector('b'),pct:el.querySelector('span'),meter:el.querySelector('.titan-bar-meter'),fill:el.querySelector('i'),key:''});
  }
  this.bars.forEach((b,n)=>{
   const t=live[n];if(b.el.hidden!==!t)b.el.hidden=!t;if(!t)return;
   const u=t.combatUnit,max=Math.max(1,u?.maxHealth||1),hp=t.dead?0:Math.max(0,Math.min(max,u?.health??max)),p=Math.round(hp/max*100),key=n+'|'+p+'|'+(t.dead?1:0)+'|'+(t.overdrive?1:0);
   if(key===b.key)return;b.key=key;
   b.name.textContent=this.label+' · '+(n+1);b.pct.textContent=t.dead?'DOWN':p+'%';b.fill.style.width=p+'%';b.meter.setAttribute('aria-valuenow',p);
   b.el.classList.toggle('is-dead',!!t.dead);b.el.classList.toggle('is-overdrive',!!t.overdrive&&!t.dead);
  });
 }
 // The player struck this unit: its bar gets the same red flash and kick as the boss bar.
 flash(unit){const n=this.live?.findIndex(t=>t.combatUnit===unit)??-1,b=this.bars[n];if(!b)return;b.el.classList.remove('is-hit-flash');void b.el.offsetWidth;b.el.classList.add('is-hit-flash');}
 hide(){this.el.hidden=true;}
}
