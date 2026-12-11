import * as THREE from './vendor/three.module.js';
// Sunfall: a divine beam of blinding light. A thin shaft of light marks the target while the strike charges, then a
// white-hot column slams down from the sky: layered additive glow shells, rotating god rays, a pulsing ground disc,
// expanding shock rings, a white flash sphere, rising motes of light and (for players near the impact) a full-screen
// white-out that fades. Everything is additive, unlit meshes (no extra lights) and is disposed when the strike ends.
export const SUNFALL_FX=Object.freeze({height:260,slam:.12,hold:1.15,fade:.7,coreRadius:1.5,glowRadius:4.2,haloRadius:11,laserRadius:.85,flare:70,rays:14,motes:90,flashSeconds:1.1});

const shaft=(color,power,opacity)=>new THREE.ShaderMaterial({
 uniforms:{color:{value:new THREE.Color(color)},opacity:{value:opacity},power:{value:power},time:{value:0},extent:{value:1}},
 transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,side:THREE.DoubleSide,toneMapped:false,
 vertexShader:'varying vec3 vN;varying vec3 vV;varying float vY;void main(){vN=normalize(normalMatrix*normal);vec4 mv=modelViewMatrix*vec4(position,1.);vV=normalize(-mv.xyz);vY=uv.y;gl_Position=projectionMatrix*mv;}',
 fragmentShader:'uniform vec3 color;uniform float opacity;uniform float power;uniform float time;uniform float extent;varying vec3 vN;varying vec3 vV;varying float vY;'
  +'void main(){float f=pow(abs(dot(normalize(vN),normalize(vV))),power);float flick=(.9+.1*sin(time*47.+vY*30.)*sin(time*29.))*(.82+.18*sin(vY*90.+time*-140.)*sin(vY*37.+time*-60.));float fade=smoothstep(1.,.55,vY)*smoothstep(0.,.02,vY);gl_FragColor=vec4(color*(1.+f),f*fade*opacity*flick*extent);}'
});
const disc=(color,opacity)=>new THREE.ShaderMaterial({
 uniforms:{color:{value:new THREE.Color(color)},opacity:{value:opacity},time:{value:0}},transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,toneMapped:false,side:THREE.DoubleSide,
 vertexShader:'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
 fragmentShader:'uniform vec3 color;uniform float opacity;uniform float time;varying vec2 vUv;void main(){float d=length(vUv-.5)*2.;float a=pow(max(0.,1.-d),1.6)*(.75+.25*sin(time*22.-d*18.));gl_FragColor=vec4(color,a*opacity);}'
});
const ray=color=>new THREE.ShaderMaterial({
 uniforms:{color:{value:new THREE.Color(color)},opacity:{value:1}},transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,toneMapped:false,side:THREE.DoubleSide,
 vertexShader:'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
 fragmentShader:'uniform vec3 color;uniform float opacity;varying vec2 vUv;void main(){float across=1.-abs(vUv.x-.5)*2.;float along=pow(1.-vUv.y,1.4);gl_FragColor=vec4(color,pow(across,2.)*along*opacity);}'
});
const streak=color=>new THREE.ShaderMaterial({
 uniforms:{color:{value:new THREE.Color(color)},opacity:{value:1}},transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,toneMapped:false,side:THREE.DoubleSide,
 vertexShader:'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
 fragmentShader:'uniform vec3 color;uniform float opacity;varying vec2 vUv;void main(){float x=abs(vUv.x-.5)*2.,y=abs(vUv.y-.5)*2.;gl_FragColor=vec4(color*1.3,pow(max(0.,1.-x),3.)*pow(max(0.,1.-y),2.2)*opacity);}'
});
const plain=(color,opacity)=>new THREE.MeshBasicMaterial({color,transparent:true,opacity,depthWrite:false,blending:THREE.AdditiveBlending,toneMapped:false,side:THREE.DoubleSide});

