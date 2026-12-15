import {Vector3,Group} from './vendor/three.module.js';
import {LiberationCombat} from './liberation-combat.js?v=r349x';
import {HEROES,abilityById,passiveById,abilityForKind,heroAbilities} from './loadout-catalog.js?v=digital-shuriken-damage-1';
// City Liberation Loadout run layer.
// - LoadoutBuild stands in for LiberationBuild: hero health and kill count only. No XP, levels, credits, shop,
//   evolutions, relics or reward drafts, so the run never opens an upgrade menu.
// - LoadoutSession is the equipped build: which abilities may be used, which variant each runs, which passives are
//   active, and the mastery earned this mission. Hero controllers ask it through `liberation.loadout`.
// - LoadoutCombat replaces the evolution combat layer: the same damage routing, but its effects come from the
//   selected variants and passives (installed by loadout-<hero>.js), never from run items.
const vec=p=>new Vector3().copy(p);
export const MASTERY_POINTS=Object.freeze({perDamage:1/20,eliteDamage:1.25,multiTarget:6,multiTargetCount:3,
 kill:{street:4,drone:6,skitter:6,elite:15,miniboss:50,boss:100}});

export class LoadoutBuild{
 constructor(hero,random=Math.random){
  Object.assign(this,{hero,random,hp:120,kills:0,time:0,safeUntil:0,shield:0,shieldUntil:0,level:1,xp:0,credits:0,revision:0,levelHold:false});
  this.ranks=new Map();this.cards=[];this.rewards=[];this.stock=[];this.reduction=null;this.evade=null;
 }
 value(){return 0;}
 get maxHP(){return 120;}
 get threshold(){return Infinity;}
 tick(dt){this.time+=dt;if(this.time>=this.shieldUntil)this.shield=0;}
 // `evade(power)` and `reduction(power)` come from passives (Smoke and Mirrors, Radiant Armor).
 hurt(power){
  if(this.hp<=0||this.time<this.safeUntil||power<=0)return false;
  this.safeUntil=this.time+.35;
  if(this.evade?.(power))return 'evaded';
  if(this.reduction)power=this.reduction(power);
  const absorb=Math.min(power,this.shield);this.shield-=absorb;
  this.hp=Math.max(0,this.hp-power+absorb);return true;
 }
 heal(amount){const before=this.hp;this.hp=Math.min(this.maxHP,this.hp+Math.max(0,amount));return this.hp-before;}
 reward(){this.kills++;}
 releaseFirstPowerUp(){this.levelHold=false;}
 miniBossReward(){}
 bossReward(){}
 draft(){return [];}
 choose(){return false;}
 buy(){return false;}
 refresh(){return false;}
}

