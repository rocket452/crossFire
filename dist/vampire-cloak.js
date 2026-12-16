// Cheap cloth for the Vampire Flyer's cloak: a small world-space Verlet grid (default 7 x 8 = 56 particles) pinned along the
// shoulders, drawn as ONE indexed mesh. It looks physical (it trails when he moves, swings and settles, drapes over his back and
// stays out of his body and the floor) but costs a few hundred distance constraints a frame and a single draw call.
// It only simulates while it is visible, and every number is in VAMPIRE.cloak (vampire-flyer.js).
import * as T from './vendor/three.module.js';

const tmpA=new T.Vector3(),tmpB=new T.Vector3(),tmpC=new T.Vector3(),forward=new T.Vector3(),quat=new T.Quaternion();

export class VampireCloak {
 constructor(scene,character,options){
  this.scene=scene;this.character=character;this.o={...options};
  const {cols,rows}=this.o,n=cols*rows;
  this.n=n;this.pos=new Float32Array(n*3);this.prev=new Float32Array(n*3);this.rest=[];this.pinned=cols;
  this.geometry=new T.BufferGeometry();
  this.positions=new Float32Array(n*3);this.normals=new Float32Array(n*3);
  const colors=new Float32Array(n*3),uv=new Float32Array(n*2),hem=new T.Color(this.o.hemColor),top=new T.Color(this.o.color);
  for(let r=0;r<rows;r++)for(let c=0;c<cols;c++){
   const i=r*cols+c,t=r/(rows-1),k=Math.pow(t,this.o.hemSharpness),col=top.clone().lerp(hem,k);// dark cloth fading to a glowing red hem
   colors.set([col.r,col.g,col.b],i*3);uv.set([c/(cols-1),t],i*2);
  }
  const index=[];for(let r=0;r<rows-1;r++)for(let c=0;c<cols-1;c++){const a=r*cols+c,b=a+1,d=a+cols,e=d+1;index.push(a,d,b,b,d,e);}
  this.geometry.setAttribute('position',new T.BufferAttribute(this.positions,3).setUsage(T.DynamicDrawUsage));
  this.geometry.setAttribute('normal',new T.BufferAttribute(this.normals,3).setUsage(T.DynamicDrawUsage));
  this.geometry.setAttribute('color',new T.BufferAttribute(colors,3));this.geometry.setAttribute('uv',new T.BufferAttribute(uv,2));
  this.geometry.setIndex(index);
  this.mesh=new T.Mesh(this.geometry,new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.85,metalness:0,emissive:0x330008,emissiveIntensity:.35}));
  this.mesh.frustumCulled=false;this.mesh.castShadow=false;this.mesh.visible=false;this.mesh.name='Vampire cloak';scene.add(this.mesh);
  this.visible=false;this.acc=0;this.stats={steps:0,ms:0};
  this.layout();
 }
 // Anchor row: along the shoulders, a little behind the body (he faces +Z of the character root).
 anchors(out){
  const ch=this.character,L=ch.nodes.B_L_UpperArm.getWorldPosition(tmpA),R=ch.nodes.B_R_UpperArm.getWorldPosition(tmpB);
  const neck=ch.nodes.B_Neck?ch.nodes.B_Neck.getWorldPosition(tmpC):null;
  ch.root.getWorldQuaternion(quat);forward.set(0,0,1).applyQuaternion(quat);forward.y=0;if(forward.lengthSq()<1e-6)forward.set(0,0,1);forward.normalize();
  const {cols}=this.o,span=L.distanceTo(R)*this.o.shoulderScale;
  const mid=tmpC.copy(L).add(R).multiplyScalar(.5);if(neck)mid.y=Math.max(mid.y,neck.y-.1);
  mid.addScaledVector(forward,-this.o.backOffset);
  const side=tmpB.copy(R).sub(L);side.y=0;if(side.lengthSq()<1e-6)side.set(1,0,0);side.normalize();
  for(let c=0;c<cols;c++){const u=(c/(cols-1)-.5)*span;out.push(mid.x+side.x*u,mid.y,mid.z+side.z*u);}
  return span;
 }
 // Lay the grid out hanging straight down from the anchors, and derive the rest lengths from that layout.
 layout(){
  const {cols,rows}=this.o,a=[];this.anchors(a);const mid=((cols-1)/2)|0;
  for(let r=0;r<rows;r++){const t=r/(rows-1),flare=T.MathUtils.lerp(1,this.o.flare,t);
   for(let c=0;c<cols;c++){const i=(r*cols+c)*3;
    this.pos[i]=a[c*3]+(a[c*3]-a[mid*3])*(flare-1)-forward.x*this.o.drape*t;
    this.pos[i+1]=a[c*3+1]-this.o.length*t;
    this.pos[i+2]=a[c*3+2]+(a[c*3+2]-a[mid*3+2])*(flare-1)-forward.z*this.o.drape*t;}}
  this.prev.set(this.pos);
  this.lastRoot=this.character.root.getWorldPosition(new T.Vector3());
  this.links=[];
  const link=(i,j,k)=>{const dx=this.pos[i*3]-this.pos[j*3],dy=this.pos[i*3+1]-this.pos[j*3+1],dz=this.pos[i*3+2]-this.pos[j*3+2];this.links.push([i,j,Math.hypot(dx,dy,dz),k]);};
  for(let r=0;r<rows;r++)for(let c=0;c<cols;c++){const i=r*cols+c;
   if(c<cols-1)link(i,i+1,1);if(r<rows-1)link(i,i+cols,1);
   if(r<rows-1&&c<cols-1){link(i,i+cols+1,this.o.shear);link(i+1,i+cols,this.o.shear);}}
  this.upload();
 }
 upload(){
  this.positions.set(this.pos);const g=this.geometry;g.attributes.position.needsUpdate=true;g.computeVertexNormals();
 }
 setVisible(v){
  if(v&&!this.visible){this.layout();}// reappear hanging straight, no pop from stale state
  this.visible=v;this.mesh.visible=v;
 }
 // groundY: world height of the surface under him; moving: m/s of the root (adds a little wind drag so a run streams the cloak back).
 update(dt,groundY=0){
  if(!this.visible)return;
  const t0=performance.now(),o=this.o;
  this.acc=Math.min(this.acc+dt,o.maxSteps/o.rate);
  const h=1/o.rate;
  while(this.acc>=h){this.acc-=h;this.step(h,groundY);this.stats.steps++;}
  this.upload();this.stats.ms=performance.now()-t0;
 }
 step(h,groundY){
  const o=this.o,{cols,rows}=o,pos=this.pos,prev=this.prev,anchors=[];
  this.anchors(anchors);
  const root=this.character.root.getWorldPosition(tmpA),fx=forward.x,fz=forward.z;
  const cx=root.x,cz=root.z,y0=root.y+o.bodyBottom,y1=root.y+o.bodyTop;
  // Carry the grid through large dash/pounce displacements, leaving a
  // bounded amount of motion for the cloth to absorb. Move both Verlet
  // samples equally so a sudden landing cannot catapult the hem.
  const delta=tmpB.copy(root).sub(this.lastRoot);
  this.lastRoot.copy(root);
  const motion=delta.length();
  if(motion>h*8){
   delta.multiplyScalar(1-h*8/motion);
   for(let k=cols*3;k<pos.length;k+=3){
    pos[k]+=delta.x;prev[k]+=delta.x;
    pos[k+1]+=delta.y;prev[k+1]+=delta.y;
    pos[k+2]+=delta.z;prev[k+2]+=delta.z;
   }
  }
  const damp=Math.pow(o.damping,h*60),g=o.gravity*h*h;
  // integrate the free rows
  for(let i=cols;i<this.n;i++){
   const k=i*3;
   const vx=(pos[k]-prev[k])*damp,vy=(pos[k+1]-prev[k+1])*damp,vz=(pos[k+2]-prev[k+2])*damp;
   prev[k]=pos[k];prev[k+1]=pos[k+1];prev[k+2]=pos[k+2];
   pos[k]+=vx;pos[k+1]+=vy-g;pos[k+2]+=vz;
   // a gentle flutter so it never looks frozen
   const w=Math.sin(performance.now()*.0031+i*1.7)*o.flutter*h*h;pos[k]+=w*fz;pos[k+2]-=w*fx;
  }
  for(let c=0;c<cols;c++){const k=c*3;prev[k]=pos[k];prev[k+1]=pos[k+1];prev[k+2]=pos[k+2];pos[k]=anchors[k];pos[k+1]=anchors[k+1];pos[k+2]=anchors[k+2];}
  for(let it=0;it<o.iterations;it++){
   for(const [a,b,len,stiff] of this.links){
    const ia=a*3,ib=b*3,dx=pos[ib]-pos[ia],dy=pos[ib+1]-pos[ia+1],dz=pos[ib+2]-pos[ia+2],d=Math.hypot(dx,dy,dz)||1e-6,diff=(d-len)/d*.5*stiff;
    const wa=a<cols?0:1,wb=b<cols?0:1,s=wa+wb;if(!s)continue;
    const fa=wa/s*2*diff,fb=wb/s*2*diff;
    pos[ia]+=dx*fa;pos[ia+1]+=dy*fa;pos[ia+2]+=dz*fa;pos[ib]-=dx*fb;pos[ib+1]-=dy*fb;pos[ib+2]-=dz*fb;
   }
   // collisions: out of his body (a vertical capsule around the root axis), behind his back, above the floor
   for(let i=cols;i<this.n;i++){
    const k=i*3;
    const dx=pos[k]-cx,dz=pos[k+2]-cz,y=pos[k+1];
    if(y>y0&&y<y1){const d=Math.hypot(dx,dz)||1e-6;if(d<o.bodyRadius){const s=o.bodyRadius/d;pos[k]=cx+dx*s;pos[k+2]=cz+dz*s;}}
    const front=(pos[k]-cx)*fx+(pos[k+2]-cz)*fz;
    if(front>-.05&&y>y0){const push=front+.05;pos[k]-=fx*push;pos[k+2]-=fz*push;}// never swing round to the front
    if(pos[k+1]<groundY+.03)pos[k+1]=groundY+.03;
   }
  }
 }
 dispose(){this.scene.remove(this.mesh);this.geometry.dispose();this.mesh.material.dispose();}
}
