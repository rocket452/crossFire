import {KageCombatFX,poseKageArt} from './kage-combat-fx.js?v=kage-fx-1';
import {sfx} from './sfx.js?v=flare-1';
import {juice} from './juice.js?v=flare-1';
import {pitchHeroBoom,heroViewDirection,LookFilter} from './hero-camera.js?v=r378x';
import {KunaiMarks,KUNAI_MARKS_REQUIRED} from './kunai-marks.js?v=flare-1';
import {LaserShuriken} from './laser-shuriken.js?v=flare-1';
import {HERO_CAMERA} from './hero-camera-config.js?v=r378x';
import {KageSmoke,guardHeroInSmoke} from './kage-smoke.js?v=r378x';
import {KageBombs} from './kage-bombs.js?v=r378x';
import {KAGE_BOMB_ABILITIES_ENABLED} from './kage-ability-config.js?v=r378x';
import {KageAttacks,kageHitPower} from './kage-attacks.js?v=flare-1';
import {ChargedShuriken} from './charged-shuriken.js?v=r378x';
import {ShurikenWorld} from './shuriken-world.js?v=r378x';
import {ShurikenEffects} from './shuriken-effects.js?v=flare-1';
import {KageGlitch} from './kage-glitch.js?v=r378x';
import {KageTearField} from './kage-tears.js?v=r378x';
import {ThousandCuts} from './kage-thousand-cuts.js?v=kage-fx-1';
import {ShadowLegion} from './kage-shadow-legion.js?v=kage-fx-1';
import {KageDashCut} from './kage-dash-cut.js?v=kage-fx-1';
import {traceImpact} from './combat-collision.js?v=npc-1';
import {HeroHurt} from './hero-hurt.js?v=r378x';
import {HeroRagdoll} from './hero-ragdoll.js?v=r378x';
import * as THREE from './vendor/three.module.js';
import {HumanoidCharacter} from './humanoid-character.js?v=r378x';
import {NinjaMotion,NINJA} from './ninja-motion.js?v=flare-1';
import {useKageSprint} from './kage-sprint.js?v=r378x';
import {fixKageElbows} from './kage-elbow.js?v=r378x';
import {swingArms} from './kage-arm-swing.js?v=r378x';
// Which animation drives Kage's forward run: 'pack' (Explosive LLC Unarmed-Run-Forward, arm swing remapped) or 'ual1-sprint'.
const KAGE_RUN='pack';
import {terrainHeight} from './runner-motion.js?v=feedback1';
import {TouchStick} from './touch-stick.js?v=r378x';
import {inputMode} from './input-mode.js?v=r378x';
const UP=new THREE.Vector3(0,1,0),Z=new THREE.Vector3(0,0,1),$=id=>document.getElementById(id);
export class NinjaHero {
 constructor({scene,model,shurikenModel=null,kunaiModel=null,camera,controls,canvas,shurikenConfig,legacyShuriken=false,isTeleportHazard=()=>false,hasBackstabDash=()=>false,hasExtraAirJump=()=>false,getSections,traceWorld,onHit,getRobot,getDashEnemies=()=>[],getMissile=()=>null,getAttackThreats=()=>[],getSmokeThreats=()=>[],redirect=()=>null,isPaused,onEnter=()=>{},onExit=()=>{}}){
  Object.assign(this,{scene,kunaiModel,camera,controls,canvas,getSections,traceWorld,onHit,getRobot,getDashEnemies,getMissile,getAttackThreats,getSmokeThreats,legacyShuriken,redirect,isPaused,onEnter,onExit});
  this.root=new THREE.Group();this.root.name='Kage / Shadow Ninja';scene.add(this.root);this.visual=new THREE.Group();this.visual.position.y=0;this.somersaultPivot=new THREE.Group();this.somersaultPivot.position.y=1.1;this.root.add(this.somersaultPivot);this.somersaultPivot.add(this.visual);this.ragdoll=new HeroRagdoll(null,this.root);
  this.appearances=new Map();this.bodyUp=UP.clone();this.velocity=new THREE.Vector3();
  this.motion=new NinjaMotion({hasExtraAirJump,sweep:(a,b,grounded)=>this.traceDash(a,b,grounded),onHit:hit=>{
   if(hit.point)this.artFX.slice(hit.point,-.72,.78);
   return this.shuriken.dashStrike(hit)??this.hit(hit,NINJA.dashDamage,'ninja-dash');
  },onDashEnd:p=>{this.shuriken.crosscutTarget=null;this.burst(p,12);}});this.keys=new Set();this.active=false;this.hud=$('ninja-hud');this.dashResetNotice=document.createElement('div');this.dashResetNotice.id='ninja-dash-reset';this.dashResetNotice.hidden=true;this.dashResetNotice.setAttribute('role','status');this.dashResetNotice.setAttribute('aria-live','polite');this.dashResetNotice.innerHTML='<b>ϟ DASH RESET</b><span></span>';this.hud.append(this.dashResetNotice);this.viewer=document.querySelector('.viewer');
  this.vfx=new THREE.Group();scene.add(this.vfx);
  // Digital-glitch energy on dashes, teleports, attacks and afterimages (kage-glitch.js); it replaces the old cyan
  // dash ring and box trail.
  this.artFX=new KageCombatFX(scene);this.tears=new KageTearField(scene);this.dashTear=null;this.dashCut=new KageDashCut(scene);this.glitch=new KageGlitch(scene);this.dummy=new THREE.Object3D();this.silver=new THREE.MeshStandardMaterial({color:'#d7e7e8',metalness:.8,roughness:.28,emissive:'#7ddbd2',emissiveIntensity:.22});this.red=new THREE.MeshStandardMaterial({color:'#ba344c',roughness:.7});this.dark=new THREE.MeshStandardMaterial({color:'#13222b',roughness:.8});this.glow=new THREE.MeshBasicMaterial({color:'#9fffee',toneMapped:false,transparent:true,opacity:.7,depthWrite:false,blending:THREE.AdditiveBlending});
  this.shurikenSource=shurikenModel?'original':'procedural';
  if(shurikenModel){shurikenModel.scene.updateMatrixWorld(true);let mesh;shurikenModel.scene.traverse(o=>{if(o.isMesh)mesh=o;});if(!mesh)throw Error('Shuriken mesh missing');this.starGeometry=mesh.geometry.clone().applyMatrix4(mesh.matrixWorld);if(!this.starGeometry.attributes.normal)this.starGeometry.computeVertexNormals();}else{const star=new THREE.Shape();for(let i=0;i<16;i++){const a=i*Math.PI/8,r=i%4===0?.30:i%2?.075:.14;i?star.lineTo(Math.cos(a)*r,Math.sin(a)*r):star.moveTo(Math.cos(a)*r,Math.sin(a)*r);}star.closePath();this.starGeometry=new THREE.ExtrudeGeometry(star,{depth:.025,bevelEnabled:false});this.starGeometry.translate(0,0,-.0125);this.starGeometry.scale(NINJA.shurikenScale,NINJA.shurikenScale,NINJA.shurikenScale);}
  this.starGeometry.scale(shurikenConfig.feedback.shurikenVisualScale,shurikenConfig.feedback.shurikenVisualScale,shurikenConfig.feedback.shurikenVisualScale);
  this.stars=new THREE.InstancedMesh(this.starGeometry,this.silver,NINJA.maxProjectiles);this.stars.frustumCulled=false;this.vfx.add(this.stars);this.puffGeometry=new THREE.IcosahedronGeometry(1,0);this.sparks=new THREE.InstancedMesh(this.puffGeometry,this.glow,120);this.sparks.frustumCulled=false;this.vfx.add(this.sparks);this.trails=new THREE.InstancedMesh(new THREE.BoxGeometry(1,1,1),this.glow,32);this.trails.frustumCulled=false;this.vfx.add(this.trails);
  this.slash=new THREE.Mesh(new THREE.TorusGeometry(1,.055,4,26,Math.PI*1.6),this.glow);this.vfx.add(this.slash);this.useAppearance(model);this.shurikenConfig=shurikenConfig;this.shurikenWorld=new ShurikenWorld(shurikenConfig,{getSections,getEnemies:getDashEnemies,getBounds:()=>this.motion.body.bounds,isHazard:isTeleportHazard,traceThreat:(a,b,r)=>{const hit=traceWorld(a,b,{allied:true,radius:r,moving:true});return hit?.missile||hit?.orb?hit:null;}});this.shurikenEffects=new ShurikenEffects(this,shurikenConfig);this.shuriken=new ChargedShuriken(shurikenConfig,{world:this.shurikenWorld,origin:()=>this.character.hand('R'),aim:()=>this.aim(),hit:(h,p,k)=>this.hit(h,p,k),teleport:(point,config)=>this.arrive(point,config),event:e=>{
   this.shurikenEffects.event(e);
   if(e.type==='backstab'&&this.active&&hasBackstabDash()){
    this.motion.backstabDashReady=true;
    this.showDashReset('BACKSTAB DASH · EXTRA DASH READY');
   }
  }});
  this.kunaiMarks=legacyShuriken?null:new KunaiMarks(this);
  this.laserStar=new LaserShuriken(this,shurikenConfig.laserStar);
  this.attacks=new KageAttacks(this,shurikenConfig);
  this.ultimate=legacyShuriken?null:new ThousandCuts(this);
  this.legion=legacyShuriken?null:new ShadowLegion(this);   // Shadow Legion ultimate (hold X); only acts when equipped
  this.attacks.panel.insertAdjacentHTML('beforeend','<span data-laser>DIGITAL SHURIKEN · RMB / G</span>');
  if(this.ultimate)this.attacks.panel.insertAdjacentHTML('beforeend','<span data-ultimate>THOUSAND CUTS</span>');
  if(KAGE_BOMB_ABILITIES_ENABLED)this.attacks.panel.insertAdjacentHTML('beforeend','<span data-bomb>BOMB READY · C</span><span data-smoke>SMOKE READY · V</span>');
  const projectileOptions={world:this.shurikenWorld,origin:()=>this.character.hand('R'),aim:()=>this.aim(),velocity:()=>this.velocity,redirect};
  this.bombs=new KageBombs(scene,shurikenConfig.bomb,{
   ...projectileOptions,canThrow:()=>KAGE_BOMB_ABILITIES_ENABLED,
   units:()=>this.getDashEnemies(),missiles:()=>this.getAttackThreats(),hit:(hit,power,kind)=>this.hit(hit,power,kind),
   onThrow:()=>{if(shurikenConfig.feedback.sound!==false)sfx.play('starThrow',{at:this.character.hand('R')});this.throwPose=.25;this.shurikenEffects.tone(shurikenConfig.feedback.throwHz);this.glitch?.attack('throw',this.character.hand('R'),this.aim()?.clone().sub(this.character.hand('R')).normalize());}
  });
  this.smoke=new KageSmoke(scene,shurikenConfig.smoke,{
   canDeploy:()=>KAGE_BOMB_ABILITIES_ENABLED&&this.enabled!==false,
   ground:p=>{const from=p.clone().addScaledVector(UP,.5),to=new THREE.Vector3(p.x,terrainHeight(p.x,p.z)-.5,p.z),hit=this.shurikenWorld.solid(from,to);return hit&&this.shurikenWorld.normal(hit).y>.65?new THREE.Vector3().copy(hit.point).addScaledVector(UP,.03):null;},
   onDeploy:()=>this.shurikenEffects.tone(160)
  });
  this.smokeBombs=new KageBombs(scene,{...shurikenConfig.bomb,cooldown:this.smoke.config.cooldown,maxActive:1,lifetime:this.smoke.config.projectileFuseSeconds},{
   ...projectileOptions,variant:'smoke',expireDetonates:true,
   canThrow:()=>this.smoke.canDeploy()&&this.smoke.cooldown<=0&&this.smoke.domes.length<this.smoke.config.maxActive,
   onDetonate:b=>this.smoke.deploy(b.position,{reserved:true}),
   onThrow:()=>{this.smoke.cooldown=this.smoke.config.cooldown;this.throwPose=.3;this.shurikenEffects.tone(shurikenConfig.feedback.throwHz);}
  });
  guardHeroInSmoke(this,()=>this.smoke);
  this.reset();this.bindInput();
 }
 throwSmoke(atFeet=false){return this.smokeBombs.throw(atFeet?{aim:this.character.hand('R').addScaledVector(UP,-5)}:{});}
 art(parent,geometry,material,position){const m=new THREE.Mesh(geometry,material);m.position.set(...position);m.castShadow=true;parent.add(m);return m;}
 useAppearance(model){
  this.model=model;   // Shadow Legion clones are built from the same model
  let next=this.appearances.get(model);
  if(next&&next.character===this.character)return;
  if(this.character){
   this.hurt.clear();
   this.character.root.removeFromParent();
  }
  if(!next){
   // Proportions sit 20% of the way from the original Kage (2.25m, 1.30x wide) toward Volt Rush (2.59m, 1x).
   if(model.scene.userData.character?.textured)fixKageElbows(model); // the textured rig's elbow belongs at the ball beyond the white sleeve
   if(KAGE_RUN==='ual1-sprint')useKageSprint(model,{keepArms:false}); // forward run: the whole UAL1 sprint, arms included
   this.character=new HumanoidCharacter(model,{variant:'ninja',height:2.318});
   this.character.root.position.y=-1.1;
   // The Cyber Ninja body is widened; a textured model is built at its own proportions.
   if(this.character.nodes.B_KageScarf&&!this.character.metadata.textured)this.character.root.scale.set(1.24,1,1.24);
   this.buildArt();
   this.hurt=new HeroHurt(this.character,this.character.root);
   next={character:this.character,hurt:this.hurt,scarf:this.scarf,heldStar:this.heldStar,blade:this.blade};
   this.appearances.set(model,next);
  }
  Object.assign(this,next);
  this.visual.add(this.character.root);
  this.glitch?.attach(this.character);
  if(this.attacks){this.character.nodes.B_R_Hand.add(this.attacks.heldKunai);this.attacks.fitHeldKunai(this.character);}
  if(this.shuriken)this.pose(0,this.active?this.aim():null);
 }
 buildArt(){
  const armoredScarf=this.character.nodes.B_KageScarf;
  if(armoredScarf)this.scarf=armoredScarf;
  else{
   const head=this.character.nodes.B_Head;this.art(head,new THREE.BoxGeometry(.40,.065,.38),this.red,[0,.18,0]);this.art(head,new THREE.BoxGeometry(.36,.17,.045),this.dark,[0,.035,.19]);
   for(const x of[-.095,.095])this.art(head,new THREE.BoxGeometry(.075,.026,.035),this.silver,[x,.145,.205]);
   this.scarf=new THREE.Group();this.scarf.position.set(-.13,.14,-.14);head.add(this.scarf);for(let i=0;i<2;i++)this.art(this.scarf,new THREE.BoxGeometry(.11,.035,.48-i*.12),this.red,[i*.13,-i*.08,-.25]);
  }
  this.heldStar=this.art(this.character.nodes.B_R_Hand,this.starGeometry,this.silver,[0,.035,.08]);this.heldStar.scale.setScalar(.7/NINJA.shurikenScale);
  // Slightly curved katana with a cyan energy edge that flares during the cut.
  const katana=new THREE.Shape();katana.moveTo(-.026,-.5);katana.quadraticCurveTo(-.03,.1,-.005,.52);katana.lineTo(.026,.38);katana.quadraticCurveTo(.03,-.05,.026,-.5);katana.closePath();
  const bladeGeometry=new THREE.ExtrudeGeometry(katana,{depth:.014,bevelEnabled:false});bladeGeometry.translate(0,0,-.007);
  this.blade=this.art(this.character.nodes.B_L_Hand,bladeGeometry,this.silver,[0,.44,.04]);this.blade.visible=false;
  const edgeShape=new THREE.Shape();edgeShape.moveTo(-.075,-.5);edgeShape.quadraticCurveTo(-.08,.1,-.01,.62);edgeShape.lineTo(.07,.4);edgeShape.quadraticCurveTo(.08,-.05,.075,-.5);edgeShape.closePath();
  const edge=new THREE.Mesh(new THREE.ShapeGeometry(edgeShape),new THREE.MeshBasicMaterial({color:'#66e6ff',transparent:true,opacity:.35,depthWrite:false,side:THREE.DoubleSide,blending:THREE.AdditiveBlending,toneMapped:false}));
  edge.renderOrder=6;this.blade.add(edge);this.blade.userData.edge=edge;
 }
 reset(){this.ultimate?.reset();this.legion?.reset();this.artFX.clear();this.tears?.reset();this.dashTear=null;this.dashFade=null;this.dashCut?.hide();if(this.active)this.exit();this.ragdoll.cancel();this.clearDashReset();this.dashResetNotices=0;this.kunaiMarks?.reset();this.shuriken?.reset();this.shurikenEffects?.reset();this.attacks?.reset();this.bombs?.reset();this.smokeBombs?.reset();this.smoke?.reset();this.hurt.reset();this.hitSeconds=0;this.motion.reset();this.character.reset();this.projectiles=[];this.particles=[];this.ribbons=[];this.throwTimer=0;this.throwPose=0;this.airTuck=0;this.somersault=0;this.wallPose=0;this.landing=0;this.landingStrength=0;this.shots=0;this.damage=0;this.kills=0;this.missileKills=0;this.hitCount=0;this.lastHit=null;this.eyeHits=0;this.time=0;this.aiJump=1;this.patrolIndex=0;this.yaw=Math.PI;this.pitch=HERO_CAMERA.defaultPitch;this.clearInput();this.stars.count=this.sparks.count=this.trails.count=0;this.glitch?.reset();this.slash.visible=false;this.visual.rotation.set(0,0,0);this.root.position.copy(new THREE.Vector3().copy(this.motion.position));this.root.visible=this.vfx.visible=this.enabled===true;this.pose(0,null);}
 setEnabled(value){this.enabled=!!value;this.reset();this.root.visible=this.vfx.visible=this.enabled;}
 // Ability buffering: a key held while its ability recharges fires the moment it is ready.
 bufferHeldAbilities(){const h=this.heldAbilityKeys;if(!h?.size)return;if(h.has('c')&&this.bombs.cooldown<=0)this.bombPending=true;if(h.has('v')&&this.smoke.cooldown<=0)this.smokePending=true;if(h.has('r')&&this.attacks?.slashCooldown<=0)this.slashPending=true;if(h.has('shift')&&this.motion.cooldown<=0&&!this.motion.active)this.dashPending=true;}
 clearInput(){this.laserStar?.reset();this.motion.fallingCut=null;this.shuriken?.cancelCharge();this.attacks?.cancelInput();this.heldLaser=this.tapLaser=this.heldShuriken=this.tapShuriken=this.slashPending=this.bombPending=this.smokePending=false;this.teleportPending=this.cancelStarPending=false;this.keys.clear();this.heldFire=false;this.tapFire=false;this.jumpPending=false;this.dashPending=false;this.lookPointer=null;this.moveStick?.reset();}
 locked(){return document.pointerLockElement===this.canvas;}
 canInput(){return this.active&&!this.ultimate?.active&&!this.isPaused()&&!document.querySelector('dialog[open]')&&(!inputMode.desktop||this.locked());}
 bindInput(){
  $('play-ninja').onclick=()=>this.enter();document.querySelectorAll('[data-play-ninja]').forEach(b=>b.onclick=()=>this.enter());$('exit-ninja').onclick=()=>this.exit();$('ninja-debug').onclick=()=>{this.shurikenEffects.debug=!this.shurikenEffects.debug;};$('ninja-fullscreen').onclick=()=>$('fullscreen').click();
  for(const id of ['ninja-shuriken','ninja-cancel','ninja-debug'])$(id).hidden=!this.legacyShuriken;
  for(const el of document.querySelectorAll('[data-legacy-shuriken]'))el.hidden=!this.legacyShuriken;
  this.moveStick=new TouchStick($('ninja-stick'),$('ninja-thumb'),{enabled:()=>this.canInput()});
  const look=(x,y)=>{this.yaw-=x*.005;this.pitch=THREE.MathUtils.clamp(this.pitch-y*.004,-1.35,1.35);};
  const actionKeys=['w','a','s','d',' ','shift','f','g','r','arrowup','arrowdown','arrowleft','arrowright'];
  if(this.legacyShuriken)actionKeys.push('e');
  const actionButtons=[['ninja-jump','jumpPending'],['ninja-dash','dashPending'],['ninja-slash','slashPending']];
  if(KAGE_BOMB_ABILITIES_ENABLED){
   actionKeys.push('c',this.smoke.config.key);
   actionButtons.push(['ninja-bomb','bombPending'],['ninja-smoke','smokePending']);
   for(const id of ['ninja-bomb','ninja-smoke','kage-smoke-help','ninja-bomb-binding','ninja-smoke-binding'])$(id).hidden=false;
  }
  this.heldAbilityKeys=new Set();window.addEventListener('keydown',e=>{if(this.active)this.heldAbilityKeys.add(e.key.toLowerCase());},true);window.addEventListener('keyup',e=>this.heldAbilityKeys.delete(e.key.toLowerCase()),true);window.addEventListener('blur',()=>this.heldAbilityKeys.clear());
  window.addEventListener('keydown',e=>{if(!this.active||document.querySelector('dialog[open]')||['INPUT','TEXTAREA','SELECT'].includes(e.target.tagName))return;const k=e.key.toLowerCase();if(k==='escape'){e.preventDefault();if(this.locked())document.exitPointerLock();else this.exit();return;}if(!this.canInput())return;if(!e.repeat)this.blockedKey(k);if(this.ultimate&&!e.repeat){if(k===this.ultimate.config.key){e.preventDefault();if(!this.legion?.equipped())this.ultimate.pending=true;}else if(this.ultimate.config.debugKeys&&k===this.ultimate.config.debugKey){e.preventDefault();this.ultimate.debugMarkAll();}}if(k===this.shurikenConfig.input.teleportKey&&!e.repeat){e.preventDefault();this.teleportPending=true;}if(this.legacyShuriken&&k===this.shurikenConfig.input.cancelKey&&!e.repeat){e.preventDefault();this.cancelStarPending=true;}if(this.legacyShuriken&&e.code===this.shurikenConfig.input.debugKey&&!e.repeat){e.preventDefault();this.shurikenEffects.debug=!this.shurikenEffects.debug;}if(actionKeys.includes(k)){e.preventDefault();this.keys.add(k);if(k===' '&&!e.repeat)this.jumpPending=true;if(k==='shift'&&!e.repeat)this.dashPending=true;if(k==='f'&&!e.repeat)this.tapFire=true;if(k==='g'&&!e.repeat)this.tapLaser=true;if(k==='e'&&!e.repeat)this.tapShuriken=true;if(k==='r'&&!e.repeat)this.slashPending=true;if(KAGE_BOMB_ABILITIES_ENABLED&&!e.repeat){if(k==='c')this.bombPending=true;if(k===this.smoke.config.key)this.smokePending=true;}}});
  window.addEventListener('keyup',e=>this.keys.delete(e.key.toLowerCase()));window.addEventListener('blur',()=>{this.clearInput();if(this.active&&this.locked())document.exitPointerLock();});document.addEventListener('visibilitychange',()=>{if(document.hidden)this.clearInput();});
  document.addEventListener('pointerlockchange',()=>{if(this.active){if(!this.locked()&&!this.liberation?.run.upgradePending)this.clearInput();this.updateHUD();}});inputMode.subscribe(()=>{if(this.active){this.clearInput();if(!inputMode.desktop&&this.locked())document.exitPointerLock();this.updateHUD();}});
  this.canvas.addEventListener('contextmenu',e=>{if(this.active)e.preventDefault();});this.canvas.addEventListener('mousedown',e=>{if(!this.active||!inputMode.desktop||this.isPaused()||document.querySelector('dialog[open]'))return;if(!this.locked()){if(e.button===0)this.requestLock();return;}if(e.button===0){this.shurikenEffects.unlock();this.heldFire=true;this.tapFire=true;}if(e.button===2){e.preventDefault();this.shurikenEffects.unlock();this.heldLaser=true;this.tapLaser=true;}});window.addEventListener('mouseup',e=>{if(e.button===0)this.heldFire=false;if(e.button===2)this.heldLaser=false;});window.addEventListener('mousemove',e=>{if(this.canInput()&&inputMode.desktop&&(this.lookFilter??=new LookFilter()).accept(e.movementX,e.movementY))look(e.movementX,e.movementY);});
  this.canvas.addEventListener('pointerdown',e=>{if(!this.active||inputMode.desktop||this.isPaused())return;this.lookPointer={id:e.pointerId,x:e.clientX,y:e.clientY};this.canvas.setPointerCapture(e.pointerId);});this.canvas.addEventListener('pointermove',e=>{const p=this.lookPointer;if(!p||p.id!==e.pointerId||!this.canInput())return;look(e.clientX-p.x,e.clientY-p.y);p.x=e.clientX;p.y=e.clientY;});for(const event of['pointerup','pointercancel','lostpointercapture'])this.canvas.addEventListener(event,e=>{if(this.lookPointer?.id===e.pointerId)this.lookPointer=null;});
  {const ult=$('ninja-ultimate');if(ult&&this.ultimate){const release=()=>{if(this.legion)this.legion.touchHeld=false;};ult.onpointerup=release;ult.onpointercancel=release;ult.onpointerleave=release;ult.onpointerdown=e=>{e.preventDefault();if(this.legion?.equipped()){this.legion.touchHeld=true;return;}if(this.canInput())this.ultimate.pending=true;};ult.onclick=e=>{if(e.detail===0&&this.canInput())this.ultimate.pending=true;};}}
  for(const[id,key]of actionButtons){$(id).onpointerdown=e=>{e.preventDefault();if(this.canInput())this[key]=true;};$(id).onclick=e=>{if(e.detail===0&&this.canInput())this[key]=true;};}
  for(const [id,flag]of[['ninja-teleport','teleportPending'],['ninja-cancel','cancelStarPending']]){const button=$(id);button.onpointerdown=e=>{e.preventDefault();if(this.canInput()){this.shurikenEffects.unlock();this[flag]=true;}};button.onclick=e=>{if(e.detail===0&&this.canInput())this[flag]=true;};}for(const[id,held,tap]of[['ninja-fire','heldFire','tapFire'],['ninja-laser','heldLaser','tapLaser'],['ninja-shuriken','heldShuriken','tapShuriken']]){const button=$(id);button.onpointerdown=e=>{if(!this.canInput())return;this.shurikenEffects.unlock();e.preventDefault();button.setPointerCapture(e.pointerId);this[held]=true;this[tap]=true;};for(const event of['pointerup','pointercancel','lostpointercapture'])button.addEventListener(event,()=>this[held]=false);button.onclick=e=>{if(e.detail===0&&this.canInput())this[tap]=true;};}
 }
 requestLock(){if(!this.active||!inputMode.desktop||this.isPaused()||document.querySelector('dialog[open]'))return;try{const result=this.canvas.requestPointerLock?.();result?.catch(()=>{});}catch{}this.canvas.focus({preventScroll:true});}
 enter({pitch=HERO_CAMERA.defaultPitch}={}){if(this.active||!this.enabled)return;this.onEnter();this.saved={position:this.camera.position.clone(),target:this.controls.target.clone(),fov:this.camera.fov,near:this.camera.near};this.active=true;this.pitch=pitch;this.shurikenEffects.unlock();this.clearInput();this.controls.enabled=false;this.viewer.classList.add('is-running','is-ninja');this.hud.hidden=false;this.camera.fov=65;this.camera.near=.08;this.camera.updateProjectionMatrix();this.updateCamera(1,true);this.updateHUD();this.requestLock();}
 exit(){if(!this.active)return;if(this.ultimate?.active)this.ultimate.finish('interrupted');this.legion?.dismiss();this.legion?.showBar(null);if(this.legion){this.legion.cast=0;this.legion.touchHeld=false;}this.kunaiMarks?.reset();this.clearDashReset();this.shuriken.cancelCharge();this.shuriken.stars=[];this.shuriken.anchor=null;this.shuriken.crosscutTarget=null;this.shurikenEffects.reset();this.hurt.clear();this.active=false;if(this.locked())document.exitPointerLock();this.clearInput();this.hud.hidden=true;this.viewer.classList.remove('is-running','is-ninja');this.controls.enabled=true;this.camera.position.copy(this.saved.position);this.controls.target.copy(this.saved.target);this.camera.fov=this.saved.fov;this.camera.near=this.saved.near;this.camera.up.copy(UP);this.camera.updateProjectionMatrix();this.controls.update();this.onExit();}
 cameraFocus(){return this.root.position.clone().addScaledVector(UP,1.65);}
 aimRay(){
  const dir=heroViewDirection(this.camera,this.cameraFocus(),this.yaw,this.pitch);
  return this.camera.position.clone().addScaledVector(dir,110);
 }
 aim(){const far=this.aimRay(),hit=this.traceWorld(this.camera.position,far,{allied:true});return hit?new THREE.Vector3().copy(hit.point):far;}
 dashSections(sections){const dash=this.motion.dash;if(!dash)return sections;dash.phasedSections??=new Set();for(const u of this.getDashEnemies())for(const s of u.entity?.sections||[])dash.phasedSections.add(s);return sections.filter(s=>!dash.phasedSections.has(s));}
 traceDash(a,b,grounded=false){let nearest=null;const rays=(grounded?[.85,1.55,2.25]:[.42,1.3,2]).map(y=>[new THREE.Vector3(a.x,a.y+y,a.z),new THREE.Vector3(b.x,b.y+y,b.z)]);
  const sections=this.dashSections(this.getSections?.()||[]);for(const[from,to]of rays){let hit=this.traceWorld(from,to,{allied:true,radius:.32,moving:true,ignoreEnemies:true});if(hit?.unit?.kind==='robot'||hit?.section&&!sections.includes(hit.section))hit=traceImpact(from,to,{sections,ground:false,radius:.32});if(hit&&(!nearest||hit.t<nearest.t))nearest=hit;}
  const contacts=[];for(const unit of this.getDashEnemies()){if(!unit.alive||unit.dashPhased||this.motion.dash?.hitUnits.has(unit))continue;let contact=null;for(const[from,to]of rays){const hit=traceImpact(from,to,{targets:[unit],ground:false,radius:.32+(this.liberation?.spree||0)*.25,movingTargets:true});if(hit&&(!contact||hit.t<contact.t))contact=hit;}if(contact&&contact.t<=(nearest?.t??1))contacts.push(contact);}
  contacts.sort((a,b)=>a.t-b.t);return nearest?{...nearest,contacts}:contacts.length?{blocking:false,t:1,contacts}:null;
 }
 hit(hit,power,kind){power=kageHitPower(hit,power,kind);if(this.ultimate)power=this.ultimate.marks.bonus(hit,power,kind);const result=this.onHit(hit,power,kind,this.active)||{damage:0,killed:false};if(this.ultimate){this.ultimate.marks.afterHit(hit,kind,result);if(result.killed&&!hit.missile&&kind!=='thousand-cuts')this.ultimate.onKill(hit.unit);}if(result.damage>0&&hit.point)this.glitch?.hit(hit.point);this.damage+=result.damage||0;this.hitCount++;this.lastHit=hit.missile?'missile':hit.unit?.kind||hit.kind;if(result.killed){if(hit.missile)this.missileKills++;else this.kills++;}this.burst(hit.point||this.root.position,kind==='ninja-dash'?22:7);return result;}
 burst(point,count=5){for(let i=0;i<count;i++){if(this.particles.length>=120)this.particles.shift();const a=i*2.399+this.time;this.particles.push({p:new THREE.Vector3().copy(point),v:new THREE.Vector3(Math.sin(a)*3,Math.cos(a*1.7)*2+1,Math.cos(a)*3),life:.35,max:.35});}}
 // Dash: a rip lies along the path he ran and stitches shut when he stops.
 updateTears(dt,time){
  const m=this.motion,tears=this.tears;if(!tears)return;
  if(m.active&&m.dash){
   const p=new THREE.Vector3(m.position.x,m.position.y+1,m.position.z);
   this.artFX.trail(this,m.dash.origin,m.position);
   if(!this.dashTear?.active){const o=m.dash.origin,start=new THREE.Vector3(o.x,o.y+1,o.z);tears.portal(new THREE.Vector3(o.x,o.y,o.z),this.camera,{hold:.35});this.dashTear=tears.open({a:start,b:p.clone().add(new THREE.Vector3(.01,0,.01)),side:new THREE.Vector3(0,.22,0),hold:true,openSeconds:.1,closeSeconds:.65});}
   else this.dashTear.setAxis(null,p);
  }else if(this.dashTear){this.artFX.end(this,m.position);this.dashTear.setAxis(null,new THREE.Vector3(m.position.x,m.position.y+1,m.position.z));this.dashTear.release();this.dashFade=this.dashTear;this.dashTear=null;tears.portal(new THREE.Vector3(m.position.x,m.position.y,m.position.z),this.camera,{hold:.3,height:1.1,width:.6});}
  tears.update(dt,time);
  {const t=this.dashTear||this.dashFade;if(t?.active)this.dashCut.set(t.a,t.b,t.openAmount(),time);else{this.dashCut.hide();this.dashFade=null;}}
 }
 arrive(point,config,faceOrigin=false){const from=new THREE.Vector3().copy(this.motion.position);this.glitch?.teleport(from,new THREE.Vector3().copy(point));this.tears?.portal(from.clone(),this.camera);this.tears?.portal(new THREE.Vector3().copy(point),this.camera,{hold:.55});const m=this.motion,body=m.body;m.dash=null;m.fallingCut=null;body.position={x:point.x,y:point.y,z:point.z};body.normal={x:0,y:1,z:0};const support=this.shurikenWorld.support(point);body.mode=support?'ground':'air';body.support=support?.section||null;body.departedSupportY=null;body.jumpBuffer=body.coyote=m.jumpBuffer=m.coyote=0;m.jumpRequested=false;m.wallKick=m.wallJumpLock=0;m.wallNormal=null;m.airAge=0;if(!config.preserveVelocity)body.velocity={x:0,y:0,z:0};if(config.refreshDash){const refreshed=m.cooldown>0;m.cooldown=0;if(refreshed)this.showDashReset('TELEPORT REFRESH · DASH AGAIN');}m.jumps=support?0:Math.max(1,m.jumps);this.root.position.copy(point);if(faceOrigin){
  const toward=from.clone().sub(point);
  if(Math.hypot(toward.x,toward.z)>.001)this.yaw=body.yaw=Math.atan2(toward.x,toward.z);
  this.pitch=0;
 }this.pose(0,null);this.updateCamera(1,true);return from;}
 throwAt(target){if(this.projectiles.length>=NINJA.maxProjectiles)return;const from=this.character.hand('R'),dir=target.clone().sub(from).normalize();if(this.shurikenConfig?.feedback?.sound!==false)sfx.play('starThrow',{at:from});this.projectiles.push({position:from.clone(),dir,age:0,life:NINJA.shurikenRange/NINJA.shurikenSpeed,owner:'kage',trailClock:0});this.lastThrowOrigin=from.toArray();this.shots++;if(this.active)juice.recoil(.3);}
 updateProjectiles(dt){for(let i=this.projectiles.length-1;i>=0;i--){const p=this.projectiles[i],to=p.position.clone().addScaledVector(p.dir,NINJA.shurikenSpeed*dt),transit=this.redirect(p,p.position,to);if(transit){p.position.copy(transit.position);p.dir.copy(transit.direction);}else{const hit=this.traceWorld(p.position,to,{allied:true,radius:NINJA.shurikenRadius,moving:true});if(hit){p.position.copy(hit.point);this.hit(hit,NINJA.shurikenDamage,'shuriken');p.life=0;}else p.position.copy(to);}p.age+=dt;p.life-=dt;p.trailClock-=dt;if(p.trailClock<=0&&p.life>0){this.particles.push({p:p.position.clone(),v:p.dir.clone().multiplyScalar(-1),life:.15,max:.15});p.trailClock=.045;if(this.particles.length>120)this.particles.shift();}if(p.life<=0)this.projectiles.splice(i,1);}}
 update(dt,time){
  if(!this.enabled)return;this.gateLoadout();this.ultimate?.step(dt);this.legion?.step(dt);if(this.ragdoll.active){this.clearInput();if(this.ultimate)this.ultimate.pending=false; /* nothing pressed while down is buffered */this.hurt.step(dt,this.active);this.time=time;this.ragdollStep(dt);this.updateProjectiles(dt);this.renderEffects(dt);return;}this.ragdoll.update(dt);if(this.dashResetSeconds>0){this.dashResetSeconds=Math.max(0,this.dashResetSeconds-dt);if(!this.dashResetSeconds)this.clearDashReset();}this.hurt.step(dt,this.active);this.time=time;this.throwTimer=Math.max(0,this.throwTimer-dt);this.throwPose=Math.max(0,this.throwPose-dt);this.airTuck=Math.max(0,this.airTuck-dt);this.somersault=Math.max(0,this.somersault-dt);this.wallPose=Math.max(0,this.wallPose-dt);this.landing=Math.max(0,this.landing-dt);this.hitSeconds=Math.max(0,(this.hitSeconds||0)-dt);let target=null,fire=false,laser=false,secondary=false,slash=false,input={};
  if(this.kunaiMarks&&!this.canInput())this.kunaiMarks.step(dt);
  if(this.active){if(this.canInput()){const k=this.keys,s=this.moveStick.value;input={forward:s.y+(k.has('w')||k.has('arrowup')?1:0)-(k.has('s')||k.has('arrowdown')?1:0),strafe:-s.x-(k.has('d')||k.has('arrowright')?1:0)+(k.has('a')||k.has('arrowleft')?1:0)};if(this.cancelStarPending)this.shuriken.cancel();if(this.kunaiMarks){
   this.kunaiMarks.step(dt);
   if(this.teleportPending&&this.allows('shadow-arrival')&&this.kunaiMarks.teleport())input={};
  }else if(this.teleportPending)this.shuriken.teleport();this.cancelStarPending=this.teleportPending=false;target=this.aim();fire=(this.heldFire||this.tapFire||k.has('f'))&&this.allows('kunai');laser=(this.heldLaser||this.tapLaser||k.has('g'))&&this.allows('laser-star');secondary=this.heldShuriken||this.tapShuriken||k.has('e');slash=(this.slashPending||(k.has('r')&&this.liberation?.loadout?.param('slash','hold',false)))&&this.allows('slash');this.bufferHeldAbilities();if(this.bombPending)this.bombs.throw();if(this.smokePending)this.throwSmoke();if(this.jumpPending)this.motion.jump();if(this.dashPending&&this.allows('shadow-strike'))(this.motion.startDash(target)&&this.glitch?.dashStart(new THREE.Vector3().copy(this.motion.position)));}}
  else{const enemy=this.getRobot(),missile=this.getMissile(this.root.position);target=missile?.position.clone()||enemy?.aimPoint(this.root.position);this.aiJump-=dt;const route=[[0,24],[24,24],[24,0],[0,-24],[-24,-24],[-24,0]],goal=route[this.patrolIndex%route.length];if(Math.hypot(goal[0]-this.root.position.x,goal[1]-this.root.position.z)<5)this.patrolIndex++;this.motion.body.yaw=Math.atan2(goal[0]-this.root.position.x,goal[1]-this.root.position.z);input={forward:1};if(this.aiJump<=0&&this.motion.mode==='ground'){this.motion.jump();this.aiJump=2.5;}if(this.motion.mode==='air'&&this.motion.velocity.y<2&&this.motion.airJumpsRemaining>0&&target?.y>this.root.position.y+2)this.motion.jump();if(target){this.yaw=Math.atan2(target.x-this.root.position.x,target.z-this.root.position.z);const from=this.root.position.clone().add(new THREE.Vector3(0,1.3,0)),hit=this.traceWorld(from,target,{allied:true});fire=!!(hit?.missile||hit?.unit?.kind==='robot'&&hit.unit.alive);if(fire&&this.motion.mode==='air'&&from.distanceTo(target)<23&&(missile||enemy?.combatUnit.health<=kageHitPower({unit:enemy?.combatUnit},NINJA.dashDamage,'ninja-dash')))(this.motion.startDash(target)&&this.glitch?.dashStart(new THREE.Vector3().copy(this.motion.position)));}}
  if(this.active)this.motion.body.yaw=this.yaw;const previousResets=this.motion.resets,previousDouble=this.motion.doubleJumps,previousWall=this.motion.wallJumps,wasDash=this.motion.active,wasAir=this.motion.mode==='air',fallSpeed=this.motion.velocity.y;this.motion.speedScale=this.attacks?.flurrySlow?.()??1;this.motion.step(input,dt,this.dashSections(this.getSections()));if(!this.motion.active&&this.glitch?.dashing)this.glitch.dashEnd(new THREE.Vector3().copy(this.motion.position));if(this.motion.resets>previousResets)this.showDashReset((this.motion.resets-previousResets>1?this.motion.resets-previousResets+' TAKEDOWNS':'TAKEDOWN')+' · DASH AGAIN');if(this.motion.doubleJumps>previousDouble){this.airTuck=.5;this.somersault=.5;this.burst(this.motion.position,14);}const wallJump=this.motion.wallJumps>previousWall;if(wallJump){this.wallPose=.35;this.burst(this.motion.position,18);}
  if(wasAir&&this.motion.mode==='ground'){this.landing=.24;this.landingStrength=THREE.MathUtils.clamp(-fallSpeed/30,.2,1);}this.jumpPending=this.dashPending=this.tapFire=this.tapLaser=this.tapShuriken=this.slashPending=this.bombPending=this.smokePending=false;this.root.position.copy(this.motion.position);this.velocity.copy(this.motion.velocity);if(this.motion.active||wasDash||this.motion.fallingCut){this.ribbons.push({p:this.root.position.clone().add(new THREE.Vector3(0,1.1,0)),life:.3});if(this.ribbons.length>32)this.ribbons.shift();}
  if(!this.active&&fire&&this.throwTimer<=0&&!this.motion.active&&target){this.throwPose=.18;this.throwTimer=this.shurikenConfig.kunai.cooldown;this.pose(dt,target);this.attacks.quickThrow(target);}else this.pose(dt,target);
  // The battle render loop owns camera updates, once per frame after movement.
  if(KAGE_BOMB_ABILITIES_ENABLED)this.updateBombAbilities(dt);
  const slashesBefore=this.attacks.slashes,throwsBefore=this.attacks.throws+this.attacks.volleys;this.attacks.update(dt,{held:fire,slash,wallJump,enabled:this.active&&this.canInput()});
  if(this.glitch){const hand=this.character.hand('R'),aim=target?target.clone().sub(this.root.position).setY(0).normalize():new THREE.Vector3(Math.sin(this.yaw),0,Math.cos(this.yaw));
   if(this.attacks.slashes>slashesBefore)this.glitch.attack('slash',this.root.position.clone().add(new THREE.Vector3(0,1.15,0)),aim);
   else if(this.attacks.throws+this.attacks.volleys>throwsBefore)this.glitch.attack('throw',hand,target?target.clone().sub(hand).normalize():aim);}
  if(this.active&&this.canInput()){
   this.laserStar.update(dt,laser);
   if(this.laserStar.state==='charging')this.attacks.heldKunai.visible=false;
  }
  if(this.active){
   this.attacks.panel.querySelector('[data-laser]').textContent=this.laserStar.label+' · RMB / G';
   $('ninja-laser').textContent=this.laserStar.label;
  }
  this.shuriken.update(dt,{held:this.legacyShuriken&&this.active&&this.canInput()&&secondary,dashing:this.motion.active});this.shurikenEffects.update(dt,time);
  if(this.active&&this.kunaiMarks){
   const count=this.kunaiMarks.count(this.kunaiMarks.target),ready=count===KUNAI_MARKS_REQUIRED;
   const label=this.kunaiMarks.blocked?'LANDING BLOCKED':ready?'TELEPORT · Q':count?count+' / '+KUNAI_MARKS_REQUIRED+' KUNAI MARKS':'3 MARKS TO TELEPORT';
   const button=$('ninja-teleport');button.disabled=!ready;button.textContent=label;
   this.attacks.panel.querySelector('[data-kunai-teleport]').textContent=label;
  }
  this.updateProjectiles(dt);this.renderEffects(dt);if(this.active)this.updateHUD();
 }
 updateBombAbilities(dt){
  this.smoke.aiClock-=dt;
  if(!this.active&&this.smoke.aiClock<=0){
   this.smoke.aiClock=this.smoke.config.aiInterval;
   const {x,z}=this.root.position;
   if(this.motion.mode==='ground'&&(this.hitSeconds>0||this.getSmokeThreats().some(p=>Math.hypot(p.x-x,p.z-z)<this.smoke.config.radius*.75)))this.throwSmoke(true);
  }
  this.smoke.update(dt);
  this.smokeBombs.update(dt);
  this.bombs.update(dt);
  const smokeButton=$('ninja-smoke'),bombButton=$('ninja-bomb');
  smokeButton.disabled=this.smoke.cooldown>0;
  smokeButton.textContent=this.smokeBombs.bombs.length?'SMOKE IN FLIGHT':this.smoke.cooldown>0?'SMOKE · '+this.smoke.cooldown.toFixed(1)+'s':'SMOKE · V';
  bombButton.disabled=this.bombs.cooldown>0;
  bombButton.textContent=this.bombs.cooldown>0?'BOMB · '+this.bombs.cooldown.toFixed(1)+'s':'BOMB · C';
  this.attacks.panel.querySelector('[data-smoke]').textContent=smokeButton.textContent;
  this.attacks.panel.querySelector('[data-bomb]').textContent=bombButton.textContent;
 }
 pose(dt,target){
  const m=this.motion.body,speed=Math.hypot(m.velocity.x,m.velocity.z),moving=speed>1,heading=moving?Math.atan2(m.velocity.x,m.velocity.z):this.yaw,yaw=this.motion.active?Math.atan2(this.motion.dash.direction.x,this.motion.dash.direction.z):this.throwPose>0||this.attacks?.slashTime>0?this.yaw:heading;
  const delta=Math.atan2(Math.sin(yaw-this.root.rotation.y),Math.cos(yaw-this.root.rotation.y));this.root.rotation.y+=delta*(dt?1-Math.exp(-18*dt):1);let clip=m.mode==='air'?(m.velocity.y>1?'Jump':'Fall'):moving?'Run':'Idle';if(moving&&m.mode==='ground'){const local=new THREE.Vector3(m.velocity.x,0,m.velocity.z).applyQuaternion(this.root.quaternion.clone().invert());if(local.z< -Math.abs(local.x)*.7)clip='RunBack';else if(Math.abs(local.x)>Math.abs(local.z)*.8)clip=local.x>0?'RunRight':'RunLeft';}
  // Scrub a single airborne pose through takeoff/apex/fall, rather than looping a full jump.
  const airborne=m.mode==='air',duration=this.character.clips.get(clip)?.duration||1,airProgress=clip==='Jump'?Math.min(.58,this.motion.airAge/.32*.58):Math.min(.7,Math.max(0,-m.velocity.y)/NINJA.terminalSpeed*.7);
  this.character.update(clip,dt,{rate:clip.startsWith('Run')?1.8*NINJA.runSpeed/46:1,loop:!airborne,time:airborne?duration*airProgress:null});const n=this.character.nodes;if(this.active)this.hurt.applyPose();
  if(KAGE_RUN==='pack'&&clip==='Run'&&m.mode==='ground'&&!this.motion.active)swingArms(this.character);
  if(moving&&m.mode==='ground')n.B_Spine1?.rotateX(-.16);if(this.motion.active){n.B_Spine1?.rotateX(.4);n.B_L_Thigh.rotateX(-.8);n.B_R_Thigh.rotateX(.3);n.B_L_Calf.rotateX(.9);n.B_R_Calf.rotateX(.5);}
  const tuck=this.airTuck>0?Math.sin((1-this.airTuck/.5)*Math.PI):0,land=this.landing>0?Math.sin((1-this.landing/.24)*Math.PI)*this.landingStrength:0;
  if(airborne&&!this.motion.active){n.B_L_Thigh.rotateX(-.35*tuck);n.B_R_Thigh.rotateX(-.2*tuck);n.B_L_Calf.rotateX(.6*tuck);n.B_R_Calf.rotateX(.4*tuck);}
  if(land>0){n.B_L_Thigh.rotateX(-.3*land);n.B_R_Thigh.rotateX(-.3*land);n.B_L_Calf.rotateX(.5*land);n.B_R_Calf.rotateX(.5*land);n.B_Spine1?.rotateX(-.1*land);}
  const pitch=this.motion.fallingCut ? .65 : this.motion.active?.35:this.wallPose>0?-.2*Math.sin(this.wallPose/.35*Math.PI):airborne?-.06*Math.min(1,speed/NINJA.airSpeed)-.1*tuck:0,blend=dt?1-Math.exp(-16*dt):1;
  this.visual.rotation.z+=(.05*tuck-this.visual.rotation.z)*blend;this.visual.rotation.x+=(pitch-this.visual.rotation.x)*blend;this.visual.position.y=-.13*land;
  if(!airborne||this.motion.active)this.somersault=0;const flipProgress=1-this.somersault/.5;this.somersaultPivot.rotation.x=this.somersault>0?Math.PI*2*THREE.MathUtils.smoothstep(flipProgress,0,1):0;const scarfBend=.18+Math.min(1,speed/NINJA.runSpeed)*.65;
  this.scarf.rotation.x=(this.scarf.isBone?scarfBend:-scarfBend)+Math.sin(this.time*17)*.1;this.scarf.rotation.y=Math.sin(this.time*10)*.18;
  this.root.updateMatrixWorld(true);if((this.throwPose>0||this.shuriken?.charging||this.attacks?.loading)&&target){const handTarget=this.root.position.clone().add(new THREE.Vector3(0,1.5,0)).lerp(target,.1);this.character.arm('R',handTarget);}if(this.motion.active){const point=this.root.localToWorld(new THREE.Vector3(-.5,1.7,1));this.character.arm('L',point);}if(this.shurikenEffects?.strikeTime>0){
   const t=1-this.shurikenEffects.strikeTime/this.shurikenConfig.feedback.flashSeconds;
   const swing=THREE.MathUtils.smoothstep(t,0,.45);
   n.B_Spine1?.rotateY((.5-swing)*.8*(1-t));
   this.character.arm('L',this.root.localToWorld(new THREE.Vector3(.75-1.5*swing,2.15-.95*swing,1)));
  }if(this.laserStar?.state==='charging'){
   const palm=this.root.localToWorld(new THREE.Vector3(-.46,2.85,.22));
   this.character.arm('R',palm);
  }this.heldStar.visible=this.throwPose<=0&&!!this.shuriken?.charging;this.attacks?.poseSlash();this.blade.visible=this.motion.active||this.shurikenEffects?.strikeTime>0||this.attacks?.slashTime>0;poseKageArt(this);this.root.updateMatrixWorld(true);
 }
 renderEffects(dt){
  for(let i=this.particles.length-1;i>=0;i--){const p=this.particles[i];p.life-=dt;if(p.life<=0){this.particles.splice(i,1);continue;}p.p.addScaledVector(p.v,dt);}this.particles=this.particles.slice(-120);
  for(let i=0;i<this.particles.length;i++){const p=this.particles[i];this.dummy.position.copy(p.p);this.dummy.quaternion.identity();this.dummy.scale.setScalar(.07*p.life/p.max);this.dummy.updateMatrix();this.sparks.setMatrixAt(i,this.dummy.matrix);}this.sparks.count=this.particles.length;
  for(let i=0;i<this.projectiles.length;i++){const p=this.projectiles[i];this.dummy.position.copy(p.position);this.dummy.quaternion.setFromUnitVectors(Z,p.dir);this.dummy.rotateZ(p.age*this.shurikenConfig.feedback.spinSpeed);this.dummy.scale.setScalar(1);this.dummy.updateMatrix();this.stars.setMatrixAt(i,this.dummy.matrix);}this.stars.count=this.projectiles.length;
  this.ribbons=this.ribbons.filter(r=>(r.life-=dt)>0);for(let i=0;i<this.ribbons.length;i++){const r=this.ribbons[i],next=this.ribbons[i+1]?.p||this.root.position.clone().add(new THREE.Vector3(0,1.1,0)),d=next.clone().sub(r.p);this.dummy.position.copy(r.p).lerp(next,.5);this.dummy.quaternion.setFromUnitVectors(Z,d.clone().normalize());this.dummy.scale.set(.3*r.life/.3,.7*r.life/.3,Math.max(.1,d.length()));this.dummy.updateMatrix();this.trails.setMatrixAt(i,this.dummy.matrix);}this.trails.count=this.glitch?0:this.ribbons.length;
  this.slash.visible=this.motion.active&&!this.glitch;this.updateTears(dt,this.time);this.artFX.update(dt,this);this.glitch?.update(dt,this.camera,this);this.slash.position.copy(this.root.position).y+=1.2;this.slash.rotation.set(this.time*20,this.root.rotation.y,Math.PI/3);for(const p of[this.stars,this.sparks,this.trails])p.instanceMatrix.needsUpdate=true;
 }
 updateCamera(dt=1/60,snap=false){if(!this.active)return;const base=new THREE.Vector3(Math.sin(this.yaw),0,Math.cos(this.yaw)),side=new THREE.Vector3().crossVectors(UP,base),target=this.cameraFocus(),desired=target.clone().addScaledVector(base,-6.5).addScaledVector(side,HERO_CAMERA.lateralOffset).add(new THREE.Vector3(0,2.94*HERO_CAMERA.heightMultiplier-1.65,0)),safe=p=>{const hit=this.traceWorld(target,p,{sectionsOnly:true});if(hit){const direction=p.clone().sub(target).normalize();p.copy(hit.point).addScaledVector(direction,-.35);}p.y=Math.max(terrainHeight(p.x,p.z)+.4,p.y);return p;};safe(pitchHeroBoom(desired,target,base,this.pitch,{downStart:HERO_CAMERA.defaultPitch}));const follow=snap?1:1-Math.exp(-22*dt),vertical=snap?1:1-Math.exp(-28*dt);this.camera.position.x+=(desired.x-this.camera.position.x)*follow;this.camera.position.z+=(desired.z-this.camera.position.z)*follow;this.camera.position.y+=(desired.y-this.camera.position.y)*vertical;safe(this.camera.position);const direction=heroViewDirection(this.camera,target,this.yaw,this.pitch);this.camera.up.copy(UP);this.camera.lookAt(this.camera.position.clone().addScaledVector(direction,50));}
 // City Liberation Loadout / Combat Testing loadouts: a key for an ability that is not equipped shows why nothing
 // happens (the ability stays gated).
 blockedKey(k){const L=this.liberation?.loadout;if(!L)return;const id={r:'slash',shift:'shadow-strike',f:'kunai',g:'laser-star',x:this.legion?.equipped()?'shadow-legion':'thousand-cuts',[this.shurikenConfig.input.teleportKey]:'shadow-arrival'}[k];
  if(id&&!this.allows(id))this.showNotice(({slash:'SLASH','shadow-strike':'SHADOW STRIKE',kunai:'KUNAI','laser-star':'DIGITAL SHURIKEN','thousand-cuts':'THOUSAND CUTS','shadow-legion':'SHADOW LEGION','shadow-arrival':'SHADOW ARRIVAL'})[id]+' IS NOT IN YOUR LOADOUT');}
 showNotice(text){if(!this.active)return;this.dashResetSeconds=1.6;this.notices=(this.notices||0)+1;this.lastNotice=text;this.dashResetNotice.querySelector('span').textContent=text;this.dashResetNotice.hidden=false;}
 clearDashReset(){this.dashResetSeconds=0;this.dashResetNotice.hidden=true;for(const a of this.dashResetNotice.getAnimations())a.cancel();$('ninja-dash').classList.remove('dash-reset');$('ninja-ability-meter').classList.remove('dash-reset');}
 showDashReset(reason){if(!this.active)return;this.dashResetSeconds=1.6;this.dashResetNotices=(this.dashResetNotices||0)+1;this.dashResetNotice.querySelector('span').textContent=reason;this.dashResetNotice.hidden=false;for(const a of this.dashResetNotice.getAnimations())a.cancel();if(!matchMedia('(prefers-reduced-motion:reduce)').matches)this.dashResetNotice.animate([{transform:'translateX(-50%) scale(.8)',opacity:.5},{transform:'translateX(-50%) scale(1.09)',opacity:1,offset:.3},{transform:'translateX(-50%) scale(1)',opacity:1}],{duration:280,easing:'ease-out'});for(const id of ['ninja-dash','ninja-ability-meter']){const node=$(id);node.classList.remove('dash-reset');void node.offsetWidth;node.classList.add('dash-reset');}}
 updateHUD(){const m=this.motion,dash=$('ninja-dash');$('ninja-speed').textContent=Math.round(m.body.speed*3.6)+' km/h';$('ninja-jumps').textContent=m.mode==='ground'?'HIGH JUMP READY':m.airJumpsRemaining>0?(m.maxAirJumps>1?m.airJumpsRemaining+' / '+m.maxAirJumps+' AIR JUMPS':'AIR JUMP READY'):'LAND / WALL JUMP';$('ninja-status').textContent=m.active?'SHADOW STRIKE':m.slowFall>0?'SLOW FALL · '+m.slowFall.toFixed(1)+'s':m.cooldown>0?'DASH · '+m.cooldown.toFixed(1)+'s':'DASH READY · KILLS RESET';$('ninja-dash-value').textContent=m.cooldown>0?m.cooldown.toFixed(1)+'s':m.backstabDashReady?'EXTRA DASH':'READY';dash.disabled=m.cooldown>0||m.active;dash.classList.toggle('ready',!dash.disabled);$('ninja-chain-count').textContent=m.resets+' DASH RESETS';}
 isDamageProtected(){return this.motion.active||!!this.ultimate?.active;}
 // City Liberation Loadout: only the equipped abilities respond; the others' inputs and buttons are disabled.
 allows(id){const L=this.liberation?.loadout;if(!L)return true;if(id==='shadow-arrival')return L.is('kunai','shadow-arrival');return L.allows(id);}
 gateLoadout(){const L=this.liberation?.loadout,signature=L?[...L.equipped].join():'';if(signature===this.loadoutHud)return;this.loadoutHud=signature;
  for(const el of document.querySelectorAll('.ninja-hotkeys [data-loadout-ability]'))el.hidden=!!L&&!this.allows(el.dataset.loadoutAbility);
  for(const [id,ability] of [['ninja-fire','kunai'],['ninja-laser','laser-star'],['ninja-ultimate','thousand-cuts'],['ninja-dash','shadow-strike'],['ninja-slash','slash'],['ninja-teleport','shadow-arrival']]){const button=document.getElementById(id);if(button)button.hidden=!!L&&!this.allows(ability)&&!(ability==='thousand-cuts'&&this.allows('shadow-legion'));}}
 // A powerful hit knocks him down: throws, charges and the dash stop, input is ignored and the ragdoll owns the body.
 knockdown(velocity){if(!this.enabled||this.motion.active||!this.character)return false;if(this.ragdoll.immune)return 'immune';
  this.laserStar?.reset();this.motion.fallingCut=null;this.shuriken?.cancelCharge();this.attacks?.cancelInput();
  this.heldLaser=this.tapLaser=this.tapShuriken=this.slashPending=this.bombPending=this.smokePending=this.teleportPending=this.cancelStarPending=this.jumpPending=this.dashPending=this.tapFire=false;
  this.throwPose=0;this.somersault=0;this.landing=0;this.somersaultPivot.rotation.set(0,0,0);this.visual.rotation.set(0,0,0);this.visual.position.set(0,0,0);if(this.blade)this.blade.visible=false;
  const b=this.motion.body;b.knockback=null;b.velocity={x:0,y:0,z:0};this.ragdoll.character=this.character;return this.ragdoll.start(velocity);}
 ragdollStep(dt){const s=this.ragdoll.update(dt);if(!s)return;const b=this.motion.body;Object.assign(b.position,{x:s.position.x,y:s.position.y,z:s.position.z});
  b.velocity={x:0,y:0,z:0};b.speed=0;b.knockback=null;b.support=null;b.normal={x:0,y:1,z:0};b.mode='air';this.velocity.set(0,0,0);
  if(s.done){b.yaw=s.yaw;this.root.rotation.y=s.yaw;if(!this.active)this.yaw=s.yaw;}}
 receiveEyeHit(point,power){if(this.motion.active)return false;if(this.onLiberationHit?.(power)===false)return false;this.eyeHits++;this.hitSeconds=.25;if(this.active)this.hurt.hit();}
 diagnostics(){return{shadowLegion:this.legion?.diagnostics()||null,shurikenModel:this.shurikenSource,shurikenTriangles:(this.starGeometry.index?.count||this.starGeometry.attributes.position.count)/3,name:'Kage',dashResetFeedback:{visible:!this.dashResetNotice.hidden,remaining:this.dashResetSeconds,notifications:this.dashResetNotices},smoke:this.smoke.diagnostics(),smokeProjectile:this.smokeBombs.diagnostics(),bombs:this.bombs.diagnostics(),attacks:this.attacks.diagnostics(),laserStar:{state:this.laserStar.state,radius:this.laserStar.radius},shuriken:this.shuriken.diagnostics(),hurt:this.hurt.diagnostics(),enabled:this.enabled,active:this.active,controller:this.active?'player':'cpu',...this.motion.diagnostics(),position:this.root.position.toArray(),yaw:this.yaw,pitch:this.pitch,shots:this.shots,damage:this.damage,kills:this.kills,missileKills:this.missileKills,hitCount:this.hitCount,lastHit:this.lastHit,lastThrowOrigin:this.lastThrowOrigin,projectiles:this.projectiles.length,particles:this.particles.length,ribbons:this.ribbons.length,animation:{somersault:this.somersault,somersaultAngle:this.somersaultPivot.rotation.x,airAge:this.motion.airAge,doubleJumpTuck:this.airTuck,landing:this.landing,visualPitch:this.visual.rotation.x,visualRoll:this.visual.rotation.z,clipTime:this.character.actions[this.character.current]?.time},character:this.character.diagnostics(),mouseLocked:this.locked(),eyeHits:this.eyeHits};}
}
