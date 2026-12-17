import * as THREE from './vendor/three.module.js';
// Volt's electrified bomb: lobbed high and landing just in front of him, marks its blast circle on the ground, then detonates on landing.
export const VOLT_BOMB={key:'c',cost:40,cooldown:30,speed:2.5,lift:19,gravity:22,radius:12,domeHeight:22,damage:620,stagger:2.4,selfStun:2,fuse:6,maxSteps:400,step:1/60,trailLength:26};
// Deterministic arc: same integration for the landing prediction (marker) and the flight itself.
export function bombArc(origin,direction,{ground=()=>0,collide=null,config=VOLT_BOMB}={}){
 const flat=new THREE.Vector3(direction.x,0,direction.z);if(flat.lengthSq()<1e-6)flat.set(0,0,1);flat.normalize();
 const velocity=flat.multiplyScalar(config.speed).add(new THREE.Vector3(0,config.lift,0));
 const points=[origin.clone()],position=origin.clone();let landed=false,time=0;
 for(let i=0;i<config.maxSteps;i++){
  const next=position.clone().addScaledVector(velocity,config.step);velocity.y-=config.gravity*config.step;time+=config.step;
  const floor=ground(next.x,next.z);let stop=null;
  if(collide){const hit=collide(position,next);if(hit?.point)stop=new THREE.Vector3(hit.point.x,hit.point.y,hit.point.z);}
  if(!stop&&next.y<=floor)stop=new THREE.Vector3(next.x,floor,next.z);
  if(stop){points.push(stop);position.copy(stop);landed=true;break;}
  position.copy(next);points.push(position.clone());
 }
 return {points,landing:position.clone(),landed,time};
}
export class VoltBomb{
 constructor(scene,{ground=()=>0,collide=null,config=VOLT_BOMB}={}){
  Object.assign(this,{ground,collide,config});this.scene=scene;this.root=new THREE.Group();scene.add(this.root);this.root.visible=false;
  const m=(color,opacity=1)=>new THREE.MeshBasicMaterial({color,transparent:true,opacity,depthWrite:false,blending:THREE.AdditiveBlending,side:THREE.DoubleSide});
  this.body=new THREE.Mesh(new THREE.SphereGeometry(.26,16,12),m('#bfeaff'));this.halo=new THREE.Mesh(new THREE.SphereGeometry(.5,16,12),m('#35a8ff',.4));
  this.cage=new THREE.Mesh(new THREE.IcosahedronGeometry(.38,1),new THREE.MeshBasicMaterial({color:'#8fe0ff',wireframe:true,transparent:true,opacity:.9}));
  this.bomb=new THREE.Group();this.bomb.add(this.body,this.halo,this.cage);this.root.add(this.bomb);
  const n=this.config.trailLength;this.trailGeo=new THREE.BufferGeometry();this.trailGeo.setAttribute('position',new THREE.BufferAttribute(new Float32Array(n*3),3));
  this.trail=new THREE.Line(this.trailGeo,new THREE.LineBasicMaterial({color:'#7fd6ff',transparent:true,opacity:.85,blending:THREE.AdditiveBlending,depthWrite:false}));this.trail.frustumCulled=false;this.root.add(this.trail);
  this.trailPoints=[];
  this.mark=new THREE.Group();this.mark.visible=false;this.root.add(this.mark);
  this.disc=new THREE.Mesh(new THREE.CircleGeometry(1,64),m('#2e9bff',.18));this.disc.rotation.x=-Math.PI/2;
  this.ring=new THREE.Mesh(new THREE.RingGeometry(.94,1,96),m('#aef0ff',.95));this.ring.rotation.x=-Math.PI/2;
  this.inner=new THREE.Mesh(new THREE.RingGeometry(.55,.58,64),m('#6fcfff',.6));this.inner.rotation.x=-Math.PI/2;
  this.mark.add(this.disc,this.ring,this.inner);
  this.blast=new THREE.Group();this.blast.visible=false;this.root.add(this.blast);
  this.dome=new THREE.Mesh(new THREE.SphereGeometry(1,32,20,0,Math.PI*2,0,Math.PI/2),m('#58b8ff',.5));
  this.wave=new THREE.Mesh(new THREE.RingGeometry(.8,1,96),m('#d9f6ff',.9));this.wave.rotation.x=-Math.PI/2;
  this.wave2=new THREE.Mesh(new THREE.RingGeometry(.9,1,96),m('#4aa8ff',.7));this.wave2.rotation.x=-Math.PI/2;
  this.wave3=new THREE.Mesh(new THREE.RingGeometry(.94,1,96),m('#8bdcff',.65));this.wave3.rotation.x=-Math.PI/2;
  this.flash=new THREE.Mesh(new THREE.SphereGeometry(1,20,14),m('#ffffff',.9));
  this.sparkCapacity=64;this.sparks=new THREE.InstancedMesh(new THREE.BoxGeometry(1,1,1),m('#dffaff'),this.sparkCapacity);this.sparks.count=0;this.sparks.frustumCulled=false;
  this.sparkList=[];this.sparkDummy=new THREE.Object3D();this.sparkAxis=new THREE.Vector3(0,0,1);
  this.arcs=[];for(let i=0;i<14;i++){const line=new THREE.Line(new THREE.BufferGeometry().setFromPoints(Array.from({length:7},()=>new THREE.Vector3())),new THREE.LineBasicMaterial({color:'#bfeaff',transparent:true,opacity:.9,blending:THREE.AdditiveBlending,depthWrite:false}));line.frustumCulled=false;this.arcs.push(line);this.blast.add(line);}
  this.blast.add(this.dome,this.wave,this.wave2,this.wave3,this.flash,this.sparks);
  this.light=new THREE.PointLight('#73d6ff',0,60,2);this.root.add(this.light);
  this.cooldown=0;this.radiusScale=1;this.flight=null;this.boom=null;this.onExplode=null;
 }
 get ready(){return this.cooldown<=0&&!this.flight;}
 get busy(){return !!this.flight||!!this.boom;}
 // Toss from `origin` along the aim's horizontal heading. Returns the predicted landing (centre of the blast circle) or null.
 throw(origin,direction){
  if(!this.ready)return null;
  const arc=bombArc(origin,direction,{ground:this.ground,collide:this.collide,config:this.config});
  this.flight={arc,t:0,spin:0};this.cooldown=this.config.cooldown;this.trailPoints=[];
  this.bomb.position.copy(origin);this.bomb.scale.setScalar(2.8);this.light.intensity=26;
  const c=arc.landing;this.mark.position.set(c.x,c.y+.06,c.z);this.mark.scale.setScalar(this.config.radius*this.radiusScale);this.mark.visible=true;this.root.visible=true;this.bomb.visible=true;this.trail.visible=true;
  return c.clone();
 }
 detonate(center){
  const r=this.config.radius*this.radiusScale;this.boom={t:0,center:center.clone(),life:1.25};this.blast.position.copy(center);this.blast.visible=true;this.mark.visible=false;this.bomb.visible=false;this.trail.visible=false;
  this.light.position.copy(center).y+=3;this.root.visible=true;
  this.dome.material.opacity=.5;this.wave.material.opacity=.9;this.wave2.material.opacity=.7;this.wave3.material.opacity=.65;this.flash.material.opacity=.9;
  this.arcs.forEach(line=>line.material.opacity=.9);
  this.sparkList.length=0;
  for(let i=0;i<this.sparkCapacity;i++){
   const angle=Math.random()*Math.PI*2,y=Math.random()*1.2-.35,horizontal=Math.sqrt(1-y*y),speed=7+Math.random()*8;
   this.sparkList.push({position:new THREE.Vector3(0,.15+Math.random()*.7,0),velocity:new THREE.Vector3(Math.cos(angle)*horizontal,y,Math.sin(angle)*horizontal).multiplyScalar(speed),life:.4+Math.random()*.5,max:.9});
  }
  this.arcs.forEach(line=>this.reshapeArc(line,r));
  this.onExplode?.(center.clone(),r);
 }
 reshapeArc(line,r){
  const a=Math.random()*Math.PI*2,len=r*(.45+Math.random()*.55),pts=line.geometry.attributes.position;
  for(let i=0;i<pts.count;i++){const f=i/(pts.count-1),jit=i&&i<pts.count-1?(Math.random()-.5)*1.6:0;const ang=a+jit*.08;pts.setXYZ(i,Math.cos(ang)*len*f+jit*.3,Math.sin(f*Math.PI)*r*.28*(Math.random()*.6+.4)+jit*.4+.1,Math.sin(ang)*len*f+jit*.3);}
  pts.needsUpdate=true;
 }
 update(dt){
  this.cooldown=Math.max(0,this.cooldown-dt);
  const f=this.flight;
  if(f){
   f.t+=dt;f.spin+=dt*9;const pts=f.arc.points,idx=Math.min(pts.length-1,f.t/this.config.step),i=Math.floor(idx),a=pts[i],b=pts[Math.min(pts.length-1,i+1)],p=a.clone().lerp(b,idx-i);
   this.bomb.position.copy(p);this.bomb.rotation.set(f.spin,f.spin*1.3,0);this.halo.scale.setScalar(1.15+.3*Math.sin(f.spin*3));this.light.position.set(0,0,0);this.light.intensity=22+10*(.5+.5*Math.sin(f.spin*2));
   this.trailPoints.unshift(p.clone());if(this.trailPoints.length>this.config.trailLength)this.trailPoints.pop();
   const arr=this.trailGeo.attributes.position.array;for(let k=0;k<this.config.trailLength;k++){const q=this.trailPoints[Math.min(k,this.trailPoints.length-1)]||p;arr[k*3]=q.x+(k?(Math.random()-.5)*.12:0);arr[k*3+1]=q.y+(k?(Math.random()-.5)*.12:0);arr[k*3+2]=q.z+(k?(Math.random()-.5)*.12:0);}
   this.trailGeo.attributes.position.needsUpdate=true;
   const hit=this.collide?.(this.trailPoints[1]||a,p);
   if(hit?.point){const center=new THREE.Vector3(hit.point.x,hit.point.y,hit.point.z);this.flight=null;this.detonate(center);}
   const pulse=.5+.5*Math.sin(f.t*14);this.ring.material.opacity=.6+.4*pulse;this.disc.material.opacity=.12+.12*pulse;this.inner.scale.setScalar(.35+.65*Math.min(1,f.t/Math.max(.1,f.arc.time)));
   if(this.flight&&idx>=pts.length-1&&f.arc.landed){const center=f.arc.landing;this.flight=null;this.detonate(center);}
   else if(this.flight&&f.t>this.config.fuse){this.flight=null;this.detonate(f.arc.landing);}
  }
  const b=this.boom;
  if(b){
   b.t+=dt;const u=Math.min(1,b.t/b.life),e=1-Math.pow(1-u,3),r=this.config.radius*this.radiusScale,fade=1-u;
   {const k=Math.max(.01,r*(.15+.85*e));this.dome.scale.set(k,k*this.config.domeHeight/r,k);}
   this.dome.material.opacity=.5*fade*fade;
   this.wave.scale.setScalar(Math.max(.01,r*(.1+1.0*e)));this.wave.material.opacity=.9*fade;this.wave.position.y=.12;
   this.wave2.scale.setScalar(Math.max(.01,r*(.05+.8*Math.min(1,u*1.6))));this.wave2.material.opacity=.7*Math.max(0,1-u*1.6);this.wave2.position.y=.14;
   this.wave3.scale.setScalar(Math.max(.01,r*(.08+1.1*Math.min(1,u*1.8))));this.wave3.material.opacity=.65*Math.max(0,1-u*1.5);this.wave3.position.y=.18;
   this.flash.scale.setScalar(Math.max(.01,r*.28*(1-Math.pow(u,.4))+.01));this.flash.material.opacity=.9*Math.max(0,1-u*2.5);
   this.light.intensity=260*Math.max(0,1-u*1.4);
   this.arcs.forEach(line=>{line.material.opacity=.9*Math.max(0,1-u*1.2);if(Math.random()<.35)this.reshapeArc(line,r*(.4+.6*e));});
   let k=0;
   for(const spark of this.sparkList){
    spark.life-=dt;if(spark.life<=0)continue;
    spark.velocity.y-=16*dt;spark.position.addScaledVector(spark.velocity,dt);
    const t=spark.life/spark.max,d=this.sparkDummy;d.position.copy(spark.position);d.quaternion.setFromUnitVectors(this.sparkAxis,spark.velocity.clone().normalize());d.scale.set(.035*(.5+t),.035*(.5+t),.08+.16*t);d.updateMatrix();
    this.sparks.setMatrixAt(k++,d.matrix);
   }
   this.sparkList=this.sparkList.filter(spark=>spark.life>0);this.sparks.count=k;this.sparks.instanceMatrix.needsUpdate=true;
   if(u>=1){this.boom=null;this.blast.visible=false;this.light.intensity=0;if(!this.flight)this.root.visible=false;}
  }
 }
 reset(){this.flight=null;this.boom=null;this.cooldown=0;this.sparkList.length=0;this.sparks.count=0;this.root.visible=false;this.mark.visible=false;this.blast.visible=false;this.light.intensity=0;this.bomb.scale.setScalar(1);}
}
