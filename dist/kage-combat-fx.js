import * as T from './vendor/three.module.js';

// Shared world-space ribbons. One draw even when twelve seals shatter together.
// Each strip is a sequence of cross-sections, with a hot centre and soft edges.
const TAU=Math.PI*2, UP=new T.Vector3(0,1,0), X=new T.Vector3(1,0,0);
const RED=new T.Color(0xff123d), ICE=new T.Color(0x17ddff), VIOLET=new T.Color(0x924aff);
const clamp=x=>Math.min(1,Math.max(0,x));
const vector=p=>new T.Vector3().copy(p);
const chest=p=>vector(p).addScaledVector(UP,1.15);
const smooth=x=>T.MathUtils.smoothstep(x,0,1);
const axis=(x,y,z)=>new T.Vector3(x,y,z);

export class KageCombatFX {
 constructor(scene){
  this.scene=scene;this.events=[];this.paths=new Map();
  this.u=axis();this.v=axis();this.normal=axis();this.p=axis();this.w=axis();this.contact=axis();
 }
 init(){
  const g=new T.BufferGeometry(),capacity=8192;
  this.positions=new T.BufferAttribute(new Float32Array(capacity*3),3).setUsage(T.DynamicDrawUsage);
  this.colors=new T.BufferAttribute(new Float32Array(capacity*4),4).setUsage(T.DynamicDrawUsage);
  this.index=new T.BufferAttribute(new Uint16Array(capacity*6),1).setUsage(T.DynamicDrawUsage);
  g.setAttribute('position',this.positions);g.setAttribute('color',this.colors);g.setIndex(this.index);
  const mat=new T.MeshBasicMaterial({vertexColors:true,transparent:true,side:T.DoubleSide,
   depthWrite:false,blending:T.AdditiveBlending,toneMapped:false});
  mat.forceSinglePass=true;
  this.mesh=new T.Mesh(g,mat);this.mesh.name='Kage · blade trails';this.mesh.frustumCulled=false;
  this.mesh.renderOrder=8;this.scene.add(this.mesh);
 }
 clear(){this.events.length=0;this.paths.clear();if(this.mesh)this.mesh.visible=false;}
 emit(kind,p,life,color,data={}){
  if(this.events.length>=64)this.events.shift();
  this.events.push({kind,p:vector(p),life,color,age:0,...data});
 }
 slice(p,angle,size=1,surface=0,color=RED){this.emit('slice',p,.33,color,{angle,size,surface});}
 rupture(p,size,surface=0){this.emit('break',p,.52,RED,{size,surface});}
 seal(p,color=VIOLET,size=1){this.emit('seal',chest(p),.44,color,{size});}
 blink(a,b,color=RED){
  if(vector(a).distanceToSquared(b)>.04)this.emit('blink',chest(a),.23,color,{end:chest(b)});
 }
 // Sample the actual path, including early stops at cover. Keep the exit independent of the next dash.
 trail(owner,from,to){
  const color=owner.unit?.shadowClone?VIOLET:ICE;
  let path=this.paths.get(owner);
  if(!path){
   path={p:chest(from),end:chest(to),color,kind:'trail',life:.38,age:0};
   this.paths.set(owner,path);this.seal(from,color,.86);
  }
  path.end.copy(to).y+=1.15;
 }
 end(owner,to){
  const path=this.paths.get(owner);if(!path)return;
  path.end.copy(to).y+=1.15;
  this.emit('trail',path.p,path.life,path.color,{end:path.end});
  this.seal(to,path.color,1.28);this.paths.delete(owner);
 }
 // Five samples across the blade. Alpha is interpolated along and across it.
 row(first,p,w,width,c,opacity){
  if(this.count+5>this.positions.count)return;
  for(let j=-2;j<=2;j++){
   const d=j*width*(Math.abs(j)===2?1.75:.45),i=this.count++;
   this.positions.setXYZ(i,p.x+w.x*d,p.y+w.y*d,p.z+w.z*d);
   if(j===0)this.colors.setXYZW(i,1,1,1,opacity);
   else this.colors.setXYZW(i,c.r,c.g,c.b,Math.abs(j)===1?opacity*.84:0);
   if(!first&&j>-2){
    this.index.array[this.indices++]=i-6;this.index.array[this.indices++]=i-5;this.index.array[this.indices++]=i;
    this.index.array[this.indices++]=i-6;this.index.array[this.indices++]=i;this.index.array[this.indices++]=i-1;
   }
  }
 }
 frame(n){
  this.normal.copy(n).normalize();
  if(!this.normal.lengthSq())this.normal.set(0,0,1);
  this.u.crossVectors(Math.abs(this.normal.y)>.95?X:UP,this.normal).normalize();
  this.v.crossVectors(this.normal,this.u);
 }
 radial(angle){return this.w.copy(this.u).multiplyScalar(Math.cos(angle)).addScaledVector(this.v,Math.sin(angle));}
 arc(o,r,start,span,width,color,alpha,steps=18){
  for(let i=0;i<=steps;i++){
   const t=i/steps,w=this.radial(start+span*t);
   this.row(!i,this.p.copy(o).addScaledVector(w,r),w,width*Math.sin(Math.PI*t),color,alpha);
  }
 }
 // A scimitar-shaped stroke with a trailing echo, drawn from hilt to tip.
 slash(o,a,size,t,color){
  const extent=clamp(.22+t*4.6),fade=(1-t)**1.6;
  for(let pass=0;pass<2;pass++){
   for(let i=0;i<=18;i++){
    const u=i/18*extent,x=(u-.5)*5.6*size,y=(.36-1.36*(u-.5)**2+pass*.28)*size;
    this.p.copy(o).addScaledVector(this.radial(a),x).addScaledVector(this.radial(a+Math.PI/2),y);
    this.row(!i,this.p,this.w,size*(pass?.036:.145)*Math.sin(Math.PI*i/18)*(1-t),color,fade*(pass?.65:1));
   }
  }
 }
 sparks(o,size,t,color){
  for(let j=0;j<12;j++){
   const a=j*2.4,r=size*(.55+2.9*(1-(1-t)**3))*(.47+(j*7%11)/15);
   for(let i=0;i<3;i++){
    this.p.copy(o).addScaledVector(this.radial(a),r+i*.28*size*(1-t));
    this.row(!i,this.p,this.radial(a+1.57),i===1?.062*size:0,color,1-t);
   }
  }
 }
 path(e,t){
  const {p,end,color}=e,dir=this.normal.subVectors(end,p),len=dir.length();
  if(len<.05)return;
  this.frame(dir);
  // Short, staggered splinters peel off the leading edge along the line of travel.
  if(e.kind==='trail'){
   for(let j=0;j<10;j++){
    const offset=.12+.078*j+t*.1;
    const w=this.radial(j*2.4+t*.4);
    for(let i=0;i<3;i++){
     const f=offset+i*.055;
     this.p.copy(p).lerp(end,f).addScaledVector(w,(.44+.35*(j%3)+t*.9)*Math.sin(Math.PI*f));
     this.row(!i,this.p,w,i===1?.047*(1-t):0,color,.85*(1-t));
    }
   }
  }
  const blink=e.kind==='blink',steps=Math.min(56,Math.ceil(len*1.5)+8);
  for(let side=0;side<2;side++){
   for(let i=0;i<=steps;i++){
    const u=i/steps,k=t*.65+(1-t*.65)*u,taper=Math.sin(Math.PI*u);
    const w=this.radial(side*Math.PI+k*8+t*3);
    this.p.copy(p).lerp(end,k).addScaledVector(w,(blink?.22:.82)*taper*(1-t));
    this.row(!i,this.p,w,(blink?.085:.064)*taper*(1-t),side&&color===ICE?VIOLET:color,1-t);
   }
  }
 }
 cast(hero,t){
  const o=chest(hero.root.position);
  this.frame(UP);
  for(const side of [-1,1]){
   const a=t*5+side*Math.PI/2;
   this.arc(o,1.62-t*.95,a,2.8,.06,VIOLET,smooth(t*5));
   for(let i=0;i<=28;i++){
    const k=i/28,w=this.radial(a+k*2.8);
    this.p.copy(o).addScaledVector(w,(1.65-k*1.4)*(1-.35*t));
    this.p.y+=k*1.68-1;
    this.row(!i,this.p,UP,.095*Math.sin(Math.PI*k),RED,smooth(t*5));
   }
  }
 }
 update(dt,h,camera=h.camera){
  const charge=h.legion?h.legion.cast/h.legion.config.castSeconds:0;
  if(!this.events.length&&!this.paths.size&&!charge){if(this.mesh)this.mesh.visible=false;return;}
  if(!this.mesh)this.init();
  this.count=this.indices=0;
  if(charge)this.cast(h,charge);
  for(const e of this.paths.values())this.path(e,0);
  for(let i=this.events.length-1;i>=0;i--){
   const e=this.events[i],{p,color,size}=e,t=e.age/e.life;e.age+=dt;
   if(t>=1){this.events.splice(i,1);continue;}
   if(e.end){this.path(e,t);continue;}
   const distance=this.normal.subVectors(camera.position,p).length();
   this.frame(this.normal);
   // Bring the cut to the near armour surface without drawing through cover.
   const contact=this.contact.copy(p).addScaledVector(this.normal,Math.min(e.surface||0,distance*.36));
   if(e.kind==='slice'){this.slash(contact,e.angle,size,t,color);this.sparks(contact,size*.52,t,color);continue;}
   const burst=e.kind==='break',r=size*(.35+(burst?3.25:1.25)*(1-(1-t)**3));
   for(let j=0;j<3;j++)this.arc(contact,r,t*2+j*TAU/3,1.94,.1*size*(1-t),color,1-t);
   if(burst){
    for(const angle of [-.72,.72])this.slash(contact,angle,size*1.44,t,color);
    this.sparks(contact,size*1.55,t,color);
   }
  }
  this.mesh.geometry.setDrawRange(0,this.indices);this.mesh.visible=this.indices>0;
  for(const [attr,n] of [[this.positions,this.count*3],[this.colors,this.count*4],[this.index,this.indices]]){
   attr.clearUpdateRanges();attr.addUpdateRange(0,n);attr.needsUpdate=true;
  }
 }
}

