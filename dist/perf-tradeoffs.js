import * as THREE from './vendor/three.module.js';

// Owner test switches for the performance trade-offs in QA/mission-performance-validation.md. Each one trades a little
// gameplay or graphics for speed, so all are off by default. They live in the Options dialog (title screen and pause
// menu) and are remembered in localStorage. Everything applies live except "fewer units", which is read when a
// mission loads (starting or restarting a mission reloads the page).
const KEY='crossfire.perfTradeoffs';
export const PERF_TRADEOFFS=Object.freeze([
 {id:'shadows',label:'1 · Trim shadows',hint:'Parts under 0.5 m cast none, units cast none beyond 40 m, shadow distance at most 80 m.'},
 {id:'bloom',label:'2 · Lighter bloom',hint:'Glow blurred at half resolution; no bloom on Low quality.'},
 {id:'signLights',label:'3 · No sign lights',hint:'Turns off the three point lights that follow the nearest neon signs.'},
 {id:'unitLod',label:'4 · Distant unit LOD',hint:'Enemy AI and animation update every 2nd frame beyond 60 m and every 4th frame beyond 120 m.'},
 {id:'debris',label:'5 · Less debris',hint:'At most 40 debris pieces and 60 falling sections, rubble settles after 3 s, 4 solver iterations.'},
 {id:'dreadnoughtFx',label:'6 · Smaller Dreadnought FX',hint:'Half the smoke puffs and sparks on each Dreadnought.'},
 {id:'pixelRatio',label:'7 · Pixel-ratio cap 1.0',hint:'Caps render resolution at 1.0× and drops it after 1 slow second instead of 3.'},
 {id:'fewerUnits',label:'8a · Fewer units',hint:'Roughly half the Bruisers, drones, tanks, helicopters and soldiers. Applies when a mission loads.'},
 {id:'viewDistance',label:'8b · Shorter view distance',hint:'Draw distance 350 m instead of 700 m, with thicker fog to hide the edge.'}
]);
const ids=new Set(PERF_TRADEOFFS.map(t=>t.id));
const listeners=new Set();
function load(){try{const s=JSON.parse(localStorage.getItem(KEY)||'{}')||{};return Object.fromEntries([...ids].map(id=>[id,s[id]===true]));}catch{return Object.fromEntries([...ids].map(id=>[id,false]));}}
export const perfTradeoffs={
 ...load(),
 set(id,on){if(!ids.has(id))return;this[id]=!!on;try{localStorage.setItem(KEY,JSON.stringify(Object.fromEntries([...ids].map(k=>[k,this[k]]))));}catch{}for(const f of listeners)f(id,this[id]);},
 onChange(f){listeners.add(f);return()=>listeners.delete(f);},
 // Numbers of the switches that are on, for the FPS readout, e.g. "1,4,8b".
 active(){return PERF_TRADEOFFS.filter(t=>this[t.id]).map(t=>t.label.split(' ')[0]).join(',');}
};
export function perfTradeoffsHtml(){
 const rows=PERF_TRADEOFFS.map(t=>`<label class="audio-row perf-row" title="${t.hint}"><span>${t.label}</span><input type="checkbox" data-perf="${t.id}" aria-label="${t.label}: ${t.hint}"${perfTradeoffs[t.id]?' checked':''}></label>`).join('');
 return`<details class="perf-tradeoffs"><summary>Performance trade-off tests</summary>${rows}</details>`;
}
export function bindPerfTradeoffs(root){for(const box of root.querySelectorAll('[data-perf]'))box.onchange=()=>perfTradeoffs.set(box.dataset.perf,box.checked);}

// ---- 4 · Distant unit LOD
// Where distance is measured from (the player's hero, else the camera); battle.js sets it every frame.
export const lodFocus=new THREE.Vector3();let lodFrame=0;
export function lodTick(){lodFrame++;}
const lodPosition=new THREE.Vector3();
// Returns the time step to update `entity` with this frame, or 0 to skip it. Skipped time is carried to the next
// update (at most 0.25 s), so movement, cooldowns and animation keep their real speed, only in coarser steps.
export function lodStep(entity,dt,root=entity?.root){
 const carried=entity.__lodCarry||0;
 if(!perfTradeoffs.unitLod||!root){entity.__lodCarry=0;return dt+carried;}
 root.getWorldPosition(lodPosition);
 const d=lodPosition.distanceTo(lodFocus),stride=d<60?1:d<120?2:4;
 entity.__lodSlot??=Math.floor(Math.random()*4);
 if(stride===1||(lodFrame+entity.__lodSlot)%stride===0){entity.__lodCarry=0;return Math.min(.25,dt+carried);}
 entity.__lodCarry=carried+dt;return 0;
}

// ---- 1 · Trim shadows
// Called a few times a second. `unitRoots` are the roots of combat units (drones, Bruisers, tanks, wrecks…).
// A mesh's own castShadow is remembered and restored when the switch goes off; if game code changes it meanwhile,
// that new value becomes the one remembered.
const sphere=new THREE.Sphere(),inUnit=new Set();
export function trimShadows(scene,focus,unitRoots){
 const on=perfTradeoffs.shadows;inUnit.clear();
 if(on)for(const r of unitRoots)if(r)r.traverse(o=>{if(o.isMesh)inUnit.add(o);});
 scene.traverse(o=>{
  if(!o.isMesh||o.isInstancedMesh)return;
  const u=o.userData;
  if(u.perfCastSet===undefined||o.castShadow!==u.perfCastSet)u.perfCast=o.castShadow;
  let cast=u.perfCast;
  if(on&&cast){
   const g=o.geometry;if(!g.boundingSphere)g.computeBoundingSphere();
   sphere.copy(g.boundingSphere).applyMatrix4(o.matrixWorld);
   if(sphere.radius<.5)cast=false;
   else if(inUnit.has(o)&&sphere.center.distanceTo(focus)-sphere.radius>40)cast=false;
  }
  o.castShadow=cast;u.perfCastSet=cast;
 });
}
