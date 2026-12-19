import {LUX_SOLAR_DISC_ENABLED} from './hero-ability-config.js?v=r378x';
import * as T from './vendor/three.module.js';
const THREE_clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
import {HumanoidCharacter} from './humanoid-character.js?v=r378x';
import {HeroRagdoll} from './hero-ragdoll.js?v=r378x';
import {LuxEffects} from './luxmancer-effects.js?v=r378x';
import {SOLAR_CONFIG,LUX_UPGRADES,LuxSolarEffects} from './lux-solar.js?v=flare-1';
import {RiftPlayer} from './rift-player.js?v=feedback1';
import {CelestialJudgment,JUDGMENT} from './lux-judgment.js?v=1';
import {juice,JUICE} from './juice.js?v=flare-1';
import {scorch} from './scorch-marks.js?v=r378x';
import {sfx} from './sfx.js?v=flare-1';
import {HoldSound} from './hold-sound.js?v=flare-1';

const spells={
 lance:{speed:205,life:1.8,damage:350,gap:.85,charge:1.5,length:3,width:.12,color:0xffdc53},
 spray:{speed:115,life:.85,damage:19,gap:.0425,spread:Math.tan(Math.atan(.10)*.7),length:.95,width:.09,color:0xffae31},
 comet:{speed:33,life:6,damage:140,gap:4,length:1.65,width:.24,color:0xffef90}
};
const lockTime=.35;
// City Liberation Loadout ultimate (Sunfall). V (Q is Sunburst).
export const LUX_ULTIMATE_KEY='KeyV';
export function shadeLuxmancerWhites(root){
 const replacements=new Map();
 const shade=material=>{
  if(!material?.color)return material;
  const {r,g,b}=material.color,min=Math.min(r,g,b),max=Math.max(r,g,b);
  if(min<.72||max-min>.08)return material;
  let tinted=replacements.get(material);
  if(!tinted){tinted=material.clone();tinted.color.multiplyScalar(.9);replacements.set(material,tinted);}
  return tinted;
 };
 root.traverse(object=>{
  if(!object.isMesh)return;
  object.material=Array.isArray(object.material)?object.material.map(shade):shade(object.material);
 });
}
// Reach of a raised arm from the shoulder (m) in the Solar Cannon charge pose.
const SOLAR_CANNON_ARM_REACH=.58;
const maxLocks=4,maxLockMarks=8; // loadout variants can raise the cap (Twin Volley: 8)
// Light Volley comets go for the Siege Walker's three heavy weapons (beam cannon, rocket pod, sniper cannon) instead of its hull.
const WALKER_WEAPON_PARTS=new Set(['forearm_r','rocket_pod','plasma_cannon']);
// ...and the Dreadnought's hardpoints: its main cannon, VLS blocks, turrets and gatling (not the hull, bridge or hangar).
const DREADNOUGHT_WEAPON=/^(cannon|vls-\d+|turret-\w+|gatling-\w+)$/;
const isWeaponPart=part=>WALKER_WEAPON_PARTS.has(part)||DREADNOUGHT_WEAPON.test(part);
const weaponShapes=unit=>unit?.shapes?.filter(s=>isWeaponPart(s.part))||[];
// One unit can take several locks while it still has an unlocked Dreadnought hardpoint (one lock per hardpoint).
const hasFreeHardpoint=(unit,taken)=>unit.shapes.some(s=>DREADNOUGHT_WEAPON.test(s.part)&&!taken?.includes(s.part));
// The weapon shape of a unit that sits closest to the aim ray (null when the unit has no live walker weapons).
function aimWeapon(unit,origin,dir,skip){const ws=weaponShapes(unit).filter(s=>!skip?.has(s.part));if(!ws.length)return null;const d=new T.Vector3(),c=new T.Vector3();let best=null,bd=Infinity;
 for(const w of ws){c.copy(w.center).sub(origin);const dist=d.copy(c).cross(dir).length();if(dist<bd){bd=dist;best=w;}}return best;}
// The live shape a comet (or lock mark) should fly to: its chosen weapon part, any other live weapon, else the unit's first shape.
const targetShape=(unit,part)=>(part&&unit.shapes.find(s=>s.part===part))||weaponShapes(unit)[0]||unit.shapes[0];
const volleyHoldWindow=1.4;
const targetable=unit=>unit.alive&&unit.shapes.length>0;
const up=new T.Vector3(0,1,0),forward=new T.Vector3(0,0,1);
const gem=new T.OctahedronGeometry(1),ring=new T.TorusGeometry(1,.075,5,32);
const glow=color=>new T.MeshBasicMaterial({color,toneMapped:false,blending:T.AdditiveBlending,transparent:true,depthWrite:false});
const white=glow(0xfff8cf),gold=glow(0xffc145),cometRing=glow(0xffa53a);cometRing.opacity=.45;
// Sun reticle for volley locks: gold ring, eight rays and corner brackets, drawn once.
let reticleMap=null;
function reticleTexture(){
 if(reticleMap||typeof document==='undefined')return reticleMap;
 const c=document.createElement('canvas');c.width=c.height=256;const g=c.getContext('2d'),m=128;
 g.shadowColor='#ffb02e';g.shadowBlur=16;g.strokeStyle='#ffd877';g.lineWidth=7;g.beginPath();g.arc(m,m,70,0,Math.PI*2);g.stroke();
 g.lineWidth=3;g.strokeStyle='#fff0c0';g.beginPath();g.arc(m,m,52,0,Math.PI*2);g.stroke();
 g.fillStyle='#fff3c8';for(let i=0;i<8;i++){const a=i*Math.PI/4,r1=i%2?78:80,r2=i%2?92:104;g.save();g.translate(m,m);g.rotate(a);g.beginPath();g.moveTo(r1,-5);g.lineTo(r2,0);g.lineTo(r1,5);g.closePath();g.fill();g.restore();}
 g.strokeStyle='#ffc552';g.lineWidth=6;for(const [sx,sy] of [[-1,-1],[1,-1],[1,1],[-1,1]]){g.beginPath();g.moveTo(m+sx*118,m+sy*86);g.lineTo(m+sx*118,m+sy*118);g.lineTo(m+sx*86,m+sy*118);g.stroke();}
 reticleMap=new T.CanvasTexture(c);reticleMap.colorSpace=T.SRGBColorSpace;return reticleMap;
}
function reticle(opacity=1){
 const map=reticleTexture();if(!map)return null;
 const m=new T.Mesh(new T.PlaneGeometry(1.7,1.7),new T.MeshBasicMaterial({map,transparent:true,opacity,depthTest:false,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false}));
 m.renderOrder=9;return m;
}
function halo(){
 const sun=reticle();if(sun){const g=new T.Group();g.add(sun);g.userData.reticle=sun;return g;}
 const mark=new T.Mesh(ring,gold);
 const star=new T.Mesh(gem,white);
 star.scale.set(.12,.26,.08);star.position.y=1;
 mark.add(star);
 return mark;
}
// Dawnlight adds a rigid mantle over the shared suit's moving shoulder caps.
// Fit the caps around their bind-pose pivots once, keeping the source GLB,
// skeleton, elbow weights and spell attachments independent of this adjustment.
function fitMantle(character){
 if(!character.metadata.source?.startsWith('Luxmancer armor'))return;
 const point=new T.Vector3(),inverseBind=new T.Matrix4();
 for(const mesh of character.meshes){
  const {bones,boneInverses}=mesh.skeleton;
  const {position,skinIndex,skinWeight}=mesh.geometry.attributes;
  const pivots=[];
  inverseBind.copy(mesh.bindMatrix).invert();
  for(const side of ['L','R']){
   const i=bones.indexOf(character.nodes['B_'+side+'_UpperArm']);
   if(i>=0)pivots[i]=new T.Vector3().setFromMatrixPosition(boneInverses[i].clone().invert()).applyMatrix4(inverseBind);
  }
  let fitted;
  for(let i=0;i<position.count;i++){
   const pivot=pivots[skinIndex.getX(i)];
   if(!pivot||skinWeight.getX(i)!==1)continue;
   point.fromBufferAttribute(position,i);
   // The cap ends within 13.5 cm of the pivot. The next sleeve ring is 17 cm away.
   if(point.distanceToSquared(pivot)>.135**2)continue;
   fitted??=mesh.geometry.clone();
   point.lerp(pivot,.44);
   fitted.attributes.position.setXYZ(i,point.x,point.y,point.z);
  }
  if(fitted)mesh.geometry=fitted;
 }
}