// The selected build. allows/variant/param are what hero controllers read; has() is for passives.
export class LoadoutSession{
 constructor(hero,loadout){
  if(!HEROES[hero])throw Error('Unknown hero '+hero);
  this.hero=hero;this.loadout=structuredClone(loadout);
  this.equipped=new Set([...loadout.basics,loadout.ultimate]);
  this.passives=new Set(loadout.passives);
  this.mastery=Object.fromEntries(heroAbilities(hero).map(a=>[a.id,0]));
  this.masteryTarget=new WeakMap();this.stats={kills:0,miniBosses:0,districts:0,deployments:0,wins:0};
  this.committed={mastery:{},stats:{}};
 }
 allows(ability){return this.equipped.has(ability);}
 variant(ability){return this.equipped.has(ability)?this.loadout.variants[ability]||abilityById(ability)?.variants[0].id:null;}
 is(ability,variant){return this.variant(ability)===variant;}
 // Numeric tuning of the selected variant of `ability` (or `fallback` when it isn't that variant / has no such key).
 param(ability,key,fallback){const a=abilityById(ability),v=a?.variants.find(x=>x.id===this.variant(ability));return v?.params?.[key]??fallback;}
 has(passive){return this.passives.has(passive);}
 ultimate(){return this.loadout.ultimate;}
 describe(){return{hero:this.hero,basics:[...this.loadout.basics],ultimate:this.loadout.ultimate,variants:Object.fromEntries([...this.equipped].map(a=>[a,this.variant(a)])),passives:[...this.passives]};}
 // ---- mastery: real damage (no overkill), takedowns and multi-target casts, per ability.
 addMastery(ability,points){if(!this.equipped.has(ability)||!(points>0))return;this.mastery[ability]=(this.mastery[ability]||0)+points;}
 masteryHit(ability,unit,dealt,tier){
  if(!ability||!(dealt>0))return;
  // Each enemy can only ever be worth its own health in mastery (bosses included), so no target can be farmed.
  const weight=tier==='elite'||tier==='miniboss'||tier==='boss'?MASTERY_POINTS.eliteDamage:1,cap=(unit.maxHealth||dealt)*MASTERY_POINTS.perDamage*weight;
  const so=this.masteryTarget.get(unit)||0,points=Math.min(cap-so,dealt*MASTERY_POINTS.perDamage*weight);
  if(points<=0)return;this.masteryTarget.set(unit,so+points);this.addMastery(ability,points);
 }
 masteryKill(ability,tier){this.addMastery(ability,MASTERY_POINTS.kill[tier]??MASTERY_POINTS.kill.street);}
 // Deltas since the last commit, written to the store (mission end, district clear, mini-boss, page hide).
 commit(store){
  if(!store)return null;
  const mastery={},stats={};
  for(const [a,p] of Object.entries(this.mastery)){const d=p-(this.committed.mastery[a]||0);if(d>0){mastery[a]=d;this.committed.mastery[a]=p;}}
  for(const [k,n] of Object.entries(this.stats)){const d=n-(this.committed.stats[k]||0);if(d>0){stats[k]=d;this.committed.stats[k]=n;}}
  if(!Object.keys(mastery).length&&!Object.keys(stats).length)return{catchUp:0,unlocked:[]};
  const result=store.recordMission(this.hero,{stats,mastery,equipped:[...this.equipped]});
  (this.unlocked??=[]).push(...result.unlocked);return result;
 }
}

