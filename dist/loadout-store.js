import {HEROES,ABILITIES,PASSIVES,DEFAULT_LOADOUTS,STARTER_PASSIVES,LOADOUT_SLOTS,basicSlots,STATS,abilityById,passiveById,heroAbilities,heroPassives,masteryTiers} from './loadout-catalog.js?v=nosweep-1';
// Persistent City Liberation Loadout progression: selected loadouts, per-ability mastery and per-hero mission stats.
// Stored under its own key, separate from City Liberation's run (which keeps nothing between missions).
export const LOADOUT_STORAGE_KEY='crossfire.cityLiberationLoadout';
// 2: passives unlock at random with mission points (version 1 unlocked them from mission stats).
export const STORE_VERSION=2;
// Share of the average mastery earned by an equipped ability that every unequipped ability of the hero receives
// when a mission ends, so experimenting never means grinding from zero.
export const CATCH_UP=.25;
// Mission points (earned from mission report scores) are spent on the loadout screen. A locked variant costs `variant`
// points whatever its tier; `passive` points unlock one random still-locked passive for good. Every unlock for every hero
// costs the same (about one typical mission-clear score: a B-grade run banks ~4000), so one clear buys about one unlock.
export const UNLOCK_PRICE=4000;
// DEBUG MODE (current default): the hero-selection screen has two debug checkboxes, saved in this browser:
//  - "Unlock everything" (default ON): every variant and passive is unlocked so any build can be tried.
//  - "Invincible" (default OFF): the hero takes no damage in City Liberation.
// (DEBUG_ALWAYS now ignores ?release=1 and localStorage crossfire.release; they used to hide the options and restore the normal
// rules, or set DEBUG_UNLOCK_ALL to false here when public testing starts. Node tests (no `location`) always use the real rules.
export const DEBUG_UNLOCK_ALL=true;
// Owner's standing instruction: the game is always in debug mode until further notice, so ?release / crossfire.release are ignored.
// Set DEBUG_ALWAYS (or DEBUG_UNLOCK_ALL) to false when public testing starts.
export const DEBUG_ALWAYS=true;
//  - "Volt Rush: shoot while moving" (default ON): his lightning bolts never plant him or dash-cut him, but halve his run speed while firing (BOLT.moveScale). OFF restores the
//    old rule where holding fire stops him (as the beam did).
export const DEBUG_DEFAULTS=Object.freeze({unlockAll:true,invincible:false,shootWhileMoving:true,noCooldown:false});
const DEBUG_KEY='crossfire.debug';
export function debugAvailable(){
 if(!DEBUG_UNLOCK_ALL||typeof location==='undefined')return false;
 if(!DEBUG_ALWAYS)try{if(new URLSearchParams(location.search).has('release'))return false;if(globalThis.localStorage?.getItem('crossfire.release')==='1')return false;}catch{}
 return true;
}
export function debugSettings(){
 let saved={};try{saved=JSON.parse(globalThis.localStorage?.getItem(DEBUG_KEY)||'{}')||{};}catch{}
 return{unlockAll:typeof saved.unlockAll==='boolean'?saved.unlockAll:DEBUG_DEFAULTS.unlockAll,invincible:typeof saved.invincible==='boolean'?saved.invincible:DEBUG_DEFAULTS.invincible,shootWhileMoving:typeof saved.shootWhileMoving==='boolean'?saved.shootWhileMoving:DEBUG_DEFAULTS.shootWhileMoving,noCooldown:typeof saved.noCooldown==='boolean'?saved.noCooldown:DEBUG_DEFAULTS.noCooldown};
}
export function setDebug(key,value){if(!(key in DEBUG_DEFAULTS))return debugSettings();const next={...debugSettings(),[key]:!!value};try{globalThis.localStorage?.setItem(DEBUG_KEY,JSON.stringify(next));}catch{}return next;}
export const debugUnlocked=()=>debugAvailable()&&debugSettings().unlockAll;
export const debugShootWhileMoving=()=>true;   // Volt always moves (at half speed) while firing; a saved "planted" debug setting can no longer root him
export const debugNoCooldown=()=>debugAvailable()&&debugSettings().noCooldown;   // debug option: abilities have no cooldown
export const debugInvincible=()=>debugAvailable()&&debugSettings().invincible;
export const POINT_PRICES=Object.freeze({variant:UNLOCK_PRICE,passive:UNLOCK_PRICE});

