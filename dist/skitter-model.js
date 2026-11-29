import * as THREE from './vendor/three.module.js';
import {neonRim,hazardMaterial} from './astra-ronin-cyber.js?v=472';
// Skitter robo-spider: an original low-poly mech spider in a Star Fox / Mega Man style, built entirely in code (no
// asset). It has chunky faceted primitives, flat shading and bold hazard-yellow armour on a black chassis. The parts:
//  - a cephalothorax with a carapace and a glowing spine strip;
//  - a Met-style helmeted head with big red hunter eyes and two fangs;
//  - a segmented, armour-plated abdomen with neon seams, an hourglass and a spinneret;
//  - eight legs with yellow femur plates, spiked knee caps, armoured shins and twin claw blades that glow on attack.
// The rig is rigid: every vertex follows one bone, and there is one skinned mesh per material (7 draw calls).
// skitter.js drives four leg slots, which are the trot's diagonal pairs. Each slot moves two legs: its planted foot
// anchors both, and each leg has its own two-bone IK with the knee arched up. So the existing gait, strike, pounce,
// climbing, wall stun and death curl animate all eight legs unchanged.
const V=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z),UP=V(0,1,0),deg=THREE.MathUtils.degToRad;
const q1=new THREE.Quaternion(),q2=new THREE.Quaternion(),q3=new THREE.Quaternion(),v1=V(),v2=V(),v3=V();

export const SPIDER=Object.freeze({
 reference:5.2,                 // leg span (m) these dimensions are authored for; other spans scale the rig
 bodyHeight:.95,                // body joint above the surface at rest (the gait adds its own lift)
 ceph:{z:.42,radius:.78,height:.42,stretch:1.12},
 head:{y:.18,z:1.55,radius:.56},
 abdomen:{pivot:[0,1.15,-.35],center:[0,1.32,-1.38],size:[.82,.64,1.02]},
 legs:{hipRadius:.62,footRadius:2.7,femur:2.05,tibia:1.85,lift:.42,tarsusOut:.14,angles:[34,68,112,146]},
 // Leg slots in skitter.js order (front +x, back +x, back -x, front -x); each moves two of the four legs on its side.
 slots:[{side:1,front:true,legs:[0,1]},{side:1,front:false,legs:[2,3]},{side:-1,front:false,legs:[2,3]},{side:-1,front:true,legs:[0,1]}],
 // Share of a raised slot foot's height (above swing height) each leg follows: the strike rears leg I, not leg II.
 follow:[1,.3,1,1],
 colors:{black:'#1b1e29',yellow:'#f4b414',gun:'#4a5266',dark:'#0e0f15',white:'#dfe5ef'},
 hit:{hull:{x:.9,y:.66,z:1.66,center:[0,.38,-.7]},head:{x:.5,y:.4,z:.5}}
});

function solveKnee(H,A,l1,l2,up){
 const delta=A.clone().sub(H),d=THREE.MathUtils.clamp(delta.length(),.05,l1+l2-1e-4),dir=delta.normalize();
 const pole=up.clone().addScaledVector(dir,-up.dot(dir));if(pole.lengthSq()<1e-6)pole.set(0,0,1);pole.normalize();
 const along=(l1*l1-l2*l2+d*d)/(2*d);return H.clone().addScaledVector(dir,along).addScaledVector(pole,Math.sqrt(Math.max(0,l1*l1-along*along)));
}

