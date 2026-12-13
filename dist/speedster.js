import {ThunderPunch,THUNDER_PUNCH} from './thunder-punch.js?v=blast1';
import {HoldSound} from './hold-sound.js?v=r260x';
import {ThunderPunchFX} from './thunder-punch-fx.js?v=r207x';
import {VoltOvercharge} from './volt-overcharge.js?v=520';
const SKY_STRIKE_SELF_STUN=1.5;
import {VoltBomb,VOLT_BOMB} from './volt-bomb.js?v=r280x';
import {ChargedOrb,CHARGED_ORB} from './charged-orb.js?v=r229x';
import {debugShootWhileMoving} from './loadout-store.js?v=r281x';
import {controls,controls as abilityControls} from './controls.js?v=r260x';
import {LightningBoltFX} from './lightning-bolt-fx.js?v=r236x';
import {boltRangeFactor} from './volt-bolt-range.js?v=r281x';
// Volt's basic attack is a stream of single lightning bolts (about 9 a second), not a held beam. Each bolt is one instant hit worth
// `damageSeconds` of the old beam (about 90% of its damage per second) and costs the same charge, so it never roots Volt.
export const BOLT={interval:.11,damageSeconds:.1,pose:.16,moveScale:.45};   // moveScale: run speed multiplier while holding fire (not applied to dashes)
import {VOLT_CRITICAL_MASS_ENABLED,VOLT_OVERLOAD_ENABLED,VOLT_RESCUE_DASH_ENABLED} from './hero-ability-config.js?v=434';
import {pitchHeroBoom,heroViewDirection,LookFilter} from './hero-camera.js?v=524';
import {stepAttackMovement} from './runner-attack-stop.js?v=beam-slide-370';
import {HERO_CAMERA} from './hero-camera-config.js?v=shoulder-camera-480';
import {RunnerStorm,VOLT_STORM} from './runner-storm.js?v=r218x';
import {RunnerStormFX} from './runner-storm-fx.js?v=r218x';
import {CriticalMass,CRITICAL_MASS} from './critical-mass.js?v=mass-charge-369';
import {CriticalMassFX} from './critical-mass-fx.js?v=mass-charge-369';
import {HeroHurt} from './hero-hurt.js?v=hero-hurt-118';
import {HeroRagdoll} from './hero-ragdoll.js?v=r206x';
import {RunnerWelder,WELDING_BEAM,weldAimPoint} from './runner-welder.js?v=r207x';
import {inputMode} from './input-mode.js?v=device-controls-59';
import * as THREE from './vendor/three.module.js';
import {VOLT_STUN} from './hero-powers.js?v=428';
import {RunnerEnergy,RUNNER_ENERGY} from './runner-energy.js?v=bst1';
import {VoltMomentum} from './runner-momentum.js?v=r206x';
import {RunnerHeading} from './runner-heading.js?v=runner-camera-27';
import {RunnerMotion,terrainHeight} from './runner-motion.js?v=r210x';
import {RunnerAnimator} from './runner-animation.js?v=runner-ai-7';
import {RunnerLookPose} from './runner-look-pose.js?v=torso-look-75';
import {RunnerAI} from './runner-ai.js?v=r210x';
import {RunnerElectric} from './runner-electric.js?v=r281x';
import {RunnerBeam,RUNNER_BEAM,beamLook} from './runner-beam.js?v=r281x';
import {RunnerCharge} from './runner-charge.js?v=instant-lightning-63';
import {RunnerDash,DASH} from './runner-dash.js?v=r210x';
import {TouchStick} from './touch-stick.js?v=twin-stick-22';
import {selectRunnerAim} from './runner-aim.js?v=r281x';
import {RunnerFeedback} from './runner-feedback.js?v=r260x';
import {HumanoidCharacter} from './humanoid-character.js?v=kage-armor-323';
import {juice} from './juice.js?v=r260x';
import {scorch} from './scorch-marks.js?v=r238x';
import {sfx} from './sfx.js?v=r260x';
export const WALL_ZOOM_OUT=.2;
// Lightning beam damage is +30% over the tuned base.
export const VOLT_BEAM_DAMAGE_BONUS=1.3;
export class Speedster {
 constructor({scene,camera,controls,canvas,model,spec,characterModel=null,getSections,traceAim,onElectric,onThunderHit,thunderBlastTargets,onThunderImpact,dashChargeMultiplier=()=>0,getStormTarget=()=>null,getStormSections=null,onStormHit=()=>0,onStormStrikeBuildings=()=>{},onCriticalMass=()=>[],onStun=()=>false,onWeldHit=()=>({}),onDashHit=()=>({}),robotPreparing=()=>false,isPaused,onEnter,onExit,getRobot,getAimTargets=()=>[],getMissileTarget=()=>null,getBuildings=()=>[],getUnits=()=>[],getThreats=()=>[],traceThreat=()=>null,onMoveUnit=()=>{},onPhaseUnit=()=>{},onEvent=()=>{}}){
  Object.assign(this,{getStormTarget,thunderBlastTargets,dashChargeMultiplier,onCriticalMass,onStun,onWeldHit,robotPreparing,scene,camera,controls,canvas,spec,getSections,traceAim,onElectric,isPaused,onEnter,onExit,getRobot,getAimTargets,getMissileTarget,getBuildings});this.root=new THREE.Group();scene.add(this.root);this.nodes={};model.scene.updateMatrixWorld(true);
  for(const p of spec.parts){const src=model.scene.getObjectByName(p.name);if(!src?.isMesh)throw Error('Missing runner mesh '+p.name);const pivot=new THREE.Vector3(...p.pivot),geometry=src.geometry.clone().applyMatrix4(src.matrixWorld);geometry.translate(-pivot.x,-pivot.y,-pivot.z);const material=src.material.clone();if(['sigil','eyes'].includes(p.name)){material.emissive=new THREE.Color('#5ceaff');material.emissiveIntensity=3;}const mesh=new THREE.Mesh(geometry,material);mesh.castShadow=true;mesh.receiveShadow=true;if(characterModel&&(characterModel.scene.userData.character?.preserveMaterials||!['eyes','sigil'].includes(p.name)))mesh.visible=false;const node=new THREE.Group();node.add(mesh);const parent=p.parent?this.nodes[p.parent]:this.root,parentPivot=p.parent?new THREE.Vector3(...spec.parts.find(q=>q.name===p.parent).pivot):new THREE.Vector3();node.position.copy(pivot).sub(parentPivot);parent.add(node);this.nodes[p.name]=node;}
  this.character=characterModel?new HumanoidCharacter(characterModel,{variant:'volt',height:spec.height}):null;if(this.character)this.root.add(this.character.root);
  this.hurt=new HeroHurt(this.character,this.root);this.ragdoll=new HeroRagdoll(this.character,this.root);this.preferences={sensitivity:1,aimAssist:true,sound:true};try{const saved=JSON.parse(localStorage.getItem('crossfire-runner-controls')||'null');if(saved){if(Number.isFinite(saved.sensitivity))this.preferences.sensitivity=THREE.MathUtils.clamp(saved.sensitivity,.5,2);for(const key of ['aimAssist','sound'])if(typeof saved[key]==='boolean')this.preferences[key]=saved[key];}}catch{}this.settingsOpen=false;this.touchAim=matchMedia('(pointer:coarse)').matches;this.assistedAim=null;this.feedback=new RunnerFeedback(scene);
  this.punchChargeSound=new HoldSound('./audio/thunder-punch-charge.mp3?v=1',{volume:.7});this.heading=new RunnerHeading();abilityControls.reload=()=>{if(this.active&&this.usesAmmoBar()&&!this.isPaused())this.reloadPending=true;};this.momentum=new VoltMomentum();this.speedFx=null;this.bomb=new VoltBomb(scene,{ground:(x,z)=>terrainHeight(x,z),collide:(a,b)=>this.traceAim?.(a,b,{sectionsOnly:true})});this.boltFX=new LightningBoltFX(scene);this.boltClock=this.boltPose=0;this.orbShot=new ChargedOrb(scene,{collide:(a,b)=>this.traceAim?.(a,b,{allied:true})});this.orbShot.onImpact=(p,power)=>this.orbBlast(p,power);this.orbHold=null;this.bomb.onExplode=(c,r)=>this.bombBlast(c,r);this.bombPending=false;this.animator=new RunnerAnimator(this.root,this.nodes);this.lookPose=new RunnerLookPose();this.ai=new RunnerAI();this.motion=new RunnerMotion();this.baseRunSpeed=this.motion.runSpeed;this.fx=new RunnerElectric(scene);this.overcharge=new VoltOvercharge(scene,this.fx);this.welder=new RunnerWelder(scene);this.charge=new RunnerCharge();this.playerBeam=new RunnerBeam();this.energy=new RunnerEnergy();this.thunder=new ThunderPunch(scene);this.thunderFX=new ThunderPunchFX(scene);this.onThunderHit=onThunderHit;this.onThunderImpact=onThunderImpact;this.energyReadySeconds=0;this.dash=new RunnerDash({getUnits,getSections,getThreats,traceThreat,onMoveUnit,onPhaseUnit,onEvent,onEnemyHit:(hit,power)=>{const result=onDashHit(hit,power)||{};this.damage+=result.damage||0;this.lastHit='robot';return result;},onRescue:event=>this.feedback.rescue(event,{visible:this.active,sound:this.preferences.sound})});this.stormFX=new RunnerStormFX(scene,camera);this.storm=new RunnerStorm({getUnits,getSections:getStormSections||getSections,onStrikeBuildings:onStormStrikeBuildings,onHit:(hit,power,kind)=>{const damage=onStormHit(hit,power,kind)||0;this.damage+=damage;return damage;},onEvent:(e,point)=>{if(e==='blocked')this.feedback.message('ORB LAUNCH BLOCKED · CHARGE REFUNDED');else if(e==='strike'){sfx.play('voltStrikeBolt',{at:this.root.position,volume:1,priority:true});juice.trauma(.6,{at:point||this.root.position,range:70,camera:this.camera});if(point)scorch.crater(point);if(point&&this.camera?.position)juice.flash(.55*Math.max(0,1-this.camera.position.distanceTo(point)/90));this.stormFX.sky.sound(this.preferences.sound?this.feedback.audio:null);}
  // The supplied ball-lightning clip starts at the orb's release point; the other storm events keep the short electrical cue.
  else if(e==='launch'){sfx.play('voltOrb',{at:point,volume:1,priority:true});}
  else this.feedback.electricalCue(this.preferences.sound,1600,700,.03);},groundHeight:terrainHeight});this.massFX=new CriticalMassFX(scene);this.critical=new CriticalMass({onBurst:p=>this.releaseMass(p),onOverload:()=>this.overloadMass()});this.dashPending=false;this.charging=false;this.active=false;this.keys=new Set();this.stick={x:0,y:0};this.boost=false;this.heldFire=false;this.mouseFire=false;this.jumpPending=false;this.pulse=0;this.yaw=Math.PI;this.pitch=HERO_CAMERA.defaultPitch;this.wallYaw=0;this.cameraUp=new THREE.Vector3(0,1,0);this.bodyUp=new THREE.Vector3(0,1,0);this.bodyForward=new THREE.Vector3(0,0,-1);this.cameraDirection=new THREE.Vector3();this.hud=document.getElementById('runner-hud');this.viewer=document.querySelector('.viewer');this.damageClock=0;this.damage=0;this.ticks=0;this.eyeHits=0;this.eyeHitSeconds=0;this.viewer.classList.remove('runner-eye-hit');this.lastHit=null;this.time=0;this.reset();this.bindInput();
 }
 reset(){this.surge=null;this.mag=null;this.reloadPending=false;this.reloadHand=null;this.boltFX?.clear();this.bomb?.reset();this.orbShot?.reset();this.orbHold=null;if(this.active)this.exit();this.ragdoll.cancel();this.hurt.reset();this.thunder.reset();this.thunderFX?.reset();this.storm.reset();this.stormFX.clear();this.critical.reset();this.massFX.clear();this.charge.reset();this.overcharge?.reset();this.playerBeam.reset();this.welder.reset();this.weldSoundAt=0;this.stunCooldown=0;this.stunFlash=0;this.stunPending=false;this.stunShots=0;this.stunTarget=null;this.energy.reset();this.energyReadySeconds=0;this.dash.reset();this.feedback.reset();this.motion.reset();this.animator.reset();this.lookPose.reset();this.character?.reset();this.ai.reset();this.yaw=this.motion.yaw;this.pitch=HERO_CAMERA.defaultPitch;this.wallYaw=0;this.boost=false;document.getElementById('runner-boost')?.classList.remove('active');document.getElementById('runner-boost')?.setAttribute('aria-pressed','false');this.damageClock=0;this.damage=0;this.ticks=0;this.eyeHits=0;this.eyeHitSeconds=0;this.viewer.classList.remove('runner-eye-hit');this.lastHit=null;this.time=0;this.firing=false;this.fx.clear();this.clearInput();this.bodyUp.set(0,1,0);this.cameraUp.set(0,1,0);this.pose(0);}
 bindInput(){
  for(const [ability,enabled] of Object.entries({mass:VOLT_CRITICAL_MASS_ENABLED,stun:VOLT_OVERLOAD_ENABLED,dash:VOLT_RESCUE_DASH_ENABLED})){
   document.querySelectorAll('[data-volt-ability="'+ability+'"]').forEach(node=>{node.hidden=!enabled;});
  }
  const actionKeys=['w','a','s','d','shift',' ','r','z','v','c','j','arrowup','arrowdown','arrowleft','arrowright'];
  if(VOLT_RESCUE_DASH_ENABLED)actionKeys.push('e');
  if(VOLT_OVERLOAD_ENABLED)actionKeys.push('q');
  document.getElementById('play-runner').onclick=()=>this.enter();document.querySelectorAll('[data-play-runner]').forEach(b=>b.onclick=()=>this.enter());document.getElementById('exit-runner').onclick=()=>this.exit();document.getElementById('runner-fullscreen').onclick=()=>document.getElementById('fullscreen').click();
  window.addEventListener('keydown',e=>{if(!this.active||document.querySelector('dialog[open]'))return;if(this.settingsOpen){if(e.key==='Escape'){e.preventDefault();this.setSettings(false);}return;}if(['INPUT','TEXTAREA','SELECT'].includes(e.target.tagName))return;const k=e.key.toLowerCase();if(VOLT_CRITICAL_MASS_ENABLED&&k==='x'){e.preventDefault();this.critical.cancel();return;}if(k==='escape'){e.preventDefault();if(this.mouseLocked||document.pointerLockElement===this.canvas)document.exitPointerLock();else this.exit();return;}if(k==='tab'&&inputMode.desktop){e.preventDefault();this.setSettings(true);return;}if(inputMode.desktop&&!this.mouseLocked)return;if(this.critical.stunned&&!['w','a','s','d','shift','arrowup','arrowdown','arrowleft','arrowright'].includes(k))return;if(actionKeys.includes(k)){e.preventDefault();if(k==='r'&&!e.__xf&&this.usesAmmoBar()){if(!e.repeat&&!this.isPaused())this.reloadPending=true;return;}   // R reloads a Magazine / Sidearm instead of firing Shock
   this.keys.add(k);if(k==='f'&&!e.repeat&&!this.isPaused())this.pulse=Math.max(this.pulse,RUNNER_BEAM.tapSeconds);if(k===' '&&!e.repeat&&!this.isPaused())this.jumpPending=true;if(VOLT_RESCUE_DASH_ENABLED&&k==='e'&&!e.repeat&&!this.isPaused())this.dashPending=true;if(k==='q'&&!e.repeat&&!this.isPaused())this.stunPending=true;if(k==='z'&&!e.repeat&&!this.isPaused())this.strikePending=true;if(k==='v'&&!e.repeat&&!this.isPaused())this.orbPending=true;if(k==='c'&&!e.repeat&&!this.isPaused())this.bombPending=true;}});
  const release=()=>{this.clearInput();if(document.pointerLockElement===this.canvas)document.exitPointerLock();};
  window.addEventListener('keyup',e=>{const k=e.key.toLowerCase();this.keys.delete(k);if(VOLT_RESCUE_DASH_ENABLED&&k==='e')this.releaseDashInput();if(k==='r'&&this.weldPointer==null&&!this.weldButtonHeld)this.welder.cancel();});window.addEventListener('blur',release);document.addEventListener('visibilitychange',()=>{if(document.hidden)release();});
  const look=(dx,dy)=>{if(this.settingsOpen)return;dx*=this.preferences.sensitivity;dy*=this.preferences.sensitivity;const turn=-dx*.005;if(dx||dy)this.heading.manual(turn);this.yaw+=turn;this.pitch=THREE.MathUtils.clamp(this.pitch-dy*.004,-1.0,1.0);};
  const canUse=()=>this.active&&!this.settingsOpen&&!this.isPaused()&&!document.querySelector('dialog[open]');
  this.canvas.addEventListener('contextmenu',e=>{if(this.active)e.preventDefault();});
  // Relative mouse deltas keep turning at screen edges. A resume click captures
  // the cursor without also firing; right-click has no hero-camera action.
  this.canvas.addEventListener('mousedown',e=>{
   if(!canUse()||!inputMode.desktop||this.critical.stunned)return;if(e.button===2){e.preventDefault();if(VOLT_CRITICAL_MASS_ENABLED&&this.mouseLocked){this.feedback.unlock();this.critical.begin();return;}
   // Thunder Punch is on the right mouse button: hold to charge, release to punch.
   if(this.mouseLocked&&!this.isPaused()){this.feedback.unlock();this.thunderMouseHeld=true;this.thunderPending=true;}return;}if(e.button!==0)return;
   e.preventDefault();this.canvas.focus({preventScroll:true});this.touchAim=false;
   if(document.pointerLockElement!==this.canvas){this.requestMouseLock();return;}
   this.feedback.unlock();this.mouseFire=true;this.pulse=Math.max(this.pulse,RUNNER_BEAM.tapSeconds);
  });
  window.addEventListener('mousemove',e=>{
   if(!canUse()||!inputMode.desktop||document.pointerLockElement!==this.canvas)return;
   if(!(this.lookFilter??=new LookFilter()).accept(e.movementX,e.movementY))return;
   look(e.movementX,e.movementY);
  });
  window.addEventListener('mouseup',e=>{if(e.button===0)this.mouseFire=false;if(e.button===2)this.thunderMouseHeld=false;if(VOLT_CRITICAL_MASS_ENABLED&&e.button===2&&this.active){if(canUse())this.critical.release();else this.critical.cancel();}});
  this.canvas.addEventListener('pointerdown',e=>{
   if(!canUse())return;this.touchAim=e.pointerType==='touch';
   if(e.pointerType==='mouse')return;
   if(this.pointer)return;e.preventDefault();this.pointer={id:e.pointerId,x:e.clientX,y:e.clientY,type:e.pointerType,button:e.button};this.canvas.setPointerCapture(e.pointerId);
  });
  this.canvas.addEventListener('pointermove',e=>{
   if(!canUse()||e.pointerType==='mouse'||this.pointer?.id!==e.pointerId)return;
   look(e.clientX-this.pointer.x,e.clientY-this.pointer.y);this.pointer.x=e.clientX;this.pointer.y=e.clientY;
  });
  const endLook=e=>{if(e.type==='pointercancel'){if(this.active)this.clearInput();return;}if(e.pointerType!=='mouse'&&this.pointer?.id===e.pointerId)this.pointer=null;};
  for(const name of ['pointerup','pointercancel'])window.addEventListener(name,endLook);
  this.canvas.addEventListener('lostpointercapture',e=>{if(this.pointer?.id===e.pointerId)this.pointer=null;});
  this.mouseLocked=false;this.lockPending=false;document.addEventListener('pointerlockchange',()=>{const locked=this.active&&document.pointerLockElement===this.canvas;this.lockPending=false;if(this.mouseLocked&&!locked&&!this.liberation?.run.upgradePending)this.clearInput();this.mouseLocked=locked;if(locked&&(!this.active||!inputMode.desktop||this.settingsOpen))document.exitPointerLock();});
  document.addEventListener('pointerlockerror',()=>{this.lockPending=false;});
  inputMode.subscribe(mode=>{this.touchAim=mode==='touch';if(this.active)this.clearInput();if(mode==='touch'&&document.pointerLockElement===this.canvas)document.exitPointerLock();});
  this.moveStick=new TouchStick(document.getElementById('runner-stick'),document.getElementById('runner-thumb'),{enabled:()=>this.active&&!this.settingsOpen&&!inputMode.desktop});this.stick=this.moveStick.value;
  for(const id of ['runner-stick','runner-fire'])document.getElementById(id).addEventListener('pointerdown',e=>{this.touchAim=e.pointerType==='touch';});
  document.getElementById('runner-settings-toggle').onclick=()=>{this.clearInput();this.setSettings(!this.settingsOpen);};document.getElementById('runner-settings-close').onclick=()=>this.setSettings(false);
  const sensitivity=document.getElementById('runner-sensitivity');sensitivity.value=this.preferences.sensitivity;const label=document.getElementById('runner-sensitivity-value');label.value=this.preferences.sensitivity.toFixed(1)+'×';sensitivity.oninput=()=>{this.preferences.sensitivity=Number(sensitivity.value);label.value=this.preferences.sensitivity.toFixed(1)+'×';this.savePreferences();};
  for(const[id,key]of [['runner-assist-setting','aimAssist'],['runner-sound-setting','sound']]){const input=document.getElementById(id);input.checked=this.preferences[key];input.onchange=()=>{this.preferences[key]=input.checked;if(key==='sound'){sfx.enabled=input.checked;if(input.checked){this.feedback.unlock();sfx.unlock();}}this.savePreferences();};}
  window.addEventListener('resize',()=>{this.moveStick.reset();});
  const ability=(id,action)=>{const button=document.getElementById(id),activate=()=>{if(this.active&&!this.settingsOpen&&!this.isPaused()&&!this.critical.stunned&&!button.disabled)action();};button.onpointerdown=e=>{e.preventDefault();activate();};button.onclick=e=>{if(e.detail===0)activate();};};
  this.massPointer=null;
  if(VOLT_CRITICAL_MASS_ENABLED){
   const massButton=document.getElementById('runner-critical');
   massButton.onpointerdown=e=>{if(!canUse()||e.button!==0||!this.critical.begin())return;e.preventDefault();this.feedback.unlock();this.massPointer=e.pointerId;massButton.setPointerCapture(e.pointerId);};
   massButton.onpointerup=e=>{if(e.pointerId!==this.massPointer)return;this.massPointer=null;if(canUse())this.critical.release();else this.critical.cancel();};massButton.onpointercancel=massButton.onlostpointercapture=e=>{if(e.pointerId===this.massPointer){this.massPointer=null;this.critical.cancel();}};
   massButton.onkeydown=e=>{if([' ','Enter'].includes(e.key)){e.preventDefault();e.stopPropagation();if(!e.repeat&&canUse())this.critical.begin();}};massButton.onkeyup=e=>{if([' ','Enter'].includes(e.key)){e.preventDefault();e.stopPropagation();if(canUse())this.critical.release();}};massButton.onblur=()=>this.critical.cancel();
  }
  document.getElementById('pause').addEventListener('click',()=>{this.clearWeldInput();this.critical.cancel();this.massFX.clear();this.updateMassHud();});
  const thunderButton=document.getElementById('runner-thunder');
  if(thunderButton){let id=null;const end=e=>{if(e.pointerId!==id)return;id=null;this.thunderButtonHeld=false;if(thunderButton.hasPointerCapture(e.pointerId))thunderButton.releasePointerCapture(e.pointerId);};
   thunderButton.onpointerdown=e=>{if(!canUse()||this.critical.stunned||thunderButton.disabled||e.button!==0||id!=null)return;e.preventDefault();this.feedback.unlock();id=e.pointerId;this.thunderButtonHeld=true;this.thunderPending=true;thunderButton.setPointerCapture(e.pointerId);};
   thunderButton.onpointerup=thunderButton.onpointercancel=thunderButton.onlostpointercapture=end;window.addEventListener('pointerup',end,true);window.addEventListener('pointercancel',end,true);}

  ability('runner-boost',()=>{this.boost=!this.boost;const button=document.getElementById('runner-boost');button.classList.toggle('active',this.boost);button.setAttribute('aria-pressed',String(this.boost));});
  const weldButton=document.getElementById('runner-welder');
  weldButton.onpointerdown=e=>{if(!canUse()||this.critical.stunned||weldButton.disabled||e.button!==0||this.weldPointer!=null)return;e.preventDefault();this.feedback.unlock();this.weldPointer=e.pointerId;weldButton.setPointerCapture(e.pointerId);};
  const endWeld=e=>{if(e.pointerId!==this.weldPointer)return;this.weldPointer=null;if(weldButton.hasPointerCapture(e.pointerId))weldButton.releasePointerCapture(e.pointerId);if(!this.keys.has('r')&&!this.weldButtonHeld)this.welder.cancel();};
  weldButton.onpointerup=weldButton.onpointercancel=weldButton.onlostpointercapture=endWeld;window.addEventListener('pointerup',endWeld,true);window.addEventListener('pointercancel',endWeld,true);
  weldButton.onkeydown=e=>{if([' ','Enter'].includes(e.key)){e.preventDefault();e.stopPropagation();if(canUse()&&!this.critical.stunned)this.weldButtonHeld=true;}};weldButton.onkeyup=e=>{if([' ','Enter'].includes(e.key)){e.preventDefault();e.stopPropagation();this.weldButtonHeld=false;if(this.weldPointer==null&&!this.keys.has('r'))this.welder.cancel();}};weldButton.onblur=()=>{this.weldButtonHeld=false;if(this.weldPointer==null&&!this.keys.has('r'))this.welder.cancel();};
  if(VOLT_OVERLOAD_ENABLED)ability('runner-stun',()=>{this.stunPending=true;});
  ability('runner-strike',()=>{this.strikePending=true;});
  ability('runner-orb',()=>{this.orbPending=true;});
  ability('runner-jump',()=>{this.jumpPending=true;});
  if(VOLT_RESCUE_DASH_ENABLED){
   const dashButton=document.getElementById('runner-dash'),canDash=()=>this.active&&!this.settingsOpen&&!this.isPaused()&&!document.querySelector('dialog[open]')&&!dashButton.disabled;
   dashButton.onpointerdown=e=>{if(!canDash()||this.dashPointer!=null||e.button!==0)return;e.preventDefault();this.dashPointer=e.pointerId;this.dashPending=true;dashButton.setPointerCapture(e.pointerId);};
   const endDash=e=>{if(this.dashPointer!==e.pointerId)return;this.dashPointer=null;if(dashButton.hasPointerCapture(e.pointerId))dashButton.releasePointerCapture(e.pointerId);this.releaseDashInput();};
   dashButton.onpointerup=dashButton.onpointercancel=dashButton.onlostpointercapture=endDash;window.addEventListener('pointerup',endDash,true);window.addEventListener('pointercancel',endDash,true);
   dashButton.onkeydown=e=>{if([' ','Enter'].includes(e.key)){e.preventDefault();e.stopPropagation();if(!e.repeat&&canDash()){this.dashButtonHeld=true;this.dashPending=true;}}};
   dashButton.onkeyup=e=>{if([' ','Enter'].includes(e.key)){e.preventDefault();e.stopPropagation();this.dashButtonHeld=false;this.releaseDashInput();}};dashButton.onblur=()=>{this.dashButtonHeld=false;this.releaseDashInput();};dashButton.onclick=e=>e.preventDefault();
  }
  const fire=document.getElementById('runner-fire');fire.onpointerdown=e=>{if(!this.active||this.settingsOpen||this.isPaused()||this.firePointer)return;e.preventDefault();fire.setPointerCapture(e.pointerId);this.heldFire=true;this.pulse=RUNNER_BEAM.tapSeconds;this.firePointer={id:e.pointerId,x:e.clientX,y:e.clientY};};fire.onpointermove=e=>{if(!this.firePointer||this.firePointer.id!==e.pointerId)return;look(e.clientX-this.firePointer.x,e.clientY-this.firePointer.y);this.firePointer.x=e.clientX;this.firePointer.y=e.clientY;};fire.onpointerup=fire.onpointercancel=fire.onlostpointercapture=e=>{if(this.firePointer?.id!==e.pointerId)return;this.heldFire=false;this.firePointer=null;};fire.onclick=e=>{if(e.detail===0&&!this.isPaused()){this.pulse=RUNNER_BEAM.tapSeconds;}};
 }
 get dashHeld(){return (VOLT_RESCUE_DASH_ENABLED&&!!this.keys?.has('e'))||this.dashPointer!=null||!!this.dashButtonHeld;}
 releaseDashInput(){if(!this.active||this.dashHeld)return;this.dashPending=false;this.dashRequestRemaining=0;if(this.dash.active&&!this.dash.active.cpu){this.dash.finish(this.motion,{coast:true});this.root.visible=this.enabled!==false;}}
 savePreferences(){try{localStorage.setItem('crossfire-runner-controls',JSON.stringify(this.preferences));}catch{}}
 requestMouseLock(){
  if(!this.active||!inputMode.desktop||this.settingsOpen||this.isPaused()||document.querySelector('dialog[open]')||this.lockPending||document.pointerLockElement===this.canvas)return;
  if(!this.canvas.requestPointerLock)return;
  this.lockPending=true;const failed=()=>{this.lockPending=false;};try{this.canvas.requestPointerLock()?.catch(failed);}catch{failed();}
 }
 setSettings(open){if(open){this.clearInput();if(document.pointerLockElement===this.canvas)document.exitPointerLock();}this.settingsOpen=open;document.getElementById('runner-settings').hidden=!open;document.getElementById('runner-settings-toggle').setAttribute('aria-expanded',String(open));if(!open)this.requestMouseLock();}
 clearInput(){this.thunderButtonHeld=false;this.thunderMouseHeld=false;this.thunderPending=false;this.thunder?.cancel();this.welder?.electrify.clear();this.storm?.cancelCast();this.strikePending=this.orbPending=false;this.critical?.cancel();this.massFX?.clear();const massCaptured=this.massPointer;this.massPointer=null;const massButton=document.getElementById('runner-critical');if(massCaptured!=null&&massButton?.hasPointerCapture(massCaptured))massButton.releasePointerCapture(massCaptured);const captured=this.pointer?.id,dashCaptured=this.dashPointer;this.dashPointer=null;this.dashButtonHeld=false;this.weldButtonHeld=false;const weldCaptured=this.weldPointer;this.weldPointer=null;const weldButton=document.getElementById('runner-welder');if(weldCaptured!=null&&weldButton?.hasPointerCapture(weldCaptured))weldButton.releasePointerCapture(weldCaptured);this.welder?.cancel();this.dashRequestRemaining=0;this.root.visible=this.enabled!==false;this.stunPending=false;this.stunFlash=0;this.dash?.cancel();this.dashPending=false;this.charge?.cancel();this.playerBeam?.cancel();this.charging=false;this.firing=false;this.damageClock=0;this.fx?.clear();this.keys.clear();this.moveStick?.reset();this.stick.x=this.stick.y=0;this.heldFire=this.mouseFire=false;this.jumpPending=false;if(this.motion)this.motion.jumpBuffer=0;this.pointer=this.firePointer=null;if(captured!=null&&this.canvas.hasPointerCapture(captured))this.canvas.releasePointerCapture(captured);const dashButton=document.getElementById('runner-dash');if(dashCaptured!=null&&dashButton?.hasPointerCapture(dashCaptured))dashButton.releasePointerCapture(dashCaptured);this.assistedAim=null;this.pulse=0;this.heading.reset(this.yaw);const thumb=document.getElementById('runner-thumb');if(thumb)thumb.style.transform='';}
 setEnabled(enabled){this.enabled=!!enabled;this.reset();this.root.visible=this.fx.root.visible=this.enabled;}
 enter({pitch=HERO_CAMERA.defaultPitch}={}){if(this.active||this.enabled===false)return;this.feedback.unlock();this.onEnter();this.saved={position:this.camera.position.clone(),target:this.controls.target.clone(),fov:this.camera.fov,near:this.camera.near};this.active=true;this.pitch=pitch;this.ai.suspend();this.firing=false;this.damageClock=0;this.fx.clear();this.motion.velocity.x=this.motion.velocity.z=0;this.motion.speed=0;this.boost=false;document.getElementById('runner-boost').classList.remove('active');document.getElementById('runner-boost').setAttribute('aria-pressed','false');this.clearInput();this.controls.enabled=false;this.hud.hidden=false;this.viewer.classList.add('is-running');this.camera.fov=65;this.camera.near=.08;this.camera.updateProjectionMatrix();this.canvas.focus({preventScroll:true});if(this.motion.mode==='wall')this.yaw=Math.atan2(-this.motion.normal.x,-this.motion.normal.z);this.updateCamera(1,true);this.requestMouseLock();}
 // Light edge blur + streaking speed lines scaled by momentum (DOM overlay on the viewer; hidden otherwise).
 updateSpeedFX(){const v=this.viewer;if(!v)return;if(!this.speedFx){const e=document.createElement('div');e.id='runner-speed-fx';e.setAttribute('aria-hidden','true');e.innerHTML='<i class="sfx-blur"></i><i class="sfx-lines"></i><i class="sfx-lines sfx-b"></i>';v.appendChild(e);this.speedFx=e;}const f=this.active?this.momentum.fx:0;if(f===this._fx)return;this._fx=f;this.speedFx.style.setProperty('--speed',f.toFixed(3));this.speedFx.style.display=f>0?'block':'none';}
 exit(){if(!this.active)return;this.momentum.reset();this.critical.reset();this.massFX.clear();this.hurt.clear();this.active=false;if(document.pointerLockElement===this.canvas)document.exitPointerLock();this.viewer.classList.remove('runner-eye-hit');this.setSettings(false);this.feedback.clear();this.firing=false;this.ai.resume(this.motion.position);this.fx.clear();this.clearInput();this.hud.hidden=true;this.viewer.classList.remove('is-running');this.controls.enabled=true;this.camera.position.copy(this.saved.position);this.controls.target.copy(this.saved.target);this.camera.fov=this.saved.fov;this.camera.near=this.saved.near;this.camera.up.set(0,1,0);this.camera.updateProjectionMatrix();this.controls.update();this.onExit();}
 basis(){const normal=new THREE.Vector3(this.motion.normal.x,this.motion.normal.y,this.motion.normal.z).normalize(),forward=this.motion.mode==='wall'?new THREE.Vector3(0,1,0):new THREE.Vector3(Math.sin(this.yaw),0,Math.cos(this.yaw));forward.addScaledVector(normal,-forward.dot(normal)).normalize();const right=new THREE.Vector3().crossVectors(normal,forward).normalize();return{normal,forward,right};}
 aimDirection(){if(this.active){return heroViewDirection(this.camera,this.cameraFocus(),this.yaw,this.pitch);}const b=this.basis(),yaw=this.motion.mode==='wall'?this.wallYaw:0,c=Math.cos(this.pitch);return b.forward.multiplyScalar(Math.cos(yaw)*c).addScaledVector(b.right,Math.sin(yaw)*c).addScaledVector(b.normal,Math.sin(this.pitch)).normalize();}
 update(dt,time){
  if(this.enabled===false){this.punchChargeSound.hold(false);return;}if(this.isPaused()){this.punchChargeSound.hold(false);this.critical.cancel();this.clearWeldInput();return;}
  if(this.ragdoll.active){this.punchChargeSound.hold(false);this.time=time;this.hurt.step(dt,this.active);this.ragdollStep(dt);return;}this.ragdoll.update(dt);this.gateLoadout();this.time=time;this.hurt.step(dt,this.active);this.critical.step(dt);this.storm.onLand??=(base,radius,top)=>this.strikeSelf(base,radius,top);this.storm.bounds=this.motion.bounds;this.storm.castPose(this.character?this.character.hand('R'):this.massOrigin(),this.aimDirection());this.storm.update(dt);this.bomb.update(dt);if(this.active&&this.critical.stunned){this.eyeHitSeconds=Math.max(0,this.eyeHitSeconds-dt);this.viewer.classList.toggle('runner-eye-hit',this.eyeHitSeconds>0);this.motion.speed=0;this.motion.velocity={x:0,y:0,z:0};this.pose(dt);this.massPose(dt,time);this.root.visible=true;this.massEffects(dt,time);this.updateMassHud();this.stormFX.update(dt,time,this.storm);this.updateStormHud();return;}
  this.stunCooldown=Math.max(0,this.stunCooldown-dt);this.stunFlash=Math.max(0,this.stunFlash-dt);
  this.eyeHitSeconds=Math.max(0,(this.eyeHitSeconds||0)-dt);this.viewer.classList.toggle('runner-eye-hit',this.active&&this.eyeHitSeconds>0);this.time=time;const k=this.keys,dialog=this.settingsOpen||!!document.querySelector('dialog[open]')||(this.active&&inputMode.desktop&&!this.mouseLocked);this.assistedAim=null;this.energyReadySeconds=Math.max(0,this.energyReadySeconds-dt);// RunnerMotion's positive strafe follows the left tangent of the view.
  let input=this.active&&!dialog?{forward:this.stick.y+(k.has('w')||k.has('arrowup')?1:0)-(k.has('s')||k.has('arrowdown')?1:0),strafe:-this.stick.x-(k.has('d')||k.has('arrowright')?1:0)+(k.has('a')||k.has('arrowleft')?1:0),boost:this.boost||k.has('shift'),jump:this.jumpPending}:{};
  this.punchCooldown=Math.max(0,(this.punchCooldown||0)-dt);this.stepChargedOrb(dt,dialog);
  if(this.thunderPending){
   if(this.punchCooldown>0&&this.active&&!dialog)this.feedback.message('THUNDER PUNCH READY IN '+Math.ceil(this.punchCooldown)+' S');
   else if(this.active&&!dialog&&!this.dash.active&&!this.critical.charging&&this.stunFlash<=0&&!this.thunder.active&&!this.thunder.holding){
    if(this.thunder.beginHold(this.energy,this.liberation?.punchOptions?.()))this.thunderFX.charge(this.fistPosition(),0);
    else this.feedback.message('THUNDER PUNCH NEEDS '+THUNDER_PUNCH.cost+' CHARGE');
   }
   this.thunderPending=false;
  }
  // Thunder Punch is held: the tank drains into the fist while the key (or button) stays down; releasing throws it.
  if(this.thunder.holding){
   const punchHeld=this.active&&(this.thunderMouseHeld||this.thunderButtonHeld);
   if(!this.active||dialog||this.dash.active||this.critical.charging||this.critical.stunned||this.stunFlash>0)this.thunder.abortHold();
   else if(!punchHeld){if(this.thunder.releaseHold()){this.punchCooldown=30;this.liberation?.cast('thunder-punch',this.thunder.power.damage);}}
   else this.thunder.stepHold(dt,this.liberation?.punchOptions?.());
  }
  // The charge-up sound plays for exactly as long as the punch is held (release, abort, pause and stun all end it).
  this.punchChargeSound.hold(this.thunder.holding,this.preferences.sound);
  // Boost is dropped for the punch itself, but charging a punch (holding) keeps Volt at full speed.
  if(this.thunder.active)input.boost=false;
  // Sprint boost (Shift) start: the Volt Rush dash sound (the E rescue dash that used it is switched off).
  if(this.active&&input.boost&&!this.boostWas&&Math.hypot(input.forward||0,input.strafe||0)>.15)sfx.play('voltDash',{at:this.root.position,volume:1});this.boostWas=!!input.boost;
  if(this.active&&input.boost&&Math.hypot(input.forward||0,input.strafe||0)>.15)sfx.loop('volt-dash-hum','voltDashLoop',{at:this.root.position,volume:1});   // continuous while the sprint boost / dash is held
  let cpu=null;
  if(!this.active){
   const robot=this.getRobot(),target=robot?.aimPoint(new THREE.Vector3(this.motion.position.x,this.motion.position.y+1.6,this.motion.position.z));
   const n=this.motion.normal,p=this.motion.position,from=new THREE.Vector3(p.x+n.x*1.65,p.y+n.y*1.65,p.z+n.z*1.65),missile=this.getMissileTarget(from);
   const canShootFrom=position=>{if(!target)return false;const from=new THREE.Vector3(position.x,position.y+1.65,position.z),end=from.clone().add(target.clone().sub(from).clampLength(0,RUNNER_BEAM.range)),hit=this.traceAim(from,end,{allied:true});return hit?.unit?.kind==='robot'&&hit.unit.alive;};
   cpu=this.ai.update(dt,{motion:this.motion,robotAlive:!!robot?.combatUnit?.alive,target,buildings:this.getBuildings(),sections:this.getSections(),canShootFrom,urgent:!!missile,canAttack:this.energy.ready||this.charging||this.firing,canShoot:()=>canShootFrom(p)});
   if(missile&&(this.energy.ready||this.charging||this.firing)){const clear=this.traceAim(from,missile.position,{allied:true})?.missile===missile;this.ai.mode='missile-defense';cpu={input:this.motion.mode==='wall'?{forward:1}:this.motion.mode==='air'||clear?{}:{forward:1,boost:true},fire:clear,yaw:this.motion.mode==='wall'?this.motion.yaw:Math.atan2(missile.position.x-p.x,missile.position.z-p.z),target:missile.position};}
   const rescue=VOLT_RESCUE_DASH_ENABLED&&!missile?this.dash.rescueApproach(this.motion):null;if(rescue){cpu=rescue;this.ai.mode=rescue.rescueWaiting?'rescue-standby':'rescue-approach';this.ai.rooftops.cancel(2);}
   input=cpu.input;this.yaw=cpu.yaw;
  }
  if(dialog)this.critical.cancel();if(this.active&&!this.dashHeld)this.releaseDashInput();let started=false;if(this.dashPending&&this.dashHeld)this.dashRequestRemaining=DASH.inputBuffer;this.dashPending=false;
  if(VOLT_RESCUE_DASH_ENABLED&&this.active&&this.dashHeld&&!dialog&&!this.thunder.active&&this.dashRequestRemaining>0){const moving=Math.hypot(input.forward||0,input.strafe||0)>.15,base=this.heading.movementYaw(this.yaw,input,this.motion.mode),dashYaw=moving?Math.atan2(Math.sin(base)*(input.forward||0)+Math.cos(base)*(input.strafe||0),Math.cos(base)*(input.forward||0)-Math.sin(base)*(input.strafe||0)):this.yaw;started=this.dash.start(this.motion,dashYaw);if(started)sfx.play('voltDash',{at:this.root.position,volume:1,priority:true});this.dashRequestRemaining=started?0:Math.max(0,this.dashRequestRemaining-dt);if(!started&&this.dashRequestRemaining===0)this.feedback.message(this.dash.lastFailure==='cooldown'?'WAVE RECHARGING · '+this.dash.cooldown.toFixed(1)+'s':this.dash.lastFailure==='surface'?'LAND ON A STREET OR ROOF TO DASH':'LIGHTNING WAVE BLOCKED');}
  else if(VOLT_RESCUE_DASH_ENABLED&&!this.active){started=this.dash.tryCPU(this.motion,dt);if(started)sfx.play('voltDash',{at:this.root.position,volume:1});}
  if(started){this.welder.cancel();if(this.active)this.feedback.ready(this.preferences.sound);this.charge.cancel();this.playerBeam.cancel();this.damageClock=0;this.pulse=0;if(!this.active)this.ai.rooftops.cancel(3);}
  const primaryHeld=this.active?(this.heldFire||this.mouseFire||this.pulse>0)&&this.allows('lightning-beam'):!!cpu?.fire;
  const weldHeld=this.active&&!this.critical.charging&&(k.has('r')||this.weldPointer!=null||this.weldButtonHeld)&&this.allows('welding-beam');
  // Bolts never interrupt a dash, a wall-run or any other movement unless the debug option "Volt Rush: shoot while moving" is off, which
  // restores the old rule (holding fire plants Volt and cuts a dash short). The setting is re-read twice a second.
  if(time-(this.swmAt??-9)>.5||time<this.swmAt){this.swmAt=time;this.shootMoving=debugShootWhileMoving();}
  const plant=this.active&&this.shootMoving===false&&primaryHeld&&!weldHeld;
  const fireFromDash=plant&&!started&&this.dash.active&&!dialog&&this.stunFlash<=0&&this.energy.beamReady;
  if(fireFromDash)this.dash.finish(this.motion,{coast:true});
  this.attackMovementLocked=this.thunder.striking||!this.dash.active&&!dialog&&this.stunFlash<=0&&(this.active?this.energy.beamReady&&(plant||weldHeld&&this.motion.mode!=='air'):primaryHeld&&(this.energy.ready||this.charging||this.firing));
  // Shock does not stop Volt in mid-air; the lightning bolts never stop him at all.
  const beamCoast=this.thunder.striking||plant;
  if(this.dash.active&&!this.active)this.yaw=Math.atan2(this.dash.active.direction.x,this.dash.active.direction.z);const oldMode=this.motion.mode,oldPosition={...this.motion.position},wasReady=this.active?this.energy.beamReady:this.energy.ready;this.motion.yaw=this.active?this.heading.movementYaw(this.yaw,input,this.motion.mode):this.yaw;const momentumOn=this.active&&this.hasRushMomentum()&&!dialog&&!this.dash.active&&!this.attackMovementLocked&&this.stunFlash<=0&&this.eyeHitSeconds<=0&&!this.critical.stunned&&!this.thunder.active;this.momentum.update(dt,{forward:input.forward||0,strafe:input.strafe||0,grounded:this.motion.mode==='ground',allowed:momentumOn,yaw:this.motion.yaw,speed:Math.hypot(this.motion.velocity.x,this.motion.velocity.z),base:this.baseRunSpeed});{const slow=this.active&&primaryHeld&&!weldHeld&&!plant&&!dialog?BOLT.moveScale:1;this.baseBoostSpeed??=this.motion.boostSpeed;this.motion.runSpeed=this.baseRunSpeed*this.momentum.speedScale*slow;this.motion.boostSpeed=this.baseBoostSpeed*slow;}this.updateSpeedFX();const dashing=this.dash.update(dt,this.motion);if(dashing){if(!this.active){this.yaw=Math.atan2(this.dash.active?.direction.x??Math.sin(this.yaw),this.dash.active?.direction.z??Math.cos(this.yaw));this.ai.mode='rescue-dash';}}else stepAttackMovement(this.motion,{...input,player:this.active},dt,this.getSections(),this.attackMovementLocked,beamCoast);this.jumpPending=false;const traveled=Math.hypot(this.motion.position.x-oldPosition.x,this.motion.position.y-oldPosition.y,this.motion.position.z-oldPosition.z);this.energy.earn(traveled,dt,{surface:oldMode!=='air'&&this.motion.mode!=='air',moving:!this.attackMovementLocked&&Math.hypot(input.forward||0,input.strafe||0)>.08,dashing,boost:!!input.boost,momentum:this.active&&!input.boost?this.momentum.earnScale:1,dashMultiplier:this.active?this.dashChargeMultiplier():0});if(!wasReady&&(this.active?this.energy.beamReady:this.energy.ready)&&!(this.active&&(this.heldFire||this.mouseFire||this.pulse>0))){this.energyReadySeconds=.65;if(this.active)this.feedback.ready(this.preferences.sound);}
  if(oldMode!=='wall'&&this.motion.mode==='wall')this.wallYaw=0;if(oldMode==='wall'&&this.motion.mode==='ground'){if(!this.active)this.yaw=this.motion.yaw;this.wallYaw=0;}
  const weldRequested=this.active&&!this.thunder.striking&&!dashing&&!dialog&&this.stunFlash<=0&&!this.critical.charging&&(k.has('r')||this.weldPointer!=null||this.weldButtonHeld)&&this.allows('welding-beam');const wasWelding=this.welder.active;this.welder.step(dt,weldRequested,this.energy);
  if(this.welder.active)sfx.loop('volt-weld','voltShock',{at:this.root.position,volume:1});else if(wasWelding)sfx.stopLoop('volt-weld');   // welding beam (R): the shock sound loops while it burns
  if(this.welder.active&&!wasWelding)this.liberation?.cast('welding',120);if(this.welder.active){this.charge.cancel();this.playerBeam.cancel();this.pulse=0;}
  if(VOLT_OVERLOAD_ENABLED&&!this.welder.active&&!dashing&&!dialog&&(this.active?this.stunPending:this.robotPreparing()))this.tryStun();this.stunPending=false;
  // Primary clicks fire immediately and suppress voluntary movement while held.
  const requested=!this.thunder.striking&&!this.welder.active&&this.stunFlash<=0&&(this.active?!dialog&&(this.heldFire||this.mouseFire||this.pulse>0)&&this.allows('lightning-beam'):!!cpu?.fire);
  const manualDt=this.heldFire||this.mouseFire?dt:Math.min(dt,this.pulse);this.pulse=Math.max(0,this.pulse-dt);const charge=this.active?{phase:'idle',damageSeconds:0}:this.charge.step(dt,requested&&!dashing,this.energy);this.charging=false;if(!this.firing&&charge.phase==='firing')this.liberation?.cast('electric',75);this.firing=charge.phase==='firing';if(this.active&&this.enabled!==false&&this.energy.amount>50)sfx.loop('volt-arc','voltArc',{at:this.root.position,volume:Math.min(1,(this.energy.amount-50)/50)*(this.energy.amount>75?.7:1)});   // 30% quieter above 75% charge
  // Player: single bolts at a steady cadence. A held or tapped trigger fires as soon as the interval is up, in any movement state.
  let bolt=null;
  if(this.active){
   this.boltClock=Math.max(0,this.boltClock-dt);this.boltPose=Math.max(0,this.boltPose-dt);
   if(this.liberation?.loadout?.is('lightning-beam','storm-surge'))bolt=this.stepSurge(dt,requested);
   else if(this.usesAmmoBar())bolt=this.stepMagazine(dt,requested);
   else if(requested&&!this.critical.stunned&&this.boltClock<=0&&this.energy.beamReady){
    const want=BOLT.interval*RUNNER_BEAM.drainPerSecond,spent=this.energy.drainBeam(want);
    if(spent>0){bolt={seconds:BOLT.damageSeconds*spent/want};if(this.boltPose<=0)this.liberation?.cast('electric',75);this.boltClock=BOLT.interval;this.boltPose=BOLT.pose;}
   }
   this.firing=this.boltPose>0;
  }
  if(this.firing&&!this.active)sfx.loop('volt-beam-cpu','voltBeam',{at:this.root.position,volume:1});
  this.pose(dt);this.root.visible=this.enabled!==false&&!this.dash.active;if(this.active)this.yaw=this.heading.follow(this.yaw,dt,{input,mode:this.motion.mode,velocity:this.motion.velocity,heading:Math.atan2(this.bodyForward.x,this.bodyForward.z),aiming:requested||this.charging||this.firing||this.mouseLocked,blocked:dialog||dashing});if(dashing){this.nodes.chest.rotation.x+=.2;this.nodes.upperarm_l.rotation.x=.5;this.nodes.upperarm_r.rotation.x=.5;}let beam=null;
  if(this.firing){
   let target;
   if(this.active){this.updateCamera(dt);const direction=this.camera.getWorldDirection(new THREE.Vector3()),far=this.camera.position.clone().addScaledVector(direction,RUNNER_BEAM.range+this.camera.position.distanceTo(this.root.position)),aim=this.traceAim(this.camera.position,far);this.boltAimed=!!aim;target=aim?new THREE.Vector3(aim.point.x,aim.point.y,aim.point.z):far;const directEnemy=aim?.voltOrb||aim?.weakPoint||aim?.missile||aim?.unit?.kind==='robot',assisted=directEnemy?null:selectRunnerAim(this.camera.position,direction,this.getAimTargets(),{enabled:this.preferences.aimAssist,trace:(a,b)=>this.traceAim(a,b),previous:this.aimTargetId});this.assistedAim=assisted;this.aimTargetId=assisted?.id||null;if(assisted)target.copy(assisted.point);}
   else target=new THREE.Vector3(cpu.target.x,cpu.target.y,cpu.target.z);
   this.root.updateMatrixWorld(true);const local=this.nodes.chest.worldToLocal(target.clone()).sub(this.nodes.upperarm_r.position).normalize();this.nodes.upperarm_r.quaternion.setFromUnitVectors(new THREE.Vector3(0,-1,0),local);this.nodes.forearm_r.rotation.set(0,0,0);
   this.root.updateMatrixWorld(true);this.character?.syncArms(this.nodes);const from=this.character?this.character.hand('R'):this.nodes.forearm_r.localToWorld(new THREE.Vector3(0,-.47,.05));
   let damageTime=this.active?(bolt?bolt.seconds:0):charge.damageSeconds;if(this.active){if(bolt)this.ticks++;}else{this.damageClock+=damageTime;damageTime=0;while(this.damageClock>=.08-1e-9){this.damageClock-=.08;damageTime+=.08;this.ticks++;}}
   damageTime*=beamLook((bolt?.mag?100:this.energy.amount)/100).damage*VOLT_BEAM_DAMAGE_BONUS;   // bolts fired from the magazine do not wane with the charge tank
   if(this.active){
    if(bolt){const range=this.boltAimed?boltRangeFactor(from.distanceTo(target),this.liberation?.loadout?.param('lightning-beam','curve',undefined)):{cost:1,damage:1};this.boltCalm=!!bolt.calm;if(range.cost>1){if(bolt.mag)this.drainMagazine(BOLT.interval*RUNNER_BEAM.drainPerSecond*(range.cost-1));else if(bolt.surge&&this.surge)this.surge.burst=Math.max(0,this.surge.burst-BOLT.interval*(range.cost-1));else this.energy.drainBeam(BOLT.interval*RUNNER_BEAM.drainPerSecond*(range.cost-1));}this.boltRange=range;const result=this.onElectric(from,target,damageTime*range.damage*(bolt.surge?bolt.bonus:1),{cpu:false});this.damage+=result.damage||0;this.lastHit=result.kind||null;this.fireBolt(from,result);}
   }else{
   const result=this.onElectric(from,target,damageTime,{cpu:!this.active});this.damage+=result.damage||0;if(cpu?.rooftopFire&&result.kind==='robot')this.ai.rooftops.recordDamage(result.damage);this.lastHit=result.kind||null;beam={from,end:new THREE.Vector3(result.end.x,result.end.y,result.end.z),enemyHits:result.enemyHits,chain:result.chain};}
  }else this.damageClock=0;
  if(this.stunFlash>0&&this.stunTarget){const local=this.nodes.chest.worldToLocal(this.stunTarget.clone()).sub(this.nodes.upperarm_r.position).normalize();this.nodes.upperarm_r.quaternion.setFromUnitVectors(new THREE.Vector3(0,-1,0),local);this.nodes.forearm_r.rotation.set(0,0,0);this.root.updateMatrixWorld(true);this.character?.syncArms(this.nodes);const from=this.character?this.character.hand('R'):this.nodes.forearm_r.getWorldPosition(new THREE.Vector3());beam={from,end:this.stunTarget};}
  this.updateWelder(dt,time);
  this.activateStorm();if(this.storm.cast&&this.character&&!this.thunder.active&&!this.firing&&!this.welder.active&&!this.dash.active){for(const side of ['L','R'])this.character.arm(side,this.root.localToWorld(new THREE.Vector3(side==='L'?-.3:.3,1.5+Math.sin(time*18)*.035,.85)));this.root.updateMatrixWorld(true);this.storm.castPose(this.character.hand('R'),this.aimDirection());}
  // Reloading: he thrusts his right arm out and lightning is pulled up from the ground into his hand (see reloadArcs).
  this.reloadHand=null;if(this.active&&this.mag?.reloading&&this.character&&!this.storm.cast&&!this.thunder.active&&!this.welder.active&&!this.dash.active&&!this.critical.stunned){this.character.arm('R',this.root.localToWorld(new THREE.Vector3(.5,1.3,1.05)));this.root.updateMatrixWorld(true);this.reloadHand=this.character.hand('R').clone();}
  this.stormFX.update(dt,time,this.storm);this.updateStormHud();this.massPose(dt,time);this.massEffects(dt,time);this.updateMassHud();this.updateMagazineHud();
  if(this.active){
   this.thunder.step(dt,()=>this.fireThunderPunch());
   if((this.thunder.active||this.thunder.holding)&&!this.firing&&!this.welder.active)this.poseThunderPunch();
  }
  if(this.thunder.holding)this.thunderFX.gather(dt,this.fistPosition(),this.thunder.power.p);this.thunderFX.update(dt,{fist:this.thunder.active?this.fistPosition():null,recovering:this.thunder.active&&!this.thunder.striking,charge:this.thunder.power?.p||0});
  this.boltFX.update(dt);this.fx.update(dt,time,{position:this.root.position,normal:this.bodyUp,speed:this.motion.speed,beam,carryTrails:this.dash.trails,dashing,energy:this.energy.amount/100,wave:{active:!!this.dash.active,direction:this.dash.active?.direction,carried:this.dash.active?this.dash.active.actors.length-1:0},phaseEvents:this.dash.takeEffects()});this.overcharge.update(dt,time,{position:this.root.position,normal:this.bodyUp,energy:this.energy.amount/100,character:this.character,grounded:this.motion.mode!=='air',visible:this.root.visible!==false});if(this.overcharge.lightBoost>0&&!this.fx.flash.visible&&!this.fx.charging)this.fx.light.intensity+=this.overcharge.lightBoost;this.feedback.update(dt,{active:this.active,camera:this.camera,aim:this.assistedAim});
 }

