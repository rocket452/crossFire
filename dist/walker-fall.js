import * as T from './vendor/three.module.js';
import {ROBOT_WRECK_SECONDS} from './destruction.js?v=merge-1';

const v=(...args)=>new T.Vector3(...args);
const smooth=T.MathUtils.smoothstep;
const braceTime=1.18,flat=Math.PI/2;
const FALL_REACH=21,STUMBLE_MIN=3,STUMBLE_MAX=20;

// Separating axes for the falling part and the city's rotated section.
// The grid only narrows the search. A nearby facade is not a contact.
function axes(rotation){
 return [v(1,0,0),v(0,1,0),v(0,0,1)].map(a=>a.applyQuaternion(rotation));
}
function extent(axis,b,h){
 return h.x*Math.abs(axis.dot(b[0]))+h.y*Math.abs(axis.dot(b[1]))+h.z*Math.abs(axis.dot(b[2]));
}
function overlaps(part,c){
 const delta=v().subVectors(c.body.position,part.center),half=v(...c.size).multiplyScalar(.5);
 if(delta.lengthSq()>(part.radius+half.length())**2)return false;
 const a=part.axes,b=axes(new T.Quaternion().copy(c.body.quaternion));
 const separate=n=>Math.abs(delta.dot(n))>extent(n,a,part.half)+extent(n,b,half)+1e-6;
 if(a.some(separate)||b.some(separate))return false;
 const cross=v();
 for(const u of a)for(const w of b)if(separate(cross.crossVectors(u,w)))return false;
 return true;
}

export function crushWalkerContacts(physics,walker){
 const parts=walker.shapes().map(s=>({
  ...s,axes:axes(new T.Quaternion().copy(s.rotation)),radius:v().copy(s.half).length()
 }));
 const center=walker.nodes.chest.getWorldPosition(v());
 let radius=0;
 for(const p of parts)radius=Math.max(radius,center.distanceTo(p.center)+p.radius);
 const sections=physics.chunks.querySegment(center,center,radius);
 for(const c of sections){
  if(c.indestructible||c.collisionDisabled||c.hasDetached||c.hp<=0||c.state!=='intact')continue;
  const contact=parts.find(p=>overlaps(p,c));
  if(!contact)continue;
  physics.crushBuilding(c.building);
  const fall=walker.fall;
  if(fall?.target?.id===c.building&&c.collisionDisabled&&!fall.struck){
   fall.struck=true;
   fall.speed*=.78;
   const q=new T.Quaternion().copy(c.body.quaternion),half=v(...c.size).multiplyScalar(.5);
   const point=v().copy(contact.center).sub(c.body.position).applyQuaternion(q.clone().invert())
    .clamp(half.clone().negate(),half).applyQuaternion(q).add(c.body.position);
   // Pass the horizontal impulse into the released facade. These chunks
   // already use the city's lightweight ballistic debris simulation.
   const impulse=Math.min(11,3+fall.speed*6);
   for(const chunk of physics.buildings.get(c.building).chunks){
    if(chunk.state!=='falling')continue;
    const strength=impulse*(1-smooth(point.distanceTo(chunk.body.position),2,16));
    chunk.body.velocity.x+=fall.forward.x*strength;
    chunk.body.velocity.z+=fall.forward.z*strength;
   }
   walker.onTargetImpact(fall.target,point);
  }
 }
}

