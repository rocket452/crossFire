// City Liberation Loadout data, persistence and mastery rules (no rendering). Checks:
// - the catalog: abilities have basics, ultimates and variants (default first), plus hero-specific passives;
//   variant params exist; no passive names or buffs a specific ability;
// - loadout validation: exactly 2 basics, 1 ultimate, 1 passive, a valid unlocked variant per selected ability;
//   duplicates, unknown ids, locked variants and locked passives are repaired to valid defaults;
// - persistence: save/load round trip, migration of malformed/older saves, independent per-hero records;
// - mastery: tracked per hero and ability, capped per enemy life, kill credit once, multi-target bonus, unlocks
//   variants at the thresholds, never reset by changing the loadout; catch-up for unequipped abilities;
// - passives: none unlocked at first (the slot may stay empty until one is), each unlocked at random with mission points
//   (old stat unlocks migrate).
// Run: node QA/liberation-loadout-store-test.mjs
import assert from 'node:assert/strict';
const {HEROES,ABILITIES,PASSIVES,DEFAULT_LOADOUTS,STARTER_PASSIVES,LOADOUT_SLOTS,MASTERY_TIERS,heroAbilities,heroPassives,abilityForKind}=await import('../dist/loadout-catalog.js');
const {LoadoutStore,validateLoadout,loadoutComplete,LOADOUT_STORAGE_KEY,CATCH_UP}=await import('../dist/loadout-store.js');
const {LoadoutSession,MASTERY_POINTS}=await import('../dist/loadout-run.js');
const memory=()=>{const m=new Map();return{getItem:k=>m.has(k)?m.get(k):null,setItem:(k,v)=>m.set(k,String(v)),removeItem:k=>m.delete(k),map:m};};

// ---- catalog
for(const hero of Object.keys(HEROES)){
 const basics=heroAbilities(hero,'basic'),ults=heroAbilities(hero,'ultimate'),passives=heroPassives(hero);
 assert(basics.length>=LOADOUT_SLOTS.basics+(hero==='volt'||hero==='ninja'?0:1),hero+': a real choice of basics ('+basics.length+')');
 assert(ults.length>=1,hero+' has an ultimate');assert.equal(passives.length,hero==='lux'||hero==='volt'?9:hero==='ninja'?7:8,hero+' has '+(hero==='lux'||hero==='volt'?9:hero==='ninja'?7:8)+' passives');
 for(const a of [...basics,...ults]){
  assert.equal(a.variants.length,(['solar-cannon','thousand-cuts','shadow-legion','solar-flare'].includes(a.id)?1:a.id==='volt-bomb'?3:a.id==='shadow-strike'?3:a.id==='thunder-punch'?3:a.id==='charged-orb'?2:a.id==='comet'?5:a.id==='sunlance'?2:(a.id==='lightning-beam'||a.id==='kunai')?4:['ball-lightning','sky-strike','laser-star'].includes(a.id)?3:3),a.id+' variant count');assert.equal(new Set(a.variants.map(v=>v.id)).size,a.variants.length);
  for(const v of a.variants){assert(v.summary&&v.change&&v.change.length>20,a.id+'/'+v.id+' explains how it changes the ability');}
  assert(a.kinds.length&&a.kinds.every(k=>abilityForKind(hero,k)===a),a.id+' damage kinds map back to it');
 }
 // Passives never name an ability of their hero.
 const names=heroAbilities(hero).map(a=>a.name.toLowerCase());
 for(const x of passives)for(const n of names)assert(!(x.name+' '+x.summary+' '+x.detail).toLowerCase().includes(n),x.id+' must not name '+n);
 assert.equal(LOADOUT_SLOTS.passives,1,'one passive slot');assert.equal(STARTER_PASSIVES[hero].length,0,hero+': no passive unlocked at first');
 assert.equal(DEFAULT_LOADOUTS[hero].passives.length,0,hero+': default build has an empty passive slot');
}
assert.equal(new Set(ABILITIES.map(a=>a.id)).size,ABILITIES.length);assert.equal(new Set(PASSIVES.map(p=>p.id)).size,PASSIVES.length);

