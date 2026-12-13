// Mission 3: Pyroclast's Heat under his health bar, so a duel player can see the Heat their hits are building and when it overloads him (a burnout).
// It adds one row inside the existing boss health HUD (the .boss-health-hud element in index.html) and styles itself, so it needs
// no CSS file. Nothing here runs unless the Pyroclast duel kit does.
export class PyroclastHeatHud{
 constructor(doc=typeof document!=='undefined'?document:null){this.doc=doc;this.row=null;this.last='';}
 ensure(){
  if(this.row?.isConnected)return this.row;
  const host=this.doc?.querySelector?.('.boss-health-hud');if(!host)return null;
  const row=this.doc.createElement('div');row.className='boss-heat';row.setAttribute('role','progressbar');row.setAttribute('aria-label','Pyroclast heat');row.setAttribute('aria-valuemin','0');row.setAttribute('aria-valuemax','100');
  row.style.cssText='margin-top:6px';
  row.innerHTML='<div style="display:flex;justify-content:space-between;font-size:9px;letter-spacing:1px"><b style="font-weight:500">HEAT</b><span></span></div><div style="height:5px;margin-top:3px;overflow:hidden;border-radius:3px;background:#07191f"><span style="display:block;height:100%;width:100%;background:#ff7a2a"></span></div>';
  host.append(row);this.row=row;return row;
 }
 // `duel` is a PyroclastDuel (fraction, burnedOut, burnout).
 update(duel){
  const row=this.ensure();if(!row||!duel)return;
  const out=duel.burnedOut,pct=Math.round(duel.fraction*100),low=!out&&pct>=75;   // `low` now means close to overheating
  const key=out+':'+pct+':'+low;if(key===this.last)return;this.last=key;
  const bar=row.lastChild.firstChild,label=row.firstChild.lastChild;
  bar.style.width=(out?100:pct)+'%';bar.style.background=out?'#5aa9ff':low?'#ff3b1f':'#ff7a2a';
  label.textContent=out?'OVERHEATED · HIT HIM':pct+'%';label.style.color=out?'#9bd0ff':low?'#ff9d8a':'';
  row.setAttribute('aria-valuenow',String(out?100:pct));row.setAttribute('aria-valuetext',out?'Overheated':pct+' percent');
  row.firstChild.style.fontWeight=out?'700':'';
 }
 hide(){if(this.row)this.row.remove();this.row=null;this.last='';}
}
