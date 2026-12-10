import * as THREE from './vendor/three.module.js';
// Volt's rapid-fire lightning bolts: each shot is a brief jagged white-blue bolt from the hand to where it struck, with a muzzle
// flash and an impact flash. Instanced and pooled so a held trigger (about 9 shots a second) stays cheap and readable.
export const BOLT_FX=Object.freeze({pool:12,segments:8,life:.1,core:.035,glow:.11,jitter:.34,flashes:16,flashLife:.16});
const UP=new THREE.Vector3(0,1,0),A=new THREE.Vector3(),B=new THREE.Vector3(),D=new THREE.Vector3(),P=new THREE.Vector3(),Q=new THREE.Quaternion(),S=new THREE.Vector3(),M=new THREE.Matrix4(),C=new THREE.Color(),ZERO=new THREE.Matrix4().makeScale(0,0,0);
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
 }
 flash(at,size,color='#cfefff'){const f=this.flashes[this.nextFlash];this.nextFlash=(this.nextFlash+1)%this.flashes.length;f.age=0;f.size=size;f.mesh.position.copy(at);f.mesh.material.color.set(color);f.mesh.visible=true;}
 // One bolt from `from` to `end`. `hit` makes the impact flash bigger.
 fire(from,end,hit=false){
  const c=this.config,bolt=this.bolts[this.next];this.next=(this.next+1)%this.bolts.length;bolt.age=0;bolt.slot=this.bolts.indexOf(bolt);
  A.copy(from);B.copy(end);D.copy(B).sub(A);const len=D.length();if(len<1e-4)return;D.divideScalar(len);
  P.set(Math.abs(D.y)>.9?1:0,Math.abs(D.y)>.9?0:1,0).cross(D).normalize();const P2=new THREE.Vector3().crossVectors(D,P);
  const n=c.segments;for(let i=0;i<=n;i++){const f=i/n,edge=Math.sin(f*Math.PI),j=i&&i<n?c.jitter*edge*Math.min(1.4,.5+len/40):0,a=(Math.random()-.5)*2*j,b=(Math.random()-.5)*2*j;bolt.points[i].copy(A).addScaledVector(D,len*f).addScaledVector(P,a).addScaledVector(P2,b);}
  this.flash(from,.35,'#9fdcff');this.flash(end,hit?1.15:.55,hit?'#ffffff':'#8fd0ff');
 }
 update(dt){
  const c=this.config,n=c.segments;let dirty=false;
  for(let k=0;k<this.bolts.length;k++){
   const bolt=this.bolts[k];if(bolt.age===Infinity)continue;bolt.age+=dt;const u=bolt.age/c.life,fade=Math.max(0,1-u);dirty=true;
   for(let i=0;i<n;i++){
    const idx=k*n+i;if(u>=1){this.core.setMatrixAt(idx,ZERO);this.glow.setMatrixAt(idx,ZERO);continue;}
    A.copy(bolt.points[i]);B.copy(bolt.points[i+1]);D.copy(B).sub(A);const len=D.length();P.copy(A).add(B).multiplyScalar(.5);Q.setFromUnitVectors(UP,D.divideScalar(len||1));
    S.set(c.core*fade+.01,len,c.core*fade+.01);M.compose(P,Q,S);this.core.setMatrixAt(idx,M);S.set(c.glow*(.5+.5*fade),len,c.glow*(.5+.5*fade));M.compose(P,Q,S);this.glow.setMatrixAt(idx,M);
    this.core.setColorAt(idx,C.setRGB(fade,fade,fade));this.glow.setColorAt(idx,C.setRGB(.14*fade,.5*fade,1*fade));
   }
   if(u>=1)bolt.age=Infinity;
  }
  if(dirty){for(const m of [this.core,this.glow]){m.instanceMatrix.needsUpdate=true;if(m.instanceColor)m.instanceColor.needsUpdate=true;}}
  for(const f of this.flashes){if(f.age===Infinity)continue;f.age+=dt;const u=f.age/c.flashLife;if(u>=1){f.age=Infinity;f.mesh.visible=false;continue;}f.mesh.scale.setScalar(f.size*(.4+.9*u));f.mesh.material.opacity=.9*(1-u)*(1-u);}
 }
 clear(){for(const b of this.bolts)b.age=Infinity;for(const f of this.flashes){f.age=Infinity;f.mesh.visible=false;}for(const m of [this.core,this.glow]){for(let i=0;i<m.count;i++)m.setMatrixAt(i,ZERO);m.instanceMatrix.needsUpdate=true;}}
}
