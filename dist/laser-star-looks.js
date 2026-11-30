import * as THREE from './vendor/three.module.js';

// Three looks for Kage's laser star. They all draw the same star (the hit radius is the root's scale) and share one contract:
//   look.root          the object LaserShuriken moves, tilts, spins and scales
//   look.update(dt,c)  c = {state,power,radius,direction,camera}; runs every frame, even while the star is away, so trails finish
//   look.impact(hit,{grind})  a unit was struck (grind = repeated grinding tick)
//   look.reset() / look.dispose()
export const STAR_STYLES=Object.freeze([
 {id:'code',label:'Code fragments'},
 {id:'glitch',label:'Glitch blade'},
 {id:'wire',label:'Wireframe blade'}
]);
const STORAGE='zero-hour-laser-star',IDS=STAR_STYLES.map(s=>s.id);
function initialStyle(){
 try{const q=new URLSearchParams(location.search).get('star');if(IDS.includes(q))return q;}catch{}
 try{const s=localStorage.getItem(STORAGE);if(IDS.includes(s))return s;}catch{}
 return 'code';
}
let current=initialStyle();const listeners=new Set();
export const starStyle=()=>current;
export function setStarStyle(id){
 if(!IDS.includes(id)||id===current)return;current=id;
 try{localStorage.setItem(STORAGE,id);}catch{}
 for(const f of listeners)f(id);
}
export const onStarStyle=f=>{listeners.add(f);return()=>listeners.delete(f);};

const hash=n=>{const x=Math.sin(n*12.9898+4.1414)*43758.5453;return x-Math.floor(x);};
const rand=(a,b)=>a+(b-a)*Math.random();
const UP=new THREE.Vector3(0,1,0),X=new THREE.Vector3(1,0,0),NO_CAMERA={quaternion:new THREE.Quaternion()};
const STATE_TINT={ready:0x45ffff,charging:0x45ffff,flying:0x45ffff,grinding:0xa995ff,returning:0xffd97a};

// The original four-armed star silhouette (radius 1).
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

// ---------------------------------------------------------------------------------------------------------------------
// Shared pieces
// ---------------------------------------------------------------------------------------------------------------------
function glyphAtlas(){
 if(typeof document==='undefined'){const t=new THREE.DataTexture(new Uint8Array([255,255,255,255]),1,1);t.needsUpdate=true;return t;}
 const c=document.createElement('canvas');c.width=128;c.height=64;const g=c.getContext('2d');
 g.fillStyle='#000';g.fillRect(0,0,128,64);g.fillStyle='#fff';g.textAlign='center';g.textBaseline='middle';g.font='bold 54px monospace';g.fillText('0',32,34);g.fillText('1',96,34);
 const t=new THREE.CanvasTexture(c);t.magFilter=t.minFilter=THREE.NearestFilter;t.generateMipmaps=false;return t;
}

// Billboarded 0/1 characters. Either free-flying items (emit/step) or fixed slots (write/commit).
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
   // Characters flip between 0 and 1 as they break apart.
   this.write(n++,i.p,i.size*(t<.35?t/.35:1),i.color,hash(Math.floor(i.life*14)+i.seed)<.5?0:1,camera);
  }
  this.commit(n);
 }
 clear(){this.items.length=0;this.mesh.count=0;}
 dispose(){this.mesh.removeFromParent();this.mesh.geometry.dispose();this.material.dispose();}
}

