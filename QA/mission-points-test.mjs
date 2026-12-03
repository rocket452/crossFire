import assert from 'node:assert/strict';
import {LoadoutStore,POINT_PRICES} from '../dist/loadout-store.js';
import {heroAbilities,heroPassives} from '../dist/loadout-catalog.js';
const mem=()=>{const m=new Map();return{getItem:k=>m.has(k)?m.get(k):null,setItem:(k,v)=>m.set(k,String(v)),removeItem:k=>m.delete(k)};};
const storage=mem(),store=new LoadoutStore(storage);
assert.equal(store.points,0);
assert.equal(store.awardPoints(5200.7),5200);assert.equal(store.awardPoints(-50),5200,'no negative awards');
const ability=heroAbilities('volt')[0],tier1=ability.variants[1],tier2=ability.variants[2];
assert.ok(!store.variantUnlocked('volt',ability.id,tier1.id),'starts locked');
assert.equal(store.variantPrice(ability.id,tier1.id),POINT_PRICES.variant);assert.equal(store.variantPrice(ability.id,tier2.id),POINT_PRICES.variant,'every variant costs the same');assert.equal(POINT_PRICES.variant,POINT_PRICES.passive,'variants and passives cost the same');
let r=store.buyVariant('volt',ability.id,tier1.id);assert.ok(r.ok);assert.equal(store.points,5200-POINT_PRICES.variant);assert.ok(store.variantUnlocked('volt',ability.id,tier1.id),'bought variant unlocks');
r=store.buyVariant('volt',ability.id,tier1.id);assert.equal(r.reason,'owned','cannot buy twice');
r=store.buyVariant('volt',ability.id,tier2.id);assert.equal(r.ok,false);assert.equal(r.reason,'points','needs enough points');assert.equal(store.points,5200-POINT_PRICES.variant,'nothing spent on a failed buy');
// Random passive: points buy one still-locked passive, chosen at random, for good.
const lockedBefore=store.lockedPassives('volt').map(p=>p.id);assert.equal(lockedBefore.length,heroPassives('volt').length,'every passive starts locked');
store.awardPoints(POINT_PRICES.passive);r=store.unlockRandomPassive('volt',()=>.5);assert.ok(r.ok);const passive={id:r.id};assert.ok(lockedBefore.includes(r.id),'unlocks a locked one');assert.ok(store.passiveUnlocked('volt',r.id));
assert.equal(store.points,5200-POINT_PRICES.variant);
assert.equal(store.unlockRandomPassive('volt').reason,'points','needs enough points');
store.awardPoints(POINT_PRICES.passive*10);const seen=new Set([r.id]);for(let i=0;i<10;i++){const x=store.unlockRandomPassive('volt');if(x.ok){assert.ok(!seen.has(x.id),'never repeats');seen.add(x.id);}else assert.equal(x.reason,'all');}
assert.equal(store.lockedPassives('volt').length,0);assert.equal(seen.size,lockedBefore.length,'every locked passive eventually unlocks');
assert.equal(store.lockedPassives('ninja').length,heroPassives('ninja').length,'unlocks are per hero');
assert.equal(store.buyVariant('ninja',ability.id,tier1.id).reason,'unknown','abilities belong to their hero');
// Saved and reloaded.
const again=new LoadoutStore(storage);assert.equal(again.points,store.points);assert.ok(again.variantUnlocked('volt',ability.id,tier1.id));assert.ok(again.passiveUnlocked('volt',passive.id));
// A bought variant can be equipped (validation accepts it).
const draft=again.loadout('volt');if(!draft.basics.includes(ability.id)&&draft.ultimate!==ability.id){if(ability.slot==='ultimate')draft.ultimate=ability.id;else draft.basics=[ability.id,draft.basics.find(b=>b!==ability.id)];}
draft.variants[ability.id]=tier1.id;assert.equal(again.setLoadout('volt',draft).loadout.variants[ability.id],tier1.id);
// Old saves without points load cleanly; junk purchases are dropped.
const old=mem();old.setItem('crossfire.cityLiberationLoadout',JSON.stringify({version:1,lastHero:'lux',heroes:{volt:{mastery:{},stats:{},bought:{variants:['nope:x',ability.id+':'+tier2.id],passives:['bogus']}}}}));
const migrated=new LoadoutStore(old);assert.equal(migrated.points,0);assert.deepEqual(migrated.bought('volt').variants,[ability.id+':'+tier2.id]);assert.deepEqual(migrated.bought('volt').passives,[]);
// The slot equips one unlocked passive.
const pick=again.loadout('volt');pick.passives=[passive.id];assert.deepEqual(again.setLoadout('volt',pick).loadout.passives,[passive.id],'an unlocked passive can be equipped');
console.log('PASS mission points: awarded, spent on variants and random passives, saved, validated and migrated');