export class Luxmancer {
 constructor(scene,model,options){
  Object.assign(this,options);
  this.scene=scene;this.root=new T.Group();this.root.name='Luxmancer';
  shadeLuxmancerWhites(model.scene);
  this.character=new HumanoidCharacter(model,{height:2.5});
  fitMantle(this.character);
  // Seat both joints below the mantle while maintaining clearance for the elbows.
  this.character.shoulderRelief={clavicle:-.25,arm:.25};
  this.ragdoll=new HeroRagdoll(this.character,this.root);
  this.root.add(this.character.root);scene.add(this.root);
  // HumanoidCharacter already gives each actor independent finish materials.
  // Reuse their emissive uniforms, including the crest seen from behind.
  this.vestments=[];
  for(const {material} of this.character.meshes){
   if(!['gold','gold edge','sun'].includes(material.name))continue;
   // The model's gold trim glows at full strength on its own, which leaves nothing to brighten. Rest it at a lower
   // glow so it reads as polished gold, and let charging push it to a hot white-gold (setRadiance).
   this.vestments.push({material,idle:material.emissive.clone().multiplyScalar(material.emissiveIntensity*.4),
    strength:material.name==='sun'?3.4:material.name==='gold edge'?2.8:2.4});
   material.emissiveIntensity=1;material.emissive.copy(this.vestments.at(-1).idle);
  }
  this.shots=[];this.free={};this.missileLockTargets=new Map();this.effects=new LuxEffects(scene);
  this.solarEffects=new LuxSolarEffects(scene);this.solarEffects.light=this.effects.light;
  for(const [kind,s] of Object.entries(spells)){
   this.free[kind]=[];s.material??=glow(s.color);
  }
  this.marks=Array.from({length:maxLockMarks},()=>{const m=halo();scene.add(m);m.visible=false;return m;});
  this.judgment=new CelestialJudgment(scene);
  this.pendingMark=reticle(.55)||new T.Mesh(ring,glow(0xfff1af));
  scene.add(this.pendingMark);
  // User-supplied holy-spell clip: held Solar Communion audio.
  this.rechargeSound=new HoldSound('./audio/sfx/luxmancer-recharge.mp3?v=3',{at:this.root.position,fallback:'prismRay',volume:.65,fadeSeconds:.2,loop:true});
  // Light Volley lock-on: the supplied magic build-up, extended so it holds at its peak (a crossfaded loop of the peak) for as long as the lock key is held.
  this.lockSound=new HoldSound('./audio/sfx/luxmancer-lock.mp3?v=1',{at:this.root.position,fallback:'riftOpen',volume:.6,fadeSeconds:.25});
  // Sunlance charge: the supplied magic build-up (its rise into the peak, 1.7 s) while the lance charges; cut short the moment it fires or is released.
  this.lanceSound=new HoldSound('./audio/sfx/luxmancer-lance-charge.wav?v=1',{at:this.root.position,fallback:'heldCharge',volume:.7,fadeSeconds:.07});
  this.reset();this.setEnabled(false);
 }
 setRadiance(level){
  if(level===this.radiance)return;
  this.radiance=level;
  for(const {material,idle,strength} of this.vestments){
   const power=level*strength;
   material.emissive.setRGB(idle.r+power,idle.g+power*.82,idle.b+power*.3);
  }
 }
 updateVestments(dt){
  let charge=this.liberation?.sunfallRadiance?.()??0;
  if(this.lanceCharge>0)charge=Math.max(charge,.28+.72*this.lanceCharge/this.lanceChargeTime);
  if(this.charging)charge=Math.max(charge,.4+.6*(this.locks.length+this.pendingTime/this.lockAcquireTime)/this.lockCap);
  if(this.solarMode==='communion')charge=Math.max(charge,1-.65*this.windup/SOLAR_CONFIG.windup);
  const cannon=this.liberation?.cannon;
  if(cannon?.phase==='charging')charge=Math.max(charge,.25+.75*cannon.factor());
  if(this.judgment.state==='marked')charge=Math.max(charge,.3+.7*this.judgment.age/JUDGMENT.delay);
  if(this.castRemaining>0)charge=Math.max(charge,.68*Math.min(1,this.castRemaining/(this.castKind==='comet'?.36:.23)));   // any cast flares the trim as it leaves
  if(!charge&&!this.radiance)return;
  const pulse=1+.09*Math.sin(this.solarEffects.clock*9);
  const target=Math.min(1,charge)*pulse;
  const level=T.MathUtils.damp(this.radiance,target,target>this.radiance?28:17,dt);
  this.setRadiance(level<.001?0:level);
 }
 get lockCap(){return Math.min(maxLockMarks,this.liberation?.lockCap?.()??maxLocks);}
 // City Liberation Loadout variants and passives retune these through liberation.tune(key, base).
 tune(key,base){return this.liberation?.loadout?this.liberation.tune?.(key,base)??base:base;}
 get lanceChargeTime(){
  return this.tune('lanceCharge',this.hasUpgrade?.(LUX_UPGRADES.quickLance.id)?LUX_UPGRADES.quickLance.charge:spells.lance.charge);
 }
 get lockAcquireTime(){
  return this.tune('lockTime',this.hasUpgrade?.(LUX_UPGRADES.quickLock.id)?lockTime/LUX_UPGRADES.quickLock.speedMultiplier:lockTime);
 }
 get energyMax(){return SOLAR_CONFIG.capacity;}
 get solarRecharge(){
  return this.tune('recharge',this.hasUpgrade?.(LUX_UPGRADES.communion.id)?LUX_UPGRADES.communion.recharge:SOLAR_CONFIG.recharge);
 }
 get lanceGap(){return this.tune('lanceGap',spells.lance.gap);}
 get sprayGap(){return this.tune('sprayGap',spells.spray.gap);}
 get spraySpread(){return this.tune('spraySpread',spells.spray.spread);}
 // Celestial Judgment: costs 75 energy, marks a large ground circle, and after a delay a celestial being strikes it, damaging every
 // enemy inside the vertical cylinder above the circle.
 castJudgment(aim){
  const j=this.judgment;if(!j.ready||!this.allows('judgment'))return false;
  const p=this.root.position,point=new T.Vector3(aim.x,0,aim.z),flat=Math.hypot(point.x-p.x,point.z-p.z);
  if(flat>JUDGMENT.range)point.set(p.x+(point.x-p.x)/flat*JUDGMENT.range,0,p.z+(point.z-p.z)/flat*JUDGMENT.range);
  point.y=this.player.terrain(point.x,point.z);
  if(!this.spend(JUDGMENT.cost,'judgment'))return false;
  return j.start(point);
 }
 judgmentStrike(center,radius){
  let hits=0;
  for(const unit of this.getUnits()){
   if(!unit.alive||unit.kind!=='robot'||unit.hidden)continue;
   let nearest=null,best=Infinity;
   for(const shape of unit.shapes||[]){const c=shape.center,reach=Math.max(shape.half?.x||0,shape.half?.z||0),d=Math.hypot(c.x-center.x,c.z-center.z)-reach*.5;if(d<best){best=d;nearest=c;}}
   if(!nearest||best>radius)continue;
   const point=new T.Vector3().copy(nearest);hits++;
   this.onHit({kind:'unit',unit,part:unit.shapes[0]?.part,point},point,JUDGMENT.damage,'solar');
  }
  this.judgmentHits=hits;return hits;
 }
 // Solar Flare (loadout basic, Z): staggers nearby enemies; see loadout-lux.js.
 castFlare(){
  if(!this.liberation?.flare||!this.allows('solar-flare'))return false;
  if(this.cool.flare>0){this.lowEnergyTime=.3;return false;}
  if(!this.spend(SOLAR_CONFIG.attackCosts.flare,'flare'))return false;
  const at=this.root.position.clone();at.y+=1.3;
  this.cool.flare=this.liberation.loadout?.param('solar-flare','cooldown',12)??12;
  this.liberation.flare(at);sfx.play('luxVolleyImpact',{at,volume:1,rate:1.35,priority:true});return true;
 }
 allows(id){return !this.liberation?.loadout||this.liberation.loadout.allows(id);}
 reset(refill=true){
  this.ragdoll.cancel();this.setRadiance(0);
  if(refill)this.energy=SOLAR_CONFIG.capacity;
  this.rechargeSound?.hold(false);this.lockSound?.hold(false);this.lanceSound?.hold(false);this.solarMode=null;this.windup=0;this.lowEnergyTime=0;this.solarEffects.reset();
  if(this.player){this.player.anchor=null;this.player.blinkCooldown=0;if(this.player.roofMarker)this.player.roofMarker.visible=false;}
  for(const shot of this.shots)this.recycle(shot);
  this.shots.length=0;
  this.effects.reset();this.clearLocks();this.clearLance();
  this.judgment?.reset();
  this.cool={lance:0,spray:0,comet:0,flare:0};this.castRemaining=0;this.castKind=null;this.poseKind=null;this.poseWeight=0;this.character.reset();
 }
 setEnabled(value){this.enabled=value;this.root.visible=value;if(!value){this.player?.exit();this.reset(false);}}
 // A powerful hit knocks Luxmancer down: casts and the Solar Disc stop, input is ignored and the ragdoll owns the body.
 knockdown(velocity){if(!this.enabled||!this.active)return false;if(this.ragdoll.immune)return 'immune';
  this.liberation?.cannon?.interrupt?.();this.setRadiance(0);
  this.rechargeSound?.hold(false);this.lockSound?.hold(false);this.lanceSound?.hold(false);this.solarMode=null;this.windup=0;this.clearLocks();this.clearLance();this.castRemaining=0;this.castKind=null;this.poseKind=null;this.poseWeight=0;
  Object.assign(this.player,{vertical:0,platform:null,grounded:false,anchor:null});return this.ragdoll.start(velocity);}
 ragdollStep(dt){const s=this.ragdoll.update(dt);if(s?.done)Object.assign(this.player,{vertical:0,platform:null,grounded:true});}
 receiveEyeHit(point,power){if(this.liberation&&this.liberation.run.hitHero?.(power)===false)return;if(this.onLiberationHit?.(power)===false)return;if(this.active){this.liberation?.cannon?.interrupt?.();this.player.hurt.hit();}}
 recycle(shot){shot.mesh.visible=false;this.free[shot.kind].push(shot.mesh);}
 // `kind` lets the loadout scale the cost (variants and passives); a passive reserve can cover a shortfall.
 // Not enough Solar Energy: flashes and shakes the energy bar and shows what the ability needs (see the meter in the HUD).
 lowEnergy(need=0){this.lowEnergyNeed=need>0?need:this.lowEnergyNeed||0;this.lowEnergyTime=.65;}
 spend(cost,kind=null){
  if(this.liberation?.loadout)cost=this.liberation.loadoutCost?.(cost,kind)??cost;
  if(this.energy+1e-8<cost){const drawn=this.liberation?.drawReserve?.(cost-this.energy)||0;if(this.energy+drawn+1e-8<cost){this.lowEnergy(cost);return false;}this.energy+=drawn;}
  this.energy=Math.max(0,this.energy-cost);this.liberation?.expend(cost);
  if(this.energy<1e-8){
   this.energy=0;
   if(this.solarMode==='flight')this.solarMode='landing';
  }
  return true;
 }
 shoot(kind,origin,direction,target=null,options={}){
  if(options.free&&this.shots.length>=64)return false;
  if(!options.free&&!this.spend(SOLAR_CONFIG.attackCosts[kind],kind))return false;
  const s=spells[kind];let mesh=this.free[kind].pop();
  if(!mesh){
   mesh=new T.Mesh(gem,s.material);
   const core=new T.Mesh(gem,white);core.scale.set(.52,.52,1.15);mesh.add(core);
   if(kind==='comet'){
    for(let i=0;i<2;i++){
     const orbit=new T.Mesh(ring,cometRing);
     orbit.rotation.x=i?.72:-.72;orbit.scale.set(1.7,1.7,.18);mesh.add(orbit);
    }
   }
   this.scene.add(mesh);
  }
  mesh.visible=true;mesh.scale.set(s.width,s.width,s.length);
  mesh.position.copy(origin);mesh.quaternion.setFromUnitVectors(forward,direction);
  const velocity=direction.clone().multiplyScalar(s.speed);
  if(kind==='lance')velocity.y+=4;
  const cast=options.cast||this.liberation?.cast(kind,s.damage,origin);
  this.liberation?.projectile(kind,origin,s.damage,cast);
  this.shots.push({mesh,kind,target,aimPart:options.aimPart,v:velocity,life:s.life,trail:[],sampleTime:0,cast,power:s.damage*(options.scale||1),
   from:origin.clone(),pierced:new Set(),pierce:(this.liberation?.v('Phase Ammunition')||0)+(kind==='lance'&&this.liberation?.v('Prismatic Lance')?8:0)+(kind==='lance'?this.liberation?.loadout?.param('sunlance','pierce',0)||0:0),
   falloff:kind==='lance'?this.liberation?.loadout?.param('sunlance','falloff',1)??1:1});
  this.castKind=kind;this.castRemaining=kind==='comet'?.36:.23;
  // A Light Volley release fires one comet per locked target in the same frame: the supplied volley clip plays once for the
  // whole fan (options.sound===false on the later projectiles), while Sunlance and Sunburst keep their existing reports.
  if(kind==='comet'){if(options.sound!==false)sfx.play('luxVolley',{at:origin,volume:1,priority:true});}
  else if(kind==='lance'){sfx.play('luxLance',{at:origin,volume:1,priority:true});if(this.active){juice.release(true);juice.recoil(2.5,JUICE.lanceFov.pull);}}
  else{sfx.play('luxSunburst',{at:origin,volume:1});if(this.active)juice.recoil(.6);}
  if(kind!=='comet')this.effects.burst(kind,origin,direction,false);else this.effects.solar?.('comet',origin,direction,false);
  return true;
 }
 clearLance(){
  this.lanceCharge=0;
  this.effects.lanceGather.visible=false;this.effects.lanceSeal.visible=false;
 }
 chargeLance(held,dt){
  if(!held){this.clearLance();return false;}
  if(this.cool.lance>0)return false;
  if(this.energy+1e-8<SOLAR_CONFIG.attackCosts.lance){
   this.lanceCharge=0;this.lowEnergy(this.liberation?.loadout?this.liberation.loadoutCost?.(SOLAR_CONFIG.attackCosts.lance,'lance')??SOLAR_CONFIG.attackCosts.lance:SOLAR_CONFIG.attackCosts.lance);
   return false;
  }
  this.lanceCharge=Math.min(this.lanceChargeTime,this.lanceCharge+dt*(1+(this.liberation?.v('Overclock Chip')||0)/100));
  return this.lanceCharge>=this.lanceChargeTime-1e-8;
 }
 clearLocks(){
  this.locks=[];this.lockParts=new Map();this.charging=false;this.volleyHold=0;
  this.pendingTarget=null;this.pendingTime=0;
  this.pendingMark.visible=false;
  this.marks.forEach(mark=>mark.visible=false);
 }
 lock(origin,aim,dt){
  this.locks=this.locks.filter(targetable);
  if(this.locks.length>=this.lockCap)return;
  let best=null,bestAlignment=.90;
  const delta=new T.Vector3();
  const candidates=[...(this.liberation?.lockUnits(this.getUnits())||this.getUnits())];
  for(const missile of this.getMissiles?.()||[]){if(!missile.alive)continue;let target=this.missileLockTargets.get(missile.id);if(!target){target={id:missile.id,kind:'missile',missile,get alive(){return this.missile.alive;},get shapes(){const m=this.missile,center=m.position.clone().addScaledVector(m.direction,4);return[{part:'missile',center,half:{x:m.radius,y:4.1,z:m.radius}}];}};this.missileLockTargets.set(missile.id,target);}else target.missile=missile;candidates.push(target);}
  for(const unit of candidates){
   const rule=this.liberation?.lockRule?.(unit,this.locks);if(rule==='skip')continue;
   if(!['robot','missile'].includes(unit.kind)||!targetable(unit)||(unit.kind==='robot'&&rule!=='repeat'&&!this.liberation?.v('Constellation')&&this.locks.includes(unit)&&!hasFreeHardpoint(unit,this.lockParts?.get(unit))))continue;
   const center=(aimWeapon(unit,origin,aim,new Set(this.lockParts?.get(unit)||[]))||aimWeapon(unit,origin,aim)||unit.shapes[0]).center;
   const distance=delta.copy(center).sub(origin).length();
   if(distance>140||distance<.1)continue;
   const alignment=delta.dot(aim)/distance;
   if(alignment<.90||(unit!==this.pendingTarget&&alignment<bestAlignment)||!this.visible(origin,center))continue;
   best=unit;bestAlignment=alignment;
   if(unit===this.pendingTarget)break;
  }
  if(best!==this.pendingTarget){this.pendingTarget=best;this.pendingTime=0;}
  if(!best)return;
  this.pendingTime+=dt*(1+(this.liberation?.v('Overclock Chip')||0)/100);
  if(this.pendingTime>=this.lockAcquireTime-1e-8){
   const part=aimWeapon(best,origin,aim,new Set(this.lockParts?.get(best)||[]))?.part||aimWeapon(best,origin,aim)?.part||null;
   (this.lockParts??=new Map()).set(best,[...(this.lockParts.get(best)||[]),part]);
   this.locks.push(best);this.pendingTarget=null;this.pendingTime=0;this.effects.lockPing?.(targetShape(best,part).center);sfx.play('luxLockPing',{at:targetShape(best,part).center,volume:1});
  }
 }
 drawLocks(camera){
  for(const [i,mark] of this.marks.entries()){
   const unit=this.locks[i];
   mark.visible=!!unit;
   if(!unit)continue;
   const before=this.locks.slice(0,i).filter(u=>u===unit).length;mark.position.copy(targetShape(unit,this.lockParts?.get(unit)?.[before]).center);mark.scale.setScalar(1.5*(1+.06*Math.sin(this.effects.clock*7+i)));
   mark.quaternion.copy(camera.quaternion);if(mark.userData.reticle)mark.rotateZ(this.effects.clock*.9+i);
  }
  const pending=this.pendingTarget;
  this.pendingMark.visible=!!pending;
  if(pending){
   this.pendingMark.position.copy(pending.shapes[0].center);
   this.pendingMark.quaternion.copy(camera.quaternion);
   this.pendingMark.scale.setScalar(2.8-1.3*this.pendingTime/this.lockAcquireTime);this.pendingMark.rotateZ(-this.effects.clock*3);
  }
 }
 stepShots(dt){
  for(let i=this.shots.length-1;i>=0;i--){
   const shot=this.shots[i],s=spells[shot.kind],p=shot.mesh.position;
   const step=Math.min(dt,shot.life);
   if(shot.kind==='lance')shot.v.y-=9*step;
   if(shot.target?.alive&&shot.target.shapes.length){
    const toward=new T.Vector3().copy(targetShape(shot.target,shot.aimPart).center).sub(p).normalize();
    shot.v.lerp(toward.multiplyScalar(s.speed),1-Math.exp(-8*step)).normalize().multiplyScalar(s.speed);
   }
   const end=p.clone().addScaledVector(shot.v,step),hit=this.traceBolt(p,end,shot.pierced);
   this.liberation?.sunTransit(shot,p,hit?.point||end);
   shot.life-=step;
   if(hit){
     hit.cast=shot.cast;const dealt=this.onHit(hit,new T.Vector3().copy(hit.point),shot.power,shot.kind);
    this.liberation?.solarImpact(shot,hit);
    this.effects.burst(shot.kind,hit.point,shot.v,true);
    // The supplied spell strike is the lock-on volley's detonation, one per comet that actually lands.
    if(shot.kind==='comet')sfx.play('luxVolleyImpact',{at:hit.point,volume:1});
     else if(shot.kind==='lance'&&dealt>0)sfx.play('energyHitConfirmation',{at:hit.point,volume:1,priority:true});
   }
   if(hit?.unit&&shot.pierce>0){this.liberation?.events.emit('penetration',{shot,hit});shot.pierce--;shot.pierced.add(hit.unit);shot.power*=shot.falloff??1;p.copy(hit.point);continue;}
   if(hit||shot.life<=0){this.liberation?.events.emit('projectileExpired',{shot,hit});this.recycle(shot);this.shots.splice(i,1);continue;}
   shot.sampleTime+=step;
   if(shot.sampleTime>=.018||!shot.trail.length){
    const point=shot.trail.length>=8?shot.trail.pop():new T.Vector3();
    shot.trail.unshift(point.copy(p));shot.sampleTime%=.018;
   }
   p.copy(end);shot.mesh.quaternion.setFromUnitVectors(forward,shot.v.clone().normalize());
   if(shot.kind==='comet')shot.mesh.rotateZ(shot.life*10);
  }
  this.effects.update(dt,this.shots);
 }
 update(dt){
  this.judgment.update(dt,this.player?.time??0,(center,radius)=>this.judgmentStrike(center,radius));
  if(!this.enabled||!this.active||!this.player.available()){this.setRadiance(0);return;}
  if(this.ragdoll.active){this.player.taps?.clear();this.player.keys?.clear?.(); /* nothing pressed while down is buffered */this.player.hurt.step(dt);this.ragdollStep(dt);this.player.frame();this.stepShots(dt);return;}this.ragdoll.update(dt);
  this.player.update(dt);this.updateVestments(dt);this.player.hurt.applyPose();this.stepShots(dt);
 }
}
export class LuxPlayer extends RiftPlayer {
 // Solar Blink recharges in half the Rift Warden's 2.5 s.
 get blinkCooldownSeconds(){return super.blinkCooldownSeconds*.5;}
 constructor(hero,options){
  super(hero,options,{hint:'WASD move · Space jump · Shift sprint (abilities work while sprinting) · Hold LMB Sunlance · Q Sunburst · Hold RMB zoom · Hold E Light Volley · Z Celestial Judgment (75)'+(LUX_SOLAR_DISC_ENABLED?' · C Solar Disc · Space / Shift altitude':'')+' · X Solar Blink (25) / return · Hold R recharge',
   actions:[['Jump / Up','Space'],['Hold Sunlance','Fire'],['Sunburst','KeyQ'],['Lock volley','KeyE'],['Judgment / Solar Flare','KeyZ'],...(LUX_SOLAR_DISC_ENABLED?[['Disc','KeyC'],['Down','ShiftLeft']]:[]),['Recharge','KeyR'],['Solar Blink','KeyX'],['Sunfall',LUX_ULTIMATE_KEY]],
    roofColor:'#ffdb65',roofThickness:.013,
   codes:['KeyW','KeyA','KeyS','KeyD','Space','KeyE','KeyF','KeyG','KeyQ','KeyC','KeyZ','KeyR','KeyX','ShiftLeft','ShiftRight',LUX_ULTIMATE_KEY]});
  this.rightButton='Zoom';this.jumpHeightScale=1.3;this.hud.classList.add('lux-player');
  const meter=document.createElement('div');
  meter.className='lux-energy';
  meter.innerHTML='<div><strong>Solar Energy</strong><span data-energy-value></span></div><progress aria-label="Solar Energy"></progress><em class="lux-energy-need" aria-live="polite"></em>';
  this.hud.append(meter);
  this.energyMeter=meter;
  this.energyBar=meter.querySelector('progress');
  this.energyLabel=meter.querySelector('[data-energy-value]');this.energyNeed=meter.querySelector('.lux-energy-need');this.lowWasOn=false;
 }
 // City Liberation Loadout: buttons of unequipped abilities hide; Sunfall only exists in a loadout.
 gateLoadout(){if(typeof this.hud?.querySelector!=='function')return;const L=this.hero.liberation?.loadout,signature=L?[...L.equipped].join():'';if(signature===this.loadoutHud)return;this.loadoutHud=signature;
  const hint=this.hud.querySelector('.violet-keys');if(hint){this.baseHint??=hint.textContent;const names=[['Sunlance','sunlance'],['Sunburst','sunburst'],['Light Volley','comet'],['Celestial Judgment','judgment'],['Solar Flare','solar-flare']];
   hint.textContent=this.baseHint.split(' · ').filter(part=>!L||!names.some(([name,id])=>part.includes(name)&&!L.allows(id))).join(' · ')+(L?.allows('sunfall')?' · '+LUX_ULTIMATE_KEY.slice(3)+' Sunfall':'')+(L?.allows('solar-cannon')?' · Hold '+LUX_ULTIMATE_KEY.slice(3)+' Solar Cannon (75, stand still)':'');}
  for(const [key,ability] of [['Fire','sunlance'],['KeyQ','sunburst'],['KeyE','comet'],['KeyZ','judgment'],[LUX_ULTIMATE_KEY,'sunfall']]){const button=this.hud.querySelector(`button[data-key="${key}"]`);if(button)button.hidden=L?!(L.allows(ability)||ability==='judgment'&&L.allows('solar-flare')||ability==='sunfall'&&L.allows('solar-cannon')):ability==='sunfall';}}
 enter(intro,respawn=true){
  const energy=this.hero.energy;
  super.enter(intro,respawn);
  this.hero.energy=energy;
  if(!respawn)this.grounded=false;
  this.updateEnergyHud();
 }
 exit(){
  const energy=this.hero.energy;
  super.exit();
  this.hero.energy=energy;
 }
 clear(){
  this.hero.rechargeSound?.hold(false);this.hero.lockSound?.hold(false);this.hero.lanceSound?.hold(false);super.clear();this.hero.setRadiance(0);this.hero.clearLocks();this.hero.clearLance();
  if(this.hero.solarMode==='communion'){
   this.hero.solarMode=null;this.hero.solarEffects.pillar.visible=false;
  }
 }
 blinkTime(){return this.hero.solarEffects.clock;}
 // Solar Blink costs energy (25; the Unbound Blink passive doubles it and removes the cooldown). Returning is free.
 blinkCost(){const base=SOLAR_CONFIG.attackCosts.blink,l=this.hero.liberation;return l?.loadout?(l.loadoutCost?.(base,'blink')??base):base;}
 canStartBlink(){return this.hero.energy+1e-8>=this.blinkCost();}
 blink(direction,roof=null){if(!this.anchor&&this.blinkCooldown<=0&&!this.canStartBlink()){this.hero.lowEnergy(this.blinkCost());return;}super.blink(direction,roof);}
 tickBlink(dt){super.tickBlink(dt);if(this.hero.liberation?.noBlinkCooldown?.())this.blinkCooldown=0;}
 get blinkRangeScale(){return 1.3;} // Solar Blink reaches 30% farther than the shared blink
 createBlinkAnchor(){return {};}
 // Solar Blink can also land on a Dreadnought's upper hull: the same rooftop marker shows on the deck, and the hero then rides it.
 aimBlink(direction,standingBuilding){
  const roof=super.aimBlink(direction,standingBuilding);
  if(roof||this.anchor||this.blinkCooldown>0||!this.canStartBlink())return roof;
  const deck=this.deckBlinkTarget(direction);
  if(!deck)return null;
  this.roofOutOfRange=false;this.roofMarker.visible=true;
  this.roofMarker.position.set(deck.x,deck.landing.y+.025,deck.z);this.roofMarker.scale.setScalar(deck.width);
  return deck;
 }
 deckBlinkTarget(direction){
  const decks=(this.getPlatforms?.()||[]).filter(d=>d.isPlatform&&d.id?.startsWith('dreadnought-deck')&&d.isActive?.());
  if(!decks.length)return null;
  const eye=this.camera.position.clone().addScaledVector(direction,this.camera.near),feet=this.hero.root.position;
  let best=null;
  for(const d of decks){
   const q=d.body.quaternion,inv=q.clone().invert(),o=eye.clone().sub(d.body.position).applyQuaternion(inv),v=direction.clone().applyQuaternion(inv);
   const hx=d.size[0]/2,hy=d.size[1]/2,hz=d.size[2]/2,pad=3;
   // Ray against the slab, padded upward so aiming at the hull just above or beside the deck still counts.
   let t0=0,t1=260;const lo=[-hx-pad,-hy-pad,-hz-pad],hi=[hx+pad,hy+pad+6,hz+pad],oa=[o.x,o.y,o.z],va=[v.x,v.y,v.z];let ok=true;
   for(let i=0;i<3&&ok;i++){if(Math.abs(va[i])<1e-6){if(oa[i]<lo[i]||oa[i]>hi[i])ok=false;}else{let a=(lo[i]-oa[i])/va[i],b=(hi[i]-oa[i])/va[i];if(a>b)[a,b]=[b,a];t0=Math.max(t0,a);t1=Math.min(t1,b);if(t0>t1)ok=false;}}
   if(!ok||(best&&t0>=best.t))continue;
   const px=THREE_clamp(o.x+v.x*t0,-hx+1.5,hx-1.5),pz=THREE_clamp(o.z+v.z*t0,-hz+1.5,hz-1.5);
   const landing=new T.Vector3(px,hy+.08,pz).applyQuaternion(q).add(d.body.position);
   if(Math.hypot(landing.x-feet.x,landing.z-feet.z)>112*this.blinkRangeScale||Math.abs(landing.y-feet.y)>90){this.roofOutOfRange=true;continue;}
   best={t:t0,landing,x:landing.x,z:landing.z,width:Math.max(3,Math.min(d.size[0],d.size[2])*.6)};
  }
  return best;
 }
 showBlink(from,to,direction,returning){if(!returning)this.hero.spend(SOLAR_CONFIG.attackCosts.blink,'blink');this.hero.liberation?.blink(from,to,returning);sfx.play('luxBlink',{at:from,volume:1,priority:true});this.hero.solarEffects.blink(from,to);this.frame();}
 updateSolarBlink(dt,allowed,standingBuilding){
  this.tickBlink(dt);
  if(allowed){
   const direction=this.camera.getWorldDirection(new T.Vector3());
   const roof=this.aimBlink(direction,standingBuilding);
   if(this.taps.has('KeyX'))this.blink(direction,roof);
  }else{
   this.roofMarker.visible=false;this.roofOutOfRange=false;
  }
  this.hud.toggleAttribute('data-roof-target',this.roofMarker.visible);
  this.hero.solarEffects.updateBlink(this.anchor);
 }
 updateEnergyHud(){
  const h=this.hero;
  if(!this.energyMeter)return;
  const empty=h.energy===0;
  this.energyMeter.toggleAttribute('data-empty',empty);
  this.energyMeter.toggleAttribute('data-insufficient',h.lowEnergyTime>0&&!empty);
  // Flash and shake on the moment the player is refused (restarts only after the last warning has ended), with the cost popup while it lasts.
  const low=h.lowEnergyTime>0;if(low&&!this.lowWasOn){this.energyMeter.classList.remove('lux-energy-denied');void this.energyMeter.offsetWidth;this.energyMeter.classList.add('lux-energy-denied');}
  if(low&&h.lowEnergyNeed)this.energyNeed.textContent='Needs '+Math.ceil(h.lowEnergyNeed-1e-8)+' energy';
  this.energyNeed.toggleAttribute('data-show',low&&h.lowEnergyNeed>0);this.lowWasOn=low;
  this.energyBar.max=Math.max(SOLAR_CONFIG.capacity,h.energy);this.energyBar.value=h.energy;
  this.energyLabel.textContent=empty?'Depleted':h.lowEnergyTime>0?'Low energy · '+Math.ceil(h.energy):
   Math.ceil(h.energy)+' / '+SOLAR_CONFIG.capacity;
 }
 moveDisc(dt,landing,allowInput=true){
  const p=this.hero.root.position,keys=this.keys;
  const f=Number(keys.has('KeyW'))-Number(keys.has('KeyS'))+this.stick.value.y;
  const r=Number(keys.has('KeyD'))-Number(keys.has('KeyA'))+this.stick.value.x;
  const vertical=Number(keys.has('Space'))-Number(keys.has('ShiftLeft')||keys.has('ShiftRight'));
  const speed=landing?SOLAR_CONFIG.glideSpeed:SOLAR_CONFIG.flightSpeed;
  const motion=new T.Vector3();
  if(allowInput)motion.set(Math.sin(this.yaw)*f-Math.cos(this.yaw)*r,0,
   Math.cos(this.yaw)*f+Math.sin(this.yaw)*r).clampLength(0,1);
  this.walking=false;
  for(const axis of ['x','z']){
   const next=p.clone();next[axis]+=motion[axis]*speed*dt;this.clamp(next);
   if(!this.sweep(p,next))p.copy(next);
  }
  this.vertical=landing?-SOLAR_CONFIG.landingSpeed:allowInput?vertical*SOLAR_CONFIG.climbSpeed:0;
  const next=this.clamp(p.clone().addScaledVector(up,this.vertical*dt));
  if(this.vertical<0&&this.landOnDeck(p,next)){
   this.finishLanding();return;
  }
  const roof=this.vertical<0&&this.roofBelow(next.x,next.z,p.y+.04,next.y-.14);
  if(roof){p.copy(roof.point).addScaledVector(up,.08);this.finishLanding();return;}
  const hit=this.sweep(p,next);
  if(hit)p.lerp(next,Math.max(0,hit.t-.02));
  else p.copy(next);
  this.grounded=p.y<=this.terrain(p.x,p.z)+.11;
  if(this.grounded&&this.vertical<0)this.finishLanding();
 }
 finishLanding(){
  this.grounded=true;
  this.vertical=0;
  if(this.hero.solarMode==='landing')this.hero.solarMode=null;
 }
 solarMovement(dt,allowInput,sprinting){
  const h=this.hero,c=SOLAR_CONFIG,held=this.keys;
  h.lowEnergyTime=Math.max(0,h.lowEnergyTime-dt);if(h.lowEnergyTime<=0)h.lowEnergyNeed=0;
  if(h.solarMode==='communion'&&(sprinting||!held.has('KeyR')))h.solarMode=null;
  if(!sprinting&&!h.solarMode&&this.grounded&&held.has('KeyR')&&!h.liberation?.communionBlocked?.()){
   h.solarMode='communion';h.windup=c.windup;h.clearLocks();h.clearLance();
   h.castRemaining=0;h.poseWeight=0;h.effects.cast(null);
  }
  if(h.solarMode==='communion'){
   super.move(dt,false);
   if(!this.grounded){h.solarMode=null;h.rechargeSound?.hold(false);return true;}
   const waiting=Math.min(dt,h.windup);
   h.windup-=waiting;
   if(dt-waiting>1e-8){const gain=(dt-waiting)*h.solarRecharge,max=c.capacity+(h.liberation?.v('Solar Reservoir')?50:0);
    h.liberation?.overflow(Math.max(0,h.energy+gain-max));h.energy=Math.min(max,h.energy+gain);h.liberation?.communion(dt-waiting);}
   h.rechargeSound?.hold(h.solarMode==='communion');
   return true;
  }
  if(LUX_SOLAR_DISC_ENABLED&&allowInput&&!sprinting&&this.taps.has('KeyC')){
   if(h.solarMode==='flight')h.solarMode=this.grounded?null:'landing';
   else if(h.energy>0){h.solarMode='flight';this.platform=null;}
   else h.lowEnergy(1);
  }
  if(h.solarMode==='flight'){
   const powered=Math.min(dt,h.energy/c.flightDrain);
   this.moveDisc(powered,false,allowInput);
   h.spend(powered*c.flightDrain);
   if(h.solarMode==='landing'&&dt>powered)this.moveDisc(dt-powered,true,allowInput);
  }else if(h.solarMode==='landing')this.moveDisc(dt,true,allowInput);
  else this.move(dt,allowInput,sprinting?c.sprintMultiplier:1);
  h.rechargeSound?.hold(false);
  return false;
 }
 poseCast(kind,ray){
  const h=this.hero,c=h.character;
  const aim=ray.clone();
  const weight=h.poseWeight;
  // The jump clip rolls the shoulders back. Keep both elbows in front of the cloak.
  if(!this.grounded&&this.vertical>0)aim.y=Math.min(0,aim.y);
  const side=new T.Vector3().crossVectors(up,aim).normalize();
  const recoil=h.castKind===kind?T.MathUtils.clamp(h.castRemaining/.23,0,1):0;
  const right=c.world('B_R_UpperArm');
  if(kind==='lance'){
   const gather=h.lanceCharge/h.lanceChargeTime;
   right.addScaledVector(aim,.70-.27*recoil-.24*Math.sin(gather*Math.PI))
    .addScaledVector(up,.13*recoil-.035);
   const support=c.world('B_L_UpperArm').lerp(right,.68).addScaledVector(up,-.08);
   c.arm('L',c.hand('L').lerp(support,weight));
  }else if(kind==='spray'){
   right.addScaledVector(aim,.61-.13*recoil).addScaledVector(side,.08)
    .addScaledVector(up,-.16+.08*recoil);
   const guard=c.world('B_L_UpperArm').addScaledVector(aim,.32).addScaledVector(up,-.23);
   c.arm('L',c.hand('L').lerp(guard,weight));
  }else{
   const release=!this.keys.has('KeyE')||h.cool.comet>0;
   const extend=release?.71:.50+(.09*(h.locks.length/h.lockCap));
   right.addScaledVector(aim,extend).addScaledVector(side,.11).addScaledVector(up,-.08);
   const focus=c.world('B_L_UpperArm').addScaledVector(aim,release?.40:.57)
    .addScaledVector(side,-.11).addScaledVector(up,release?-.16:0);
   c.arm('L',c.hand('L').lerp(focus,weight));
  }
  c.arm('R',c.hand('R').lerp(right,weight));
 }