export class WalkerFall {
 constructor(w){
  this.w=w;
  const p=w.walkPose;
  this.start={...p,feet:p.feet.map(f=>({...f,ankle:{...f.ankle}}))};
  this.step=p.feet.findIndex(f=>f.swinging);
  if(this.step<0){
   const [l,r]=p.feet.map(f=>f.ankle);
   this.step=(l.x-r.x)*Math.sin(p.yaw)+(l.z-r.z)*Math.cos(p.yaw)<0?0:1;
  }
  this.side=this.step===0?1:-1;
  this.forward=v(Math.sin(p.yaw),0,Math.cos(p.yaw));
  // Mission 1: the dying Walker lurches a few steps toward a large nearby building and brings it down.
  this.stumbleTime=0;this.steps=0;
  const target=w.getFallTarget?.(w.root.position.clone(),this.forward);
  if(target){
   const dx=target.x-w.root.position.x,dz=target.z-w.root.position.z,d=Math.hypot(dx,dz);
   if(d>1){
    const yaw=Math.atan2(dx,dz);this.dyaw=Math.atan2(Math.sin(yaw-p.yaw),Math.cos(yaw-p.yaw));
    this.dir=v(Math.sin(yaw),0,Math.cos(yaw));
    // Plan for the shoulders to reach the facade, even with the cannon gone.
    this.travel=T.MathUtils.clamp(d-(target.radius||7)-FALL_REACH,STUMBLE_MIN,STUMBLE_MAX);
    this.steps=Math.max(2,Math.ceil(this.travel/2.5),Math.ceil(Math.abs(this.dyaw)/.48));
    this.start0=this.start;this.forward=this.dir.clone();this.target=target;this.landings=0;this.planSteps();
   }
  }
  this.initial=new Map(Object.values(w.nodes).map(n=>[n,n.quaternion.clone()]));
  this.angle=0;this.speed=.23;this.time=0;this.nextQuery=.15;
  for(const signal of w.signalMeshes.values())signal.visible=false;
  w.meshes.visor.material.emissiveIntensity=0;
 }
 pose(name,x,y,z,weight){
  const node=this.w.nodes[name];
  if(node)node.quaternion.copy(this.initial.get(node)).slerp(new T.Quaternion().setFromEuler(new T.Euler(x,y,z)),weight);
 }

