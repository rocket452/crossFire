import * as THREE from './vendor/three.module.js';
// Solar Cannon visuals. Charging: solar energy streams in from all around and the harder the caster tries to pack it into a
// single point, the smaller, whiter and more unstable the core gets (it shrinks, jitters and strobes while the corona
// strains outward and rings collapse into it). Detonation: a white flash, a fireball, a ground shockwave, a rising
// column and scattering embers. Everything is unlit additive geometry, so it needs no lights.
export const CANNON_FX=Object.freeze({streams:140,startRadius:7,coreStart:1.25,coreEnd:.32,rings:3,embers:120,sparkles:240});

const add=(color,opacity)=>new THREE.MeshBasicMaterial({color,transparent:true,opacity,depthWrite:false,blending:THREE.AdditiveBlending,toneMapped:false,side:THREE.DoubleSide});
const rayMat=()=>new THREE.ShaderMaterial({uniforms:{opacity:{value:0},seed:{value:Math.random()*6.28}},transparent:true,depthWrite:false,side:THREE.DoubleSide,toneMapped:false,blending:THREE.AdditiveBlending,
 vertexShader:'varying vec2 vP;void main(){vP=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
 fragmentShader:'varying vec2 vP;uniform float opacity;uniform float seed;void main(){float r=length(vP),a=atan(vP.y,vP.x);float rays=pow(max(0.,sin(a*8.+seed)),6.)*.7+pow(max(0.,sin(a*13.-seed*1.7)),10.)*.5;float body=smoothstep(1.,.0,r);float core=exp(-r*7.);vec3 c=mix(vec3(1.,.55,.12),vec3(1.,.95,.75),core+rays*.3);gl_FragColor=vec4(c*(rays*body*1.3+core*1.6)*opacity,1.);}'});
const rnd=(a=1)=>(Math.random()-.5)*2*a;
let soft=null;const dot=()=>{if(soft||typeof document==='undefined')return soft;const c=document.createElement('canvas');c.width=c.height=64;const x=c.getContext('2d'),g=x.createRadialGradient(32,32,0,32,32,32);g.addColorStop(0,'rgba(255,255,255,1)');g.addColorStop(.35,'rgba(255,255,255,.6)');g.addColorStop(1,'rgba(255,255,255,0)');x.fillStyle=g;x.fillRect(0,0,64,64);soft=new THREE.CanvasTexture(c);return soft;};

