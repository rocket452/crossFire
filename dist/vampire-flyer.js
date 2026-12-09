// Digital Vampire Flyer (stages 1-5): placeholder hero with an air form (jet flight with a limited turn radius,
// no hover, dive bomb) and a ground form (walk, take off). Blood fuel powers flight. Every number lives in VAMPIRE.
import * as T from './vendor/three.module.js';
import {ManualHeroControls} from './manual-hero-controls.js?v=zoom1';
import {HumanoidCharacter} from './humanoid-character.js?v=overall-performance-238';

export const VAMPIRE={
 fuel:{max:100,start:100,cruiseDrain:2,boostDrain:9,takeoffCost:15,groundRegen:0,debugRefill:true},
 flight:{cruiseSpeed:22,boostSpeed:34,minSpeed:14,accel:18,turnRate:1.7,boostTurnRate:1.1,maxClimb:.75,ceiling:120,groundClearance:1.4},
 glide:{speed:15,sinkPitch:-.28,turnRate:1.2},
 dive:{cost:10,speed:46,turnRate:.6,minDownPitch:-.35,damage:140,radius:7,pullUpTime:.6,pullUpSpeed:20,
  missFuelPenalty:10,missStagger:.9,diveGivesFuel:false,diveFuelGain:12,cooldown:.8},
 ground:{walkSpeed:7,gravity:24,takeoffLift:14,takeoffSpeed:18,landRange:60},
 hitStagger:.35,
 // Perch: standing still on a roof at least minHeight above the terrain (requireRoof false: any high ground counts).
 perch:{requireRoof:true,minHeight:6,settle:.4,trickleRegen:3},
 vision:{nearDeath:.25,pulseHz:3}
};

// Predator-vision outline colour for a health fraction: green → yellow → red, pulsing near death.
const healthy=new T.Color('#3dff6e'),hurt=new T.Color('#ffd21a'),dying=new T.Color('#ff1a2e'),flash=new T.Color('#ffffff');
export function predatorColor(f,time=0){
 f=T.MathUtils.clamp(f,0,1);const c=f>.5?hurt.clone().lerp(healthy,(f-.5)*2):dying.clone().lerp(hurt,f*2);
 if(f<=VAMPIRE.vision.nearDeath)c.lerp(flash,.45*(.5+.5*Math.sin(time*Math.PI*2*VAMPIRE.vision.pulseHz)));
 return c;
}

const UP=new T.Vector3(0,1,0);
function placeholder(){
 const g=new T.Group(),skin=new T.MeshStandardMaterial({color:0x2a1730,roughness:.6}),red=new T.MeshStandardMaterial({color:0xc0102a,emissive:0x600010});
 const body=new T.Mesh(new T.CapsuleGeometry(.38,1.1,4,10),skin);body.position.y=1.05;g.add(body);
 const head=new T.Mesh(new T.SphereGeometry(.28,12,10),skin);head.position.y=1.95;g.add(head);
 for(const s of [-1,1]){const eye=new T.Mesh(new T.SphereGeometry(.05,6,6),red);eye.position.set(s*.1,1.98,.24);g.add(eye);}
 const wingGeo=new T.BufferGeometry().setAttribute('position',new T.Float32BufferAttribute([0,0,0, 1.7,.35,-.2, 1.4,-.55,-.25, 0,0,0, 1.4,-.55,-.25, .5,-.8,-.15],3));wingGeo.computeVertexNormals();
 const wingMat=new T.MeshStandardMaterial({color:0x3b0a1a,side:T.DoubleSide,emissive:0x2a0008});
 const wings=[-1,1].map(s=>{const w=new T.Mesh(wingGeo,wingMat);w.position.set(s*.25,1.55,-.15);w.scale.x=s;g.add(w);return w;});
 return {group:g,wings,body};
}

