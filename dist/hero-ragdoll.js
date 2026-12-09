import * as THREE from './vendor/three.module.js';
// Ragdoll knockdown for heroes on the Explosive humanoid rig (Volt, Kage, Luxmancer). A powerful hit (the Astra
// Ronin's sword) takes control away: the hero is flung as a verlet ragdoll (point masses at the main joints held by
// distance constraints, a rigid torso, falling and sliding on the ground and roofs, bouncing off building walls),
// lies still for a moment, then blends into the rig's GetUp clip and gets back up. The skinned mesh is posed from
// the simulated joints, so the real weighted body tumbles.
// HeroRagdoll.world = {ground:(x,z)=>height, trace:(from,to)=>hit|null (building sections), bounds:()=>{minX,maxX,
// minZ,maxZ}|null (the playfield edge, which the body bounces off like a wall)} is set by the game.
export const HERO_RAGDOLL=Object.freeze({gravity:30,substep:1/120,iterations:8,drag:.25,friction:.5,wallBounce:.3,radius:.11,
 spin:6.5,settleSpeed:1.4,minTumble:.65,maxTumble:3,maxAirborne:8,rest:.3,
 // GetUp clip (it opens lying on the back, head toward -z): start time, playback rate, blend in from the ragdoll pose
 // (longer when he landed face down and has to roll over) and the clip time at which control returns.
 getUp:{from:.3,rate:2.4,blend:.3,roll:.55,until:3.3},grace:.8,
 // After a knockdown the hero cannot be knocked down again for `immunity` seconds, counted from the hit (it covers
 // the tumble and get-up and the time after); hits still do their damage.
 immunity:10});
const V=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z);
const TORSO=['B_Pelvis','B_L_Thigh','B_R_Thigh','B_Spine2','B_L_UpperArm','B_R_UpperArm','B_Neck'];
const POINTS=[...TORSO,'B_Head','headTop','B_L_Forearm','B_L_Hand','B_R_Forearm','B_R_Hand','B_L_Calf','B_L_Foot','B_L_Toe0','B_R_Calf','B_R_Foot','B_R_Toe0'];
// Bones aimed at a child point, in hierarchy order (parents first).
const AIM=[['B_Head','headTop'],['B_L_UpperArm','B_L_Forearm'],['B_L_Forearm','B_L_Hand'],['B_R_UpperArm','B_R_Forearm'],['B_R_Forearm','B_R_Hand'],
 ['B_L_Thigh','B_L_Calf'],['B_L_Calf','B_L_Foot'],['B_L_Foot','B_L_Toe0'],['B_R_Thigh','B_R_Calf'],['B_R_Calf','B_R_Foot'],['B_R_Foot','B_R_Toe0']];
const LINKS=[['B_Neck','B_Head'],['B_Spine2','B_Head'],['B_Head','headTop'],['B_Neck','headTop'],
 ['B_L_UpperArm','B_L_Forearm'],['B_L_Forearm','B_L_Hand'],['B_R_UpperArm','B_R_Forearm'],['B_R_Forearm','B_R_Hand'],
 ['B_L_Thigh','B_L_Calf'],['B_L_Calf','B_L_Foot'],['B_L_Foot','B_L_Toe0'],['B_L_Calf','B_L_Toe0'],['B_R_Thigh','B_R_Calf'],['B_R_Calf','B_R_Foot'],['B_R_Foot','B_R_Toe0'],['B_R_Calf','B_R_Toe0']];
// Elbows and knees may bend but not fold flat: shoulder–hand and hip–foot keep a minimum span.
const SPANS=[['B_L_UpperArm','B_L_Hand',.45],['B_R_UpperArm','B_R_Hand',.45],['B_L_Thigh','B_L_Foot',.55],['B_R_Thigh','B_R_Foot',.55],['B_Pelvis','B_L_Hand',.3],['B_Pelvis','B_R_Hand',.3]];
const MASS={B_Pelvis:4,B_Spine2:4,B_Neck:2,B_L_Thigh:3,B_R_Thigh:3,B_L_UpperArm:2,B_R_UpperArm:2,B_Head:1.5,headTop:.6};
const frameOf=(p,q)=>{const up=p.B_Neck.clone().sub(p.B_Pelvis).normalize(),side=p.B_R_UpperArm.clone().sub(p.B_L_UpperArm).add(p.B_R_Thigh.clone().sub(p.B_L_Thigh)),
 x=side.addScaledVector(up,-side.dot(up)).normalize(),z=V().crossVectors(x,up);return q.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x,up,z));};