// Bones in the rest pose (rig space, metres at the reference span). Every bone keeps an identity rest rotation.
function buildRig(){
 const S=SPIDER,L=S.legs,bones=[],rig=new THREE.Group();rig.name='Skitter rig';
 const bone=(name,parent,world)=>{const b=new THREE.Bone();b.name=name;parent.updateMatrixWorld(true);b.position.copy(parent.worldToLocal(world.clone()));parent.add(b);b.updateMatrixWorld(true);bones.push(b);return b;};
 const body=bone('body',rig,V(0,S.bodyHeight,0)),headAt=V(0,S.bodyHeight+S.head.y,S.head.z);
 const turret=bone('head',body,headAt);
 const fangs=[1,-1].map(s=>bone('fang'+(s>0?'L':'R'),turret,headAt.clone().add(V(s*.17,-.3,.28))));
 const abdomen=bone('abdomen',body,V(...S.abdomen.pivot));
 const hull=new THREE.Object3D();hull.name='hull';hull.position.set(...S.hit.hull.center);body.add(hull);
 const members=[];
 for(const side of [1,-1])for(let k=0;k<4;k++){
  const a=deg(L.angles[k]),out=V(side*Math.sin(a),0,Math.cos(a)),centre=V(0,0,S.ceph.z);
  const H=centre.clone().setY(S.bodyHeight).addScaledVector(out,L.hipRadius),F=centre.clone().addScaledVector(out,L.footRadius);
  const T=out.clone().multiplyScalar(L.tarsusOut).add(V(0,-L.lift,0)),A=F.clone().sub(T),K=solveKnee(H,A,L.femur,L.tibia,UP);
  const tag=(side>0?'L':'R')+(k+1),hip=bone('hip'+tag,body,H),knee=bone('knee'+tag,hip,K),ankle=bone('ankle'+tag,knee,A);
  // Twin claw blades pivot at the ankle and splay sideways (across the leg's plane) to open.
  const td=T.clone().normalize(),tang=V().crossVectors(td,out).normalize(),axis=V().crossVectors(td,tang).normalize();
  const claws=[1,-1].map(b=>bone('claw'+tag+(b>0?'a':'b'),ankle,A.clone().addScaledVector(tang,b*.055)));
  members.push({side,k,out,H,K,A,F,T,tang,axis,hip,knee,ankle,claws,follow:S.follow[k]});
 }
 return{rig,bones,body,turret,fangs,abdomen,hull,members};
}

