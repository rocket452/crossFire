import * as THREE from './vendor/three.module.js';
// Health pickups: defeated enemies may drop a glowing green orb that restores the hero's health.
// Performance: a fixed pool of 16 orbs drawn as two InstancedMesh objects (core + soft halo), so the whole system is
// two draw calls and zero lights/shadows no matter how many drop. Nothing is allocated per frame, nothing updates while
// no orb is out, and a full pool recycles its oldest orb instead of growing.
export const HEALTH_PICKUPS=Object.freeze({
 heal:{small:15,large:45},          // hero health restored (the hero has 120)
 radius:{small:.3,large:.62},       // orb size in metres
 collect:{small:2.1,large:2.7},     // walk within this distance to take it
 magnetRange:6,magnetSpeed:15,      // settled orbs drift to a nearby hero
 lifetime:30,blinkSeconds:5,maxActive:16,
 // chance: an enemy of this tier drops anything; large: of the drops, the share that is the big orb.
 drops:{street:{chance:.10,large:0},drone:{chance:.12,large:.05},skitter:{chance:.18,large:.12},elite:{chance:.55,large:.45},miniboss:{chance:1,large:.8},boss:{chance:1,large:1}}
});
const C=HEALTH_PICKUPS,GRAVITY=18;
export class HealthPickups{
 constructor(scene,{random=Math.random,groundHeight=()=>0}={}){
  this.random=random;this.groundHeight=groundHeight;this.chanceScale=1;this.healScale=1;this.collected={small:0,large:0};this.spawned=0;
  const geo=new THREE.IcosahedronGeometry(1,2);
  this.core=new THREE.InstancedMesh(geo,new THREE.MeshBasicMaterial({color:'#5cff86',toneMapped:false}),C.maxActive);
  // Soft glow: a larger sphere whose alpha falls off toward its rim (bright centre, no hard edge), additive and unlit.
  const glow=new THREE.ShaderMaterial({transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,uniforms:{color:{value:new THREE.Color('#2dff6e')}},
   vertexShader:'varying float a;void main(){vec4 mv=modelViewMatrix*instanceMatrix*vec4(position,1.);vec3 n=normalize(mat3(modelViewMatrix)*mat3(instanceMatrix)*normal);a=pow(max(dot(n,normalize(-mv.xyz)),0.),2.4);gl_Position=projectionMatrix*mv;}',
   fragmentShader:'uniform vec3 color;varying float a;void main(){gl_FragColor=vec4(color*1.4,a*.8);}'});
  this.halo=new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1,2),glow,C.maxActive);
  for(const m of [this.core,this.halo]){m.frustumCulled=false;m.castShadow=m.receiveShadow=false;m.count=0;m.visible=false;m.name='Health pickups';m.renderOrder=3;scene.add(m);}
  this.items=Array.from({length:C.maxActive},()=>({active:false,x:0,y:0,z:0,vy:0,age:0,large:false,floor:0,settled:false,phase:0}));
  this.matrix=new THREE.Matrix4();this.active=0;
 }
 reset(){for(const it of this.items)it.active=false;this.active=0;this.core.count=this.halo.count=0;this.core.visible=this.halo.visible=false;this.collected.small=this.collected.large=0;this.spawned=0;}
 // Rolls the drop table for an enemy tier. Returns the orb size dropped ('small'|'large') or null.
 roll(tier){const d=C.drops[tier];if(!d||this.random()>=Math.min(1,d.chance*this.chanceScale))return null;return this.random()<d.large?'large':'small';}
 drop(tier,position){const size=this.roll(tier);if(size)this.spawn(position,size==='large');return size;}
 spawn(position,large){
  let it=this.items.find(i=>!i.active);
  if(!it)it=this.items.reduce((a,b)=>b.age>a.age?b:a); // recycle the oldest
  const floor=Math.max(this.groundHeight(position.x,position.z)||0,0)+C.radius[large?'large':'small']+.25;
  Object.assign(it,{active:true,x:position.x,y:Math.max(position.y,floor),z:position.z,vy:large?7:5.5,age:0,large,floor,settled:false,phase:this.random()*6.28});
  this.spawned++;return it;
 }
 // `hero`: a position (Vector3-like); `onCollect(amount,large,item)` applies the heal. Returns the number collected.
 update(dt,hero,onCollect){
  let top=0,taken=0;
  for(let i=0;i<this.items.length;i++){
   const it=this.items[i];if(!it.active)continue;
   it.age+=dt;if(it.age>=C.lifetime){it.active=false;continue;}
   const size=it.large?'large':'small';
   if(!it.settled){it.vy-=GRAVITY*dt;it.y+=it.vy*dt;if(it.y<=it.floor){it.y=it.floor;if(Math.abs(it.vy)>2.2)it.vy*=-.38;else{it.vy=0;it.settled=true;}}}
   if(hero){
    const dx=hero.x-it.x,dy=hero.y+1-it.y,dz=hero.z-it.z,d=Math.hypot(dx,dy,dz);
    if(d<C[('collect')][size]){it.active=false;taken++;this.collected[size]++;onCollect?.(C.heal[size]*this.healScale,it.large,it);continue;}
    if(it.settled&&d<C.magnetRange){const k=Math.min(d,C.magnetSpeed*(1.2-d/C.magnetRange)*dt)/d;it.x+=dx*k;it.y+=dy*k*.6;it.z+=dz*k;}
   }
   top=i+1;
  }
  this.active=this.items.reduce((n,i)=>n+(i.active?1:0),0);
  if(!this.active){this.core.count=this.halo.count=0;this.core.visible=this.halo.visible=false;return taken;}
  const m=this.matrix;
  for(let i=0;i<top;i++){
   const it=this.items[i];
   if(!it.active){m.makeScale(0,0,0);this.core.setMatrixAt(i,m);this.halo.setMatrixAt(i,m);continue;}
   const r=C.radius[it.large?'large':'small'],t=it.age,pulse=1+.1*Math.sin(t*6+it.phase),blink=C.lifetime-t<C.blinkSeconds&&Math.floor(t*6)%2===0?.35:1;
   const y=it.y+(it.settled?.14*Math.sin(t*2.6+it.phase):0),s=r*pulse*blink;
   m.set(s,0,0,it.x,0,s,0,y,0,0,s,it.z,0,0,0,1);this.core.setMatrixAt(i,m);
   const h=s*2.4*(1+.12*Math.sin(t*4+it.phase));m.set(h,0,0,it.x,0,h,0,y,0,0,h,it.z,0,0,0,1);this.halo.setMatrixAt(i,m);
  }
  this.core.count=this.halo.count=top;this.core.visible=this.halo.visible=true;
  this.core.instanceMatrix.needsUpdate=this.halo.instanceMatrix.needsUpdate=true;
  return taken;
 }
 diagnostics(){return{active:this.active,spawned:this.spawned,collected:{...this.collected},drawCalls:2,capacity:C.maxActive};}
}
