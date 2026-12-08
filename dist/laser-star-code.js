import * as THREE from './vendor/three.module.js';

// Kage's laser star is a hole torn in the code, like his slash: the blade is a jagged void full of scrolling 0s and 1s with
// glitching cyan/crimson lips. Chunks of the scene break off its edge, data falls from it, digits spill around it, and a thin
// tear follows it through the air. LaserShuriken owns the motion; this owns everything drawn.
//   star.root          moved, tilted, spun and scaled (by the hit radius) by LaserShuriken
//   star.update(dt,c)  c = {state,power,radius,direction,camera,trail}; runs every frame, even while the star is away
//   star.impact(hit,{grind})  a unit was struck (grind = repeated grinding tick)
export const STAR_FX=Object.freeze({
 columns:14,rows:12,
 palette:[0x3fe6ff,0x3fe6ff,0xff2440,0x8a5cff,0xe9ffff],
 stateDigit:{ready:[.12,.7,.85],charging:[.12,.7,.85],flying:[.12,.7,.85],grinding:[.55,.45,1],returning:[1,.78,.32]},
 stateLip:{ready:[.2,.95,1],charging:[.2,.95,1],flying:[.2,.95,1],grinding:[.65,.55,1],returning:[1,.85,.4]},
 grid:.16
});
const hash=n=>{const x=Math.sin(n*12.9898+4.1414)*43758.5453;return x-Math.floor(x);};
const rand=(a,b)=>a+(b-a)*Math.random();
const UP=new THREE.Vector3(0,1,0),NO_CAMERA={quaternion:new THREE.Quaternion()};

// The star silhouette (radius 1): four arms.
export function starShape(){
 const shape=new THREE.Shape();
 for(let i=0;i<4;i++){
  const a=i*Math.PI/2;
  for(const [j,[x,y]] of [[.25,-.18],[1,.12],[.48,.29]].entries()){
   const px=x*Math.cos(a)-y*Math.sin(a),py=x*Math.sin(a)+y*Math.cos(a);
   if(i===0&&j===0)shape.moveTo(px,py);else shape.lineTo(px,py);
  }
 }
 shape.closePath();return shape;
}

const VERTEX='varying vec2 vP;void main(){vP=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}';
const FRAGMENT=`
uniform vec2 uPts[12];uniform int uN;uniform float uHole;uniform float uStep;uniform float uAssemble;uniform float uTime;uniform float uColumns;uniform float uRows;uniform vec3 uDigit;uniform vec3 uLip;varying vec2 vP;
float h(float n){return fract(sin(n*12.9898+4.1414)*43758.5453);}
// A pixel-font 0 or 1 inside a cell (c in 0..1).
float glyph(vec2 c,float one){
 vec2 d=abs(c-.5);
 if(one>.5){float stem=step(d.x,.075)*step(d.y,.36);float flag=step(abs(c.x-.36),.1)*step(abs(c.y-.78),.07);return max(stem,flag);}
 float outer=step(d.x,.24)*step(d.y,.36),inner=step(d.x,.12)*step(d.y,.24);return outer*(1.-inner);
}
// Signed distance to the star polygon (negative inside).
float sdPoly(vec2 p){
 float d=dot(p-uPts[0],p-uPts[0]),s=1.;
 for(int i=0;i<12;i++){
  if(i>=uN)break;int j=i==0?uN-1:i-1;vec2 e=uPts[j]-uPts[i],w=p-uPts[i],b=w-e*clamp(dot(w,e)/dot(e,e),0.,1.);d=min(d,dot(b,b));
  bool c0=p.y>=uPts[i].y,c1=p.y<uPts[j].y,c2=e.x*w.y>e.y*w.x;if((c0&&c1&&c2)||(!c0&&!c1&&!c2))s=-s;
 }
 return s*sqrt(d);
}
void main(){
 vec2 p=vP;float a=atan(p.y,p.x);
 // Jagged lips: the edge of the tear is chewed by blocky noise that re-rolls in steps.
 float jag=(h(floor(a*9.5)+uStep*.7)-.5)*.075+(h(floor(length(p)*12.)+floor(a*5.)*3.1+uStep)-.5)*.03;
 float edge=min(-sdPoly(p),length(p)-uHole)+jag;
 if(edge<0.)discard;
 // The void: scrolling binary columns, some running up and some down.
 float t=p.x*.5+.5,v=p.y;
 float col=floor(t*uColumns),speed=.5+h(col*3.7)*1.9;
 float rowPos=(v*.5+.5)*uRows+uTime*speed*(h(col*9.1)<.5?1.:-1.);
 float row=floor(rowPos);vec2 cell=vec2(fract(t*uColumns),fract(rowPos));
 float id=col*17.3+row*5.1;
 // Assembling (while charging) and the odd missing cell.
 if(h(id*.77)>uAssemble)discard;
 if(h(id*1.7+floor(uStep*.4))>.95)discard;
 float bit=h(id+floor(uTime*2.+h(col)*4.));
 float lit=step(.32,h(col*5.3+floor(row*.5)))*glyph(cell,step(.5,bit));
 float head=smoothstep(.0,1.,fract(rowPos*.35+h(col)));
 vec3 digits=mix(uDigit,vec3(.85,1.,1.),head*head);
 digits=mix(digits,vec3(1.,.2,.3),step(.93,h(col*2.9+row)));
 vec3 c=vec3(.008,.02,.035)+digits*lit*(.55+.45*head);
 // Faint scan grid so the void reads as a screen.
 c+=vec3(.0,.05,.07)*step(.5,fract(v*uRows))*.5;
 // Glitching lips: cyan one moment, crimson the next.
 float lip=1.-smoothstep(0.,.07,edge);
 float phase=step(.5,h(floor(a*5.)+uStep));
 c=mix(c,mix(uLip,vec3(1.,.15,.3),phase)*1.6,lip);
 c+=vec3(1.)*step(edge,.012)*.8;
 gl_FragColor=vec4(c,1.);
}`;

