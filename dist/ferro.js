import * as T from './vendor/three.module.js';
import {ManualHeroControls} from './manual-hero-controls.js?v=tc-1';
import {RailMotion} from './rail-motion.js?v=ferro-1';
import {createRailView} from './rail-view.js?v=merge-3';
import {sfx} from './sfx.js?v=merge-3';

const codes=['ShiftLeft','ShiftRight','KeyW','KeyS','KeyA','KeyD','KeyQ','KeyE','KeyC','Space','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','KeyF','KeyR'];
const hint='Shift paint & grind · W push · S brake · A/D carve · ↑/↓ ramp · Q/E lean · C pump · Space jump · R face camera · Click ink shot';
const v=(x,y,z)=>new T.Vector3(x,y,z);

export class Ferro {
 constructor(scene,options){
  this.root=new T.Group();this.root.name='Cyber Painter';scene.add(this.root);
  this.active=false;this.enabled=false;
  this.velocity=v();
  this.player=new FerroControls(this,options);
  this.sim=new RailMotion(this.player);
  this.view=createRailView(scene,this.sim,options.painterModel,this.root);
  this.tracer=new T.Line(new T.BufferGeometry().setFromPoints([v(),v()]),new T.LineBasicMaterial({color:0xff2da9}));
  this.tracer.frustumCulled=false;scene.add(this.tracer);
  this.setEnabled(false);
 }
 reset(yaw=Math.PI){
  const {spawn:p}=this.player;
  this.sim.reset();
  Object.assign(this.sim,{x:p.x,y:this.player.floor(p.x,p.z),z:p.z,yaw:Math.PI-yaw});
  this.root.position.set(this.sim.x,this.sim.y,this.sim.z);
  this.velocity.set(0,0,0);this.view.track.count=0;this.tracer.visible=false;
  this.player.yaw=yaw;this.player.pitch=-.2;this.player.clear();
  this.cooldown=0;this.dead=false;this.pose({});
 }
 setEnabled(value){
  if(!value)this.player.exit();
  this.enabled=value;this.root.visible=value;this.view.track.visible=value;
  this.reset();
 }
 pose(input){
  this.view.draw(input);
 }
 receiveEyeHit(point,power){
  if(!this.active||this.dead)return false;
  return this.onLiberationHit?.(power)??true;
 }
 update(dt){
  if(!this.active||this.dead||!this.player.available())return;
  const s=this.sim,p=this.player,k=p.keys;
  const input={rail:k.has('ShiftLeft')||k.has('ShiftRight'),push:k.has('KeyW'),brake:k.has('KeyS'),
   turn:+(k.has('KeyD')||k.has('ArrowRight'))-(k.has('KeyA')||k.has('ArrowLeft')),
   slope:+k.has('ArrowUp')-k.has('ArrowDown'),lean:+k.has('KeyE')-k.has('KeyQ'),
   crouch:k.has('KeyC'),jump:k.has('Space')};
  // Cinematics, checkpoints and enemy displacement can move the actor externally.
  if(Math.hypot(s.x-this.root.position.x,s.y-this.root.position.y,s.z-this.root.position.z)>.35){
   s.reset();const {x,y,z}=this.root.position;Object.assign(s,{x,y,z});
   s.yaw=Math.PI-p.yaw;
   if(s.y>p.floor(s.x,s.z)+.25)s.launch(0);
  }
  if(k.has('KeyR')&&s.mode==='ground')s.yaw=Math.PI-p.yaw;
  const yaw=s.yaw;
  s.update(dt,input);p.yaw-=s.yaw-yaw;
  this.velocity.set(s.x,s.y,s.z).sub(this.root.position).multiplyScalar(1/Math.max(dt,.001));
  this.root.position.set(s.x,s.y,s.z);
  input.fire=(k.has('Fire')||k.has('KeyF'))&&s.mode!=='wipeout';
  this.pose(input);
  this.cooldown-=dt;this.tracer.visible=this.cooldown>.115;
  if(input.fire&&this.cooldown<=0){
   this.cooldown=.18;p.frame();
   const from=p.cameraFocus(),end=p.camera.position.clone().addScaledVector(p.camera.getWorldDirection(v()),250);
   const hit=p.shoot(from,end);
   if(hit?.point){end.copy(hit.point);this.view.splash(end,19,1.3);}
   from.copy(this.view.tip);
   this.view.splash(from,7,.62);
   this.tracer.material.color.setHex([0x0cffff,0xff31b8,0xffac17][Math.floor(s.clock*5)%3]);
   const line=this.tracer.geometry.attributes.position;
   line.setXYZ(0,from.x,from.y,from.z);line.setXYZ(1,end.x,end.y,end.z);line.needsUpdate=true;
   this.tracer.visible=true;sfx.play('laserSmall',{at:from,volume:.5});
  }
  p.output.textContent='Cyber Painter · '+s.mode+' · '+Math.round(s.speed*3.6)+' km/h · '+
   (s.notice|| (Math.abs(s.bank)>.2?(s.bank>0?'Lean right (E)':'Lean left (Q)'):s.mode==='air'?'Press Shift on descent':'Balanced'));
 }
}