 // Plan fixed landing points in the new heading. Only a lifted foot can
 // turn. Shorten the time between steps as the mass gets ahead of the hips.
 planSteps(){
  const p=this.start0,feet=p.feet.slice();
  this.path=[];
  for(let k=0;k<this.steps;k++){
   const i=(this.step+k)%2,u=(k+1)/this.steps;
   const yaw=p.yaw+this.dyaw*smooth(u,0,.76);
   const distance=this.travel*Math.min(1,(k+1.32)/this.steps);
   const width=(i?1:-1)*(1.85+.24*Math.sin(k*2.4));
   const to={...feet[i],yaw,pitch:0,swinging:false,ankle:{
    x:p.x+this.dir.x*distance+Math.cos(yaw)*width,
    y:1.62,z:p.z+this.dir.z*distance-Math.sin(yaw)*width}};
   const duration=.71-.24*u+(k===0 ? .12 : 0)+(i===this.step ? .055 : 0);
   this.path.push({i,feet:feet.slice(),to,start:this.stumbleTime,duration});
   this.stumbleTime+=duration;feet[i]=to;
  }
 }
 stumblePose(t){
  const p=this.start0,f=this.dir,k=this.path.findIndex(s=>t<=s.start+s.duration);
  const {i,feet,to,start,duration}=this.path[k<0?this.steps-1:k];
  const phase=T.MathUtils.clamp((t-start)/duration,0,1),swing=smooth(phase,0,.88);
  const from=feet[i],lift=Math.sin(swing*Math.PI),placed=feet.slice();
  const lerp=(a,b)=>T.MathUtils.lerp(a,b,swing);
  const delta=to.yaw-from.yaw;
  placed[i]={...to,yaw:from.yaw+swing*Math.atan2(Math.sin(delta),Math.cos(delta)),
   pitch:from.pitch*(1-swing)-.16*lift,ankle:{
    x:lerp(from.ankle.x,to.ankle.x),z:lerp(from.ankle.z,to.ankle.z),
    y:lerp(from.ankle.y,to.ankle.y)+lift*(i===this.step ? .94 : .68)}};
  const u=t/this.stumbleTime,advance=this.travel*u*(.62+.38*u);
  const sway=(i?-1:1)*.38*Math.sin(phase*Math.PI);
  const load=Math.sin(Math.PI*smooth(phase,.76,1));
  return {...p,feet:placed,yaw:p.yaw+this.dyaw*smooth(u,0,.76),
   x:p.x+f.x*advance,z:p.z+f.z*advance,
   y:p.y-.68*u-.18*load,sway:p.sway*(1-u)+sway,roll:p.roll*(1-u)+sway*.13,twist:p.twist*(1-u)};
 }
 beginBrace(){
  this.braced=true;this.start=this.stumblePose(this.stumbleTime);
  // Some of the last stride's forward velocity survives the attempted stop.
  this.speed+=.38*(1.38*this.travel/this.stumbleTime)/10.5;
  this.step=1-this.path.at(-1).i;this.side=this.step===0?1:-1;this.planted=false;
  this.initial=new Map(Object.values(this.w.nodes).map(n=>[n,n.quaternion.clone()]));
 }
 stumble(t){
  const w=this.w,u=t/this.stumbleTime,weight=smooth(t,0,.46);
  const pose=this.stumblePose(t);
  w.applyWalkPose(pose);
  const lag=this.lag??pose.sway;
  this.lag=T.MathUtils.damp(lag,pose.sway,8,t-(this.lastPoseTime||0));this.lastPoseTime=t;
  this.pose('waist',.09*u,this.dyaw*.25*(1-u),0,weight);
  this.pose('chest',.11+.16*u-.06*Math.cos(t*6),-.3*lag,-.19*lag,weight);
  this.pose('head',.26*u-.08*Math.sin(t*5),-.13*this.side,0,weight);
  for(const side of ['l','r']){
   const sign=side==='l'?-1:1;
   this.pose('upperarm_'+side,-.14-.36*u+lag*sign,0,sign*(.27+.35*u),weight);
   this.pose('forearm_'+side,-.27-.15*Math.cos(t*5+sign),0,0,weight);
  }
  const s=this.path[this.landings];
  if(s&&t>=s.start+.88*s.duration){
   this.landings++;
   w.onFootfall(w.nodes['foot_'+s.to.side].getWorldPosition(v()));
  }
 }
 brace(t){
  const w=this.w,p=this.start,f=this.forward;
  const reach=smooth(t,.09,.78),load=smooth(t,.68,1.18),weight=smooth(t,0,.88);
  const sway=this.side*(.32*Math.sin(t*5.3)-.19*load);
  const feet=p.feet.map((foot,i)=>{
   const a=foot.ankle,d=i===this.step?reach*3.4:0;
   const lift=i===this.step?Math.sin(reach*Math.PI):0;
   return {...foot,pitch:foot.pitch*(1-reach)-.22*lift,ankle:{
    x:a.x+f.x*d,y:T.MathUtils.lerp(a.y,1.62,reach)+lift*1.3,z:a.z+f.z*d}};
  });
  const drift=1.35*reach+1.25*load;
  this.bracePose={...p,feet,x:p.x+f.x*drift,z:p.z+f.z*drift,
   y:p.y-.48*weight+.15*Math.sin(reach*Math.PI)-1.32*load,
   sway:p.sway+sway,roll:p.roll+sway*.32,twist:p.twist*(1-weight)};
  w.applyWalkPose(this.bracePose);
  this.pose('waist',.06,0,0,weight);
  this.pose('chest',.16+.18*load-.10*Math.sin(t*5),.15*this.side,sway*.45,smooth(t,0,.33));
  this.pose('head',.4*load-.18*Math.sin(t*5),-.08*this.side,0,weight);
  for(const side of ['l','r']){
   const sign=side==='l'?-1:1;
   this.pose('upperarm_'+side,-.62-.32*sign*this.side,0,.54*sign,weight);
   this.pose('forearm_'+side,-.36,0,0,weight);
  }
  if(!this.planted&&t>=.78){
   this.planted=true;w.onFootfall(w.nodes['foot_'+feet[this.step].side].getWorldPosition(v()));
  }
 }
 tip(dt){
  const w=this.w;
  if(!this.tipping){
   this.tipping=true;
   this.initial=new Map(Object.values(w.nodes).map(n=>[n,n.quaternion.clone()]));
  }
  // Gravity acting on the heavy upper body about the planted legs.
  this.speed+=dt*(9.81/10.5)*Math.sin(this.angle+.24);
  this.angle=Math.min(flat,this.angle+dt*this.speed);
  const a=this.angle,fold=smooth(a,0,1.43);
  // The knees fold first. Keep the loaded leg bent until the chest is
  // descending, then let the trailing boot peel away under its own weight.
  const release=smooth(a,.30,1.48),bank=-this.side*.055*Math.sin(a*2);
  w.root.rotation.set(a,this.start.yaw,bank,'YXZ');
  const drift=2*(1-Math.cos(a)),p=this.bracePose;
  w.applyWalkPose({...p,x:p.x+this.forward.x*drift,z:p.z+this.forward.z*drift,y:p.y-.75*Math.sin(a)});
  for(const side of ['l','r'])for(const joint of ['thigh','shin','foot']){
   const node=w.nodes[joint+'_'+side];
   this.initial.get(node).copy(node.quaternion);
  }
  this.pose('chest',0,0,0,fold);this.pose('waist',0,0,0,fold);
  this.pose('pelvis',0,0,0,fold);this.pose('head',-.12,.36*this.side,0,fold);
  this.pose('plasma_cannon',-1.56,0,0,fold);
  for(const side of ['l','r']){
   const s=side==='l'?-1:1;
   // One arm reaches to catch the fall. Its elbow gives way before the hull hits.
   const catchWeight=smooth(a,.14,.93)*(1-smooth(a,1.03,1.51));
   const reach=catchWeight*(s===this.side?1.05:.48);
   this.pose('upperarm_'+side,.08-reach,0,(.85-.29*reach)*s,fold);
   this.pose('forearm_'+side,-.25-.32*reach,0,0,fold);
   this.pose('thigh_'+side,-.04,0,.1*s,release);
   this.pose('shin_'+side,.24+.12*s*this.side,0,0,release);
   this.pose('foot_'+side,.35,0,0,release);
  }
  // Project each attached collider onto the ground normal. The pivot rolls
  // from the boots to the knees and finally the chest as its weight shifts.
  w.root.updateMatrixWorld(true);
  let low=Infinity;
  for(const [name,mesh] of Object.entries(w.meshes)){
   if(!w.isPartAvailable(name))continue;
   const m=mesh.matrixWorld.elements;
   for(const {center:c,size:d} of w.hitBoxes(name)){
    const y=m[1]*c.x+m[5]*c.y+m[9]*c.z+m[13];
    low=Math.min(low,y-(Math.abs(m[1])*d.x+Math.abs(m[5])*d.y+Math.abs(m[9])*d.z)*.5);
   }
  }
  w.root.position.y-=low;w.root.updateMatrixWorld(true);
 }
 update(dt){
  const w=this.w;
  if(w.broken){
   if(w.deathTime-this.landed>=ROBOT_WRECK_SECONDS)w.root.visible=false;
   return;
  }
  // Bound angular travel between collision samples even on a long frame.
  while(dt>1e-8&&!w.broken){
   const h=Math.min(dt,1/30);
   const before=this.time;this.time+=h;dt-=h;
   const ts=this.stumbleTime,tb=this.time-ts;
   if(this.time<ts)this.stumble(this.time);
   else{
    if(ts&&!this.braced){this.stumble(ts);this.beginBrace();}
    if(before-ts<braceTime)this.brace(Math.min(tb,braceTime));
    if(tb>braceTime)this.tip(Math.min(h,tb-braceTime));
   }
   w.meshes.reactor.material.emissiveIntensity=2*(1-smooth(this.time,0,ts+braceTime));
   if(this.time>=this.nextQuery||this.angle===flat){
    this.nextQuery=this.time+1/30-1e-7;
    w.onCrush(w);
   }
   if(this.angle===flat){
    // First contact: the impact effects fire and the hull rebounds a little (about a tenth of its impact speed),
    // then falls back and settles. The second contact ends the animation and leaves the hull intact.
    if(!this.bounced&&this.speed>.5){
     this.bounced=true;this.landed=this.time;this.speed=-this.speed*.105;this.angle=flat-1e-4;
     w.onDeath(w.nodes.chest.getWorldPosition(v()),{large:true,secondary:true});
    }else{
     if(!this.bounced){this.landed=this.time;w.onDeath(w.nodes.chest.getWorldPosition(v()),{large:true,secondary:true});}
     w.broken=true;
    }
   }
  }
 }
}