// Applied after the clip sampler, before the final skeleton update. The sword is parented
// to the left hand on both rigs. The right hand counterbalances each crossing stroke.
export function poseKageArt(h){
 const run=h.ultimate?.run,legion=h.legion;
 const cast=legion?.cast||0,release=legion?.active?legion.config.duration-legion.time:Infinity;
 if(!run&&!cast&&release>.28)return;
 const n=h.character.nodes;
 const reach=(hand,x,y,z)=>h.character.arm(hand,h.root.localToWorld(axis(x,y,z)));
 if(run){
  const cfg=h.ultimate.config,side=run.index%2?1:-1;
  const stroke=run.index?smooth((1-run.timer/cfg.slashInterval)*1.65):0;
  const hold=run.phase==='detonate'?smooth(1-run.phaseTimer/cfg.detonateDelay):0;
  const snap=run.phase==='return'?smooth((1-run.phaseTimer/cfg.returnDelay)*2):0;
  const x=run.phase==='return'?-snap:run.index?side*(2*stroke-1)*(1-hold):-.88;
  h.blade.visible=true;
  h.visual.position.y-=.17+.12*hold-.13*snap;
  n.B_Spine1?.rotateY(.58*x);n.B_Spine1?.rotateX(.16+.2*hold);
  n.B_L_Thigh?.rotateX(-.55);n.B_L_Calf?.rotateX(.83);
  n.B_R_Thigh?.rotateX(.18);n.B_R_Calf?.rotateX(.4);
  reach('L',x,1.65-.6*x+.45*hold,.92+.28*hold);
  reach('R',.55-.3*x,1.3+.32*x,-.32+.99*hold);
 }else{
  const close=cast?smooth(cast/legion.config.castSeconds*1.7):1-smooth(release/.24);
  h.visual.position.y-=.16*close;
  n.B_Spine1?.rotateX(.2*close);
  for(const side of [-1,1]){
   const hand=side<0?'L':'R';
   n['B_'+hand+'_Thigh']?.rotateX(-.34*close);
   n['B_'+hand+'_Calf']?.rotateX(.52*close);
   reach(hand,side*(1.24-1.16*close),1.55+.34*close+side*.1,.28+.52*close);
  }
 }
}