function memoryStorage(){const map=new Map();return{getItem:k=>map.has(k)?map.get(k):null,setItem:(k,v)=>map.set(k,String(v)),removeItem:k=>map.delete(k)};}
export function safeStorage(){try{const s=globalThis.localStorage;const probe='__crossfire_probe__';s.setItem(probe,'1');s.removeItem(probe);return s;}catch{return memoryStorage();}}
const finite=(n,min=0)=>Number.isFinite(+n)?Math.max(min,+n):min;
const uniq=list=>[...new Set(list)];

export class LoadoutStore{
 constructor(storage=safeStorage(),key=LOADOUT_STORAGE_KEY){this.storage=storage;this.key=key;this.data=this.load();}
 static empty(){return{version:STORE_VERSION,lastHero:'volt',points:0,heroes:{}};}
 load(){
  let raw=null;try{raw=JSON.parse(this.storage.getItem(this.key)||'null');}catch{raw=null;}
  return LoadoutStore.migrate(raw);
 }
 // Accepts any earlier or malformed save and returns a clean current-version record. Unknown heroes, abilities and
 // passives are dropped; numbers are clamped; a newer save's known fields are kept as they are.
 static migrate(raw){
  const data=LoadoutStore.empty();if(!raw||typeof raw!=='object')return data;
  if(HEROES[raw.lastHero])data.lastHero=raw.lastHero;
  data.points=Math.floor(finite(raw.points));
  if([1,2,3,4].includes(raw.completedMission))data.completedMission=raw.completedMission;
  for(const [id,record] of Object.entries(raw.heroes||{})){
   if(!HEROES[id]||!record||typeof record!=='object')continue;
   const mastery={},stats={};
   for(const [ability,points] of Object.entries(record.mastery||{}))if(abilityById(ability)?.hero===id)mastery[ability]=finite(points);
   for(const key of Object.keys(STATS))stats[key]=finite(record.stats?.[key]);
   const bought={variants:uniq((record.bought?.variants||[]).filter(key=>{const [a,v]=String(key).split(':'),ability=abilityById(a);return ability?.hero===id&&ability.variants.some(x=>x.id===v);})),
    passives:uniq((record.bought?.passives||[]).filter(p=>passiveById(p)?.hero===id))};
   // Passives earned from mission stats in a version 1 save stay unlocked.
   if(!(raw.version>=2))for(const x of heroPassives(id))if(x.unlock&&stats[x.unlock.stat]>=x.unlock.count&&!bought.passives.includes(x.id))bought.passives.push(x.id);
   data.heroes[id]={loadout:record.loadout&&typeof record.loadout==='object'?record.loadout:null,mastery,stats,bought};
  }
  return data;
 }
 save(){try{this.storage.setItem(this.key,JSON.stringify(this.data));return true;}catch{return false;}}
 record(hero){if(!HEROES[hero])throw Error('Unknown hero '+hero);const r=this.data.heroes[hero]??={loadout:null,mastery:{},stats:Object.fromEntries(Object.keys(STATS).map(k=>[k,0]))};r.bought??={variants:[],passives:[]};return r;}
 bought(hero){return this.data.heroes[hero]?.bought||{variants:[],passives:[]};}
 // ---- mission points
 get points(){return this.data.points||0;}
 // Replays and defeats never push the recommendation backwards.
 completeMission(number){
  if(![1,2,3,4].includes(number)||number<=(this.data.completedMission||0))return;
  this.data.completedMission=number;this.save();
 }
 awardPoints(amount){const n=Math.floor(finite(amount));if(n>0){this.data.points=this.points+n;this.save();}return this.points;}
 variantPrice(abilityId,variantId){const a=abilityById(abilityId),i=a?.variants.findIndex(v=>v.id===variantId)??-1;return i>0?POINT_PRICES.variant:0;}
 passivePrice(){return POINT_PRICES.passive;}
 buy(price,apply){if(this.points<price)return{ok:false,reason:'points',price,points:this.points};this.data.points=this.points-price;apply();this.save();return{ok:true,price,points:this.points};}
 buyVariant(hero,abilityId,variantId){const a=abilityById(abilityId);if(a?.hero!==hero||!a.variants.some(v=>v.id===variantId))return{ok:false,reason:'unknown'};
  if(this.variantUnlocked(hero,abilityId,variantId))return{ok:false,reason:'owned'};
  return this.buy(this.variantPrice(abilityId,variantId),()=>this.record(hero).bought.variants.push(abilityId+':'+variantId));}
 buyPassive(hero,id){
  if(passiveById(id)?.hero!==hero)return{ok:false,reason:'unknown'};
  if(this.passiveUnlocked(hero,id))return{ok:false,reason:'owned'};
  return this.buy(this.passivePrice(),()=>this.record(hero).bought.passives.push(id));
 }
 lockedPassives(hero){return heroPassives(hero).filter(x=>!this.passiveUnlocked(hero,x.id));}
 // Spends `passive` points and permanently unlocks one of the hero's still-locked passives, chosen at random.
 unlockRandomPassive(hero,random=Math.random){if(!HEROES[hero])return{ok:false,reason:'unknown'};const pool=this.lockedPassives(hero);
  if(!pool.length)return{ok:false,reason:'all'};
  const pick=pool[Math.min(pool.length-1,Math.floor(random()*pool.length))];
  const r=this.buy(this.passivePrice(),()=>this.record(hero).bought.passives.push(pick.id));return r.ok?{...r,id:pick.id,name:pick.name}:r;}
 mastery(hero,ability){return this.data.heroes[hero]?.mastery?.[ability]||0;}
 stat(hero,key){return this.data.heroes[hero]?.stats?.[key]||0;}
 // Highest variant index the ability's mastery has unlocked (0 = only the default).
 tier(hero,abilityId){const a=abilityById(abilityId);if(!a)return 0;const points=this.mastery(hero,abilityId),t=masteryTiers(a);let tier=0;for(let i=0;i<t.length;i++)if(points>=t[i])tier=i;return tier;}
 variantUnlocked(hero,abilityId,variantId){const a=abilityById(abilityId);const index=a?.variants.findIndex(v=>v.id===variantId)??-1;return index>=0&&(debugUnlocked()&&a.hero===hero||index<=this.tier(hero,abilityId)||this.bought(hero).variants.includes(abilityId+':'+variantId));}
 variantRequirement(abilityId,variantId){const a=abilityById(abilityId),i=a?.variants.findIndex(v=>v.id===variantId)??-1;return i>0?masteryTiers(a)[i]:0;}
 passiveUnlocked(hero,passiveId){const x=passiveById(passiveId);if(!x||x.hero!==hero)return false;return debugUnlocked()||STARTER_PASSIVES[hero].includes(passiveId)||this.bought(hero).passives.includes(passiveId);}
 loadout(hero){return validateLoadout(hero,this.record(hero).loadout,this).loadout;}
 setLoadout(hero,loadout){const result=validateLoadout(hero,loadout,this);this.record(hero).loadout=result.loadout;this.data.lastHero=hero;this.save();return result;}
 // Ends a mission for `hero`: adds its stats, the mastery its abilities earned (plus catch-up for the abilities it
 // did not equip) and returns what this unlocked.
 recordMission(hero,{stats={},mastery={},equipped=[]}={}){
  const record=this.record(hero),before=this.snapshot(hero);
  for(const key of Object.keys(STATS))record.stats[key]=(record.stats[key]||0)+finite(stats[key]);
  let earned=0,count=0;
  for(const [ability,points] of Object.entries(mastery)){if(abilityById(ability)?.hero!==hero)continue;const p=finite(points);record.mastery[ability]=(record.mastery[ability]||0)+p;if(equipped.includes(ability)){earned+=p;count++;}}
  const catchUp=count?earned/count*CATCH_UP:0;
  if(catchUp>0)for(const a of heroAbilities(hero))if(!equipped.includes(a.id))record.mastery[a.id]=(record.mastery[a.id]||0)+catchUp;
  this.save();
  return{catchUp,unlocked:this.unlockedSince(hero,before)};
 }
 snapshot(hero){return{variants:new Set(heroAbilities(hero).flatMap(a=>a.variants.filter(v=>this.variantUnlocked(hero,a.id,v.id)).map(v=>a.id+':'+v.id))),
  passives:new Set(heroPassives(hero).filter(x=>this.passiveUnlocked(hero,x.id)).map(x=>x.id))};}
 unlockedSince(hero,before){const now=this.snapshot(hero),out=[];
  for(const key of now.variants)if(!before.variants.has(key)){const [a,vId]=key.split(':'),ability=abilityById(a);out.push({type:'variant',ability:a,id:vId,name:ability.variants.find(x=>x.id===vId).name+' ('+ability.name+')'});}
  for(const id of now.passives)if(!before.passives.has(id))out.push({type:'passive',id,name:passiveById(id).name});
  return out;}
}

