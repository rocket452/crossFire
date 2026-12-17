// Player volume settings: music and sound effects, 0..1, remembered in localStorage. Everything that makes sound reads these:
// MissionMusic and HoldSound scale their element volume, Sfx and the synthesized cues route through sfxOut(), a per-context gain.
import {PRESETS,getQuality,setQuality,bloomOption} from './quality-presets.js?v=r378x';
import {controlsHtml,bindControls} from './controls.js?v=legion-1';
import {perfTradeoffsHtml,bindPerfTradeoffs} from './perf-tradeoffs.js?v=r378x';
import {graphicsUpgradesHtml,bindGraphicsUpgrades} from './graphics-upgrades.js?v=r378x';
const KEY='crossfire.audio';
const clamp=v=>Math.min(1,Math.max(0,Number.isFinite(+v)?+v:1));
const listeners=new Set();
function load(){try{const s=JSON.parse(localStorage.getItem(KEY)||'{}');return{music:clamp(s.music??1),sfx:clamp(s.sfx??1)};}catch{return{music:1,sfx:1};}}
export const audioOptions={
 ...load(),
 set(kind,value){if(kind!=='music'&&kind!=='sfx')return;this[kind]=clamp(value);try{localStorage.setItem(KEY,JSON.stringify({music:this.music,sfx:this.sfx}));}catch{}for(const f of listeners)f(kind,this[kind]);},
 onChange(f){listeners.add(f);return()=>listeners.delete(f);}
};
// The old synthesized (oscillator) cues are silenced in the training arena, where only the recorded effects should play.
export const legacySound={enabled:true,world:false,set(on){this.enabled=!!on;for(const f of legacyListeners)f();},
 // The title screen mutes the world: synthesized cues stop with the recorded ones.
 mute(on){this.world=!!on;for(const f of legacyListeners)f();}};
const legacyListeners=new Set();
// One gain node per AudioContext, between the synthesized cues and the speakers, following the sound-effects slider.
const outs=new WeakMap();
export function sfxOut(ctx){
 let g=outs.get(ctx);
 if(!g){g=ctx.createGain();const level=()=>legacySound.enabled&&!legacySound.world?audioOptions.sfx:0;g.gain.value=level();g.connect(ctx.destination);outs.set(ctx,g);audioOptions.onChange(k=>{if(k==='sfx')g.gain.value=level();});legacyListeners.add(()=>{g.gain.value=level();});}
 return g;
}
// Slider block shared by the title Options dialog and the pause menu.
export function audioOptionsHtml(){
 const row=(kind,label)=>`<label class="audio-row"><span>${label}</span><input type="range" min="0" max="100" step="1" value="${Math.round(audioOptions[kind]*100)}" data-audio="${kind}" aria-label="${label} volume"><output>${Math.round(audioOptions[kind]*100)}%</output></label>`;
 const quality=`<label class="audio-row"><span>Quality</span><select data-quality aria-label="Graphics quality">${Object.keys(PRESETS).map(k=>`<option value="${k}"${k===getQuality()?' selected':''}>${PRESETS[k].label}</option>`).join('')}</select></label>`;
 const bloom=`<label class="audio-row"><span>Bloom (glow)</span><input type="checkbox" data-bloom aria-label="Bloom glow effect"${bloomOption.enabled?' checked':''}></label>`;
 return`<div class="audio-options">${row('music','Music')}${row('sfx','Sound effects')}${quality}${bloom}${graphicsUpgradesHtml()}${perfTradeoffsHtml()}${controlsHtml()}</div>`;
}
export function bindAudioOptions(root){
 for(const input of root.querySelectorAll('[data-audio]')){
  const out=input.parentElement.querySelector('output');
  input.oninput=()=>{audioOptions.set(input.dataset.audio,input.value/100);out.textContent=input.value+'%';};
 }
 for(const select of root.querySelectorAll('[data-quality]'))select.onchange=()=>setQuality(select.value);
 for(const box of root.querySelectorAll('[data-bloom]'))box.onchange=()=>bloomOption.set(box.checked);
 bindPerfTradeoffs(root);bindGraphicsUpgrades(root);bindControls(root);
}
// The title screen's Options dialog.
export class OptionsDialog{
 constructor(mount=document.body,onClose=()=>{}){this.onClose=onClose;
  const d=this.dialog=document.createElement('dialog');d.className='options-dialog';d.setAttribute('aria-labelledby','options-title');
  d.addEventListener('cancel',e=>{e.preventDefault();this.close();});
  d.addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();if(!e.repeat)this.close();}e.stopPropagation();});
  d.addEventListener('click',e=>{if(e.target.closest?.('[data-options-close]'))this.close();});
  mount.append(d);
 }
 get isOpen(){return this.dialog.open;}
 open(){this.dialog.innerHTML=`<div class="pause-card"><p class="pause-eyebrow">OPTIONS</p><h2 id="options-title">Options</h2>${audioOptionsHtml()}<div class="pause-actions"><button type="button" data-options-close autofocus>Done</button></div></div>`;bindAudioOptions(this.dialog);if(!this.dialog.open)this.dialog.showModal();this.dialog.querySelector('[autofocus]')?.focus();}
 close(){if(this.dialog.open){this.dialog.close();this.onClose();}}
}