function glyphAtlas(){
 if(typeof document==='undefined'){const t=new THREE.DataTexture(new Uint8Array([255,255,255,255]),1,1);t.needsUpdate=true;return t;}
 const c=document.createElement('canvas');c.width=128;c.height=64;const g=c.getContext('2d');
 g.fillStyle='#000';g.fillRect(0,0,128,64);g.fillStyle='#fff';g.textAlign='center';g.textBaseline='middle';g.font='bold 54px monospace';g.fillText('0',32,34);g.fillText('1',96,34);
 const t=new THREE.CanvasTexture(c);t.magFilter=t.minFilter=THREE.NearestFilter;t.generateMipmaps=false;return t;
}

// Billboarded 0/1 characters: free-flying items (emit/step) or fixed slots (write/commit).
class GlyphCloud {
 constructor(parent,pool){
  this.pool=pool;this.items=[];
  this.glyphIds=new THREE.InstancedBufferAttribute(new Float32Array(pool),1);
  const quad=new THREE.PlaneGeometry(1,1);quad.setAttribute('aGlyph',this.glyphIds);
  this.material=new THREE.ShaderMaterial({transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,toneMapped:false,side:THREE.DoubleSide,uniforms:{map:{value:glyphAtlas()}},
   vertexShader:'attribute float aGlyph;varying vec2 vUv;varying vec3 vColor;void main(){vUv=(uv+vec2(aGlyph,0.))/vec2(2.,1.);vColor=instanceColor;gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}',
   fragmentShader:'uniform sampler2D map;varying vec2 vUv;varying vec3 vColor;void main(){float a=texture2D(map,vUv).r;if(a<.35)discard;gl_FragColor=vec4(vColor*a,1.);}'});
  this.mesh=new THREE.InstancedMesh(quad,this.material,pool);this.mesh.frustumCulled=false;this.mesh.count=0;this.mesh.renderOrder=8;this.mesh.setColorAt(0,new THREE.Color());parent.add(this.mesh);
  this.dummy=new THREE.Object3D();this.color=new THREE.Color();
 }
 write(n,p,size,color,glyph,camera){
  const d=this.dummy;d.position.copy(p);d.quaternion.copy((camera||NO_CAMERA).quaternion);d.scale.setScalar(size);d.updateMatrix();
  this.mesh.setMatrixAt(n,d.matrix);this.mesh.setColorAt(n,this.color.set(color));this.glyphIds.setX(n,glyph);
 }
 commit(n){this.mesh.count=n;this.mesh.instanceMatrix.needsUpdate=true;if(this.mesh.instanceColor)this.mesh.instanceColor.needsUpdate=true;this.glyphIds.needsUpdate=true;}
 emit(item){if(this.items.length>=this.pool)this.items.shift();item.max=item.life;item.seed=Math.random()*50;this.items.push(item);}
 step(dt,camera){
  let n=0;this.items=this.items.filter(i=>(i.life-=dt)>0);
  for(const i of this.items){
   i.p.addScaledVector(i.v,dt);if(i.gravity)i.v.y-=i.gravity*dt;
   const t=i.life/i.max;if(hash(Math.floor(i.life*20)+i.seed)<.16)continue;
   this.write(n++,i.p,i.size*(t<.35?t/.35:1),i.color,hash(Math.floor(i.life*14)+i.seed)<.5?0:1,camera);
  }
  this.commit(n);
 }
 clear(){this.items.length=0;this.mesh.count=0;}
 dispose(){this.mesh.removeFromParent();this.mesh.geometry.dispose();this.material.dispose();}
}