// ---- geometry: faceted primitives merged per material, each part rigidly skinned to one bone -----------------------
const GEOMETRY=new Map();
function buildGeometry(R){
 const S=SPIDER,C=Object.fromEntries(Object.entries(S.colors).map(([k,v])=>[k,new THREE.Color(v)])),white=new THREE.Color(1,1,1);
 const sets={},index=b=>R.bones.indexOf(b);
 function add(material,geo,matrix,bone,color,tip=null){
  color=color||white;
  const g=(geo.index?geo.toNonIndexed():geo.clone());const local=g.attributes.position.clone();g.applyMatrix4(matrix);g.computeVertexNormals();
  const s=sets[material]??={position:[],normal:[],uv:[],color:[],skinIndex:[],skinWeight:[],tip:[]};
  const p=g.attributes.position,n=g.attributes.normal,uv=g.attributes.uv,bi=index(bone);
  for(let i=0;i<p.count;i++){
   s.position.push(p.getX(i),p.getY(i),p.getZ(i));s.normal.push(n.getX(i),n.getY(i),n.getZ(i));s.uv.push(uv?uv.getX(i):0,uv?uv.getY(i):0);
   s.color.push(color.r,color.g,color.b);s.skinIndex.push(bi,0,0,0);s.skinWeight.push(1,0,0,0);s.tip.push(tip?tip(local.getY(i)):0);
  }
  g.dispose();
 }
 const M=(p,q=new THREE.Quaternion(),s=V(1,1,1))=>new THREE.Matrix4().compose(p,q,s);
 const oct=(...a)=>new THREE.CylinderGeometry(...a).rotateY(Math.PI/8);
 const E=(x=0,y=0,z=0)=>new THREE.Quaternion().setFromEuler(new THREE.Euler(x,y,z));
 // A tapered prism from a to b (radius r0 at a, r1 at b), rolled so a flat face points up.
 function seg(material,a,b,r0,r1,sides,bone,color,{tip=false,roll=0}={}){
  const d=b.clone().sub(a),len=d.length(),geo=new THREE.CylinderGeometry(r1,r0,len,sides,1);
  const q=new THREE.Quaternion().setFromUnitVectors(UP,d.clone().normalize()).multiply(new THREE.Quaternion().setFromAxisAngle(UP,Math.PI/sides+roll));
  add(material,geo,M(a.clone().add(b).multiplyScalar(.5),q),bone,color,tip?y=>(y+len/2)/len:null);
 }
 // A box laid along dir with its thickness facing `up` (armour plates).
 function plate(material,centre,dir,up,[w,len,t],bone,color){
  const y=dir.clone().normalize(),z=up.clone().addScaledVector(y,-up.dot(y)).normalize(),x=V().crossVectors(y,z);
  add(material,new THREE.BoxGeometry(w,len,t),new THREE.Matrix4().makeBasis(x,y,z).setPosition(centre),bone,color);
 }
 const B=R.body,bodyAt=V(0,S.bodyHeight,0),cz=S.ceph.z,cr=S.ceph.radius,st=S.ceph.stretch;
 // Cephalothorax: an octagonal hull with a lip, belly plate, yellow carapace and a neon spine strip.
 add('paint',oct(cr*.95,cr*.85,S.ceph.height,8),M(V(0,S.bodyHeight+.02,cz),E(),V(1,1,st)),B,C.black);
 add('paint',oct(cr*1.03,cr*1.03,.08,8),M(V(0,S.bodyHeight-.06,cz),E(),V(1,1,st)),B,C.dark);
 add('paint',oct(cr*.7,cr*.52,.16,8),M(V(0,S.bodyHeight-.27,cz),E(),V(1,1,st)),B,C.gun);
 add('paint',oct(cr*.48,cr*.92,.22,8),M(V(0,S.bodyHeight+.33,cz),E(),V(1,1,st)),B,C.yellow);
 add('core',new THREE.BoxGeometry(.11,.05,.62),M(V(0,S.bodyHeight+.455,cz)),B);
 for(const s of [-1,1])add('paint',new THREE.BoxGeometry(.08,.12,.55),M(V(s*.25,S.bodyHeight+.47,cz-.02)),B,C.dark);
 // Head (turret): Met-style helmet over a black dome; two big hexagonal red eyes, four small ones, a jaw and fangs.
 const T=R.turret,hc=V(0,S.bodyHeight+S.head.y,S.head.z),hr=S.head.radius;
 add('paint',new THREE.SphereGeometry(hr,8,6),M(hc,E(),V(1,.78,1)),T,C.black);
 add('paint',new THREE.SphereGeometry(hr*1.08,8,4,0,Math.PI*2,0,Math.PI*.42),M(hc.clone().add(V(0,.02,-.04)),E(),V(1,.92,1.06)),T,C.yellow);
 add('paint',new THREE.BoxGeometry(.07,.18,.6),M(hc.clone().add(V(0,.55,-.08)),E(-.2)),T,C.dark);
 for(const s of [-1,1]){
  const eye=hc.clone().add(V(s*.19,-.03,.44)),face=E(Math.PI/2,0,0).premultiply(E(0,s*.38,0));
  add('paint',new THREE.CylinderGeometry(.185,.185,.05,6),M(eye.clone().add(V(-s*.01,0,-.025)),face),T,C.dark);
  add('lens',new THREE.CylinderGeometry(.14,.14,.07,6),M(eye,face),T);
  add('lens',new THREE.CylinderGeometry(.055,.055,.06,6),M(hc.clone().add(V(s*.4,.02,.27)),E(Math.PI/2,0,0).premultiply(E(0,s*.95,0))),T);
  add('lens',new THREE.CylinderGeometry(.045,.045,.06,6),M(hc.clone().add(V(s*.09,-.22,.45)),E(Math.PI/2+.4,0,0)),T);
 }
 add('paint',new THREE.BoxGeometry(.52,.13,.34),M(hc.clone().add(V(0,-.31,.2))),T,C.gun);
 for(const [i,s] of [1,-1].entries()){
  const F=R.fangs[i],base=hc.clone().add(V(s*.17,-.3,.28)),mid=base.clone().add(V(s*.04,-.3,.16)),tipAt=mid.clone().add(V(-s*.06,-.2,-.09));
  seg('paint',base,mid,.085,.06,6,F,C.yellow);seg('limbs',mid,tipAt,.05,.006,4,F,null,{tip:true});
 }
 // Abdomen: black shell under three overlapping yellow armour segments, neon seams, hourglass, spinneret, hazard collar.
 const A=R.abdomen,ac=V(...S.abdomen.center),[ax,ay,az]=S.abdomen.size;
 add('paint',new THREE.SphereGeometry(1,8,6),M(ac,E(),V(ax,ay,az)),A,C.black);
 for(const [dz,k,sz] of [[.58,.93,.44],[0,1.07,.5],[-.58,.93,.44]]){const f=Math.sqrt(Math.max(.05,1-(dz/az)**2));
  add('paint',new THREE.SphereGeometry(1,8,3,0,Math.PI*2,0,Math.PI/2),M(ac.clone().add(V(0,0,dz)),E(),V(ax*f*k,ay*f*k,sz)),A,C.yellow);}
 for(const dz of [.32,-.32]){const f=Math.sqrt(1-(dz/az)**2);add('core',new THREE.CylinderGeometry(1,1,.05,8),M(ac.clone().add(V(0,0,dz)),E(Math.PI/2,0,0),V(ax*f*1.04,1,ay*f*1.04)),A);}
 const top=ac.clone().add(V(0,ay*1.07+.035,0));
 for(const s of [1,-1])add('core',new THREE.CylinderGeometry(.2,.2,.05,3),M(top.clone().add(V(0,0,s*.19)),E(0,s>0?Math.PI:0,0)),A);
 const nozzle=ac.clone().add(V(0,-ay*.45,-az*.82));
 seg('paint',nozzle.clone().add(V(0,.12,.14)),nozzle.clone().add(V(0,-.06,-.12)),.22,.17,6,A,C.dark);
 add('sensor',new THREE.CylinderGeometry(.12,.12,.04,6),M(nozzle.clone().add(V(0,-.075,-.135)),E(Math.PI/2-.6,0,0)),A);
 const collar=V(...S.abdomen.pivot).add(V(0,-.02,-.12));
 add('cap',new THREE.CylinderGeometry(.36,.42,.24,8,1),M(collar,E(Math.PI/2,0,0)),A);
 seg('joints',V(0,S.bodyHeight+.05,cz-cr*st*.85),collar.clone().add(V(0,0,-.05)),.2,.24,6,B,null);
 // Legs.
 for(const m of R.members){
  const {H,K,A:ankle,F,out,tang}=m;
  add('joints',new THREE.IcosahedronGeometry(.19,0),M(H),m.hip);
  seg('paint',H,K,.15,.11,6,m.hip,C.gun);
  const fd=K.clone().sub(H),fn=V(0,1,0).addScaledVector(fd.clone().normalize(),-fd.clone().normalize().y).normalize();
  plate('paint',H.clone().lerp(K,.5).addScaledVector(fn,.12),fd,UP,[.27,fd.length()*.7,.13],m.hip,C.yellow);
  add('joints',new THREE.IcosahedronGeometry(.17,0),M(K),m.knee);
  const spike=V(0,1,0).addScaledVector(out,.55).normalize();
  add('paint',new THREE.ConeGeometry(.13,.46,4),M(K.clone().addScaledVector(spike,.24),new THREE.Quaternion().setFromUnitVectors(UP,spike)),m.knee,C.yellow);
  const shin=K.clone().lerp(ankle,.44);
  seg('paint',K,shin,.17,.12,6,m.knee,C.yellow);seg('paint',shin,ankle,.1,.065,6,m.knee,C.gun);
  add('joints',new THREE.OctahedronGeometry(.1,0),M(ankle),m.ankle);
  for(const [i,b] of [1,-1].entries())seg('limbs',ankle.clone().addScaledVector(tang,b*.055),F.clone().addScaledVector(tang,b*.02),.07,.008,4,m.claws[i],null,{tip:true});
 }
 const out={};
 for(const [material,s] of Object.entries(sets)){
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(s.position,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(s.normal,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(s.uv,2));g.setAttribute('color',new THREE.Float32BufferAttribute(s.color,3));
  g.setAttribute('skinIndex',new THREE.Uint16BufferAttribute(s.skinIndex,4));g.setAttribute('skinWeight',new THREE.Float32BufferAttribute(s.skinWeight,4));
  g.setAttribute('tip',new THREE.Float32BufferAttribute(s.tip,1));g.computeBoundingSphere();out[material]=g;
 }
 return out;
}

// Materials (one set per Skitter so elite tints stay per actor). Paint is flat vertex colour with the city's neon rim;
// glows are bright enough for the bloom; claw blades glow hot magenta towards their tips and flare when attacking.
function materials(){
 const claw=new THREE.MeshStandardMaterial({color:'#2a2f3a',metalness:.85,roughness:.22,emissive:'#ff1fcf',emissiveIntensity:0});
 const flare={value:.25};claw.userData.flare=flare;
 claw.onBeforeCompile=shader=>{shader.uniforms.uFlare=flare;
  shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nattribute float tip;varying float vTip;').replace('#include <begin_vertex>','#include <begin_vertex>\nvTip=tip;');
  shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nvarying float vTip;uniform float uFlare;').replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\ntotalEmissiveRadiance+=vec3(1.,.12,.8)*smoothstep(.35,1.,vTip)*uFlare*2.6;');};
 claw.customProgramCacheKey=()=>'skitter-spider-claw';
 const all={
  paint:neonRim(new THREE.MeshStandardMaterial({vertexColors:true,metalness:.35,roughness:.4}),{strength:.3,power:3}),
  joints:new THREE.MeshStandardMaterial({color:'#b9c3d2',metalness:.75,roughness:.3}),
  core:new THREE.MeshStandardMaterial({color:'#ff86e6',emissive:'#ff1fcf',emissiveIntensity:3,roughness:.35}),
  lens:new THREE.MeshStandardMaterial({color:'#ff4060',emissive:'#ff0828',emissiveIntensity:2.8,roughness:.2}),
  sensor:new THREE.MeshStandardMaterial({color:'#b8f8ff',emissive:'#19e3ff',emissiveIntensity:2.4,roughness:.3}),
  cap:hazardMaterial(),
  limbs:claw};
 for(const m of Object.values(all))m.flatShading=true;
 return all;
}
const glowMaterial=()=>new THREE.ShaderMaterial({uniforms:{uPower:{value:1}},transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,
 vertexShader:'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
 fragmentShader:'uniform float uPower;varying vec2 vUv;void main(){float r=length(vUv*2.-1.);if(r>1.)discard;gl_FragColor=vec4(vec3(1.,.15,.75)*pow(1.-r,2.4)*.42*uPower,1.);}'});