export class SunfallFx{
 constructor(scene){
  this.scene=scene;this.strikes=[];this.flash=0;this.flashPeak=0;
  const F=SUNFALL_FX;
  this.cyl=new THREE.CylinderGeometry(1,1,1,40,1,true);this.cyl.translate(0,.5,0);// unit-height shaft, base at y=0
  this.discGeo=new THREE.CircleGeometry(1,48);this.discGeo.rotateX(-Math.PI/2);
  this.ringGeo=new THREE.RingGeometry(.9,1,64);this.ringGeo.rotateX(-Math.PI/2);
  this.rayGeo=new THREE.PlaneGeometry(1,1);this.rayGeo.translate(0,.5,0);
  this.sphereGeo=new THREE.SphereGeometry(1,24,16);this.flareGeo=new THREE.PlaneGeometry(1,1);
  this.moteGeo=new THREE.BufferGeometry();this.moteGeo.setAttribute('position',new THREE.BufferAttribute(new Float32Array(F.motes*3),3));
 }
 overlay(){
  if(this.veil||typeof document==='undefined')return this.veil;
  const d=document.createElement('div');d.id='sunfall-flash';
  d.style.cssText='position:fixed;inset:0;pointer-events:none;z-index:40;opacity:0;background:radial-gradient(circle at 50% 45%,#fff 0%,#fff6d6 45%,#ffe08a 100%);mix-blend-mode:screen';
  document.body.appendChild(d);this.veil=d;return d;
 }
 // A thin shaft and a brightening ground disc while the strike charges.
 telegraph(point,radius,seconds){
  if(!this.scene)return null;
  const s=this.make(point,radius,{telegraph:true,life:seconds});this.strikes.push(s);return s;
 }
 // The strike itself. `follow` (optional) returns the beam's current ground point (Solar Singularity tracks its target).
 strike(point,{radius=9,seconds=SUNFALL_FX.hold,follow=null,camera=null,flash=true}={}){
  if(!this.scene)return null;
  for(const t of this.strikes.filter(x=>x.telegraph&&x.point.distanceTo(point)<1))this.remove(t);
  const s=this.make(point,radius,{life:seconds+SUNFALL_FX.slam+SUNFALL_FX.fade,follow,hold:seconds});this.strikes.push(s);
  if(flash&&camera){const near=1-Math.min(1,camera.position.distanceTo(point)/Math.max(30,radius*7));this.flashPeak=Math.max(this.flashPeak,.25+.75*near);this.flash=SUNFALL_FX.flashSeconds;}
  return s;
 }
 make(point,radius,{telegraph=false,life,follow=null,hold=0}){
  const F=SUNFALL_FX,k=Math.max(.25,radius/9),g=new THREE.Group();g.position.copy(point);g.frustumCulled=false;
  const s={point:point.clone(),group:g,k,t:0,life,telegraph,follow,hold,mats:[],rays:[],rings:[],seed:Math.random()*10};
  const addShaft=(r,color,power,opacity)=>{const m=shaft(color,power,opacity),mesh=new THREE.Mesh(this.cyl,m);mesh.scale.set(r*k,F.height,r*k);mesh.frustumCulled=false;g.add(mesh);s.mats.push(m);return mesh;};
  s.core=addShaft(F.coreRadius,'#ffffff',1.2,1.6);s.glow=addShaft(F.glowRadius,'#fff6d2',1.8,1.4);s.halo=addShaft(F.haloRadius,'#ffdc86',2.4,1.0);
  s.laser=addShaft(F.laserRadius,'#ffffff',.5,2.4);
  s.disc=new THREE.Mesh(this.discGeo,disc('#ffe9a0',1.2));s.disc.position.y=.12;s.disc.scale.setScalar(radius*1.05);s.disc.frustumCulled=false;g.add(s.disc);s.mats.push(s.disc.material);
  if(!telegraph){
   for(let i=0;i<F.rays;i++){const m=ray(i%2?'#fff4c2':'#ffd36a'),mesh=new THREE.Mesh(this.rayGeo,m);mesh.rotation.y=i/F.rays*Math.PI*2;const tilt=new THREE.Group();tilt.add(mesh);tilt.rotation.y=Math.random()*6;tilt.position.y=.2;mesh.scale.set(4*k,(30+Math.random()*40)*k,1);mesh.rotation.x=0;g.add(tilt);s.rays.push({tilt,mesh,spin:(Math.random()-.5)*1.4,len:mesh.scale.y});s.mats.push(m);}
   for(let i=0;i<3;i++){const m=plain(i?'#ffd36a':'#ffffff',.9),mesh=new THREE.Mesh(this.ringGeo,m);mesh.position.y=.18+i*.02;mesh.frustumCulled=false;g.add(mesh);s.rings.push({mesh,m,delay:i*.1});}
   s.flares=[0,Math.PI/2].map((a,i)=>{const m=streak(i?'#fff2b8':'#ffffff'),mesh=new THREE.Mesh(this.flareGeo,m);mesh.rotation.y=a;mesh.position.y=1.4*k;mesh.frustumCulled=false;g.add(mesh);s.mats.push(m);return mesh;});
   s.flashSphere=new THREE.Mesh(this.sphereGeo,plain('#ffffff',1));s.flashSphere.frustumCulled=false;g.add(s.flashSphere);
   const geo=this.moteGeo.clone(),pos=geo.getAttribute('position');s.motes=[];
   for(let i=0;i<F.motes;i++){const a=Math.random()*Math.PI*2,r=Math.random()*radius*.55;s.motes.push({a,r,y:Math.random()*30,v:8+Math.random()*26,spin:(Math.random()-.5)*3});pos.setXYZ(i,Math.cos(a)*r,0,Math.sin(a)*r);}
   s.moteMat=new THREE.PointsMaterial({color:'#fff2b8',size:.7*k+.3,transparent:true,opacity:1,depthWrite:false,blending:THREE.AdditiveBlending,toneMapped:false,sizeAttenuation:true});
   s.points=new THREE.Points(geo,s.moteMat);s.points.frustumCulled=false;g.add(s.points);
  }
  this.scene.add(g);return s;
 }
 remove(s){s.group.removeFromParent();for(const m of s.mats)m.dispose();s.moteMat?.dispose();s.flashSphere?.material.dispose();for(const r of s.rings)r.m.dispose();s.points?.geometry.dispose();this.strikes=this.strikes.filter(x=>x!==s);}
 update(dt){
  const F=SUNFALL_FX;
  for(const s of [...this.strikes]){
   s.t+=dt;const t=s.t;
   if(s.follow){const p=s.follow();if(p){s.point.copy(p);s.group.position.copy(p);}}
   for(const m of s.mats)if(m.uniforms.time)m.uniforms.time.value=t+s.seed;
   if(s.telegraph){
    const p=Math.min(1,t/s.life);s.core.scale.set(.07*s.k*(1+p),F.height,.07*s.k*(1+p));s.glow.scale.set(.2*s.k*(1+p*2),F.height,.2*s.k*(1+p*2));s.halo.visible=false;s.laser.scale.set(.03*s.k*(1+p),F.height,.03*s.k*(1+p));s.laser.material.uniforms.extent.value=.3+.5*p;
    s.core.material.uniforms.extent.value=.25+.55*p;s.glow.material.uniforms.extent.value=.12+.3*p;
    s.disc.material.uniforms.opacity.value=.25+.9*p*p;s.disc.scale.setScalar(Math.max(.1,s.disc.scale.x));
    if(t>=s.life)this.remove(s);continue;
   }
   const slam=Math.min(1,t/F.slam),ease=1-(1-slam)*(1-slam),hold=s.hold,out=Math.max(0,(t-F.slam-hold)/F.fade),fade=1-out*out;
   const pulse=1+.08*Math.sin(t*38)+.05*Math.sin(t*61);
   const widen=(.35+.65*ease)*pulse*(out>0?1-.55*out:1);
   s.core.scale.set(F.coreRadius*s.k*widen,F.height,F.coreRadius*s.k*widen);
   s.glow.scale.set(F.glowRadius*s.k*widen,F.height,F.glowRadius*s.k*widen);
   s.halo.scale.set(F.haloRadius*s.k*(.5+.5*ease)*pulse,F.height,F.haloRadius*s.k*(.5+.5*ease)*pulse);
   const strength=fade*(slam<1?.4+.6*ease:1);
   s.laser.scale.set(F.laserRadius*s.k*widen,F.height,F.laserRadius*s.k*widen);s.laser.material.uniforms.extent.value=strength*(1+.25*Math.sin(t*90));
   for(const f of s.flares){const w=F.flare*s.k*(.25+.75*ease)*(.9+.1*pulse);f.scale.set(w,4.5*s.k*(1+.3*Math.sin(t*50)),1);f.material.uniforms.opacity.value=fade*(.9+.1*Math.sin(t*70));}
   s.core.material.uniforms.extent.value=strength;s.glow.material.uniforms.extent.value=strength*.9;s.halo.material.uniforms.extent.value=strength*.7;
   s.disc.scale.setScalar(Math.max(.1,(s.k*9)*(1.1+.25*ease)*pulse));s.disc.material.uniforms.opacity.value=1.4*fade;
   for(const r of s.rays){r.tilt.rotation.y+=r.spin*dt;r.mesh.scale.y=r.len*(.5+.5*ease)*(.9+.1*Math.sin(t*20+r.spin*9));r.mesh.material.uniforms.opacity.value=fade*.85;}
   s.rings.forEach((r,i)=>{const u=Math.max(0,t-r.delay)/(.75+.15*i);r.mesh.visible=u>0&&u<1;const e=1-Math.pow(1-Math.min(1,u),3);r.mesh.scale.setScalar(Math.max(.2,e*s.k*9*(1.9+i*.5)));r.m.opacity=.9*(1-u)*(1-u);});
   const fl=Math.max(0,1-t/.35);s.flashSphere.visible=fl>0;s.flashSphere.scale.setScalar(s.k*9*(.2+1.1*(1-fl)));s.flashSphere.material.opacity=fl*fl;
   const pos=s.points.geometry.getAttribute('position');
   for(let i=0;i<s.motes.length;i++){const m=s.motes[i];m.y+=m.v*dt;m.a+=m.spin*dt;if(m.y>90){m.y=0;m.r=Math.random()*s.k*9*.55;}pos.setXYZ(i,Math.cos(m.a)*m.r,m.y,Math.sin(m.a)*m.r);}
   pos.needsUpdate=true;s.moteMat.opacity=fade;
   if(t>=s.life)this.remove(s);
  }
  // Full-screen white-out for anyone close to the strike: a hard hit, then a slow fade.
  if(this.flash>0){
   this.flash=Math.max(0,this.flash-dt);const v=this.overlay();if(v){const u=this.flash/F.flashSeconds;v.style.opacity=String(this.flashPeak*Math.min(1,u*1.6)*(u>.9?1:u));}
   if(this.flash===0){this.flashPeak=0;if(this.veil)this.veil.style.opacity='0';}
  }
 }
 dispose(){for(const s of [...this.strikes])this.remove(s);this.flash=0;this.veil?.remove();this.veil=null;this.cyl.dispose();this.discGeo.dispose();this.ringGeo.dispose();this.rayGeo.dispose();this.sphereGeo.dispose();this.moteGeo.dispose();this.flareGeo.dispose();}
}
