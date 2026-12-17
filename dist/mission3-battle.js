import * as THREE from './vendor/three.module.js';
import {Pyroclast} from './pyroclast.js?v=legion-1';
import {DUEL} from './pyroclast-duel.js?v=cool-2';
import {PyroclastHeatHud} from './pyroclast-heat-hud.js?v=r378x';
import {PYROCLAST} from './pyroclast-config.js?v=wave-1';
import {Mission1Battle} from './mission1-battle.js?v=legion-1';
import {MissionDialogue} from './mission-dialogue.js?v=mission2-shield-dialogue-1';
import {MissionMusic} from './mission-music.js?v=legion-1';
import {mission1MovementBounds} from './evac-city-map.js?v=tall-lane';
import {VolcanoSolid} from './volcano-solid.js?v=1';
import {CityFire,RubbleField,Volcano,LavaSpawn,loadLavaMonster} from './mission3-volcano.js?v=legion-1';

// Mission 3 — Inferno. Pyroclast descends on a burning city. At half health he zips to the middle of the map, raises a
// volcano and rains telegraphed lava for ten seconds; every lava ball leaves a LavaSpawn behind. Then the fight resumes.
export const MISSION3=Object.freeze({
  name:'Mission 3 — Inferno',
  music:'./audio/pyroclast-theme.mp3?v=1',
  volcanoMusic:null,
  spawnHeight:55,
  spawnDistance:26,
  descendSeconds:4.5,
  descendHoverHeight:12,   // he settles this far above the street at the middle of the stage
  hoverSeconds:1.2,
  dialogueSeconds:5,
  // Pyroclast's attacks do ten times their base power against the mission hero, the same as Mission 2 (it was 2, which made a
  // fireball cost about 2 of the hero's 120 health on Frontline). Difficulty still scales it: easy .4, normal .6, hard 1, zero hour 2.2.
  heroPowerScale:10,
  // Standing building fires: touching a flame column burns the hero (power x heroPowerScale x difficulty), at most once per interval.
  cityFire:{power:.5,interval:.6,reach:.8,knock:6,lift:3},
  // The risen volcano burns anyone on it or within `margin` metres of its foot; the rising ground throws a hero standing on it upward.
  volcanoHeat:{power:.6,interval:.5,margin:8,riseLift:16},
  halfHealth:.5,
  zipSeconds:.5,
  zipLerp:14,
  hoverAboveCrater:10,
  eruptionSeconds:12,
  eruptionShotInterval:3.2,
  volcanoBreakKills:4,
  spawnKillResource:16,
  resumeSeconds:1.0,
  volcanoHeight:38,
  // The volcano is staged: the ground cracks and booms, then the mountain climbs into eruption.
  volcanoRumbleSeconds:2.5,
  volcanoRiseSeconds:5.5,
  volcanoSinkSeconds:2.2,
  volcanoEruptAtRaise:.6,
  volcanoBalls:10,
  volcanoBallInterval:.48,
  maxLavaSpawns:12,
  phase3MaxLavaSpawns:6,
  reportDelay:13
});
const MISSION3_PYROCLAST=Object.freeze({
  pauseSeconds:1.5,
  tornadoRecoverPause:.45,
  flight:{...PYROCLAST.flight,minAltitude:4.5,maxAltitude:11.5,orbitMin:15,orbitMax:24,retargetSeconds:2.8},
  fireballs:{...PYROCLAST.fireballs,blastRadius:3.8,lead:.28,dropGravity:28,recover:.55},
  tornadoes:{...PYROCLAST.tornadoes,recover:.4},
  meteors:{...PYROCLAST.meteors,recover:.65},
  overheat:{...PYROCLAST.overheat,seconds:3.5}
});

const _crater=new THREE.Vector3();

