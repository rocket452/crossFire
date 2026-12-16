import {KAGE_BOMB_ABILITIES_ENABLED} from './kage-ability-config.js?v=r376x';

// Solara Frost and Frostfin are disabled: their licensed models are not in the build.
export const DISABLED_HERO_IDS=Object.freeze(['solara','axo']);
const ALL_HEROES=[
 {id:'lux',name:'Luxmancer',element:'SOLAR MAGIC',role:'Long-range light caster',detail:'Arc a Sunlance down the highway, scatter light at close range, or mark a squad for homing comets.',control:'Player',color:'#ffce55',icon:'☀'},
 {id:'ember',name:'Cinder Fang',element:'FIRE / SHAPESHIFTER',role:'Air-running cat & fireball caster',detail:'Runs through the sky as a fiery cat, leaving embers behind. Lands on surviving roofs or the ground and transforms into a human to throw fireballs.',control:'CPU defender',color:'#ff8c48',icon:'♨'},
 {id:'axo',name:'Frostfin',element:'ICE / AXOLOTL',role:'Freezing breath & ice slides',detail:'A four-legged ice axolotl who flies through the air on a growing ice ribbon and chills enemies with freezing breath.',control:'CPU defender',color:'#a5edff',icon:'❄'},
 {id:'prism',name:'Rainbow Star',element:'RAINBOW / PARROT WINGS',role:'Flying wand caster',detail:'Soar on colorful parrot wings and channel seven-color rainbow magic from a wand into enemies.',control:'CPU defender',color:'#77e5b1',icon:'❋'},
 {id:'ninja',name:'Kage',element:'SHADOW / STEEL',role:'Aerial chains & precision',detail:'Sprint at super speed, high jump and double jump. Throw shurikens and air dash toward the reticle. Dash kills reset its six-second cooldown; slow fall lets you line up another strike.'+(KAGE_BOMB_ABILITIES_ENABLED?' Deploy smoke domes to make nearby allies and civilians invulnerable.':''),control:'Player or CPU',color:'#f3848d',icon:'✧'},
 {id:'mochi',name:'Mochi Pink',element:'JOY / DECORA',role:'Bubble defense & daze',detail:'Sakura “Koko” Tanaka skates on glittering light, shields allies with neon bubbles, and dazes robots with her wand.',control:'CPU defender',color:'#ff99d5',icon:'♥'},
 {id:'volt',name:'Volt Rush',element:'LIGHTNING',role:'Speed & lightning',detail:'Run to charge lightning, intercept missiles, and call strikes from the sky.',control:'Player or CPU',color:'#81e8f5',icon:'ϟ'},
 {id:'violet',name:'Violet Sentinel',element:'FORCE',role:'Air defense',detail:'Absorb hits with a force shield to power a stationary sustained beam. Also fires purple orbs.',control:'CPU defender',color:'#bc8bf5',icon:'◈'},
 {id:'solara',name:'Solara Frost',element:'FIRE / ICE',role:'Missile / plasma defense',detail:'Track incoming missiles with fireballs, ride an ice path and raise protective domes over allies.',control:'CPU defender',color:'#9bdfff',icon:'✦'},
 {id:'vampire',name:'Vampire Flyer',element:'BLOOD / DIGITAL',role:'Blood predator · aerial hunter',detail:'Pounce and feed to earn blood. Escape as a bat, build speed in a dive and drive Crimson Harpoon through your prey.',control:'Player',color:'#ff3d5e',icon:'⛧'},
 {id:'rift',name:'Rift Warden',element:'PORTALS',role:'Evacuation & barrage',detail:'Personal teleport, up to three autonomous firing portals, and a large transport pair for allies and projectiles.',control:'CPU defender',color:'#a6e8bf',icon:'◎'}
];
export const HEROES=Object.freeze(ALL_HEROES.filter(hero=>!DISABLED_HERO_IDS.includes(hero.id)));
export const DEFAULT_HEROES=Object.freeze(['volt','violet','rift']);
export function validRoster(ids){return Array.isArray(ids)&&ids.length<=3&&new Set(ids).size===ids.length&&ids.every(id=>HEROES.some(h=>h.id===id));}
export class HeroRoster {
 constructor({storage,luxAvailable=false,vampireAvailable=false,onApply=()=>{},onOpen=()=>{},onClose=()=>{},maxHeroes=3}={}){if(storage===undefined)try{storage=globalThis.localStorage;}catch{storage=null;}this.luxAvailable=luxAvailable;this.vampireAvailable=vampireAvailable;this.maxHeroes=maxHeroes;this.storage=storage;this.onApply=onApply;this.onOpen=onOpen;this.onClose=onClose;this.active=maxHeroes===1?['ninja']:[...DEFAULT_HEROES];try{const saved=JSON.parse(storage?.getItem('crossfire-hero-roster-v2')||'null');if(validRoster(saved)&&(luxAvailable||!saved.includes('lux'))&&saved.length<=maxHeroes)this.active=[...saved];}catch{}this.draft=[...this.active];}
 has(id){return this.active.includes(id);}
 apply(ids,{persist=true}={}){if(!validRoster(ids)||(!this.luxAvailable&&ids.includes('lux'))||(!this.vampireAvailable&&ids.includes('vampire'))||ids.length>this.maxHeroes||(this.maxHeroes===1&&ids.length!==1))return false;this.active=[...ids];if(persist)try{this.storage?.setItem('crossfire-hero-roster-v2',JSON.stringify(this.active));}catch{}this.onApply(this.active);return true;}
 bind(){
  const dialog=document.getElementById('hero-select');this.dialog=dialog;const cards=document.getElementById('hero-cards');
  cards.innerHTML=HEROES.filter(h=>(h.id!=='lux'||this.luxAvailable)&&(h.id!=='vampire'||this.vampireAvailable)).map(h=>`<button type="button" class="hero-card" data-select-hero="${h.id}" aria-pressed="false" style="--hero-accent:${h.color}"><span class="hero-card-art ${h.id}" aria-hidden="true"><span class="hero-portrait"><i></i><b>${h.icon}</b></span><em>${h.icon}</em></span><span class="hero-card-meta">${h.element}<span class="hero-check">✓</span></span><strong>${h.name}</strong><span class="hero-card-role">${h.role}</span><span class="hero-card-detail">${h.detail}</span><span class="hero-card-control">${h.control}</span></button>`).join('');
  this.refresh=()=>{for(const button of cards.querySelectorAll('[data-select-hero]')){const selected=this.draft.includes(button.dataset.selectHero);button.setAttribute('aria-pressed',String(selected));button.classList.toggle('chosen',selected);button.disabled=!selected&&this.draft.length>=this.maxHeroes;}document.getElementById('hero-selection-count').textContent=this.draft.length+' / '+this.maxHeroes+' SELECTED';document.getElementById('deploy-heroes').disabled=!validRoster(this.draft)||(this.maxHeroes===1&&this.draft.length!==1);};
  for(const button of cards.querySelectorAll('[data-select-hero]'))button.onclick=()=>{const id=button.dataset.selectHero;this.draft=this.draft.includes(id)?this.draft.filter(x=>x!==id):[...this.draft,id];this.refresh();};
  document.getElementById('choose-heroes').onclick=()=>{this.draft=[...this.active];this.refresh();this.onOpen();dialog.showModal();};
  document.getElementById('close-hero-select').onclick=()=>dialog.close();dialog.addEventListener('close',()=>this.onClose());
  document.getElementById('default-heroes').onclick=()=>{this.draft=this.maxHeroes===1?['ninja']:[...DEFAULT_HEROES];this.refresh();};document.getElementById('deploy-heroes').onclick=()=>{if(this.apply(this.draft))dialog.close();};this.refresh();
 }
 diagnostics(){return{active:[...this.active],default:this.maxHeroes===1?['ninja']:[...DEFAULT_HEROES],maxHeroes:this.maxHeroes};}
}