export class VampireFlyer {
 constructor(scene,options={}){
  Object.assign(this,options);
  this.scene=scene;this.root=new T.Group();this.root.name='VampireFlyer';
  // options.model: the user-supplied vampire mesh skinned onto the humanoid rig (private build); else a primitive placeholder.
  if(options.model){
   this.visual=new T.Group();this.character=new HumanoidCharacter(options.model,{height:2.3});this.visual.add(this.character.root);this.wings=[];
  }else{const art=placeholder();this.visual=art.group;this.wings=art.wings;this.character={root:art.group,clips:new Map()};}
  this.root.add(this.visual);scene.add(this.root);
  this.velocity=new T.Vector3();this.heading=new T.Vector3(0,0,-1);
  this.reset();this.setEnabled(false);
 }
 reset(){
  this.form='ground';this.fuel=VAMPIRE.fuel.start;this.speed=0;this.diving=false;this.pullUp=0;this.stagger=0;this.diveCooldown=0;
  this.velocity.set(0,0,0);this.lastEvent='';this.perched=false;this.stillTime=0;this.visionToggle=false;
 }
 setEnabled(value){this.enabled=value;this.root.visible=value;if(!value){this.player?.exit();this.reset();}}
 receiveEyeHit(point,power){if(this.onLiberationHit?.(power)===false)return;if(this.active){this.stagger=Math.max(this.stagger,VAMPIRE.hitStagger);this.player?.hurt.hit();}}
 get predatorVision(){return this.perched||this.visionToggle;}
 get gliding(){return this.form==='air'&&this.fuel<=0;}
 spendFuel(n){this.fuel=T.MathUtils.clamp(this.fuel-n,0,VAMPIRE.fuel.max);}
 // Damage robots near point; returns number of units hit.
 blast(point,radius,power){
  let hits=0;
  for(const unit of this.getUnits?.()||[]){
   if(!unit.alive||unit.kind!=='robot'||unit.hidden)continue;
   let nearest=null,best=Infinity;
   for(const shape of unit.shapes||[]){const c=shape.center,reach=Math.max(shape.half?.x||0,shape.half?.y||0,shape.half?.z||0),d=c.distanceTo?c.distanceTo(point)-reach*.6:Infinity;if(d<best){best=d;nearest=c;}}
   if(!nearest||best>radius)continue;
   hits++;const p=new T.Vector3().copy(nearest);
   this.onHit?.({kind:'unit',unit,part:unit.shapes[0]?.part,point:p},p,power,'vampire-dive');
  }
  return hits;
 }
 update(dt){
  if(!this.enabled)return;
  if(this.active){this.player.step(dt);this.player.hurt.step(dt);}
  // Wing flap: spread and still in flight, folded on the ground.
  const t=performance.now()/1000,spread=this.form==='air'?(this.diving?.25:1):.35;
  if(this.character.update){const clip=this.form==='air'?(this.diving?'Roll':'Fall'):this.form==='falling'?'Fall':this.stagger>0?'Stunned':this.walking?'Run':'Idle';this.character.update(clip,dt,{rate:clip==='Run'?.8:1});}
  this.wings.forEach((w,i)=>{w.rotation.y=(i?1:-1)*(1-spread)*1.2;w.rotation.z=(i?1:-1)*(this.form==='air'&&!this.diving&&!this.gliding?Math.sin(t*9)*.25:0);});
 }
}