// Pooled instanced boxes that flicker in steps, jump on a coarse grid and shrink away: pixel blocks, falling data columns and
// the dark splinters that break off the lips (those use normal blending so they read as solid slabs).
class BlockPool {
 constructor(parent,pool,{blending=THREE.AdditiveBlending,order=7,grid=0}={}){
  this.pool=pool;this.items=[];this.grid=grid;
  this.mesh=new THREE.InstancedMesh(new THREE.BoxGeometry(1,1,1),new THREE.MeshBasicMaterial({transparent:blending===THREE.AdditiveBlending,depthWrite:false,blending,toneMapped:false}),pool);
  this.mesh.frustumCulled=false;this.mesh.count=0;this.mesh.renderOrder=order;this.mesh.setColorAt(0,new THREE.Color());parent.add(this.mesh);
  this.dummy=new THREE.Object3D();this.color=new THREE.Color();
 }
 emit({p,v=null,scale,color,life,spin=null,gravity=0}){
  if(this.items.length>=this.pool)this.items.shift();
  this.items.push({p:p.clone(),v:v||new THREE.Vector3(),scale:scale.clone(),color:new THREE.Color(color),life,max:life,seed:Math.random()*60,gravity,spin,rot:new THREE.Euler(Math.random()*6,Math.random()*6,0)});
 }
 step(dt){
  let n=0;this.items=this.items.filter(i=>(i.life-=dt)>0);const g=this.grid;
  for(const i of this.items){
   i.v.y-=i.gravity*dt;i.p.addScaledVector(i.v,dt);if(i.spin){i.rot.x+=i.spin.x*dt;i.rot.y+=i.spin.y*dt;i.rot.z+=i.spin.z*dt;}
   const t=i.life/i.max;if(hash(Math.floor(i.life*24)+i.seed)<.18)continue;
   const d=this.dummy;d.position.copy(i.p);
   if(g){d.position.x=Math.round(d.position.x/g)*g;d.position.y=Math.round(d.position.y/g)*g;d.position.z=Math.round(d.position.z/g)*g;}
   d.rotation.copy(i.rot);d.scale.copy(i.scale).multiplyScalar(t<.3?t/.3:1);d.updateMatrix();
   this.mesh.setMatrixAt(n,d.matrix);this.mesh.setColorAt(n,this.color.copy(i.color).multiplyScalar(.45+.55*Math.min(1,t*2)));n++;
  }
  this.mesh.count=n;this.mesh.instanceMatrix.needsUpdate=true;if(this.mesh.instanceColor)this.mesh.instanceColor.needsUpdate=true;
 }
 clear(){this.items.length=0;this.mesh.count=0;}
 dispose(){this.mesh.removeFromParent();this.mesh.geometry.dispose();this.mesh.material.dispose();}
}

