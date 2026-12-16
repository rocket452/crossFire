import {MODEL_CHOICES} from './model-options.js?v=r378x';
// "Models" strip: a row of selects for whichever heroes and enemies are selected right now. It fills itself in (and
// hides when nothing selected has alternate looks), so choosing a hero or an enemy is all it takes to see its options.
//  options: ModelOptions. heroIds() / enemyIds(): the selected characters. available(id,value): false greys a choice
//  out (its asset did not load). onReload(): called by the Apply button when a 'reload' choice changed.
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
export class ModelStrip {
 constructor(root,{options,heroIds=()=>[],enemyIds=()=>[],available=()=>true,onReload=()=>location.reload(),note=''}){
  Object.assign(this,{root,options,heroIds,enemyIds,available,onReload,note});
  root.classList.add('model-strip');root.hidden=true;
  root.addEventListener('change',event=>{const select=event.target.closest?.('select[data-model]');if(!select)return;options.set(select.dataset.model,select.value);this.refresh();});
  root.addEventListener('click',event=>{if(event.target.closest?.('[data-model-reload]'))onReload();});
  options.onChange(()=>this.refresh());
 }
 entries(){
  const seen=new Set(),out=[];
  for(const [ids,kind] of [[this.heroIds(),'hero'],[this.enemyIds(),'enemy']])for(const id of ids)if(MODEL_CHOICES[id]&&!seen.has(id)){seen.add(id);out.push(id);}
  return out;
 }
 refresh(){
  const ids=this.entries();this.root.hidden=!ids.length;if(!ids.length){this.root.innerHTML='';return;}
  const pending=this.options.pendingReload().filter(id=>ids.includes(id));
  this.root.innerHTML=`<b class="model-strip-title">Models</b><div class="model-strip-rows">${ids.map(id=>{
   const e=MODEL_CHOICES[id],current=this.options.get(id);
   return `<label class="model-row ${e.kind}"><span>${esc(e.name)}<em>${e.kind}</em></span><select data-model="${id}" aria-label="${esc(e.name)} model">${e.choices.map(([value,label])=>{const ok=this.available(id,value);return `<option value="${esc(value)}"${value===current?' selected':''}${ok?'':' disabled'}>${esc(label)}${ok?'':' (not loaded)'}</option>`;}).join('')}</select></label>`;}).join('')}</div>`
   +(pending.length?`<p class="model-strip-note">New hero looks load with the battle. <button type="button" data-model-reload>Apply &amp; reload</button></p>`:this.note?`<p class="model-strip-note">${esc(this.note)}</p>`:'');
 }
}
