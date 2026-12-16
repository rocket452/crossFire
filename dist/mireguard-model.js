import * as THREE from './vendor/three.module.js';

// One vertex-coloured shell per moving part. Only the light strips need a
// second material. All dimensions below are in the same 9.6-unit bind pose.
const BLUE=0x2455bd, SKY=0x4078e4, DEEP=0x15387c, INK=0x101926, STEEL=0x344562;
const EDGE=0x65809c, WHITE=0xd6e6ed, AMBER=0xffad26, LIGHT=0x75faff;
const sides=[['left',-1],['right',1]];
const forward=new THREE.Vector3(0,0,1);
const shells=new Map();

// A clipped rectangular cross-section with a narrow bevel on its front.
// Build flat triangles directly into the parent joint's draw buffer.
function plate(node,color,x,y,z,w,h,d,cut=0,tilt=0){
 const channel=color===LIGHT?'lights':'shell';
 if(shells.has(node.name+'-'+channel)){node.userData[channel]=true;return;}
 const batch=node.userData[channel]??={positions:[],colors:[]};
 const tint=new THREE.Color(color),c=Math.cos(tilt),s=Math.sin(tilt);
 function ring(inset,depth){
  const a=w/2-inset,b=h/2-inset,k=Math.max(0,cut-inset*.5);
  const xy=cut?[[-a+k,-b],[a-k,-b],[a,-b+k],[a,b-k],[a-k,b],[-a+k,b],[-a,b-k],[-a,-b+k]]
              :[[-a,-b],[a,-b],[a,b],[-a,b]];
  return xy.map(([u,v])=>[x+c*u-s*v,y+s*u+c*v,z+depth]);
 }
 function tri(a,b,c){
  batch.positions.push(...a,...b,...c);
  for(let i=0;i<3;i++)batch.colors.push(tint.r,tint.g,tint.b);
 }
 function band(a,b){
  for(let i=0;i<a.length;i++){
   const j=(i+1)%a.length;
   tri(a[i],a[j],b[j]);tri(a[i],b[j],b[i]);
  }
 }
 const bevel=Math.min(cut*.48,d*.23);
 const back=ring(0,-d/2),edge=ring(0,d/2-bevel),face=bevel?ring(bevel,d/2):edge;
 band(back,edge);
 if(bevel)band(edge,face);
 for(let i=1;i<face.length-1;i++){
  tri(face[0],face[i],face[i+1]);tri(back[0],back[i+1],back[i]);
 }
}

