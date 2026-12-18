import {VOLT_CRITICAL_MASS_ENABLED,VOLT_OVERLOAD_ENABLED,VOLT_RESCUE_DASH_ENABLED,LUX_SOLAR_DISC_ENABLED} from './hero-ability-config.js?v=434';
import {SOLAR_CONFIG} from './lux-solar.js?v=flare-1';
import {HEROES} from './hero-roster.js?v=paint-1';
import {DIFFICULTIES,getDifficulty,setDifficulty} from './mission-difficulty.js?v=bast-1';
import {menuMusic} from './menu-music.js?v=flare-1';
import {MissionMusic} from './mission-music.js?v=flare-1';
import {telemetry} from './telemetry.js?v=r378x';
import {debugAvailable,debugSettings,setDebug} from './loadout-store.js?v=flare-1';
import {KAGE_BOMB_ABILITIES_ENABLED} from './kage-ability-config.js?v=433';
import {startBackgroundMission,signalHeroReady} from './mission-handoff.js?v=music-stop-1';

const training={
 ferro:{
  tip:'Hold Shift and W. Build speed before raising the rail. Steer early because the track forms ahead of you.',
  controls:[['Paint rail / push / brake','Shift / W / S','Keyboard required'],['Steer and lean','A/D and Q/E','—'],['Ramp up / down','↑ / ↓','—'],['Jump and catch','Space · Release Shift, then press it on descent','—'],['Crouch and pump','Hold C downhill and release uphill','—'],['Aim and fire','Mouse · Left click or F','—'],['Face camera direction on foot','R','—']],
  bonus:'Carve too hard without leaning and you’ll lose balance. A steep ramp can stall you.'},
 lux:{tip:'Use the highway sightlines. Aim slightly above distant targets to account for Sunlance drop.',
  controls:[['Move and jump','WASD · Space','Stick · Jump'],['Sprint','Hold Shift on the ground · Casting disabled','—'],['Sunlance · charges for 1.5s','Hold left click or F to repeat · Stand still while held','Hold Sunlance to repeat · Stand still while held'],['Sunburst machine gun','Hold right click or G','Hold Sunburst'],['Light Volley','Hold E and sweep across targets · Release to fire early','Hold Lock volley and aim · Release to fire early'],
   ['Solar Blink','X to blink · X again to return · Aim at a roof edge to jump to the rooftop','Tap Solar Blink · Tap again to return'],
   ...(LUX_SOLAR_DISC_ENABLED?[['Solar Disc','Q to toggle · Space up · Shift down','Disc to toggle · Jump / Up · Down']]:[]),
   ['Solar Communion','Hold R on solid ground · Release to cancel','Hold Recharge on solid ground · Release to cancel']],
  bonus:`Sunlance uses ${SOLAR_CONFIG.attackCosts.lance} energy, Sunburst uses ${SOLAR_CONFIG.attackCosts.spray} per shot, and each locked comet uses ${SOLAR_CONFIG.attackCosts.comet}. ${LUX_SOLAR_DISC_ENABLED?`Flight uses ${SOLAR_CONFIG.flightDrain} per second. `:''}Release Communion to move or attack again.`},
 volt:{
  tip:'Run to build charge. '+(VOLT_RESCUE_DASH_ENABLED?'Hold the rescue dash through a civilian group and release in a clear spot closer to the Chinook.':'Intercept incoming missiles with lightning.'),
  controls:[
   ['Move and aim','WASD · Mouse','Left stick · Drag the scene'],
   ['Boost / jump','Shift / Space','Boost / Jump'],
   ['Lightning','Hold attack button (LMB / RMB)','Hold Fire'],
   ['Thunder Punch','C · Dumps all charge (25+): more = harder','Tap Punch'],
   ...(VOLT_RESCUE_DASH_ENABLED?[['Rescue dash','Hold E','Hold Dash']]:[]),
   VOLT_OVERLOAD_ENABLED?['Shock / robot stun','Hold attack button (LMB / RMB) / Q','Hold Shock / Stun']:['Shock','Hold attack button (LMB / RMB)','Hold Shock'],
   ['Sky Strike / Ball Lightning','Z / V','Sky Strike / Ball Lightning'],
   ...(VOLT_CRITICAL_MASS_ENABLED?[['Critical Mass','Hold and release right click','Hold and release Mass']]:[])
  ],
  bonus:(VOLT_CRITICAL_MASS_ENABLED?'Release Critical Mass before 2.6 seconds to avoid overloading. ':'')+'Attack while stopped, then get moving again to recharge.'
 },
 violet:{
  tip:'Fly above the streets to intercept attackers. Face incoming fire and raise your barrier to charge the force beam.',
  controls:[
   ['Fly and aim','WASD · Mouse','Left stick · Drag the scene'],
   ['Ascend / descend','Space / Shift','Rise / Down'],
   ['Charge and release force orb','Hold left click or F','Hold Orb'],
   ['Hold barrier','Right click or G','Hold Barrier'],
   ['Release charged beam','R','Beam']
  ],
  bonus:'Longer orb charges hit harder and wider. At 100%, the barrier bursts and hurts Violet.'
 },
 rift:{
  tip:'Blink up to rooftops or past an enemy’s flank. Press Blink again within four seconds to return to your starting point.',
  controls:[
   ['Move and aim','WASD · Mouse','Left stick · Drag the scene'],
   ['Jump','Space','Jump'],
   ['Rift bolt','Left click or F','Bolt'],
   ['Blink / return','Right click or G','Blink'],
   ['Place redirect exit, then entrance','E','Redirect'],
   ['Deploy an aimed attack portal · 3 charges','R','Attack Portal']
  ],
  bonus:'Attack Portal regains one charge every five seconds. Aim the Redirect exit where you want shots to go, then place the entrance in the path of incoming fire.'
 },
 vampire:{
  tip:'Pounce to latch and feed. You can still be hit. Escape in bat form and dive fast to power up Crimson Harpoon.',
  controls:[
   ['Move and aim','WASD · Mouse','Left stick · Drag the scene'],
   ['Steer (jet flight)','Mouse','Drag the scene'],
   ['Throttle / air brake','W / S','Stick up / down'],
   ['Strafe · climb / sink','A / D · Space / Ctrl','Stick left / right'],
   ['Afterburner (flight) / run','Alt','Boost'],
   ['Pounce / claws','Left click','Strike'],
   ['Crimson Harpoon (air)','Hold and release LMB','Hold Strike'],
   ['Dive Bomb · direct hit grabs','Q','Dive'],
   ['Bite lunge: latch and drain','Right click','Bite'],
   ['Predator vision','V','Vision'],
   ['Crimson Reversal while feeding','R','Reverse'],
   ['Bat Burst','Shift + WASD or Space','Burst'],
   ['Jump','Space','Jump'],
   ['Take off / release or land','C / E','Fly / Land']
  ],
  bonus:'Claws earn blood. Feeding also heals you. Harpoon flies straight along your heading and costs 32 blood. A hit returns 8. Follow immediately with Bite Lunge, or pounce or dive onto marked prey within 7 seconds for +60 damage. Reversal spends 25 to launch you away.'
 },
 ninja:{
  tip:KAGE_BOMB_ABILITIES_ENABLED?'Throw smoke at civilians crossing open streets or waiting at the pad. Allies inside the dome are protected from damage.':'Use kunai marks and wall jumps to attack from rooftops.',
  controls:[
   ['Move and aim','WASD · Mouse','Left stick · Drag the scene'],
   ['Jump again in air or near a wall','Space','Jump'],
   ['Throw or store kunai','Tap LMB or F to throw · Hold to store','Tap Kunai to throw · Hold to store'],
   ['Throw, stop and recall digital shuriken','Hold RMB or G, release, then press twice','Hold Shuriken, release, then tap twice'],
   ['Teleport behind a marked enemy','Land three kunai, aim at the enemy, then press Q','Land three kunai, aim, then tap Teleport'],
   ['Dash / sword slash','Shift / R','Dash / Slash']
  ],
  bonus:'Dash toward the reticle. A dash that destroys an enemy or missile resets the cooldown.'
 }
};
if(KAGE_BOMB_ABILITIES_ENABLED)training.ninja.controls.push(['Explosive bomb / protective smoke','C / V','Bomb / Smoke']);