class FerroControls extends ManualHeroControls{
 constructor(hero,options){
  super(hero,options,{codes,hint,actions:[]});
  this.cameraDistance=10;this.cameraHeight=3.1;
  this.hud.querySelector('.violet-keys').hidden=true;
  this.output.style.cssText='top:12px;bottom:auto';
 }
 enter(intro={}){
  const h=this.hero;
  h.reset(intro?.yaw??Math.PI);h.active=true;this.hud.hidden=false;
  this.controls.enabled=false;this.frame();this.lock();
 }
 exit(){
  if(!this.hero.active)return;
  this.clear();this.hero.active=false;this.controls.enabled=true;
  this.hud.hidden=true;this.hero.tracer.visible=false;this.hero.view.reset();
  if(document.pointerLockElement===this.canvas)document.exitPointerLock();
 }
 floor(x,z){return this.terrain(x,z)+.15;}
 // Keep descending rails above an intact roof until they clear its edge.
 railFloor(a,b){
  const floor=this.floor(b.x,b.z);
  if(b.y>=a.y||a.y<=floor+.22)return floor;
  const roof=this.roofBelow(b.x,b.z,a.y+.12,b.y-.18);
  return roof?Math.max(floor,roof.point.y+.15):floor;
 }
 wall(a,b){
  const bounds=this.bounds;
  if(b.x<bounds.minX||b.x>bounds.maxX||b.z<bounds.minZ||b.z>bounds.maxZ)return true;
  const from=v(a.x,a.y+.85,a.z),to=v(b.x,b.y+.85,b.z);
  if(this.blocked(from,to,.4))return true;
  from.y+=.85;to.y+=.85;
  return !!this.blocked(from,to,.3);
 }
 resolve(s,from){
  if(s.y<=from.y&&from.y>this.floor(from.x,from.z)+.22){
   const roof=this.roofBelow(s.x,s.z,from.y+.12,s.y-.18);
   if(roof&&roof.point.y+.15>=s.y){
    s.y=roof.point.y+.15;
    if(s.mode==='air'){s.mode='ground';s.vy=s.pitch=0;}
   }else if(s.mode==='ground')s.launch(0);
  }
  if(s.mode==='ground'&&s.y<=this.floor(s.x,s.z)+.22)s.y=this.floor(s.x,s.z);
  if((s.x!==from.x||s.z!==from.z)&&this.wall(from,s)){
   Object.assign(s,from);s.speed=0;s.launch(0);
   if(s.y<=this.floor(s.x,s.z)+.2)s.mode='ground';
   s.message('Blocked');
  }
 }
}