// Broken polygons: single wireframe triangles that spin outward and shrink (enemy impacts).
class ShardPool {
 constructor(parent,pool){
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute([0,.5,0,-.45,-.35,0,.5,-.3,.12],3));
  this.pool=pool;this.items=[];
  this.mesh=new THREE.InstancedMesh(g,new THREE.MeshBasicMaterial({wireframe:true,color:0xbfffff,transparent:true,opacity:.95,depthWrite:false,blending:THREE.AdditiveBlending,toneMapped:false,side:THREE.DoubleSide}),pool);
  this.mesh.frustumCulled=false;this.mesh.count=0;this.mesh.renderOrder=9;parent.add(this.mesh);this.dummy=new THREE.Object3D();
 }
 burst(at,count){
  for(let k=0;k<count;k++){
   if(this.items.length>=this.pool)this.items.shift();
   const dir=new THREE.Vector3(Math.random()-.5,Math.random()-.2,Math.random()-.5).normalize(),l=rand(.45,.8);
   this.items.push({p:at.clone(),v:dir.multiplyScalar(rand(3,8)),rot:new THREE.Euler(Math.random()*6,Math.random()*6,Math.random()*6),spin:new THREE.Vector3(rand(-9,9),rand(-9,9),rand(-9,9)),size:rand(.25,.55),life:l,max:l});
  }
 }
 step(dt){
  let n=0;this.items=this.items.filter(i=>(i.life-=dt)>0);
  for(const i of this.items){
   i.v.multiplyScalar(1-Math.min(1,2.2*dt));i.p.addScaledVector(i.v,dt);i.rot.x+=i.spin.x*dt;i.rot.y+=i.spin.y*dt;i.rot.z+=i.spin.z*dt;
   const t=i.life/i.max,d=this.dummy;d.position.copy(i.p);d.rotation.copy(i.rot);d.scale.setScalar(i.size*(t<.4?t/.4:1));d.updateMatrix();this.mesh.setMatrixAt(n++,d.matrix);
  }
  this.mesh.count=n;this.mesh.instanceMatrix.needsUpdate=true;
 }
 clear(){this.items.length=0;this.mesh.count=0;}
 dispose(){this.mesh.removeFromParent();this.mesh.geometry.dispose();this.mesh.material.dispose();}
}

// A struck enemy is briefly redrawn as broken wireframe over its own meshes (shared geometry, no new vertex data).
const EXPOSE_SECONDS=.65,EXPOSE_MAX_MESHES=60;
class ExposeFx {
 constructor(){this.active=new Map();this.time=0;}
 start(unit){
  const root=unit?.entity?.root;if(!root)return;
  const existing=this.active.get(unit);if(existing){existing.age=0;return;}
  const sources=[];root.traverse(o=>{
   if(sources.length>=EXPOSE_MAX_MESHES||!o.isMesh||o.isInstancedMesh||o.userData.actorSilhouette||o.userData.starOverlay||!o.visible||!o.geometry?.attributes?.position)return;
   if(o.geometry.attributes.position.count<4)return;sources.push(o);
  });
  const material=new THREE.MeshBasicMaterial({wireframe:true,color:0xc8ffff,transparent:true,opacity:.95,depthWrite:false,toneMapped:false,blending:THREE.AdditiveBlending,side:THREE.DoubleSide,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2}),overlays=[];
  for(const source of sources){
   let o,parent=source;
   if(source.isSkinnedMesh){o=new THREE.SkinnedMesh(source.geometry,material);o.bind(source.skeleton,source.bindMatrix);parent=source.parent;o.position.copy(source.position);o.quaternion.copy(source.quaternion);o.scale.copy(source.scale);}
   else o=new THREE.Mesh(source.geometry,material);
   o.userData.starOverlay=true;o.userData.actorSilhouette=true;o.frustumCulled=false;o.renderOrder=12;o.castShadow=o.receiveShadow=false;
   if(parent){parent.add(o);overlays.push({o,parent});}
  }
  this.active.set(unit,{unit,age:0,overlays,material});
 }
 finish(fx){for(const {o,parent} of fx.overlays)parent.remove(o);fx.material.dispose();this.active.delete(fx.unit);}
 update(dt){
  this.time+=dt;const step=Math.floor(this.time*22);
  for(const fx of [...this.active.values()]){
   fx.age+=dt;if(fx.age>=EXPOSE_SECONDS){this.finish(fx);continue;}
   const t=fx.age/EXPOSE_SECONDS;fx.material.opacity=.95*(t<.7?1:1-(t-.7)/.3);
   // Polygons drop out and return in steps, as if the mesh were corrupted.
   fx.overlays.forEach(({o},i)=>{o.visible=hash(step*1.7+i*.37)>.3+.35*t;});
  }
 }
 clear(){for(const fx of [...this.active.values()])this.finish(fx);}
}

