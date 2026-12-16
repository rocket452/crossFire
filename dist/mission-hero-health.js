// Hero health for Mission 1 and Mission 2: a 120-point pool (same as City Liberation), the big health bar, green health orbs dropped
// by defeated robots, and a "Hero down" screen. Damage arrives through each hero's onLiberationHit hook (installed in battle.js), the same
// path City Liberation uses. The debug option "Invincible" (loadout-store.js) makes every hit a no-op.
import {HeroHealthBar} from './hero-health-bar.js?v=r378x';
import {HealthPickups} from './health-pickups.js?v=r378x';
import {debugInvincible} from './loadout-store.js?v=remove-sidearm-1';
import {sfx} from './sfx.js?v=prio-1';
import {getDifficulty} from './mission-difficulty.js?v=r378x';
export const MISSION_HERO_HEALTH=Object.freeze({max:120,maxHit:45,safeSeconds:.35});
const BOSSES=new Set(['SiegeWalker','Bastion','Dreadnought']),MINIBOSSES=new Set(['AstraRonin','Pyroclast','TitanBoss','AssaultSentinel']);
export function pickupTier(unit){
 const name=unit?.entity?.constructor?.name||'';
 if(BOSSES.has(name))return 'boss';if(MINIBOSSES.has(name))return 'miniboss';
 if(name==='CombatDrone')return 'drone';if(name==='Skitter')return 'skitter';if(name==='DreadnoughtBruiser')return 'elite';return 'street';
}
export class MissionHeroHealth{
 constructor({viewer,scene,groundHeight,random=Math.random,onDown=()=>{},onRestart=()=>location.reload(),onQuit=()=>{const u=new URL(location.href);u.search='';location.assign(u);}}){
  Object.assign(this,{onDown,onRestart,onQuit});
  this.bar=new HeroHealthBar(viewer);this.pickups=new HealthPickups(scene,{groundHeight,random});
  this.screen=document.createElement('div');this.screen.className='hero-down';this.screen.hidden=true;this.screen.setAttribute('role','alertdialog');
  this.screen.innerHTML='<div><h2>Hero down</h2><p>Your hero was defeated.</p><p class="hero-down-points" hidden></p><section class="mission-tips" hidden></section><div class="hero-down-actions"><button type="button" data-down="checkpoint" hidden></button><button type="button" data-down="restart">Restart mission</button><button type="button" data-down="quit">Quit to mission select</button></div></div>';
  this.screen.querySelector('[data-down=restart]').onclick=()=>this.onRestart();this.screen.querySelector('[data-down=checkpoint]').onclick=()=>this.onCheckpoint?.();this.screen.querySelector('[data-down=quit]').onclick=()=>this.onQuit();viewer.append(this.screen);
  this.active=false;this.damageScale=1;this.reset();
 }
 start(){this.reset();this.setDifficulty(getDifficulty());this.active=true;}
 // Damage taken follows the difficulty chosen on the mission select screen.
 setDifficulty(level){this.difficulty=level;this.damageScale=level.damage;}
 reset(){this.hp=MISSION_HERO_HEALTH.max;this.maxHP=MISSION_HERO_HEALTH.max;this.shield=0;this.time=0;this.safeUntil=0;this.down=false;this.active=false;this.pickups.reset();this.bar.hide();this.screen.hidden=true;this.setPoints('');}
 // true: the hit lands (damage applied); false: ignored (invincible, safe window, hero already down).
 hit(power){
  if(!this.active||this.down||debugInvincible()||this.time<this.safeUntil||!(power>0))return false;
  this.safeUntil=this.time+MISSION_HERO_HEALTH.safeSeconds;
  this.hp=Math.max(0,this.hp-Math.min(MISSION_HERO_HEALTH.maxHit,power)*this.damageScale);
  if(this.hp<=0){this.down=true;this.onDown();}
  return true;
 }
 // The Hero down screen appears once the death sequence (ragdoll, music fade) has played out.
 showScreen(title='Hero down',text='Your hero was defeated.'){const[h2,p]=[this.screen.querySelector('h2'),this.screen.querySelector('h2+p')];h2.textContent=title;p.textContent=text;if(this.screen.hidden)sfx.play('missionDefeat',{priority:true});this.screen.hidden=false;}
 // Offers 'Restart from checkpoint' on the Hero down screen (label null hides it).
 setCheckpoint(label,onClick){const b=this.screen.querySelector('[data-down=checkpoint]'),r=this.screen.querySelector('[data-down=restart]');this.onCheckpoint=onClick;b.hidden=!label;if(label)b.textContent='Restart from checkpoint · '+label;r.textContent=label?'Restart entire mission':'Restart mission';}
 // Tips on how to beat the mission (mission-tips.js `tipsHtml`), shown on the defeat screen.
 setTips(html){const el=this.screen.querySelector('.mission-tips');if(!el)return;el.hidden=!html;if(html){const t=document.createElement('template');t.innerHTML=html;el.replaceChildren(...t.content.firstElementChild.childNodes);}}
 // Shown on the Hero down screen: the points kept after the death penalty.
 setPoints(text){const el=this.screen.querySelector('.hero-down-points');el.hidden=!text;el.textContent=text||'';}
 heal(amount){const before=this.hp;this.hp=Math.min(this.maxHP,this.hp+Math.max(0,amount));return this.hp-before;}
 // Defeated robots may drop an orb (bigger enemies, bigger and likelier orbs).
 dropFor(unit){if(!this.active||this.down||unit?.kind!=='robot'||!unit.entity?.root)return;this.pickups.drop(pickupTier(unit),unit.entity.root.position);}
 update(dt,heroPosition){
  if(!this.active)return;this.time+=dt;
  if(heroPosition&&!this.down)this.pickups.update(dt,heroPosition,amount=>{sfx.play('healthPickup',{at:heroPosition,volume:1,priority:true});return this.heal(amount);});
  this.bar.update(this,{invincible:debugInvincible()});
 }
}
