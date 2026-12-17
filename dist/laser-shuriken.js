import * as THREE from './vendor/three.module.js';
import {terrainHeight} from './runner-motion.js?v=feedback1';
import {CodeStar} from './laser-star-code.js?v=3';
import {juice} from './juice.js?v=legion-1';
import {sfx} from './sfx.js?v=legion-1';
const SOUND_FALLOFF=90;   // metres from Kage at which the shuriken's loop reaches its quiet floor
const _f=new THREE.Vector3(),_u=new THREE.Vector3(),_n=new THREE.Vector3(),_z=new THREE.Vector3(0,0,1),_y=new THREE.Vector3(0,1,0),_q=new THREE.Quaternion(),_s=new THREE.Quaternion();

const RING_TUBE_RADIUS=.045;
const HAND_OFFSET=.22;
const SPAWN_HAND_OFFSET=HAND_OFFSET*1.2;
// While charging the star floats above Kage's head instead of sitting in front of him: its lowest edge stays clear of the top of his
// head, so the bigger it grows the higher it rises and the model stays visible.
const HEAD_CLEARANCE=.25,LIFT_PER_RADIUS=.72,HEAD_TOP=.3;

// Optional uploaded model for the blade (ignored in public checkouts, so the code-drawn star is the fallback).
let starModel=null;
export function loadStarModel(){
 if(!starModel)starModel=typeof fetch==='function'&&typeof location!=='undefined'?fetch('city-assets/licensed-weapons/digital-shuriken.json?v=r378x').then(r=>r.ok?r.json():null).catch(()=>null):Promise.resolve(null);
 return starModel;
}

