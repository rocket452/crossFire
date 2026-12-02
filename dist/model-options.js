// One registry of the alternate models every hero and enemy can wear, and the saved choice for each.
//  - kind: 'hero' or 'enemy'. apply: 'live' (the running actor switches at once) or 'reload' (the model is loaded when
//    the battle starts, so a change takes effect after the page reloads; the model strip offers that).
//  - fallback is the default look; a choice that is not loaded (a private asset absent from a public build) falls back
//    inside the game, so listing it is safe.
// Add a character's looks here and the model strip (model-strip.js) shows them whenever that character is selected.
export const MODEL_CHOICES=Object.freeze({
 ninja:{kind:'hero',name:'Kage',apply:'reload',fallback:'textured',choices:[['textured','Textured (new model)'],['cyber','Cyber Ninja'],['frog','Frog Ninja'],['armored','Armored'],['classic','Classic block model']]},
 volt:{kind:'hero',name:'Volt Rush',apply:'reload',fallback:'armored',choices:[['armored','Armored'],['classic','Classic block model']]},
 violet:{kind:'hero',name:'Violet Sentinel',apply:'reload',fallback:'armored',choices:[['armored','Armored'],['classic','Classic block model']]},
 rift:{kind:'hero',name:'Rift Warden',apply:'reload',fallback:'armored',choices:[['armored','Armored'],['classic','Classic block model']]},
 ronin:{kind:'enemy',name:'Astra Ronin',apply:'live',fallback:'textured',choices:[['textured','Textured (new model)'],['vanguard','ASTRA MK-II — low-poly samurai'],['vanguard-07','VANGUARD-07 — previous look'],['original','Original — sword & shield'],['shogun','Shogun — alternate model']]},
 pyroclast:{kind:'enemy',name:'Pyroclast',apply:'live',fallback:'textured',choices:[['textured','Textured (new model)'],['original','Original rigid-part model']]}
});
const KEY='crossfire.models.v1';
export class ModelOptions {
 constructor(storage){
  if(storage===undefined)try{storage=globalThis.localStorage;}catch{storage=null;}
  this.storage=storage;this.overrides={};this.listeners=new Set();this.values={};this.loaded={};
  try{const saved=JSON.parse(storage?.getItem(KEY)||'null');if(saved&&typeof saved==='object')for(const id of Object.keys(MODEL_CHOICES))if(this.valid(id,saved[id]))this.values[id]=saved[id];}catch{}
 }
 has(id){return id in MODEL_CHOICES;}
 info(id){return MODEL_CHOICES[id]||null;}
 valid(id,value){return !!MODEL_CHOICES[id]?.choices.some(c=>c[0]===value);}
 // A URL override (for example ?kage=frog) wins over the saved choice without replacing it.
 override(id,value){if(this.valid(id,value))this.overrides[id]=value;}
 get(id){return this.overrides[id]??this.values[id]??MODEL_CHOICES[id]?.fallback;}
 set(id,value){
  if(!this.valid(id,value))return false;
  this.values[id]=value;delete this.overrides[id];
  try{this.storage?.setItem(KEY,JSON.stringify(this.values));}catch{}
  for(const fn of this.listeners)fn({id,value,apply:MODEL_CHOICES[id].apply});
  return true;
 }
 onChange(fn){this.listeners.add(fn);return()=>this.listeners.delete(fn);}
 // The values the battle loaded with; 'reload' choices that differ from them need a reload.
 markLoaded(){for(const id of Object.keys(MODEL_CHOICES))this.loaded[id]=this.get(id);}
 pendingReload(){return Object.keys(MODEL_CHOICES).filter(id=>MODEL_CHOICES[id].apply==='reload'&&id in this.loaded&&this.loaded[id]!==this.get(id));}
}
// Shared instance: actors read their saved look from it when they are built.
export const modelOptions=new ModelOptions();