// Repairs a saved or in-progress loadout into a valid one: exactly 2 basics, 1 ultimate, an unlocked variant for
// each selected ability (the default where the choice is missing or locked) and exactly 1 unlocked passive.
// Remembered variant choices for unselected abilities are kept if they are still unlocked. Returns the loadout and
// the issues that were repaired.
export function validateLoadout(hero,loadout,store){
 if(!HEROES[hero])throw Error('Unknown hero '+hero);
 const issues=[],def=DEFAULT_LOADOUTS[hero],src=loadout&&typeof loadout==='object'?loadout:{};
 if(!loadout)issues.push('missing');
 const basics=heroAbilities(hero,'basic').map(a=>a.id),ultimates=heroAbilities(hero,'ultimate').map(a=>a.id);
 let picked=uniq((Array.isArray(src.basics)?src.basics:[]).filter(id=>basics.includes(id))).slice(0,basicSlots(hero));
 if(picked.length!==(Array.isArray(src.basics)?src.basics.length:0)||picked.length<basicSlots(hero))issues.push('basics');
 for(const id of [...def.basics,...basics])if(picked.length<basicSlots(hero)&&!picked.includes(id))picked.push(id);
 let ultimate=ultimates.includes(src.ultimate)?src.ultimate:null;if(!ultimate){issues.push('ultimate');ultimate=def.ultimate;}
 const variants={};
 for(const a of heroAbilities(hero)){
  const want=src.variants?.[a.id],selected=picked.includes(a.id)||a.id===ultimate;
  if(want&&a.variants.some(x=>x.id===want)&&store.variantUnlocked(hero,a.id,want))variants[a.id]=want;
  else{if(selected&&want)issues.push('variant:'+a.id);if(selected)variants[a.id]=a.variants[0].id;}
 }
 const unlocked=heroPassives(hero).filter(x=>store.passiveUnlocked(hero,x.id)).map(x=>x.id);
 let passives=uniq((Array.isArray(src.passives)?src.passives:[]).filter(id=>unlocked.includes(id))).slice(0,LOADOUT_SLOTS.passives);
 // The slot is required only once the hero has a passive to put in it.
 const slots=Math.min(LOADOUT_SLOTS.passives,unlocked.length);
 if(passives.length!==(Array.isArray(src.passives)?src.passives.length:0)||passives.length<slots)issues.push('passives');
 for(const id of [...def.passives,...unlocked])if(passives.length<slots&&unlocked.includes(id)&&!passives.includes(id))passives.push(id);
 return{loadout:{basics:picked,ultimate,variants,passives},issues:loadout?issues:['missing']};
}
// Whether an in-progress selection is complete and deployable as it stands (no repairs needed).
export function loadoutComplete(hero,loadout,store){
 const {issues}=validateLoadout(hero,loadout,store);return issues.length===0;
}
export {ABILITIES,PASSIVES};