export class HeroRagdoll{
 static world={ground:()=>0,trace:()=>null};
 constructor(character,root){this.character=character;this.root=root;this.points=new Map();this.phase=null;this.grace=0;this.immunity=0;this.stats={knockdowns:0};}
 get active(){return this.phase!==null;}
 // True while a new knockdown would be refused: down, just up (grace), or within the immunity after the last one.
 get immune(){return this.active||this.grace>0||this.immunity>0;}
 // velocity: world launch velocity (m/s) of the body; the upper body also spins away from the hit.
 start(velocity,{spin=HERO_RAGDOLL.spin}={}){
  const ch=this.character;if(!ch||this.immune)return false;this.stayDown=false;
  const n=ch.nodes;if(POINTS.some(id=>id!=='headTop'&&!n[id]))return false;
  this.root.updateWorldMatrix(true,true);this.snapshot={};const p={};
  for(const id of POINTS){if(id==='headTop')continue;p[id]=n[id].getWorldPosition(V());}
  const up=p.B_Neck.clone().sub(p.B_Pelvis).normalize();p.headTop=p.B_Head.clone().addScaledVector(up,p.B_Head.distanceTo(p.B_Neck)*1.6);
  for(const [bone,child] of AIM)this.snapshot[bone]={q:n[bone].getWorldQuaternion(new THREE.Quaternion()),d:p[child].clone().sub(p[bone]).normalize()};
  this.snapshot.torso={q:n.B_Pelvis.getWorldQuaternion(new THREE.Quaternion()),frame:frameOf(p,new THREE.Quaternion())};
  this.locals=new Map(ch.bones.map(b=>[b,b.quaternion.clone()]));
  this.pelvisHeight=p.B_Pelvis.y-this.root.position.y;this.scale=Math.max(.5,this.pelvisHeight/.85);
  // Point masses at the joints; constraints keep every rest length (the torso is braced into a rigid block).
  const centre=V();for(const id of POINTS)centre.add(p[id]);centre.divideScalar(POINTS.length);
  const push=V(velocity.x,0,velocity.z),axis=push.lengthSq()>1e-6?V().crossVectors(V(0,1,0),push.normalize()):V(1,0,0),omega=axis.multiplyScalar(spin);
  this.points.clear();const dt=HERO_RAGDOLL.substep;
  for(const id of POINTS){const v=V().copy(velocity).add(V().crossVectors(omega,p[id].clone().sub(centre)));this.points.set(id,{p:p[id].clone(),prev:p[id].clone().addScaledVector(v,-dt),w:1/(MASS[id]||1)});}
  const length=(a,b)=>p[a].distanceTo(p[b]);this.links=[];
  for(let i=0;i<TORSO.length;i++)for(let j=i+1;j<TORSO.length;j++)this.links.push([TORSO[i],TORSO[j],length(TORSO[i],TORSO[j])]);
  for(const [a,b] of LINKS)this.links.push([a,b,length(a,b)]);
  this.spans=SPANS.map(([a,b,k])=>[a,b,length(a,b)*k]);
  this.history=['tumble'];Object.assign(this,{phase:'tumble',age:0,phaseAge:0,clock:0,groundY:HeroRagdoll.world.ground(p.B_Pelvis.x,p.B_Pelvis.z),lastPelvis:p.B_Pelvis.clone(),velocity:V().copy(velocity),bounces:0,peak:p.B_Pelvis.y,travel:0});
  this.stats.knockdowns++;this.immunity=HERO_RAGDOLL.immunity;return true;
 }
 cancel(){this.stayDown=false;this.phase=null;this.grace=0;this.immunity=0;}
 // Advances the body; returns {position (feet, for the hero's motion), velocity, yaw, done}.
 update(dt){
  this.grace=Math.max(0,this.grace-dt);this.immunity=Math.max(0,this.immunity-dt);if(!this.active)return null;this.age+=dt;this.phaseAge+=dt;const C=HERO_RAGDOLL,pelvis=this.points.get('B_Pelvis');
  if(this.phase!=='getup'){
   this.clock+=Math.min(dt,.1);let steps=0;while(this.clock>=C.substep&&steps<8){this.clock-=C.substep;steps++;this.step(C.substep);}
   this.collideWalls();this.travel+=Math.hypot(pelvis.p.x-this.lastPelvis.x,pelvis.p.z-this.lastPelvis.z);this.lastPelvis.copy(pelvis.p);this.peak=Math.max(this.peak,pelvis.p.y);
   const speed=pelvis.p.distanceTo(pelvis.prev)/C.substep;this.velocity.copy(pelvis.p).sub(pelvis.prev).divideScalar(C.substep);
   const down=pelvis.p.y<this.groundY+.55*this.scale;
   if(this.phase==='tumble'&&(this.phaseAge>C.minTumble&&speed<C.settleSpeed&&down||this.phaseAge>C.maxTumble&&down||this.phaseAge>C.maxAirborne)){this.phase='rest';this.phaseAge=0;this.history.push('rest');}
   else if(this.phase==='rest'&&this.phaseAge>=C.rest&&!this.stayDown)this.beginGetUp();
   this.pose();
  }
  if(this.phase==='getup')this.getUp(dt);
  if(!this.active){this.grace=C.grace;return{position:this.root.position.clone(),velocity:V(),yaw:this.yaw,done:true};}
  return{position:this.root.position.clone(),velocity:this.velocity.clone(),yaw:this.yaw??0,done:false};
 }
 step(h){const C=HERO_RAGDOLL,g=this.groundY,r=C.radius*this.scale,keep=Math.exp(-C.drag*h);
  for(const q of this.points.values()){const vx=(q.p.x-q.prev.x)*keep,vy=(q.p.y-q.prev.y)*keep,vz=(q.p.z-q.prev.z)*keep;q.prev.copy(q.p);q.p.x+=vx;q.p.y+=vy-C.gravity*h*h;q.p.z+=vz;}
  for(let it=0;it<C.iterations;it++){
   for(const [a,b,rest] of this.links)this.solve(a,b,rest,false);
   for(const [a,b,min] of this.spans)this.solve(a,b,min,true);
   for(const q of this.points.values())if(q.p.y<g+r){q.p.y=g+r;}
  }
  // Ground friction: points touching the ground lose most of their sliding speed.
  for(const q of this.points.values())if(q.p.y<=g+r+1e-4){q.prev.x+=(q.p.x-q.prev.x)*C.friction*.12;q.prev.z+=(q.p.z-q.prev.z)*C.friction*.12;if(q.prev.y<q.p.y)q.prev.y=q.p.y;}
 }
 solve(a,b,rest,minOnly){const A=this.points.get(a),B=this.points.get(b),d=V().subVectors(B.p,A.p),len=d.length()||1e-6;if(minOnly&&len>=rest)return;
  const k=(len-rest)/len/(A.w+B.w);A.p.addScaledVector(d,k*A.w);B.p.addScaledVector(d,-k*B.w);}
 // The pelvis may not pass through a building: on a wall it stops there and bounces back; over a roof the roof
 // is the ground.
 collideWalls(){const world=HeroRagdoll.world,pelvis=this.points.get('B_Pelvis').p,from=this.lastPelvis.clone().setY(Math.max(this.lastPelvis.y,this.groundY+.3)),to=pelvis.clone().setY(Math.max(pelvis.y,this.groundY+.3));
  if(from.distanceToSquared(to)>1e-6){const hit=world.trace(from,to);if(hit&&hit.kind!=='ground'){const dir=to.clone().sub(from).setY(0),len=dir.length();if(len>1e-6){dir.divideScalar(len);
   const back=V(hit.point.x,0,hit.point.z).addScaledVector(dir,-.35*this.scale).sub(V(pelvis.x,0,pelvis.z));
   for(const q of this.points.values()){q.p.add(back);q.prev.add(back);const vx=q.p.x-q.prev.x,vz=q.p.z-q.prev.z,along=vx*dir.x+vz*dir.z;if(along>0){q.prev.x+=along*dir.x*(1+HERO_RAGDOLL.wallBounce);q.prev.z+=along*dir.z*(1+HERO_RAGDOLL.wallBounce);}}this.bounces++;}}}
  const b=world.bounds?.();if(b)for(const [axis,min,max] of [['x',b.minX,b.maxX],['z',b.minZ,b.maxZ]]){
   const over=pelvis[axis]<min?min-pelvis[axis]:pelvis[axis]>max?max-pelvis[axis]:0;if(!over)continue;
   for(const q of this.points.values()){q.p[axis]+=over;q.prev[axis]+=over;const v=q.p[axis]-q.prev[axis];if(v*over<0)q.prev[axis]=q.p[axis]+v*HERO_RAGDOLL.wallBounce;}this.bounces++;}
  const base=world.ground(pelvis.x,pelvis.z),roof=world.trace(V(pelvis.x,pelvis.y+.4*this.scale,pelvis.z),V(pelvis.x,base-.05,pelvis.z));
  this.groundY=roof&&roof.kind!=='ground'?Math.max(base,roof.point.y):base;
 }
 // Places the hero root under the body (the camera and targeting follow it) and poses the skinned rig from the points.
 pose(moveRoot=true){const n=this.character.nodes,P=id=>this.points.get(id).p,root=this.root,pelvis=P('B_Pelvis');
  if(moveRoot)root.position.set(pelvis.x,Math.max(this.groundY,pelvis.y-this.pelvisHeight),pelvis.z);root.updateWorldMatrix(true,true);
  const q=new THREE.Quaternion(),parent=new THREE.Quaternion(),points={};for(const id of POINTS)points[id]=P(id);
  // Torso: one rigid block turned with the braced frame; the spine keeps its snapshot bend.
  const world=frameOf(points,q).multiply(this.snapshot.torso.frame.clone().invert()).multiply(this.snapshot.torso.q);
  const pb=n.B_Pelvis;pb.parent.updateWorldMatrix(true,false);pb.position.copy(pb.parent.worldToLocal(pelvis.clone()));pb.quaternion.copy(pb.parent.getWorldQuaternion(parent).invert().multiply(world));
  for(const b of this.character.bones)if(b!==pb&&!AIM.some(([id])=>n[id]===b))b.quaternion.copy(this.locals.get(b));
  pb.updateWorldMatrix(false,true);
  for(const [bone,child] of AIM){const b=n[bone],s=this.snapshot[bone],d=P(child).clone().sub(b.getWorldPosition(V()));if(d.lengthSq()<1e-8)continue;
   const target=new THREE.Quaternion().setFromUnitVectors(s.d,d.normalize()).multiply(s.q);b.quaternion.copy(b.parent.getWorldQuaternion(parent).invert().multiply(target));b.updateWorldMatrix(false,true);}
 }
 // Lies the GetUp clip's opening pose along the body (head toward local -z), then blends the rig into the clip.
 beginGetUp(){const P=id=>this.points.get(id).p,pelvis=P('B_Pelvis'),head=P('B_Head').clone().sub(pelvis).setY(0);
  const up=P('B_Neck').clone().sub(pelvis).normalize(),side=P('B_R_UpperArm').clone().sub(P('B_L_UpperArm')),chest=V().crossVectors(up,side).normalize();
  this.faceDown=chest.y<0;this.yaw=head.lengthSq()>1e-6?Math.atan2(-head.x,-head.z):this.root.rotation.y;
  // The root moves under the body and turns to the clip's heading; the rig is re-solved there so nothing jumps.
  this.root.position.set(pelvis.x,this.groundY,pelvis.z);this.root.rotation.set(0,this.yaw,0); // pure yaw Euler: heroes later set only rotation.y, and a quaternion turn past ±90° would leave x=z=π (a half-turn flip)this.pose(false);
  this.from=new Map(this.character.bones.map(b=>[b,{q:b.quaternion.clone(),p:b.position.clone()}]));
  this.phase='getup';this.phaseAge=0;this.history.push('getup');const G=HERO_RAGDOLL.getUp;this.character.update('GetUp',.2,{loop:false,time:G.from});this.clipTime=G.from;this.blendFrom();
 }
 getUp(dt){const G=HERO_RAGDOLL.getUp;this.clipTime+=dt*G.rate;this.character.update('GetUp',dt,{rate:G.rate,loop:false});this.blendFrom();this.velocity.set(0,0,0);
  if(this.clipTime>=G.until){this.phase=null;this.history.push('up');}}
 blendFrom(){const G=HERO_RAGDOLL.getUp,w=THREE.MathUtils.smoothstep(this.phaseAge,0,this.faceDown?G.roll:G.blend);if(w>=1)return;
  for(const [b,f] of this.from){b.quaternion.slerpQuaternions(f.q,b.quaternion.clone(),w);if(b.name==='B_Pelvis')b.position.lerpVectors(f.p,b.position.clone(),w);}this.root.updateWorldMatrix(true,true);}
 diagnostics(){const p=this.points.get('B_Pelvis')?.p;return{phase:this.phase,age:+(this.age||0).toFixed(2),grace:+this.grace.toFixed(2),immunity:+this.immunity.toFixed(2),knockdowns:this.stats.knockdowns,pelvis:p?p.toArray().map(v=>+v.toFixed(2)):null,
  ground:+(this.groundY||0).toFixed(2),peak:+(this.peak||0).toFixed(2),travel:+(this.travel||0).toFixed(1),bounces:this.bounces||0,faceDown:!!this.faceDown,history:[...(this.history||[])]};}
}
