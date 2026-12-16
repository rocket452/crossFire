import {Vector3} from './vendor/three.module.js';
import {LoadoutBuild,LoadoutSession,LoadoutCombat} from './loadout-run.js?v=kage-playstyle-1';
import {installLoadout} from './loadout-heroes.js?v=ultimate-cooldown-match-1';
import {LoadoutStore,safeStorage} from './loadout-store.js?v=remove-sidearm-1';
import {HEROES,abilityById,passiveById} from './loadout-catalog.js?v=kage-playstyle-1';
// Combat Testing loadouts: try any City Liberation Loadout build on the arena hero with every variant and passive
// unlocked. Builds are saved under their own key and never touch City Liberation Loadout mastery or stats.
//
// TestingLoadout stands in for the City Liberation run that LoadoutCombat expects: the hero, a LoadoutBuild clock,
// the arena's enemies (nearby/chainTargets/actors), the unit damage model, and the options the effects draw with
// (ring, arc, applyHit, visible, sound). battle.js routes the player's hits through attackPower/onHit while it is
// active, exactly as City Liberation does.
export const TESTING_LOADOUT_KEY='crossfire.combatTestingLoadout';
export const TESTING_HEROES=Object.freeze(Object.keys(HEROES));

export class UnlockedLoadoutStore extends LoadoutStore{
 constructor(storage=safeStorage()){super(storage,TESTING_LOADOUT_KEY);}
 variantUnlocked(hero,abilityId,variantId){return !!abilityById(abilityId)?.variants.some(v=>v.id===variantId)&&abilityById(abilityId).hero===hero;}
 passiveUnlocked(hero,passiveId){return passiveById(passiveId)?.hero===hero;}
 recordMission(){return{catchUp:0,unlocked:[]};}
}

const position=c=>c?.isVector3?c:new Vector3(c.x,c.y,c.z);
export class TestingLoadout{
 // options: {enemies:()=>units, damage, applyHit, visible, ring, arc, sound, ui}
 constructor(options){this.options=options;this.active=false;this.combat=null;this.hero=null;this.heroId=null;this.loadout=null;}
 get loadoutMode(){return true;}
 get damage(){return this.options.damage;}
 get actors(){return this.options.enemies().map(u=>u.entity);}
 start(heroId,hero,loadout){
  this.stop();if(!HEROES[heroId]||!hero)return false;
  Object.assign(this,{heroId,hero,loadout});
  this.build=new LoadoutBuild(heroId);this.session=new LoadoutSession(heroId,loadout);
  this.combat=new LoadoutCombat(this,this.session);installLoadout(this.combat,heroId,hero);
  for(const object of this.hooks())object.liberation=this.combat;
  if(this.options.ui)this.options.ui.run=this;
  this.active=true;return true;
 }
 // Same build again (after a field reset): fresh cooldowns, stacks and handler state.
 restart(){if(this.loadout&&this.hero)return this.start(this.heroId,this.hero,this.loadout);return false;}
 stop(){
  if(this.combat)for(const h of this.combat.handlers||[])h.dispose?.();
  for(const object of this.hooks())if(object.liberation===this.combat)delete object.liberation;
  if(this.options.ui?.run===this)this.options.ui.run=null;
  this.active=false;this.combat=null;this.session=null;this.build=null;
 }
 clear(){this.stop();this.hero=null;this.heroId=null;this.loadout=null;}
 hooks(){const h=this.hero;return h?[h,h.motion,h.storm,h.shuriken,h.energy].filter(o=>o&&typeof o==='object'):[];}
 update(dt){if(!this.active)return;this.build.tick(dt);this.combat.step(dt);}
 attackPower(hit,power,kind){return this.combat?.before(hit,power,kind)??power;}
 beamRange(base){return this.combat?.beamRange?.(base)??base;}
 onHit(hit,amount){this.combat?.after(hit,amount);}
 decoyUnits(origin){return this.combat?.decoyUnits?.(origin)||[];}
 enemyTier(unit){return unit?.entity?.elite?'elite':'street';}
 // Live enemies near `origin`, each at its closest visible hit shape (weapon parts only while they still work).
 nearby(origin,radius,exclude){
  const hits=[];
  for(const unit of this.options.enemies()){
   if(!unit?.alive||unit.entity===exclude||unit.hidden||unit.entity?.dead)continue;
   let best=null;
   for(const shape of unit.shapes||[]){
    const point=position(shape.center),distance=point.distanceToSquared(origin);
    if(distance>radius*radius||best&&distance>=best.distance)continue;
    if(unit.entity.armsHealth&&shape.part!=='chest'&&!(this.combat?.partHP({unit,part:shape.part})>0))continue;
    const weapon=unit.entity.weapons?.forPart?.(shape.part);
    if(unit.entity.weapons?.forPart&&(!weapon||weapon.destroyed))continue;
    if(!this.options.visible(origin,point))continue;
    best={unit,actor:unit.entity,point:point.clone(),part:shape.part,distance};
   }
   if(best)hits.push(best);
  }
  return hits.sort((a,b)=>a.distance-b.distance);
 }
 chainTargets(origin,radius,hit){return this.nearby(origin,radius,hit.unit.entity);}
 // One line for the testing panel: the build and its live passive states.
 describe(){
  if(!this.active)return '';const L=this.session.loadout,v=id=>abilityById(id).variants.find(x=>x.id===L.variants[id])?.name;
  return [...L.basics.map(id=>abilityById(id).name+' · '+v(id)),'Ultimate '+abilityById(L.ultimate).name+' · '+v(L.ultimate),
   L.passives.map(id=>passiveById(id).name).join(' + ')].join('  |  ');
 }
}