 update(dt){
  const h=this.hero;
  this.hurt.step(dt);
  const lanceHeld=(this.keys.has('Fire')||this.keys.has('KeyF'))&&h.allows('sunlance');this.gateLoadout();
  const sprinting=this.grounded&&h.solarMode!=='flight'&&h.solarMode!=='landing'
   &&(this.keys.has('ShiftLeft')||this.keys.has('ShiftRight'));
  const channeling=this.solarMovement(dt,!lanceHeld,sprinting);
  this.frame();
  if(this.roofMarker){
   const feet=h.root.position;
   const roof=this.roofBelow(feet.x,feet.z,feet.y+.06,feet.y-.22);
   this.updateSolarBlink(dt,!channeling&&!lanceHeld,roof?.section?.building);
  }
  h.solarEffects.update(dt,h.root.position,h.solarMode,h.windup);
  const sprayClock=h.cool.spray>0?h.cool.spray-dt:0;
  h.cool.spray=Math.max(0,sprayClock);
  const lanceTime=Math.max(0,dt-h.cool.lance),volleyTime=Math.max(0,dt-h.cool.comet);
  h.cool.lance=Math.max(0,h.cool.lance-dt);
  h.cool.comet=Math.max(0,h.cool.comet-dt);h.cool.flare=Math.max(0,(h.cool.flare||0)-dt);
  h.castRemaining=Math.max(0,h.castRemaining-dt);
  // Solar Cannon (loadout ultimate): hold V standing still; moving, sprinting, channelling or flying cancels the charge.
  if(h.liberation?.cannon&&h.allows('solar-cannon')){
   const ray=this.camera.getWorldDirection(new T.Vector3()),eye=this.camera.position,end=eye.clone().addScaledVector(ray,380),aim=h.traceBolt(eye,end)?.point||end;
   const busy=h.liberation.cannon.update(dt,{held:this.keys.has(LUX_ULTIMATE_KEY),pressed:this.taps.has(LUX_ULTIMATE_KEY),aim,
    moving:sprinting||channeling||this.walking||!this.grounded||h.solarMode==='flight'||h.solarMode==='landing'});
   if(busy){
    h.clearLocks();h.clearLance();h.castRemaining=0;
    this.updateEnergyHud();this.face(dt,true);h.character.update('Idle',dt);
    // Both arms straight up and slightly out: a Y above the head.
    // "Out" comes from the real shoulder line (the model's left is +X when facing +Z), so the hands never cross.
    const lateral=h.character.world('B_L_UpperArm').sub(h.character.world('B_R_UpperArm'));lateral.y=0;lateral.normalize();
    for(const side of ['L','R']){const shoulder=h.character.world('B_'+side+'_UpperArm'),out=lateral.clone().multiplyScalar(side==='L'?1:-1);
     const hand=shoulder.addScaledVector(up,SOLAR_CANNON_ARM_REACH).addScaledVector(out,.3);h.character.arm(side,h.character.hand(side).lerp(hand,1-Math.exp(-14*dt)));}
    this.output.textContent='Solar Cannon · '+busy.label;this.taps.clear();return;
   }
  }
  if(channeling){
   this.updateEnergyHud();
   this.face(dt,true);
   h.character.update('Idle',dt);
   const gather=new T.Vector3(Math.sin(this.yaw),0,Math.cos(this.yaw)).multiplyScalar(.26);
   for(const side of ['L','R']){
    const hand=h.character.world('B_'+side+'_UpperArm').add(gather).addScaledVector(up,.05);
    h.character.arm(side,h.character.hand(side).lerp(hand,1-h.windup/SOLAR_CONFIG.windup));
   }
   this.output.textContent=h.windup>0?'Solar Communion · Gathering light':
    h.energy>=SOLAR_CONFIG.capacity?'Solar Communion · Full':'Solar Communion · Recharging';
   this.taps.clear();
   return;
  }
  const down=k=>this.keys.has(k)||this.taps.has(k);
  const lanceReady=h.chargeLance(lanceHeld,lanceTime);
  h.lanceSound?.hold(h.lanceCharge>0&&!lanceReady);
  if(h.lanceCharge>0){const f=Math.min(1,h.lanceCharge/h.lanceChargeTime);juice.charge(f);if(lanceReady&&!h.lanceWasReady){h.lanceWasReady=true;juice.ready();}}else h.lanceWasReady=false;
  const spray=(down('KeyQ')||down('KeyG'))&&h.allows('sunburst');
  const volleyHeld=this.keys.has('KeyE')&&h.allows('comet');
  const canPayForComet=h.energy+1e-8>=SOLAR_CONFIG.attackCosts.comet;
  const wantsVolley=volleyHeld&&!h.cool.comet&&(canPayForComet||h.charging);
  if(volleyHeld&&!h.cool.comet&&!canPayForComet)h.lowEnergy(SOLAR_CONFIG.attackCosts.comet);
  const pose=h.lanceCharge>0?'lance':wantsVolley||h.charging?'comet':spray?'spray':h.castRemaining?h.castKind:null;
  this.face(dt,!!pose||lanceHeld);
  const onDisc=h.solarMode==='flight'||h.solarMode==='landing';
  const clip=onDisc?'Idle':this.grounded?(this.walking?'Run':'Idle'):(this.vertical>0?'Jump':'Fall');
  h.character.update(clip,dt,{loop:this.grounded,rate:sprinting&&this.walking&&this.grounded?SOLAR_CONFIG.sprintMultiplier:1});
  const ray=this.camera.getWorldDirection(new T.Vector3()),eye=this.camera.position;
  const end=eye.clone().addScaledVector(ray,380),aim=h.traceBolt(eye,end)?.point||end;
  if(pose)h.poseKind=pose;
  h.poseWeight=T.MathUtils.damp(h.poseWeight,pose?1:0,pose?40:18,dt);
  if(h.poseWeight>.01)this.poseCast(h.poseKind,ray);
  const origin=h.character.hand('R'),dir=new T.Vector3().copy(aim).sub(origin).normalize();
  if(this.taps.has('KeyZ')&&h.allows('solar-flare'))h.castFlare();
  else if(this.taps.has('KeyZ')&&!h.castJudgment(aim)&&!h.judgment.busy&&h.judgment.ready&&h.allows('judgment'))h.lowEnergyTime=.65;
  if(this.taps.has(LUX_ULTIMATE_KEY)&&h.liberation?.loadout?.allows('sunfall'))h.liberation.castUltimate?.(aim,origin,ray);
  if(lanceReady&&h.shoot('lance',origin,dir)){
   h.lanceCharge=0;h.cool.lance=h.lanceGap;
  }
  if(spray&&sprayClock<=0){
   const right=new T.Vector3().crossVectors(dir,up).normalize(),vertical=right.clone().cross(dir);
   // Carry the remainder across frames so 30 and 60 FPS do not quantize the fire rate differently.
   let nextShot=sprayClock;
   while(nextShot<=0){
    const angle=Math.random()*Math.PI*2,r=h.spraySpread*Math.sqrt(Math.random());
    const velocity=dir.clone().addScaledVector(right,r*Math.cos(angle))
     .addScaledVector(vertical,r*Math.sin(angle)).normalize();
    if(!h.shoot('spray',origin,velocity)){nextShot=0;break;}
    nextShot+=h.sprayGap;
   }
   h.cool.spray=nextShot;
  }
  h.lockSound?.hold(!!wantsVolley);
  if(wantsVolley){
   h.charging=true;
   const hadLock=h.locks.some(targetable);
   h.lock(origin,ray,volleyTime);
   h.volleyHold=hadLock&&h.locks.length?h.volleyHold+volleyTime:0;
  }
  const volleyReady=h.locks.length>=h.lockCap||h.volleyHold>=volleyHoldWindow-1e-8;
  if(h.charging&&(!volleyHeld||volleyReady)){
   const locked=h.locks.filter(targetable);
   const size=Math.min(locked.length,Math.floor((h.energy+1e-8)/SOLAR_CONFIG.attackCosts.comet));
   if(size<locked.length)h.lowEnergy(SOLAR_CONFIG.attackCosts.comet*(size+1));
   const cast=size?h.liberation?.cast('comet',spells.comet.damage,origin):null;
   const seen=new Map(),parts=h.lockParts;
   for(const [i,u] of locked.slice(0,size).entries()){
    const fan=dir.clone().applyAxisAngle(up,(i-(size-1)/2)*.28),k=seen.get(u)||0;seen.set(u,k+1);
    h.shoot('comet',origin,fan.addScaledVector(up,.4).normalize(),u,{cast,aimPart:parts?.get(u)?.[k],sound:i===0});
   }
   if(size){h.liberation?.nursery(locked[0],cast);h.effects.burst('comet',origin,dir,false);h.cool.comet=spells.comet.gap;}
   h.clearLocks();
  }
  const lanceProgress=h.lanceCharge/h.lanceChargeTime;
  h.effects.cast(pose,h.character.hand(pose==='comet'&&wantsVolley?'L':'R'),dir,
   pose==='comet'?(h.locks.length+h.pendingTime/h.lockAcquireTime)/h.lockCap:Math.min(1,h.castRemaining/.23),lanceProgress,this.camera.aspect,h.root.position);
  h.drawLocks(this.camera);
  this.updateEnergyHud();
  const progress=h.pendingTarget?' · Acquiring '+Math.floor(100*h.pendingTime/h.lockAcquireTime)+'%':'';
  const spellStatus=lanceProgress?'Sunlance · Charging '+Math.floor(lanceProgress*100)+'%':
   h.charging?'Targets locked '+h.locks.length+' / '+h.lockCap+progress:
   lanceHeld&&h.cool.lance?'Sunlance · '+h.cool.lance.toFixed(1)+'s':
   h.solarMode==='landing'?'Solar Disc · Landing':h.solarMode==='flight'?'Solar Disc · Flying':
   h.cool.comet?'Light volley '+h.cool.comet.toFixed(1)+'s':'Light volley ready';
  this.output.textContent=this.roofMarker?spellStatus+' · '+this.blinkStatus('Solar Blink'):spellStatus;
  this.taps.clear();
 }
}
export {aimWeapon,targetShape,WALKER_WEAPON_PARTS};