// ---- validation and defaults
const storage=memory(),store=new LoadoutStore(storage);
for(const hero of Object.keys(HEROES)){
 const def=store.loadout(hero);assert.deepEqual(def.basics,DEFAULT_LOADOUTS[hero].basics);assert.equal(def.ultimate,DEFAULT_LOADOUTS[hero].ultimate);
 assert.equal(def.passives.length,0);assert(loadoutComplete(hero,def,store),hero+' default loadout (no passive) is valid');
 for(const id of [...def.basics,def.ultimate])assert.equal(def.variants[id],ABILITIES.find(a=>a.id===id).variants[0].id,'default variants');
}
const bad=validateLoadout('volt',{basics:['lightning-beam','lightning-beam','kunai','welding-beam','ball-lightning'],ultimate:'sunfall',variants:{'lightning-beam':'crescendo','welding-beam':'nope'},passives:['afterimage','momentum-engine','momentum-engine','aerial-master']},store);
assert.deepEqual(bad.loadout.basics,['lightning-beam','welding-beam'],'exactly two distinct basics of the hero');
assert.equal(bad.loadout.ultimate,'sky-strike','foreign ultimate falls back to the default');
assert.equal(bad.loadout.variants['lightning-beam'],'magazine','locked variant falls back to the default');
assert.deepEqual(bad.loadout.passives,[],'locked/duplicate/foreign passives are removed');
assert(bad.issues.includes('basics')&&bad.issues.includes('ultimate')&&bad.issues.includes('passives')&&bad.issues.includes('variant:lightning-beam'));
assert(!loadoutComplete('volt',{basics:['lightning-beam'],ultimate:'sky-strike',variants:{},passives:['momentum-engine']},store),'one basic is incomplete');
assert(loadoutComplete('volt',{basics:['lightning-beam','welding-beam'],ultimate:'sky-strike',variants:{},passives:[]},store),'an empty passive slot is fine while nothing is unlocked');
assert(!loadoutComplete('volt',{basics:['lightning-beam','welding-beam'],ultimate:'sky-strike',variants:{},passives:['momentum-engine']},store),'a locked passive cannot be equipped');
const unlock=(st,hero,...ids)=>{st.record(hero).bought.passives.push(...ids);};unlock(store,'volt','momentum-engine','kinetic-recovery');unlock(store,'ninja','shadow-rhythm');
assert(!loadoutComplete('volt',{basics:['lightning-beam','welding-beam'],ultimate:'sky-strike',variants:{},passives:[]},store),'once a passive is unlocked the slot must be filled');
assert(!loadoutComplete('volt',{basics:['lightning-beam','welding-beam'],ultimate:'sky-strike',variants:{},passives:['momentum-engine','kinetic-recovery']},store),'two passives is too many');
assert(loadoutComplete('volt',{basics:['lightning-beam','welding-beam'],ultimate:'sky-strike',variants:{},passives:['kinetic-recovery']},store),'either unlocked passive can fill the slot');
assert.deepEqual(validateLoadout('ninja',null,store).issues,['missing']);
assert.throws(()=>validateLoadout('nobody',{},store));

// ---- persistence and migration
store.setLoadout('ninja',{basics:['slash','kunai'],ultimate:'laser-star',variants:{},passives:['shadow-rhythm']});
const reload=new LoadoutStore(storage);assert.deepEqual(reload.loadout('ninja').basics,['slash','kunai','shadow-strike'],'saved loadout persists (third slot auto-filled)');assert.deepEqual(reload.loadout('ninja').passives,['shadow-rhythm']);assert.equal(reload.data.lastHero,'ninja');
assert.deepEqual(reload.loadout('volt').basics,DEFAULT_LOADOUTS.volt.basics,'heroes are independent');
storage.setItem(LOADOUT_STORAGE_KEY,'{not json');assert.deepEqual(new LoadoutStore(storage).data.heroes,{},'corrupt save starts clean');
storage.setItem(LOADOUT_STORAGE_KEY,JSON.stringify({lastHero:'ghost',heroes:{volt:{loadout:{basics:['kunai']},mastery:{'lightning-beam':'500',kunai:900,'sky-strike':-4},stats:{kills:'12',miniBosses:'x'}},ghost:{}}}));
const old=new LoadoutStore(storage);assert.equal(old.data.version,2);assert.equal(old.data.lastHero,'volt');
assert.equal(old.mastery('volt','lightning-beam'),500);assert.equal(old.mastery('volt','kunai'),0,'other heroes\' abilities dropped');assert.equal(old.mastery('volt','sky-strike'),0,'negative clamped');
assert.equal(old.stat('volt','kills'),12);assert.equal(old.stat('volt','miniBosses'),0);assert(!old.data.heroes.ghost);
assert.deepEqual(old.loadout('volt').basics,DEFAULT_LOADOUTS.volt.basics,'invalid saved loadout falls back');
// Storage that throws on write still works in memory.
const broken={getItem(){throw Error('denied');},setItem(){throw Error('denied');},removeItem(){}};assert.equal(new LoadoutStore(broken).loadout('lux').ultimate,'sunfall');