// Run-local combat for the Loadout mode: LiberationCombat's damage routing and helpers with no items (v() is 0),
// plus the loadout's variant and passive effects. Hero modules (loadout-volt/kage/lux.js) install handlers on
// this object; every hook a hero controller calls exists here as a no-op so an unequipped effect does nothing.
export class LoadoutCombat extends LiberationCombat{
 constructor(run,session){
  super(run);this.loadout=session;this.handlers=[];this.mods=[];this.satellites=[];this.spree=0;this.decoys=[];this.statuses=new WeakMap();this.credited=new WeakSet();
  this.events.on('cast',c=>{this.castHits.set(c.seq,new Set());});this.castHits=new Map();
 }
 v(){return 0;}
 // ---- hooks called by hero controllers (filled in by the hero module where a variant/passive needs them)
 orbs(){return [this.hero.storm?.orb].filter(Boolean);}
 lockUnits(units){return this.lockFilter?this.lockFilter(units):units;}
 teleport(){}foundry(){}expireOrb(){}weldOrb(){}orbCharged(){}sunTransit(){}nursery(){}rebound(){}
 strike(p){this.onStrike?.(p);}
 solarImpact(shot,hit){this.onSolarImpact?.(shot,hit);}
 dashStart(p){this.events.emit('dash',{from:p});this.cast('ninja-dash',130,p);this.onDash?.(p);}
 dashEnd(p){this.onDashEnd?.(p);}
 communion(dt){this.events.emit('communion',{dt});}
 blink(from,to,returning){this.events.emit('teleport',{from,to,returning});}
 // A status an effect put on an enemy (Charged, Breached, Overloaded, Marked...), with an expiry in combat time.
 flag(unit,key,seconds){let s=this.statuses.get(unit);if(!s)this.statuses.set(unit,s={});if(seconds===undefined)return (s[key]??0)>this.now;s[key]=this.now+seconds;return true;}
 clearFlag(unit,key){const s=this.statuses.get(unit);if(s)delete s[key];}
 exposed(unit){const s=this.statuses.get(unit);return !!s&&Object.values(s).some(t=>t>this.now);}
 // Classifies an enemy for mastery, eligibility and boss rules.
 tier(unit){return this.run.enemyTier?.(unit)||'street';}
 ordinary(unit){const t=this.tier(unit);return t==='street'||t==='drone'||t==='skitter';}
 stagger(unit,seconds){if(!unit?.alive||!this.ordinary(unit)||this.flag(unit,'staggerImmune'))return false;unit.entity?.stun?.(seconds);this.flag(unit,'staggered',seconds);this.flag(unit,'staggerImmune',seconds+1.5);return true;}
 // ---- damage: the base router, then the loadout's modifiers (passive conditions and variant rules).
 before(hit,power,kind){
  power=super.before(hit,power,kind);const e=hit.liberation;if(!e||!hit.unit)return power;
  let factor=1;for(const mod of this.mods){const f=mod(hit,e,power);if(Number.isFinite(f)&&f>0)factor*=f;}
  // A safety cap: stacked conditions never multiply a hit by more than 2.5.
  factor=Math.min(2.5,factor);e.power=power*factor;return e.power;
 }
 after(hit,amount){
  const e=hit.liberation;if(e)e.dealt=amount;super.after(hit,amount);if(!e||!hit.unit)return;
  const ability=abilityForKind(this.loadout.hero,e.kind)||abilityForKind(this.loadout.hero,e.c?.kind),tier=this.tier(hit.unit);
  if(ability&&amount>0){this.loadout.masteryHit(ability.id,hit.unit,amount,tier);
   const seq=e.c?.seq;if(seq&&!e.generated){const set=this.castHits.get(seq);if(set&&!set.has(hit.unit)){set.add(hit.unit);if(set.size===MASTERY_POINTS.multiTargetCount)this.loadout.addMastery(ability.id,MASTERY_POINTS.multiTarget);}}}
  // Pooled enemies reuse their unit: the kill credit and the per-enemy mastery cap reset with each life.
  if(hit.unit.alive)this.credited.delete(hit.unit);
  else if(ability&&e.hp>0&&!this.credited.has(hit.unit)){this.credited.add(hit.unit);this.loadout.masteryTarget.delete(hit.unit);this.loadout.masteryKill(ability.id,tier);}
 }
 // Decoys (Afterimage, Phantom Step, Smoke and Mirrors): fake hero targets street robots turn on for a moment.
 decoy(point,seconds,{radius=30,source='decoy'}={}){
  const root=new Group();root.position.copy(point);root.updateMatrixWorld(true);
  const entity={root,decoy:true,receiveEyeHit(){},recordHit(){},source},unit={id:'loadout-decoy-'+(++this.sequence),kind:'hero',decoy:true,alive:true,entity,
   shapes:[{center:vec(point).add(new Vector3(0,1.2,0)),half:{x:.45,y:1,z:.45}}],until:this.now+seconds,radius};
  // Street robots list it among their targets while it lasts (only within its radius) and rank it first.
  this.decoys.push(unit);if(this.decoys.length>4)this.decoys.shift();
  this.run.options.ui?.ghost?.(point,point,'#b9d9ff',seconds);this.events.emit('decoy',{unit,source});return unit;
 }
 decoyUnits(origin=null){this.decoys=this.decoys.filter(d=>d.until>this.now);
  return origin?this.decoys.filter(d=>d.shapes[0].center.distanceTo(origin)<=d.radius):[];}
 step(dt){
  super.step(dt);
  for(const h of this.handlers)h.step?.(dt);
  for(const [seq] of this.castHits)if(seq<this.sequence-24)this.castHits.delete(seq);
 }
 diagnostics(){return{hero:this.loadout.hero,loadout:this.loadout.describe(),mastery:{...this.loadout.mastery},stats:{...this.loadout.stats},decoys:this.decoyUnits().length,
  handlers:this.handlers.map(h=>h.diagnostics?.()||{})};}
}
export {abilityById,passiveById};
