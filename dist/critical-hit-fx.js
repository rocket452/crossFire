import {ParticleBatch,particleMask} from './particle-batch.js';
import * as THREE from './vendor/three.module.js';
// Special impact for a headshot or any vulnerable-spot hit (damage multiplied by the target): a bright camera-facing
// starburst with a shock ring and a few flying sparks, distinct from the red hit flash. Pooled; no allocation per hit,
// no lights, additive and depth-test-off-free (depthWrite off) so it reads through smoke without costing fill.
export const CRITICAL_FX=Object.freeze({
 pool:10,seconds:.38,bossSeconds:.46,spikes:8,size:1.5,bossSize:2.2,ringSize:1.15,bossRingSize:1.5,sparks:8,sparkSpeed:7,bossSparkSpeed:9,
 minMultiplier:1.05,       // damage multiplier that counts as a vulnerable hit
 minGap:.05,               // seconds between bursts at (nearly) the same place, so rapid fire doesn't stack them
 core:'#fff6c8',accent:'#ffb02e'
});
function starGeometry(spikes){
 const pos=[];
 for(let i=0;i<spikes;i++){
  const a=i/spikes*Math.PI*2,long=i%2===0,len=long?1:.55,w=long?.11:.08,ca=Math.cos(a),sa=Math.sin(a),px=-sa*w,py=ca*w;
  pos.push(px,py,0,-px,-py,0,ca*len,sa*len,0);
 }
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));return g;
}
export class CriticalHitFx{
 constructor(scene){
  this.group=new THREE.Group();this.group.name='Critical hit effects';scene.add(this.group);
  const star=starGeometry(CRITICAL_FX.spikes),ring=new THREE.RingGeometry(.958,1,48);
  this.trails=new ParticleBatch(this.group,CRITICAL_FX.pool*CRITICAL_FX.sparks,{map:particleMask('spark'),additive:true,order:21});
  this.flare=new ParticleBatch(this.group,CRITICAL_FX.pool,{map:particleMask('flash'),additive:true,order:21});
  const mat=c=>new THREE.MeshBasicMaterial({color:c,transparent:true,blending:THREE.AdditiveBlending,depthWrite:false,side:THREE.FrontSide,fog:false});
  this.bursts=[];this.cursor=0;this.count=0;
  for(let i=0;i<CRITICAL_FX.pool;i++){
   const root=new THREE.Group(),starMesh=new THREE.Mesh(star,mat(CRITICAL_FX.core)),ringMesh=new THREE.Mesh(ring,mat(CRITICAL_FX.accent)),bossRingMesh=new THREE.Mesh(ring,mat('#fff0a6'));
   bossRingMesh.visible=false;
   const sparks=Array.from({length:CRITICAL_FX.sparks},()=>({position:new THREE.Vector3(),v:new THREE.Vector3()}));
   root.add(ringMesh,bossRingMesh,starMesh);root.visible=false;root.renderOrder=20;starMesh.renderOrder=ringMesh.renderOrder=bossRingMesh.renderOrder=21;this.group.add(root);
   this.bursts.push({root,starMesh,ringMesh,bossRingMesh,sparks,age:CRITICAL_FX.seconds,active:false,spin:0,power:1,boss:false});
  }
 }
 // multiplier: how much the hit was amplified (a Bruiser headshot x2 reads bigger than x1.5).
 burst(point,multiplier=1.5,{boss=false}={}){
  if(!point)return null;
  const C=CRITICAL_FX;
  for(const b of this.bursts)if(b.active&&b.age<C.minGap&&b.root.position.distanceToSquared(point)<.25)return null;
  const b=this.bursts[this.cursor];this.cursor=(this.cursor+1)%this.bursts.length;
  b.active=true;b.age=0;b.boss=!!boss;b.power=THREE.MathUtils.clamp(.8+(multiplier-1)*.5,.8,1.6);b.spin=Math.random()*Math.PI;
  b.root.position.set(point.x,point.y,point.z);b.root.visible=true;this.count++;
  b.bossRingMesh.visible=b.boss;
  for(const s of b.sparks){s.position.copy(point);
   s.v.set(Math.random()-.5,Math.random()*.9+.1,Math.random()-.5).normalize().multiplyScalar((b.boss?C.bossSparkSpeed:C.sparkSpeed)*(.5+Math.random()*.7));}
  return b;
 }
 update(dt,camera){
  const C=CRITICAL_FX;
  for(const b of this.bursts){
   if(!b.active)continue;
   b.age+=dt;const duration=b.boss?C.bossSeconds:C.seconds,t=b.age/duration;
   if(t>=1){b.active=false;b.root.visible=false;continue;}
   if(camera)b.root.quaternion.copy(camera.quaternion);
   const out=1-Math.pow(1-t,3),fade=1-t*t,size=b.boss?C.bossSize:C.size;
   b.starMesh.rotation.z=b.spin+t*.6;b.starMesh.scale.setScalar(size*b.power*(.28+out*.55)*(1-t*.55));b.starMesh.material.opacity=(1-t)**2;
   b.ringMesh.scale.setScalar((b.boss?C.bossRingSize:C.ringSize)*b.power*(.2+out*1.6));b.ringMesh.material.opacity=fade*.85;
   b.bossRingMesh.scale.setScalar(C.bossRingSize*b.power*(.1+out*1.3));b.bossRingMesh.material.opacity=b.boss?fade*.55:0;
   this.flare.add(b.root.position,size*b.power*2.4,(1-t)**3,4,1.65,.36);
   for(const s of b.sparks){
    s.v.y-=9*dt;s.position.addScaledVector(s.v,dt);
    this.trails.add(s.position,.105*b.power,fade,4,2.3-t*2,.52*(1-t),s.v,4-2*t);
   }
  }
  this.trails.flush();this.flare.flush();
 }
 get active(){return this.bursts.filter(b=>b.active).length;}
 dispose(){
  this.group.removeFromParent();this.trails.dispose();this.flare.dispose();
  this.bursts[0].starMesh.geometry.dispose();this.bursts[0].ringMesh.geometry.dispose();
  for(const b of this.bursts)for(const mesh of b.root.children)mesh.material.dispose();
 }
}
