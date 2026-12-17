import {WeldElectrifyFX} from './weld-electrify-fx.js?v=r378x';
import * as THREE from './vendor/three.module.js';
import {LightningKit,Arc,glowBillboard,CYAN,WHITE} from './lightning-kit.js?v=r378x';
const MOLTEN=new THREE.Color('#ff9a2a'),HOTSPOT=new THREE.Color('#ffe0a0');
export const WELDING_BEAM=Object.freeze({range:6,damagePerSecond:600,drainPerSecond:17.5,stun:.2,radius:.16,pulseRate:20,coneHalfAngle:.4});
const CONE_EDGE_RAYS=8;
// Cone sampling pattern: the centre, an inner ring and an outer rim ring. `angle` is in units of .4 rad (scaled by coneHalfAngle).
function coneRays(){const r=[{angle:0,phi:0}];for(let i=0;i<4;i++)r.push({angle:.5*.4,phi:i/4*Math.PI*2+Math.PI/4});for(let i=0;i<CONE_EDGE_RAYS;i++)r.push({angle:.4,phi:i/CONE_EDGE_RAYS*Math.PI*2,edge:i});return r;}
// Sample the reticle with the same thickness as the live beam.
export function weldAimPoint(camera,sight,trace){
 const far=camera.clone().addScaledVector(sight,100);
 const hit=trace(camera,far,WELDING_BEAM.radius);
 if(!hit)return far;
 const point=new THREE.Vector3().copy(hit.point);
 if(hit.unit)point.addScaledVector(sight,WELDING_BEAM.radius*.5);
 return point;
}
// Shock stun rules: bosses are never stunned; minibosses only briefly (miniStun seconds) and then not again until miniCooldown seconds pass;
// every other robot keeps the short per-pulse stun. Bosses are recognised by class (`bosses` adds live instances).
export const SHOCK_STUN=Object.freeze({miniStun:.4,miniCooldown:6,bossClasses:['SiegeWalker','Bastion','Dreadnought','Argus'],miniBossClasses:['AstraRonin','Pyroclast','TitanBoss','AssaultSentinel']});
const miniReady=new WeakMap();
export function weldStun(hit,damage,bosses=[],time=globalThis.performance?.now()/1000||0,scale=1){
 const u=hit?.unit,e=u?.entity;if(!(damage>0)||u?.kind!=='robot'||!u.alive||!e||bosses.includes(e)||!e.stun)return false;
 const name=e.constructor?.name;if(SHOCK_STUN.bossClasses.includes(name))return false;
 if(SHOCK_STUN.miniBossClasses.includes(name)){if(time<(miniReady.get(e)??-Infinity))return false;miniReady.set(e,time+SHOCK_STUN.miniCooldown);e.stun(SHOCK_STUN.miniStun*scale);return true;}
 e.stun(WELDING_BEAM.stun*scale);return true;
}
export class RunnerWelder {
 constructor(scene){this.electrify=new WeldElectrifyFX(scene);this.root=new THREE.Group();this.root.name='Volt welding beam';scene.add(this.root);const mat=(color,opacity=1)=>new THREE.MeshBasicMaterial({color,transparent:opacity<1,opacity,depthWrite:false,toneMapped:false,blending:THREE.AdditiveBlending});const coneGeo=new THREE.ConeGeometry(1,1,24,1,true);this.core=new THREE.Mesh(coneGeo,mat('#e8ffff',.1));this.glow=new THREE.Mesh(coneGeo,mat('#32bfff',.16));for(const m of[this.core,this.glow])m.material.side=THREE.DoubleSide;this.tip=new THREE.Mesh(new THREE.IcosahedronGeometry(1,1),mat('#e8ffff'));this.halo=new THREE.Mesh(this.tip.geometry,mat('#36cdff',.25));this.sparks=new THREE.InstancedMesh(new THREE.CylinderGeometry(1,1,1,4),mat('#ffe6a8'),24);this.sparks.frustumCulled=false;this.root.add(this.core,this.glow,this.tip,this.halo,this.sparks);for(const m of [this.core,this.glow,this.tip,this.halo,this.sparks])m.visible=false;this.dummy=new THREE.Object3D();this.up=new THREE.Vector3(0,1,0);
  // Torch visuals: a short cone of crackling electricity (a bright central arc plus arcs racing out to the cone's rim), a white-hot contact point and molten spray.
  this.fx=new THREE.Group();this.fx.name='Volt welding torch';scene.add(this.fx);
  this.kit=new LightningKit(this.fx,{arcs:22,glows:6,sparks:260,sparkColor:new THREE.Color(1,.5,.12)});
  this.beam=new Arc(this.fx,24);this.wraps=Array.from({length:CONE_EDGE_RAYS},()=>new Arc(this.fx,20));this.rays=coneRays();this.hitPoints=[];this.coneClock=0;
  this.muzzle=glowBillboard('#7fe6ff',8);this.hotCore=glowBillboard(HOTSPOT,9);this.hotHalo=glowBillboard('#2fb8ff',7);this.molten=glowBillboard(MOLTEN,8);
  for(const g of [this.muzzle,this.hotCore,this.hotHalo,this.molten]){g.material.depthTest=false;g.visible=false;this.fx.add(g);}
  // The ball of electricity held between both hands: a white-hot core in a pulsing blue shell, with arcs crawling over it and flung out into the cone.
  this.ball=new THREE.Group();this.ball.name='Volt shock ball';this.ballCore=new THREE.Mesh(new THREE.IcosahedronGeometry(1,2),mat('#ffffff'));this.ballShell=new THREE.Mesh(new THREE.IcosahedronGeometry(1,2),mat('#36cdff',.4));this.ballHaze=new THREE.Mesh(new THREE.IcosahedronGeometry(1,1),mat('#7fe6ff',.14));this.ball.add(this.ballCore,this.ballShell,this.ballHaze);this.ball.visible=false;this.fx.add(this.ball);this.fanClock=0;this.fanTargets=this.wraps.map(()=>null);
  this.sprayClock=0;this.arcClock=0;this.reset();}
 reset(){this.electrify.clear();this.kit?.clear();this.activations=0;this.hits=0;this.damage=0;this.secondsFired=0;this.lastHit=null;this.cancel();}
 cancel(){this.active=false;if(this.core)this.core.visible=this.glow.visible=false;this.damageSeconds=0;this.sparks.count=0;this.beamOn=false;if(this.ball)this.ball.visible=false;this.beam?.hide();this.wraps?.forEach(a=>a.hide());for(const g of [this.muzzle,this.hotCore,this.hotHalo,this.molten])if(g)g.visible=false;this.root.visible=false;}
 step(dt,requested,energy){if(!requested||!(dt>0)||!energy.beamReady){this.cancel();return;}const seconds=energy.drainBeam(dt*WELDING_BEAM.drainPerSecond)/WELDING_BEAM.drainPerSecond;if(!this.active&&seconds>0)this.activations++;this.active=seconds>0;this.damageSeconds=seconds;this.secondsFired+=seconds;}
 update(dt,time,{from,direction,trace,onHit}){this.electrify.update(dt,time);this.kit.step(Math.max(0,dt));if(!this.active){this.cancel();return;}const c=WELDING_BEAM,dir=direction.clone().normalize(),far=from.clone().addScaledVector(dir,c.range),hit=trace(from,far,c.radius),end=hit?new THREE.Vector3().copy(hit.point):far;this.lastHit=hit?.unit?.id||hit?.kind||null;
  // The cone: sample rays across its width. Only units and missiles are damaged by the rim; cover and terrain are hit by the centre ray alone.
  const edges=this.edges||(this.edges=Array.from({length:CONE_EDGE_RAYS},()=>({end:new THREE.Vector3()}))),seen=new Set(),victims=[];this.hitPoints.length=0;
  if(hit){victims.push(hit);seen.add(hit.unit||hit.missile||hit);if(hit.unit||hit.missile)this.hitPoints.push(new THREE.Vector3().copy(hit.point));}
  const up=Math.abs(dir.y)>.98?new THREE.Vector3(1,0,0):new THREE.Vector3(0,1,0),u=up.clone().cross(dir).normalize(),w=dir.clone().cross(u),rd=new THREE.Vector3();
  this.rays.forEach((r,i)=>{const sa=Math.sin(r.angle*c.coneHalfAngle/.4),ca=Math.cos(r.angle*c.coneHalfAngle/.4);rd.copy(dir).multiplyScalar(ca).addScaledVector(u,Math.cos(r.phi)*sa).addScaledVector(w,Math.sin(r.phi)*sa);const rayFar=from.clone().addScaledVector(rd,c.range),h=trace(from,rayFar,c.radius);if(r.edge!==undefined)edges[r.edge].end.copy(h?h.point:rayFar);if(!h||!(h.unit||h.missile)||seen.has(h.unit||h.missile))return;seen.add(h.unit||h.missile);victims.push(h);this.hitPoints.push(new THREE.Vector3().copy(h.point));});
  if(this.damageSeconds>0)for(const h of victims){const result=onHit(h,c.damagePerSecond*this.damageSeconds)||{};this.damage+=result.damage||0;if(result.stunned){this.electrify.notify(h.unit,WELDING_BEAM.stun);this.electrify.update(0,time);}this.hits++;}
  this.damageSeconds=0;this.root.visible=true;const v=end.clone().sub(from),length=v.length(),q=new THREE.Quaternion().setFromUnitVectors(this.up,length>1e-8?v.clone().normalize():dir),pulse=.85+.15*Math.sin(time*c.pulseRate*Math.PI*2);const coneLen=hit&&!hit.unit?Math.max(.3,length):c.range,spread=Math.tan(c.coneHalfAngle);q.setFromUnitVectors(this.up,dir.clone().negate());for(const[m,k]of [[this.core,.55],[this.glow,1]]){m.position.copy(from).addScaledVector(dir,coneLen/2);m.quaternion.copy(q);m.scale.set(coneLen*spread*k*pulse,coneLen,coneLen*spread*k*pulse);}this.coneLen=coneLen;this.tip.position.copy(end);this.tip.scale.setScalar((hit?.unit?.kind==='robot'?.23:.12)*pulse);this.halo.position.copy(end);this.halo.scale.setScalar((hit?.unit?.kind==='robot'?.6:.22)*pulse);this.sparks.count=hit?24:0;
  for(let i=0;i<this.sparks.count;i++){const age=(time*3.2+i/24)%1,a=i*2.39996+Math.floor(time*20)*.3,radial=new THREE.Vector3(Math.cos(a),Math.sin(a),Math.sin(i*3.7)).normalize(),velocity=radial.multiplyScalar(3+i%4).addScaledVector(dir,-2),p=end.clone().addScaledVector(velocity,age*.22);p.y-=age*age*.5;this.dummy.position.copy(p);this.dummy.quaternion.setFromUnitVectors(this.up,velocity.normalize());this.dummy.scale.set(.018*(1-age),.12*(1-age),.018*(1-age));this.dummy.updateMatrix();this.sparks.setMatrixAt(i,this.dummy.matrix);}this.sparks.instanceMatrix.needsUpdate=true;
  this.drawTorch(dt,time,from,end,dir,hit);
 }
 drawTorch(dt,time,from,end,dir,hit){
  const flick=.85+.15*Math.sin(time*97)*Math.sin(time*41),robot=hit?.unit?.kind==='robot';
  for(const m of[this.core,this.glow])m.visible=false; // (the old translucent cone read as a flashlight; the damage cone is unchanged)
  const keep=(arc,a,b,options)=>{if(!this.beamOn){arc.fire(a,b,options);return;}const moved=arc.from.distanceToSquared(a)+arc.to.distanceToSquared(b)>.0025;arc.from.copy(a);arc.to.copy(b);arc.age=0;arc.life=1e9;if(moved)arc.reshape=0;arc.step(dt);};
  // A ball of electricity at the joined hands; arcs thrash out of it into a cone (re-aimed constantly, so the cone is felt rather than drawn).
  const len=this.coneLen||WELDING_BEAM.range,spread=Math.tan(WELDING_BEAM.coneHalfAngle),upv=Math.abs(dir.y)>.98?new THREE.Vector3(1,0,0):new THREE.Vector3(0,1,0),u=upv.clone().cross(dir).normalize(),w=dir.clone().cross(u);
  const coneDir=(out,k=1)=>{const a=Math.atan(spread)*1.15*Math.sqrt(Math.random())*k,ph=Math.random()*Math.PI*2,sa=Math.sin(a);return out.copy(dir).multiplyScalar(Math.cos(a)).addScaledVector(u,Math.cos(ph)*sa).addScaledVector(w,Math.sin(ph)*sa);};
  const pulse=.9+.1*Math.sin(time*61)+.08*Math.sin(time*23),R=.2*pulse;
  this.ball.visible=true;this.ball.position.copy(from);this.ballCore.scale.setScalar(R*.55);this.ballShell.scale.setScalar(R*(1.05+.12*Math.sin(time*47)));this.ballHaze.scale.setScalar(R*2.1);this.ball.rotation.set(time*3,time*4.3,time*2.1);
  this.ballShell.material.opacity=.32+.14*flick;this.ballHaze.material.opacity=.1+.06*flick;
  keep(this.beam,from,end,{life:1e9,width:.5,jag:.08,maxJag:.2,flicker:.05,coreWidth:1.1});
  this.beam.glow.material.uniforms.opacity.value=.55+.2*flick;this.beam.core.material.uniforms.opacity.value=.9;
  this.fanClock-=dt;const reroll=this.fanClock<=0;if(reroll)this.fanClock=.045;
  const tip=new THREE.Vector3(),rd=new THREE.Vector3();
  this.wraps.forEach((wr,i)=>{if(reroll||!this.fanTargets[i]){coneDir(rd);this.fanTargets[i]=from.clone().addScaledVector(rd,len*(.45+Math.random()*.55));}
   tip.copy(this.fanTargets[i]);keep(wr,from.clone().addScaledVector(dir,R*.6),tip,{life:1e9,width:.3,jag:.22,maxJag:.5,flicker:.09+(i%3)*.02});wr.glow.material.uniforms.opacity.value=.5*flick;wr.core.material.uniforms.opacity.value=.8;});
  this.beamOn=true;
  this.muzzle.visible=true;this.muzzle.position.copy(from);this.muzzle.scale.setScalar(1.9*pulse);this.muzzle.material.uniforms.opacity.value=.85;
  this.coneClock-=dt;if(this.coneClock<=0){this.coneClock=.02+Math.random()*.025;
   for(let k=0;k<3;k++){const a=new THREE.Vector3(Math.random()-.5,Math.random()-.5,Math.random()-.5).normalize(),b=a.clone().add(new THREE.Vector3(Math.random()-.5,Math.random()-.5,Math.random()-.5).multiplyScalar(1.1)).normalize();this.kit.arc(from.clone().addScaledVector(a,R*1.05),from.clone().addScaledVector(b,R*1.05),{life:.06,width:.45,jag:.1,maxJag:.15,flicker:.03});}
   for(let k=0;k<3;k++){coneDir(rd,.9);const t0=.1+Math.random()*.3,t1=Math.min(1,t0+.15+Math.random()*.4);this.kit.arc(from.clone().addScaledVector(rd,len*t0),from.clone().addScaledVector(coneDir(rd.clone(),1),len*t1),{life:.08,width:.38,jag:.35,maxJag:.5,flicker:.03});}
   this.kit.spark(from.clone().addScaledVector(dir,.3+Math.random()*len*.8),2,4.5,2.6,{life:.35,lifeSpread:.4,size:.09,sizeSpread:.08,gravity:5});}
  const contact=!!hit;
  for(const g of [this.hotCore,this.hotHalo,this.molten])g.visible=contact;
  // Every enemy caught in the cone sparks where the cone touches it.
  for(const p of this.hitPoints)if(Math.random()<dt*30){const d=new THREE.Vector3(Math.random()-.5,Math.random()-.5,Math.random()-.5).normalize();d.addScaledVector(dir,-.6).normalize();this.kit.arc(p,p.clone().addScaledVector(d,.4+Math.random()*.6),{life:.08,width:.45,jag:.4,maxJag:.3,flicker:.025});}
  if(!contact)return;
  const back=end.clone().addScaledVector(dir,-.05);
  this.hotCore.position.copy(back);this.hotCore.scale.setScalar((robot?1.05:.75)*flick);this.hotCore.material.uniforms.opacity.value=1;
  this.molten.position.copy(back);this.molten.scale.setScalar((robot?2.3:1.7)*(.9+.1*Math.sin(time*13)));this.molten.material.uniforms.opacity.value=.95;
  this.hotHalo.position.copy(back);this.hotHalo.scale.setScalar((robot?2.4:1.6)*flick);this.hotHalo.material.uniforms.opacity.value=.45;
  this.sprayClock+=dt;while(this.sprayClock>.016){this.sprayClock-=.016;this.kit.spark(back,robot?4:3,robot?7.5:6,3.4,{life:.42,lifeSpread:.45,size:.13,sizeSpread:.13,gravity:15});}
  this.arcClock-=dt;if(this.arcClock<=0){this.arcClock=.06+Math.random()*.07;const d=new THREE.Vector3(Math.random()-.5,Math.random()-.5,Math.random()-.5).normalize();d.addScaledVector(dir,-.6).normalize();
   this.kit.arc(back,back.clone().addScaledVector(d,.5+Math.random()*.7),{life:.08,width:.45,jag:.4,maxJag:.3,flicker:.025});}
 }
 diagnostics(){return{electrify:this.electrify.diagnostics(),active:this.active,activations:this.activations,hits:this.hits,damage:this.damage,secondsFired:this.secondsFired,lastHit:this.lastHit,range:WELDING_BEAM.range,damagePerSecond:WELDING_BEAM.damagePerSecond,drainPerSecond:WELDING_BEAM.drainPerSecond,stun:WELDING_BEAM.stun,sparks:this.sparks.count,visible:this.root.visible};}
}
