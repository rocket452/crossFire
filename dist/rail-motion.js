// Coordinates are metres, positive yaw turns toward +X from -Z.
const G=21, STEP=1/120, LENGTH=.8, HEIGHT=.16, LIFE=6;
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const toward=(x,y,d)=>x+clamp(y-x,-d,d);
const delta=(a,b)=>Math.atan2(Math.sin(a-b),Math.cos(a-b));
const grade=i=>.67*(i.slope||0);
const lead=speed=>clamp(speed*.29,3.2,8);

export class RailMotion {
 constructor(world=null){this.world=world;this.reset();}
 floor(x,z){return this.world?.floor(x,z)??HEIGHT;}
 reset(){
  Object.assign(this,{x:0,y:HEIGHT,z:0,yaw:0,pitch:0,speed:0,vy:0,clock:0,bank:0,
   mode:'ground',tracks:[],track:null,buffer:0,edge:{},held:{},notice:'',until:0,
   crouch:false,pump:false,cast:false,roll:0});
 }
 message(text,duration=.75){this.notice=text;this.until=this.clock+duration;}
 // Keep button edges across frames shorter than a simulation tick.
 update(dt,input={}){
  for(const key of ['jump','rail','crouch']){
   if(input[key]&&!this.held[key])this.edge[key]=true;
   this.held[key]=!!input[key];
  }
  this.buffer+=Math.min(.12,dt);
  while(this.buffer>=STEP-1e-10){
   if(this.world){
    const from={x:this.x,y:this.y,z:this.z};
    this.tick(input);
    this.world.resolve(this,from);
   }else this.tick(input);
   this.edge={};this.buffer-=STEP;
  }
 }
 newTrack(x,y,z,yaw,pitch){
  const t={points:[{x,y,z,yaw,pitch,s:0,time:this.clock}],index:0,d:0,turn:0};
  this.tracks.push(t);return t;
 }
 extend(t,i,distance){
  const a=t.points;
  while(a.at(-1).s-t.d<distance){
   const p=a.at(-1);
   const curvature=1/Math.max(6,Math.abs(this.speed)*.52);
   t.turn=toward(t.turn,(i.turn||0)*curvature,.026);
   const yaw=p.yaw+t.turn*LENGTH;
   let pitch=toward(p.pitch,grade(i),.092);
   const y=Math.max(HEIGHT,p.y+LENGTH*Math.sin(pitch));
   pitch=Math.asin((y-p.y)/LENGTH);
   const run=Math.cos(pitch)*LENGTH;
   const next={x:p.x+Math.sin(yaw)*run,y,z:p.z-Math.cos(yaw)*run,
    s:p.s+LENGTH,yaw,pitch,time:this.clock};
   if(this.world){
    next.y=Math.max(y,this.world.railFloor?.(p,next)??this.floor(next.x,next.z));
    if(next.y-p.y>LENGTH*.75||this.world.wall(p,next))break;
    next.pitch=Math.atan2(next.y-p.y,run);
   }
   a.push(next);
  }
 }
 tick(i){
  this.clock+=STEP;
  if(this.clock>this.until)this.notice='';
  const cutoff=this.clock-LIFE;
  this.tracks=this.tracks.filter(t=>t===this.track||t.points.at(-1).time>cutoff);
  for(const t of this.tracks){
   const a=t.points;
   while(a.length>2&&a[1].time<cutoff&&(t!==this.track||t.index>0)){
    a.shift();t.index--;
   }
  }
  if(this.mode==='wipeout'){
   this.speed*=Math.exp(-5*STEP);this.move();
   if(this.clock>=this.recover){this.mode='ground';this.speed=0;}
   return;
  }
  if(this.mode==='air'){this.air(i);return;}
  if(this.mode==='ground'){
   this.yaw+=(i.turn||0)*STEP*2.35;
   this.speed=toward(this.speed,i.push&&!i.brake?10:0,(i.brake?30:13)*STEP);
   if(i.rail&&!i.brake){
    this.track=this.newTrack(this.x,this.y,this.z,this.yaw,0);
    this.speed=Math.max(this.speed,7);this.mode='rail';this.bank=0;
   }else{
    if(this.edge.jump)this.launch(7);
    else this.move();
    return;
   }
  }
  const t=this.track;
  if(i.rail)this.extend(t,i,lead(this.speed));
  if(this.edge.jump&&this.speed>1){
   // Convert some running speed into lift. No extra air jumps.
   this.speed*=.92;this.launch(i.crouch?10:8);return;
  }
  const a=t.points,b=a[t.index+1];
  if(!b){
   // A wall directly in front of the rider leaves no usable first segment.
   if(a.length===1){
    this.tracks.pop();this.track=null;this.mode='ground';this.speed=0;
    this.message('Blocked');return;
   }
   this.launch(0);return;
  }
  const curve=(b.yaw-a[t.index].yaw)/LENGTH;
  const load=curve*this.speed*this.speed/G;
  const lean=i.lean||0;
  // Slow carves self-balance. Sustained lateral acceleration needs a lean.
  const error=load-lean*1.75;
  const excess=Math.sign(error)*Math.max(0,Math.abs(error)-(i.crouch?1.45:1.12));
  this.bank=toward(this.bank,0,STEP*.4)+excess*STEP*1.85;
  this.roll=toward(this.roll,clamp(load*.16+lean*.28-this.bank*.55,-.95,.95),STEP*4);
  if(Math.abs(this.bank)>=1){
   this.launch(2);this.tumbled=true;this.message('Lost balance');return;
  }
  if(this.edge.crouch)this.pump=b.pitch<-.14;
  if(this.crouch&&!i.crouch&&this.pump){
   if(b.pitch>.09&&this.speed>2){
    this.speed+=4;this.message('Pump +4 m/s');
   }
   this.pump=false;
  }
  this.crouch=!!i.crouch;
  const push=i.push&&!i.brake&&this.speed>=0?Math.max(0,15*(1-this.speed/21)*clamp(1-1.7*b.pitch,0,1)):0;
  const drag=.33+.0017*this.speed**2+Math.abs(error)*.8+(i.brake?24:0);
  this.speed=toward(this.speed+(push-G*Math.sin(b.pitch))*STEP,0,drag*STEP);
  this.speed=clamp(this.speed,-36,42);
  t.d+=this.speed*STEP;
  if(t.d<a[0].s||t.d>a.at(-1).s){this.launch(0);return;}
  while(t.index<a.length-2&&t.d>a[t.index+1].s)t.index++;
  while(t.index>0&&t.d<a[t.index].s)t.index--;
  const p=a[t.index],q=a[t.index+1],u=(t.d-p.s)/LENGTH;
  for(const k of ['x','y','z','yaw','pitch'])this[k]=p[k]+(q[k]-p[k])*u;
  p.time=this.clock;
 }
 move(){
  this.x+=Math.sin(this.yaw)*this.speed*STEP;
  this.z-=Math.cos(this.yaw)*this.speed*STEP;
 }
 launch(lift){
  this.mode='air';this.track=null;this.cast=false;this.tumbled=false;
  this.takeoff=this.y;this.airStart=this.clock;this.pump=this.crouch=false;
  this.vy=this.speed*Math.sin(this.pitch)+lift;
  this.speed*=Math.cos(this.pitch);
  this.vx=Math.sin(this.yaw)*this.speed;this.vz=-Math.cos(this.yaw)*this.speed;
  this.bank=0;
 }
 air(i){
  const previous=this.y;
  this.x+=this.vx*STEP;this.z+=this.vz*STEP;
  this.vy-=G*STEP;this.y+=this.vy*STEP;
  this.yaw+=(i.turn||0)*STEP*2.5;
  this.pitch=toward(this.pitch,Math.atan2(this.vy,Math.abs(this.speed)+3),STEP*3);
  this.roll=toward(this.roll,0,STEP*4);
  if(!this.tumbled&&this.vy<0&&this.clock-this.airStart>.12){
   // Cast one short landing strip below the ballistic path. Turning the
   // skates changes its alignment, never the trajectory of the player.
   if(this.edge.rail&&!this.cast&&this.speed>2){
    const delay=.14,drop=-(this.vy*delay-G*delay*delay/2);
    // A jump cannot be chained into endless altitude. The new track
    // starts no higher than takeoff, or at street level for a low hop.
    const y=Math.max(HEIGHT,Math.min(this.takeoff,this.y-drop));
    if(this.y>HEIGHT){
     const intercept=(this.vy+Math.sqrt(this.vy**2+2*G*(this.y-y)))/G;
     const t=this.newTrack(this.x+this.vx*intercept,y,this.z+this.vz*intercept,this.yaw,grade(i));
     this.extend(t,{slope:i.slope},8);this.cast=true;
    }
   }
   if(i.rail&&this.catchRail(previous))return;
  }
  const floor=this.floor(this.x,this.z);
  if(this.y>floor)return;
  this.y=floor;this.pitch=0;this.roll=0;
  if(this.tumbled||this.vy<-(i.crouch?23:16)){
   this.mode='wipeout';this.recover=this.clock+.72;this.message('Wipeout');
  }else{this.mode='ground';this.speed=Math.max(0,this.speed*.63);}
  this.vy=0;
 }
 catchRail(previous){
  const travel=Math.atan2(this.vx,-this.vz);
  for(const t of this.tracks){
   const a=t.points;
   for(let j=0;j<a.length-1;j++){
    const p=a[j],q=a[j+1];
    if(Math.abs(this.x-p.x)>2||Math.abs(this.z-p.z)>2)continue;
    const dx=q.x-p.x,dz=q.z-p.z;
    const u=clamp(((this.x-p.x)*dx+(this.z-p.z)*dz)/(dx*dx+dz*dz),0,1);
    const y=p.y+u*(q.y-p.y);
    if(this.y>y+.03||previous<y-.22||Math.hypot(this.x-p.x-u*dx,this.z-p.z-u*dz)>.72)continue;
    const off=Math.max(Math.abs(delta(travel,q.yaw)),Math.abs(delta(this.yaw,q.yaw)));
    const hit=Math.abs(this.vy*Math.cos(q.pitch)-this.speed*Math.sin(q.pitch));
    if(off>.88||hit>(this.held.crouch?23:16))continue;
    const clean=off<.29&&hit<(this.held.crouch?14:9);
    this.speed=Math.hypot(this.vx,this.vz)*(clean?1:.69);
    this.mode='rail';this.track=t;t.index=j;t.d=p.s+u*LENGTH;
    this.x=p.x+dx*u;this.z=p.z+dz*u;this.y=y;this.yaw=q.yaw;this.pitch=q.pitch;
    this.vy=0;this.message(clean?'Clean catch':'Rough catch');return true;
   }
  }
  return false;
 }
}
