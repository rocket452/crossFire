import * as THREE from './vendor/three.module.js';
// Skitter: a simple, blocky robo-crawler in the Bruiser's visual family, built entirely in code (no asset).
// Shared with the Bruiser: matte chamfered blocks in slate violet, navy-black joints and recesses, and one bright sensor.
// Its own: a low wide hull with a boxy abdomen behind it, four tall arched spider legs on dark joint blocks, twin
// blade pincers for feet, a narrow magenta slit eye instead of the Bruiser's big square eye, swept feelers, and
// magenta accents on its back and abdomen. The claw blades glow magenta on attack.
// The rig is rigid: every vertex follows one bone, with one skinned mesh per material (4 draw calls plus the
// underglow). skitter.js drives four leg slots (the trot's diagonal pairs), one leg per slot. Each leg has its own
// two-bone IK with the knee arched up, so the existing gait, strike, pounce, climbing and death curl drive it unchanged.
const V=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z),UP=V(0,1,0),deg=THREE.MathUtils.degToRad;
const q1=new THREE.Quaternion(),q2=new THREE.Quaternion(),q3=new THREE.Quaternion(),v1=V(),v2=V(),v3=V();

export const SPIDER=Object.freeze({
 reference:5.2,                 // leg span (m) these dimensions are authored for; other spans scale the rig
 bodyHeight:.9,                 // body joint above the surface at rest (the gait adds its own lift)
 hull:{z:.15,size:[1.7,.6,1.7]},
 head:{y:.06,z:1.24,size:[1.0,.56,.76]},
 abdomen:{pivot:[0,1.0,-.6],center:[0,1.15,-1.38],size:[1.36,.9,1.45]},
 legs:{centre:.1,hipRadius:.88,footRadius:2.8,femur:1.9,tibia:1.75,lift:.42,tarsusOut:.12,angles:[42,138]},
 // Leg slots in skitter.js order (front +x, back +x, back -x, front -x), one leg each.
 slots:[{side:1,front:true,legs:[0]},{side:1,front:false,legs:[1]},{side:-1,front:false,legs:[1]},{side:-1,front:true,legs:[0]}],
 follow:[1,1],
 // The Bruiser's slate violet and navy black, a lighter plate tone, and magenta accents.
 colors:{light:'#42426a',plate:'#56568c',dark:'#0b0b1e'},
 hit:{hull:{x:.88,y:.6,z:1.52,center:[0,.16,-.55]},head:{x:.5,y:.3,z:.38}}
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
 const fangs=[1,-1].map(s=>bone('fang'+(s>0?'L':'R'),turret,headAt.clone().add(V(s*.22,-.24,.22))));
 const abdomen=bone('abdomen',body,V(...S.abdomen.pivot));
 const hull=new THREE.Object3D();hull.name='hull';hull.position.set(...S.hit.hull.center);body.add(hull);
 const members=[];
 for(const side of [1,-1])for(let k=0;k<L.angles.length;k++){
  const a=deg(L.angles[k]),out=V(side*Math.sin(a),0,Math.cos(a)),centre=V(0,0,L.centre);
  const H=centre.clone().setY(S.bodyHeight).addScaledVector(out,L.hipRadius),F=centre.clone().addScaledVector(out,L.footRadius);
  const T=out.clone().multiplyScalar(L.tarsusOut).add(V(0,-L.lift,0)),A=F.clone().sub(T),K=solveKnee(H,A,L.femur,L.tibia,UP);
  const tag=(side>0?'L':'R')+(k+1),hip=bone('hip'+tag,body,H),knee=bone('knee'+tag,hip,K),ankle=bone('ankle'+tag,knee,A);
  // Twin blades pivot at the ankle and splay sideways (across the leg's plane) to open.
  const td=T.clone().normalize(),tang=V().crossVectors(td,out).normalize(),axis=V().crossVectors(td,tang).normalize();
  const claws=[1,-1].map(b=>bone('claw'+tag+(b>0?'a':'b'),ankle,A.clone().addScaledVector(tang,b*.07)));
  members.push({side,k,out,H,K,A,F,T,tang,axis,hip,knee,ankle,claws,follow:S.follow[k]});
 }
 return{rig,bones,body,turret,fangs,abdomen,hull,members};
}

// ---- geometry: chamfered blocks and tapered square struts merged per material, each rigidly skinned to one bone --------
const GEOMETRY=new Map();
// A box whose four edges along z are chamfered (the Bruiser's armour-plate profile), centred on the origin.
function chamferBox(w,h,d,c=.2){
 const s=new THREE.Shape(),x=w/2,y=h/2,k=Math.min(w,h)*c;
 s.moveTo(-x+k,-y);s.lineTo(x-k,-y);s.lineTo(x,-y+k);s.lineTo(x,y-k);s.lineTo(x-k,y);s.lineTo(-x+k,y);s.lineTo(-x,y-k);s.lineTo(-x,-y+k);s.closePath();
 return new THREE.ExtrudeGeometry(s,{depth:d,bevelEnabled:false}).translate(0,0,-d/2);
}
function buildGeometry(R){
 const S=SPIDER,C=Object.fromEntries(Object.entries(S.colors).map(([k,v])=>[k,new THREE.Color(v)])),white=new THREE.Color(1,1,1);
 const sets={},index=b=>R.bones.indexOf(b);
 function add(material,geo,matrix,bone,color,tip=null){
  color=color||white;
  const g=(geo.index?geo.toNonIndexed():geo.clone());const local=g.attributes.position.clone();g.applyMatrix4(matrix);g.computeVertexNormals();
  const s=sets[material]??={position:[],normal:[],color:[],skinIndex:[],skinWeight:[],tip:[]};
  const p=g.attributes.position,n=g.attributes.normal,bi=index(bone);
  for(let i=0;i<p.count;i++){
   s.position.push(p.getX(i),p.getY(i),p.getZ(i));s.normal.push(n.getX(i),n.getY(i),n.getZ(i));
   s.color.push(color.r,color.g,color.b);s.skinIndex.push(bi,0,0,0);s.skinWeight.push(1,0,0,0);s.tip.push(tip?tip(local.getY(i)):0);
  }
  g.dispose();geo.dispose();
 }
 const M=(p,q=new THREE.Quaternion(),s=V(1,1,1))=>new THREE.Matrix4().compose(p,q,s);
 const E=(x=0,y=0,z=0)=>new THREE.Quaternion().setFromEuler(new THREE.Euler(x,y,z));
 // A tapered square strut from a to b (half-width r0 at a, r1 at b), with flat faces up.
 function strut(material,a,b,r0,r1,bone,color,{tip=false}={}){
  const d=b.clone().sub(a),len=d.length(),geo=new THREE.CylinderGeometry(r1*Math.SQRT2,r0*Math.SQRT2,len,4,1);
  const dir=d.clone().normalize(),side=V().crossVectors(dir,UP);if(side.lengthSq()<1e-6)side.set(1,0,0);side.normalize();
  const up=V().crossVectors(side,dir).normalize();
  geo.rotateY(Math.PI/4);
  add(material,geo,new THREE.Matrix4().makeBasis(side,dir,up).setPosition(a.clone().add(b).multiplyScalar(.5)),bone,color,tip?y=>(y+len/2)/len:null);
 }
 // A block laid along dir (its length) with its thickness facing `up`.
 function block(material,centre,dir,up,[w,len,t],bone,color){
  const y=dir.clone().normalize(),z=up.clone().addScaledVector(y,-up.dot(y)).normalize(),x=V().crossVectors(y,z);
  add(material,new THREE.BoxGeometry(w,len,t),new THREE.Matrix4().makeBasis(x,y,z).setPosition(centre),bone,color);
 }
 const B=R.body,bh=S.bodyHeight,[hw,hh,hd]=S.hull.size,hz=S.hull.z;
 // Hull: a chamfered slate block with a lighter top plate, a magenta spine light, dark side recesses and a dark belly.
 add('paint',chamferBox(hw,hh,hd),M(V(0,bh,hz)),B,C.light);
 add('paint',chamferBox(hw*.74,.12,hd*.74,.3),M(V(0,bh+hh/2+.05,hz)),B,C.plate);
 add('core',new THREE.BoxGeometry(.1,.05,hd*.5),M(V(0,bh+hh/2+.12,hz)),B);
 for(const s of [-1,1]){add('paint',new THREE.BoxGeometry(.06,hh*.5,hd*.7),M(V(s*hw/2,bh,hz)),B,C.dark);
  for(let i=0;i<3;i++)add('paint',new THREE.BoxGeometry(.3,.04,.06),M(V(s*.42,bh+hh/2+.13,hz-.25+i*.25)),B,C.dark);}
 add('paint',new THREE.CylinderGeometry(.62,.5,.22,8),M(V(0,bh-hh/2-.08,hz)),B,C.dark);
 // Head (turret): a chamfered block with a lighter brow, a dark face plate and a narrow magenta slit eye; swept feelers.
 const T=R.turret,hc=V(0,bh+S.head.y,S.head.z),[ew,eh,ed]=S.head.size;
 add('paint',chamferBox(ew,eh,ed),M(hc),T,C.light);
 add('paint',chamferBox(ew*1.06,.12,ed*.85,.3),M(hc.clone().add(V(0,eh/2+.02,-.04))),T,C.plate);
 add('paint',new THREE.BoxGeometry(ew*.8,eh*.5,.08),M(hc.clone().add(V(0,0,ed/2))),T,C.dark);
 add('lens',new THREE.BoxGeometry(ew*.62,.08,.06),M(hc.clone().add(V(0,.02,ed/2+.04))),T);
 for(const s of [-1,1])add('paint',new THREE.BoxGeometry(.06,.06,.62),M(hc.clone().add(V(s*.26,eh/2+.22,-.28)),E(.62,s*.18,0)),T,C.dark);
 for(const [i,s] of [1,-1].entries()){
  const F=R.fangs[i],base=hc.clone().add(V(s*.22,-.24,.22)),mid=base.clone().add(V(s*.05,-.26,.2)),tipAt=mid.clone().add(V(-s*.06,-.18,-.06));
  strut('paint',base,mid,.09,.065,F,C.dark);strut('limbs',mid,tipAt,.055,.008,F,null,{tip:true});
 }
 // Abdomen: a chamfered block, tilted up at the back, with a lighter top plate, dark segment bands and a magenta vent.
 const A=R.abdomen,ac=V(...S.abdomen.center),[aw,ah,ad]=S.abdomen.size,tilt=E(-.12,0,0);
 const local=v=>v.clone().applyQuaternion(tilt).add(ac);
 add('paint',chamferBox(aw,ah,ad),M(ac,tilt),A,C.light);
 add('paint',chamferBox(aw*.74,.12,ad*.8,.3),M(local(V(0,ah/2+.05,0)),tilt),A,C.plate);
 for(const dz of [.3,-.3])add('paint',chamferBox(aw*1.04,ah*1.04,.1),M(local(V(0,0,dz)),tilt),A,C.dark);
 add('paint',new THREE.BoxGeometry(aw*.7,ah*.6,.08),M(local(V(0,0,-ad/2)),tilt),A,C.dark);
 for(const s of [-1,1])add('paint',new THREE.BoxGeometry(.1,ah*.5,.08),M(local(V(s*aw*.18,0,-ad/2-.05)),tilt),A,C.light);
 add('core',new THREE.BoxGeometry(.1,.05,ad*.5),M(local(V(0,ah/2+.12,0)),tilt),A);
 add('paint',chamferBox(.55,.4,.5),M(V(...S.abdomen.pivot).add(V(0,-.02,0))),A,C.dark);
 // Legs: a dark hip block, a slate femur with a dark top stripe, a dark knee block with a slate cap, a slate shin
 // guard over a dark lower shin, a dark ankle block and twin pincer blades.
 for(const m of R.members){
  const {H,K,A:ankle,F,tang}=m;
  add('paint',chamferBox(.52,.52,.52),M(H),m.hip,C.dark);
  strut('paint',H,K,.26,.2,m.hip,C.light);
  const fd=K.clone().sub(H),fn=V(0,1,0).addScaledVector(fd.clone().normalize(),-fd.clone().normalize().y).normalize();
  block('paint',H.clone().lerp(K,.5).addScaledVector(fn,.22),fd,UP,[.12,fd.length()*.6,.05],m.hip,C.dark);
  add('paint',chamferBox(.46,.46,.46),M(K),m.knee,C.dark);
  add('paint',chamferBox(.38,.16,.38,.3),M(K.clone().add(V(0,.29,0))),m.knee,C.plate);
  const shin=K.clone().lerp(ankle,.55);
  strut('paint',K,shin,.23,.18,m.knee,C.light);strut('paint',shin,ankle,.13,.1,m.knee,C.dark);
  add('paint',new THREE.BoxGeometry(.24,.24,.24),M(ankle),m.ankle,C.dark);
  for(const [i,b] of [1,-1].entries())strut('limbs',ankle.clone().addScaledVector(tang,b*.07),F.clone().addScaledVector(tang,b*.03),.08,.01,m.claws[i],null,{tip:true});
 }
 const out={};
 for(const [material,s] of Object.entries(sets)){
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(s.position,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(s.normal,3));
  g.setAttribute('color',new THREE.Float32BufferAttribute(s.color,3));
  g.setAttribute('skinIndex',new THREE.Uint16BufferAttribute(s.skinIndex,4));g.setAttribute('skinWeight',new THREE.Float32BufferAttribute(s.skinWeight,4));
  g.setAttribute('tip',new THREE.Float32BufferAttribute(s.tip,1));g.computeBoundingSphere();out[material]=g;
 }
 return out;
}

// Materials (one set per Skitter so elite tints stay per actor). Paint is matte flat vertex colour like the Bruiser's;
// the slit eye and accents glow magenta for the bloom; the blades glow hot magenta towards their tips and flare when attacking.
function materials(){
 const claw=new THREE.MeshStandardMaterial({color:'#1d1f2e',metalness:.6,roughness:.4,emissive:'#ff1fcf',emissiveIntensity:0});
 const flare={value:.25};claw.userData.flare=flare;
 claw.onBeforeCompile=shader=>{shader.uniforms.uFlare=flare;
  shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nattribute float tip;varying float vTip;').replace('#include <begin_vertex>','#include <begin_vertex>\nvTip=tip;');
  shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nvarying float vTip;uniform float uFlare;').replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\ntotalEmissiveRadiance+=vec3(1.,.12,.8)*smoothstep(.35,1.,vTip)*uFlare*2.6;');};
 claw.customProgramCacheKey=()=>'skitter-spider-claw';
 const all={
  paint:new THREE.MeshStandardMaterial({vertexColors:true,metalness:.1,roughness:.72}),
  core:new THREE.MeshStandardMaterial({color:'#ff86e6',emissive:'#ff1f9a',emissiveIntensity:2.6,roughness:.35}),
  lens:new THREE.MeshStandardMaterial({color:'#ff6ab8',emissive:'#ff1f8a',emissiveIntensity:3.2,roughness:.2}),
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
  if(!GEOMETRY.has('v2'))GEOMETRY.set('v2',buildGeometry(R));
  this.materials=materials();
  const skeleton=new THREE.Skeleton(R.bones);this.meshes=[];
  for(const [name,geometry] of Object.entries(GEOMETRY.get('v2'))){
   const mesh=new THREE.SkinnedMesh(geometry,this.materials[name]);mesh.name='Skitter '+name;mesh.frustumCulled=false;
   mesh.castShadow=!['core','lens'].includes(name);mesh.receiveShadow=true;this.rig.add(mesh);mesh.bind(skeleton,new THREE.Matrix4());this.meshes.push(mesh);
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
   const restFoot=members.reduce((a,m)=>a.add(m.restFoot),V()).multiplyScalar(1/members.length);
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
