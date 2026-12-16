import {Vector3,MathUtils} from './vendor/three.module.js';
import {sfx} from './sfx.js?v=r372x';

const RED='#ff5364',AMBER='#ff953b',YELLOW='#ffdf60',CYAN='#58faff',VIOLET='#d3a0ff';
const v=new Vector3(),forward=new Vector3();
const near=(p,q,r)=>p&&q&&Math.abs(p.y-q.y)<r+3&&Math.hypot(p.x-q.x,p.z-q.z)<r+1;

// Read the same attack clocks as the world decals. No second set of timers.
export function collectThreats(hero,units,sniper,missiles){
 const list=[],feet=hero.root.position;
 const add=(id,label,point,eta,color,weak=null)=>{
  if(point&&eta>=0&&Number.isFinite(eta))list.push({id,label,point,eta,color:eta<=.46?RED:color,weak});
 };
 for(const s of sniper?.shells||[]){
  if(s.state==='warning'&&s.unit?.entity===hero)add(s.id,'SNIPER',s.position,s.impactAt-sniper.clock,AMBER);
 }
 for(const unit of units){
  if(!unit.alive||unit.hidden||unit.kind!=='robot')continue;
  const e=unit.entity,id=unit.id,p=e.root?.position;
  if(!p||!e.root.visible)continue;
  const aimed=e.target?.entity===hero;
  if(aimed&&e.weapon?.phase==='charging')add(id,'BEAM',p,e.weapon.chargeSeconds-e.weapon.elapsed,AMBER);
  if(e.type==='titan'&&aimed){
   const speed=e.clipScale();
   if(e.beam?.phase==='charge')add(id,'CHEST BEAM',p,(e.config.chestBeam.beamStart-e.clipTime())/speed,AMBER,e.lensPosition());
   if(e.punch&&!e.punch.launched)add(id,'ROCKET FIST',p,(e.config.rocketPunch.launchAt-e.clipTime())/speed,YELLOW);
  }
  if(e.fist?.state==='out'&&e.fist.target?.entity===hero)add(id,'SEEKER',e.fist.pos,NO_ETA,YELLOW);
  if(e.type==='dreadnought'&&e.beam?.phase==='charge'&&aimed)
   add(id,'KEEL BEAM',p,e.config.cannon.charge-e.beam.t,AMBER,e.ship.cannonMuzzle());
  if(e.type==='pyroclast'){
   for(const m of e.meteors){
    if((!m.finale||m.shown)&&near(feet,m.landing,m.radius))
     add(id+'meteor','METEOR',m.landing,m.telegraph+m.fall-m.age,YELLOW);
   }
   if(e.state.name==='windup'){
    for(const spot of e.tornadoSpots||[])if(near(feet,spot,e.config.tornadoes.radius))
     add(id+'vortex','VORTEX',spot,e.state.duration-e.state.t,VIOLET);
    if(e.attack==='fireballs'&&aimed)add(id,'FIREBALL',p,e.state.duration-e.state.t,AMBER);
   }
  }
  if(e.type==='sentinel'&&e.phase==='slamWindup'&&near(feet,p,e.config.slam.radius))
   add(id,'SLAM',p,e.config.slam.windup-e.phaseClock,AMBER);
  if(e.mode==='dash-windup'&&e.dashArea&&near(feet,e.dashArea.center,e.dashArea.radius))
   add(id,'DASH',e.dashArea.center,e.dashWindupDuration-e.dashClock,VIOLET);
  if(e.type==='skitter'&&e.air?.pounce&&near(feet,e.air.to,e.config.pounce.radius))
   add(id,'POUNCE',e.air.to,(1-e.air.t)*e.air.T,YELLOW);
  if(e.pulseCharging&&e.config?.pulse)
   add(id,'PULSE',p,e.proximityWindup??e.config.pulse.proximityWindup-e.pulseWarningElapsed,VIOLET);
  for(const s of e.rain?.shells||[])if(!s.impacted&&!s.blocked&&near(feet,s.target,e.rain.config.blastRadius))
   add(id+'rain','BARRAGE',s.target,e.rain.duration-s.age,YELLOW);
 }
 for(const m of missiles||[])if(m.alive)add(m.id,'INTERCEPT',m.position,NO_ETA,YELLOW);
 list.sort((a,b)=>a.eta-b.eta);
 // One warning per attack family, even in a cluster of overlapping blast zones.
 return list.filter((t,i)=>list.findIndex(a=>a.label===t.label)===i).slice(0,2);
}
const NO_ETA=Number.MAX_VALUE;
const ground=new Set(['METEOR','VORTEX','DASH','SLAM','POUNCE','BARRAGE']);

