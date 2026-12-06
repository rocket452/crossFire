// Hero health for Mission 1 and Mission 2: a 120-point pool (same as City Liberation), the big health bar, green health orbs dropped
// by defeated robots, and a "Hero down" screen. Damage arrives through each hero's onLiberationHit hook (installed in battle.js), the same
// path City Liberation uses. The debug option "Invincible" (loadout-store.js) makes every hit a no-op.
import {HeroHealthBar} from './hero-health-bar.js?v=r119x';
import {HealthPickups} from './health-pickups.js?v=r119x';
import {debugInvincible} from './loadout-store.js?v=r119x';
import {getDifficulty} from './mission-difficulty.js?v=r119x';
export const MISSION_HERO_HEALTH=Object.freeze({max:120,maxHit:45,safeSeconds:.35});
const BOSSES=new Set(['SiegeWalker','Bastion','Dreadnought']),MINIBOSSES=new Set(['AstraRonin','Pyroclast','TitanBoss','AssaultSentinel']);
export function pickupTier(unit){
 const name=unit?.entity?.constructor?.name||'';
 if(BOSSES.has(name))return 'boss';if(MINIBOSSES.has(name))return 'miniboss';
 if(name==='CombatDrone')return 'drone';if(name==='Skitter')return 'skitter';if(name==='DreadnoughtBruiser')return 'elite';return 'street';
}
export class MissionHeroHealth{
 constructor({viewer,scene,groundHeight,random=Math.random,onDown=()=>{},onRestart=()=>location.reload()}){
  Object.assign(this,{onDown,onRestart});
  this.bar=new HeroHealthBar(viewer);this.pickups=new HealthPickups(scene,{groundHeight,random});
  this.screen=document.createElement('div');this.screen.className='hero-down';this.screen.hidden=true;this.screen.setAttribute('role','alertdialog');
  this.screen.innerHTML='<div><h2>Hero down</h2><p>Your hero was defeated.</p><button type="button">Restart mission</button></div>';
  this.screen.querySelector('button').onclick=()=>this.onRestart();viewer.append(this.screen);
  this.active=false;this.damageScale=1;this.reset();
 }
 start(){this.reset();this.setDifficulty(getDifficulty());this.active=true;}
 // Damage taken and health-orb rewards follow the difficulty chosen on the mission select screen.
 setDifficulty(level){this.difficulty=level;this.damageScale=level.damage;this.pickups.chanceScale=this.pickups.healScale=level.reward;}
 reset(){this.hp=MISSION_HERO_HEALTH.max;this.maxHP=MISSION_HERO_HEALTH.max;this.shield=0;this.time=0;this.safeUntil=0;this.down=false;this.active=false;this.pickups.reset();this.bar.hide();this.screen.hidden=true;}
 // true: the hit lands (damage applied); false: ignored (invincible, safe window, hero already down).
 hit(power){
  if(!this.active||this.down||debugInvincible()||this.time<this.safeUntil||!(power>0))return false;
  this.safeUntil=this.time+MISSION_HERO_HEALTH.safeSeconds;
  this.hp=Math.max(0,this.hp-Math.min(MISSION_HERO_HEALTH.maxHit,power)*this.damageScale);
  if(this.hp<=0){this.down=true;this.screen.hidden=false;this.onDown();}
  return true;
 }
 heal(amount){const before=this.hp;this.hp=Math.min(this.maxHP,this.hp+Math.max(0,amount));return this.hp-before;}
 // Defeated robots may drop an orb (bigger enemies, bigger and likelier orbs).
 dropFor(unit){if(!this.active||this.down||unit?.kind!=='robot'||!unit.entity?.root)return;this.pickups.drop(pickupTier(unit),unit.entity.root.position);}
 update(dt,heroPosition){
  if(!this.active)return;this.time+=dt;
  if(heroPosition&&!this.down)this.pickups.update(dt,heroPosition,amount=>this.heal(amount));
  this.bar.update(this,{invincible:debugInvincible()});
 }
}