 fireThunderPunch(){
  this.updateCamera(0);
  // Every number scales with the charge discharged (thunderPower): reach, width, damage and stun.
  const c=this.thunder.power,from=this.character?.world('B_R_UpperArm')??this.massOrigin();
  const aim=this.camera.getWorldDirection(new THREE.Vector3());
  const far=this.camera.position.clone().addScaledVector(aim,c.range+this.camera.position.distanceTo(from)+1);
  const options={allied:true,livingOnly:true,includeVoltOrb:false,includeMissiles:false};
  const sight=this.traceAim(this.camera.position,far,options);
  const direction=new THREE.Vector3().copy(sight?.point||far).sub(from).normalize();
  const end=from.clone().addScaledVector(direction,c.range);
  const hit=this.traceAim(from,end,{...options,radius:c.radius});
  this.thunder.release(from,hit?.point||end,direction);this.liberation?.onPunch?.(c,from,direction);
  this.thunderAim=direction;
  const shoulder=this.character?.world('B_R_UpperArm')??from,fist=shoulder.clone().addScaledVector(direction,.66).addScaledVector(this.bodyUp,.02);
  if(hit?.unit?.kind==='robot')this.onThunderHit(hit,c.damage,c.stagger,c,direction);
  // The blast: every other robot inside a sphere centred on the fist takes the punch too.
  if(this.thunderBlastTargets)for(const other of this.thunderBlastTargets(fist,c.blast,hit?.unit||null))this.onThunderHit(other,c.damage,c.stagger,c,direction);
  this.thunderFX.impact(fist,direction,{connected:!!hit,detonated:false,unit:hit?.unit,groundY:this.motion.mode==='air'?null:this.root.position.y,charge:c.p,blast:c.blast});
  this.onThunderImpact?.(hit?.point||end,!!hit,c.p);
  sfx.play(hit?'impactMetal':'laserRetro',{at:hit?.point||end,volume:hit?1.2+c.p*.6:.7,rate:hit?.75-c.p*.2:.8,priority:!!hit});if(hit&&c.p>.4)sfx.play('explosionCrunch',{at:hit.point,volume:.5+c.p*.6,rate:.8});
  this.feedback.thunder(this.preferences.sound,!!hit);
 }
 fistPosition(){return this.character?.hand('R')??this.massOrigin();}
 poseThunderPunch(){
  const character=this.character,holding=this.thunder.holding;
  const c=THUNDER_PUNCH,striking=this.thunder.striking;
  const aim=striking||holding?this.aimDirection():this.thunderAim??this.aimDirection();
  // The fist stays out for `hold` seconds after the strike, then draws back over the rest of the recovery.
  const recover=THREE.MathUtils.clamp(1-(this.thunder.age-c.windup-c.hold)/(c.recovery-c.hold),0,1);
  const draw=striking?this.thunder.age/c.windup:0;
  const p=this.thunder.power?.p||0;
  // Held: twist the chest and pull the right arm back as if winding up; the strike then swings from that pose.
  const back=holding?1:striking?1-draw:0,chest=character?.nodes.B_Spine1??this.nodes.chest;
  chest.rotateY(striking?.42*(1-draw)-.37*draw:holding?.42+.1*p:.48*recover);
  chest.rotateX(striking?-.08*draw:holding?.06:.18*recover);
  this.root.updateMatrixWorld(true);
  const shake=holding?.012+.03*p:0;
  if(character){
   const shoulder=character.world('B_R_UpperArm'),rear=shoulder.clone().addScaledVector(aim,-.42).addScaledVector(this.bodyUp,-.1).add(new THREE.Vector3((Math.random()-.5)*shake,(Math.random()-.5)*shake,(Math.random()-.5)*shake));
   const reach=shoulder.clone().addScaledVector(aim,striking?.13:.66).addScaledVector(this.bodyUp,striking?-.25:.02);
   if(holding)character.arm('R',rear);
   else if(striking)character.arm('R',rear.lerp(reach,draw));
   else character.arm('R',character.hand('R').lerp(reach,recover));
  }else{
   const arm=this.nodes.upperarm_r,target=holding||striking?aim.clone().multiplyScalar(-1+2*(striking?draw:0)):aim;
   const local=arm.parent.worldToLocal(arm.getWorldPosition(new THREE.Vector3()).add(target)).sub(arm.position).normalize();
   arm.quaternion.slerp(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,-1,0),local),holding?.6:striking?.25+.35*(1-draw):recover);
   this.nodes.forearm_r.rotation.x=holding?-1.3:striking?-1.3*(1-draw)-1.2*draw:0;
  }
 }
 clearWeldInput(){this.welder.electrify.clear();this.keys.delete('r');this.weldButtonHeld=false;const id=this.weldPointer;this.weldPointer=null;const b=document.getElementById('runner-welder');if(id!=null&&b?.hasPointerCapture(id))b.releasePointerCapture(id);this.welder.cancel();}
 updateWelder(dt,time){
  if(!this.welder.active){this.welder.electrify.update(dt,time);this.welder.kit.step(Math.max(0,dt));return;} // the torch's sparks/arcs keep ageing after release, or they freeze in mid-air
  this.updateCamera(0);
  const trace=(from,to,radius)=>this.traceAim(from,to,{radius,allied:true,livingOnly:true});
  const target=weldAimPoint(this.camera.position,this.camera.getWorldDirection(new THREE.Vector3()),trace);
  let from;
  if(this.character){
   // Both hands out in front and together: the shock ball forms between them.
   const sh=this.nodes.upperarm_r.getWorldPosition(new THREE.Vector3()).add(this.nodes.upperarm_l.getWorldPosition(new THREE.Vector3())).multiplyScalar(.5),
    aim=target.clone().sub(sh).normalize(),ball=sh.clone().addScaledVector(aim,.78).add(new THREE.Vector3(0,-.14,0)),side=new THREE.Vector3().crossVectors(aim,new THREE.Vector3(0,1,0)).normalize().multiplyScalar(.035);
   this.root.updateMatrixWorld(true);
   this.character.arm('R',ball.clone().add(side));this.character.arm('L',ball.clone().sub(side));
   this.root.updateMatrixWorld(true);
   from=this.character.hand('R').add(this.character.hand('L')).multiplyScalar(.5).addScaledVector(aim,.1);
  }else{
   const arm=this.nodes.upperarm_r;
   const local=arm.parent.worldToLocal(target.clone()).sub(arm.position).normalize();
   arm.quaternion.setFromUnitVectors(new THREE.Vector3(0,-1,0),local);
   this.nodes.forearm_r.rotation.set(-.25,0,0);
   this.nodes.upperarm_l.rotation.x=-.5;
   this.root.updateMatrixWorld(true);
   from=this.nodes.forearm_r.localToWorld(new THREE.Vector3(0,-.47,.05));
  }
  this.welder.update(dt,time,{from,direction:target.sub(from),trace,onHit:(hit,power)=>{
   const result=this.onWeldHit(hit,power)||{};
   this.damage+=result.damage||0;
   this.lastHit=hit.unit?.kind||(hit.missile?'missile':hit.kind);
   return result;
  }});
 }
 activateStorm(){if(!this.active||this.settingsOpen||this.isPaused()||this.critical.stunned){this.strikePending=this.orbPending=this.bombPending=false;return;}if(this.keys.has('c')&&this.bomb.ready&&this.energy.amount>=VOLT_BOMB.cost)this.bombPending=true;   // buffered: holding C throws as soon as the bomb recharges
 if(this.bombPending){this.bombPending=false;this.throwBomb();}if(this.strikePending){this.updateCamera(0);const point=new THREE.Vector3().copy(this.motion.position);if(this.storm.callStrike(point,this.energy))sfx.play('voltStrikeBuild',{at:point,volume:1,priority:true});else{
   const message=this.storm.strikeCooldown>0?'SKY STRIKE RECHARGING':
    'SKY STRIKE NEEDS '+VOLT_STORM.strikeCost+' CHARGE';
   this.feedback.message(message);
  }}if(this.orbPending){this.storm.bounds=this.motion.bounds;const from=this.character?this.character.hand('R'):this.massOrigin();if(!this.storm.beginCast(from,this.aimDirection(),this.energy))this.feedback.message(this.energy.amount<VOLT_STORM.ultimateCost?'BALL LIGHTNING NEEDS '+VOLT_STORM.ultimateCost.toFixed(1)+' CHARGE':'ORB NOT READY OR LAUNCH BLOCKED');}this.strikePending=this.orbPending=false;}
 updateStormHud(){if(!this.active)return;const s=this.storm,c=VOLT_STORM,blocked=this.critical.stunned||this.isPaused(),strike=document.getElementById('runner-strike'),orb=document.getElementById('runner-orb');strike.disabled=blocked||s.strikeCooldown>0||this.energy.amount<c.strikeCost-1e-8;strike.textContent=s.strike?'STRIKE '+s.strike.remaining.toFixed(1)+'s':s.strikeCooldown>0?'STRIKE '+s.strikeCooldown.toFixed(1)+'s':'STRIKE '+c.strikeCost+' · Z';orb.disabled=blocked||!!s.cast||s.ultimateCooldown>0||this.energy.amount<c.ultimateCost;orb.textContent=s.cast?'CASTING '+s.cast.remaining.toFixed(1)+'s':s.ultimateCooldown>0?'ORB '+s.ultimateCooldown.toFixed(1)+'s':s.orb?'RECAST · V':'ORB · V';const amount=s.orb?.energy||0;document.getElementById('runner-orb-fill').style.width=(amount/c.orbEnergy*100)+'%';document.getElementById('runner-orb-value').textContent=s.orb?Math.ceil(amount)+' / '+c.orbEnergy:'ULTIMATE · '+c.ultimateCost.toFixed(1)+' CHARGE';document.getElementById('runner-storm-status').textContent=s.cast?'GATHERING BALL LIGHTNING':s.strike?'LIGHTNING IN '+s.strike.remaining.toFixed(1)+'s':s.orb?'SHOOT THE ORB TO RECHARGE':'Z: SKY STRIKE · V: BALL LIGHTNING';}

 massOrigin(){return new THREE.Vector3().copy(this.motion.position).addScaledVector(this.bodyUp,1.15);}
 releaseMass(power){if(!VOLT_CRITICAL_MASS_ENABLED||!this.active||this.isPaused())return;const origin=this.massOrigin(),hits=this.onCriticalMass(origin,power)||[];this.damage+=hits.reduce((s,h)=>s+h.damage,0);this.massFX.discharge(origin,power,hits);this.massFX.sound(this.preferences.sound?this.feedback.audio:null,'burst',power.level);}
 // Electrified bomb: tossed up and slightly forward; marks its blast circle, then detonates where it lands.
 throwBomb(){
  if(!this.allows('volt-bomb')||this.bomb.busy)return;
  if(this.bomb.cooldown>0){this.feedback.message('BOMB RECHARGING');return;}
  if(this.energy.amount<VOLT_BOMB.cost-1e-8||!this.energy.spend(VOLT_BOMB.cost)){this.feedback.message('BOMB NEEDS '+VOLT_BOMB.cost+' CHARGE');return;}
  const from=this.character?this.character.hand('R'):this.massOrigin();this.bomb.throw(from,this.aimDirection());sfx.play('voltBombThrow',{at:from,volume:1});this.feedback.message('ELECTRIC BOMB');
 }
 // One lightning bolt: the visual, the crack, and an impact flash on a hit.
 fireBolt(from,result){
  const end=new THREE.Vector3(result.end.x,result.end.y,result.end.z),hit=result.damage>0||result.kind==='robot';
  const calm=this.boltCalm;   // Sidearm: a thin, quiet, steady stream (about 12 a second) instead of the full crack
  this.boltFX.fire(from,end,hit,calm);sfx.play('voltBolt',{at:from,volume:calm?.38:.8,rate:(calm?1.3:1.15)+Math.random()*.35,priority:true});sfx.tone({freq:2400+Math.random()*600,to:420,dur:calm?.04:.06,type:'sawtooth',gain:calm?.025:.07,attack:.001,tail:.02});
  if(calm&&hit)sfx.tone({freq:1900,to:1500,dur:.025,type:'square',gain:.035,attack:.001,tail:.01});   // a small tick so a hit can be heard
  if(hit)juice.trauma(calm?.015:.05,{at:end,range:40,camera:this.camera});
 }
 // Charged Orb (basic, replaces the left-click beam): hold to move charge from the tank into an orb in the hand, release to fire it.
 // Storm Surge (Lightning Bolts variant): hold to move charge from the tank into a store, release to unload it as a stream of bolts
 // that lasts as long as the store allows. Long shots burn the store faster (the distance surcharge). Movement is never restricted.
 // The two Lightning Bolts variants that fire from their own ammo bar (Magazine and Sidearm share this code; their numbers are params).
 usesAmmoBar(){const L=this.liberation?.loadout;return !!L&&(L.is('lightning-beam','magazine')||L.is('lightning-beam','sidearm'));}
 // Magazine: bolts spend a separate ammo bar instead of charge. The ammo never refills by itself: it reloads only when it is
 // completely empty or when the player presses R, and every reload is paid for from the main charge (reloadCost per ammo point).
 // While reloading the magazine cannot fire; with no charge left the reload stalls.
 magazineState(){const L=this.liberation.loadout,max=L.param('lightning-beam','max',60);return this.mag||(this.mag={ammo:max,max,reloading:false});}
 drainMagazine(cost){const M=this.magazineState(),k=this.liberation.loadout.param('lightning-beam','ammoPerCharge',2);const take=Math.min(M.ammo,cost*k);M.ammo-=take;if(M.ammo<=1e-8)M.ammo=0;if(cost*k-take>1e-9)this.energy.drainBeam((cost*k-take)/k);}   // ammo drains ammoPerCharge times as fast as charge would
 // Reload recharge effect: arcs of lightning are pulled in from the air around Volt into his chest, faster as the magazine fills.
 reloadArcs(dt){
  if(!this.root||!this.fx)return;
  this.reloadArcClock=(this.reloadArcClock||0)-dt;if(this.reloadArcClock>0)return;this.reloadArcClock=.04;
  const M=this.mag,fill=M?M.ammo/M.max:0,p=this.root.position,hand=this.reloadHand||new THREE.Vector3(p.x,p.y+1.2,p.z);
  // Bolts rise from the ground around him and converge on his outstretched hand; a few short sparks jump off the hand itself.
  for(let i=0;i<3;i++){const a=Math.random()*Math.PI*2,r=.8+Math.random()*2.4,from=new THREE.Vector3(hand.x+Math.cos(a)*r,p.y+.05,hand.z+Math.sin(a)*r);
   this.fx.addArc(from,hand.clone().add(new THREE.Vector3((Math.random()-.5)*.12,(Math.random()-.5)*.12,(Math.random()-.5)*.12)),this.time,.2+fill*.1,.055,.3);}
  const a2=Math.random()*Math.PI*2;this.fx.addArc(hand,hand.clone().add(new THREE.Vector3(Math.cos(a2)*.5,.15+Math.random()*.4,Math.sin(a2)*.5)),this.time,.1,.04,.08);
 }
 stepMagazine(dt,requested){
  const L=this.liberation.loadout,M=this.magazineState(),P=(k,d)=>L.param('lightning-beam',k,d),always=P('reloadAlways',false);M.max=P('max',60);if(M.ammo>M.max)M.ammo=M.max;
  const reload=this.reloadPending;this.reloadPending=false;
  if(this.critical.stunned){M.reloading=false;return null;}
  if(!M.reloading&&(M.ammo<=1e-8||(reload&&M.ammo<M.max-1e-8))&&(always||this.energy.amount>1e-8))M.reloading=true;
  if(M.reloading){
   this.reloadArcs(dt);
   const cost=P('reloadCost',.5),want=Math.min(M.max-M.ammo,M.max/P('reloadSeconds',1)*dt),afford=always?want:Math.min(want,this.energy.amount/cost),gain=Math.max(0,afford);
   if(gain>0){const paid=Math.min(this.energy.amount,gain*cost);this.energy.amount=Math.max(0,this.energy.amount-paid);this.energy.spent+=paid;M.ammo=Math.min(M.max,M.ammo+gain);}
   if(M.ammo>=M.max-1e-8){M.ammo=M.max;M.reloading=false;}else if(gain<=1e-9)M.reloading=false;   // out of charge: the reload stalls
   return null;
  }
  const want=P('ammoPerBolt',0)||BOLT.interval*RUNNER_BEAM.drainPerSecond*P('ammoPerCharge',2);
  if(requested&&this.boltClock<=0&&M.ammo>1e-8){
   const spent=Math.min(M.ammo,want);M.ammo-=spent;if(M.ammo<=1e-8)M.ammo=0;
   if(this.boltPose<=0)this.liberation?.cast('electric',75);this.boltClock=P('interval',BOLT.interval);this.boltPose=BOLT.pose;return{seconds:BOLT.damageSeconds*P('damage',1)*spent/want,mag:true,calm:!!P('calm',false)};
  }
  return null;
 }
 updateMagazineHud(){
  const on=this.active&&this.usesAmmoBar(),host=document.getElementById('runner-energy-meter');if(!host)return;
  let row=this.ammoHud;
  if(!row){row=this.ammoHud=document.createElement('div');row.style.cssText='margin:6px 0 2px;display:none';
   row.innerHTML='<div style="display:flex;justify-content:space-between;align-items:baseline;font-size:10px;font-weight:700;letter-spacing:.04em;color:#ffe9a0"><b style="font-size:10px;white-space:nowrap">AMMO</b><span style="font-size:10px;white-space:nowrap"></span></div><i style="position:relative;display:block;height:9px;margin-top:3px;background:#0b1c26;border:1px solid #ffd34d66;border-radius:2px;overflow:hidden"><span style="position:absolute;left:0;top:0;bottom:0;width:0;background:#ffd34d;box-shadow:0 0 7px #ffb938"></span><span style="position:absolute;inset:0;background:repeating-linear-gradient(90deg,transparent 0 calc(10% - 1px),#0b1c26 calc(10% - 1px) 10%)"></span></i>';
   const bar=host.querySelector('i');if(bar)bar.after(row);else host.appendChild(row);}
  host.classList.toggle('has-ammo',on);   // keeps the meter visible under the action bar while an ammo variant is equipped
  if(!on){if(row.style.display!=='none')row.style.display='none';return;}
  const M=this.magazineState(),pct=M.ammo/M.max*100;row.style.display='block';row.lastChild.firstChild.style.width=pct.toFixed(1)+'%';row.lastChild.firstChild.style.background=M.reloading?'#7dd3ff':pct<25?'#ff9d3d':'#ffd34d';
  row.firstChild.lastChild.textContent=M.reloading?'RELOADING '+Math.round(pct)+'%':M.ammo<=0?'EMPTY · NO CHARGE':Math.round(M.ammo)+' / '+M.max+' · R';
 }
 stepSurge(dt,requested){
  const S=this.surge||(this.surge={stored:0,burst:0,time:0}),L=this.liberation.loadout,P=(k,d)=>L.param('lightning-beam',k,d),O=this.orbShot;
  const hand=()=>this.character?this.character.hand('R'):this.massOrigin();
  const refund=()=>{if(S.stored>0){this.energy.amount=Math.min(100,this.energy.amount+S.stored);this.energy.spent=Math.max(0,this.energy.spent-S.stored);S.stored=0;}O?.cancelGather();};
  if(this.critical.stunned){refund();S.burst=0;return null;}
  if(S.burst<=0){
   if(requested){
    const take=Math.min(P('max',60)-S.stored,P('rate',40)*dt,this.energy.amount);
    if(take>1e-9){this.energy.amount=Math.max(0,this.energy.amount-take);this.energy.spent+=take;S.stored+=take;}
    S.time+=dt;if(S.stored>0)O?.gather(hand(),Math.max(10,S.stored),S.time);return null;
   }
   S.time=0;
   if(S.stored<=0)return null;
   if(S.stored<P('min',10)){refund();return null;}
   S.burst=S.stored/RUNNER_BEAM.drainPerSecond;S.stored=0;O?.cancelGather();
  }
  if(this.boltClock>0)return null;
  S.burst=Math.max(0,S.burst-BOLT.interval);
  if(this.boltPose<=0)this.liberation?.cast('electric',75);this.boltClock=BOLT.interval;this.boltPose=BOLT.pose;
  return{seconds:BOLT.damageSeconds,surge:true,bonus:P('damage',1.3)};
 }
 stepChargedOrb(dt,dialog){
  const O=this.orbShot;if(!O)return;O.update(dt);const C=CHARGED_ORB,mode=this.allows('charged-orb');
  // The orb reads left click only when Lightning Bolts is not equipped. With both equipped the orb has its own trigger (the J key,
  // which the attack controls emit for whichever role the orb sits in), so left click and right click can each fire one of them.
  const trigger=this.keys.has('j')||(!this.allows('lightning-beam')&&(this.heldFire||this.mouseFire));
  const ok=this.active&&!dialog&&mode&&!this.critical.stunned&&this.stunFlash<=0&&!this.dash.active&&!this.thunder.holding,held=ok&&trigger;
  if(!trigger)this.orbDenied=false;
  const hand=()=>this.character?this.character.hand('R'):this.massOrigin();
  // Snap Orb variant: no charge-up. Click to spend a flat cost and fire at once, at a much higher speed.
  const L=this.liberation?.loadout;
  if(L?.is('charged-orb','snap-orb')){
   const cost=L.param('charged-orb','cost',25);
   if(held&&!this.orbDenied&&O.cooldown<=0){
    if(this.energy.amount>=cost-1e-8&&this.energy.spend(cost,{raw:true}))this.fireChargedOrb(cost,hand(),{speed:L.param('charged-orb','speed',420),cooldown:L.param('charged-orb','cooldown',.4)});
    else{this.orbDenied=true;this.feedback.message('SNAP ORB NEEDS '+cost+' CHARGE');}
   }
   return;
  }
  if(!this.orbHold){
   if(held&&!this.orbDenied&&O.cooldown<=0){if(this.energy.amount>=C.cost-1e-8&&this.energy.spend(C.cost,{raw:true}))this.orbHold={spent:C.cost,time:0};else{this.orbDenied=true;this.feedback.message('CHARGED ORB NEEDS '+C.cost+' CHARGE');}}
   if(!this.orbHold)return;
  }
  const h=this.orbHold;
  if(held){
   h.time+=dt;const take=Math.min(C.max-h.spent,C.chargeRate*dt,this.energy.amount);
   if(take>1e-9){this.energy.amount=Math.max(0,this.energy.amount-take);this.energy.spent+=take;h.spent+=take;}
   O.gather(hand(),h.spent,h.time);return;
  }
  this.orbHold=null;
  if(ok||(this.active&&!dialog&&mode&&!this.critical.stunned&&this.stunFlash<=0&&!this.dash.active)){this.fireChargedOrb(h.spent,hand());}
  else{this.energy.amount=Math.min(100,this.energy.amount+h.spent);this.energy.spent=Math.max(0,this.energy.spent-h.spent);O.cancelGather();}
 }
 fireChargedOrb(spent,from,options){
  const O=this.orbShot,far=this.camera.position.clone().addScaledVector(this.camera.getWorldDirection(new THREE.Vector3()),CHARGED_ORB.range),aim=this.traceAim(this.camera.position,far,{allied:true});
  const target=aim?new THREE.Vector3(aim.point.x,aim.point.y,aim.point.z):far,dir=target.sub(from);if(dir.lengthSq()<9)dir.copy(this.aimDirection());
  const power=O.fire(from,dir,spent,options);sfx.play('voltBombThrow',{at:from,volume:.9,rate:1.7});juice.recoil(.4+.8*power.p);this.liberation?.cast('charged-orb',power.damage,from);
 }
 orbBlast(center,power){
  sfx.play('voltBombBlast',{at:center,volume:.55+.3*power.p,rate:1.5,priority:true});juice.trauma(.15+.25*power.p,{at:center,range:50,camera:this.camera});scorch.bolt(center);
  if(this.thunderBlastTargets)for(const hit of this.thunderBlastTargets(center,power.radius,null))this.onThunderHit(hit,power.damage*(1-.4*Math.min(1,hit.point.distanceTo(center)/power.radius)),power.stagger,null,null,'charged-orb');
 }
 bombBlast(center,radius){
  const c=VOLT_BOMB,origin=center.clone();origin.y+=1.2;
  sfx.play('voltBombBlast',{at:center,volume:1,priority:true});juice.trauma(.35,{at:center,range:60,camera:this.camera});scorch.bolt(center);
  // The blast is a dome, not a ball: `radius` wide on the ground but `domeHeight` tall, so flyers hovering above the blast (Pyroclast) are caught too.
  if(this.thunderBlastTargets)for(const hit of this.thunderBlastTargets(origin,Math.max(radius,c.domeHeight),null)){
   const dx=hit.point.x-origin.x,dz=hit.point.z-origin.z,dy=Math.max(0,hit.point.y-center.y),across=Math.hypot(dx,dz)/radius,up=dy/c.domeHeight;
   if(across*across+up*up>1)continue;
   this.onThunderHit(hit,c.damage*(1-.4*Math.min(1,Math.sqrt(across*across+up*up))),c.stagger,null,null,'volt-bomb');}
  if(!this.active)return;   // Volt is stunned for selfStun seconds only if he is caught inside his own blast (same sphere that hurts robots)
  {const p=this.motion.position;if(Math.hypot(p.x-center.x,p.y+.9-origin.y,p.z-center.z)>radius)return;}
  this.overloadMass();this.critical.stun=Math.max(this.critical.stun,c.selfStun);this.feedback.message('BOMB BACKLASH · STUNNED');
 }
 // Sky Strike is called down on Volt's own position: anyone still standing in the column when it lands, Volt included, is hit.
 strikeSelf(base,radius,top){if(!this.active||this.dash.active)return;const p=this.motion.position;if(Math.hypot(p.x-base.x,p.z-base.z)>radius||p.y>top.y||p.y+1.8<base.y)return;this.overloadMass();this.critical.stun=Math.max(this.critical.stun,SKY_STRIKE_SELF_STUN);this.feedback.message('STRUCK BY YOUR OWN SKY STRIKE');}
 overloadMass(){if(!this.active)return;this.storm.cancelCast();this.dash.cancel();this.welder.cancel();this.charge.cancel();this.playerBeam.cancel();this.fx.clear();this.firing=false;this.stunFlash=0;this.stunPending=this.dashPending=this.jumpPending=false;this.clearWeldInput();this.dashRequestRemaining=0;this.motion.knockback=null;this.motion.jumpBuffer=0;this.motion.velocity={x:0,y:0,z:0};this.motion.speed=0;this.root.visible=true;this.hurt.hit();this.eyeHitSeconds=.25;this.viewer.classList.add('runner-eye-hit');this.massFX.discharge(this.massOrigin(),{level:1,radius:CRITICAL_MASS.radius},[],true);this.massFX.sound(this.preferences.sound?this.feedback.audio:null,'overload',1);}
 massPose(dt,time){if(this.critical.stunned){if(this.character){this.character.nodes.B_Spine.rotation.x+=.35;this.character.nodes.B_Head.rotation.x+=.16;}this.root.updateMatrixWorld(true);return;}if(!this.critical.charging||this.dash.active||this.firing||this.welder.active)return;const q=this.critical.charge/CRITICAL_MASS.maxCharge;if(this.character){this.root.updateMatrixWorld(true);for(const side of ['L','R'])this.character.arm(side,this.root.localToWorld(new THREE.Vector3(side==='L'?-.22:.22,1.45+q*.13,.53)));this.character.nodes.B_Spine.rotation.x+=.025*Math.sin(time*24)*q;this.root.updateMatrixWorld(true);}}
 massEffects(dt,time){const origin=this.massOrigin(),left=this.character?this.character.hand('L'):origin.clone().add(new THREE.Vector3(-.2,.3,0)),right=this.character?this.character.hand('R'):origin.clone().add(new THREE.Vector3(.2,.3,0));this.massFX.update(dt,time,{state:this.critical,origin,left,right,audio:this.preferences.sound?this.feedback.audio:null});}
 updateMassHud(){if(!this.active)return;const s=this.critical,c=CRITICAL_MASS,node=document.getElementById('runner-critical-meter'),text=s.stunned?'BACKLASH · '+s.stun.toFixed(1)+'s':s.charging?(s.charge>=c.critical?'RELEASE NOW · OVERLOAD NEAR':s.charge>=c.powerful?'POWERFUL · RELEASE TO BURST':'CHARGING · RELEASE TO BURST'):s.cooldown>0?'RECHARGING · '+s.cooldown.toFixed(1)+'s':inputMode.desktop?'HOLD RMB · X TO CANCEL':'HOLD MASS · RELEASE TO BURST';node.dataset.state=s.stunned?'stunned':s.charging&&s.charge>=c.critical?'critical':s.charging?'charging':'ready';node.querySelector('em').style.left=(c.critical/c.maxCharge*100)+'%';for(const id of ['runner-jump','runner-boost','runner-fire'])document.getElementById(id).disabled=s.stunned||this.isPaused();node.setAttribute('aria-valuenow',String(Math.round(s.charge/c.maxCharge*100)));document.getElementById('runner-critical-fill').style.width=(s.charge/c.maxCharge*100)+'%';document.getElementById('runner-critical-status').textContent=text;const button=document.getElementById('runner-critical');button.disabled=s.stunned||(!s.charging&&s.cooldown>0)||this.isPaused();button.textContent=s.charging?'RELEASE!':s.stunned?'STUNNED':s.cooldown>0?'MASS '+s.cooldown.toFixed(1)+'s':'HOLD MASS';}

 tryStun(){
  if(!VOLT_OVERLOAD_ENABLED||this.critical.stunned||this.enabled===false||this.welder.active||this.stunCooldown>0||this.energy.amount<VOLT_STUN.cost||this.dash.active)return false;
  const robot=this.getRobot();if(!robot?.combatUnit?.alive)return false;
  const from=new THREE.Vector3(this.motion.position.x,this.motion.position.y,this.motion.position.z).addScaledVector(this.bodyUp,1.65),target=robot.aimPoint(from);if(from.distanceTo(target)>VOLT_STUN.range)return false;
  const hit=this.traceAim(from,target,{allied:true});if(hit?.unit!==robot.combatUnit)return false;
  if(!this.onStun(hit,from,target))return false;
  this.energy.spend(VOLT_STUN.cost);sfx.play('voltShock',{at:from,volume:1,priority:true});this.stunCooldown=VOLT_STUN.cooldown;this.stunFlash=.35;this.stunShots++;this.stunTarget=new THREE.Vector3(hit.point.x,hit.point.y,hit.point.z);this.charge.cancel();this.playerBeam.cancel();this.damageClock=0;this.pulse=0;return true;
 }
 pose(dt){
  const p=this.motion.position,b=this.basis(),g=this.motion.glideOffset?.()||{x:0,y:0,z:0};this.root.position.set(p.x+g.x,p.y+g.y,p.z+g.z);this.bodyUp.copy(b.normal);let forward=b.forward;
  if(this.motion.mode!=='wall'&&(this.active||!this.firing&&!this.charging)&&Math.hypot(this.motion.velocity.x,this.motion.velocity.z)>.2)forward=new THREE.Vector3(this.motion.velocity.x,0,this.motion.velocity.z).normalize().addScaledVector(b.normal,-new THREE.Vector3(this.motion.velocity.x,0,this.motion.velocity.z).normalize().dot(b.normal)).normalize();
  const right=new THREE.Vector3().crossVectors(b.normal,forward).normalize(),matrix=new THREE.Matrix4().makeBasis(right,b.normal,forward);this.root.quaternion.slerp(new THREE.Quaternion().setFromRotationMatrix(matrix),dt?1-Math.exp(-14*dt):1);
  this.bodyForward.copy(forward);this.animator.update(dt,this.motion,this.firing||this.charging);if(this.character){let clip=this.motion.mode==='air'?(this.motion.velocity.y>1?'Jump':'Fall'):this.motion.speed>.6?'Run':'Idle';if(clip==='Run'&&!this.active&&(this.firing||this.charging)){const localVelocity=new THREE.Vector3(this.motion.velocity.x,this.motion.velocity.y,this.motion.velocity.z).applyQuaternion(this.root.quaternion.clone().invert());if(localVelocity.z< -Math.abs(localVelocity.x)*.7)clip='RunBack';else if(Math.abs(localVelocity.x)>Math.abs(localVelocity.z)*1.25)clip=localVelocity.x<0?'RunLeft':'RunRight';}this.character.update(clip,dt,{rate:clip.startsWith('Run')?THREE.MathUtils.clamp(this.motion.speed/4.5,.8,2.4):1});}
  if(this.active)this.hurt.applyPose();
  this.lookPose.update(dt,{root:this.root,normal:b.normal,direction:this.aimDirection(),character:this.character,nodes:this.nodes,enabled:this.active&&!this.dash.active});
 }
 // A powerful hit knocks him down: abilities stop, input is ignored and the ragdoll owns the body until he is up.
 knockdown(velocity){if(this.enabled===false||this.dash.active||!this.ragdoll.character)return false;if(this.ragdoll.immune)return 'immune';
  this.storm.cancelCast();this.welder.cancel();this.charge.cancel();this.playerBeam.cancel();this.critical.cancel();this.thunder.reset();this.thunderFX?.reset();this.fx.clear();this.clearWeldInput();
  this.firing=this.charging=false;this.stunPending=this.dashPending=this.jumpPending=this.thunderPending=false;this.dashRequestRemaining=0;this.attackMovementLocked=false;
  this.motion.knockback=null;this.motion.velocity={x:0,y:0,z:0};this.root.visible=true;return this.ragdoll.start(velocity);}
 // City Liberation Loadout: only the equipped abilities respond; the others' inputs and buttons are disabled.
 // Straight-line Momentum (speed and faster charge) is the Rush Momentum passive: only active when it is equipped (no loadout: legacy, always on).
 hasRushMomentum(){const L=this.liberation?.loadout;return !L||L.has('rush-momentum');}
 allows(id){return !this.liberation?.loadout||this.liberation.loadout.allows(id);}
 gateLoadout(){const L=this.liberation?.loadout,signature=L?[...L.equipped].join():'';
  if(L){if(!L.allows('sky-strike'))this.strikePending=false;if(!L.allows('ball-lightning'))this.orbPending=false;if(!L.allows('thunder-punch'))this.thunderPending=false;if(!L.allows('volt-bomb'))this.bombPending=false;if(!L.allows('charged-orb')&&this.orbHold)this.orbHold=null;}
  if(signature===this.loadoutHud)return;this.loadoutHud=signature;
  for(const el of document.querySelectorAll('.volt-hotkeys [data-loadout-ability]'))el.hidden=!!L&&!L.allows(el.dataset.loadoutAbility);
  for(const [id,ability,alt] of [['runner-fire','lightning-beam','charged-orb'],['runner-welder','welding-beam'],['runner-orb','ball-lightning'],['runner-strike','sky-strike'],['runner-thunder','thunder-punch']]){const button=document.getElementById(id);if(button)button.hidden=!!L&&!L.allows(ability)&&!(alt&&L.allows(alt));}
  const storm=document.getElementById('runner-storm-panel');if(storm)storm.hidden=!!L&&!L.allows('ball-lightning')&&!L.allows('sky-strike');}
 ragdollStep(dt){const s=this.ragdoll.update(dt);if(!s)return;const m=this.motion;Object.assign(m.position,{x:s.position.x,y:s.position.y,z:s.position.z});
  m.velocity={x:0,y:0,z:0};m.speed=0;m.knockback=null;m.support=null;m.normal={x:0,y:1,z:0};m.mode='air';
  if(s.done){m.yaw=s.yaw;if(!this.active)this.yaw=s.yaw;}}
 receiveEyeHit(point,power){if(this.dash.active)return;if(this.onLiberationHit?.(power)===false)return false;this.eyeHits=(this.eyeHits||0)+1;this.eyeHitSeconds=.32;if(this.active)this.hurt.hit();}
 // The wall camera (low, pushed out from the face) and the ground camera blend through `camWall` (0..1) instead of switching, so
 // topping a wall never throws the camera forward into Volt's back.
 cameraFocus(){
  const w=this.camWall??(this.motion.mode==='wall'?1:0),target=this.root.position.clone();
  target.y+=1.65-w*1;
  // The glide may leave the drawn body below the roof he just topped; the focus never sinks into that surface (an aim point inside stone makes every camera trace hit at zero distance and slams the camera onto him).
  target.y=Math.max(target.y,this.motion.position.y+1.25);
  if(w>.001){const n=this.camNormal||this.motion.normal;target.x+=n.x*1.25*w;target.y+=n.y*1.25*w;target.z+=n.z*1.25*w;}
  return target;
 }
 updateCamera(dt=1/60,snap=false){if(!this.active)return;const onWall=this.motion.mode==='wall';if(onWall)this.camNormal={x:this.motion.normal.x,y:this.motion.normal.y,z:this.motion.normal.z};this.camWall=snap||this.camWall==null?(onWall?1:0):this.camWall+((onWall?1:0)-this.camWall)*(1-Math.exp(-4.5*dt));const w=this.camWall,blending=w>.02&&w<.98||!!this.motion.glide,up=new THREE.Vector3(0,1,0),base=new THREE.Vector3(Math.sin(this.yaw),0,Math.cos(this.yaw)),side=new THREE.Vector3().crossVectors(up,base).normalize(),target=this.cameraFocus();let desired=target.clone().addScaledVector(base,-5.8).addScaledVector(side,HERO_CAMERA.lateralOffset).addScaledVector(up,(2.7-w*1.02)*HERO_CAMERA.heightMultiplier-(1.65-w)); // Apply the compounded height increase to total elevation above the feet.
  // An obstructed camera first tries to rise over the obstruction (the lip of the roof Volt is climbing onto), and only pulls in
  // toward him if no height clears it, so topping a wall lifts the camera instead of slamming it into his back.
  const safe=position=>{let hit=this.traceAim(target,position,{sectionsOnly:true});
   if(hit)for(const lift of [1.5,3,4.5,6,8]){const raised=position.clone();raised.y+=lift;if(!this.traceAim(target,raised,{sectionsOnly:true})){position.copy(raised);hit=null;break;}}
   if(hit){const away=position.clone().sub(target).normalize();position.set(hit.point.x,hit.point.y,hit.point.z).addScaledVector(away,-.32);}position.y=Math.max(terrainHeight(position.x,position.z)+.4,position.y);return position;};desired.sub(target).multiplyScalar(1+WALL_ZOOM_OUT*w).add(target); // wall running pulls the camera back (eased in with the wall blend)
  desired=safe(pitchHeroBoom(desired,target,base,this.pitch,{downStart:HERO_CAMERA.defaultPitch}));const next=this.camera.position.clone().lerp(desired,snap?1:1-Math.exp(-(blending?7:16)*dt));this.camera.position.copy(safe(next));this.camera.up.copy(up);this.cameraUp.copy(up);if(this.critical.stunned&&this.massFX.burstAge<.25){this.camera.position.x+=Math.sin(this.time*93)*.05;this.camera.position.y+=Math.cos(this.time*81)*.035;}this.cameraDirection.copy(this.aimDirection());this.camera.lookAt(this.camera.position.clone().addScaledVector(this.cameraDirection,30));document.getElementById('runner-speed').textContent=Math.round(this.motion.speed*3.6)+' km/h';document.getElementById('runner-surface').textContent=this.isPaused()?'SIMULATION PAUSED':this.critical.stunned?'CRITICAL MASS BACKLASH':this.motion.mode==='wall'?'WALL RUN':this.motion.mode==='air'?'FALLING / JUMPING':'GROUND / ROOFTOP';const dashButton=document.getElementById('runner-dash');dashButton.disabled=this.critical.stunned||(!this.dash.active&&(this.dash.cooldown>0||this.motion.mode!=='ground'))||this.isPaused();dashButton.textContent=this.dash.active?'RELEASE TO STOP':this.dash.cooldown>0?'DASH '+this.dash.cooldown.toFixed(1)+'s':this.motion.mode!=='ground'?'GROUND DASH':'HOLD DASH';dashButton.classList.toggle('active',!!this.dash.active);document.getElementById('runner-defense-binding').textContent=this.dash.active?'RELEASE TO STOP':this.dash.cooldown>0?'DASH · '+this.dash.cooldown.toFixed(1)+'s':this.motion.mode!=='ground'?'DASH · GROUND ONLY':'HOLD RESCUE DASH';this.updateEnergyHud();}
 updateEnergyHud(){const e0=a=>a>=THUNDER_PUNCH.cost?'HOLD '+(controls.labelOf(this.liberation?.loadout?.loadout,'thunder-punch')||'RIGHT-CLICK').toUpperCase():'NEEDS '+THUNDER_PUNCH.cost;const welder=document.getElementById('runner-welder');welder.disabled=this.critical.stunned||!this.energy.beamReady||!!this.dash.active||this.isPaused();welder.textContent=this.welder.active?'SHOCKING':!this.energy.beamReady?'SHOCK · CHARGE':'HOLD SHOCK';welder.classList.toggle('active',this.welder.active);welder.setAttribute('aria-pressed',String(this.welder.active));document.getElementById('runner-welder-binding').textContent='HOLD SHOCK · '+WELDING_BEAM.range+' M';const stun=document.getElementById('runner-stun');stun.disabled=this.critical.stunned||this.stunCooldown>0||this.energy.amount<VOLT_STUN.cost||this.isPaused();stun.textContent=this.stunCooldown>0?'STUN '+this.stunCooldown.toFixed(1)+'s':this.energy.amount<VOLT_STUN.cost?'STUN · 50':'STUN · Q';stun.classList.toggle('ready',!stun.disabled);const e=this.energy,primaryReady=e.beamReady,meter=document.getElementById('runner-energy-meter');{const held=this.thunder.holding?this.thunder.hold.spent:0,pm=document.getElementById('runner-punch-meter');if(pm){const pct=Math.min(100,held);document.getElementById('runner-punch-fill').style.width=pct+'%';pm.setAttribute('aria-valuenow',String(Math.round(pct)));pm.classList.toggle('is-charging',held>0);pm.classList.toggle('is-full',held>=THUNDER_PUNCH.fullCharge-.5);document.getElementById('runner-punch-value').textContent=held>0?Math.floor(held)+' / 100':e0(this.energy.amount);}}meter.setAttribute('aria-valuenow',String(Math.round(e.amount)));document.getElementById('runner-energy-fill').style.width=e.amount+'%';meter.classList.toggle('is-overcharged',e.amount>75);meter.classList.toggle('is-full',e.amount>=99.5);meter.classList.toggle('is-surging',this.active&&this.momentum.surging);document.getElementById('runner-energy-value').textContent=Math.floor(e.amount+1e-7)+' / 100';document.getElementById('runner-energy-status').textContent=this.active?(primaryReady?`HOLD FIRE · ${RUNNER_ENERGY.beamDrainPerSecond} CHARGE / S`:'RUN TO CHARGE · HOLD FIRE'):(e.ready?`CPU BEAM READY · ${RUNNER_ENERGY.attackCost} PER BURST`:'CPU RECHARGING');if(this.welder.active)document.getElementById('runner-energy-status').textContent='SHOCKING · '+WELDING_BEAM.drainPerSecond+' CHARGE / S';meter.classList.toggle('ready',this.active?primaryReady:e.ready);meter.classList.toggle('ready-pulse',this.energyReadySeconds>0);const fire=document.getElementById('runner-fire');fire.classList.toggle('needs-energy',!primaryReady&&!this.firing);fire.setAttribute('aria-label',primaryReady?`Hold for rapid lightning bolts: about ${RUNNER_ENERGY.beamDrainPerSecond} charge per second`:'Run to build charge, then hold FIRE');}
 diagnostics(){return{attackMovementLocked:!!this.attackMovementLocked,storm:{...this.storm.diagnostics(),effects:this.stormFX.diagnostics()},criticalMass:{...this.critical.diagnostics(),effects:this.massFX.diagnostics()},inputMode:inputMode.mode,mouseLocked:document.pointerLockElement===this.canvas,stun:{cooldown:this.stunCooldown,shots:this.stunShots,cost:VOLT_STUN.cost,flash:this.stunFlash},energy:this.energy.diagnostics(),enabled:this.enabled!==false,active:this.active,controller:this.active?'player':'cpu',cpu:this.ai.diagnostics(),animation:this.animator.diagnostics(),lookPose:this.lookPose.diagnostics(),name:'Volt Rush',hurt:this.hurt.diagnostics(),eyeHits:this.eyeHits||0,eyeHitSeconds:this.eyeHitSeconds||0,...this.motion.diagnostics(),yaw:this.yaw,pitch:this.pitch,cameraFollow:this.heading.diagnostics(),wallYaw:this.wallYaw,input:{move:{...this.stick}},preferences:{...this.preferences},aimAssist:this.assistedAim?{id:this.assistedAim.id,kind:this.assistedAim.kind,angleDegrees:this.assistedAim.angle*180/Math.PI}:null,feedback:this.feedback.diagnostics(),boost:this.boost,charging:this.charging,charge:this.active?this.playerBeam.diagnostics():this.charge.diagnostics(),beam:this.playerBeam.diagnostics(),firing:this.firing,damage:this.damage,ticks:this.ticks,lastHit:this.lastHit,triangles:this.character?1256:this.spec.triangles,character:this.character?.diagnostics(),welder:this.welder.diagnostics(),dash:{...this.dash.diagnostics(),held:this.dashHeld},electricity:this.fx.diagnostics()};}
}
