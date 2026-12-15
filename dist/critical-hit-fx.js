import * as THREE from './vendor/three.module.js';
// Special impact for a headshot or any vulnerable-spot hit (damage multiplied by the target): a bright camera-facing
// starburst with a shock ring and a few flying sparks, distinct from the red hit flash. Pooled; no allocation per hit,
// no lights, additive and depth-test-off-free (depthWrite off) so it reads through smoke without costing fill.
export const CRITICAL_FX=Object.freeze({
 pool:10,seconds:.38,bossSeconds:.62,spikes:8,size:1.5,bossSize:3.6,ringSize:1.15,bossRingSize:2.7,sparks:8,sparkSpeed:7,bossSparkSpeed:13,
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
  const star=starGeometry(CRITICAL_FX.spikes),ring=new THREE.RingGeometry(.82,1,24),spark=new THREE.PlaneGeometry(.09,.09);
  const mat=c=>new THREE.MeshBasicMaterial({color:c,transparent:true,blending:THREE.AdditiveBlending,depthWrite:false,side:THREE.DoubleSide,fog:false});
  this.bursts=[];this.cursor=0;this.count=0;
  for(let i=0;i<CRITICAL_FX.pool;i++){
   const root=new THREE.Group(),starMesh=new THREE.Mesh(star,mat(CRITICAL_FX.core)),ringMesh=new THREE.Mesh(ring,mat(CRITICAL_FX.accent)),bossRingMesh=new THREE.Mesh(ring,mat('#fff0a6'));
   bossRingMesh.visible=false;
   const sparks=[];for(let k=0;k<CRITICAL_FX.sparks;k++){const m=new THREE.Mesh(spark,mat(CRITICAL_FX.core));m.visible=false;sparks.push({mesh:m,v:new THREE.Vector3()});this.group.add(m);}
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
  for(const s of b.sparks){s.mesh.position.set(point.x,point.y,point.z);s.mesh.visible=true;
   s.v.set(Math.random()-.5,Math.random()*.9+.1,Math.random()-.5).normalize().multiplyScalar((b.boss?C.bossSparkSpeed:C.sparkSpeed)*(.5+Math.random()*.7));}
  return b;
 }
 update(dt,camera){
  const C=CRITICAL_FX;
  for(const b of this.bursts){
   if(!b.active)continue;
   b.age+=dt;const duration=b.boss?C.bossSeconds:C.seconds,t=b.age/duration;
   if(t>=1){b.active=false;b.root.visible=false;for(const s of b.sparks)s.mesh.visible=false;continue;}
   if(camera)b.root.quaternion.copy(camera.quaternion);
   const out=1-Math.pow(1-t,3),fade=1-t*t,size=b.boss?C.bossSize:C.size;
   b.starMesh.rotation.z=b.spin+t*.6;b.starMesh.scale.setScalar(size*b.power*(.35+out*.9));b.starMesh.material.opacity=Math.min(1,fade*1.3);
   b.ringMesh.scale.setScalar((b.boss?C.bossRingSize:C.ringSize)*b.power*(.2+out*1.6));b.ringMesh.material.opacity=fade*.85;
   b.bossRingMesh.scale.setScalar(C.bossRingSize*b.power*(.1+out*2.25));b.bossRingMesh.material.opacity=b.boss?fade*.78:0;
   for(const s of b.sparks){s.v.y-=9*dt;s.mesh.position.addScaledVector(s.v,dt);if(camera)s.mesh.quaternion.copy(camera.quaternion);s.mesh.material.opacity=fade;}
  }
 }
 get active(){return this.bursts.filter(b=>b.active).length;}
 dispose(){this.group.removeFromParent();}
}