// Opening shot: the camera drops in front of Pyroclast and pushes in on him as he descends. Enter skips it; the descent itself is scripted and unaffected.
export class Mission3Intro {
  constructor({getTarget,getHero}){Object.assign(this,{getTarget,getHero});this.active=false;this.time=0;this.eye=new THREE.Vector3();this.look=new THREE.Vector3();}
  start(){this.active=true;this.time=0;this.showHint();this.markCinematic(true);}
  stop(){this.active=false;this.hideHint();this.markCinematic(false);}
  // The player's reticle and aim marker stay hidden for the whole opening shot (battle.css: body.mission3-intro).
  markCinematic(on){if(typeof document!=='undefined')document.body?.classList?.toggle('mission3-intro',on);}
  skip(){if(!this.active)return false;this.stop();return true;}
  // Browser-only; tests run without a DOM.
  showHint(){
    if(typeof document==='undefined'||typeof document.createElement!=='function'||typeof window==='undefined'||typeof window.addEventListener!=='function'||this.hint)return;
    const host=document.getElementById?.('viewport')||document.body;
    this.hint=document.createElement('div');this.hint.className='skip-hint skip-hint-float';this.hint.innerHTML='Press <kbd>Enter</kbd> to skip';host.append(this.hint);
    this.onKey=e=>{if(e.code!=='Enter'&&e.code!=='NumpadEnter')return;e.preventDefault();e.stopImmediatePropagation();this.skip();};
    window.addEventListener('keydown',this.onKey,true);
  }
  hideHint(){if(this.hint){this.hint.remove();this.hint=null;}if(this.onKey){window.removeEventListener('keydown',this.onKey,true);this.onKey=null;}}
  update(dt){if(this.active)this.time+=dt;if(this.active&&this.time>=MISSION3.descendSeconds)this.stop();}
  // Camera pose for time t (also used by tests): wide and high above him, orbiting in and down to a close shot of his face.
  pose(t){
    const root=this.getTarget(),k=Math.min(1,Math.max(0,t/MISSION3.descendSeconds)),e=k*k*(3-2*k);
    const target=root.position.clone().add(new THREE.Vector3(0,3.2,0)),yaw=root.rotation?.y??0;
    const toHero=this.getHero?.();let face=new THREE.Vector3(Math.sin(yaw),0,Math.cos(yaw));
    if(toHero){const d=toHero.clone().sub(root.position);d.y=0;if(d.lengthSq()>1)face=d.normalize();}
    const angle=THREE.MathUtils.lerp(.75,-.12,e),dist=THREE.MathUtils.lerp(34,8.5,e),lift=THREE.MathUtils.lerp(9,.6,e);
    const dir=face.clone().applyAxisAngle(new THREE.Vector3(0,1,0),angle);
    const eye=target.clone().addScaledVector(dir,dist);eye.y+=lift;
    return {eye,look:target.clone().add(new THREE.Vector3(0,THREE.MathUtils.lerp(0,.5,e),0))};
  }
  frame(camera){const {eye,look}=this.pose(this.time);camera.position.copy(eye);camera.lookAt(look);}
}

export class Mission3Battle {
  constructor(scene, damage, options) {
    loadLavaMonster(); // Prepare the shared mesh before the first eruption.
    Object.assign(this, {scene, damage, options, onEvent:options.onEvent||(()=>{})});
    this.dialogue=options.dialogue||new MissionDialogue({host:options.viewer});
    this.bounds=mission1MovementBounds(6);
    this.center=new THREE.Vector3((this.bounds.minX+this.bounds.maxX)/2,0,(this.bounds.minZ+this.bounds.maxZ)/2);
    this.groundY=options.groundHeight?.(this.center.x,this.center.z)??.08;
    this.members=[];
    this.flightDrones=[];
    this.lavaSpawns=[];
    this.spawnSequence=0;
    this.music=new MissionMusic(MISSION3.music,{volume:.5});
    this.volcanoMusic=MISSION3.volcanoMusic?new MissionMusic(MISSION3.volcanoMusic,{volume:.55}):null;
    this.pyro=new Pyroclast(scene,damage,{
      texturedModel:options.pyroclastTexturedModel,
      getTargets:options.getTargets,
      trace:options.bruiser?.trace,
      visible:options.visible,
      rainLanding:options.pyroclastGround,
      groundHeight:options.groundHeight,
      getBuildingBoxes:options.skitterBuildingBoxes||options.titanBuildingBoxes,
      heroPowerScale:MISSION3.heroPowerScale,
      onImpact:options.onPyroclastImpact,
      onMeteorLand:(point,finale)=>this.onMeteorLand(point,finale),
      onDeath:(point,spec)=>{options.onPyroclastDeath?.(point,spec);this.complete();},
      onEvent:message=>this.onEvent(message)
    },{...PYROCLAST,...MISSION3_PYROCLAST,bounds:this.bounds,spawn:{x:this.center.x,y:MISSION3.spawnHeight,z:this.center.z},duel:DUEL});   // the duel kit: Heat, burnout, Flare Dash
    this.heatHud=new PyroclastHeatHud();
    this.fire=new CityFire(scene,options.buildings||[]);
    this.rubble=new RubbleField(scene,options.mission3Rubble||[]);
    this.volcano=new Volcano(scene,{
      position:this.center,bounds:this.bounds,groundY:this.groundY,height:MISSION3.volcanoHeight,
      maxBalls:MISSION3.volcanoBalls,ballInterval:MISSION3.volcanoBallInterval,
      riseSeconds:MISSION3.volcanoRiseSeconds,rumbleSeconds:MISSION3.volcanoRumbleSeconds,
      sinkSeconds:MISSION3.volcanoSinkSeconds,eruptAtRaise:MISSION3.volcanoEruptAtRaise,
      getPlayerPosition:()=>this.heroPosition(),
      onImpact:point=>this.onLavaImpact(point),
      onEruptionEnd:()=>this.endVolcano(),
      onRumble:options.onVolcanoRumble,onBoom:options.onVolcanoBoom
    });
    this.volcanoSolid=options.physics?new VolcanoSolid(options.physics,this.volcano):null;
    this.intro=new Mission3Intro({getTarget:()=>this.pyro.root,getHero:()=>this.heroPosition()});
    this.reset();
  }