// Mission mode's mission list. `scene` is the URL scene a mission runs in (none = this scene).
export const MISSIONS=[
 {id:'practice-arena',name:'Practice Arena (Do This First!)',icon:'⌗',color:'#7dffc4',blurb:'A digital simulation space: flat grid ground, monolith towers, endless health. Spawn bruisers, drones and floating orb targets to train against.',scene:'practice',select:true},
 ...(debugAvailable()?[{id:'combat-testing',name:'Combat Testing',icon:'⚙',color:'#c78cff',blurb:'Choose a hero and test loadout, then configure enemies in the combat testing map.',scene:'testing',select:true}]:[]),
 {id:'city-battle',name:'Mission 1 — City Battle',icon:'⚔',color:'#58b8ff',blurb:'Join the allied force against a Siege Walker, Bruisers and Combat Drones, then the Astra Ronin and the Bastion.',scene:'mission-1',select:true},
 {id:'dreadnought-fleet',name:'Mission 2 — Dreadnought Fleet',icon:'✈',color:'#ff5fa8',blurb:'Hold the open ground at the city\u2019s edge and bring down four Dreadnought battleships before they reach the city.',scene:'mission-2',select:true},
 {id:'inferno',name:'Mission 3 — Inferno',icon:'🔥',color:'#ff6b3d',blurb:'The city is burning. Pyroclast descends to finish it off \u2014 and at half health he raises a volcano that rains lava across the map.',scene:'mission-3',select:true},
 {id:'last-lift',name:'Mission 4 — Last Lift',icon:'🚀',color:'#ffd24a',blurb:'Hold the evacuation rocket against packs of Mireguards and hunting Skitters until it lifts off \u2014 then four TITAN-06 units beam down to finish the fight.',scene:'mission-4',select:true},
];