export class LaserShuriken {
 constructor(hero,config){
  this.hero=hero;this.c=config;this.look=new CodeStar(hero);this.mesh=this.look.root;
  loadStarModel().then(m=>{if(m)this.look.useModel(m);});
  const rangeGeometry=new THREE.RingGeometry(.94,1,64).rotateX(-Math.PI/2);
  const rangeMaterial=new THREE.MeshBasicMaterial({color:0xb5a4ff,side:THREE.DoubleSide,
   transparent:true,opacity:.9,depthWrite:false,toneMapped:false});
  this.groundRange=new THREE.Mesh(rangeGeometry,rangeMaterial);hero.scene.add(this.groundRange);
  this.direction=new THREE.Vector3();this.seen=new Set();this.reset();
 }
 reset(){
  this.look?.reset();
  this.state='ready';this.held=false;this.charge=0;this.host=this.recent=null;
  this.groundRange.visible=false;
  this.mesh.visible=false;this.seen.clear();this.stopSound();
 }
 stopSound(){
  sfx.stopLoop('shuriken-charge');
 }
 sound(){
  // Charge glitch loop: faint at the start of the charge, full at max power (the loop fades itself out shortly after charging stops).
  // The glitch loop runs from the first charge through the throw, the flight and the grind, without restarting on arrival; it is cut when
  // the star returns or vanishes. While the star is away its volume follows how far it is from Kage (loud nearby, faint when far).
  if((this.state!=='charging'&&this.state!=='flying'&&this.state!=='grinding')||!this.mesh.visible)sfx.stopLoop('shuriken-charge');
  else if(this.hero.shurikenConfig?.feedback?.sound!==false){
   const away=this.state!=='charging',distance=away?this.mesh.position.distanceTo(this.hero.root.position):0;
   const volume=away?Math.max(.06,1-distance/SOUND_FALLOFF):.12+.88*this.power*this.power;
   sfx.loop('shuriken-charge','shurikenCharge',{at:this.mesh.position,volume});
  }
 }
 get power(){return Math.min(1,this.charge/this.c.chargeSeconds);}
 get radius(){return THREE.MathUtils.lerp(this.c.minRadius,this.c.maxRadius,this.power)*(this.variant()==='wide-shuriken'?this.param('scale',1.6):1);}
 // The star is drawn smaller than its true hit radius (visualScale) so a charged star does not cover the screen; hits and the ground ring use `radius`.
 get visualRadius(){return this.radius*(this.c.visualScale??1);}
 // Where the star floats while it charges (and where a thrown star starts).
 chargePosition(){
  const character=this.hero.character,position=this.holdPosition(SPAWN_HAND_OFFSET),head=character.world?.('B_Head');
  if(head)position.y=Math.max(position.y,head.y+HEAD_TOP+HEAD_CLEARANCE+this.visualRadius*LIFT_PER_RADIUS);
  return position;
 }
 holdPosition(offset=HAND_OFFSET){
  const position=this.hero.character.hand('R').clone();
  position.y+=offset;
  return position;
 }
 showGroundRange(center){
  const ring=this.groundRange,radius=this.radius;
  ring.position.set(center.x,0,center.z);
  ring.scale.set(radius,1,radius);
  // Sample the perimeter once on impact so the outline follows raised terrain.
  const vertices=ring.geometry.attributes.position;
  for(let i=0;i<vertices.count;i++){
   const x=center.x+vertices.getX(i)*radius,z=center.z+vertices.getZ(i)*radius;
   vertices.setY(i,terrainHeight(x,z)+.055);
  }
  vertices.needsUpdate=true;
  ring.geometry.computeBoundingSphere();
  ring.visible=true;
 }
 stop(impact){
  this.state='grinding';this.age=0;this.tick=0;
  if(this.hero.shurikenConfig?.feedback?.sound!==false)sfx.play('starContact',{at:this.mesh.position,rate:.73});
  if(impact?.kind==='ground'){
   const p=this.mesh.position;
   p.y=terrainHeight(p.x,p.z)+RING_TUBE_RADIUS*this.radius+.02;
   this.showGroundRange(p);
   return;
  }
  // A slow pass across a large hull can last longer than the timing grace.
  for(const unit of this.hero.getDashEnemies()){
   if(!unit.alive||unit.hidden||unit.dashPhased)continue;
   const near=this.hero.shurikenWorld.nearest(unit,this.mesh.position);
   if(near&&near.distance<=this.radius&&!this.hero.shurikenWorld.flightSolid(this.mesh.position,near.point,0,true)){
    this.host=unit;this.local=unit.entity.root.worldToLocal(this.mesh.position.clone());return;
   }
  }
  if(this.recent?.unit.alive&&this.grace>0){
   this.host=this.recent.unit;
   this.mesh.position.copy(this.host.entity.root.localToWorld(this.local.clone()));
  }
 }
 // City Liberation Loadout variants: 'wide-shuriken' is larger with a cooldown once it is back in hand;
 // 'ricochet-star' bounces from enemy to enemy and cannot be stopped.
 variant(){return this.hero.liberation?.loadout?.variant('laser-star')||null;}
 param(key,fallback){return this.hero.liberation?.loadout?.param('laser-star',key,fallback)??fallback;}
 recall(){this.state='returning';this.groundRange.visible=false;this.seen.clear();if(this.hero.shurikenConfig?.feedback?.sound!==false)sfx.play('shurikenReturn',{at:this.mesh.position,volume:1});}
 // How much of the flight path the trailing tear should cover.
 drive(dt){
  const returning=this.state==='returning',trail=returning?Math.min(10,this.mesh.position.distanceTo(this.holdPosition())):Math.min(14,(this.travel||0)+.5);
  this.look.update(dt,{state:this.state,power:this.power,radius:this.visualRadius,direction:this.direction,camera:this.hero.camera,trail});
 }
 update(dt,held){
  const c=this.c,h=this.hero,p=this.mesh.position,world=h.shurikenWorld;this.cd=Math.max(0,(this.cd||0)-dt);
  const pressed=held&&!this.held,released=!held&&this.held;this.held=held;
  if(pressed){
   if(this.state==='ready'&&this.cd<=0){this.state='charging';this.charge=0;this.mesh.visible=true;if(this.hero.shurikenConfig?.feedback?.sound!==false)sfx.play('shurikenWind',{at:this.mesh.position,volume:1,priority:true});}
   else if(this.state==='flying'){if(this.variant()!=='ricochet-star')this.stop();}
   else if(this.state==='grinding')this.recall();
  }
  if(this.state==='ready'){this.drive(dt);return;}
  if(this.state==='charging'){
   p.copy(this.chargePosition());this.charge=Math.min(c.chargeSeconds,this.charge+dt*(1+(h.liberation?.v('Overclock Chip')||0)/100));
   if(released){
    this.direction.copy(h.aim()).sub(p).normalize();this.state='flying';this.cd=c.cooldown??10;this.travel=0;this.bounces=0;this.bounceFactor=1;h.liberation?.cast('laser-grind',this.c.grindDamage||65,p);
    this.grace=0;this.seen.clear();this.host=this.recent=null;h.throwPose=.18;if(this.hero.shurikenConfig?.feedback?.sound!==false)sfx.play('shurikenThrow',{at:p,volume:1,priority:true});if(h.active)juice.recoil(.4);
   }
  }
  if(this.state==='flying'||this.state==='returning'){
   const returning=this.state==='returning',hand=returning?this.holdPosition():null;
   if(returning)this.direction.copy(hand).sub(p).normalize();
   const distance=returning?Math.min(c.returnSpeed*dt,p.distanceTo(hand)):Math.min(c.speed*dt,c.range-this.travel);
   const end=p.clone().addScaledVector(this.direction,distance);
   const wall=!returning&&world.flightSolid(p,end,.1,true);
   if(wall)end.copy(wall.point);
   this.grace-=dt;
   const threat=world.traceThreat?.(p,end,this.radius);
   for(const hit of [...world.enemies(p,end,this.radius),threat].filter(Boolean)){
    const key=hit.unit||hit.missile||hit.orb;
    if(this.seen.has(key))continue;
    this.seen.add(key);h.hit(hit,(returning?c.recallDamage:c.throwDamage)*(this.bounceFactor??1),'laser-shuriken');this.look.impact(hit);
    // Ricochet: turn toward the next enemy within reach, losing damage with each bounce.
    if(!returning&&hit.unit&&this.variant()==='ricochet-star'&&(this.bounces??0)<this.param('bounces',3)){
     const from=new THREE.Vector3().copy(hit.point),next=h.getDashEnemies().filter(u=>u.alive&&!u.hidden&&!u.dashPhased&&!this.seen.has(u)&&u.shapes.length)
      .map(u=>({u,point:new THREE.Vector3().copy(u.shapes[0].center)})).filter(t=>t.point.distanceTo(from)<=this.param('radius',15)&&!world.flightSolid(from,t.point,0,true)).sort((a,b)=>a.point.distanceTo(from)-b.point.distanceTo(from))[0];
     if(next){if(this.hero.shurikenConfig?.feedback?.sound!==false)sfx.play('starContact',{at:from,rate:1.4});this.bounces=(this.bounces??0)+1;this.bounceFactor=(this.bounceFactor??1)*this.param('falloff',.75);this.direction.copy(next.point).sub(from).normalize();this.travel=Math.max(0,this.travel-this.param('radius',15));}
    }
    if(!returning&&hit.unit?.alive){
     this.recent=hit;this.grace=c.stopGrace;
     this.local=hit.unit.entity.root.worldToLocal(new THREE.Vector3().copy(hit.point));
    }
   }
   this.travel+=p.distanceTo(end);p.copy(end);
   if(returning&&p.distanceToSquared(hand)<.0001){this.reset();this.held=held;return;}
   if(!returning&&(wall||this.travel>=c.range-.001)){if(this.variant()==='ricochet-star')this.recall();else this.stop(wall);}
  }
  if(this.state==='grinding'){
   if(this.host?.alive)this.host.entity.root.localToWorld(p.copy(this.local));
   this.age+=dt;this.tick-=dt;
   if(this.tick<=0&&this.age<=c.grindSeconds){
    this.tick+=c.tickSeconds;
    for(const unit of h.getDashEnemies()){
     if(!unit.alive||unit.hidden||unit.dashPhased)continue;
     const near=world.nearest(unit,p);
     if(!near||near.distance>this.radius||world.flightSolid(p,near.point,0,true))continue;
     h.hit({kind:'unit',unit,point:near.point,part:near.part},THREE.MathUtils.lerp(c.minDps,c.maxDps,this.power)*c.tickSeconds,'laser-grind');this.look.impact({unit,point:near.point},{grind:true});
    }
   }
   if(this.age>=c.grindSeconds)this.recall();
  }
  this.spin=(this.spin||0)+dt*(8+this.power*28);
  // Flat (lying horizontal) while charging, flying and grinding.
  this.mesh.rotation.x=-Math.PI/2;this.mesh.rotation.z=this.spin;
  this.mesh.scale.setScalar(this.visualRadius);
  this.drive(dt);
  this.sound();
 }
 // While held, turn the disc mostly edge-on to the player's view so it reads as a thin spinning blade, not a screen-filling face.
 orientEdgeOn(){
  const cam=this.hero.camera,fwd=_f.set(0,0,-1).applyQuaternion(cam.quaternion),up=_u.set(0,1,0).applyQuaternion(cam.quaternion);
  const n=_n.copy(fwd).applyAxisAngle(up,THREE.MathUtils.degToRad(this.c.chargeTilt??75));
  _q.setFromUnitVectors(_z,n);_s.setFromAxisAngle(_z,this.spin);this.mesh.quaternion.copy(_q).multiply(_s);
 }
 get label(){return ({ready:(this.cd||0)>0?'SHURIKEN '+Math.ceil(this.cd)+'s':'DIGITAL SHURIKEN',charging:'RELEASE · '+Math.round(this.power*100)+'%',flying:'STOP STAR',grinding:'RECALL STAR',returning:'RETURNING'})[this.state];}
}