export class SkitterModel{
 // new SkitterModel(span); the old (gltf, span) form is accepted and the asset ignored.
 constructor(a,b){
  const span=typeof a==='number'?a:b??SPIDER.reference,k=span/SPIDER.reference;
  this.span=span;this.root=new THREE.Group();this.root.name='Skitter model';
  const R=buildRig();this.rig=R.rig;this.root.add(this.rig);this.root.updateMatrixWorld(true);
  if(!GEOMETRY.has('v1'))GEOMETRY.set('v1',buildGeometry(R));
  this.materials=materials();
  const skeleton=new THREE.Skeleton(R.bones);this.meshes=[];
  for(const [name,geometry] of Object.entries(GEOMETRY.get('v1'))){
   const mesh=new THREE.SkinnedMesh(geometry,this.materials[name]);mesh.name='Skitter '+name;mesh.frustumCulled=false;
   mesh.castShadow=!['core','lens','sensor'].includes(name);mesh.receiveShadow=true;this.rig.add(mesh);mesh.bind(skeleton,new THREE.Matrix4());this.meshes.push(mesh);
  }
  this.rig.scale.setScalar(k);this.root.updateMatrixWorld(true);
  this.body=R.body;this.turret=R.turret;this.fangs=R.fangs;this.abdomen=R.abdomen;this.hull=R.hull;this.bones=R.bones;
  this.bind=new Map(this.bones.map(b=>[b,{p:b.position.clone(),q:b.quaternion.clone()}]));
  const local=node=>this.root.worldToLocal(node.getWorldPosition(V()));
  for(const m of R.members){
   m.l1=local(m.knee).distanceTo(local(m.hip));m.l2=local(m.ankle).distanceTo(local(m.knee));
   m.restFoot=m.F.clone().multiplyScalar(k);m.tarsus=m.T.clone().multiplyScalar(k);
  }
  this.members=R.members;
  this.legs=SPIDER.slots.map((s,index)=>{const members=s.legs.map(i=>R.members.find(m=>m.side===s.side&&m.k===i)),first=members[0];
   const restFoot=members[0].restFoot.clone().add(members[1].restFoot).multiplyScalar(.5);
   for(const m of members)m.offset=m.restFoot.clone().sub(restFoot);
   return{index,front:s.front,side:s.side,members,restFoot,hip:first.hip,knee:first.knee,ankle:first.ankle,l1:first.l1,l2:first.l2,fingers:members.flatMap(m=>m.claws)};});
  this.bodyHeight=local(this.body).y;this.headHeight=local(this.turret).y;
  const H=SPIDER.hit;this.hit={hull:{x:H.hull.x*k,y:H.hull.y*k,z:H.hull.z*k},head:{x:H.head.x*k,y:H.head.y*k,z:H.head.z*k}};
  // Underglow: a magenta pool on whatever surface it stands on.
  this.glow=new THREE.Mesh(new THREE.CircleGeometry(3,40),glowMaterial());this.glow.rotation.x=-Math.PI/2;this.glow.position.y=.02/k;this.glow.renderOrder=1;this.glow.name='Skitter underglow';this.rig.add(this.glow);
 }
 get clawFlare(){return this.materials.limbs.userData.flare;}
 stats(){let triangles=0;for(const m of this.meshes)triangles+=m.geometry.attributes.position.count/3;return{triangles,meshes:this.meshes.length+1,bones:this.bones.length,legs:this.members.length};}
 reset(){for(const [b,r]of this.bind){b.position.copy(r.p);b.quaternion.copy(r.q);}this.root.position.set(0,0,0);this.root.quaternion.identity();this.root.visible=true;this.root.scale.setScalar(1);for(const m of this.meshes)m.visible=true;}
 // Ideal foot point for a leg slot in model space, given a stance spread.
 footLocal(leg,spread=1){return leg.restFoot.clone().multiplyScalar(spread);}
 aim(bone,child,target){
  const pos=bone.getWorldPosition(v1),cur=child.getWorldPosition(v2).sub(pos).normalize(),want=v3.copy(target).sub(pos).normalize();
  if(cur.lengthSq()<1e-8||want.lengthSq()<1e-8)return;q1.setFromUnitVectors(cur,want);const world=bone.getWorldQuaternion(q2);q1.multiply(world);
  bone.quaternion.copy(bone.parent.getWorldQuaternion(q3).invert().multiply(q1));bone.updateMatrixWorld(true);
 }
 setWorldQuaternion(bone,world){bone.quaternion.copy(bone.parent.getWorldQuaternion(q3).invert().multiply(world));bone.updateMatrixWorld(true);}
 setWorldPosition(bone,world){bone.position.copy(bone.parent.worldToLocal(world.clone()));bone.updateMatrixWorld(true);}
 /* pose: {feet:[world Vector3 x4 slots], up:world normal, bodyOffset:[x,y,z] model units, bodyTilt:[pitch,yaw,roll],
    lookAt:world point|null, claws:[open x4 slots], curl:0..1 (death)} */
 pose(p){
  for(const [b,r]of this.bind){b.position.copy(r.p);b.quaternion.copy(r.q);}
  this.root.updateMatrixWorld(true);
  const frame=this.root.getWorldQuaternion(new THREE.Quaternion()),up=V(0,1,0).applyQuaternion(frame),scale=this.root.getWorldScale(V()).x,curl=p.curl||0;
  const o=p.bodyOffset||[0,0,0],t=p.bodyTilt||[0,0,0];
  if(o.some(Boolean)||t.some(Boolean)){const world=this.body.getWorldPosition(V()).add(V(o[0],o[1],o[2]).multiplyScalar(scale).applyQuaternion(frame));
   const tilt=frame.clone().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(t[0],t[1],t[2]))).multiply(frame.clone().invert());
   this.setWorldQuaternion(this.body,tilt.multiply(this.body.getWorldQuaternion(new THREE.Quaternion())));this.setWorldPosition(this.body,world);}
  // The abdomen cocks up when crouching (pounce), settles when reared up, and droops in death.
  this.abdomen.quaternion.setFromEuler(new THREE.Euler(THREE.MathUtils.clamp(-.3*((o[1]||0)-.55),-.2,.3)-.25*curl,0,0));this.abdomen.updateMatrixWorld(true);
  const rootAt=this.root.getWorldPosition(V());
  for(const slot of this.legs){
   const foot=p.feet?.[slot.index];if(!foot)continue;
   const raised=Math.max(0,foot.clone().sub(rootAt).dot(up)/scale-.6),open=(p.claws?.[slot.index]||0)-curl*.7;
   for(const leg of slot.members){
    const f=foot.clone().add(leg.offset.clone().multiplyScalar(scale).applyQuaternion(frame));
    if(raised>0&&leg.follow<1)f.addScaledVector(up,-raised*(1-leg.follow)*scale);
    const ankleTarget=f.sub(leg.tarsus.clone().multiplyScalar(scale).applyQuaternion(frame));
    // Death: the legs fold in and up over the body like a dead spider's.
    if(curl>0)ankleTarget.lerp(leg.hip.getWorldPosition(V()).addScaledVector(up,.9*scale),curl*.82);
    const hip=leg.hip.getWorldPosition(V()),L1=leg.l1*scale,L2=leg.l2*scale,delta=ankleTarget.clone().sub(hip),d=THREE.MathUtils.clamp(delta.length(),.1*scale,L1+L2-1e-4*scale),dir=delta.normalize();
    const pole=up.clone().addScaledVector(dir,-up.dot(dir));if(pole.lengthSq()<1e-6)pole.set(0,0,1);pole.normalize();
    const along=(L1*L1-L2*L2+d*d)/(2*d),height=Math.sqrt(Math.max(0,L1*L1-along*along)),knee=hip.clone().addScaledVector(dir,along).addScaledVector(pole,height*(1+curl*.6));
    this.aim(leg.hip,leg.knee,knee);this.aim(leg.knee,leg.ankle,hip.clone().addScaledVector(dir,d));
    // The tarsus keeps its stance relative to the body; in death it folds under.
    this.setWorldQuaternion(leg.ankle,curl>0?frame.clone().multiply(q2.setFromAxisAngle(leg.tang,-leg.side*curl*1.3)):frame);
    if(open)for(const [i,c] of leg.claws.entries()){c.quaternion.setFromAxisAngle(leg.axis,(i?-1:1)*open*.55);c.updateMatrixWorld(true);}
   }
  }
  // Fangs open with the front claws and snap shut on the strike.
  const bite=Math.max(p.claws?.[0]||0,p.claws?.[3]||0)-curl*.5;
  for(const [i,f] of this.fangs.entries()){f.quaternion.setFromEuler(new THREE.Euler(-bite*.35,0,(i?-1:1)*bite*.6));f.updateMatrixWorld(true);}
  // The head tracks the target about the body's up axis.
  if(p.lookAt){const tw=this.turret.getWorldPosition(V()),fwd=V(0,0,1).applyQuaternion(frame),to=p.lookAt.clone().sub(tw);to.addScaledVector(up,-to.dot(up));
   if(to.lengthSq()>1e-4){const yaw=THREE.MathUtils.clamp(Math.atan2(V().crossVectors(fwd,to).dot(up),fwd.dot(to)),-.9,.9);this.setWorldQuaternion(this.turret,q2.setFromAxisAngle(up,yaw).multiply(this.turret.getWorldQuaternion(new THREE.Quaternion())));}}
  this.root.updateMatrixWorld(true);
 }
 point(name='body'){return(name==='head'?this.turret:name==='hull'?this.hull:this.body).getWorldPosition(V());}
}