// Use camera-space bearing behind the camera too: projecting a negative depth
// directly into NDC would reverse left and right.
export function bearing(camera,position,point){
 v.copy(point).sub(position);
 camera.getWorldDirection(forward);forward.y=0;forward.normalize();
 return Math.atan2(v.z*forward.x-v.x*forward.z,v.x*forward.x+v.z*forward.z);
}
export class CombatAlerts{
 constructor(host){
  this.host=host;this.canvas=document.createElement('canvas');
  this.canvas.className='combat-alerts';
  this.canvas.style.cssText='position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:4';
  this.canvas.hidden=true;host.append(this.canvas);
  this.ctx=this.canvas.getContext('2d');this.clear();
 }
 clear(){this.canvas.hidden=true;this.hp=null;this.heal=0;this.hit=null;this.sounding=null;this.cooldown=0;this.threats=[];}
 damaged(point,hero){
  if(!point||!hero?.root)return;
  const delta=new Vector3().copy(point).sub(hero.root.position).setY(0);
  if(delta.lengthSq()>.01)this.hit={delta,life:.52};
 }
 update(dt,camera,hero,units,sniper,missiles,hp=null){
  if(!hero){if(!this.canvas.hidden||this.hit||this.hp!==null)this.clear();return;}
  this.heal=this.hp!==null&&hp>this.hp ? .45 : Math.max(0,this.heal-dt);
  this.hp=hp;
  if(this.hit&&(this.hit.life-=dt)<=0)this.hit=null;
  const threats=this.threats=collectThreats(hero,units,sniper,missiles);
  const first=threats[0],urgent=first?.eta<=.65;
  this.cooldown=Math.max(0,this.cooldown-dt);
  if(!urgent)this.sounding=null;
  else if(this.cooldown===0&&first.id!==this.sounding){
   const pitch=first.label==='SNIPER'?1540:first.label==='METEOR'?620:990;
   sfx.tone({freq:pitch,to:pitch*1.42,dur:.085,type:'triangle',gain:.13,tail:.065});
   this.sounding=first.id;this.cooldown=.8;
  }
  this.canvas.hidden=!first&&!this.hit&&!this.heal;
  if(this.canvas.hidden)return;
  const w=this.host.clientWidth,h=this.host.clientHeight,c=this.ctx;
  if(!w||!h)return;
  if(this.canvas.width!==w||this.canvas.height!==h){this.canvas.width=w;this.canvas.height=h;}
  c.clearRect(0,0,w,h);
  const pos=hero.root.position,small=w<660;
  if(this.heal){
   c.save();c.translate(w/2,h*.63+this.heal*35);c.globalAlpha=Math.min(1,this.heal*4);
   c.fillStyle='#57ff9b';c.fillRect(-7,-2,14,4);c.fillRect(-2,-7,4,14);c.restore();
  }
  if(this.hit){
   const angle=bearing(camera,pos,v.copy(pos).add(this.hit.delta)),r=Math.min(w,h)*.18;
   c.save();c.translate(w/2,h/2);c.rotate(angle);
   c.globalAlpha=Math.min(1,this.hit.life*3.4);c.strokeStyle=RED;c.lineWidth=6;
   c.beginPath();c.arc(0,0,r,-1.91,-1.23);c.stroke();c.restore();
  }
  camera.updateMatrixWorld();
  const marks=[];
  for(const t of threats){
   const a=bearing(camera,pos,t.point);
   v.copy(t.weak||t.point).project(camera);
   const edge=v.z>1||v.z< -1||Math.abs(v.x)>.87||Math.abs(v.y)>.76;
   if(!edge&&ground.has(t.label)){
    // Contract down to the actual impact point as the world decal expires.
    c.save();c.translate((1+v.x)*w/2,(1-v.y)*h/2);c.strokeStyle=t.color;c.lineWidth=2;
    const r=6+Math.min(t.eta,1)*14;
    for(let i=0;i<4;i++){
     c.rotate(Math.PI/2);c.beginPath();c.arc(0,0,r,-.52,.52);c.stroke();
    }
    c.restore();
   }
   const text=t.label+(t.eta===NO_ETA?'':' '+Math.min(9.9,t.eta).toFixed(1)+'s');
   c.font='bold '+(small?11:13)+'px monospace';
   const half=c.measureText(text).width/2+15;
   let x=w/2+(edge?Math.sin(a)*.42:v.x*.5)*w;
   let y=h/2+(edge?-Math.cos(a)*.34:-v.y*.5)*h-38;
   x=MathUtils.clamp(x,half+20,w-half-20);y=MathUtils.clamp(y,65,h-115);
   if(Math.abs(x-w/2)<half+24&&Math.abs(y-h/2)<50)y=h/2-72;
   if(marks.some(m=>Math.abs(m.x-x)<half+m.half&&Math.abs(m.y-y)<32))y+=y<h/2?32:-32;
   marks.push({x,y,half});
   c.save();c.translate(x,y);c.fillStyle='#080d1aee';c.fillRect(-half,-12,half*2,24);
   c.fillStyle=t.color;c.fillRect(-half,10,half*2,2);c.textAlign='center';c.fillText(text,0,4);
   if(edge){
    const reach=Math.min(half/Math.abs(Math.sin(a)),12/Math.abs(Math.cos(a)));
    c.rotate(a);c.translate(0,-reach-4);c.beginPath();c.moveTo(0,-9);c.lineTo(-6,0);c.lineTo(6,0);c.fill();
   }
   c.restore();
   if(t.weak){
    v.copy(t.weak).project(camera);
    if(Math.abs(v.z)<=1){
     c.save();c.translate((1+v.x)*w/2,(1-v.y)*h/2);c.strokeStyle=CYAN;c.lineWidth=2;
     for(let j=0;j<4;j++){c.rotate(Math.PI/2);c.beginPath();c.moveTo(-6,-14);c.lineTo(-14,-14);c.lineTo(-14,-6);c.stroke();}
     c.restore();
    }
   }
  }
 }
}
