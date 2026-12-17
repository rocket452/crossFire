// Configurable attack controls. The first equipped basic ability is the PRIMARY attack (left click by default), the second is the
// SECONDARY attack (right click) and the ultimate is bound to C. The player can rebind all three on the Options menu.
//
// Heroes still read their own legacy inputs (Volt's Shock is R, Kage's Slash is R, Lux's Sunburst is Q, ...). While the mouse is captured
// and a hero is playing with a loadout, this module swallows those legacy inputs and the three bound ones, then re-emits the legacy input of
// the ability that sits in the role's slot (a synthetic key or mouse event), so every ability keeps its exact hold/tap behaviour.
const KEY='crossfire.controls';
export const ROLES=Object.freeze(['primary','secondary','ultimate']);
export const ROLE_NAMES=Object.freeze({primary:'Primary attack',secondary:'Secondary attack',ultimate:'Ultimate'});
export const DEFAULT_BINDINGS=Object.freeze({primary:'Mouse0',secondary:'Mouse2',ultimate:'KeyC'});
// Movement and menu keys cannot be bound.
export const RESERVED=Object.freeze(['KeyW','KeyA','KeyS','KeyD','Space','Escape','Tab','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Enter','ShiftLeft','ShiftRight']);
const MOUSE=['LMB','MMB','RMB','Mouse 4','Mouse 5'];
export function bindingLabel(code){
 if(/^Mouse\d$/.test(code))return MOUSE[+code.slice(5)]||code;
 if(/^Key[A-Z]$/.test(code))return code.slice(3);
 if(/^Digit\d$/.test(code))return code.slice(5);
 return ({ShiftLeft:'Shift',ShiftRight:'Right Shift',ControlLeft:'Ctrl',AltLeft:'Alt',Backquote:'`',Minus:'-',Equal:'=',BracketLeft:'[',BracketRight:']',Semicolon:';',Quote:"'",Comma:',',Period:'.',Slash:'/',Backslash:'\\'})[code]||code;
}
const valid=c=>typeof c==='string'&&/^(Mouse[0-4]|Key[A-Z]|Digit\d|Shift(Left|Right)|Control(Left|Right)|Alt(Left|Right)|F\d{1,2}|Backquote|Minus|Equal|Bracket(Left|Right)|Semicolon|Quote|Comma|Period|Slash|Backslash)$/.test(c)&&!RESERVED.includes(c);
// Bindings saved before version 2 may hold the old default ultimate (E): treat that as unset so it moves to the new default (C).
function load(){let saved={};try{saved=JSON.parse(globalThis.localStorage?.getItem(KEY)||'{}')||{};}catch{}if(saved.v!==2&&saved.ultimate==='KeyE')delete saved.ultimate;const out={...DEFAULT_BINDINGS};for(const r of ROLES)if(valid(saved[r]))out[r]=saved[r];return dedupe(out);}
// Two roles never share an input: a later duplicate falls back to its default (or the first free one).
function dedupe(b){const used=new Set();for(const r of ROLES){if(used.has(b[r]))b[r]=[DEFAULT_BINDINGS[r],...Object.values(DEFAULT_BINDINGS)].find(c=>!used.has(c))||b[r];used.add(b[r]);}return b;}
const listeners=new Set();
export const controls={
 bindings:load(),provider:null,reload:null,
 get(role){return this.bindings[role];},
 label(role){return bindingLabel(this.bindings[role]);},
 signature(){return ROLES.map(r=>this.bindings[r]).join('|');},
 // Binding an input that another role uses swaps the two.
 set(role,code){
  if(!ROLES.includes(role)||!valid(code))return false;
  const other=ROLES.find(r=>r!==role&&this.bindings[r]===code);if(other)this.bindings[other]=this.bindings[role];
  this.bindings[role]=code;this.save();return true;
 },
 reset(){this.bindings={...DEFAULT_BINDINGS};this.save();},
 save(){try{globalThis.localStorage?.setItem(KEY,JSON.stringify({...this.bindings,v:2}));}catch{}for(const f of listeners)f();},
 onChange(f){listeners.add(f);return()=>listeners.delete(f);},
 // The role that fires an ability in this build: basics in order, then the ultimate.
 roleOf(loadout,id){if(!loadout)return null;if(id==='shadow-strike'&&(loadout.basics||[]).includes(id))return'shadow-strike';const basics=(loadout.basics||[]).filter(x=>x!=='shadow-strike'),i=basics.indexOf(id);if(i===0)return'primary';if(i===1)return'secondary';return loadout.ultimate===id?'ultimate':null;},
 labelOf(loadout,id){if(id==='shadow-strike'&&(loadout.basics||[]).includes(id))return'Shift';const r=this.roleOf(loadout,id);return r?this.label(r):null;}
};
// The input each ability reads when no loadout remaps it: a mouse button, or a key (e.key / e.code).
const K=(key,code)=>({key,code});
export const LEGACY=Object.freeze({
 volt:{'lightning-beam':{mouse:0},'charged-orb':{mouse:0},'welding-beam':K('r','KeyR'),'ball-lightning':K('v','KeyV'),'sky-strike':K('z','KeyZ'),'thunder-punch':{mouse:2},'volt-bomb':K('c','KeyC')},
 ninja:{kunai:{mouse:0},'laser-star':K('g','KeyG'),'thousand-cuts':K('x','KeyX'),'shadow-legion':K('x','KeyX'),'shadow-strike':K('Shift','ShiftLeft'),slash:K('r','KeyR')},
 lux:{sunlance:{mouse:0},sunburst:K('q','KeyQ'),comet:K('e','KeyE'),sunfall:K('v','KeyV'),'solar-cannon':K('v','KeyV'),'solar-flare':K('z','KeyZ')}
});
// Volt's Charged Orb and Lightning Bolts both read the left mouse button. When both are equipped they would collide, so the orb moves to its
// own synthetic key (read by Volt as the orb trigger) and each bound input fires exactly one of them.
export const ORB_KEY=K('j','KeyJ');
export function legacyFor(ctx,id){
 if(!ctx||!LEGACY[ctx.hero])return null;
 if(ctx.hero==='volt'&&id==='charged-orb'&&(ctx.basics||[]).includes('lightning-beam'))return ORB_KEY;
 return LEGACY[ctx.hero][id]||null;
}
// Alternate legacy triggers that must also be swallowed so only the bound inputs fire abilities.
const EXTRA={volt:{keys:['KeyF','KeyJ'],mouse:[]},ninja:{keys:['KeyF','ShiftRight'],mouse:[0,2]},lux:{keys:['KeyG'],mouse:[]}};
export function swallowSets(hero){
 const keys=new Set(EXTRA[hero]?.keys||[]),mouse=new Set(EXTRA[hero]?.mouse||[]);
 for(const l of Object.values(LEGACY[hero]||{})){if(l.code)keys.add(l.code);else mouse.add(l.mouse);}
 return{keys,mouse};
}
// ----- input interception -----
const held={};   // role -> the legacy input it is currently holding down
function context(){
 if(typeof document==='undefined'||!document.pointerLockElement)return null;
 const c=controls.provider?.();if(!c||!LEGACY[c.hero])return null;return c;
}
function emit(legacy,down,repeat=false){
 let ev;
 if(legacy.code){ev=new KeyboardEvent(down?'keydown':'keyup',{key:legacy.key,code:legacy.code,repeat,bubbles:true,cancelable:true});ev.__xf=true;document.body.dispatchEvent(ev);return;}
 ev=new MouseEvent(down?'mousedown':'mouseup',{button:legacy.mouse,buttons:down?(legacy.mouse===2?2:1):0,bubbles:true,cancelable:true,view:window});ev.__xf=true;(document.pointerLockElement||document.body).dispatchEvent(ev);
}
function roleEvent(role,down,e,ctx){
 if(down){
  const current=held[role];
  if(current){if(current.code&&e.repeat)emit(current,true,true);return;}
  const basics=(ctx.basics||[]).filter(id=>id!=='shadow-strike');
  const id=role==='shadow-strike'?'shadow-strike':{primary:basics[0],secondary:basics[1],ultimate:ctx.ultimate}[role],legacy=legacyFor(ctx,id);
  if(!legacy)return;held[role]=legacy;emit(legacy,true,false);
 }else if(held[role]){const legacy=held[role];held[role]=null;emit(legacy,false);}
}
function releaseAll(){for(const r of Object.keys(held))if(held[r]){const l=held[r];held[r]=null;emit(l,false);}}
function roleFor(code,ctx){if(ctx?.hero==='ninja'&&(ctx.basics||[]).includes('shadow-strike')&&(code==='ShiftLeft'||code==='ShiftRight'))return'shadow-strike';return ROLES.find(r=>controls.bindings[r]===code)||null;}
function handleKey(e,down){
 if(e.__xf)return;
 const ctx=context();if(!ctx){if(!down)releaseKeyRole(e.code);return;}
 if(e.target?.closest?.('input,textarea,select,[contenteditable="true"]'))return;
 const role=roleFor(e.code,ctx);
 if(role){e.stopPropagation();e.preventDefault();roleEvent(role,down,e,ctx);return;}
 // R is Volt's Magazine reload. The old Shock hotkey is gone (Shock is fired from the attack button), so the physical R key is free.
 if(ctx.hero==='volt'&&e.code==='KeyR'){e.stopPropagation();e.preventDefault();if(down&&!e.repeat)controls.reload?.();return;}
if(swallowSets(ctx.hero).keys.has(e.code)){e.stopPropagation();e.preventDefault();}
}
function releaseKeyRole(code){const role=(code==='ShiftLeft'||code==='ShiftRight')&&held['shadow-strike']?'shadow-strike':roleFor(code);if(role&&held[role])roleEvent(role,false,{},{});}
function handleMouse(e,down){
 if(e.__xf)return;
 const ctx=context();if(!ctx){if(!down){const role=roleFor('Mouse'+e.button);if(role&&held[role])roleEvent(role,false,e,{});}return;}
 const role=roleFor('Mouse'+e.button);
 // A click that began before pointer lock engaged was never remapped, so its release must reach the hero's own handler or the button stays stuck down.
 if(role&&!down&&!held[role]){roleEvent(role,false,e,ctx);return;}
 if(role){e.stopPropagation();e.preventDefault();roleEvent(role,down,e,ctx);return;}
 if(swallowSets(ctx.hero).mouse.has(e.button)){e.stopPropagation();e.preventDefault();}
}
if(typeof window!=='undefined'&&!window.__crossfireControls){
 window.__crossfireControls=true;
 window.addEventListener('keydown',e=>handleKey(e,true),true);window.addEventListener('keyup',e=>handleKey(e,false),true);
 window.addEventListener('mousedown',e=>handleMouse(e,true),true);window.addEventListener('mouseup',e=>handleMouse(e,false),true);
 window.addEventListener('blur',releaseAll);document.addEventListener('pointerlockchange',()=>{if(!document.pointerLockElement)releaseAll();});
}
// ----- Options menu block -----
export function controlsHtml(){
 const row=r=>`<div class="controls-row"><span>${ROLE_NAMES[r]}</span><button type="button" class="controls-key" data-bind="${r}" aria-label="Rebind ${ROLE_NAMES[r]}">${bindingLabel(controls.bindings[r])}</button></div>`;
 return`<div class="controls-options"><h4>Controls</h4>${ROLES.map(row).join('')}<button type="button" class="controls-reset" data-bind-reset>Reset controls</button><small>Your first equipped basic ability is the Primary attack, your second is the Secondary attack. Click a button, then press a key or mouse button.</small></div>`;
}
export function bindControls(root){
 const paint=()=>{for(const b of root.querySelectorAll('[data-bind]'))b.textContent=bindingLabel(controls.bindings[b.dataset.bind]);};
 const stop=controls.onChange(paint);
 for(const b of root.querySelectorAll('[data-bind]'))b.onclick=()=>{
  const role=b.dataset.bind;b.textContent='Press a key or button…';b.classList.add('is-listening');
  const done=()=>{b.classList.remove('is-listening');window.removeEventListener('keydown',onKey,true);window.removeEventListener('mousedown',onMouse,true);paint();};
  const take=code=>{if(code!=='Escape')controls.set(role,code);done();};
  const onKey=e=>{e.preventDefault();e.stopPropagation();take(e.code);};
  const onMouse=e=>{e.preventDefault();e.stopPropagation();for(const t of ['click','contextmenu'])window.addEventListener(t,ev=>{ev.preventDefault();ev.stopPropagation();},{capture:true,once:true});take('Mouse'+e.button);};
  window.addEventListener('keydown',onKey,true);setTimeout(()=>window.addEventListener('mousedown',onMouse,true),0);
 };
 for(const b of root.querySelectorAll('[data-bind-reset]'))b.onclick=()=>{controls.reset();paint();};
 return stop;
}