// Generic pool of instanced stamps (cubes, thin bars, flat stars) that flicker and shrink away.
class StampPool {
 constructor(parent,geometry,pool,{blending=THREE.AdditiveBlending,order=7}={}){
  this.pool=pool;this.items=[];
  this.mesh=new THREE.InstancedMesh(geometry,new THREE.MeshBasicMaterial({transparent:true,depthWrite:false,blending,toneMapped:false,side:THREE.DoubleSide}),pool);
  this.mesh.frustumCulled=false;this.mesh.count=0;this.mesh.renderOrder=order;this.mesh.setColorAt(0,new THREE.Color());parent.add(this.mesh);
  this.dummy=new THREE.Object3D();this.color=new THREE.Color();
 }
 emit({p,v=null,q=null,scale,color,life,snap=0}){
  if(this.items.length>=this.pool)this.items.shift();
  const item={p:p.clone(),v:v||new THREE.Vector3(),q:q?q.clone():new THREE.Quaternion(),scale:scale.clone(),color:new THREE.Color(color),life,max:life,seed:Math.random()*60,snap};
  if(snap){item.p.x=Math.round(item.p.x/snap)*snap;item.p.y=Math.round(item.p.y/snap)*snap;item.p.z=Math.round(item.p.z/snap)*snap;}
  this.items.push(item);
 }
 step(dt){
  let n=0;this.items=this.items.filter(i=>(i.life-=dt)>0);
  for(const i of this.items){
   i.p.addScaledVector(i.v,dt);const t=i.life/i.max;
   if(hash(Math.floor(i.life*24)+i.seed)<.2)continue;
   const d=this.dummy;d.position.copy(i.p);d.quaternion.copy(i.q);d.scale.copy(i.scale).multiplyScalar(t<.3?t/.3:1);d.updateMatrix();
   this.mesh.setMatrixAt(n,d.matrix);this.mesh.setColorAt(n,this.color.copy(i.color).multiplyScalar(.35+.65*t));n++;
  }
  this.mesh.count=n;this.mesh.instanceMatrix.needsUpdate=true;if(this.mesh.instanceColor)this.mesh.instanceColor.needsUpdate=true;
 }
 clear(){this.items.length=0;this.mesh.count=0;}
 dispose(){this.mesh.removeFromParent();this.mesh.material.dispose();}
}

