import * as THREE from './vendor/three.module.js';
// The Bastion's death blowout: a big explosion throws its own armour off in pieces (head, shoulder bridge, arm
// sections, every weapon module, torso and leg armour). Each piece flies ballistically and spins (bigger pieces fly
// slower and spin less), crashes down, bounces and settles on the street. The biggest pieces trail smoke and keep smoking. The rest of the hull keeps
// its existing collapse. Pieces are the model's real nodes, moved into the scene for the flight and put back on reset.
export const BASTION_BREAKUP=Object.freeze({
 gravity:20,speed:[13,29],lift:[13,26],spin:2.4,bounce:.3,friction:.5,settleSpeed:1.2,
 // Heavier pieces (largest dimension in metres) are slowed by 1 / (1 + size / massScale).
 massScale:22,
 // Smoke: emitters on the largest pieces (they trail smoke in flight and keep smoking where they land) and on the hull
 // remains; crash blasts for the largest landings.
 smokePieces:9,hullSmoke:3,crashBlasts:5,crashSize:7,
 // The blast itself (seconds, metres): a white-hot flash, an orange fireball that darkens into a smoke ball, and a
 // shock ring racing across the street.
 fireball:{flash:.3,flashRadius:16,ring:.9,ringRadius:75,spread:11,
  fire:{count:11,delay:[0,.28],radius:[6,12],life:[.8,1.3],rise:7},
  smoke:{count:12,delay:[.2,.65],radius:[8,15],life:[2.2,3.2],rise:14,opacity:.62}}
});
const V=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z),rand=([a,b])=>a+Math.random()*(b-a);
const big=(o,w,h)=>{const s=new THREE.Box3().setFromObject(o).getSize(V());return s.x>=w||s.y>=h||s.z>=w;};