export class CodeStar {
 constructor(hero){
  this.hero=hero;this.scene=hero.scene;this.time=0;this.carry={blocks:0,rain:0,shards:0,glyphs:0};
  this.root=new THREE.Group();this.root.name='Laser star';this.fx=new THREE.Group();this.fx.name='Laser star effects';this.scene.add(this.root,this.fx);
  const shape=starShape(),points=shape.getPoints();this.outline=points.slice(0,12).map(p=>new THREE.Vector3(p.x,p.y,0));
  this.material=new THREE.ShaderMaterial({side:THREE.DoubleSide,toneMapped:false,vertexShader:VERTEX,fragmentShader:FRAGMENT,
   uniforms:{uPts:{value:this.padOutline()},uN:{value:this.outline.length},uHole:{value:-1},uStep:{value:0},uAssemble:{value:0},uTime:{value:0},uColumns:{value:STAR_FX.columns},uRows:{value:STAR_FX.rows},uDigit:{value:new THREE.Vector3(...STAR_FX.stateDigit.flying)},uLip:{value:new THREE.Vector3(...STAR_FX.stateLip.flying)}}});
  this.blade=new THREE.Mesh(new THREE.ShapeGeometry(shape),this.material);this.root.add(this.blade);
  this.palette=STAR_FX.palette.map(c=>new THREE.Color(c));
  this.orbit=new GlyphCloud(this.fx,40);this.glyphs=new GlyphCloud(this.fx,110);
  this.blocks=new BlockPool(this.fx,260,{grid:STAR_FX.grid});this.rain=new BlockPool(this.fx,110,{grid:.12});this.splinters=new BlockPool(this.fx,120,{blending:THREE.NormalBlending,order:6});
  this.wireShards=new ShardPool(this.fx,36);this.expose=new ExposeFx();
  this.assemble=0;this.tear=null;this.lastState='ready';this.p=new THREE.Vector3();this.q=new THREE.Vector3();
 }
 padOutline(){const a=this.outline.map(p=>new THREE.Vector2(p.x,p.y));while(a.length<12)a.push(new THREE.Vector2());return a;}
 // Swaps the drawn blade for the supplied model's geometry (CC BY 'Shuriken' by Abdulowski; see source/DIGITAL_SHURIKEN_MODEL.md).
 // The code texture, lips and every effect stay ours: the model only provides silhouette, centre hole, thickness and bevel.
 useModel(m){
  if(!m||!Array.isArray(m.positions)||!Array.isArray(m.indices)||!m.outline||m.outline.length<3||m.outline.length>12)return false;
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(m.positions,3));g.setIndex(m.indices);g.computeBoundingSphere();
  this.blade.geometry.dispose();this.blade.geometry=g;
  this.outline=m.outline.map(([x,y])=>new THREE.Vector3(x,y,0));
  this.material.uniforms.uPts.value=this.padOutline();this.material.uniforms.uN.value=this.outline.length;this.material.uniforms.uHole.value=m.hole||-1;
  this.modelled=true;return true;
 }
 // A point on the star's edge in world space (f along the outline, jittered inward/outward).
 edgePoint(radius,out=new THREE.Vector3()){
  const i=Math.floor(Math.random()*this.outline.length),a=this.outline[i],b=this.outline[(i+1)%this.outline.length],u=Math.random();
  out.set(a.x+(b.x-a.x)*u,a.y+(b.y-a.y)*u,(Math.random()-.5)*.1).applyQuaternion(this.root.quaternion).multiplyScalar(radius).add(this.root.position);
  return out;
 }
 rate(key,perSecond,dt,fn){this.carry[key]+=perSecond*dt;let n=0;while(this.carry[key]>=1){this.carry[key]-=1;fn(n++);}}
 pick(){return this.palette[Math.floor(Math.random()*this.palette.length)];}
 impact(hit,{grind=false}={}){
  if(!hit?.unit)return;this.expose.start(hit.unit);if(grind||!hit.point)return;
  const at=new THREE.Vector3().copy(hit.point),camera=this.hero.camera,r=this.radius||1;
  this.wireShards.burst(at,12);
  // A hole opens where the star struck, like the slash's.
  this.hero.tears?.pop(at.clone(),camera,Math.min(1.6,.55+.3*r));
  for(let k=0;k<16;k++)this.glyphs.emit({p:at.clone(),v:new THREE.Vector3(rand(-1,1),rand(-.3,1),rand(-1,1)).normalize().multiplyScalar(rand(2,6)),gravity:5,life:rand(.4,.8),size:rand(.22,.4),color:this.pick().getHex()});
  for(let k=0;k<14;k++)this.splinters.emit({p:at,v:new THREE.Vector3(rand(-1,1),rand(-.2,1),rand(-1,1)).normalize().multiplyScalar(rand(2,6)),gravity:7,scale:new THREE.Vector3(rand(.1,.3),rand(.04,.12),rand(.1,.25)),color:Math.random()<.3?0x3fe6ff:0x18222d,life:rand(.5,1.1),spin:new THREE.Vector3(rand(-6,6),rand(-6,6),rand(-6,6))});
 }
 update(dt,c){
  this.time+=dt;const t=this.time,showing=c.state!=='ready',cam=c.camera,r=c.radius;this.radius=r;
  const moving=c.state==='flying'||c.state==='returning',charging=c.state==='charging',grinding=c.state==='grinding';
  if(!showing)this.assemble=0;else this.assemble+=((charging?.1+.9*c.power:1)-this.assemble)*Math.min(1,dt*9);
  const u=this.material.uniforms;u.uStep.value=Math.floor(t*24);u.uTime.value=t;u.uAssemble.value=this.assemble;
  u.uDigit.value.set(...(STAR_FX.stateDigit[c.state]||STAR_FX.stateDigit.flying));u.uLip.value.set(...(STAR_FX.stateLip[c.state]||STAR_FX.stateLip.flying));
  const intensity=moving?1:grinding?.7:charging?c.power*.8:0,s=.45+.3*r,dir=c.direction.lengthSq()>1e-6?c.direction.clone().normalize():new THREE.Vector3(0,0,1);
  // Digits spill out around the star: scattered while it charges, riding its outline once it is formed.
  let n=0;
  if(showing){
   const count=Math.round(10+30*this.assemble),q=this.root.quaternion;
   for(let i=0;i<count;i++){
    const spread=(1-this.assemble)*(1.3+2.4*hash(i+9)),rr=.5+.65*hash(i+4)+spread,a=i*2.399+t*(.8+hash(i)*1.4)*(i%2?1:-1);
    this.p.set(Math.cos(a)*rr,Math.sin(a)*rr,(hash(i+33)-.5)*(.15+spread*.6)).applyQuaternion(q).multiplyScalar(r).add(this.root.position);
    this.orbit.write(n++,this.p,(.17+.1*r)*(.7+.6*hash(i*1.9)),this.palette[Math.floor(hash(i*3.3+Math.floor(t*3))*this.palette.length)],hash(Math.floor(t*6)+i*.7)<.5?0:1,cam);
   }
  }
  this.orbit.commit(n);
  if(intensity>0){
   // Chunks of the scene break off the lips as grid-snapped pixel blocks.
   this.rate('blocks',70*intensity,dt,()=>{
    const p=this.edgePoint(r),size=[.06,.09,.14][Math.floor(Math.random()*3)]*s;if(moving)p.addScaledVector(dir,-rand(0,1.2));
    this.blocks.emit({p,v:new THREE.Vector3(rand(-.3,.3),rand(-.45,.1),rand(-.3,.3)),scale:new THREE.Vector3(size,size,size),color:this.pick(),life:rand(.28,.7)});
   });
   // Data columns fall from the edge.
   this.rate('rain',12*intensity,dt,()=>{
    const p=this.edgePoint(r),h=rand(.4,1.5)*s;if(moving)p.addScaledVector(dir,-rand(0,.9));p.y+=h*.5;
    this.rain.emit({p,v:new THREE.Vector3(0,-rand(3,7),0),scale:new THREE.Vector3(.02*s,h,.02*s),color:Math.random()<.75?this.palette[0]:this.palette[4],life:rand(.35,.7)});
   });
   // Dark splinters tumble away, some with a cyan edge glow.
   this.rate('shards',24*intensity,dt,()=>{
    const p=this.edgePoint(r),out=p.clone().sub(this.root.position).normalize();
    this.splinters.emit({p,v:out.multiplyScalar(rand(1,4)).add(new THREE.Vector3(rand(-1,1),rand(1,3),rand(-1,1))),gravity:7,scale:new THREE.Vector3(rand(.1,.3),rand(.04,.12),rand(.1,.25)).multiplyScalar(.6+.25*r),color:Math.random()<.3?0x3fe6ff:0x18222d,life:rand(.5,1.1),spin:new THREE.Vector3(rand(-6,6),rand(-6,6),rand(-6,6))});
   });
  }
  // A short trail of characters that fall apart.
  if(moving){
   const right=new THREE.Vector3().crossVectors(UP,dir);if(right.lengthSq()<1e-6)right.set(1,0,0);right.normalize();const up=new THREE.Vector3().crossVectors(dir,right).normalize();
   this.rate('glyphs',70,dt,()=>{
    const o=this.root.position.clone().addScaledVector(right,rand(-.6,.6)*r).addScaledVector(up,rand(-.6,.6)*r).addScaledVector(dir,-rand(0,.8));
    this.glyphs.emit({p:o,v:new THREE.Vector3(rand(-.8,.8),rand(-.8,.2),rand(-.8,.8)),gravity:2.2,life:rand(.3,.55),size:(.18+.1*r)*rand(.7,1.2),color:Math.random()<.3?0xe9ffff:Math.random()<.2?0xff2440:0x3fe6ff});
   });
  }else if(grinding)this.rate('glyphs',34,dt,()=>{
   this.glyphs.emit({p:this.edgePoint(r),v:new THREE.Vector3(rand(-.5,.5),rand(.6,1.6),rand(-.5,.5)),life:rand(.35,.6),size:.2+.08*r,color:0xc9bbff});
  });
  this.updateTear(c,moving,grinding,dir);
  this.glyphs.step(dt,cam);this.blocks.step(dt);this.rain.step(dt);this.splinters.step(dt);this.wireShards.step(dt);this.expose.update(dt);this.lastState=c.state;
 }
 // The same rip as the slash: it drags behind the star in flight and on the way back, and a hole pops open where it is thrown and where it starts grinding.
 updateTear(c,moving,grinding,dir){
  const f=this.hero.tears,camera=this.hero.camera;if(!f)return;const p=this.root.position;
  if(this.lastState==='charging'&&c.state==='flying')f.pop(p.clone(),camera,.9);
  if(grinding&&this.lastState!=='grinding')f.pop(p.clone(),camera,Math.max(.9,c.radius));
  if(!moving){if(this.tear){this.tear.release();this.tear=null;}return;}
  if(!this.tear)this.tear=f.open({a:p.clone(),b:p.clone().add(new THREE.Vector3(0,.1,0)),side:new THREE.Vector3(0,.2,0),hold:true,openSeconds:.12,closeSeconds:.35});
  this.tear.setAxis(p.clone().addScaledVector(dir,-Math.max(.5,c.trail||0)),p.clone(),UP.clone().multiplyScalar(.08+c.radius*.1));
 }
 reset(){
  this.expose.clear();this.orbit.clear();this.glyphs.clear();this.blocks.clear();this.rain.clear();this.splinters.clear();this.wireShards.clear();
  this.tear?.release();this.tear=null;this.assemble=0;this.lastState='ready';for(const k in this.carry)this.carry[k]=0;
 }
 dispose(){
  this.reset();this.scene.remove(this.root,this.fx);for(const x of [this.orbit,this.glyphs,this.blocks,this.rain,this.splinters,this.wireShards])x.dispose();this.material.dispose();this.blade.geometry.dispose();
 }
}