export class SolarCannonFx{
 constructor(scene){
  this.scene=scene;this.t=0;this.charging=null;this.blasts=[];this.flash=0;this.flashPeak=0;this.shellGlare=null;
  this.sphere=new THREE.SphereGeometry(1,24,16);
  this.ringGeo=new THREE.RingGeometry(.92,1,64);this.ringGeo.rotateX(-Math.PI/2);
  this.discGeo=new THREE.CircleGeometry(1,48);this.discGeo.rotateX(-Math.PI/2);
  this.cylGeo=new THREE.CylinderGeometry(1,1,1,28,1,true);this.cylGeo.translate(0,.5,0);
 }
 // A huge additive glare sprite: this is what makes the projectile and the blast blinding.
 glareSprite(color='#ffffff'){const m=new THREE.SpriteMaterial({map:dot(),color,transparent:true,opacity:1,depthWrite:false,depthTest:false,blending:THREE.AdditiveBlending,toneMapped:false}),sp=new THREE.Sprite(m);sp.renderOrder=999;sp.frustumCulled=false;return sp;}
 // The flying shell: a white-hot point wrapped in a huge pulsing glare. Pass null to hide it.
 shell(pos,age=0){
  if(!this.scene)return;if(!pos){if(this.shellGlare){this.shellGlare.visible=false;this.shellGlare.userData.core.visible=false;}return;}
  if(!this.shellGlare){const g=this.glareSprite('#fff6d0'),c=this.glareSprite('#ffffff');g.userData.core=c;this.scene.add(g);this.scene.add(c);this.shellGlare=g;}
  const g=this.shellGlare,c=g.userData.core,pulse=1+.12*Math.sin(age*45);g.visible=c.visible=true;g.position.copy(pos);c.position.copy(pos);g.scale.setScalar(16*pulse);c.scale.setScalar(6.5*pulse);
 }
 ensureCharge(){
  if(this.charging||!this.scene)return this.charging;
  const F=CANNON_FX,g=new THREE.Group();g.frustumCulled=false;
  const core=new THREE.Mesh(this.sphere,add('#ffffff',1)),corona=new THREE.Mesh(this.sphere,add('#ffc247',.5)),halo=new THREE.Mesh(this.sphere,add('#ff8a1f',.25));
  for(const m of [core,corona,halo]){m.frustumCulled=false;g.add(m);}
  const rings=[];for(let i=0;i<F.rings;i++){const m=new THREE.Mesh(this.ringGeo,add(i%2?'#fff0b0':'#ffb43a',.7));m.frustumCulled=false;g.add(m);rings.push({m,phase:i/F.rings});}
  const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.BufferAttribute(new Float32Array(F.streams*3),3));
  const parts=[];for(let i=0;i<F.streams;i++)parts.push({dir:new THREE.Vector3(rnd(),rnd(),rnd()).normalize(),r:Math.random()*F.startRadius,swirl:rnd(2),speed:.6+Math.random()*.9});
  const mat=new THREE.PointsMaterial({color:'#ffe9a0',size:.34,map:dot(),alphaTest:.01,transparent:true,opacity:.95,depthWrite:false,blending:THREE.AdditiveBlending,toneMapped:false,sizeAttenuation:true});
  const points=new THREE.Points(geo,mat);points.frustumCulled=false;g.add(points);
  this.scene.add(g);this.charging={g,core,corona,halo,rings,points,parts,geo,mat,p:0};return this.charging;
 }
 // p = charge 0..1. Called every frame while charging.
 charge(pos,p,dt){
  const c=this.ensureCharge();if(!c)return;const F=CANNON_FX;this.t+=dt;c.p=p;c.g.position.copy(pos);c.g.visible=true;
  // The core fights to condense: it shrinks as p rises, shaking harder and harder, then strobes near full charge.
  // Near full charge the extras fall away and it settles into a small, steady sphere.
  const calm=THREE.MathUtils.smoothstep(p,.8,1),keep=1-calm;
  const strain=p*p*keep,shake=(.03+.2*strain)*keep,jit=1+rnd(.12*(.3+strain))+Math.sin(this.t*(40+90*p))*.06*p;
  const coreR=THREE.MathUtils.lerp(F.coreStart,F.coreEnd,Math.pow(p,.7))*jit;
  c.core.scale.setScalar(Math.max(.05,coreR));c.core.position.set(rnd(shake),rnd(shake),rnd(shake));
  const strobe=1;
  c.core.material.opacity=1;
  c.corona.scale.setScalar(Math.max(.1,coreR*(2-.7*p)*(1+.18*Math.sin(this.t*(18+30*p)))+rnd(.1*strain)));c.corona.position.copy(c.core.position);c.corona.material.opacity=(.25+.25*p)*keep;c.corona.visible=keep>.02;
  c.halo.scale.setScalar(Math.max(.1,(2.6-1.7*p)*(1+.12*Math.sin(this.t*11))));c.halo.material.opacity=(.1+.12*p)*keep;c.halo.visible=keep>.02;
  // Collapsing rings: they fall toward the core faster as the charge grows.
  for(const r of c.rings){r.phase=(r.phase+dt*(.45+1.5*p))%1;const k=1-r.phase,rad=Math.max(.1,F.startRadius*.8*k*k);r.m.scale.setScalar(rad);r.m.rotation.set(r.phase*3,r.phase*5,0);r.m.material.opacity=(.15+.7*p)*(1-k*.4)*Math.min(1,r.phase*6)*keep;r.m.visible=keep>.02;}
  // Inflowing energy: streams spiral into the core, faster and denser as it tightens.
  const pos3=c.geo.getAttribute('position'),spin=(.8+4*p)*dt;
  for(let i=0;i<c.parts.length;i++){const q=c.parts[i];q.r-=dt*(2.5+9*p)*q.speed*(.4+q.r/F.startRadius);
   if(q.r<coreR*.6){q.r=F.startRadius*(.6+.4*Math.random());q.dir.set(rnd(),rnd(),rnd()).normalize();}
   const a=q.swirl*spin;const x=q.dir.x,z=q.dir.z;q.dir.x=x*Math.cos(a)-z*Math.sin(a);q.dir.z=x*Math.sin(a)+z*Math.cos(a);
   pos3.setXYZ(i,q.dir.x*q.r,q.dir.y*q.r,q.dir.z*q.r);}
  pos3.needsUpdate=true;c.mat.size=.16+.2*p;c.mat.opacity=(.5+.5*p)*keep;c.points.visible=keep>.02;
 }
 stopCharge(){if(!this.charging)return;const c=this.charging;c.g.removeFromParent();c.geo.dispose();c.mat.dispose();for(const m of [c.core,c.corona,c.halo])m.material.dispose();for(const r of c.rings)r.m.material.dispose();this.charging=null;}
 // The big blast: a giant version of the Sunlance impact plus a lingering sparkle cloud.
 detonate(point,radius,camera=null){
  if(!this.scene)return;const F=CANNON_FX,g=new THREE.Group();g.position.copy(point);g.frustumCulled=false;
  const mk=(geo,color,op)=>{const m=new THREE.Mesh(geo,add(color,op));m.frustumCulled=false;g.add(m);return m;};
  // A giant Sunlance impact: white-hot flash, gold glow, radiating sunburst rays (flat on the ground and facing the camera), expanding rings and gravity sparks.
  const b={g,t:0,life:5.5,radius,ring1:mk(this.ringGeo,'#fff3c0',.95),ring2:mk(this.ringGeo,'#ff9a2a',.8),scorch:mk(this.discGeo,'#ff7a18',.5)};
  b.glare=this.glareSprite('#ffb43a');b.glare.position.y=radius*.3;g.add(b.glare);b.core=this.glareSprite('#fff4d2');b.core.position.y=radius*.3;g.add(b.core);
  b.rayGeo=new THREE.PlaneGeometry(2,2);b.rayFlat=new THREE.Mesh(b.rayGeo,rayMat());b.rayFlat.rotation.x=-Math.PI/2;b.rayFlat.position.y=.25;b.rayFlat.renderOrder=7;b.rayFlat.frustumCulled=false;g.add(b.rayFlat);
  b.rayFace=new THREE.Mesh(b.rayGeo,rayMat());b.rayFace.position.y=radius*.3;b.rayFace.renderOrder=7;b.rayFace.frustumCulled=false;g.add(b.rayFace);b.camera=camera;
  b.scorch.position.y=.1;b.ring1.position.y=.15;b.ring2.position.y=.18;
  const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.BufferAttribute(new Float32Array(F.embers*3),3));
  b.em=[];for(let i=0;i<F.embers;i++){const a=Math.random()*Math.PI*2,e=.3+Math.random()*1.1;b.em.push({v:new THREE.Vector3(Math.cos(a)*e*radius*.9,(.5+Math.random()*1.4)*radius*1.1,Math.sin(a)*e*radius*.9),p:new THREE.Vector3()});}
  b.pm=new THREE.PointsMaterial({color:'#ffd27a',size:2.2,map:dot(),alphaTest:.01,transparent:true,opacity:1,depthWrite:false,blending:THREE.AdditiveBlending,toneMapped:false,sizeAttenuation:true});
  b.points=new THREE.Points(geo,b.pm);b.points.frustumCulled=false;g.add(b.points);b.geo=geo;
  // Residual sparkles: a glittering cloud that lingers over the crater, drifting up and twinkling out (two sets, alternating phase).
  b.sparks=[];for(let h=0;h<2;h++){const sg=new THREE.BufferGeometry();sg.setAttribute('position',new THREE.BufferAttribute(new Float32Array(F.sparkles*3),3));
   const sm=new THREE.PointsMaterial({color:h?'#fff6d0':'#ffd36a',size:h?1.9:1.4,map:dot(),alphaTest:.01,transparent:true,opacity:0,depthWrite:false,blending:THREE.AdditiveBlending,toneMapped:false,sizeAttenuation:true});
   const pts=new THREE.Points(sg,sm);pts.frustumCulled=false;g.add(pts);b.sparks.push({pts,sg,sm,phase:h*Math.PI});}
  b.sp=[];for(let i=0;i<F.sparkles;i++){const a=Math.random()*Math.PI*2,rr=Math.sqrt(Math.random())*radius*1.05;b.sp.push({x:Math.cos(a)*rr,y:Math.random()*radius*.6,z:Math.sin(a)*rr,v:.5+Math.random()*1.6,sw:Math.random()*6,set:i%2});}
  this.scene.add(g);this.blasts.push(b);
  if(camera){const near=1-Math.min(1,camera.position.distanceTo(point)/Math.max(60,radius*5));this.flashPeak=Math.max(this.flashPeak,.45+.55*near);this.flash=1.6;}
 }
 overlay(){if(this.veil||typeof document==='undefined')return this.veil;const d=document.createElement('div');d.id='solar-cannon-flash';d.style.cssText='position:fixed;inset:0;pointer-events:none;z-index:40;opacity:0;background:#fff;mix-blend-mode:screen';document.body.appendChild(d);this.veil=d;return d;}
 update(dt){
  if(this.flash>0){this.flash=Math.max(0,this.flash-dt);const v=this.overlay();if(v){const u=this.flash/1.6;v.style.opacity=String(this.flashPeak*Math.min(1,u*2.2)*(u>.85?1:u));}if(this.flash===0){this.flashPeak=0;if(this.veil)this.veil.style.opacity='0';}}
  for(const b of [...this.blasts]){
   b.t+=dt;const t=b.t,R=b.radius,out=u=>1-Math.pow(1-Math.min(1,u),3);
   const hot=Math.max(0,1-t/.55);b.core.scale.setScalar(R*(1.4+2.8*out(t/.25)));b.core.material.opacity=hot*hot;
   const gold=Math.max(0,1-t/1.5);b.glare.scale.setScalar(R*(3+4.5*out(t/.6)));b.glare.material.opacity=gold*gold*.9;
   const rk=Math.max(0,1-t/1.1),rs=R*(1.2+1.9*out(t/.5));b.rayFlat.scale.setScalar(rs*1.25);b.rayFlat.material.uniforms.opacity.value=Math.pow(rk,1.5);
   b.rayFace.scale.setScalar(rs);b.rayFace.material.uniforms.opacity.value=Math.pow(rk,1.5);if(b.camera?.quaternion)b.rayFace.quaternion.copy(b.camera.quaternion);
   const r1=out(t/.9);b.ring1.scale.setScalar(Math.max(.2,R*2.1*r1));b.ring1.material.opacity=.95*Math.max(0,1-t/.9);
   const r2=out(Math.max(0,t-.12)/1.1);b.ring2.scale.setScalar(Math.max(.2,R*1.5*r2));b.ring2.material.opacity=.8*Math.max(0,1-Math.max(0,t-.12)/1.1);
   b.scorch.scale.setScalar(R*(.7+.3*out(t/.6)));b.scorch.material.opacity=.4*Math.max(0,1-t/3);
   const pos=b.geo.getAttribute('position');
   for(let i=0;i<b.em.length;i++){const e=b.em[i];e.v.y-=R*1.6*dt;e.p.addScaledVector(e.v,dt);if(e.p.y<0){e.p.y=0;e.v.y*=-.25;e.v.x*=.5;e.v.z*=.5;}pos.setXYZ(i,e.p.x,e.p.y,e.p.z);}
   pos.needsUpdate=true;b.pm.opacity=Math.max(0,1-t/2.4);
   const sf=Math.min(1,t/.35)*Math.max(0,1-Math.max(0,t-3.8)/(b.life-3.8));
   for(const k of b.sparks){const pa=k.sg.getAttribute('position');let n=0;for(const q of b.sp){if(q.set!==(k.phase>0?1:0))continue;q.y+=q.v*dt*(.4+.6*Math.max(0,1-t/b.life));pa.setXYZ(n++,q.x+Math.sin(t*1.3+q.sw)*.7,q.y,q.z+Math.cos(t*1.1+q.sw)*.7);}
    pa.needsUpdate=true;k.sg.setDrawRange(0,n);k.sm.opacity=sf*(.35+.65*(.5+.5*Math.sin(t*(9+k.phase*2)+k.phase)));}
   if(t>=b.life)this.removeBlast(b);
  }
 }
 removeBlast(b){b.g.removeFromParent();b.geo.dispose();b.pm.dispose();for(const k of b.sparks){k.sg.dispose();k.sm.dispose();}for(const m of [b.ring1,b.ring2,b.scorch,b.glare,b.core,b.rayFlat,b.rayFace])m.material.dispose();b.rayGeo.dispose();this.blasts=this.blasts.filter(x=>x!==b);}
 dispose(){this.stopCharge();if(this.shellGlare){const c=this.shellGlare.userData.core;for(const x of [this.shellGlare,c]){x.removeFromParent();x.material.dispose();}this.shellGlare=null;}this.veil?.remove();this.veil=null;for(const b of [...this.blasts])this.removeBlast(b);this.sphere.dispose();this.ringGeo.dispose();this.discGeo.dispose();this.cylGeo.dispose();}
}