  get bolts(){return [];}
  get started(){return this.phase!=='waiting';}

  reset() {
    this.music?.stop();
    this.volcanoMusic?.stop();
    this.phase='waiting';
    this.result=null;
    this.reportIn=0;
    this.timer=0;
    this.volcanoTriggered=false;
    this.eruptionAnnounced=false;
    this.volcanoInterrupted=false;
    this.pyro.volcanoPose=false;
    this.shatterApplied=false;
    this.phase3=false;
    this.eruptionKills=0;
    this.eruptionShotClock=0;
    this.phase3SpawnCredits=0;
    this.pyro?.reset();
    this.intro?.stop();
    this.heatHud?.hide();
    this.volcano?.reset();this.volcanoSolid?.update();
    for(const spawn of this.lavaSpawns)spawn.destroy();
    this.lavaSpawns.length=0;
    this.fire?.reset();this.fire?.setEnabled(false);
    this.dialogue?.clear();this.burnoutLineShown=false;
    this.banner?.remove();
    this.banner=null;
    // Pyroclast is the boss of this mission; the Siege Walker stays out of it.
    const walker=this.options.walker;
    if(walker){walker.dead=true;walker.root.visible=false;if(walker.combatUnit){walker.combatUnit.alive=false;walker.combatUnit.shapes=[];}}
  }

  pause(seconds){if(this.pyro)this.pyro.state={name:'pause',t:0,duration:seconds};}

  start(id,hero) {
    this.hero=hero||null;
    if(this.phase!=='waiting')return false;
    this.fire.setEnabled(true);
    this.music.play();
    // He drops out of the sky straight over the middle of the stage (update() scripts the descent), then the fight begins.
    this.pyro.spawn({x:this.center.x,y:this.groundY+MISSION3.spawnHeight,z:this.center.z});
    this.pause(1e9);
    this.phase='descend';
    this.timer=0;
    this.intro.start();
    this.onEvent('The city is burning. Something is descending from the sky.');
    return true;
  }

