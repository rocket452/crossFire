import * as THREE from './vendor/three.module.js';

// One camera-facing quad per particle. Keep Three's map, fog, tone mapping
// and output conversion on both the HDR and direct-to-canvas paths.
export class ParticleBatch {
 constructor(parent,capacity,{map=null,color=0xffffff,additive=false,order=0}={}){
  const g=new THREE.InstancedBufferGeometry(),quad=new THREE.PlaneGeometry();
  g.index=quad.index;g.attributes=quad.attributes;
  const attribute=name=>{
   const a=new THREE.InstancedBufferAttribute(new Float32Array(capacity*4),4);
   g.setAttribute(name,a.setUsage(THREE.DynamicDrawUsage));return a;
  };
  this.offset=attribute('centerSize');
  this.color=attribute('color');
  this.axis=attribute('axisStretch');
  const mat=new THREE.MeshBasicMaterial({map,color,vertexColors:true,transparent:true,depthWrite:false,
   blending:additive?THREE.AdditiveBlending:THREE.NormalBlending});
  mat.onBeforeCompile=shader=>{
   shader.vertexShader='attribute vec4 centerSize, axisStretch;\n'+shader.vertexShader.replace('#include <project_vertex>',`
    vec4 mvPosition=modelViewMatrix*vec4(centerSize.xyz,1.);
    vec2 dir=(modelViewMatrix*vec4(axisStretch.xyz,0.)).xy;
    float len2=dot(dir,dir);
    dir=len2>.000001?dir*inversesqrt(len2):vec2(1.,0.);
    mvPosition.xy+=centerSize.w*(dir*position.x*axisStretch.w+vec2(-dir.y,dir.x)*position.y);
    gl_Position=projectionMatrix*mvPosition;`);
  };
  this.mesh=new THREE.Mesh(g,mat);this.mesh.renderOrder=order;this.mesh.frustumCulled=false;
  parent.add(this.mesh);this.count=0;this.flush();
 }
 add(p,size,alpha=1,r=1,g=1,b=1,axis=null,stretch=1){
  if(this.count>=this.offset.count)return;
  const i=this.count++;
  this.offset.setXYZW(i,p.x,p.y,p.z,size);
  this.color.setXYZW(i,r,g,b,alpha);
  this.axis.setXYZW(i,axis?.x??1,axis?.y??0,axis?.z??0,stretch);
 }
 flush(){
  const n=this.count;this.count=0;
  this.mesh.geometry.instanceCount=n;this.mesh.visible=n>0;
  if(n)for(const a of [this.offset,this.color,this.axis]){
   a.clearUpdateRanges();a.addUpdateRange(0,n*4);a.needsUpdate=true;
  }
 }
 dispose(){this.mesh.removeFromParent();this.mesh.geometry.dispose();this.mesh.material.dispose();}
}

// Small, reusable alpha masks. No canvas readback, random draws or per-frame noise.
const masks=new Map();
export function particleMask(kind){
 if(masks.has(kind))return masks.get(kind);
 const n=64,bytes=new Uint8Array(n*n*4);
 for(let i=0;i<n*n;i++){
  const x=(i%n+.5)*2/n-1,y=(Math.floor(i/n)+.5)*2/n-1,r=Math.hypot(x,y);
  let a;
  if(kind==='spark')a=Math.max(0,1-Math.abs(y)-Math.abs(x))**.6;
  else if(kind==='flash')a=Math.exp(-8*r*r)+.45*Math.exp(-45*Math.abs(y)-4*x*x);
  else{
   const noise=.09*Math.sin(8*x+3*y)*Math.cos(7*y-3*x)+.045*Math.sin(17*y+9*x);
   a=(1-THREE.MathUtils.smoothstep(r+noise,.1,.91))*(.86+noise);
  }
  bytes.set([255,255,255,Math.round(255*Math.min(1,a))],i*4);
 }
 const tex=new THREE.DataTexture(bytes,n,n);tex.magFilter=THREE.LinearFilter;
 tex.minFilter=THREE.LinearMipMapLinearFilter;tex.generateMipmaps=true;tex.needsUpdate=true;
 masks.set(kind,tex);return tex;
}

export class BattleParticles {
 constructor(scene){
  const smoke=particleMask('smoke');
  this.smoke=new ParticleBatch(scene,180,{map:smoke,color:'#716e77'});
  this.buildingSmoke=new ParticleBatch(scene,160,{map:smoke,color:'#393945'});
  this.flash=new ParticleBatch(scene,50,{map:particleMask('flash'),additive:true,order:2});
  this.spark=new ParticleBatch(scene,140,{map:particleMask('spark'),additive:true,order:3});
 }
 flush(){this.smoke.flush();this.buildingSmoke.flush();this.flash.flush();this.spark.flush();}
 update(particles,dt){
  // Pack newest first, as before, so overflow drops the oldest visuals.
  for(let i=particles.length-1;i>=0;i--){
   const p=particles[i];p.life-=dt;
   if(p.life<=0){particles.splice(i,1);continue;}
   p.p.addScaledVector(p.v,dt);
   const t=p.life/p.max,s=p.size*p.scale;
   if(p.kind==='spark'){
    p.v.y-=9*dt;
    this.spark.add(p.p,s*1.1,Math.min(1,p.life*8),2+3*t,.24+1.9*t*t,.035+.57*t*t,p.v,2.2+2*t);
   }else if(p.kind==='flash'){
    this.flash.add(p.p,s*(2.7-1.2*t),t*t,6,2.5+.9*t,.65+.8*t);
   }else{
    const alpha=(p.buildingSmoke?.65:.42)*Math.min(1,p.life/.65);
    this[p.kind].add(p.p,2.65*s*(1+(1-t)*1.5),alpha,1,1,1,p.v);
   }
  }
  this.flush();
 }
}
