import * as THREE from './vendor/three.module.js';
import {TitanFX} from './titan-fx.js?v=r353x';
import {glowBillboard} from './lightning-kit.js?v=r353x';
import {buildCyberMissileModel} from './cyber-missile-model.js?v=338';
import {sfx} from './sfx.js?v=r353x';
import {perfTradeoffs} from './perf-tradeoffs.js?v=r353x';
// DREADNOUGHT effects. TitanFX supplies the explosion/smoke/spark kit, ground decals and the beam pieces (sheath,
// core, charge bloom, sight line) for the keel ion cannon; this adds magenta turret bolts, VLS micro-missiles
// with exhaust glows, photon torpedoes (glowing orbs that shed a sparkling trail) and gatling tracers.
const UP=new THREE.Vector3(0,1,0);
export const DREADNOUGHT_FX=Object.freeze({bolt:'#ffc2e6',boltGlow:'#ff2a9a',exhaust:'#ff5ab4',beam:'#ff3fd8',torpedo:'#fff0fa',torpedoGlow:'#ff2a9a',torpedoHalo:'#b31aff',tracer:'#ff2a2a'});
export class DreadnoughtFX {
 constructor(scene){
  this.base=new TitanFX(scene);this.kit=this.base.kit;this.group=this.base.group;this.time=0;
  // Performance switch 6 (smaller Dreadnought FX): half the sparks here, and half the smoke pool below.
  this.kit.kit.sparkScale=()=>perfTradeoffs.dreadnoughtFx?.5:1;
  // Wreck smoke: soft dark puffs (normal blending, so they read as smoke, not as glare) that drift up and thin out.
  const c=typeof document!=='undefined'?document.createElement('canvas'):null;let tex=null;
  if(c){c.width=c.height=64;const g=c.getContext('2d'),r=g.createRadialGradient(32,32,2,32,32,32);r.addColorStop(0,'rgba(255,255,255,.95)');r.addColorStop(.55,'rgba(255,255,255,.45)');r.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=r;g.fillRect(0,0,64,64);tex=new THREE.CanvasTexture(c);}
  this.smokes=Array.from({length:220},()=>{const m=new THREE.Sprite(new THREE.SpriteMaterial({map:tex,color:0x4a4541,transparent:true,depthWrite:false,opacity:0}));m.visible=false;m.renderOrder=6;this.group.add(m);return {mesh:m,age:0,life:1,size:1,rise:2,drift:new THREE.Vector3()};});this.smokeCursor=0;
  // Photon torpedoes: a hot core inside a magenta glow and a wide violet halo, both pulsing.
  this.bolts=Array.from({length:12},()=>{
   const g=new THREE.Group();g.visible=false;
   const body=new THREE.Mesh(new THREE.IcosahedronGeometry(.75,1),new THREE.MeshBasicMaterial({color:DREADNOUGHT_FX.torpedo,toneMapped:false}));
   const glow=glowBillboard(DREADNOUGHT_FX.torpedoGlow,8);glow.scale.setScalar(6);const halo=glowBillboard(DREADNOUGHT_FX.torpedoHalo,7);halo.scale.setScalar(11);halo.material.uniforms.opacity.value=.55;
   body.frustumCulled=false;g.add(body,glow,halo);this.group.add(g);return{group:g,body,glow,halo,trailAt:0};
  });
  // Gatling tracers: thin bright streaks.
  const tracerGeometry=new THREE.CylinderGeometry(.13,.13,2.4,6);this.tracers=Array.from({length:48},()=>{const m=new THREE.Mesh(tracerGeometry,new THREE.MeshBasicMaterial({color:DREADNOUGHT_FX.tracer,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,toneMapped:false}));
   m.visible=false;m.frustumCulled=false;this.group.add(m);return m;});
  this.missiles=Array.from({length:14},()=>{
   const g=new THREE.Group();g.visible=false;const model=buildCyberMissileModel();model.scale.set(1.25,1.25,2);g.add(model);
   const trim=new THREE.MeshBasicMaterial({color:DREADNOUGHT_FX.boltGlow,toneMapped:false});
   for(const z of[-.45,.85]){const band=new THREE.Mesh(new THREE.TorusGeometry(.72,.09,6,18),trim);band.rotation.x=Math.PI/2;band.position.z=z;g.add(band);}
   const exhaust=new THREE.Mesh(new THREE.ConeGeometry(.82,1,12,2,true),new THREE.MeshBasicMaterial({color:DREADNOUGHT_FX.exhaust,transparent:true,opacity:.82,depthWrite:false,side:THREE.DoubleSide,blending:THREE.AdditiveBlending,toneMapped:false}));exhaust.quaternion.setFromUnitVectors(UP,new THREE.Vector3(0,0,-1));exhaust.position.z=-2.1;exhaust.scale.set(1,4.8,1);g.add(exhaust);
   const core=new THREE.Mesh(new THREE.ConeGeometry(.38,1,10,2,true),new THREE.MeshBasicMaterial({color:'#fff0fa',transparent:true,opacity:.94,depthWrite:false,side:THREE.DoubleSide,blending:THREE.AdditiveBlending,toneMapped:false}));core.quaternion.copy(exhaust.quaternion);core.position.z=-1.8;core.scale.set(1,3.2,1);g.add(core);
   const glow=glowBillboard(DREADNOUGHT_FX.exhaust,8);glow.position.z=-1.6;glow.scale.setScalar(3.4);g.add(glow);this.group.add(g);return{group:g,glow,exhaust,core};
  });
 }
 setEnabled(on){this.base.setEnabled(on);}
 clear(){this.base.clear();for(const b of this.bolts)b.group.visible=false;for(const m of this.missiles)m.group.visible=false;for(const t of this.tracers)t.visible=false;for(const p of this.smokes)p.mesh.visible=false;}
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
  const pulse=.88+.12*Math.sin(this.time*42+art.group.id);art.glow.scale.setScalar((3.1+Math.random()*.55)*pulse);
  art.exhaust.scale.y=4.4+Math.sin(this.time*37+art.group.id)*.55;art.core.scale.y=3.1+Math.sin(this.time*51+art.group.id)*.3;
  if(Math.random()<.65)this.kit.puff(art.group.localToWorld(new THREE.Vector3(0,0,-2.1)),1.05,.48,.6);
 }
 // ---- keel ion cannon (TitanFX's chest-beam pieces) ------------------------------------
 setCharge(point,level){this.base.setCharge(point,level);}
 setSight(from,to){this.base.setSight(from,to);}
 setBeam(from,to,fade,radius){this.base.setBeam(from,to,fade,radius);}
 setRing(center,radius,height,opacity){this.base.setRing(center,radius,height,opacity);}
 explosion(point,radius,o){this.kit.explosion(point,radius,o);
  // Small bursts crack, big ones boom (and rumble).
  if(radius>=9)sfx.play('lowFrequency_explosion',{at:point,volume:Math.min(1.5,.6+radius/20),rate:Math.max(.6,1.2-radius/40)});
  else if(radius>=2)sfx.play('explosionCrunch',{at:point,volume:Math.min(1.4,.5+radius/10),rate:Math.max(.55,1.3-radius/12)});}
 // Weapon destruction: a white-hot flash, a fireball, a ring of fire racing outward, a spray of sparks and a burst of black smoke.
 // `size` is the fireball radius in metres; it is readable from the ground at ~100 m.
 weaponBlast(p,size=4){
  const k=this.kit.kit,c=n=>new THREE.Color(n);
  k.glow(p,{size:size*2.6,life:.14,grow:.4,color:c('#ffffff'),peak:1});
  k.glow(p,{size:size*4.2,life:.45,grow:1.6,color:c('#ffb23a'),peak:.9});
  k.glow(p,{size:size*6.5,life:.7,grow:.9,color:c('#ff4a1a'),peak:.55});
  this.kit.explosion(p,size*1.5,{ground:false});
  for(let i=0;i<6;i++){const a=i/6*Math.PI*2,o=new THREE.Vector3(Math.cos(a)*size*.7,(Math.random()-.3)*size*.5,Math.sin(a)*size*.7);k.glow(p.clone().add(o),{size:size*1.8,life:.5,grow:1.4,color:c('#ff8a2a'),peak:.8});}
  k.spark(p,70,size*4.5,size*1.4,{life:1.1,lifeSpread:.5,size:.2,sizeSpread:.2,gravity:14});
  for(let i=0;i<3;i++)this.smoke(p.clone().add(new THREE.Vector3((Math.random()-.5)*size,(Math.random()-.2)*size*.8,(Math.random()-.5)*size)),size*.9+Math.random()*size*.5,2.2+Math.random()*1.2,2+Math.random()*2.5);
  this.kit.flash(p,1);
 }
 // A dark smoke puff at `position`: `size` m wide when fresh, growing as it rises over `life` seconds.
 smoke(position,size=1.4,life=2.4,rise=2.6){const pool=perfTradeoffs.dreadnoughtFx?this.smokes.length>>1:this.smokes.length;if(this.smokeCursor>=pool)this.smokeCursor=0;const p=this.smokes[this.smokeCursor];this.smokeCursor=(this.smokeCursor+1)%pool;p.mesh.visible=true;p.mesh.position.copy(position);p.age=0;p.life=life;p.size=size;p.rise=rise*.6;p.lift=rise*.5;p.drift.set((Math.random()-.5)*.25,0,(Math.random()-.5)*.25);} // smoke starts slowly and is carried upward ever faster (a rising column, not a spreading haze)
 update(dt){this.time+=dt;this.base.update(dt);for(const p of this.smokes){if(!p.mesh.visible)continue;p.age+=dt;const k=p.age/p.life;if(k>=1){p.mesh.visible=false;continue;}p.rise+=p.lift*dt;p.mesh.position.y+=p.rise*dt;p.mesh.position.addScaledVector(p.drift,dt);p.mesh.scale.setScalar(p.size*(1+k*2.2));p.mesh.material.opacity=Math.min(1,k*8)*(1-k)*.7;}}
}