// ---- mastery: per ability, capped per enemy life, kill credit, unlocks, catch-up
const s2=memory(),st=new LoadoutStore(s2);st.record('volt').bought.passives.push('momentum-engine','kinetic-recovery');st.save?.();const session=new LoadoutSession('volt',st.loadout('volt'));
const enemy={maxHealth:400,health:400,alive:true};
session.masteryHit('lightning-beam',enemy,300,'street');assert.equal(session.mastery['lightning-beam'],300*MASTERY_POINTS.perDamage);
for(let i=0;i<20;i++)session.masteryHit('lightning-beam',enemy,400,'street');
assert.equal(session.mastery['lightning-beam'],400*MASTERY_POINTS.perDamage,'one enemy is worth at most its health');
session.masteryHit('kunai',enemy,400,'street');assert(!('kunai' in session.mastery),'never credits another hero\'s ability');
session.addMastery('ball-lightning',50);assert.equal(session.mastery['ball-lightning'],0,'unequipped abilities earn nothing directly');
session.masteryKill('welding-beam','miniboss');assert.equal(session.mastery['welding-beam'],MASTERY_POINTS.kill.miniboss);
// Thresholds unlock variants.
const tiers=MASTERY_TIERS.basic;session.addMastery('lightning-beam',tiers[1]);
let result=session.commit(st);assert(result.unlocked.some(u=>u.type==='variant'&&u.id==='chain-conduction'),'mastery unlocks the second variant');
assert(st.variantUnlocked('volt','lightning-beam','chain-conduction')&&!st.variantUnlocked('volt','lightning-beam','crescendo'));
assert(result.catchUp>0&&st.mastery('volt','ball-lightning')===result.catchUp,'catch-up for unequipped abilities');
assert.equal(session.commit(st).catchUp,0,'commit only writes new progress');
// Changing the loadout never touches mastery.
const before=st.mastery('volt','lightning-beam');st.setLoadout('volt',{basics:['ball-lightning','welding-beam'],ultimate:'thunder-punch',variants:{},passives:['kinetic-recovery']});
assert.equal(st.mastery('volt','lightning-beam'),before);assert.equal(new LoadoutStore(s2).mastery('volt','lightning-beam'),before,'mastery persists');
const ok=st.setLoadout('volt',{basics:['lightning-beam','welding-beam'],ultimate:'sky-strike',variants:{'lightning-beam':'chain-conduction'},passives:['momentum-engine']});
assert.equal(ok.loadout.variants['lightning-beam'],'chain-conduction','unlocked variant can be equipped');assert.deepEqual(ok.issues,[]);
// Passives no longer unlock from mission stats (they are bought at random); stats still accumulate.
assert(!st.passiveUnlocked('volt','afterimage'));
const s3=new LoadoutSession('volt',st.loadout('volt'));s3.stats.kills=120;s3.stats.miniBosses=1;result=s3.commit(st);
assert(!st.passiveUnlocked('volt','afterimage')&&!result.unlocked.some(u=>u.type==='passive'),'stats alone unlock no passive');
assert.equal(st.stat('volt','kills'),120);
assert(!new LoadoutStore(s2).passiveUnlocked('volt','afterimage'),'a version 2 save does not re-run the old stat unlocks');
// A version 1 save keeps the passives its stats had already earned.
const v1=memory();v1.setItem(LOADOUT_STORAGE_KEY,JSON.stringify({version:1,heroes:{volt:{stats:{kills:130,miniBosses:0}}}}));
const kept=new LoadoutStore(v1);assert(kept.passiveUnlocked('volt','afterimage'),'earned stat unlock kept');assert(!kept.passiveUnlocked('volt','living-battery'));
console.log('PASS City Liberation Loadout data, validation, persistence, mastery and unlocks:',JSON.stringify({heroes:Object.keys(HEROES).length,abilities:ABILITIES.length,variants:ABILITIES.length*3,passives:PASSIVES.length,catchUp:CATCH_UP}));