export class BastionBreakup{
 constructor(model,config=BASTION_BREAKUP){this.model=model;this.config=config;this.pieces=[];this.hull=[];this.active=false;this.stats={blowouts:0,landed:0,smoke:0,crashes:0};this.nodes=this.collect();
  // Rest transforms, captured before anything moves, so a reset restores the intact Bastion.
  this.rest=this.nodes.map(node=>({node,parent:node.parent,position:node.position.clone(),quaternion:node.quaternion.clone(),scale:node.scale.clone(),visible:node.visible}));
  // Fireball meshes (shared, hidden until the blowout).
  const ball=new THREE.IcosahedronGeometry(1,2),mat=(color,blending=THREE.AdditiveBlending)=>new THREE.MeshBasicMaterial({color,transparent:true,depthWrite:false,blending,toneMapped:false,fog:true});
  this.blast=new THREE.Group();this.blast.name='Bastion blowout';this.blast.visible=false;
  this.flash=new THREE.Mesh(ball,mat('#fff4d6'));
  this.ring=new THREE.Mesh(new THREE.RingGeometry(.9,1,64).rotateX(-Math.PI/2),mat('#ffb065'));this.ring.material.side=THREE.DoubleSide;
  // Billowing puffs: low-poly balls that swell, rise and fade at staggered times, so the blast is a cluster, not a sphere.
  const F=config.fireball,puff=new THREE.IcosahedronGeometry(1,1);
  this.puffs=[...Array.from({length:F.fire.count},()=>({kind:'fire',mesh:new THREE.Mesh(puff,mat('#ff8a2a'))})),...Array.from({length:F.smoke.count},()=>({kind:'smoke',mesh:new THREE.Mesh(puff,mat('#2d2926',THREE.NormalBlending))}))];
  this.blast.add(...this.puffs.filter(p=>p.kind==='smoke').map(p=>p.mesh),...this.puffs.filter(p=>p.kind==='fire').map(p=>p.mesh),this.flash,this.ring);this.blastAge=Infinity;}
 // The nodes that fly off, deepest first so children leave before their parents.
 collect(){
  const m=this.model,armour=(parent,w,h,n)=>parent.children.filter(o=>o.name==='Bastion batched armour'&&big(o,w,h)).slice(0,n),list=[];
  list.push(...m.launchers,m.head,m.shoulderBridge,...m.shoulders,...m.upperArms,...m.elbows);
  for(const arm of m.arms)list.push(...armour(arm,5,5,2));
  const dorsal=m.torso.children.find(o=>/dorsal laser wall/i.test(o.name));if(dorsal)list.push(dorsal);
  list.push(...armour(m.torso,10,5,4));for(const leg of m.legs)list.push(...armour(leg,5,3,2));
  const unique=[...new Set(list.filter(Boolean))],depth=o=>{let d=0;for(let n=o;n&&n!==m.root;n=n.parent)d++;return d;};
  return unique.sort((a,b)=>depth(b)-depth(a));
 }
 inside(node){for(let n=node;n;n=n.parent)if(this.nodes.includes(n))return true;return false;}
 // center: blast centre (world); groundY: street height under the Bastion.
 explode(scene,center,groundY,{onWreck=()=>{}}={}){
  if(this.active)return;const c=this.config;this.active=true;this.stats.blowouts++;this.groundY=groundY;this.onWreck=onWreck;
  scene.add(this.blast);this.blast.visible=true;this.blastAge=0;this.blastAt=center.clone();this.ringAt=V(center.x,groundY+.3,center.z);
  const F=c.fireball;for(const p of this.puffs){const P=F[p.kind],d=V(Math.random()-.5,Math.random()*.8-.25,Math.random()-.5).normalize().multiplyScalar(F.spread*(.3+Math.random()*.7));
   Object.assign(p,{at:center.clone().add(d),drift:d.clone().multiplyScalar(.6).setY(P.rise*(.6+Math.random()*.6)),delay:rand(P.delay),radius:rand(P.radius),life:rand(P.life),spin:Math.random()*6});
   p.mesh.rotation.set(Math.random()*6,Math.random()*6,0);}
  this.stepBlast(0);
  this.model.root.updateMatrixWorld(true);
  // Their colliders go with them: nothing to stand on mid-air.
  for(const s of this.model.sections)if(this.inside(s.node))s.hidden=s.collisionDisabled=true;
  const boxes=this.nodes.map(node=>new THREE.Box3().setFromObject(node));
  this.pieces=this.nodes.map((node,i)=>{const box=boxes[i],size=box.getSize(V()),at=box.getCenter(V()),max=Math.max(size.x,size.y,size.z),heavy=1/(1+max/c.massScale);
   const pivot=new THREE.Group();pivot.name='Bastion debris';pivot.position.copy(at);scene.add(pivot);pivot.updateMatrixWorld(true);pivot.attach(node);
   const away=at.clone().sub(center).setY(0);if(away.lengthSq()<.01)away.set(Math.random()-.5,0,Math.random()-.5);away.normalize().applyAxisAngle(V(0,1,0),(Math.random()-.5)*.7);
   const velocity=away.multiplyScalar(rand(c.speed)*heavy).setY(rand(c.lift)*(.55+.45*heavy));
   const spin=V(Math.random()-.5,Math.random()-.5,Math.random()-.5).normalize().multiplyScalar(c.spin*(.5+Math.random()*.5)*heavy);
   return{node,pivot,size,max,volume:size.x*size.y*size.z,rest:Math.max(.25,Math.min(size.x,size.y,size.z)*.42),velocity,spin,bounces:0,settled:false,smoke:null};});
  // The biggest pieces smoke once they are down; the hull remains smoke straight away.
  const ranked=[...this.pieces].sort((a,b)=>b.volume-a.volume);ranked.slice(0,c.crashBlasts).forEach(p=>p.crashes=true);
  for(const p of ranked.slice(0,c.smokePieces)){p.smoke={position:p.pivot.position.clone(),quaternion:new THREE.Quaternion()};onWreck({body:p.smoke,size:[p.size.x,Math.max(1.5,p.size.y),p.size.z].map(v=>Math.min(v,10)),grounded:true});this.stats.smoke++;}
  this.hull=[];const hull=[this.model.torso,this.model.deck,...this.model.legs].slice(0,c.hullSmoke);
  for(const node of hull){const body={position:node.getWorldPosition(V()),quaternion:new THREE.Quaternion(),node};this.hull.push(body);onWreck({body,size:[8,4,8],grounded:true});this.stats.smoke++;}
 }
 // Returns crash points (big pieces hitting the street) for blast effects.
 update(dt){
  if(!this.active)return[];const c=this.config,crashes=[],q=new THREE.Quaternion();this.stepBlast(dt);
  for(const body of this.hull)body.node.getWorldPosition(body.position);
  for(const p of this.pieces){
   if(p.smoke)p.smoke.position.copy(p.pivot.position);if(p.settled)continue;
   p.velocity.y-=c.gravity*dt;p.pivot.position.addScaledVector(p.velocity,dt);
   const w=p.spin.length();if(w>1e-4){q.setFromAxisAngle(p.spin.clone().multiplyScalar(1/w),w*dt);p.pivot.quaternion.premultiply(q);}
   const floor=this.groundY+p.rest;
   if(p.pivot.position.y<=floor&&p.velocity.y<0){p.pivot.position.y=floor;
    if(!p.bounces){this.stats.landed++;if(p.crashes&&p.max>=c.crashSize){crashes.push(p.pivot.position.clone().setY(this.groundY+1));this.stats.crashes++;}
}
    p.bounces++;p.velocity.y=-p.velocity.y*c.bounce;p.velocity.x*=c.friction;p.velocity.z*=c.friction;p.spin.multiplyScalar(.45);
    if(Math.abs(p.velocity.y)<c.settleSpeed||p.bounces>=3){p.settled=true;p.velocity.set(0,0,0);p.spin.set(0,0,0);}}
   p.pivot.updateMatrixWorld(true);
  }
  return crashes;
 }
 stepBlast(dt){if(!this.blast.visible)return;const F=this.config.fireball,t=this.blastAge+=dt,ease=x=>1-(1-Math.min(1,Math.max(0,x)))**3;
  const f=t/F.flash,r=t/F.ring;this.flash.position.copy(this.blastAt);this.flash.visible=f<1;this.flash.scale.setScalar(F.flashRadius*(.35+.65*ease(f)));this.flash.material.opacity=1-Math.min(1,f);
  this.ring.visible=r<1;this.ring.position.copy(this.ringAt);this.ring.scale.setScalar(2+F.ringRadius*ease(r));this.ring.material.opacity=.85*(1-Math.min(1,r));
  let alive=f<1||r<1;
  for(const p of this.puffs){const k=(t-p.delay)/p.life;p.mesh.visible=k>0&&k<1;if(!p.mesh.visible){alive||=k<=0;continue;}alive=true;
   p.mesh.position.copy(p.at).addScaledVector(p.drift,ease(k)*1.2);p.mesh.scale.setScalar(p.radius*(.3+.7*ease(k*1.4)));p.mesh.rotation.y+=dt*.3;
   if(p.kind==='fire'){p.mesh.material.opacity=.95*(1-k)**1.3;p.mesh.material.color.setRGB(1,.85-.6*k,.45-.42*Math.min(1,k*1.5));}
   else p.mesh.material.opacity=F.smoke.opacity*Math.sin(Math.PI*k)**.8;}
  if(!alive)this.blast.visible=false;}
 smokeBodies(){return[...this.hull,...this.pieces.map(p=>p.smoke).filter(Boolean)];}
 hide(){for(const p of this.pieces)p.pivot.visible=false;this.blast.visible=false;}
 // Put every piece back on its parent in its rest transform.
 restore(){
  for(const p of this.pieces)p.pivot.removeFromParent();this.blast.removeFromParent();this.blast.visible=false;this.blastAge=Infinity;
  for(const r of this.rest){r.parent.add(r.node);r.node.position.copy(r.position);r.node.quaternion.copy(r.quaternion);r.node.scale.copy(r.scale);r.node.visible=r.visible;}
  this.pieces=[];this.hull=[];this.active=false;this.model.root.updateMatrixWorld(true);
 }
 diagnostics(){const flying=this.pieces.filter(p=>!p.settled).length;return{active:this.active,pieces:this.pieces.length||this.nodes.length,flying,settled:this.pieces.length-flying,
  farthest:+Math.max(0,...this.pieces.map(p=>Math.hypot(p.pivot.position.x-(this.model.root.position.x),p.pivot.position.z-this.model.root.position.z))).toFixed(1),...this.stats};}
}