export function evacuationTeam(lead,current){
 const allies=current.filter(id=>id!==lead);
 allies.sort((a,b)=>Number(['volt','ninja'].includes(a))-Number(['volt','ninja'].includes(b)));
 return [lead,...allies].slice(0,3);
}

export class EvacuationBriefing {
 // `loadout` (City Liberation Loadout): a LoadoutScreen that replaces hero choice and tutorial; it calls back
 // with the hero and the selected build.
 // `heroLoadout` (missions): a LoadoutScreen shown after the hero is chosen; Deploy starts the mission with that build.
 constructor({inputMode,onStart,armyMission=false,combatOnly=false,defenseMode=false,liberationMode=false,practice=false,loadout=null,heroLoadout=null,hasLoadout=()=>false}){
  this.inputMode=inputMode;this.practice=practice;this.loadout=loadout;this.heroLoadout=heroLoadout;this.hasLoadout=hasLoadout;
  if(heroLoadout){heroLoadout.onDeploy=(hero,build)=>{this.started=true;this.onStart(hero,build);};heroLoadout.onBack=()=>this.open('choose');}
  if(loadout){loadout.onDeploy=(hero,build)=>this.deploy(hero,build);loadout.onBack=()=>this.open('objective');}
  this.onStart=onStart;
  this.liberationMode=liberationMode;this.defenseMode=defenseMode;this.combatOnly=combatOnly;this.armyMission=armyMission;
  this.loadingMission=false;this.backgroundMission=null;this.backgroundHero=null;this.choiceScene=null;
  this.pending=true;
  this.dialog=document.createElement('dialog');
  this.dialog.className=defenseMode?'evac-briefing defense-briefing':'evac-briefing';
  this.dialog.setAttribute('aria-labelledby','evac-briefing-title');
  this.dialog.addEventListener('cancel',event=>{
   event.preventDefault();
   if(this.loadingMission)return;
   if(this.practice){this.closePractice();return;}
   if(this.step==='tutorial')this.show('choose');
   else if(this.step==='choose')this.show('objective');
  });
 }
 open(step='objective'){
  if(this.dialog.open)return;
  this.pending=true;
  this.hero=null;
  if(this.practice)step='choose';
  if(this.loadout&&step==='choose'){this.openLoadout();return;}
  const host=this.defenseMode?document.querySelector('.viewer'):document.body;
  host.append(this.dialog);
  this.show(step);
  this.unsubscribe=this.inputMode.subscribe(()=>{
   if(this.step==='tutorial'&&this.pending)this.updateControls();
  });
  this.dialog.showModal();
  (this.dialog.querySelector('[data-next]')||this.dialog.querySelector('h2')).focus();
 }
 openLoadout(){if(this.dialog.open)this.dialog.close();this.dialog.remove();this.unsubscribe?.();this.unsubscribe=null;this.loadout.open();}
 // Practice Arena: hero selection deploys straight into the arena (no tutorial step).
 closePractice(){if(this.dialog.open)this.dialog.close();this.unsubscribe?.();this.unsubscribe=null;this.dialog.remove();}
 deployPractice(){this.pending=false;this.started=true;const hero=this.hero;this.closePractice();this.onStart(hero);}
 deploy(hero,build){if(!this.pending)return;this.pending=false;this.started=true;if(this.dialog.open)this.dialog.close();this.unsubscribe?.();this.unsubscribe=null;this.onStart(hero,build);this.dialog.remove();}
 skipBriefing(){return this.defenseMode&&!this.liberationMode&&!this.armyMission&&!this.loadout;}
 show(step){
  if(step==='objective'&&this.skipBriefing())step='choose';   // Wave Defense goes straight to hero choice
  if(this.loadout&&step==='choose'){this.openLoadout();return;}
  // Mission mode starts from a mission list (after the opening cinematic) instead of the single-mission briefing.
  if(step==='objective'&&this.armyMission)step='missions';
  this.step=step;
  const title={
   objective:this.loadout?'City Liberation Loadout':this.liberationMode?'City Liberation':this.defenseMode?'Wave Defense':this.armyMission?'Mission 1 — City Battle':this.combatOnly?'Mission 1':'Civilian Evacuation',
   missions:'Choose a mission',
   choose:'Choose your hero',
   tutorial:HEROES.find(hero=>hero.id===this.hero)?.name
  }[step];
  this.dialog.innerHTML=`<div class="evac-briefing-inner">
   <header>${step==='choose'||step==='missions'?'':`<p class="evac-briefing-stage">${step==='objective'?'Mission briefing':'How to play'}</p>`}
   <h2 id="evac-briefing-title" tabindex="-1">${title}</h2></header>
   ${step==='missions'?this.missionList():step==='objective'?this.objective():step==='choose'?this.choices():this.tutorial()}
  </div>`;
  for(const box of this.dialog.querySelectorAll('[data-debug]'))box.onchange=()=>setDebug(box.dataset.debug,box.checked);
  for(const option of this.dialog.querySelectorAll('[data-difficulty]'))option.onclick=()=>{
   const level=setDifficulty(option.dataset.difficulty);
   telemetry.track('difficulty_set',{difficulty:level.id});
   for(const other of this.dialog.querySelectorAll('[data-difficulty]'))other.setAttribute('aria-checked',String(other===option));
   this.dialog.querySelector('.evac-difficulty-blurb').textContent=level.blurb;
  };
  for(const card of this.dialog.querySelectorAll('[data-mission]'))card.onclick=()=>{
   const mission=MISSIONS.find(entry=>entry.id===card.dataset.mission);
   const current=new URLSearchParams(location.search).get('scene')||'mission-1';
   if(!mission?.scene||mission.scene===current){this.show('choose');return;}
   // Another mission lives in its own scene: load it, going straight to hero choice where it has one.
   const url=new URL(location.href);url.searchParams.set('scene',mission.scene);
   if(mission.select)url.searchParams.set('select','1');else url.searchParams.delete('select');
   if(mission.select&&['mission-1','mission-2','mission-3','mission-4'].includes(mission.scene)){
    this.loadingMission=true;this.choiceScene=mission.scene;this.backgroundHero=null;
    this.backgroundMission=startBackgroundMission(url,{
     onReveal:()=>{this.dialog.close();this.unsubscribe?.();this.unsubscribe=null;this.dialog.remove();const app=document.querySelector('.app');if(app)app.style.visibility='hidden';},
     onMenuMusicStop:fade=>{menuMusic.stop(fade);MissionMusic.stopMenu(fade);},
     onReturnToMissions:()=>{this.backgroundMission=null;this.loadingMission=false;this.choiceScene=null;this.backgroundHero=null;const app=document.querySelector('.app');if(app)app.style.visibility='';menuMusic.start();this.open('missions');},
    });
    if(this.backgroundMission){this.show('choose');return;}
    this.loadingMission=false;this.choiceScene=null;
   }
   location.assign(url);
  };
  const back=this.dialog.querySelector('[data-back]');
  if(back)back.onclick=()=>this.show(step==='tutorial'?'choose':'objective');
  const next=this.dialog.querySelector('[data-next]');
  if(next)next.onclick=()=>this.show('choose');
  for(const card of this.dialog.querySelectorAll('[data-hero]'))card.onclick=()=>{
   this.hero=card.dataset.hero;
   if(this.loadingMission){
    if(this.backgroundHero)return;
    this.backgroundHero=this.hero;this.pending=false;this.showMissionWait(this.hero);this.backgroundMission?.choose(this.hero);return;
   }
   if(this.practice){this.deployPractice();return;}
   // Heroes with a loadout screen skip the How-to-play step: the guide sits beside the loadout.
   if(this.heroLoadout&&this.hasLoadout(this.hero)&&this.pending){this.pending=false;this.dialog.close();this.unsubscribe?.();this.unsubscribe=null;this.dialog.remove();this.heroLoadout.open(this.hero);return;}
   this.show('tutorial');
  };
  const start=this.dialog.querySelector('[data-start]');
  if(start)start.onclick=()=>{
   if(!this.pending)return;
   this.pending=false;this.started=true;
   this.dialog.close();
   this.unsubscribe();
   this.dialog.remove();
   if(this.heroLoadout&&this.hasLoadout(this.hero))this.heroLoadout.open(this.hero);
   else this.onStart(this.hero);
  };
  this.dialog.querySelector('h2').focus();
 }
 showMissionWait(hero){
  this.dialog.innerHTML=`<div class="evac-briefing-inner mission-handoff-wait" role="status"><i aria-hidden="true"></i><div><h2>Loading</h2></div></div>`;
 }
 preselectHero(id){
  // The menu may change its mind while the mission loads: accept a new hero until the mission has actually started.
  if(!HEROES.some(hero=>hero.id===id)||this.started||(!this.pending&&!this.preselectedHero))return false;
  this.preselectedHero=true;
  this.hero=id;
  if(this.heroLoadout&&this.hasLoadout(id)){
   this.heroLoadout.close?.();
   if(this.dialog.open)this.dialog.close();this.dialog.remove();this.unsubscribe?.();this.unsubscribe=null;this.pending=false;this.heroLoadout.open(id);
  }else{
   this.heroLoadout?.close?.();this.pending=true;
   if(!this.dialog.open)this.open('choose');this.hero=id;this.show('tutorial');
  }
  signalHeroReady();return true;
 }
 missionList(){
  return `<p class="evac-briefing-lead">Pick a mission, then choose your hero.</p>
   <div class="evac-mission-columns"><div class="evac-briefing-heroes evac-briefing-missions">${MISSIONS.map(mission=>`<button type="button" class="evac-briefing-hero" data-mission="${mission.id}" style="--hero-accent:${mission.color}">
    <span class="evac-hero-icon" aria-hidden="true">${mission.icon}</span><strong>${mission.name}</strong><span>${mission.blurb}</span>
   </button>`).join('')}</div>
   ${this.difficultyPicker()}</div>
   <footer><a href="?scene=battle">Exit to City Battle</a></footer>`;
 }
 // Difficulty scales damage taken (health orbs are the same everywhere); the choice is saved and applies to every mission.
 difficultyPicker(){
  const current=getDifficulty().id,pct=value=>value===1?'standard':`${value>1?'+':'−'}${Math.round(Math.abs(value-1)*100)}%`;
  return `<section class="evac-difficulty" aria-labelledby="evac-difficulty-title"><h3 id="evac-difficulty-title">Threat level</h3>
   <div class="evac-difficulty-options" role="radiogroup" aria-labelledby="evac-difficulty-title">${DIFFICULTIES.map(level=>`<button type="button" role="radio" aria-checked="${level.id===current}" data-difficulty="${level.id}" style="--hero-accent:${level.color}">
    <strong><span aria-hidden="true">${level.icon}</span> ${level.name}</strong><small>Damage taken ${pct(level.damage)}</small></button>`).join('')}</div>
   <p class="evac-difficulty-blurb" aria-live="polite">${getDifficulty().blurb}</p></section>`;
 }
 objective(){
  if(this.loadout)return `<p class="evac-briefing-lead">Clear two occupied districts and defeat the Siege Walker and Bastion — with the build you choose before you deploy.</p>
   <ul class="evac-objectives"><li>Pick 2 basic abilities, 1 ultimate, a variant for each and 2 passive perks. No XP, credits, shop or mid-mission upgrades: your build is your power.</li><li>Abilities earn mastery from real damage, takedowns and multi-target hits; mastery unlocks new variants. Mission milestones unlock new passives.</li><li>Enemy waves, elites and bosses still escalate. If your hero falls, the mission ends.</li></ul>
   <footer><a href="?scene=city-liberation">Classic City Liberation</a><button type="button" data-next>Build loadout</button></footer>`;
  if(this.liberationMode)return `<p class="evac-briefing-lead">Clear two occupied districts and defeat the Siege Walker and Bastion.</p>
   <ul class="evac-objectives"><li>Hunt Bruisers and drones for XP and credits. Each level lets you choose an upgrade.</li><li>Spend credits at the central supply beacon. Press B at the depot to shop, or I anywhere to inspect your build. Your build carries into the next district.</li><li>If your hero falls, the run ends.</li></ul>
   <footer><a href="?scene=battle">Exit to City Battle</a><button type="button" data-next>Choose hero</button></footer>`;
  if(this.defenseMode)return `<p class="evac-briefing-lead">Protect the evacuation rocket while it prepares for liftoff.</p>
   <ul class="evac-objectives"><li>Clear the first two waves and defeat the Siege Walker to launch the rocket.</li><li>Enemies engage nearby heroes. Choose an upgrade between waves. Defeat the Bastion if reinforcements arrive.</li><li>If the relay falls, the mission ends.</li></ul>
   <footer><a href="?scene=battle">Exit to City Battle</a><button type="button" data-next>Choose hero</button></footer>`;

  if(this.armyMission)return `<p class="evac-briefing-lead">Robots are attacking! An allied force of tanks, soldiers and helicopters is holding the city against a Siege Walker, Bruisers and Combat Drones.</p>
   <ul class="evac-objectives"><li>Join the battle and destroy the Walker, Bruisers and Drones.</li>
   <li>Then a second force led by an Astra Ronin comes for you — defeat it to win.</li>
   <li>Allied tanks and helicopters are tough but weak; the Walker's beam destroys them instantly.</li></ul>
   <footer><a href="?scene=battle">Exit to City Battle</a><button type="button" data-next>Choose hero</button></footer>`;
  if(this.combatOnly)return `<p class="evac-briefing-lead">Take down the Siege Walker in the cyberpunk district.</p>
   <ul class="evac-objectives"><li>Destroy its three weapons to defeat it.</li>
   <li>Watch the radar for Bruisers from the south and combat drones from the north.</li></ul>
   <footer><a href="?scene=battle">Exit to City Battle</a><button type="button" data-next>Choose hero</button></footer>`;
  return `<p class="evac-briefing-lead">Get civilians from the subway entrance to the evacuation Chinook.</p>
   <ul class="evac-objectives"><li>Protect each group as it crosses the exposed street and boards.</li>
   <li>Intercept missiles and hold off the robots while the Chinook takes off.</li>
   <li>Destroy the Siege Walker’s weapons to take it down.</li></ul>
   <footer><a href="?scene=battle">Exit to City Battle</a><button type="button" data-next>Choose hero</button></footer>`;
 }
 choices(){
  const target=this.choiceScene,ids=target?target==='mission-4'?['volt','ninja','violet','rift','lux','vampire']:['volt','ninja','lux','vampire']:(this.practice?['volt','ninja','lux','vampire',...(debugAvailable()?['violet','rift','mochi','prism','ember']:[])]:this.defenseMode?['volt','ninja','violet','rift','lux','vampire']:this.liberationMode?['volt','ninja','lux']:this.armyMission?['volt','ninja','lux','vampire']:['volt','ninja']);
  if(ids.includes('vampire')&&this.inputMode?.desktop&&this.painterAvailable!==false)ids.push('ferro');
  return `<div class="evac-briefing-heroes">${ids.map(id=>{
   const hero=HEROES.find(entry=>entry.id===id);
   return `<button type="button" class="evac-briefing-hero" data-hero="${id}" style="--hero-accent:${hero.color}">
    <span class="evac-hero-icon" aria-hidden="true">${hero.icon}</span><strong>${hero.name}</strong>
    <span>${id==='ferro'?hero.detail:this.practice?(['mochi','prism','ember'].includes(id)?'Debug only: CPU-controlled, watch only (not playable).':'Train against bruisers, drones and floating orb targets.'):id==='lux'?'Snipe from cover and mark enemies for seeking light.':id==='vampire'?'Latch and feed, then dive to strike with Crimson Harpoon.':id==='rift'?'Blink, return, and redirect incoming fire.':id==='violet'?'Fly, block incoming fire, and unleash a force beam.':id==='volt'?(!this.combatOnly&&VOLT_RESCUE_DASH_ENABLED?'Carry civilians out of danger with a lightning dash.':'Build charge at high speed and strike with lightning.'):!this.combatOnly&&KAGE_BOMB_ABILITIES_ENABLED?'Shield civilians from damage with protective smoke.':'Throw a laser star and teleport behind enemies marked with kunai.'}</span>
   </button>`;
  }).join('')}</div>
  ${this.debugHtml()}${this.practice?'':`
  <footer>${this.skipBriefing()?'<a href="?scene=battle">Exit to City Battle</a>':'<button type="button" class="secondary" data-back>Back</button>'}</footer>`}`;
 }
 debugHtml(){
  if(!(this.liberationMode||this.armyMission)||!debugAvailable())return '';const d=debugSettings();
  // "Unlock everything" matters wherever a loadout builder follows the hero choice (City Liberation Loadout, Mission 1 / 2).
  const unlock=this.loadout||this.armyMission?`<label><input type="checkbox" data-debug="unlockAll" ${d.unlockAll?'checked':''}> Unlock everything</label>`:'';
  return `<fieldset class="loadout-debug"><legend>Debug options</legend>${unlock}<label><input type="checkbox" data-debug="invincible" ${d.invincible?'checked':''}> Invincible (no damage taken)</label><label><input type="checkbox" data-debug="shootWhileMoving" ${d.shootWhileMoving?'checked':''}> Volt Rush: shoot while moving</label><label><input type="checkbox" data-debug="noCooldown" ${d.noCooldown?'checked':''}> No ability cooldowns</label></fieldset>`;
 }
 tutorial(){
  const lesson=training[this.hero];
  let tip=lesson.tip;
  if(this.combatOnly&&this.hero==='volt')tip='Run to build charge, then stop briefly to fire. Use buildings as cover when the Walker winds up.';
  if(this.combatOnly&&this.hero==='ninja'){
   tip='Use kunai marks and wall jumps to attack from rooftops.';
   if(KAGE_BOMB_ABILITIES_ENABLED)tip+=' Smoke protects allies inside its dome.';
  }
  return `<p class="evac-briefing-lead">${tip}</p>
   <dl class="evac-briefing-controls">${this.controlRows()}</dl>
   <p class="evac-briefing-tip">${lesson.bonus}</p>
   <footer><button type="button" class="secondary" data-back>Change hero</button>
   <button type="button" data-start>Start mission</button></footer>`;
 }
 controlRows(){
  return training[this.hero].controls.map(([action,desktop,touch])=>
   `<div><dt>${action}</dt><dd>${this.inputMode.desktop?desktop:touch}</dd></div>`).join('');
 }
 updateControls(){
  this.dialog.querySelector('.evac-briefing-controls').innerHTML=this.controlRows();
 }
}