  update(dt, time) {
    this.time=time;this.intro?.update(dt);
    if(this.phase==='waiting'){this.stepDialogue(dt);return;}
    this.fire.update(dt,time);
    if(this.phase==='battle')this.burnHeroesInFlames();
    this.rubble.update(dt,time);
    // The duel kit only runs in the open fight; the descent, the volcano and the zip are scripted.
    this.pyro.duelActive=this.phase==='battle';
    this.pyro.update(dt,time);
    if(this.phase==='battle')this.heatHud.update(this.pyro.duel);else this.heatHud.hide();
    const hero=this.heroPosition();
    if(this.phase==='descend'){
      this.timer+=dt;
      const k=Math.min(1,this.timer/MISSION3.descendSeconds),ease=1-Math.pow(1-k,2.2),top=this.groundY+MISSION3.spawnHeight,low=this.groundY+MISSION3.descendHoverHeight,root=this.pyro.root;
      root.position.set(this.center.x,top+(low-top)*ease,this.center.z);
      this.pyro.velocity.set(0,-(top-low)*2.2*Math.pow(1-k,1.2)/MISSION3.descendSeconds,0);
      this.pyro.goal.copy(root.position);
      this.pyro.sync();
      if(this.timer>=MISSION3.descendSeconds){
        this.pyro.velocity.set(0,0,0);
        this.line(MissionDialogue.line('m3.descend'));
        this.pause(MISSION3.hoverSeconds);
        this.phase='battle';
      }
    }else if(this.phase==='battle'){
      if(this.volcanoInterrupted&&!this.shatterApplied){this.shatterApplied=true;this.pyro.duel?.startBurnout();this.pyro.beginBurnout();this.announceBurnout();this.onEvent('Volcanic core shattered — Pyroclast crashes into Burnout!');}
      const unit=this.pyro.combatUnit;
      if(!this.volcanoTriggered&&unit?.alive&&!this.pyro.ragdoll&&!this.pyro.duel?.burnedOut&&unit.health<=unit.maxHealth*MISSION3.halfHealth)this.beginVolcano();
    }else if(this.phase==='zip'){
      // He flies there with the Flare Dash look and his dash speed (the same burst profile: fast in the middle, soft at both ends).
      this.timer+=dt;
      const u=Math.min(1,this.timer/this.zipDuration),f=u*u*(3-2*u);
      this.pyro.root.position.lerpVectors(this.zipFrom,this.zipTarget,f);
      this.pyro.velocity.set(0,0,0);
      this.pyro.stepScriptedDash();
      this.pyro.sync();
      if(this.timer>=this.zipDuration){
        this.pyro.endScriptedDash();
        this.pyro.root.position.copy(this.zipTarget);
        this.line(MissionDialogue.line('m3.rumble'));
        this.onEvent('The ground buckles and splits under the city centre.');
        if(this.volcanoMusic){this.music?.stop(1.5);this.volcanoMusic.play();}
        this.volcano.rise(MISSION3.volcanoRiseSeconds);
        this.volcano.startEruption(MISSION3.eruptionSeconds);
        this.phase='eruption';
      }
    }else if(this.phase==='eruption'){
      if(!this.eruptionAnnounced&&this.volcano.erupting){
        this.eruptionAnnounced=true;
        this.eruptionShotClock=MISSION3.eruptionShotInterval;
        this.onEvent('Destroy 4 Lava Spawns to shatter the eruption!');
      }
      if(this.volcano.erupting&&this.pyro.combatUnit?.alive&&!this.pyro.ragdoll){
        this.eruptionShotClock-=dt;
        if(this.eruptionShotClock<=0){this.eruptionShotClock=MISSION3.eruptionShotInterval;this.pyro.launchFireball();}
      }
      // He rides the growing mountain: the crater climbs to meet him while the lava fountain builds underneath.
      const crater=this.volcano.craterWorld(_crater);
      const k=1-Math.exp(-3*dt);
      const targetY=Math.max(this.zipTarget.y,crater.y+MISSION3.hoverAboveCrater+Math.sin(time*2)*.6);
      this.pyro.root.position.x+=(crater.x-this.pyro.root.position.x)*k;
      this.pyro.root.position.z+=(crater.z-this.pyro.root.position.z)*k;
      this.pyro.root.position.y+=(targetY-this.pyro.root.position.y)*k;
      this.pyro.velocity.set(0,0,0);
      this.pyro.sync();
    }else if(this.phase==='resume'){
      this.timer+=dt;
      if(this.timer>=MISSION3.resumeSeconds){this.phase='battle';this.pyro.setEnraged(true);if(this.volcanoInterrupted&&!this.shatterApplied){this.shatterApplied=true;this.pyro.duel?.startBurnout();this.pyro.beginBurnout();this.announceBurnout();this.onEvent('Volcanic core shattered — Pyroclast crashes into Burnout!');}}
    }
    this.volcano.update(dt,time);
    this.volcanoSolid?.update();this.volcanoEffects();
    for(const spawn of this.lavaSpawns)spawn.update(dt,time,hero);
    this.stepDialogue(dt);
    if(this.reportIn>0&&(this.reportIn-=dt)<=0)this.options.onMissionReport?.();
  }