export class VampirePlayer extends ManualHeroControls {
 constructor(hero,options){
  super(hero,{...options,cameraDistance:7.5,cameraHeight:3.4},{
   hint:'AIR: mouse steer · W boost · S slow · LMB dive bomb · E land  |  GROUND: WASD walk · Space take off · stand still on a roof to perch (predator vision)  |  K refill fuel · V vision (debug)',
   actions:[['Dive','Fire'],['Boost','KeyW'],['Land','KeyE'],['Fly','Space'],['Vision','KeyV']],
   codes:['KeyW','KeyS','KeyA','KeyD','Space','KeyE','KeyK','KeyV']
  });
  this.rightButton='Shield';
  this.hud.classList.add('vampire-player');
  const meter=document.createElement('div');meter.className='vampire-fuel';
  meter.style.cssText='position:absolute;left:50%;bottom:70px;transform:translateX(-50%);width:260px;height:12px;border:1px solid #ff6b81;background:#1a0008cc;border-radius:6px;overflow:hidden';
  meter.innerHTML='<b style="display:block;height:100%;width:100%;background:linear-gradient(90deg,#7a0016,#ff2448)"></b>';
  this.hud.append(meter);this.fuelBar=meter.firstChild;
  const debug=document.createElement('pre');debug.className='vampire-debug';
  debug.style.cssText='position:absolute;right:10px;top:70px;margin:0;padding:6px 8px;font:11px/1.35 monospace;color:#ffd0d8;background:#0009;border-radius:6px;pointer-events:none';
  this.hud.append(debug);this.debug=debug;
 }
 press(key){
  this.keys.add(key);
  const h=this.hero;
  if(key==='Fire')this.diveTap=true;
  if(key==='KeyE'&&h.form==='air'&&!h.diving)this.land();
  if(key==='Space'&&h.form==='ground')this.takeoff();
  if(key==='KeyK'&&VAMPIRE.fuel.debugRefill)h.fuel=VAMPIRE.fuel.max;
  if(key==='KeyV')h.visionToggle=!h.visionToggle;
 }
 clear(){super.clear();this.diveTap=false;}
 enter(intro={yaw:Math.PI},respawn=true){
  this.clear();const h=this.hero;
  if(!h.active)this.savedLens={fov:this.camera.fov,near:this.camera.near};
  this.camera.fov=68;this.camera.near=.08;this.camera.updateProjectionMatrix();
  h.active=true;this.hud.hidden=false;this.controls.enabled=false;
  if(respawn){h.reset();const s=this.spawn;h.root.position.set(s.x,this.terrain(s.x,s.z),s.z);}
  this.yaw=intro.yaw??Math.PI;this.pitch=intro.pitch??-.15;h.heading.set(Math.sin(this.yaw),0,Math.cos(this.yaw));
  this.frame();this.lock();
 }
 exit(){
  const h=this.hero;if(!h.active)return;
  h.active=false;if(this.savedLens){Object.assign(this.camera,this.savedLens);this.camera.updateProjectionMatrix();}
  this.controls.enabled=true;this.hud.hidden=true;
  if(document.pointerLockElement===this.canvas)document.exitPointerLock();
  this.clear();this.hurt.clear();
 }
 // Highest walkable surface under (x,z) at or below y: terrain or a building roof.
 surface(x,z,y=Infinity){
  let top=this.terrain(x,z);
  for(const b of this.getBoxes?.()||[])if(x>=b.minX&&x<=b.maxX&&z>=b.minZ&&z<=b.maxZ&&b.top<=y+.5&&b.top>top)top=b.top;
  return top;
 }
 aimDirection(){return new T.Vector3(Math.sin(this.yaw)*Math.cos(this.pitch),Math.sin(this.pitch),Math.cos(this.yaw)*Math.cos(this.pitch)).normalize();}
 takeoff(){
  const h=this.hero,F=VAMPIRE;
  if(h.stagger>0||h.fuel<F.fuel.takeoffCost){h.lastEvent='not enough fuel to take off';return;}
  h.spendFuel(F.fuel.takeoffCost);h.form='air';h.speed=F.ground.takeoffSpeed;
  h.heading.copy(this.aimDirection());h.heading.y=Math.max(h.heading.y,.5);h.heading.normalize();
  h.root.position.y+=.5;h.lastEvent='take off';
 }
 land(){
  const h=this.hero,p=h.root.position;
  if(p.y-this.surface(p.x,p.z,p.y)>VAMPIRE.ground.landRange){h.lastEvent='too high to land';return;}
  h.form='falling';h.velocity.set(h.heading.x*h.speed*.4,0,h.heading.z*h.speed*.4);h.speed=0;h.lastEvent='landing';
 }
 startDive(){
  const h=this.hero,D=VAMPIRE.dive;
  if(h.diveCooldown>0||h.fuel<D.cost||h.form!=='air'||h.gliding)return;
  h.spendFuel(D.cost);h.diving=true;
  const dir=this.aimDirection();dir.y=Math.min(dir.y,D.minDownPitch);h.heading.copy(dir.normalize());h.speed=D.speed;h.lastEvent='dive!';
 }
 endDive(point,hitEnemy){
  const h=this.hero,D=VAMPIRE.dive;
  h.diving=false;h.diveCooldown=D.cooldown;
  const hits=h.blast(point,D.radius,D.damage);
  if(hits||hitEnemy){
   if(D.diveGivesFuel)h.fuel=Math.min(VAMPIRE.fuel.max,h.fuel+D.diveFuelGain);
   h.pullUp=D.pullUpTime;h.speed=D.pullUpSpeed;h.heading.set(h.heading.x,0,h.heading.z).normalize().lerp(UP,.6).normalize();
   h.shake?.(1.2);h.lastEvent=`dive hit ${hits}`;
  }else{
   h.spendFuel(D.missFuelPenalty);h.form='ground';h.stagger=D.missStagger;h.speed=0;h.velocity.set(0,0,0);
   h.shake?.(.6);h.lastEvent='dive missed: stagger';
  }
 }
 step(dt){
  const h=this.hero,F=VAMPIRE,p=h.root.position;
  if(this.paused())return;
  h.stagger=Math.max(0,h.stagger-dt);h.diveCooldown=Math.max(0,h.diveCooldown-dt);h.pullUp=Math.max(0,h.pullUp-dt);
  if(this.diveTap){this.diveTap=false;if(h.form==='air')this.startDive();}
  if(h.form!=='ground')h.perched=false,h.stillTime=0;
  if(h.form==='air')this.fly(dt);else if(h.form==='falling')this.fall(dt);else this.walk(dt);
  p.x=T.MathUtils.clamp(p.x,this.bounds.minX,this.bounds.maxX);p.z=T.MathUtils.clamp(p.z,this.bounds.minZ,this.bounds.maxZ);
  this.refreshHud();
 }
 fly(dt){
  const h=this.hero,F=VAMPIRE,p=h.root.position,k=this.keys;
  const sy=this.stick.value.y,boost=(k.has('KeyW')||sy>.6)&&h.fuel>0&&!h.diving,slow=(k.has('KeyS')||sy<-.6)&&!h.diving;
  let target,turn;
  if(h.diving){target=this.aimDirection();target.y=Math.min(target.y,F.dive.minDownPitch);turn=F.dive.turnRate;}
  else if(h.gliding){target=this.aimDirection();target.y=F.glide.sinkPitch;turn=F.glide.turnRate;}
  else{target=this.aimDirection();target.y=T.MathUtils.clamp(target.y,-1,F.flight.maxClimb);turn=boost?F.flight.boostTurnRate:F.flight.turnRate;}
  target.normalize();
  // Limited turn radius: rotate the heading toward the aim by at most turn*dt radians.
  const angle=h.heading.angleTo(target),stepA=Math.min(angle,turn*dt);
  if(angle>1e-4){const axis=new T.Vector3().crossVectors(h.heading,target);if(axis.lengthSq()<1e-8)axis.set(0,1,0);h.heading.applyAxisAngle(axis.normalize(),stepA).normalize();}
  const goal=h.diving?F.dive.speed:h.gliding?F.glide.speed:boost?F.flight.boostSpeed:slow?F.flight.minSpeed:F.flight.cruiseSpeed;
  h.speed+=T.MathUtils.clamp(goal-h.speed,-F.flight.accel*dt,F.flight.accel*dt);
  if(!h.diving&&h.pullUp<=0)h.speed=Math.max(h.speed,h.gliding?F.glide.speed*.8:F.flight.minSpeed);
  if(!h.diving)h.spendFuel((boost?F.fuel.boostDrain:F.fuel.cruiseDrain)*dt);
  const next=p.clone().addScaledVector(h.heading,h.speed*dt);
  const floor=this.surface(next.x,next.z,p.y);
  if(h.diving){
   if(this.diveContact(next))return this.endDive(next,true);
   if(next.y<=floor+.3){next.y=floor;p.copy(next);return this.endDive(next,false);}
  }else if(next.y<floor+F.flight.groundClearance){
   if(h.gliding){next.y=floor;p.copy(next);h.form='ground';h.speed=0;h.lastEvent='glided down';return;}
   next.y=floor+F.flight.groundClearance;if(h.heading.y<0){h.heading.y=0;h.heading.normalize();}
  }
  next.y=Math.min(next.y,F.flight.ceiling);
  p.copy(next);
  h.visual.rotation.set((h.diving?1.2:.9)-h.heading.y*.6,Math.atan2(h.heading.x,h.heading.z),0,'YXZ');
 }
 diveContact(point){
  for(const unit of this.hero.getUnits?.()||[]){
   if(!unit.alive||unit.kind!=='robot'||unit.hidden)continue;
   for(const s of unit.shapes||[]){const c=s.center,r=Math.max(s.half?.x||1,s.half?.y||1,s.half?.z||1)+1.2;if(c&&Math.abs(c.x-point.x)<r&&Math.abs(c.y-point.y)<r&&Math.abs(c.z-point.z)<r)return true;}
  }
  return false;
 }
 fall(dt){
  const h=this.hero,F=VAMPIRE,p=h.root.position;
  h.velocity.y-=F.ground.gravity*dt;p.addScaledVector(h.velocity,dt);
  const floor=this.surface(p.x,p.z,p.y-h.velocity.y*dt);
  if(p.y<=floor){p.y=floor;h.velocity.set(0,0,0);h.form='ground';h.lastEvent='landed';}
  h.visual.rotation.set(0,this.yaw,0);
 }
 walk(dt){
  const h=this.hero,F=VAMPIRE,p=h.root.position,k=this.keys;
  if(F.fuel.groundRegen)h.fuel=Math.min(F.fuel.max,h.fuel+F.fuel.groundRegen*dt);
  const f=h.stagger>0?0:Number(k.has('KeyW'))-Number(k.has('KeyS'))+this.stick.value.y,r=h.stagger>0?0:Number(k.has('KeyD'))-Number(k.has('KeyA'))+this.stick.value.x;
  const move=new T.Vector3(Math.sin(this.yaw)*f-Math.cos(this.yaw)*r,0,Math.cos(this.yaw)*f+Math.sin(this.yaw)*r).clampLength(0,1).multiplyScalar(F.ground.walkSpeed*dt);
  const next=p.clone().add(move);
  const top=this.surface(next.x,next.z,p.y);
  if(top>p.y+.6)next.copy(p);// wall
  else if(top<p.y-.6){p.copy(next);h.form='falling';h.velocity.set(0,0,0);return;}
  else next.y=top;
  h.walking=move.lengthSq()>1e-8;
  if(h.walking)h.visual.rotation.set(0,Math.atan2(move.x,move.z),0);
  p.copy(next);
  const P=F.perch,high=p.y-this.terrain(p.x,p.z)>=P.minHeight,onRoof=!P.requireRoof||(this.getBoxes?.()||[]).some(b=>p.x>=b.minX&&p.x<=b.maxX&&p.z>=b.minZ&&p.z<=b.maxZ&&Math.abs(b.top-p.y)<.6);
  h.stillTime=move.lengthSq()>1e-8||h.stagger>0?0:h.stillTime+dt;
  const was=h.perched;h.perched=high&&onRoof&&h.stillTime>=P.settle;
  if(h.perched&&!was)h.lastEvent='perched: predator vision';
  if(h.perched)h.fuel=Math.min(F.fuel.max,h.fuel+P.trickleRegen*dt);
 }
 refreshHud(){
  const h=this.hero,F=VAMPIRE;
  this.fuelBar.style.width=`${100*h.fuel/F.fuel.max}%`;
  this.output.textContent=`${h.form==='air'?(h.diving?'DIVE':h.gliding?'GLIDE':'AIR'):h.form==='falling'?'LANDING':h.perched?'PERCHED':'GROUND'} · Blood ${Math.round(h.fuel)}`;
  this.debug.textContent=`form   ${h.form}${h.diving?' (dive)':''}${h.gliding?' (glide)':''}\nfuel   ${h.fuel.toFixed(1)}/${F.fuel.max}\nspeed  ${h.speed.toFixed(1)}\nalt    ${(h.root.position.y-this.surface(h.root.position.x,h.root.position.z,h.root.position.y)).toFixed(1)}\nperch  ${h.perched?'yes':'no'}  vision ${h.predatorVision?'on':'off'}\nstagger ${h.stagger.toFixed(2)}\nevent  ${h.lastEvent}`;
 }
}
