import * as THREE from './vendor/three.module.js';

// Owner switches for the graphics upgrades in QA/graphics-upgrades.md. All are on by default; they live in the
// Options dialog (title screen and pause menu), are remembered in localStorage and apply live.
const KEY='crossfire.graphics';
export const GRAPHICS_UPGRADES=Object.freeze([
 {id:'antialias',label:'Antialiasing (4× MSAA)',hint:'Smooths jagged edges in the neon city, where the glow pass used to turn antialiasing off.'},
 {id:'reflections',label:'Environment reflections',hint:'Metal and glossy surfaces reflect the sky and neon colours instead of looking flat.'},
 {id:'sharpShadows',label:'Sharper shadows',hint:'2048 shadow map over a tighter area: shadows about 2.7× sharper near the view; shadows end sooner in the distance.'}
]);
const ids=new Set(GRAPHICS_UPGRADES.map(t=>t.id));
const listeners=new Set();
function load(){let s={};try{s=JSON.parse(localStorage.getItem(KEY)||'{}')||{};}catch{}return Object.fromEntries([...ids].map(id=>[id,s[id]!==false]));}
export const graphicsUpgrades={
 ...load(),
 set(id,on){if(!ids.has(id))return;this[id]=!!on;try{localStorage.setItem(KEY,JSON.stringify(Object.fromEntries([...ids].map(k=>[k,this[k]]))));}catch{}for(const f of listeners)f(id,this[id]);},
 onChange(f){listeners.add(f);return()=>listeners.delete(f);}
};
export function graphicsUpgradesHtml(){
 const rows=GRAPHICS_UPGRADES.map(t=>`<label class="audio-row perf-row" title="${t.hint}"><span>${t.label}</span><input type="checkbox" data-gfx="${t.id}" aria-label="${t.label}: ${t.hint}"${graphicsUpgrades[t.id]?' checked':''}></label>`).join('');
 return`<details class="perf-tradeoffs graphics-upgrades"><summary>Graphics upgrades</summary>${rows}</details>`;
}
export function bindGraphicsUpgrades(root){for(const box of root.querySelectorAll('[data-gfx]'))box.onchange=()=>graphicsUpgrades.set(box.dataset.gfx,box.checked);}

// ---- Sharper shadows: shadow-map size and shadow-box half size (m) for a quality preset.
export const SHARP_SHADOWS=Object.freeze({mapSize:2048,halfSize:90});
export function shadowSettings(preset){
 return graphicsUpgrades.sharpShadows
  ?{mapSize:Math.max(preset.shadowMapSize,SHARP_SHADOWS.mapSize),distance:Math.min(preset.shadowDistance,SHARP_SHADOWS.halfSize)}
  :{mapSize:preset.shadowMapSize,distance:preset.shadowDistance};
}

// ---- Environment reflections. A small stand-in of the sky is baked once into a prefiltered (PMREM) map: the
// scene's own sky dome, a dark street below the horizon and a few soft neon/sun panels that give glossy surfaces
// highlights. Only MeshStandard/Physical materials use scene.environment. The diffuse light the map adds is offset
// by dimming the hemisphere light, so overall brightness stays where it was and the gain is reflections.
export const ENV_REFLECTIONS=Object.freeze({intensity:1,hemisphereScale:.8});
export function buildEnvironment(renderer,{sky=null,ground='#292f4a',panels=null}={}){
 const env=new THREE.Scene();
 if(sky){const dome=new THREE.Mesh(sky.geometry,sky.material);dome.scale.setScalar(50);env.add(dome);}
 else env.background=new THREE.Color('#a5b2b0');
 const floor=new THREE.Mesh(new THREE.CircleGeometry(60,24),new THREE.MeshBasicMaterial({color:ground}));
 floor.rotation.x=-Math.PI/2;floor.position.y=-6;env.add(floor);
 const list=panels||[{color:'#ffdbca',power:3,at:[-28,30,-18],size:[22,10]},{color:'#ff3db8',power:2.2,at:[30,8,10],size:[10,26]},{color:'#35e8ff',power:2.2,at:[-8,7,34],size:[26,8]}];
 for(const p of list){
  const panel=new THREE.Mesh(new THREE.PlaneGeometry(...p.size),new THREE.MeshBasicMaterial({color:new THREE.Color(p.color).multiplyScalar(p.power),side:THREE.DoubleSide,fog:false}));
  panel.position.set(...p.at);panel.lookAt(0,0,0);env.add(panel);
 }
 const pmrem=new THREE.PMREMGenerator(renderer);
 const target=pmrem.fromScene(env,0,.1,200);
 pmrem.dispose();floor.geometry.dispose();floor.material.dispose();
 for(const o of env.children)if(o.geometry?.type==='PlaneGeometry'){o.geometry.dispose();o.material.dispose();}
 return target.texture;
}
