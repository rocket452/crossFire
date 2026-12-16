import * as T from './vendor/three.module.js';
import {ROBOT_WRECK_SECONDS} from './destruction.js?v=merge-1';

const v=(...args)=>new T.Vector3(...args);
const smooth=T.MathUtils.smoothstep;
const braceTime=1.18,flat=Math.PI/2;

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
  if(parts.some(p=>overlaps(p,c)))physics.crushBuilding(c.building);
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
  this.initial=new Map(Object.values(w.nodes).map(n=>[n,n.quaternion.clone()]));
  this.angle=0;this.speed=.23;this.time=0;this.nextQuery=.15;
  for(const signal of w.signalMeshes.values())signal.visible=false;
  w.meshes.visor.material.emissiveIntensity=0;
 }
 pose(name,x,y,z,weight){
  const node=this.w.nodes[name];
  if(node)node.quaternion.copy(this.initial.get(node)).slerp(new T.Quaternion().setFromEuler(new T.Euler(x,y,z)),weight);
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
  w.applyWalkPose({...p,feet,x:p.x+f.x*drift,z:p.z+f.z*drift,
   y:p.y-.48*weight+.26*Math.sin(reach*Math.PI)-1.32*load,
   sway:p.sway+sway,roll:p.roll+sway*.32,twist:p.twist*(1-weight)});
  this.pose('waist',.06,0,0,weight);
  this.pose('chest',.31*load-.22*Math.sin(t*5),.15*this.side,sway*.45,smooth(t,0,.33));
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
  if(!this.pivot){
   this.pivot=w.root.position.clone();
   this.initial=new Map(Object.values(w.nodes).map(n=>[n,n.quaternion.clone()]));
  }
  // Gravity acting on the heavy upper body about the planted legs.
  this.speed+=dt*(9.81/10.5)*Math.sin(this.angle+.24);
  this.angle=Math.min(flat,this.angle+dt*this.speed);
  const a=this.angle,fold=smooth(a,0,1.43);
  w.root.rotation.set(a,this.start.yaw,0,'YXZ');
  w.root.position.copy(this.pivot).addScaledVector(this.forward,2*(1-Math.cos(a)));
  this.pose('chest',0,0,0,fold);this.pose('waist',0,0,0,fold);
  this.pose('pelvis',0,0,0,fold);this.pose('head',-.12,.36*this.side,0,fold);
  this.pose('plasma_cannon',-1.56,0,0,fold);
  for(const side of ['l','r']){
   const s=side==='l'?-1:1;
   this.pose('upperarm_'+side,.08,0,.85*s,fold);
   this.pose('forearm_'+side,-.25,0,0,fold);
   this.pose('thigh_'+side,-.04,0,.1*s,fold);
   this.pose('shin_'+side,.24+.12*s*this.side,0,0,fold);
   this.pose('foot_'+side,.35,0,0,fold);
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
   if(before<braceTime)this.brace(Math.min(this.time,braceTime));
   if(this.time>braceTime)this.tip(Math.min(h,this.time-braceTime));
   w.meshes.reactor.material.emissiveIntensity=2*(1-smooth(this.time,0,braceTime));
   if(this.time>=this.nextQuery||this.angle===flat){
    this.nextQuery=this.time+1/30-1e-7;
    w.onCrush(w);
   }
   if(this.angle===flat){
    // First contact: the impact effects fire and the hull rebounds a little (about a fifth of its impact speed),
    // then falls back and settles. The second contact ends the animation and breaks the wreck apart.
    if(!this.bounced&&this.speed>.5){
     this.bounced=true;this.landed=this.time;this.speed=-this.speed*.2;this.angle=flat-1e-4;
     w.onDeath(w.nodes.chest.getWorldPosition(v()),{large:true,secondary:true});
    }else{
     if(!this.bounced){this.landed=this.time;w.onDeath(w.nodes.chest.getWorldPosition(v()),{large:true,secondary:true});}
     w.broken=true;
    }
   }
  }
 }
}
