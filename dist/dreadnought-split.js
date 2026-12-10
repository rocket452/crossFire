import * as THREE from './vendor/three.module.js';
// The Dreadnought breaking its back. When it hits the ground the hull is cut at a plane just ahead of amidships into two copies of the
// same model (each keeps the triangles on its side of the cut, so the break is a ragged open hull). Each half is then a real rigid body:
// gravity, a velocity and spin from the break, and contact impulses with the ground/roofs at the corners of its box (restitution and
// friction), so the bow digs in and the stern tumbles and drags. Two bodies, ~12 contact points: a few microseconds a frame.
const UP=new THREE.Vector3(0,1,0),GRAVITY=15;
const tmp={a:new THREE.Vector3(),b:new THREE.Vector3(),c:new THREE.Vector3(),q:new THREE.Quaternion(),q2:new THREE.Quaternion()};
export class HullSplit{
 // groundAt(x,z): surface height. random(): 0..1. smoke(point,size,life,rise) and blast(point,radius) are the effects hooks.
 constructor(scene,{groundAt=()=>0,random=Math.random,smoke=null,blast=null}={}){
  Object.assign(this,{scene,groundAt,random,smoke,blast});this.halves=[];this.active=false;this.sink=0;
 }
 // Clones the hull for one half. Meshes share the original materials and vertex buffers (no new shader programs, which is what
 // made the first version hitch); a mesh the cut passes through gets its own index list holding just the triangles on this side, so the
 // break is ragged along triangle edges. Meshes with shader materials (the VLS cell grids) are hidden.
 cloneHull(hull){
  const stash=[];hull.traverse(o=>{if(o.userData&&o.userData.live){stash.push([o,o.userData.live]);o.userData.live=null;}});
  const copy=hull.clone(true);for(const [o,m] of stash)o.userData.live=m;
  copy.position.set(0,0,0);copy.quaternion.identity();copy.scale.setScalar(1);copy.updateMatrixWorld(true);return copy;
 }
 // Keep only the part of each mesh on this side of the cut (z = P.cut in hull units).
 cut(copy,P){
  const c=new THREE.Vector3(),a=new THREE.Vector3(),keep=z=>P.sign>0?z>=P.cut:z<P.cut;
  copy.traverse(o=>{
   if(!o.isMesh||!o.geometry)return;o.frustumCulled=false;
   if(o.material.isShaderMaterial){o.visible=false;return;}
   const g=o.geometry;g.boundingSphere||g.computeBoundingSphere();const bs=g.boundingSphere,sc=o.matrixWorld.getMaxScaleOnAxis(),r=bs.radius*sc;c.copy(bs.center).applyMatrix4(o.matrixWorld);
   if(c.z+r<P.cut||c.z-r>=P.cut){if(!keep(c.z))o.visible=false;return;} // wholly on one side
   if(r<4){if(!keep(c.z))o.visible=false;return;} // a small part the cut passes through goes with its centre
   const pos=g.attributes.position,index=g.index,n=index?index.count:pos.count,out=[];
   for(let t=0;t<n;t+=3){let z=0;for(let k=0;k<3;k++){const v=index?index.getX(t+k):t+k;a.fromBufferAttribute(pos,v).applyMatrix4(o.matrixWorld);z+=a.z;}if(keep(z/3))for(let k=0;k<3;k++)out.push(index?index.getX(t+k):t+k);}
   if(!out.length){o.visible=false;return;}
   const piece=new THREE.BufferGeometry();for(const k in g.attributes)piece.setAttribute(k,g.attributes[k]);piece.setIndex(out);piece.boundingSphere=g.boundingSphere;o.geometry=piece;
  });
 }
 // `hull` is the model's scaled hull group, `split` the break position along it (hull units), `v` the ship's velocity,
 // `keel` the hull's lowest body surface (hull units; the lowest hanging gun is ignored when resting on the ground).
 start(hull,split,v,{fwd,heavy=1,keel=null}={}){
  if(this.active)return;hull.updateWorldMatrix(true,true);
  const S=hull.scale.x,wp=hull.getWorldPosition(new THREE.Vector3()),wq=hull.getWorldQuaternion(new THREE.Quaternion());
  const probe=hull.clone(true);probe.position.set(0,0,0);probe.quaternion.identity();probe.scale.setScalar(1);const holder=new THREE.Group();holder.add(probe);holder.updateMatrixWorld(true);
  const box=new THREE.Box3().setFromObject(probe);
  // The contact floor is the hull's own keel, not the lowest hanging gun: the four ventral turret mounts (and the cannon) reach ~2 hull units
  // below it, and resting the wreck on them held it ~7 m above the street. The mounts simply sink into the ground.
  if(keel!==null)box.min.y=Math.max(box.min.y,keel);
  const size=box.getSize(new THREE.Vector3());
  const right=new THREE.Vector3(1,0,0).applyQuaternion(wq),f=(fwd||new THREE.Vector3(0,0,1).applyQuaternion(wq)).clone().setY(0).normalize();
  const pitchAxis=new THREE.Vector3().crossVectors(UP,f).normalize();
  const parts=[
   {sign:1,z0:split,z1:box.max.z,spin:.06,push:-1.5,drop:0,twist:.08},
   {sign:-1,z0:box.min.z,z1:split,spin:.3,push:3.8,drop:.5,twist:-.12}];
  this.halves=parts.map(P=>{
   const g=new THREE.Group(),copy=this.cloneHull(hull);P.cut=split;this.cut(copy,P);g.add(copy);g.scale.setScalar(S);this.scene.add(g);
   const lo=new THREE.Vector3(box.min.x,box.min.y,P.z0),hi=new THREE.Vector3(box.max.x,box.max.y,P.z1),com=lo.clone().add(hi).multiplyScalar(.5);
   const dim=hi.clone().sub(lo).multiplyScalar(S),corners=[];
   for(const x of [lo.x,hi.x])for(const y of [lo.y,hi.y])for(const z of [lo.z,hi.z])corners.push(new THREE.Vector3(x,y,z).sub(com).multiplyScalar(S));
   for(const z of [lo.z,hi.z])corners.push(new THREE.Vector3(0,lo.y,z).sub(com).multiplyScalar(S));
   const inv=new THREE.Vector3(12/(dim.y*dim.y+dim.z*dim.z),12/(dim.x*dim.x+dim.z*dim.z),12/(dim.x*dim.x+dim.y*dim.y)); // 1/I for unit mass
   const q=wq.clone(),pos=com.clone().multiplyScalar(S).applyQuaternion(q).add(wp);
   const vel=v.clone().addScaledVector(f,P.push).addScaledVector(UP,P.drop);
   const w=pitchAxis.clone().multiplyScalar(P.spin/heavy).addScaledVector(UP,P.twist).addScaledVector(right,(this.random()-.5)*.1);
   return {...P,g,com,corners,inv,q,pos,vel,w,S,rest:false,smokeClock:this.random()*.1,dim,fire:0};
  });
  hull.visible=false;this.hull=hull;this.active=true;this.sink=0;
  const mid=this.halves[0].pos.clone().add(this.halves[1].pos).multiplyScalar(.5);this.blast?.(mid,16);for(let i=0;i<3;i++)this.blast?.(mid.clone().add(new THREE.Vector3((this.random()-.5)*10,(this.random()-.3)*5,(this.random()-.5)*10)),5+this.random()*4);
  this.sync();
 }
 // Applies I^-1 in the half's own frame to a world vector.
 invI(h,v,out){return out.copy(v).applyQuaternion(tmp.q.copy(h.q).invert()).multiply(h.inv).applyQuaternion(h.q);}
 clearance(h=null){
  let low=Infinity;for(const half of h?[h]:this.halves)for(const c of half.corners){const p=tmp.a.copy(c).applyQuaternion(half.q).add(half.pos);low=Math.min(low,p.y-this.groundAt(p.x,p.z));}
  return low-this.sink;
 }
 step(h,dt){
  h.vel.y-=GRAVITY*dt;h.pos.addScaledVector(h.vel,dt);
  tmp.q2.setFromAxisAngle(tmp.b.copy(h.w).normalize(),h.w.length()*dt);if(h.w.lengthSq()>1e-10)h.q.premultiply(tmp.q2).normalize();
  let touching=0;
  for(const c of h.corners){
   const r=tmp.a.copy(c).applyQuaternion(h.q),p=tmp.b.copy(r).add(h.pos),pen=this.groundAt(p.x,p.z)-p.y;if(pen<=0)continue;touching++;
   h.pos.y+=pen*.5;
   const vp=new THREE.Vector3().crossVectors(h.w,r).add(h.vel),vn=vp.y;if(vn>=0)continue;
   const ra=new THREE.Vector3().crossVectors(r,UP),k=1+new THREE.Vector3().crossVectors(this.invI(h,ra,new THREE.Vector3()),r).y;
   const e=vn<-4?.04:0,j=-(1+e)*vn/k;
   h.vel.y+=j;h.w.add(this.invI(h,new THREE.Vector3().crossVectors(r,new THREE.Vector3(0,j,0)),new THREE.Vector3()));
   const vt=new THREE.Vector3(vp.x,0,vp.z),sp=vt.length();
   if(sp>1e-3){const t=vt.divideScalar(sp),rt=new THREE.Vector3().crossVectors(r,t),kt=1+new THREE.Vector3().crossVectors(this.invI(h,rt,new THREE.Vector3()),r).dot(t),jt=Math.min(.15*j,sp/kt);
    h.vel.addScaledVector(t,-jt);h.w.sub(this.invI(h,new THREE.Vector3().crossVectors(r,t.multiplyScalar(jt)),new THREE.Vector3()));}
  }
  h.vel.multiplyScalar(Math.exp(-dt*.05));h.w.multiplyScalar(Math.exp(-dt*(touching?.9:.05)));
  if(touching){const d=Math.exp(-dt*.22);h.vel.x*=d;h.vel.z*=d;}
  return touching;
 }
 update(dt){
  if(!this.active)return;
  for(const h of this.halves){
   if(!h.rest){const n=Math.max(1,Math.ceil(dt/.0167)),sub=dt/n;let touch=0;for(let i=0;i<n;i++)touch+=this.step(h,sub);
    if(touch&&h.vel.length()<.25&&h.w.length()<.05)h.rest=true;}
   h.smokeClock-=dt;
   if(this.smoke&&h.g.visible&&h.smokeClock<=0){h.smokeClock=.3;for(let i=0;i<1;i++){const c=h.corners[Math.floor(this.random()*h.corners.length)];const p=tmp.a.copy(c).multiplyScalar(this.random()).applyQuaternion(h.q).add(h.pos);this.smoke(p.clone(),8+this.random()*8,4+this.random()*2.5,5+this.random()*4);}}
   if(this.blast&&h.g.visible&&this.random()<dt*(h.rest?.2:.7)){const c=h.corners[Math.floor(this.random()*h.corners.length)];this.blast(tmp.a.copy(c).multiplyScalar(this.random()).applyQuaternion(h.q).add(h.pos).clone(),3+this.random()*3);}
  }
  this.sync();
 }
 sync(){
  for(const h of this.halves){
   h.g.quaternion.copy(h.q);h.g.position.copy(h.com).multiplyScalar(h.S).applyQuaternion(h.q).negate().add(h.pos);h.g.position.y-=this.sink;h.g.updateMatrixWorld(true);
  }
 }
 centre(out=new THREE.Vector3()){return out.copy(this.halves[0].pos).add(this.halves[1].pos).multiplyScalar(.5);}
 // Random points on both halves (for hot plates).
 points(n=18){const out=[];for(let i=0;i<n;i++){const h=this.halves[i%2],c=h.corners[Math.floor(this.random()*h.corners.length)];out.push(c.clone().multiplyScalar(this.random()).applyQuaternion(h.q).add(h.pos));}return out;}
 hide(){for(const h of this.halves)h.g.visible=false;}
 // Removes the halves and puts the whole hull back (a respawned ship).
 clear(){
  for(const h of this.halves){this.scene.remove(h.g);}
  this.halves=[];
  if(this.hull)this.hull.visible=true;this.hull=null;this.active=false;this.sink=0;
 }
}