  beginVolcano() {
    this.volcanoTriggered=true;
    this.pyro.volcanoPose=true;
    this.phase='zip';
    this.timer=0;
    this.pause(1e9);
    this.zipTarget=new THREE.Vector3(this.center.x,this.groundY+MISSION3.volcanoHeight+MISSION3.hoverAboveCrater+4,this.center.z);
    this.zipFrom=this.pyro.root.position.clone();
    const flat=this.zipTarget.clone().sub(this.zipFrom).setY(0);if(flat.lengthSq()<1e-4)flat.set(0,0,1);flat.normalize();
    this.zipDuration=Math.max(.35,this.zipFrom.distanceTo(this.zipTarget)/this.pyro.dashSpeed());
    this.pyro.beginScriptedDash(flat);
    this.onEvent('Pyroclast is rising above the city centre!');
  }

  endVolcano({interrupted=false}={}) {
    if(this.result)return;
    this.pyro.volcanoPose=false;
    if(this.volcanoMusic){this.volcanoMusic.stop(2);this.music?.play();}
    this.phase3=true;
    this.volcanoInterrupted=this.volcanoInterrupted||!!interrupted;
    this.pyro.setEnraged(true);
    this.pause(MISSION3.resumeSeconds);
    this.phase='resume';
    this.timer=0;
    this.line(MissionDialogue.line('m3.phase3'));
    this.onEvent(this.volcanoInterrupted?'The volcano shatters! Pyroclast enters Inferno Phase!':'The volcano sinks. Pyroclast enters Inferno Phase!');
  }

  // The city's standing fires hurt a hero who touches them (once per interval, whatever number of flames overlap).
  burnHeroesInFlames(){
    const F=MISSION3.cityFire;
    for(const u of this.pyro.targets()){
      if(!u.alive||!u.shapes?.length)continue;
      const p=this.pyro.heroPosition(u);
      if(this.fire.flameAt(p,F.reach))this.pyro.hurtHeroes(p,.5,F.power,{knock:F.knock,lift:F.lift,key:'cityfire',interval:F.interval});
    }
  }
  // The volcano's heat hurts whoever is on it or close to it; while the mountain is still heaving up it also throws a hero standing on the spot upward.
  volcanoEffects(){
    const V=this.volcano,K=MISSION3.volcanoHeat;
    if(!V||V.stage==='idle'||V.raise<.04)return;
    const reach=V.baseRadius+K.margin;
    for(const u of this.pyro.targets()){
      if(!u.alive||!u.shapes?.length)continue;
      const p=this.pyro.heroPosition(u),d=Math.hypot(p.x-V.center.x,p.z-V.center.z);
      if(d>reach)continue;
      this.pyro.hurtHeroes(p,.5,K.power,{knock:0,lift:0,key:'volcano-heat',interval:K.interval});
      if(V.stage==='rising'&&d<V.baseRadius*.8){
        const surface=V.groundY+V.height*V.raise;
        if(p.y<surface-1.2)(u.entity?.motion?.body||u.entity?.motion)?.applyKnockback?.({x:0,y:K.riseLift,z:0},{duration:.4,drag:.5});
      }
    }
  }
  announceBurnout(){if(this.burnoutLineShown)return;this.burnoutLineShown=true;this.line(MissionDialogue.line('m3.burnout'));}
  onMeteorLand(point,finale) {
    if(!this.phase3||this.result)return;
    if(finale){this.phase3SpawnCredits=2;}
    if(this.phase3SpawnCredits<=0)return;
    const alive=this.lavaSpawns.filter(spawn=>!spawn.dead).length;
    if(alive>=MISSION3.phase3MaxLavaSpawns)return;
    if(finale||Math.random()<.2){
      this.phase3SpawnCredits--;
      this.onLavaImpact(point);
    }
  }
  rewardSpawnKill() {
    const hero=this.playerUnit()?.entity||this.hero;
    if(!hero)return;
    if(hero.energy&&typeof hero.energy.amount==='number')hero.energy.amount=Math.min(100,hero.energy.amount+MISSION3.spawnKillResource);
    else if(typeof hero.fuel==='number')hero.fuel=Math.min(100,hero.fuel+MISSION3.spawnKillResource);
    else if(typeof hero.energy==='number')hero.energy=Math.min(100,hero.energy+MISSION3.spawnKillResource);
  }

  onLavaImpact(point) {
    const y=this.options.groundHeight?.(point.x,point.z)??.08;
    const alive=this.lavaSpawns.filter(spawn=>!spawn.dead);
    // At the cap a new lava ball leaves no spawn; living spawns are never culled (the oldest used to vanish without being killed).
    if(alive.length>=MISSION3.maxLavaSpawns)return;
    const spawn=new LavaSpawn(this.scene,this.damage,{
      id:'mission3-lava-spawn-'+(++this.spawnSequence),
      position:{x:point.x,y,z:point.z},
      getTargets:this.options.getTargets,
      groundHeight:this.options.groundHeight,
      hurtHeroes:(at,radius,power)=>this.hurtHeroes(at,radius,power)
    });
    this.lavaSpawns.push(spawn);
  }

