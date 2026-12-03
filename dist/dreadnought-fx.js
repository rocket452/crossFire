import * as THREE from './vendor/three.module.js';
import {TitanFX} from './titan-fx.js?v=489';
import {glowBillboard} from './lightning-kit.js?v=451';
import {buildCyberMissileModel} from './cyber-missile-model.js?v=338';
// DREADNOUGHT effects. TitanFX supplies the explosion/smoke/spark kit, ground decals and the beam pieces (sheath,
// core, charge bloom, sight line) for the keel ion cannon; this adds magenta turret bolts, VLS micro-missiles
// with exhaust glows, photon torpedoes (glowing orbs that shed a sparkling trail) and gatling tracers.
const UP=new THREE.Vector3(0,1,0);
export const DREADNOUGHT_FX=Object.freeze({bolt:'#ffc2e6',boltGlow:'#ff2a9a',exhaust:'#ff5ab4',beam:'#ff3fd8',torpedo:'#fff0fa',torpedoGlow:'#ff2a9a',torpedoHalo:'#b31aff',tracer:'#ff2a2a'});
export class DreadnoughtFX {
 constructor(scene){
  this.base=new TitanFX(scene);this.kit=this.base.kit;this.group=this.base.group;this.time=0;
  // Photon torpedoes: a hot core inside a magenta glow and a wide violet halo, both pulsing.
  this.bolts=Array.from({length:12},()=>{
   const g=new THREE.Group();g.visible=false;
   const body=new THREE.Mesh(new THREE.IcosahedronGeometry(.75,1),new THREE.MeshBasicMaterial({color:DREADNOUGHT_FX.torpedo,toneMapped:false}));
   const glow=glowBillboard(DREADNOUGHT_FX.torpedoGlow,8);glow.scale.setScalar(6);const halo=glowBillboard(DREADNOUGHT_FX.torpedoHalo,7);halo.scale.setScalar(11);halo.material.uniforms.opacity.value=.55;
   body.frustumCulled=false;g.add(body,glow,halo);this.group.add(g);return{group:g,body,glow,halo,trailAt:0};
  });
  // Gatling tracers: thin bright streaks.
  this.tracers=Array.from({length:48},()=>{const m=new THREE.Mesh(new THREE.CylinderGeometry(.13,.13,2.4,6),new THREE.MeshBasicMaterial({color:DREADNOUGHT_FX.tracer,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,toneMapped:false}));
   m.visible=false;m.frustumCulled=false;this.group.add(m);return m;});
  this.missiles=Array.from({length:14},()=>{
   const g=new THREE.Group();g.visible=false;const model=buildCyberMissileModel();model.scale.setScalar(1.25);g.add(model);
   const glow=glowBillboard(DREADNOUGHT_FX.exhaust,8);glow.position.z=-1.3;glow.scale.setScalar(2.6);g.add(glow);this.group.add(g);return{group:g,glow};
  });
 }
 setEnabled(on){this.base.setEnabled(on);}
 clear(){this.base.clear();for(const b of this.bolts)b.group.visible=false;for(const m of this.missiles)m.group.visible=false;for(const t of this.tracers)t.visible=false;}
 // ---- turret bolts ------------------------------------------------------------
 bolt(){return this.bolts.find(b=>!b.group.visible)||null;}
 placeBolt(art,position,direction){
  art.group.visible=true;art.group.position.copy(position);const pulse=1+.15*Math.sin(this.time*31+art.body.id);art.glow.scale.setScalar(6*pulse);art.halo.scale.setScalar(11/pulse);art.body.rotation.set(this.time*5,this.time*7,0);
  if(this.time>=art.trailAt){art.trailAt=this.time+.06;this.kit.kit.glow(position.clone().addScaledVector(direction,-1.2),{size:3.2,life:.4,color:new THREE.Color(DREADNOUGHT_FX.torpedoGlow),peak:.55});}
 }
 tracer(){return this.tracers.find(t=>!t.visible)||null;}
 placeTracer(mesh,position,direction){mesh.visible=true;mesh.position.copy(position);mesh.quaternion.setFromUnitVectors(UP,direction);}
 muzzle(position,size=2.4){this.kit.kit.glow(position,{size,life:.1,color:new THREE.Color(DREADNOUGHT_FX.bolt),peak:.9});}
 // ---- missiles --------------------------------------------------------------------
 missile(){return this.missiles.find(m=>!m.group.visible)||null;}
 placeMissile(art,position,direction){
  art.group.visible=true;art.group.position.copy(position);art.group.quaternion.setFromUnitVectors(new THREE.Vector3(0,0,1),direction);
  art.glow.scale.setScalar(2.2+Math.random()*.8);
  if(Math.random()<.5)this.kit.puff(art.group.localToWorld(new THREE.Vector3(0,0,-1.6)),.9,.45,.5);
 }
 // ---- keel ion cannon (TitanFX's chest-beam pieces) ------------------------------------
 setCharge(point,level){this.base.setCharge(point,level);}
 setSight(from,to){this.base.setSight(from,to);}
 setBeam(from,to,fade,radius){this.base.setBeam(from,to,fade,radius);}
 setRing(center,radius,height,opacity){this.base.setRing(center,radius,height,opacity);}
 explosion(point,radius,o){this.kit.explosion(point,radius,o);}
 update(dt){this.time+=dt;this.base.update(dt);}
}