// Broken polygons: single wireframe triangles that spin outward and shrink.
class ShardPool {
 constructor(parent,pool,color){
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute([0,.5,0,-.45,-.35,0,.5,-.3,.12],3));
  this.pool=pool;this.items=[];
  this.mesh=new THREE.InstancedMesh(g,new THREE.MeshBasicMaterial({wireframe:true,color,transparent:true,opacity:.95,depthWrite:false,blending:THREE.AdditiveBlending,toneMapped:false,side:THREE.DoubleSide}),pool);
  this.mesh.frustumCulled=false;this.mesh.count=0;this.mesh.renderOrder=9;parent.add(this.mesh);this.dummy=new THREE.Object3D();
 }
 burst(at,count,{speed=[3,8],size=[.25,.55],life=[.45,.8]}={}){
  for(let k=0;k<count;k++){
   if(this.items.length>=this.pool)this.items.shift();
   const dir=new THREE.Vector3(Math.random()-.5,Math.random()-.2,Math.random()-.5).normalize(),l=rand(life[0],life[1]);
   this.items.push({p:at.clone(),v:dir.multiplyScalar(rand(speed[0],speed[1])),rot:new THREE.Euler(Math.random()*6,Math.random()*6,Math.random()*6),spin:new THREE.Vector3(rand(-9,9),rand(-9,9),rand(-9,9)),size:rand(size[0],size[1]),life:l,max:l});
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

// A struck enemy is briefly redrawn over its own meshes: as broken wireframe (code), RGB-split ghosts (glitch) or a neon
// wireframe with a dim solid (wire). Overlays share the source geometry, so this costs no new vertex data.
const EXPOSE_SECONDS={code:.65,glitch:.45,wire:.85},EXPOSE_MAX_MESHES=60;
class ExposeFx {
 constructor(style){this.style=style;this.active=new Map();this.time=0;}
 materials(){
  const base={transparent:true,depthWrite:false,toneMapped:false,blending:THREE.AdditiveBlending,side:THREE.DoubleSide};
  if(this.style==='glitch')return [new THREE.MeshBasicMaterial({...base,color:0xff2fd0,opacity:.5}),new THREE.MeshBasicMaterial({...base,color:0x2ff6ff,opacity:.5})];
  const wire=new THREE.MeshBasicMaterial({...base,wireframe:true,color:this.style==='code'?0xc8ffff:0x35e8ff,opacity:.95,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2});
  return this.style==='wire'?[wire,new THREE.MeshBasicMaterial({...base,color:0x0b7c96,opacity:.3})]:[wire];
 }
 start(unit){
  const root=unit?.entity?.root;if(!root)return;
  const existing=this.active.get(unit);if(existing){existing.age=0;return;}
  const sources=[];root.traverse(o=>{
   if(sources.length>=EXPOSE_MAX_MESHES||!o.isMesh||o.isInstancedMesh||o.userData.actorSilhouette||o.userData.starOverlay||!o.visible||!o.geometry?.attributes?.position)return;
   if(o.geometry.attributes.position.count<4)return;sources.push(o);
  });
  const materials=this.materials(),overlays=[];
  for(const source of sources){
   materials.forEach((material,layer)=>{
    let o,parent=source;
    if(source.isSkinnedMesh){o=new THREE.SkinnedMesh(source.geometry,material);o.bind(source.skeleton,source.bindMatrix);parent=source.parent;o.position.copy(source.position);o.quaternion.copy(source.quaternion);o.scale.copy(source.scale);}
    else o=new THREE.Mesh(source.geometry,material);
    o.userData.starOverlay=true;o.userData.actorSilhouette=true;o.frustumCulled=false;o.renderOrder=12+layer;o.castShadow=o.receiveShadow=false;
    if(!parent)return;parent.add(o);overlays.push({o,layer,parent});
   });
  }
  this.active.set(unit,{unit,age:0,seconds:EXPOSE_SECONDS[this.style],overlays,materials});
 }
 finish(fx){for(const {o,parent} of fx.overlays)parent.remove(o);for(const m of fx.materials)m.dispose();this.active.delete(fx.unit);}
 update(dt){
  this.time+=dt;const step=Math.floor(this.time*22);
  for(const fx of [...this.active.values()]){
   fx.age+=dt;if(fx.age>=fx.seconds||!fx.unit.entity?.root?.parent&&!fx.unit.alive&&fx.age>.2){this.finish(fx);continue;}
   const t=fx.age/fx.seconds,fade=t<.7?1:1-(t-.7)/.3;
   if(this.style==='glitch'){
    fx.materials.forEach(m=>m.opacity=.5*fade);
    fx.overlays.forEach(({o,layer},i)=>{
     const side=layer?1:-1,j=hash(step*1.3+i);o.visible=j>.18;
     o.position.x=(o.userData.bx??=o.position.x)+side*(.05+.14*hash(step*2.1+layer))*(j>.6?1.7:1);o.position.y=(o.userData.by??=o.position.y)+(hash(step*3.7+i)-.5)*.05;
    });
   }else if(this.style==='code'){
    fx.materials[0].opacity=.95*fade;
    // Polygons drop out and return in steps, as if the mesh were corrupted.
    fx.overlays.forEach(({o},i)=>{o.visible=hash(step*1.7+i*.37)>.3+.35*t;});
   }else{
    fx.materials[0].opacity=.95*fade;fx.materials[1].opacity=.3*fade*(.7+.3*Math.sin(fx.age*30));
   }
  }
 }
 clear(){for(const fx of [...this.active.values()])this.finish(fx);}
}

class LookBase {
 constructor(hero,style){
  this.hero=hero;this.scene=hero.scene;this.style=style;this.time=0;
  this.root=new THREE.Group();this.root.name='Laser star ('+style+')';
  this.fx=new THREE.Group();this.fx.name='Laser star effects ('+style+')';
  this.scene.add(this.root,this.fx);this.expose=new ExposeFx(style);this.carry={a:0,b:0,c:0};
 }
 impact(hit,{grind=false}={}){if(hit?.unit)this.expose.start(hit.unit);return !grind;}
 reset(){this.expose.clear();this.carry.a=this.carry.b=this.carry.c=0;}
 dispose(){this.reset();this.scene.remove(this.root,this.fx);}
 // Rate-limited emission helper: calls fn(n) for each whole item due this frame.
 rate(key,perSecond,dt,fn){this.carry[key]+=perSecond*dt;let n=0;while(this.carry[key]>=1){this.carry[key]-=1;fn(n++);}}
 basis(c){
  const dir=c.direction.lengthSq()>1e-6?c.direction.clone().normalize():new THREE.Vector3(0,0,1);
  const right=new THREE.Vector3().crossVectors(UP,dir);if(right.lengthSq()<1e-6)right.set(1,0,0);right.normalize();
  return {dir,right,up:new THREE.Vector3().crossVectors(dir,right).normalize()};
 }
}

// ---------------------------------------------------------------------------------------------------------------------
// 1. Code fragments: a star assembled from scattered 0s and 1s, with sections missing
// ---------------------------------------------------------------------------------------------------------------------
const CODE_FRAGMENT=`
uniform float uStep;uniform float uAssemble;uniform float uTime;uniform vec3 uTint;varying vec2 vP;
float h(float n){return fract(sin(n*12.9898+4.1414)*43758.5453);}
float glyph(vec2 c,float one){
 vec2 d=abs(c-.5);
 if(one>.5){float stem=step(d.x,.075)*step(d.y,.36);float flag=step(abs(c.x-.36),.1)*step(abs(c.y-.78),.07);return max(stem,flag);}
 float outer=step(d.x,.24)*step(d.y,.36),inner=step(d.x,.12)*step(d.y,.24);return outer*(1.-inner);
}
void main(){
 vec2 g=vP*6.5;vec2 cell=floor(g),f=fract(g);float id=cell.x*13.1+cell.y*7.7;
 if(h(id)>uAssemble)discard;
 if(h(id*1.7+floor(uStep*.4))>.84)discard;
 float bit=step(.5,h(id+floor(uTime*3.+h(id)*5.)));
 float gl=glyph(f,bit);
 vec3 c=vec3(.01,.07,.1)+uTint*gl*(.65+.6*h(id*3.1+uStep));
 c+=uTint*step(.92,max(f.x,f.y))*.12;
 gl_FragColor=vec4(c,1.);
}`;
class CodeLook extends LookBase {
 constructor(hero){
  super(hero,'code');
  const shape=starShape(),geometry=new THREE.ShapeGeometry(shape);
  this.material=new THREE.ShaderMaterial({side:THREE.DoubleSide,toneMapped:false,uniforms:{uStep:{value:0},uAssemble:{value:0},uTime:{value:0},uTint:{value:new THREE.Color(STATE_TINT.flying)}},
   vertexShader:'varying vec2 vP;void main(){vP=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:CODE_FRAGMENT});
  this.blade=new THREE.Mesh(geometry,this.material);this.root.add(this.blade);
  // Sharp outline in short dashes; two alternating sets flicker so edges appear to be missing.
  const points=shape.getPoints(),makeSet=seed=>{
   const verts=[];for(let i=0;i<points.length;i++){const a=points[i],b=points[(i+1)%points.length];for(let k=0;k<3;k++){if(hash(i*3+k+seed)<.3)continue;const u=k/3,v=(k+1)/3;verts.push(a.x+(b.x-a.x)*u,a.y+(b.y-a.y)*u,.01,a.x+(b.x-a.x)*v,a.y+(b.y-a.y)*v,.01);}}
   const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(verts,3));
   return new THREE.LineSegments(g,new THREE.LineBasicMaterial({color:0xdfffff,toneMapped:false}));
  };
  this.edgeA=makeSet(1);this.edgeB=makeSet(40);this.root.add(this.edgeA,this.edgeB);
  this.orbit=new GlyphCloud(this.fx,48);this.trail=new GlyphCloud(this.fx,110);this.shards=new ShardPool(this.fx,36,0xbfffff);
  this.assemble=0;this.tint=new THREE.Color();this.p=new THREE.Vector3();
 }
 impact(hit,opts){
  if(!super.impact(hit,opts)||!hit.point)return;
  const at=new THREE.Vector3().copy(hit.point);this.shards.burst(at,12);
  for(let k=0;k<16;k++)this.trail.emit({p:at.clone(),v:new THREE.Vector3(rand(-1,1),rand(-.3,1),rand(-1,1)).normalize().multiplyScalar(rand(2,6)),gravity:5,life:rand(.4,.8),size:rand(.22,.4),color:k%3?0x45ffff:0xffffff});
 }
 update(dt,c){
  this.time+=dt;const t=this.time,step=Math.floor(t*14),showing=c.state!=='ready',cam=c.camera;
  if(!showing)this.assemble=0;
  else this.assemble+=((c.state==='charging'?.1+.9*c.power:1)-this.assemble)*Math.min(1,dt*9);
  const u=this.material.uniforms;u.uStep.value=step;u.uTime.value=t;u.uAssemble.value=this.assemble;u.uTint.value.copy(this.tint.setHex(STATE_TINT[c.state]||STATE_TINT.flying));
  this.edgeA.visible=step%2===0;this.edgeB.visible=!this.edgeA.visible;
  const edge=this.edgeA.material.color.setHex(c.state==='grinding'?0xe6ddff:c.state==='returning'?0xfff1c4:0xdfffff);this.edgeB.material.color.copy(edge);
  this.edgeA.material.opacity=this.edgeB.material.opacity=1;this.edgeA.visible=this.edgeA.visible&&this.assemble>.3;this.edgeB.visible=this.edgeB.visible&&this.assemble>.3;
  // Characters scattered around the star fall in to form it as it charges, then ride its outline.
  let n=0;
  if(showing){
   const count=Math.round(10+34*this.assemble),radius=c.radius,q=this.root.quaternion;
   for(let i=0;i<count;i++){
    const arm=hash(i*1.9),spread=(1-this.assemble)*(1.3+2.4*hash(i+9)),r=(.5+.65*hash(i+4)+spread),a=i*2.399+t*(.8+hash(i)*1.4)*(i%2?1:-1);
    this.p.set(Math.cos(a)*r,Math.sin(a)*r,(hash(i+33)-.5)*(.15+spread*.6)).applyQuaternion(q).multiplyScalar(radius).add(this.root.position);
    this.orbit.write(n++,this.p,(.17+.1*radius)*(.7+.6*arm),c.state==='grinding'?0xc9bbff:c.state==='returning'?0xffe08a:0x6bffff,hash(Math.floor(t*6)+i*.7)<.5?0:1,cam);
   }
  }
  this.orbit.commit(n);
  // A short trail of characters that fall apart.
  const moving=c.state==='flying'||c.state==='returning',{right,up}=this.basis(c);
  if(moving)this.rate('a',70,dt,()=>{
   const o=this.root.position.clone().addScaledVector(right,rand(-.6,.6)*c.radius).addScaledVector(up,rand(-.6,.6)*c.radius).addScaledVector(c.direction,-rand(0,.8));
   this.trail.emit({p:o,v:new THREE.Vector3(rand(-.8,.8),rand(-.8,.2),rand(-.8,.8)),gravity:2.2,life:rand(.3,.55),size:(.18+.1*c.radius)*rand(.7,1.2),color:Math.random()<.35?0xffffff:0x45ffff});
  });
  else if(c.state==='grinding')this.rate('b',34,dt,()=>{
   const a=Math.random()*6.283,o=this.root.position.clone().add(new THREE.Vector3(Math.cos(a),rand(-.3,.5),Math.sin(a)).multiplyScalar(c.radius*rand(.6,1.1)));
   this.trail.emit({p:o,v:new THREE.Vector3(rand(-.5,.5),rand(.6,1.6),rand(-.5,.5)),life:rand(.35,.6),size:.2+.08*c.radius,color:0xc9bbff});
  });
  this.trail.step(dt,cam);this.shards.step(dt);this.expose.update(dt);
 }
 reset(){super.reset();this.orbit?.clear();this.trail?.clear();this.shards?.clear();this.assemble=0;}
 dispose(){super.dispose();this.orbit.dispose();this.trail.dispose();this.shards.dispose();this.material.dispose();this.blade.geometry.dispose();}
}

// ---------------------------------------------------------------------------------------------------------------------
// 2. Data corruption: a dark glitching blade that leaves broken pixels, scanlines and displaced copies of itself
// ---------------------------------------------------------------------------------------------------------------------
class GlitchLook extends LookBase {
 constructor(hero){
  super(hero,'glitch');
  const shape=starShape(),fill=new THREE.ShapeGeometry(shape),outline=new THREE.BufferGeometry().setFromPoints(shape.getPoints());this.geometry=fill;
  const part=(fillColor,fillOpacity,add)=>{
   const g=new THREE.Group();
   g.fill=new THREE.Mesh(fill,new THREE.MeshBasicMaterial({color:fillColor,transparent:fillOpacity<1,opacity:fillOpacity,side:THREE.DoubleSide,toneMapped:false,depthWrite:!add,blending:add?THREE.AdditiveBlending:THREE.NormalBlending}));
   g.add(g.fill);
   g.lines=[0,1,2].map(i=>{const l=new THREE.LineLoop(outline,new THREE.LineBasicMaterial({color:[0x20f4ff,0xff2fd0,0xffffff][i],transparent:true,opacity:add?.7:1,toneMapped:false,blending:THREE.AdditiveBlending,depthWrite:false}));l.position.set([.035,-.035,0][i],[0,.012,0][i],.01*i);g.add(l);return l;});
   return g;
  };
  this.body=part(0x1a0a33,1,false);this.ghosts=[part(0xff2fd0,.42,true),part(0x20f4ff,.42,true)];this.ghosts.forEach(g=>{g.visible=false;this.root.add(g);});
  this.root.add(this.body);
  this.ring=new THREE.Mesh(new THREE.TorusGeometry(.42,.03,6,32),new THREE.MeshBasicMaterial({color:0x7a3cff,toneMapped:false}));this.body.add(this.ring);
  this.pixels=new StampPool(this.fx,new THREE.BoxGeometry(1,1,1),200);this.bars=new StampPool(this.fx,new THREE.BoxGeometry(1,1,1),48);this.stamps=new StampPool(this.fx,fill,16,{order:6});
  this.next=.3;this.burst=0;this.jitterStep=-1;this.tint=new THREE.Color();
 }
 impact(hit,opts){
  if(!super.impact(hit,opts)||!hit.point)return;
  for(let k=0;k<26;k++){const d=new THREE.Vector3(rand(-1,1),rand(-.4,1),rand(-1,1)).normalize();this.pixels.emit({p:new THREE.Vector3().copy(hit.point).addScaledVector(d,rand(0,.5)),v:d.multiplyScalar(rand(1,4)),scale:new THREE.Vector3().setScalar(rand(.07,.16)),color:[0x20f4ff,0xff2fd0,0x5b2bb0][k%3],life:rand(.25,.55),snap:.1});}
 }
 update(dt,c){
  this.time+=dt;const t=this.time,step=Math.floor(t*30),showing=c.state!=='ready';
  const hot=c.state==='grinding'?[0xb08cff,0xff5ad8]:c.state==='returning'?[0xffd97a,0xffffff]:[0x20f4ff,0xff2fd0];
  this.body.lines[0].material.color.setHex(hot[0]);this.body.lines[1].material.color.setHex(hot[1]);
  // A glitch fires every so often: ghost copies jump out of the blade and the blade itself tears sideways.
  if(showing){this.next-=dt;if(this.next<=0){this.burst=rand(.07,.13);this.next=rand(.2,.6);}}
  const glitching=this.burst>0;if(glitching)this.burst-=dt;
  if(glitching&&step!==this.jitterStep){
   this.jitterStep=step;
   this.ghosts.forEach((g,i)=>{g.visible=true;g.position.set(rand(-.5,.5)*(i?1:-1),rand(-.25,.25),.02);g.scale.set(1+rand(-.15,.4),1+rand(-.1,.2),1);g.rotation.z=rand(-.2,.2);});
   this.body.position.set(rand(-.08,.08),rand(-.04,.04),0);this.body.scale.set(1+rand(0,.12),1,1);
  }
  if(!glitching){this.ghosts.forEach(g=>{g.visible=false;});this.body.position.set(0,0,0);this.body.scale.set(1,1,1);}
  const moving=c.state==='flying'||c.state==='returning',{dir,right,up}=this.basis(c),at=this.root.position,r=c.radius;
  if(moving||c.state==='grinding'){
   // Broken pixels snapped to a coarse grid.
   this.rate('a',moving?330:140,dt,()=>{
    const o=at.clone().addScaledVector(right,rand(-1,1)*r*.9).addScaledVector(up,rand(-1,1)*r*.9);if(moving)o.addScaledVector(dir,-rand(0,1.6));
    this.pixels.emit({p:o,scale:new THREE.Vector3().setScalar([.07,.1,.14][Math.floor(Math.random()*3)]*(.7+.3*r)),color:[0x20f4ff,0xff2fd0,0x5b2bb0,0xffffff][Math.floor(Math.random()*4)],life:rand(.22,.5),snap:.12});
   });
   // Scanlines: long thin bars, horizontal and perpendicular to the flight.
   this.rate('b',moving?16:7,dt,()=>{
    const o=at.clone().addScaledVector(up,rand(-1,1)*r*.9);if(moving)o.addScaledVector(dir,-rand(0,1.3));
    this.bars.emit({p:o,q:new THREE.Quaternion().setFromUnitVectors(X,right),scale:new THREE.Vector3(r*rand(1.2,2.6),.03,.03),color:Math.random()<.5?0x20f4ff:0xffffff,life:.2});
   });
  }
  // Displaced copies of the blade left behind in the air.
  if(moving)this.rate('c',13,dt,()=>{
   this.stamps.emit({p:at.clone().addScaledVector(dir,-rand(.1,.9)).addScaledVector(right,rand(-.3,.3)*r).addScaledVector(up,rand(-.3,.3)*r),q:this.root.quaternion,scale:new THREE.Vector3(r*.9,r*.9,r*.9),color:Math.random()<.5?0x5c1a50:0x0a4f55,life:.24});
  });
  this.pixels.step(dt);this.bars.step(dt);this.stamps.step(dt);this.expose.update(dt);
 }
 reset(){super.reset();this.pixels?.clear();this.bars?.clear();this.stamps?.clear();this.burst=0;this.next=.3;}
 dispose(){super.dispose();this.pixels.dispose();this.bars.dispose();this.stamps.dispose();this.geometry.dispose();}
}

// ---------------------------------------------------------------------------------------------------------------------
// 3. Wireframe blade: a spinning wire star onto which solid surfaces compile
// ---------------------------------------------------------------------------------------------------------------------
const COMPILE_VERTEX='attribute float aOrder;varying float vOrder;varying vec2 vP;void main(){vOrder=aOrder;vP=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}';
const COMPILE_FRAGMENT=`uniform float uCompile;uniform float uTime;uniform vec3 uColor;varying float vOrder;varying vec2 vP;
void main(){
 if(vOrder>uCompile)discard;
 float front=smoothstep(uCompile-.08,uCompile,vOrder);
 float scan=.5+.5*sin(vP.y*16.-uTime*6.+vP.x*5.);
 vec3 c=uColor*(.35+.35*scan)+vec3(1.)*front*.9;
 gl_FragColor=vec4(c,.2+.25*scan+front*.5);
}`;
class WireLook extends LookBase {
 constructor(hero){
  super(hero,'wire');
  const geometry=new THREE.ExtrudeGeometry(starShape(),{depth:.08,bevelEnabled:false,curveSegments:1});geometry.translate(0,0,-.04);this.geometry=geometry;
  // Rank every triangle by the angle of its centre so the surfaces compile in a sweep around the star.
  const pos=geometry.attributes.position,order=new Float32Array(pos.count);
  for(let i=0;i<pos.count;i+=3){
   const cx=(pos.getX(i)+pos.getX(i+1)+pos.getX(i+2))/3,cy=(pos.getY(i)+pos.getY(i+1)+pos.getY(i+2))/3;
   const o=((Math.atan2(cy,cx)/(Math.PI*2)+1.25)%1)*.9+Math.min(.1,Math.hypot(cx,cy)*.1);order[i]=order[i+1]=order[i+2]=o;
  }
  geometry.setAttribute('aOrder',new THREE.BufferAttribute(order,1));
  this.spin=new THREE.Group();this.root.add(this.spin);
  this.solidMaterial=new THREE.ShaderMaterial({transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,side:THREE.DoubleSide,toneMapped:false,
   uniforms:{uCompile:{value:0},uTime:{value:0},uColor:{value:new THREE.Color(STATE_TINT.flying)}},vertexShader:COMPILE_VERTEX,fragmentShader:COMPILE_FRAGMENT});
  this.solid=new THREE.Mesh(geometry,this.solidMaterial);
  const line=(g,color,opacity)=>new THREE.LineSegments(g,new THREE.LineBasicMaterial({color,transparent:true,opacity,depthWrite:false,blending:THREE.AdditiveBlending,toneMapped:false}));
  this.wire=line(new THREE.WireframeGeometry(geometry),0x35e8ff,.55);this.edges=line(new THREE.EdgesGeometry(geometry,15),0xe8ffff,1);
  this.halo=line(this.edges.geometry,0x35e8ff,.4);this.halo.scale.set(1.035,1.035,1.6);
  this.ring=line(new THREE.WireframeGeometry(new THREE.TorusGeometry(.42,.03,4,20)),0x35e8ff,.5);
  this.spin.add(this.solid,this.wire,this.edges,this.halo,this.ring);
  this.shards=new ShardPool(this.fx,24,0x6ff2ff);
  // Streaks: three strips whose colour fades toward the tail.
  this.N=26;this.history=[];const verts=(this.N-1)*2*3;
  this.streakGeometry=new THREE.BufferGeometry();this.streakGeometry.setAttribute('position',new THREE.BufferAttribute(new Float32Array(verts*3),3));this.streakGeometry.setAttribute('color',new THREE.BufferAttribute(new Float32Array(verts*3),3));
  this.streaks=new THREE.LineSegments(this.streakGeometry,new THREE.LineBasicMaterial({vertexColors:true,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,toneMapped:false}));this.streaks.frustumCulled=false;this.fx.add(this.streaks);
  this.compile=0;this.tint=new THREE.Color();this.last=new THREE.Vector3();
 }
 impact(hit,opts){
  if(!super.impact(hit,opts)||!hit.point)return;
  this.shards.burst(new THREE.Vector3().copy(hit.point),9,{size:[.2,.45]});
 }
 update(dt,c){
  this.time+=dt;const t=this.time,showing=c.state!=='ready';
  if(!showing)this.compile=0;else this.compile+=((c.state==='charging'?c.power:1.05)-this.compile)*Math.min(1,dt*(c.state==='charging'?20:6));
  const u=this.solidMaterial.uniforms;u.uCompile.value=this.compile;u.uTime.value=t;u.uColor.value.copy(this.tint.setHex(STATE_TINT[c.state]||STATE_TINT.flying));
  const edgeColor=c.state==='grinding'?0xf0e8ff:c.state==='returning'?0xfff3d0:0xe8ffff,wireColor=STATE_TINT[c.state]||STATE_TINT.flying;
  this.edges.material.color.setHex(edgeColor);this.wire.material.color.setHex(wireColor);this.halo.material.color.setHex(wireColor);this.ring.material.color.setHex(wireColor);
  // A little precession so the depth of the wire shape reads while it spins.
  this.spin.rotation.y=Math.sin(t*2.6)*.55;this.spin.rotation.x=Math.cos(t*1.9)*.25;
  this.wire.material.opacity=.35+.3*(1-Math.min(1,this.compile));
  const moving=c.state==='flying'||c.state==='returning';
  if(moving){this.history.push(this.root.position.clone());if(this.history.length>this.N)this.history.shift();}else if(this.history.length)this.history.shift();
  this.drawStreaks(c);this.shards.step(dt);this.expose.update(dt);
 }
 drawStreaks(c){
  const pos=this.streakGeometry.attributes.position,col=this.streakGeometry.attributes.color,h=this.history,n=h.length,{right}=this.basis(c);let k=0;
  for(const off of [-.55,0,.55]){
   for(let i=0;i<n-1;i++){
    for(const j of [i,i+1]){
     const p=h[j],f=Math.pow(j/(this.N-1),1.4),o=off*c.radius*(.4+.6*f);
     pos.setXYZ(k,p.x+right.x*o,p.y+right.y*o,p.z+right.z*o);const b=f*(off?.45:.9);col.setXYZ(k,.2*b,.95*b,1*b);k++;
    }
   }
  }
  this.streakGeometry.setDrawRange(0,k);pos.needsUpdate=true;col.needsUpdate=true;
 }
 reset(){super.reset();this.shards?.clear();this.history=[];this.compile=0;this.streakGeometry?.setDrawRange(0,0);}
 dispose(){super.dispose();this.shards.dispose();this.geometry.dispose();this.solidMaterial.dispose();this.streakGeometry.dispose();this.streaks.material.dispose();}
}

export function createStarLook(style,hero){
 return style==='glitch'?new GlitchLook(hero):style==='wire'?new WireLook(hero):new CodeLook(hero);
}

// The header's LASER STAR picker (index.html) works in every scene that loads Kage.
function bindPicker(){
 const select=document.getElementById('laser-star-style');if(!select||select.dataset.bound)return;select.dataset.bound='1';
 select.innerHTML=STAR_STYLES.map(s=>'<option value="'+s.id+'">'+s.label+'</option>').join('');select.value=current;
 select.addEventListener('change',()=>setStarStyle(select.value));
 onStarStyle(id=>{if(select.value!==id)select.value=id;});
}
if(typeof document!=='undefined')bindPicker();