  hurtHeroes(point,radius,power) {
    for(const unit of this.options.getTargets?.()||[]) {
      const center=unit.shapes?.[0]?.center;
      if(!center||!unit.alive)continue;
      const dx=center.x-point.x,dy=center.y-point.y,dz=center.z-point.z;
      if(dx*dx+dy*dy+dz*dz>(radius+.6)*(radius+.6))continue;
      unit.entity?.receiveEyeHit?.(point,power);
    }
  }

  complete() {
    if(this.result)return;
    this.result='victory';
    this.phase='complete';
    this.music?.stop(4);
    this.volcanoMusic?.stop(4);
    for(const spawn of this.lavaSpawns){
      if(spawn.dead)continue;
      const point=spawn.root.position.clone();
      spawn.destroy();
      this.options.onLavaSpawnDeath?.(point);
    }
    this.lavaSpawns.length=0;
    this.onEvent('Mission complete — Pyroclast is defeated.');
    this.showBanner('MISSION COMPLETE','Pyroclast is defeated.');
    this.dialogue.play([MissionDialogue.line('m3.defeat.1'),MissionDialogue.line('m3.defeat.2',{delay:3.5}),MissionDialogue.line('m3.defeat.3',{delay:3})]);
    this.options.onMissionComplete?.();
    this.reportIn=MISSION3.reportDelay;
  }

  disable(unit) {
    if(this.pyro.combatUnit===unit){this.pyro.destroy();return true;}
    const index=this.lavaSpawns.findIndex(spawn=>spawn.combatUnit===unit);
    if(index>=0){
      {const at=this.lavaSpawns[index].root.position.clone();this.lavaSpawns[index].destroy();this.options.onLavaSpawnDeath?.(at);}this.lavaSpawns.splice(index,1);
      this.rewardSpawnKill();
      if(this.phase==='eruption'&&this.volcano.erupting){
        this.eruptionKills++;
        if(this.eruptionKills>=MISSION3.volcanoBreakKills){
          this.volcanoInterrupted=true;
          this.volcano.interrupt();
        }else{
          this.onEvent(`Volcanic anchor shattered (${this.eruptionKills}/${MISSION3.volcanoBreakKills})!`);
        }
      }
      return true;
    }
    return false;
  }

  syncWrecks(){}
  waveAlerts(){return [];}
  getTarget(){return this.pyro.combatUnit?.alive?this.pyro:null;}
  bossHud(){return this.pyro.combatUnit?this.pyro:null;}
  playerUnit(){return Mission1Battle.prototype.playerUnit.call(this);}
  heroPosition(){return Mission1Battle.prototype.heroPosition.call(this);}
  container(){return this.options.viewer||(typeof document!=='undefined'?document.getElementById('viewport'):null);}
  showBanner(title,subtitle){return Mission1Battle.prototype.showBanner.call(this,title,subtitle);}
  stepDialogue(dt){return Mission1Battle.prototype.stepDialogue.call(this,dt);}
  showDialogue(text,speaker='PYROCLAST'){this.dialogue?.show(typeof text==='string'?{speaker,text,seconds:MISSION3.dialogueSeconds}:{seconds:MISSION3.dialogueSeconds,...text});}

  // Pyroclast's lines use the mission dialogue box with his own portrait and name.
  line(line,speaker='PYROCLAST') {
    const item=typeof line==='string'?{speaker,text:line,seconds:MISSION3.dialogueSeconds}:{seconds:MISSION3.dialogueSeconds,...line};
    (this.lines ||= []).push(item.text);
    this.showDialogue(item);
  }

  diagnostics() {
    return {mission:{phase:this.phase,result:this.result,volcanoTriggered:this.volcanoTriggered,lavaSpawns:this.lavaSpawns.length,
      pyroclast:this.pyro.combatUnit?{health:Math.round(this.pyro.combatUnit.health),max:this.pyro.combatUnit.maxHealth,alive:this.pyro.combatUnit.alive}:null,
      volcanoRaise:+(this.volcano.raise||0).toFixed(2),volcanoStage:this.volcano.stage}};
  }
}