export class MireguardModel {
 constructor(root,config){
  this.root=root;this.config=config;this.parts={};this.hitParts=[];
  this.frame=this.node('frame',root,[0,5,0]);
  const torso=this.node('torso',this.frame,[0,1.25,0]);
  const head=this.node('head',torso,[0,2.32,.08]);
  this.chassis(torso,head);
  for(const [side,sign] of sides){
   this.arm(torso,side,sign);
   this.leg(side,sign);
  }
  this.finish();
  this.flash=new THREE.Mesh(new THREE.IcosahedronGeometry(.5,0),new THREE.MeshBasicMaterial({color:'#e6fffa',toneMapped:false}));
  this.muzzle.add(this.flash);
  this.bind=new Map();
  for(const p of Object.values(this.parts))this.bind.set(p,{p:p.position.clone(),q:p.quaternion.clone()});
  this.root.scale.setScalar(config.height/9.6);
  this.reset();
 }
 node(id,parent,position){
  const g=new THREE.Group();g.name=id;g.position.set(...position);parent.add(g);this.parts[id]=g;return g;
 }
 finish(){
  // The squad shares geometry, but each robot owns its damage-flash materials.
  const shell=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.54,metalness:.32});
  const lights=new THREE.MeshStandardMaterial({vertexColors:true,emissive:LIGHT,emissiveIntensity:1.55});
  for(const node of Object.values(this.parts)){
   for(const channel of ['shell','lights']){
    const data=node.userData[channel];if(!data)continue;
    const key=node.name+'-'+channel;
    let geo=shells.get(key);
    if(!geo){
     geo=new THREE.BufferGeometry();
     geo.setAttribute('position',new THREE.Float32BufferAttribute(data.positions,3));
     geo.setAttribute('color',new THREE.Float32BufferAttribute(data.colors,3));
     geo.computeVertexNormals();shells.set(key,geo);
    }
    delete node.userData[channel];
    const mesh=new THREE.Mesh(geo,channel==='lights'?lights:shell);
    mesh.castShadow=mesh.receiveShadow=channel==='shell';node.add(mesh);
   }
  }
 }
 chassis(t,h){
  plate(t,INK,0,-.36,0,2.66,2.43,1.8,.28);
  plate(t,DEEP,0,-1.49,0,2.85,.87,1.86,.22);
  plate(t,STEEL,0,-1.41,.99,1.25,.51,.24,.11);
  plate(t,BLUE,0,.47,.02,3.52,1.99,2.08,.37);
  plate(t,DEEP,0,-.56,1,2.48,.55,.43,.18);
  plate(t,INK,0,1.42,0,1.49,.68,1.35);
  // Split breastplate and recessed vertical power indicator.
  for(const [,s] of sides){
   plate(t,BLUE,s*.98,.53,1.07,1.39,1.44,.53,.24,s*.095);
   plate(t,SKY,s*1.03,1.12,1.365,1.03,.11,.05,0,s*.095);
   plate(t,INK,s*1.14,.16,1.36,.66,.22,.06,0,s*.095);
   plate(t,STEEL,s*.93,.24,-1.19,1.03,2.28,.68,.19);
   plate(t,DEEP,s*.93,.28,-1.56,.88,1.75,.18);
   for(let i=0;i<3;i++)plate(t,INK,s*.93,.04+i*.31,-1.67,.69,.14,.09);
   plate(t,AMBER,s*.93,-.66,-1.64,.62,.15,.1);
  }
  plate(t,INK,0,.57,1.27,.76,1.63,.44,.13);
  plate(t,EDGE,0,.58,1.5,.43,1.3,.06);
  plate(t,LIGHT,0,.68,1.55,.24,.92,.06);
  plate(t,AMBER,0,-.14,1.5,.32,.1,.06);
  plate(t,INK,0,.23,-1.21,.67,1.94,.45);
  plate(t,LIGHT,0,.62,-1.46,.15,.59,.08);
  // Helmet, visor pocket and lower face guard rotate together on the neck.
  plate(h,DEEP,0,.1,0,2.18,1.72,1.75,.3);
  plate(h,BLUE,0,.62,.06,2.29,.83,1.98,.2);
  plate(h,INK,0,.08,.88,2.07,.81,.55,.18);
  plate(h,SKY,0,.49,1.08,1.92,.17,.27);
  plate(h,LIGHT,0,.1,1.18,1.51,.18,.1);
  plate(h,INK,0,-.06,-.88,1.52,.58,.09);
  plate(h,STEEL,0,.02,-.94,1.15,.1,.06);
  plate(h,AMBER,0,-.17,-.94,.46,.08,.06);
  plate(h,STEEL,0,-.47,.82,1.16,.65,.68,.14);
  for(const [,s] of sides){
   plate(h,STEEL,s*1.13,.02,-.03,.39,.96,1.03,.13);
   plate(h,AMBER,s*1.34,.08,.03,.08,.56,.53);
   plate(h,BLUE,s*.81,-.41,.88,.55,.68,.57,.12,s*.16);
  }
  for(let i=-1;i<=1;i++)plate(h,INK,i*.22,-.47,1.19,.1,.32,.07);
  this.hitParts.push({id:'torso',node:t,center:[0,0,0],size:[3.2,2.9,2.1]},
   {id:'head',node:h,center:[0,.1,.15],size:[2.65,1.9,2.1]});
 }
 arm(torso,side,s){
  const upper=this.node(side+'-upper-arm',torso,[s*2.4,.8,0]);
  const lower=this.node(side+'-lower-arm',upper,[0,-1.79,.04]);
  plate(upper,INK,0,-.84,0,1.06,1.97,1.09,.14);
  plate(upper,STEEL,0,-1.23,0,1.18,.43,1.24);
  plate(upper,DEEP,s*.14,-.16,0,1.87,1.44,1.99,.2);
  plate(upper,BLUE,s*.17,.15,.04,1.97,1.47,2.08,.26);
  plate(upper,SKY,s*.17,.74,1.04,1.45,.1,.1);
  plate(upper,AMBER,s*1.11,.08,.05,.16,.93,1.51);
  // Double recognition stripe on the free-arm shoulder.
  if(s<0)for(const x of [-.56,-.19])plate(upper,WHITE,x,.12,1.1,.19,.87,.06,0,-.19);
  this.hitParts.push({id:side+'-upper-arm',node:upper,center:[s*.1,-.42,0],size:[1.82,2.43,1.76]});
  plate(lower,STEEL,0,0,0,1.15,1.04,1.17,.18);
  if(side==='right'){
   // The entire forearm is one articulated unit. No hand or held prop.
   const gun=this.rifle=this.node('rifle',lower,[0,0,0]);
   plate(gun,INK,0,0,1.41,1.35,1.33,3.12,.18);
   plate(gun,BLUE,0,.04,1.33,1.73,1.65,2.56,.24);
   plate(gun,SKY,0,.83,1.34,1.16,.16,1.86);
   for(const [,k] of sides){
    plate(gun,DEEP,k*.85,0,1.28,.12,1.02,1.73);
    for(let j=0;j<3;j++)plate(gun,AMBER,k*.93,.03,.89+j*.38,.055,.5,.17);
   }
   plate(gun,STEEL,0,0,2.77,1.61,1.42,.65,.19);
   plate(gun,INK,0,0,3.09,1.34,1.13,.29,.14);
   plate(gun,DEEP,0,0,3.25,1.04,.67,.05);
   plate(gun,LIGHT,0,0,3.29,.83,.32,.06);
   this.muzzle=this.node('muzzle',gun,[0,0,3.38]);
   this.hitParts.push({id:'right-lower-arm',node:gun,center:[0,0,1.36],size:[1.68,1.58,3.88]});
  }else{
   plate(lower,BLUE,0,-.86,0,1.43,1.6,1.54,.21);
   plate(lower,DEEP,0,-1.48,0,1.45,.45,1.57,.1);
   plate(lower,AMBER,0,-1.35,.8,.94,.14,.08);
   const hand=this.node('left-hand',lower,[0,-1.8,0]);
   plate(hand,INK,0,-.22,0,1.12,.68,1.04,.12);
   for(let i=-1;i<=1;i++){
    plate(hand,EDGE,i*.36,-.39,.35,.29,.65,.56);
    plate(hand,STEEL,i*.36,-.75,.14,.29,.31,.75);
   }
   plate(hand,STEEL,.58,-.38,.34,.36,.66,.5,.08,-.25);
   this.hitParts.push({id:'left-lower-arm',node:lower,center:[0,-1.09,0],size:[1.43,3.05,1.56]});
  }
 }
 leg(side,s){
  const thigh=this.node(side+'-upper-leg',this.frame,[s*1.03,-.55,0]);
  const shin=this.node(side+'-lower-leg',thigh,[0,-1.85,0]);
  const foot=this.node(side+'-foot',shin,[0,-1.91,0]);
  plate(thigh,INK,0,-.72,0,1.23,1.99,1.38,.14);
  plate(thigh,BLUE,0,-.71,.03,1.57,1.44,1.67,.2);
  plate(thigh,DEEP,s*.76,-.77,0,.17,.94,1.13);
  plate(shin,STEEL,0,-.83,-.06,1.23,2.1,1.39,.17);
  plate(shin,DEEP,0,-1,.52,1.37,1.68,.73,.16);
  plate(shin,BLUE,0,-.08,.8,1.48,1.11,.81,.16);
  plate(shin,AMBER,0,-.12,1.23,.77,.32,.09);
  plate(shin,INK,0,-1.6,.06,1.47,.38,1.74);
  plate(foot,INK,0,-.52,.36,1.8,.34,2.53);
  plate(foot,BLUE,0,-.16,.47,1.82,.65,2.47,.14);
  plate(foot,STEEL,0,-.21,1.71,1.36,.27,.11);
  this.hitParts.push({id:side+'-upper-leg',node:thigh,center:[0,-.8,0],size:[1.49,2.1,1.55]},
   {id:side+'-lower-leg',node:shin,center:[0,-1.26,.35],size:[1.69,2.85,2.48]});
 }
 reset(){for(const [p,b]of this.bind){p.position.copy(b.p);p.quaternion.copy(b.q);p.scale.setScalar(1);p.visible=true;}this.flash.visible=false;this.poseWeight=0;}
 visible(node){while(node&&node!==this.root){if(!node.visible)return false;node=node.parent;}return true;}
 shapes(limbs){this.root.updateWorldMatrix(true,true);return this.hitParts.filter(p=>this.visible(p.node)&&(!limbs[p.id]||limbs[p.id].health>0)).map(p=>({part:p.id,center:p.node.localToWorld(new THREE.Vector3(...p.center)),half:{x:p.size[0]*this.root.scale.x/2,y:p.size[1]*this.root.scale.x/2,z:p.size[2]*this.root.scale.x/2},rotation:p.node.getWorldQuaternion(new THREE.Quaternion())}));}
 point(id='torso'){return this.parts[id].getWorldPosition(new THREE.Vector3());}
 animate(dt,time,actor){
  const p=this.parts,gait=actor.walkPhase||0;
  const legs=Number(actor.legWorking('left'))+Number(actor.legWorking('right'));
  const moving=actor.moving&&!actor.stunRemaining;
  const damp=THREE.MathUtils.damp;
  const stride=this.poseWeight=damp(this.poseWeight,moving?1:0,7,dt);
  const sway=Math.sin(gait)*stride,stepHeight=.065*(1-Math.cos(2*gait))*stride;
  this.frame.position.y=damp(this.frame.position.y,legs===2?5-stepHeight:legs===1?3.1:2.3,15,dt);
  this.frame.rotation.x=damp(this.frame.rotation.x,legs===2?.045*stride:legs===1?0:.65,9,dt);
  this.frame.rotation.z=legs===1?Math.sin(time*3)*.08:.033*sway;

  const aim=actor.aimPitch||0,recoil=actor.recoil;
  p.torso.rotation.set(-recoil*.55,damp(p.torso.rotation.y,THREE.MathUtils.clamp(actor.aimYaw||0,-1,1),8,dt),.018*sway);
  p.torso.position.z=-recoil*.5;
  p.head.rotation.set(0,p.torso.rotation.y*.15+(actor.mode==='searching'?Math.sin(time*1.7)*.4:0),0);
  p['right-upper-arm'].rotation.set(-.33+aim*.32+recoil,.04,.08);
  p['left-upper-arm'].rotation.set(.06+.38*sway,0,-.095);
  p['left-lower-arm'].rotation.x=-.42-.23*stride-.09*Math.sin(time*2.3);
  p['left-hand'].rotation.set(.13+.14*sway,-.26,.055);
  for(const [side,s] of sides){
   const phase=gait+(s===1?Math.PI:0);
   const lift=Math.max(0,-Math.cos(phase))*stride;
   p[side+'-upper-leg'].rotation.x=legs===2?Math.sin(phase)*.33*stride-.4*lift:-.55;
   p[side+'-lower-leg'].rotation.x=legs===2?.045+.72*lift:1.1;
  }
  if(actor.reaction){
   const r=actor.reaction,t=r.age,w=t<.065?Math.sin(t/.065*Math.PI/2):1-THREE.MathUtils.smoothstep(t,.12,r.duration);
   const strength=r.head?1:.7;
   p.head.rotation.x=-.62*w*strength;p.head.rotation.z=r.side*.09*w;
   p.torso.rotation.x=-.25*w*strength;p.torso.rotation.z=r.side*.1*w;p.torso.position.z=-.28*w;
   for(const [side] of sides){
    p[side+'-upper-arm'].rotation.x+=.5*w;
    p[side+'-upper-leg'].rotation.x-=.06*w;p[side+'-lower-leg'].rotation.x+=.12*w;
   }
   this.frame.rotation.z+=r.side*.045*w;
  }
  for(const [side,s] of sides){
   const foot=p[side+'-foot'];
   foot.rotation.x=legs===2?-this.frame.rotation.x-p[side+'-upper-leg'].rotation.x-p[side+'-lower-leg'].rotation.x+.09*s*sway:0;
   foot.rotation.z=-this.frame.rotation.z;
  }

  // Pivot at the elbow. The socket stays attached when the housing recoils.
  const elbow=p['right-lower-arm'];
  if(!actor.reaction){
   if(actor.targetPoint&&actor.armWorking('right')){
    const local=elbow.parent.getWorldQuaternion(new THREE.Quaternion()).invert();
    const dir=actor.gunDirection.clone().applyQuaternion(local);
    elbow.quaternion.setFromUnitVectors(forward,dir);
   }else elbow.rotation.set(.54,0,0);
  }
  this.rifle.position.z=-recoil*2;
  this.flash.visible=recoil>0&&actor.armWorking('right');
  this.flash.scale.setScalar(.35+Math.min(1,recoil/.06)*.35);
  this.root.updateWorldMatrix(true,true);
 }
 stats(){let triangles=0,meshes=0;this.root.traverse(o=>{if(o.isMesh&&!o.userData.actorSilhouette){meshes++;triangles+=(o.geometry.index?.count||o.geometry.attributes.position.count)/3;}});return{triangles,meshes,height:this.config.height};}
}
