import * as THREE from './vendor/three.module.js';
// Volt's rapid-fire lightning bolts: each shot is a brief jagged white-blue bolt from the hand to where it struck, with a muzzle
// flash and an impact flash. Instanced and pooled so a held trigger (about 9 shots a second) stays cheap and readable.
export const BOLT_FX=Object.freeze({pool:36,segments:8,life:.13,core:.04,glow:.14,jitter:.34,flashes:20,flashLife:.2,branches:2,sparks:96,sparkLife:.35,sparkGravity:14});
const UP=new THREE.Vector3(0,1,0),E=new THREE.Vector3(),A=new THREE.Vector3(),B=new THREE.Vector3(),D=new THREE.Vector3(),P=new THREE.Vector3(),Q=new THREE.Quaternion(),S=new THREE.Vector3(),M=new THREE.Matrix4(),C=new THREE.Color(),ZERO=new THREE.Matrix4().makeScale(0,0,0);
export class LightningBoltFX{
 constructor(scene,config=BOLT_FX){
  this.config=config;this.root=new THREE.Group();this.root.name='Lightning Bolts';scene.add(this.root);
  const n=config.pool*config.segments,geo=new THREE.CylinderGeometry(1,1,1,5,1,true);
  const mat=()=>new THREE.MeshBasicMaterial({color:0xffffff,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,toneMapped:false,side:THREE.DoubleSide});
  this.core=new THREE.InstancedMesh(geo,mat(),n);this.glow=new THREE.InstancedMesh(geo,mat(),n);
  for(const mesh of [this.core,this.glow]){mesh.frustumCulled=false;mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);for(let i=0;i<n;i++){mesh.setMatrixAt(i,ZERO);mesh.setColorAt(i,C.setRGB(0,0,0));}this.root.add(mesh);}
  this.bolts=Array.from({length:config.pool},()=>({age:Infinity,points:Array.from({length:config.segments+1},()=>new THREE.Vector3())}));this.next=0;
  const fm=()=>new THREE.MeshBasicMaterial({color:0xcfefff,transparent:true,opacity:0,depthWrite:false,blending:THREE.AdditiveBlending,toneMapped:false});
  this.flashes=Array.from({length:config.flashes},()=>({mesh:new THREE.Mesh(new THREE.SphereGeometry(1,12,8),fm()),age:Infinity,size:1}));for(const f of this.flashes){f.mesh.visible=false;this.root.add(f.mesh);}this.nextFlash=0;
  const sg=new THREE.BufferGeometry(),sn=config.sparks;sg.setAttribute('position',new THREE.BufferAttribute(new Float32Array(sn*3),3));sg.setAttribute('color',new THREE.BufferAttribute(new Float32Array(sn*3),3));
  this.sparkPoints=new THREE.Points(sg,new THREE.PointsMaterial({size:.16,vertexColors:true,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,toneMapped:false,sizeAttenuation:true}));this.sparkPoints.frustumCulled=false;this.root.add(this.sparkPoints);
  this.sparks=Array.from({length:sn},()=>({age:Infinity,p:new THREE.Vector3(),v:new THREE.Vector3()}));this.nextSpark=0;
 }
 // A small burst of sparks thrown off the impact point, biased along `normal` (the way the bolt came from).
 burst(at,dir,count){const c=this.config;for(let i=0;i<count;i++){const k=this.sparks[this.nextSpark];this.nextSpark=(this.nextSpark+1)%this.sparks.length;k.age=0;k.p.copy(at);k.v.set(Math.random()-.5,Math.random()*.9+.1,Math.random()-.5).normalize().multiplyScalar(3+Math.random()*7).addScaledVector(dir,-2-Math.random()*3);}}
 flash(at,size,color='#cfefff'){const f=this.flashes[this.nextFlash];this.nextFlash=(this.nextFlash+1)%this.flashes.length;f.age=0;f.size=size;f.mesh.position.copy(at);f.mesh.material.color.set(color);f.mesh.visible=true;}
 // One bolt from `from` to `end`. `hit` makes the impact flash bigger. `calm` is the Sidearm stream: thinner, straighter, no side arcs
 // and smaller flashes, so about 12 of them a second stay readable.
 fire(from,end,hit=false,calm=false){
  const c=this.config,len=this.layBolt(from,end,1,calm);if(len<1e-4)return;
  const main=this.bolts[(this.next+this.bolts.length-1)%this.bolts.length];
  for(let k=0;!calm&&k<c.branches&&Math.random()<.75;k++){const i=1+Math.floor(Math.random()*(c.segments-2)),o=main.points[i],bl=Math.min(6,1.2+len*.06)*(.6+Math.random()*.8);
   const side=new THREE.Vector3(Math.random()-.5,Math.random()-.5,Math.random()-.5).normalize();E.copy(o).addScaledVector(side,bl*.7).addScaledVector(main.dir,bl*.7);this.layBolt(o,E,.45);}
  if(calm){this.flash(from,.22,'#9fdcff');this.flash(end,hit?.8:.35,hit?'#ffffff':'#8fd0ff');if(hit){this.flash(end,1.4,'#5fb8ff');this.burst(end,main.dir,4);}return;}
  this.flash(from,.4,'#9fdcff');this.flash(end,hit?1.4:.6,hit?'#ffffff':'#8fd0ff');if(hit){this.flash(end,2.6,'#5fb8ff');this.burst(end,main.dir,10);}
 }
 layBolt(from,end,gain,calm=false){
  const c=this.config,bolt=this.bolts[this.next];this.next=(this.next+1)%this.bolts.length;bolt.age=0;bolt.gain=gain;bolt.thin=calm?.55:1;
  A.copy(from);B.copy(end);D.copy(B).sub(A);const len=D.length();if(len<1e-4)return 0;D.divideScalar(len);bolt.dir=bolt.dir||new THREE.Vector3();bolt.dir.copy(D);
  P.set(Math.abs(D.y)>.9?1:0,Math.abs(D.y)>.9?0:1,0).cross(D).normalize();const P2=new THREE.Vector3().crossVectors(D,P);
  const n=c.segments;for(let i=0;i<=n;i++){const f=i/n,edge=Math.sin(f*Math.PI),j=i&&i<n?c.jitter*(calm?.3:1)*edge*Math.min(1.4,.5+len/40):0,a=(Math.random()-.5)*2*j,b=(Math.random()-.5)*2*j;bolt.points[i].copy(A).addScaledVector(D,len*f).addScaledVector(P,a).addScaledVector(P2,b);}
  return len;
 }
 update(dt){
  const c=this.config,n=c.segments;let dirty=false;
  for(let k=0;k<this.bolts.length;k++){
   const bolt=this.bolts[k];if(bolt.age===Infinity)continue;bolt.age+=dt;const u=bolt.age/c.life,fade=Math.max(0,1-u)*(bolt.gain||1);dirty=true;
   for(let i=0;i<n;i++){
    const idx=k*n+i;if(u>=1){this.core.setMatrixAt(idx,ZERO);this.glow.setMatrixAt(idx,ZERO);continue;}
    A.copy(bolt.points[i]);B.copy(bolt.points[i+1]);D.copy(B).sub(A);const len=D.length();P.copy(A).add(B).multiplyScalar(.5);Q.setFromUnitVectors(UP,D.divideScalar(len||1));
    const thin=bolt.thin||1;S.set(c.core*thin*fade+.01,len,c.core*thin*fade+.01);M.compose(P,Q,S);this.core.setMatrixAt(idx,M);S.set(c.glow*thin*(.5+.5*fade),len,c.glow*thin*(.5+.5*fade));M.compose(P,Q,S);this.glow.setMatrixAt(idx,M);
    this.core.setColorAt(idx,C.setRGB(fade,fade,fade));this.glow.setColorAt(idx,C.setRGB(.14*fade,.5*fade,1*fade));
   }
   if(u>=1)bolt.age=Infinity;
  }
  if(dirty){for(const m of [this.core,this.glow]){m.instanceMatrix.needsUpdate=true;if(m.instanceColor)m.instanceColor.needsUpdate=true;}}
  this.updateSparks(dt);
  for(const f of this.flashes){if(f.age===Infinity)continue;f.age+=dt;const u=f.age/c.flashLife;if(u>=1){f.age=Infinity;f.mesh.visible=false;continue;}f.mesh.scale.setScalar(f.size*(.4+.9*u));f.mesh.material.opacity=.9*(1-u)*(1-u);}
 }
 updateSparks(dt){const c=this.config,pos=this.sparkPoints.geometry.attributes.position,col=this.sparkPoints.geometry.attributes.color;let live=false;
  for(let i=0;i<this.sparks.length;i++){const k=this.sparks[i];if(k.age===Infinity){if(pos.getY(i)!==-9999){pos.setXYZ(i,0,-9999,0);live=true;}continue;}k.age+=dt;const u=k.age/c.sparkLife;live=true;if(u>=1){k.age=Infinity;pos.setXYZ(i,0,-9999,0);continue;}k.v.y-=c.sparkGravity*dt;k.p.addScaledVector(k.v,dt);pos.setXYZ(i,k.p.x,k.p.y,k.p.z);const f=(1-u)*(1-u);col.setXYZ(i,.55*f+.4*(1-u),.8*f+.2*(1-u),f);}
  if(live){pos.needsUpdate=true;col.needsUpdate=true;}}
 clear(){for(const k of this.sparks)k.age=Infinity;for(const b of this.bolts)b.age=Infinity;for(const f of this.flashes){f.age=Infinity;f.mesh.visible=false;}for(const m of [this.core,this.glow]){for(let i=0;i<m.count;i++)m.setMatrixAt(i,ZERO);m.instanceMatrix.needsUpdate=true;}}
}
